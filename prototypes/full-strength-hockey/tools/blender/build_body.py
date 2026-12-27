# PROTOTYPE - NOT FOR PRODUCTION
# Question: Is a match more fun when what a player can do depends on where their head is looking?
# Date: 2026-12-27
"""Build one figure's game meshes: python build_body.py skater|goalie|official <work-dir> [draft]

Writes <work-dir>/<kind>.npz: three detail levels of the jersey and of the gear, with UVs, normals
and skin weights, and the baked images <kind>_{jersey,gear}_{n,ao,zone}.png.
"""
import sys
import time
from multiprocessing.pool import ThreadPool
import bpy
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.spatial import cKDTree
import bl
import gear
import goalie_gear
import skater_gear
from shapes import *

KIND, OUTDIR = sys.argv[1], sys.argv[2]
DRAFT = "draft" in sys.argv
WIDE = gear.BUILD[KIND][2]
JSIZE, GSIZE = (512, 512) if DRAFT else (1024, 2048 if KIND != "official" else 1024)
ZSIZE = GSIZE * (2 if KIND != "official" else 1)      # painted lines are finer than the rest of the surface
t0 = time.time()
log = lambda *a: print(KIND, round(time.time() - t0, 1), *a, flush=True)


def parts_for(kind):
    c = 1.35 if DRAFT else 1.0
    sg = skater_gear
    if kind == "skater":
        p = [(gear.pants(WIDE, cell=.007 * c, long=.392 if KIND == "skater" else .350), 1700)]
        for n in "LR":
            a = sg.skate(n, cell=.0036 * c)
            p += [(sg.sock(n, cell=.0055 * c), 760), (a[0], 1200), (a[1], 108), (a[2], 130), (sg.glove(n, cell=.0036 * c), 1900)]
        return p + [(sg.helmet(cell=.003 * c), 2600), (gear.strap(), 240), (sg.ear_loops(), 480)]
    if kind == "goalie":
        p = [(gear.pants(WIDE, cell=.007 * c, long=.392 if KIND == "skater" else .350), 1300)]
        for n in "LR":
            a = sg.skate(n, True, cell=.0036 * c)
            p += [(sg.sock(n, cell=.0055 * c, fat=.86), 380), (a[0], 700), (a[1], 108), (a[2], 130), (goalie_gear.leg_pad(n, .0045 * c), 2000)]
        b = goalie_gear.blocker("R", .0036 * c)
        m = goalie_gear.mask(.0028 * c)
        return p + [(b[0], 1300), (b[1], 800), (goalie_gear.catcher("L", .0038 * c), 2700), (m[0], 3400)] + [(q, 9999) for q in m[1:]]
    p = [(gear.trousers(cell=.007 * c), 1700)]
    for n in "LR":
        a = sg.skate(n, cell=.0036 * c)
        p += [(a[0], 900), (a[1], 108), (a[2], 130), (gear.hand(n, .0032 * c), 900)]
    return p + [(sg.helmet(cell=.003 * c), 2000), (gear.strap(), 160), (sg.ear_loops(), 480)]


# ---------------------------------------------------------------- UVs


