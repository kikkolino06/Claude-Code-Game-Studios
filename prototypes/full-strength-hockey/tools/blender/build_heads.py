# PROTOTYPE - NOT FOR PRODUCTION
# Question: Is a match more fun when what a player can do depends on where their head is looking?
# Date: 2026-12-27
"""Build the ten faces: python build_heads.py <work-dir>

Writes heads.npz (one topology, a position set per face, expression offsets, three detail levels,
eye centres), hair.npz and face_<n>.png / bump_<n>.png skin images painted from the 3D surface.
"""
import sys
import time
import bpy
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
from scipy.spatial import cKDTree
import bl
import gear
import human
from shapes import *

OUTDIR = sys.argv[1]
SIZE = 768
SCALE = .095
t0 = time.time()
log = lambda *a: print("heads", round(time.time() - t0, 1), *a, flush=True)
STRIP = .14                       # the bottom strip of the image holds the ears and dark swatches

# skin (sRGB 0-255), hair, eyes, stubble 0..1, beard 0..1, long hair, freckles
LOOK = {
    "rugged": dict(skin=(222, 172, 146), hair=(62, 42, 28), eye=(96, 122, 138), stubble=.75, beard=0, flow=1, freckle=0),
    "lean": dict(skin=(233, 189, 166), hair=(158, 112, 62), eye=(88, 128, 158), stubble=.25, beard=0, flow=1, freckle=.5),
    "broad": dict(skin=(216, 168, 138), hair=(38, 28, 22), eye=(92, 70, 44), stubble=.9, beard=.75, flow=0, freckle=0),
    "sharp": dict(skin=(188, 134, 104), hair=(26, 20, 18), eye=(82, 54, 34), stubble=.6, beard=0, flow=1, freckle=0),
    "calm": dict(skin=(118, 76, 54), hair=(16, 13, 12), eye=(58, 36, 24), stubble=.45, beard=.3, flow=0, freckle=0),
    "keen": dict(skin=(226, 180, 144), hair=(20, 17, 17), eye=(62, 40, 26), stubble=.12, beard=0, flow=0, freckle=0),
    "veteran": dict(skin=(214, 160, 136), hair=(112, 98, 86), eye=(104, 128, 120), stubble=.85, beard=.6, flow=0, freckle=.2),
    "young": dict(skin=(236, 192, 168), hair=(120, 74, 40), eye=(84, 112, 82), stubble=.05, beard=0, flow=1, freckle=.8),
    "heavy": dict(skin=(158, 106, 78), hair=(22, 18, 16), eye=(66, 42, 28), stubble=.8, beard=1, flow=0, freckle=0),
    "hawk": dict(skin=(226, 176, 152), hair=(84, 58, 36), eye=(98, 104, 78), stubble=.7, beard=0, flow=0, freckle=.15),
}


def noise3(p, freq, seed, octaves=4):
    """Smooth value noise on 3D points."""
    rng = np.random.default_rng(seed)
    out, amp, tot = np.zeros(len(p)), 1.0, 0
    for o in range(octaves):
        n = 32
        g = rng.random((n, n, n))
        out += amp * ndimage.map_coordinates(g, ((p * freq * 2 ** o + rng.random(3) * 9) % n).T, order=1, mode="grid-wrap")
        tot += amp
        amp *= .55
    return out / tot * 2 - 1


def blob(p, c, r):
    return np.exp(-(((p - np.asarray(c)) / np.asarray(r)) ** 2).sum(1))