def jersey_uv(v, f, W):
    """Front and back of the shirt side by side on the upper part, a sleeve each below."""
    b = {n: BONES.index(n) for n in BONES}
    arm = {n: W[:, b["arm" + n]] + W[:, b["fore" + n]] + .8 * W[:, b["clav" + n]] for n in "LR"}
    # torso: arc length round an oval, height along the leaning trunk
    ax_o, ax_u = SK["spine"][0], unit(SK["neck"][0] - SK["hips"][0])
    fr = frame(ax_u, V(0, 0, 1))
    q = (v - ax_o) @ fr
    th = np.arctan2(q[:, 0], q[:, 2] - .01)
    tt = np.linspace(0, np.pi / 2, 200)
    arc = np.concatenate([[0], np.cumsum(np.hypot(np.diff(.27 * np.sin(tt)), np.diff(.20 * np.cos(tt))))])
    arc /= arc[-1]
    s = lambda a: np.interp(np.clip(np.abs(a), 0, np.pi / 2), tt, arc) * np.sign(a)
    ty = .39 + .60 * (q[:, 1] + .43) / (.43 + .47)
    uv = np.zeros((len(f), 3, 2))
    c = v[f].mean(1)
    fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    fth = np.arctan2(((c - ax_o) @ fr)[:, 0], ((c - ax_o) @ fr)[:, 2] - .01)
    a = {n: arm[n][f].mean(1) for n in "LR"}
    isarm = np.where(a["L"] > .55, 1, np.where(a["R"] > .55, 2, 0))
    front = np.abs(fth) <= np.pi / 2
    for k in range(3):
        i = f[:, k]
        t = th[i]
        uf = .25 + .24 * s(t)
        tb = np.arctan2(-q[i, 0], -(q[i, 2] - .01))
        ub = .75 + .24 * s(tb)
        uv[:, k, 0] = np.where(front, uf, ub)
        uv[:, k, 1] = ty[i]
    for j, n in ((1, "L"), (2, "R")):
        sel = np.nonzero(isarm == j)[0]
        A, F = loc(v, "arm" + n), loc(v, "fore" + n)
        wf = W[:, b["fore" + n]] / np.maximum(W[:, b["fore" + n]] + W[:, b["arm" + n]], 1e-6)
        out = 1.0 if n == "L" else -1.0
        # angle 0 faces out from the body; the seam runs along the inside
        an = np.arctan2(-A[:, 2] * out, -A[:, 0] * out)
        fo = np.arctan2(-F[:, 2] * out, -F[:, 0] * out)
        zz = np.cos(an) * (1 - wf) + np.cos(fo) * wf, np.sin(an) * (1 - wf) + np.sin(fo) * wf
        phi = np.arctan2(zz[1], zz[0])
        ln = np.where(wf < .5, np.clip(A[:, 1], -.12, .30), .30 + F[:, 1])
        ln = A[:, 1] * (1 - wf) + (.30 + F[:, 1]) * wf
        p = phi[f[sel]]
        p = p[:, :1] + (p - p[:, :1] + np.pi) % (2 * np.pi) - np.pi
        p -= 2 * np.pi * np.round(p.mean(1, keepdims=True) / (2 * np.pi))
        x0 = .25 if n == "L" else .75
        uv[sel, :, 0] = x0 + .235 * np.clip(p / np.pi, -1.05, 1.05)
        uv[sel, :, 1] = .005 + .365 * (1 - np.clip((ln[f[sel]] + .13) / (.13 + .30 + .325), 0, 1))
    return uv


# Texel weight by piece: more for what the camera sees close up.
WEIGHT = {"pants": 1.0, "sock": 1.0, "boot": 1.15, "glove": 1.2, "helmet": 1.35, "mask": 1.35, "pad": 1.0, "blocker": 1.0,
          "catcher": 1.0, "trousers": .8, "hand": 1.1, "holder": .8, "steel": .6, "strap": .8, "cage": .5, "earloop": .6}
if KIND == "goalie":                                    # his pads, gloves and mask are what people look at
    WEIGHT.update(pants=.62, sock=.40, boot=.70, holder=.5, steel=.4, glove=.75, pad=1.30, blocker=1.30, catcher=1.20, mask=1.15, cage=.30, clips=1.2, strap=.5)


def charts(v, f, thresh=.45):
    """Flat charts by region growing on face direction: few islands, little stretch."""
    from collections import deque
    fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    area = np.linalg.norm(fn, axis=1)
    fn = fn / np.maximum(area[:, None], 1e-12)
    edges = {}
    for t, tr in enumerate(f):
        for k in range(3):
            edges.setdefault(tuple(sorted((tr[k], tr[(k + 1) % 3]))), []).append(t)
    nb = [[] for _ in f]
    for e in edges.values():
        if len(e) == 2:
            nb[e[0]].append(e[1])
            nb[e[1]].append(e[0])
    # smooth the directions first so quilting and lace bumps do not split a chart
    sm = fn * area[:, None]
    for _ in range(6):
        sm = np.array([sm[t] + sum((sm[n] for n in nb[t]), np.zeros(3)) for t in range(len(f))])
        sm /= np.maximum(np.linalg.norm(sm, axis=1, keepdims=True), 1e-12)
        sm *= area[:, None]
    sm /= np.maximum(np.linalg.norm(sm, axis=1, keepdims=True), 1e-12)
    lab = -np.ones(len(f), int)
    axes = []
    for t in np.argsort(-area):
        if lab[t] >= 0:
            continue
        c, ax, q = len(axes), sm[t].copy(), deque([t])
        lab[t] = c
        acc = sm[t] * area[t]
        while q:
            u = q.popleft()
            for n in nb[u]:
                if lab[n] < 0 and sm[n] @ ax > thresh:
                    lab[n] = c
                    acc = acc + sm[n] * area[n]
                    ax = acc / np.linalg.norm(acc)
                    q.append(n)
        axes.append(ax)
    # fold crumbs into the neighbour they touch most
    for _ in range(4):
        cnt = np.bincount(lab, minlength=len(axes))
        for t in np.nonzero(cnt[lab] < 14)[0]:
            o = [lab[n] for n in nb[t] if lab[n] != lab[t]]
            if o:
                lab[t] = max(set(o), key=lambda c: cnt[c])
    return lab, axes