def main():
    B = human.Base()
    body = B.groups["body"]
    verts, eyes = [], []
    for F in human.FACES:
        w = human.body_weights(F["eth"], F["old"])
        for k, x in F["t"].items():
            w[k] = w.get(k, 0) + x
        v = B.morph(w)
        hd = B.joint(v, "head")
        P = (v - hd) * SCALE
        # the skull must sit inside the helmet: pull it onto the shell's lining
        e = (P - HC_) / (HR_ + .004)
        r = np.linalg.norm(e, axis=1)
        k = sstep(.030, .062, P[:, 1]) * (np.arange(len(P)) < 13380)
        tgt = HC_ + (P - HC_) / np.maximum(r, 1)[:, None]
        P = P + (tgt - P) * k[:, None]
        verts.append(P)
        eyes.append([(P[sorted({i for f in B.groups[f"helper-{s}-eye"] for i, _ in f})]) for s in "lr"])
    V0 = verts[0]
    mean = np.mean(verts, axis=0)

    # ---- which faces to keep: the face, ears, neck; not the scalp under the shell
    q = mean
    ang = np.arctan2(np.abs(q[:, 0]), q[:, 2])
    edge = np.interp(ang, [0, .55, .95, 1.25, 1.55, 1.95, 2.35, np.pi], [.064, .060, .034, .000, -.004, .010, -.012, -.022])
    under = q[:, 1] > edge + .022
    neck_r = np.hypot(q[:, 0], q[:, 2] - .010 - .25 * np.clip(-q[:, 1] - .06, 0, 1) * -1)
    low = (q[:, 1] < -.150) | ((q[:, 1] < -.095) & (np.hypot(q[:, 0], q[:, 2] + .012) > .086))
    drop = under | low
    tris = []
    for f in body:
        i = [a for a, _ in f]
        if not drop[i].any():
            tris += [(i[0], i[1], i[2]), (i[0], i[2], i[3])] if len(i) == 4 else [tuple(i)]
    T = np.array(tris)
    used = np.unique(T)
    mp = -np.ones(len(q), int)
    mp[used] = np.arange(len(used))
    T = mp[T]
    M = mean[used]
    from scipy.sparse.csgraph import connected_components
    _, lab = connected_components(adjacency(len(M), T), directed=False)
    log("face mesh", len(M), len(T), "pieces", np.bincount(lab))

    # ---- UVs: round the head, more room for the front; ears and hidden skin in the strip
    th = np.arctan2(M[:, 0], M[:, 2])
    rad = np.hypot(M[:, 0], M[:, 2])
    fu = lambda t: .5 + .5 * (t / np.pi) * (1.55 - .55 * np.abs(t / np.pi))
    ylo, yhi = M[:, 1].min(), M[:, 1].max()
    fv = lambda y: STRIP + .005 + (.99 - STRIP) * (y - ylo) / (yhi - ylo)
    c = M[T].mean(1)
    fn = np.cross(M[T[:, 1]] - M[T[:, 0]], M[T[:, 2]] - M[T[:, 0]])
    fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-12)
    ear = np.zeros(len(B.v))
    for s in "lr":
        ear = np.maximum(ear, B.field(f"ears/{s}-ear-scale-incr"))
    ear = ear[used]
    isear = (ear[T].min(1) > .16) & (np.abs(c[:, 0]) > .066)
    # skin hidden behind other skin: the mouth's inside, eye sockets, nostrils
    uv = np.zeros((len(T), 3, 2))
    for k in range(3):
        t = th[T[:, k]]
        t0_ = np.arctan2(c[:, 0], c[:, 2])
        t = t0_ + (t - t0_ + np.pi) % (2 * np.pi) - np.pi
        uv[:, k, 0] = fu(np.clip(t, -np.pi * 1.02, np.pi * 1.02))
        uv[:, k, 1] = fv(M[T[:, k], 1])
    from build_texel import raster
    rt, _ = raster(uv, 1024, rad[T])
    won = np.bincount(rt[rt >= 0], minlength=len(T))
    d1, d2 = uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0]
    px = np.abs(d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]) / 2 * 1024 ** 2
    facing = fn[:, 0] * c[:, 0] + fn[:, 2] * c[:, 2] < -.25 * np.hypot(c[:, 0], c[:, 2])
    hidden = ((won < .40 * px) & (px > 1.2)) & ~isear
    # tiny slivers follow their neighbours
    A = adjacency(len(M), T)
    vh = np.zeros(len(M))
    np.add.at(vh, T.reshape(-1), np.repeat(hidden, 3).astype(float))
    vh /= np.maximum(np.bincount(T.reshape(-1), minlength=len(M)), 1)
    hidden |= (px <= 1.2) & (vh[T].mean(1) > .55)
    hidden &= c[:, 2] > -.02
    nearm = (np.abs(c[:, 0]) < .060) & (c[:, 1] > -.090) & (c[:, 1] < -.012)
    neare = (np.abs(np.abs(c[:, 0]) - .030) < .032) & (np.abs(c[:, 1] - .039) < .028) & (c[:, 2] > .02)
    mouth = nearm & hidden
    socket = neare & hidden & ~mouth
    nost = hidden & ~mouth & ~socket
    for sel, x0 in ((mouth, .40), (socket, .52), (nost, .64)):
        uv[sel] = V(x0 + .02, .07) + (M[T[sel]][..., :2] - M[T[sel]].mean(axis=(0, 1))[:2]) * .4 if sel.any() else 0
    for s in (1, -1):
        sel = isear & (np.sign(c[:, 0]) == s)
        p = M[T[sel]]
        x0 = .02 if s > 0 else .20
        uv[sel, :, 0] = x0 + .16 * np.clip((p[..., 2] + .040) / .085 if s < 0 else (.045 - p[..., 2]) / .085, 0, 1)
        uv[sel, :, 1] = .008 + .122 * np.clip((p[..., 1] + .055) / .095, 0, 1)
    log("hidden", int(mouth.sum()), int(socket.sum()), int(nost.sum()), "ears", int(isear.sum()))

    # ---- one vertex per (vertex, uv)
    key = np.column_stack([T.reshape(-1), np.round(uv.reshape(-1, 2) * 8192).astype(int)])
    u, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    inv = np.asarray(inv).ravel()
    src = used[u[:, 0]]
    idx = inv.reshape(-1, 3)
    UV = uv.reshape(-1, 2)[first]
    out = dict(uv=UV, idx=idx, src=src.astype(np.int32))
    pos, nor = [], []
    for P in verts:
        n = vnormals(P[used], T)
        pos.append(P[src])
        nor.append(n[u[:, 0]])
    out["pos"], out["nor"] = np.array(pos, np.float32), np.array(nor, np.float32)
    ex = []
    for name in human.EXPR:
        d = human.expression(B, name)[src] * SCALE
        ex.append(d)
        log("expr", name, "max mm", round(float(np.linalg.norm(d, axis=1).max() * 1000), 1))
    out["expr"], out["exprNames"] = np.array(ex, np.float32), np.array(list(human.EXPR))
    y = mean[src][:, 1]
    k = sstep(-.110, -.052, y - .25 * mean[src][:, 2] * (y < -.03))
    out["headw"] = k
    e = np.array([[(p.min(0) + p.max(0)) / 2 for p in E] for E in eyes])
    er = np.array([[np.ptp(p, axis=0).max() / 2 for p in E] for E in eyes])
    out["eye"], out["eyeR"] = e, er
    log("eyes", e[0].round(4).tolist(), er[0].round(4).tolist())

    # ---- lower detail: the same collapse for every face
    bl.reset()
    for q_, n in ((1, 1150), (2, 330)):
        dv, df = bl.decimate(M, T, n)
        d, near = cKDTree(mean[src]).query(dv)
        near_uv = np.zeros((len(df), 3), int)
        # keep each triangle on one side of the seam: pick the copy nearest the triangle's own uv
        byv = {}
        for j, s_ in enumerate(src):
            byv.setdefault(int(s_), []).append(j)
        for t_, tr in enumerate(df):
            cand = [byv[int(src[near[a]])] for a in tr]
            ref = UV[cand[0][0]]
            pick = [min(cs, key=lambda j: np.abs(UV[j] - ref).sum()) for cs in cand]
            near_uv[t_] = pick
        ok = (near_uv[:, 0] != near_uv[:, 1]) & (near_uv[:, 1] != near_uv[:, 2]) & (near_uv[:, 0] != near_uv[:, 2])
        uu, ii = np.unique(near_uv[ok], return_inverse=True)
        out[f"lod{q_}_v"], out[f"lod{q_}_idx"] = uu, np.asarray(ii).reshape(-1, 3)
        log("lod", q_, len(uu), int(ok.sum()))
    np.savez(f"{OUTDIR}/heads.npz", **out)

    # ---- skin
    from build_texel import raster, pad
    tri, bary = raster(uv, SIZE, rad[T])
    mask = tri >= 0
    Tm, Bm = tri[mask], bary[mask][:, :, None]
    tag = np.zeros(len(T), int)
    LID = np.stack([B.field(f"expression/units/caucasian/eye-{s}-closure") for s in ("left", "right")], 1)[used]
    tag[mouth], tag[socket], tag[nost], tag[isear] = 1, 2, 3, 4
    for n, F in enumerate(human.FACES):
        P = verts[n][used]
        N = vnormals(P, T)
        p = (P[T[Tm]] * Bm).sum(1)
        nn = (N[T[Tm]] * Bm).sum(1)
        nn /= np.linalg.norm(nn, axis=1, keepdims=True)
        lashes = (LID[T[Tm]] * Bm).sum(1)
        col, bump = paint(p, nn, tag[Tm], F["id"], n, e[n], er[n], B, verts[n], lashes)
        vis = tag == 0
        ao = head_ao(P, T[vis | (tag == 4)], uv[vis | (tag == 4)], n)
        img = np.zeros((SIZE, SIZE, 3))
        img[mask] = col
        img = pad(img, mask)
        a = ndimage.zoom(ao, SIZE / ao.shape[0], order=1)
        a = pad(a, mask)
        img *= (1 - (1 - a[..., None]) * V(.62, .78, .84))
        Image.fromarray(np.clip(img[::-1] * 255 + .5, 0, 255).astype(np.uint8)).save(f"{OUTDIR}/face_{n}.png")
        h = np.zeros((SIZE, SIZE))
        h[mask] = bump
        h = pad(h, mask)
        Image.fromarray(np.clip(h[::-1] * 255, 0, 255).astype(np.uint8)).resize((512, 512), Image.LANCZOS).save(f"{OUTDIR}/bump_{n}.png")
    log("skin painted")
    np.savez(f"{OUTDIR}/looks.npz", hair=np.array([LOOK[F["id"]]["hair"] for F in human.FACES]), eye=np.array([LOOK[F["id"]]["eye"] for F in human.FACES]),
             skin=np.array([LOOK[F["id"]]["skin"] for F in human.FACES]), flow=np.array([LOOK[F["id"]]["flow"] for F in human.FACES]))
    hair()
    log("done")


HC_, HR_ = gear.HC, gear.HR


def zbuffer(uv, r, size):
    z = np.full((size, size), -1.0)
    P = uv * size
    lo, hi = np.floor(P.min(1)).astype(int), np.ceil(P.max(1)).astype(int)
    for t in range(len(uv)):
        x0, y0 = np.maximum(lo[t], 0)
        x1, y1 = np.minimum(hi[t], size - 1)
        if x1 < x0 or y1 < y0:
            continue
        a, b, c = P[t]
        den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(den) < 1e-9:
            continue
        X, Y = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5)
        w0 = ((b[1] - c[1]) * (X - c[0]) + (c[0] - b[0]) * (Y - c[1])) / den
        w1 = ((c[1] - a[1]) * (X - c[0]) + (a[0] - c[0]) * (Y - c[1])) / den
        w2 = 1 - w0 - w1
        m = (w0 >= 0) & (w1 >= 0) & (w2 >= 0)
        d = w0 * r[t, 0] + w1 * r[t, 1] + w2 * r[t, 2]
        ys, xs = (Y[m] - .5).astype(int), (X[m] - .5).astype(int)
        z[ys, xs] = np.maximum(z[ys, xs], d[m])
    return ndimage.maximum_filter(z, 2), None


def head_ao(P, T, uv, n):
    """Shading in the creases with the helmet on."""
    from build_texel import bake_ao
    return bake_ao(P, T, uv, 256, 24)