def smart_uv(v, f, part, weights, margin, hidden=None):
    """Project each chart along its own direction, then pack all of them into the unit square."""
    isl, uv = [], np.zeros((len(f), 3, 2))
    for k in np.unique(part):
        sel = np.nonzero(part == k)[0]
        lab, axes = charts(v, f[sel])
        for c in np.unique(lab):
            t = sel[lab == c]
            fn = np.cross(v[f[t, 1]] - v[f[t, 0]], v[f[t, 2]] - v[f[t, 0]]).sum(0)
            n = unit(fn if np.linalg.norm(fn) > 1e-12 else axes[c])
            R = frame(V(0, 1, 0) if abs(n[1]) < .9 else V(0, 0, 1), n)
            x = unit(np.cross(V(0, 1, 0) if abs(n[1]) < .9 else V(0, 0, 1), n))
            y = np.cross(n, x)
            P = np.stack([v[f[t]] @ x, v[f[t]] @ y], -1) * weights[k] * (.45 if hidden is not None and hidden[t].mean() > .6 else 1)
            q = P.reshape(-1, 2)
            # lay the chart along its long side
            best = min(np.linspace(0, np.pi / 2, 19), key=lambda a: np.prod(np.ptp(q @ np.array([[np.cos(a), -np.sin(a)], [np.sin(a), np.cos(a)]]), axis=0)))
            P = P @ np.array([[np.cos(best), -np.sin(best)], [np.sin(best), np.cos(best)]])
            P -= P.reshape(-1, 2).min(0)
            w, h = P.reshape(-1, 2).max(0)
            if h > w:
                P = np.stack([P[..., 1], w - P[..., 0]], -1)
                w, h = h, w
            isl.append((t, P, w, h))
    isl.sort(key=lambda i: -i[3])
    lo, hi = .02, 20.0
    pos = None
    for _ in range(26):                                   # the largest scale that still fits
        s = (lo * hi) ** .5
        r = pack([(i[2] * s + margin, i[3] * s + margin) for i in isl])
        if r is None:
            hi = s
        else:
            lo, pos, best = s, r, s
    for (t, P, w, h), (x, y) in zip(isl, pos):
        uv[t] = P * best + V(x, y) + margin / 2
    log("charts", len(isl), "scale", round(best, 3))
    return uv


def pack(sizes):
    """Skyline packing into the unit square: positions, or None."""
    sky, out = [(0.0, 0.0, 1.0)], []
    for w, h in sizes:
        cand = None
        for i in range(len(sky)):
            x = sky[i][0]
            if x + w > 1:
                break
            y, j, left = 0.0, i, w
            while left > 1e-9 and j < len(sky):
                y = max(y, sky[j][1])
                left -= sky[j][2] if j > i else sky[j][2]
                j += 1
            if y + h <= 1 and (cand is None or y + h < cand[1] + h - 1e-9):
                cand = (x, y)
        if cand is None:
            return None
        x, y = cand
        out.append(cand)
        ns = []
        for sx, sy, sw in sky:
            if sx + sw <= x + 1e-12 or sx >= x + w - 1e-12:
                ns.append((sx, sy, sw))
                continue
            if sx < x:
                ns.append((sx, sy, x - sx))
            if sx + sw > x + w:
                ns.append((x + w, sy, sx + sw - x - w))
        ns.append((x, y + h, w))
        ns.sort()
        sky = [ns[0]]
        for a in ns[1:]:
            if abs(a[1] - sky[-1][1]) < 1e-9:
                sky[-1] = (sky[-1][0], sky[-1][1], sky[-1][2] + a[2])
            else:
                sky.append(a)
    return out