def paint(p, n, tag, fid, seed, eye, er, B, full, lashes):
    """Skin colour (0..1, sRGB) and a height value for every texel, from its place on the face."""
    L = LOOK[fid]
    x, y, z = p.T
    ax = np.abs(x)
    dark = np.mean(L["skin"]) < 150
    base = np.array(L["skin"]) / 255.0
    col = np.repeat(base[None], len(p), 0)
    mix = lambda c, m, k=1.0: col + (np.asarray(c)[None] - col) * np.clip(m * k, 0, 1)[:, None]
    n1, n2, n3 = noise3(p, 60, seed), noise3(p, 260, seed + 50), noise3(p, 1100, seed + 90, 2)
    red = base * V(1.02, .70, .66)
    ye = eye[:, 1].mean()
    zf = z.max()
    # blood nearer the surface: nose, cheeks (skating hard), ears, chin
    warm = .55 * blob(p, (0, ye - .045, zf), (.018, .018, .03)) + .48 * (blob(p, (.043, ye - .035, .085), (.024, .024, .04)) + blob(p, (-.043, ye - .035, .085), (.024, .024, .04)))
    warm += .22 * blob(p, (0, -.066, .10), (.022, .012, .04)) + (.35 * (tag == 4))
    col = mix(red, warm * (.8 + .5 * n1), .85 if not dark else .55)
    col = mix(base * V(1.05, 1.06, 1.05), blob(p, (0, .062, .10), (.05, .02, .05)), .35)
    col *= (1 + .035 * n1 + .030 * n2 + .030 * n3)[:, None]
    # under the eyes and the lids
    for s in (0, 1):
        d = p - eye[s]
        col = mix(base * V(.86, .72, .74), np.exp(-(((d[:, 0]) / .019) ** 2 + ((d[:, 1] + .0145) / .0065) ** 2)) * (d[:, 2] > 0), .55)
        lid = np.linalg.norm(d, axis=1) - er[s]
        col = mix(base * V(.90, .74, .70), np.exp(-(lid / .0035) ** 2), .55)
        lash = lashes[:, s]
        col = mix(V(.10, .06, .05), sstep(.86, .985, lash) * (d[:, 1] > -.002), .85)   # upper lash line
        col = mix(base * V(.60, .40, .38), np.exp(-(lid / .0009) ** 2) * (d[:, 1] < -.004) * (d[:, 1] > -.010), .45)
    # freckles
    if L["freckle"]:
        fr = np.clip((noise3(p, 520, seed + 7, 1) - .35) * 5, 0, 1) * (blob(p, (0, ye - .03, .10), (.05, .025, .06)))
        col = mix(base * V(.80, .62, .52), fr, .75 * L["freckle"])
    # lips
    up, lo = (B.target("mouth/mouth-upperlip-volume-incr"), B.target("mouth/mouth-lowerlip-volume-incr"))
    top = lambda t: full[t[0][np.linalg.norm(t[1], axis=1) > np.linalg.norm(t[1], axis=1).max() * .5]][:, 1].mean()
    slit = (top(up) * .52 + top(lo) * .48)
    corner = B.target("mouth/mouth-scale-horiz-incr")
    m = np.linalg.norm(corner[1], axis=1) > np.linalg.norm(corner[1], axis=1).max() * .8
    hw = np.clip(np.abs(full[corner[0][m]][:, 0]).max() * .94, .020, .030)
    s = np.clip(1 - (x / hw) ** 2, 0, 1)
    hu = .0082 * s ** .62 * (1 - .18 * np.exp(-(x / .0035) ** 2) + .10 * np.exp(-((ax - .008) / .005) ** 2))
    hl = .0095 * s ** .55
    d = np.where(y > slit, (y - slit) - hu, (slit - y) - hl)
    lip = (1 - sstep(-.0012, .0012, d)) * (s > 0) * (z > .07) * (tag != 1)
    lipc = base * (V(.86, .56, .55) if not dark else V(.80, .60, .62))
    col = mix(lipc * (1 + .05 * n2)[:, None].mean(), lip, .82)
    col = mix(V(.22, .08, .07), np.exp(-((y - slit) / .0011) ** 2) * (ax < hw) * (z > .07), .75)
    bump = .5 + .05 * n2 + .075 * n3 - .10 * np.exp(-((y - slit) / .0015) ** 2) * (ax < hw) * (z > .07)
    bump += lip * .05 * np.sin(x * 5200)
    # brows: short strokes swept outwards
    hair = np.array(L["hair"]) / 255.0
    br = np.zeros(len(p))
    ys = ye + .0205
    t = np.clip((ax - .010) / .040, 0, 1)
    line = ys + .0062 * np.sin(t * 2.3) - .0052 * t ** 2
    thick = .0046 * (1 - .62 * t) * sstep(0, .10, t) * (1 - sstep(.94, 1, t))
    inside = 1 - sstep(thick * .55, thick * 1.35 + 1e-6, np.abs(y - line))
    lift = 1.0 - .75 * t                                                             # hairs stand up at the nose and lie flat at the tail
    flow = np.stack([(ax * lift - (y - line) * 1.0) * 1.0, (ax + (y - line) * lift) * .16, np.sign(x) * .02], 1)
    comb = sstep(-.35, .45, noise3(flow, 1500, seed + 3, 2))
    br = inside * (.30 + .70 * comb) * (z > .05) * (ax > .009) * (ax < .051)
    col = mix(hair * .8 + base * .08, br, .86)
    bump += br * .10
    # stubble and beard: jaw, chin and upper lip, never on the lips
    cheek = np.interp(ax, [0, .010, .022, .036, .052, .066, .080], [slit + .0135, slit + .0125, slit + .006, -.034, -.020, .004, .030])
    fuzz = noise3(p, 210, seed + 21, 2) * .006 + noise3(p, 1200, seed + 23, 1) * .004
    zone = sstep(-.003, .013, cheek + fuzz - y) * sstep(-.118, -.088, y + .10 * np.clip(.05 - z, 0, .2)) * (z > -.012 + .15 * np.clip(y, 0, 1))
    under_nose = (y > slit) & (ax < .009) & (y > slit + .0085)
    zone = zone * (1 - lip) * np.where(under_nose, .55, 1) * (tag == 0)
    dots = sstep(.02, .55, noise3(p, 1500, seed + 31, 1))
    shade = hair * .55 + base * V(.42, .44, .48) * .45
    col = mix(shade, zone * (.38 + .62 * dots), .62 * L["stubble"])
    if L["beard"]:
        bend = p + .004 * np.stack([noise3(p, 90, seed + 11, 1), noise3(p, 90, seed + 12, 1) * 0, noise3(p, 90, seed + 13, 1)], 1)
        strands = sstep(-.5, .6, noise3(bend * V(1, .14, 1), 1350, seed + 15, 2))      # hairs grow down the jaw
        patch = sstep(-.9, .5, noise3(p, 130, seed + 17, 2) + 1.6 * zone - .6)
        dens = sstep(.10, .95, zone) * L["beard"] * patch
        tone = hair * .85 + base * .10
        col = col + (tone[None] * (.72 + .56 * strands)[:, None] - col) * np.clip(dens * (.50 + .46 * strands), 0, .94)[:, None]
        bump += dens * (.06 + .16 * strands)
    bump += zone * dots * .06 * L["stubble"]
    # hair at the temples and the nape
    hz = sstep(.0, .010, ax - .058 + .10 * np.clip(z, -.1, .1) * (z > 0) + .003 * n2) * sstep(-.012, .012, y - .010 + .5 * np.clip(z - .015, 0, 1))
    nape = sstep(.006, -.012, z + .012) * sstep(-.074, -.050, y + .006 * n1) * (ax < .075)
    hz = np.maximum(hz * (z < .052), nape) * (tag == 0)
    st = sstep(-.5, .6, noise3(p * V(1, 1, .16), 1300, seed + 19, 2))                 # combed back
    col = mix(hair * .8, hz * (.62 + .38 * st), .95)
    bump += hz * st * .10
    # hidden skin
    for tg, c in ((1, (.20, .055, .050)), (2, (.42, .20, .17)), (3, (.13, .05, .04))):
        col[tag == tg] = c
        bump[tag == tg] = .5
    return np.clip(col, 0, 1), np.clip(bump, 0, 1)