def set_uv(ob, uv):
    me = ob.data
    lay = me.uv_layers.active or me.uv_layers.new(name="uv")
    lay.data.foreach_set("uv", uv.reshape(-1))


# ---------------------------------------------------------------- texel work


def raster(uv, size):
    """Per texel: triangle index (or -1) and barycentric weights."""
    tri = -np.ones((size, size), np.int32)
    bary = np.zeros((size, size, 3), np.float32)
    P = uv * size - .5
    lo = np.floor(P.min(1)).astype(int)
    hi = np.ceil(P.max(1)).astype(int)
    for t in range(len(uv)):
        x0, y0 = np.maximum(lo[t], 0)
        x1, y1 = np.minimum(hi[t], size - 1)
        if x1 < x0 or y1 < y0:
            continue
        a, b, c = P[t]
        den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(den) < 1e-9:
            continue
        X, Y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
        w0 = ((b[1] - c[1]) * (X - c[0]) + (c[0] - b[0]) * (Y - c[1])) / den
        w1 = ((c[1] - a[1]) * (X - c[0]) + (a[0] - c[0]) * (Y - c[1])) / den
        w2 = 1 - w0 - w1
        m = (w0 >= -.02) & (w1 >= -.02) & (w2 >= -.02)
        tri[Y[m], X[m]] = t
        bary[Y[m], X[m]] = np.stack([w0[m], w1[m], w2[m]], -1)
    return tri, bary


def pad(img, mask):
    """Fill empty texels from the nearest filled one."""
    i = ndimage.distance_transform_edt(~mask, return_distances=False, return_indices=True)
    return img[i[0], i[1]]


def bake(kind, low, highs, size, extrude, samples):
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    s.cycles.samples = samples
    s.cycles.use_denoising = False
    img = bpy.data.images.new("bk", size, size, alpha=True, float_buffer=False)
    img.colorspace_settings.name = "Non-Color"
    m = bpy.data.materials.new("bk")
    m.use_nodes = True
    nd = m.node_tree.nodes.new("ShaderNodeTexImage")
    nd.image = img
    m.node_tree.nodes.active = nd
    low.data.materials.clear()
    low.data.materials.append(m)
    b = s.render.bake
    b.use_selected_to_active = bool(highs)
    b.cage_extrusion = extrude
    b.max_ray_distance = extrude * 2.5
    b.margin = 6
    b.use_clear = True
    for o in bpy.context.scene.objects:
        o.select_set(False)
    for h in highs:
        h.select_set(True)
    low.select_set(True)
    bpy.context.view_layer.objects.active = low
    bpy.ops.object.bake(type=kind)
    a = np.array(img.pixels[:], np.float32).reshape(size, size, 4)
    bpy.data.images.remove(img)
    return a


def save(a, name):
    Image.fromarray(np.clip(a[::-1] * 255 + .5, 0, 255).astype(np.uint8)).save(f"{OUTDIR}/{KIND}_{name}.png")


# ---------------------------------------------------------------- detail levels


def lods(ob, ratios):
    """[(positions, corner uvs, triangles)] of an object at several collapse ratios."""
    out = []
    for r in ratios:
        m = None
        if r < 1:
            m = ob.modifiers.new("d", "DECIMATE")
            m.ratio = r
            m.use_collapse_triangulate = True
        dg = bpy.context.evaluated_depsgraph_get()
        me = ob.evaluated_get(dg).to_mesh()
        me.calc_loop_triangles()
        v = np.empty(len(me.vertices) * 3)
        me.vertices.foreach_get("co", v)
        lt = np.empty(len(me.loop_triangles) * 3, np.int64)
        me.loop_triangles.foreach_get("loops", lt)
        tv = np.empty(len(me.loop_triangles) * 3, np.int64)
        me.loop_triangles.foreach_get("vertices", tv)
        uv = np.empty(len(me.loops) * 2)
        me.uv_layers.active.data.foreach_get("uv", uv)
        out.append((bl.from_b(v.reshape(-1, 3)), uv.reshape(-1, 2)[lt].reshape(-1, 3, 2), tv.reshape(-1, 3)))
        if m:
            ob.modifiers.remove(m)
    return out


def weld(v, uv, f, attr):
    """One vertex per distinct (vertex, uv): arrays ready for the GPU."""
    key = np.column_stack([f.reshape(-1), np.round(uv.reshape(-1, 2) * 8192).astype(int)])
    u, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    inv = np.asarray(inv).ravel()
    i = u[:, 0]
    return dict(p=v[i], uv=uv.reshape(-1, 2)[first], idx=inv.reshape(-1, 3), **{k: a[i] for k, a in attr.items()})


def finish(levels, hv, hf, hW, use_high_normals):
    tree = cKDTree(hv)
    hn = vnormals(hv, hf)
    res = []
    for v, uv, f in levels:
        d, i = tree.query(v, k=4)
        w = 1 / (d + 1e-4)
        w /= w.sum(1, keepdims=True)
        W = (hW[i] * w[:, :, None]).sum(1)
        n = vnormals(v, f)
        if use_high_normals:
            m = (hn[i] * w[:, :, None]).sum(1)
            m /= np.maximum(np.linalg.norm(m, axis=1, keepdims=True), 1e-6)
            ok = np.einsum("ij,ij->i", m, n) > .35
            n[ok] = m[ok]
        si, sw = top4(W)
        res.append(weld(v, uv, f, dict(n=n, si=si, sw=sw)))
    return res