def hair():
    """Hair curling out from under the back of the helmet, for the faces that wear it long."""
    rng = np.random.default_rng(4)
    strands = []
    for i in range(30):
        a = np.interp(i, [0, 29], [-1.45, 1.45]) + rng.normal(0, .05)
        L = rng.uniform(.050, .085)
        r0 = .083 if abs(a) < 1 else .086
        p0 = V(np.sin(a) * r0 * .97, -.006 + rng.normal(0, .004), -np.cos(a) * r0 * 1.14 - .004)
        out_ = unit(V(np.sin(a), 0, -np.cos(a)))
        p1 = p0 + V(0, -L * .55, 0) - out_ * .006
        p2 = p1 + V(0, -L * .38, 0) + out_ * rng.uniform(.008, .022) + V(rng.normal(0, .006), 0, 0)
        strands.append((p0, p1, p2, rng.uniform(.0070, .0105)))

    def fn(p):
        d = None
        for a, b, c, r in strands:
            s = np.minimum(rcone(p, a, b, r, r * .95), rcone(p, b, c, r * .95, r * .30))
            d = s if d is None else smin(d, s, .004)
        return d + .0012 * np.sin(p[:, 0] * 900 + p[:, 1] * 240 + p[:, 2] * 500)

    v, f = mesh_sdf(fn, (-.12, -.125, -.15), (.12, .02, .04), .0032)
    hv, hf = biggest_(v, f)
    lv, lf = bl.decimate(hv, hf, 1500)
    d, i = cKDTree(hv).query(lv)
    n = vnormals(hv, hf)[i]
    np.savez(f"{OUTDIR}/hair.npz", p=lv, n=n, idx=lf)
    log("hair", len(lv), len(lf))


def biggest_(v, f):
    return gear.biggest(v, f)


if __name__ == "__main__":
    main()