def main():
    out = {}
    scene = bl.reset()
    # ---- jersey
    J = np.load(f"{OUTDIR}/jersey_{KIND}.npz")
    jv, jf = J["v"], J["f"]
    hob = bl.obj("jh", jv, jf)
    sub = hob.modifiers.new("s", "SUBSURF")
    sub.levels = sub.render_levels = 1 if DRAFT else 2
    hv, hf = bl.arrays(hob)
    bpy.data.objects.remove(hob)
    hv = smooth(hv, hf, 1, .3)
    hv = hv + vnormals(hv, hf) * (gear.drapery(hv) * (.55 if KIND == "official" else 1))[:, None]
    high = bl.obj("jhigh", hv, hf)
    hW = gear.jersey_weights(jv, jf, KIND == "goalie")
    d, i = cKDTree(jv).query(hv, k=3)
    w = 1 / (d + 1e-5)
    hW = (hW[i] * (w / w.sum(1, keepdims=True))[:, :, None]).sum(1)
    lv, lf = bl.decimate(jv, jf, 5200)
    d, i = cKDTree(hv).query(lv)
    uv = jersey_uv(lv, lf, hW[i])
    uv_j = uv
    low = bl.obj("jlow", lv, lf)
    set_uv(low, uv)
    n = bake("NORMAL", low, [high], JSIZE, .02, 1)
    log("jersey normal baked")
    save(n[:, :, :3], "jersey_n")
    L = lods(low, [1, .38, .15])
    out["jersey"] = finish(L, hv, hf, hW, False)
    lows, highs = [low], [high]
    # ---- gear
    P = parts_for(KIND)
    log("parts", [(p["name"], len(p["f"]), t) for p, t in P])
    gl, gh, meta = [], [], []
    for p, t in P:
        v, f = (p["v"], p["f"]) if len(p["f"]) <= t * 1.15 else bl.decimate(p["v"], p["f"], t)
        gl.append((v, f, {"k": np.full(len(v), len(meta))}))
        meta.append(p)
        gh.append(bl.obj("h_" + p["name"], p["v"], p["f"]))
    v, f, at = merge(gl)
    glow = bl.obj("glow", v, f)
    part = at["k"][f[:, 0]].astype(int)
    wt = [next((w for k, w in WEIGHT.items() if p["name"].startswith(k)), .8) for p in meta]
    pick = lambda c, n, k: meta[k]["zone"](c, n)
    fc, fv = v[f].mean(1), vnormals(v, f)[f].mean(1)
    lining = np.zeros(len(f), bool)                       # the backs of pads and the inside of the mask need few texels
    for k, p in enumerate(meta):
        if "fine" in p:
            lining[part == k] = np.isin(pick(fc[part == k], fv[part == k], k), [gear.Z["foam"], gear.Z["liner"]])
    uv = smart_uv(v, f, part, wt, 6 / GSIZE, lining)
    set_uv(glow, uv)
    log("gear low", len(v), len(f))
    fn = vnormals(v, f)

    def texels(size):
        """For every texel in use: its triangle, its place on the piece and which way it faces."""
        tri, bary = raster(uv, size)
        mask = tri >= 0
        T, B = tri[mask], bary[mask][:, :, None]
        return mask, T, (v[f[T]] * B).sum(1), (fn[f[T]] * B).sum(1)

    def spread(fun, *arrays):
        """Run fun over long arrays in pieces, on every core."""
        n = max(1, len(arrays[0]) // 200000)
        with ThreadPool(4) as pool:
            return np.concatenate(pool.starmap(fun, zip(*(np.array_split(a, n) for a in arrays))))

    mask, T, pos, nor = texels(GSIZE)
    zmask, zT, zpos, znor = (mask, T, pos, nor) if ZSIZE == GSIZE else texels(ZSIZE)
    zone = np.zeros(zmask.sum(), np.uint8)
    for k, p in enumerate(meta):
        m = part[zT] == k
        if m.any():
            zone[m] = spread(p["zone"], zpos[m], znor[m])
    zi = np.zeros((ZSIZE, ZSIZE), np.uint8)
    zi[zmask] = zone
    zi = pad(zi, zmask)
    Image.fromarray(zi[::-1]).save(f"{OUTDIR}/{KIND}_gear_zone.png", optimize=True)
    log("zones", {k: int((zone == i).sum()) for k, i in gear.Z.items() if (zone == i).any()})
    # normals part by part, so a glove never picks up the stick arm behind it
    N = np.zeros((GSIZE, GSIZE, 3), np.float32)
    N[:] = (.5, .5, 1)
    covered = np.zeros((GSIZE, GSIZE), bool)
    crease = np.ones((GSIZE, GSIZE), np.float32)
    P3, P2 = v[f], uv
    e1, e2, d1, d2 = P3[:, 1] - P3[:, 0], P3[:, 2] - P3[:, 0], P2[:, 1] - P2[:, 0], P2[:, 2] - P2[:, 0]
    det = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]
    det = np.where(np.abs(det) < 1e-12, 1e-12, det)[:, None]
    TU, TV = (e1 * d2[:, 1:] - e2 * d1[:, 1:]) / det, (e2 * d1[:, :1] - e1 * d2[:, :1]) / det
    for k, p in enumerate(meta):
        if "fine" in p:                                     # read straight from the solid: stitches stay sharp
            m = np.zeros_like(mask)
            m[mask] = part[T] == k
            q = part[T] == k

            def read(x, n, t, fine=p["fine"]):
                e, lap = 6e-4, 0
                n = n / np.linalg.norm(n, axis=1, keepdims=True)
                for step in range(3):                       # walk from the flat triangle to the real surface, then look
                    g = np.zeros_like(x)
                    mid = fine(x) if step == 2 else 0
                    s6 = 0
                    for i in range(3):
                        h = np.zeros(3)
                        h[i] = e
                        a, b = fine(x + h), fine(x - h)
                        g[:, i] = a - b
                        s6 = s6 + a + b
                    if step < 2:
                        x = x - n * np.clip(((s6 / 6) / np.maximum((g * n).sum(1) / (2 * e), .35)), -.003, .003)[:, None]
                    else:
                        lap = (s6 - 6 * mid) / (e * e)
                g /= np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-12)
                tu, tv = TU[t], TV[t]
                tu = tu - n * (tu * n).sum(1, keepdims=True)
                tv = tv - n * (tv * n).sum(1, keepdims=True)
                tu /= np.maximum(np.linalg.norm(tu, axis=1, keepdims=True), 1e-12)
                tv /= np.maximum(np.linalg.norm(tv, axis=1, keepdims=True), 1e-12)
                z = np.maximum((g * n).sum(1), .15)
                r = np.stack([(g * tu).sum(1), (g * tv).sum(1), z], 1)
                r /= np.linalg.norm(r, axis=1, keepdims=True)
                return np.column_stack([r * .5 + .5, np.clip(1 + lap / 1100, .50, 1)])
            r = spread(read, pos[q], nor[q], T[q])
            N[m], crease[m] = r[:, :3], r[:, 3]
            covered |= m
            log("surface of", p["name"])
            continue
        if len(p["f"]) <= P[k][1] * 1.15:
            m = np.zeros_like(mask)
            m[mask] = part[T] == k
            covered |= m
            continue
        sel = part == k
        ids = np.unique(f[sel])
        mp = -np.ones(len(v), int)
        mp[ids] = np.arange(len(ids))
        one = bl.obj("one", v[ids], mp[f[sel]])
        set_uv(one, uv[sel])
        b = bake("NORMAL", one, [gh[k]], GSIZE, .010, 1)
        m = np.zeros_like(mask)
        m[mask] = part[T] == k
        N[m] = b[m][:, :3]
        covered |= m
        bpy.data.objects.remove(one)
    N = pad(N, mask)
    save(N, "gear_n")
    log("gear normals baked")
    # shading in the folds and under the gear, everything together
    for h in gh + highs:
        h.hide_render = True
    low.hide_render = True                                  # hands and pads move clear of the shirt, so it may not darken them
    free = bake("AO", glow, [], GSIZE // 2, .0, 12 if DRAFT else 40)[:, :, 0]
    low.hide_render = False
    ao = bake("AO", glow, [], GSIZE // 2, .0, 12 if DRAFT else 40)[:, :, 0]
    ja = bake("AO", low, [], JSIZE // 2, .0, 12 if DRAFT else 40)[:, :, 0]
    loose = np.zeros_like(mask)
    loose[mask] = np.isin(part[T], [k for k, p in enumerate(meta) if p["name"].startswith(("glove", "blocker", "catcher", "pad", "helmet", "mask", "sock"))])
    ao = np.where(loose[::2, ::2], free, ao)
    ao = pad(ao, mask[::2, ::2] & mask[1::2, 1::2])
    jm = raster(uv_j, JSIZE)[0] >= 0
    ja = pad(ja, jm[::2, ::2] & jm[1::2, 1::2])
    tri, bary = raster(uv_j, JSIZE // 2)                                # folds shade themselves: dark in the valley, light on the crest
    on = tri >= 0
    lift = np.zeros(on.shape)
    lift[on] = gear.drapery((lv[lf[tri[on]]] * bary[on][:, :, None]).sum(1))
    k = JSIZE / 2048
    mean = ndimage.gaussian_filter(lift, 11 * k) / np.maximum(ndimage.gaussian_filter(on.astype(float), 11 * k), 1e-3)
    ja = np.clip(ja * pad(np.where(on, np.clip(1 + (lift - mean) / .0042 * .42, .50, 1.12), 1), on), 0, 1)
    ao = ndimage.gaussian_filter(ao, .8)
    if KIND != "official":
        ao = ndimage.zoom(ao, 2, order=1) * pad(crease, mask)
    save(ao, "gear_ao")
    save(ndimage.gaussian_filter(ja, .8), "jersey_ao")
    log("shading baked")
    hv, hf, ha = merge([(p["v"], p["f"], {"W": p["W"]}) for p in meta])
    # levels per part, so weights and normals come from the same piece
    levels = [[], [], []]
    for k, p in enumerate(meta):
        sel = part == k
        ids = np.unique(f[sel])
        mp = -np.ones(len(v), int)
        mp[ids] = np.arange(len(ids))
        one = bl.obj("one", v[ids], mp[f[sel]])
        set_uv(one, uv[sel])
        small = len(p["f"]) < 260
        r = [1, .55, .25] if small else [1, .36, .14]
        if p["name"].startswith("cage"):
            r = [1, .55, .30]
        for q, g in enumerate(finish(lods(one, r), p["v"], p["f"], p["W"], False)):
            g["part"] = np.full(len(g["p"]), k)
            levels[q].append(g)
        bpy.data.objects.remove(one)
    out["gear"] = []
    for L in levels:
        o, acc = 0, {}
        for g in L:
            for key, a in g.items():
                acc.setdefault(key, []).append(a + (o if key == "idx" else 0))
            o += len(g["p"])
        out["gear"].append({k: np.concatenate(a) for k, a in acc.items()})
    flat = {}
    for name, L in out.items():
        for q, g in enumerate(L):
            log(name, "level", q, len(g["p"]), "verts", len(g["idx"]), "tris")
            for k, a in g.items():
                flat[f"{name}{q}_{k}"] = a
    flat["parts"] = np.array([p["name"] for p in meta])
    np.savez(f"{OUTDIR}/{KIND}.npz", **flat)
    log("done")


main()
