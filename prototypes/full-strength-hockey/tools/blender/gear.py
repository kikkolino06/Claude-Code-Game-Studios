# PROTOTYPE - NOT FOR PRODUCTION
# Question: Is a match more fun when what a player can do depends on where their head is looking?
# Date: 2026-12-27
"""Hockey equipment as signed-distance shapes in bone frames, original designs.

Each builder returns a high-detail part: dict(name, v, f, W, zone). zone(points, normals) names
the colour area of any surface point, so colour edges stay sharp in the baked texture.
"""
import numpy as np
from shapes import *

# Colour areas. The game paints them per team.
Z = {n: i for i, n in enumerate([
    "none", "pants", "pantsStripe", "shell", "shellTrim", "glove", "gloveAccent", "palm", "sock", "sockA", "sockB",
    "boot", "bootAccent", "holder", "steel", "strap", "pad", "padA", "padB", "cage", "foam", "trouser", "tape", "lace",
    "pg00", "pg01", "pg02", "pg10", "pg11", "pg12", "pg20", "pg21", "pg22", "liner", "netgap", "elastic"]
    + [f"pg{a}{b}{c}" for c in "12" for a in "012" for b in "012"])}  # pg..: the goalie's three paint jobs, see goalie_gear.py
S2 = {"L": 1.0, "R": -1.0}
BUILD = {"skater": (1.0, False, 1.0), "goalie": (1.11, False, 1.02), "official": (1.0, True, .9)}  # padding, no pads at all, width of the pants
OUT = {"L": -1.0, "R": 1.0}  # the outside of a leg along its bone's x (leg bones point down, so x points right)


# ---------------------------------------------------------------- body under the jersey


def torso_pads(p, bulk=1.0, slim=False):
    c, s, h = loc(p, "chest"), loc(p, "spine"), loc(p, "hips")
    b = bulk
    if slim:  # an official: no shoulder pads
        d = [ell(c, (0, .07, .01), (.178, .21, .118)), ell(s, (0, .05, .01), (.160, .20, .120)),
             ell(h, (0, .02, 0), (.172, .15, .135))]
        for q in (1, -1):
            d.append(ell(c, (q * .178, .160, 0), (.068, .066, .072)))
            d.append(rcone(c, (0, .205, -.01), (q * .15, .172, 0), .060, .062))
        return sunion(d, .07)
    d = [ell(c, (0, .045, .012), (.180 * b, .205, .126 * b)), ell(s, (0, .05, .013), (.166 * b, .21, .130 * b)),
         ell(h, (0, .02, 0), (.190, .17, .156)), rbox(c, (0, .055, -.060), (.138 * b, .145, .052), .05)]
    for q in (1, -1):
        d.append(ell(c, (q * .196 * b, .138, 0), (.082, .066, .090 * b)))
        d.append(rcone(c, (0, .180, -.022), (q * .17, .148, 0), .050, .060))
    return sunion(d, .050)


def arm_pads(p, n, bulk=1.0, slim=False):
    a, f = loc(p, "arm" + n), loc(p, "fore" + n)
    if slim:
        return sunion([rcone(a, (0, 0, 0), (0, .30, 0), .060, .048), rcone(f, (0, 0, 0), (0, .27, 0), .048, .033)], .03)
    k = bulk
    return sunion([rcone(a, (0, .0, 0), (0, .29, 0), .068 * k, .057 * k), ell(a, (0, .10, .006), (.064 * k, .11, .070 * k)),
                   ell(f, (0, -.004, -.014), (.061 * k, .074, .062 * k)),
                   rcone(f, (0, .02, 0), (0, .25, 0), .055 * k, .042 * k)], .035)


def pants_solid(p, wide=1.0):
    h = loc(p, "hips")
    d = [ell(h, (0, .005, 0), (.216 * wide, .20, .168)), rbox(h, (0, -.03, -.018), (.175 * wide, .12, .134), .09)]
    for n in "LR":
        t, q = loc(p, "thigh" + n), OUT[n]
        leg = sunion([rcone(t, (q * .008, .02, 0), (q * .004, .36, 0), .128 * wide, .120 * wide),
                      ell(t, (q * .012, .19, .036), (.108 * wide, .19, .104)),
                      ell(t, (q * .055 * wide, .13, -.01), (.085, .17, .105))], .05)
        d.append(leg)
    return sunion(d, .045)


# ---------------------------------------------------------------- jersey (start shape for the cloth)


def jersey_start(bulk=1.0, slim=False, cell=.0120, loose=.017):
    """The shirt before it falls: loose round the pads, a V at the neck, sleeves that end inside the glove's cuff."""
    big = bulk > 1.05

    def fn(p):
        h = loc(p, "hips")
        base = torso_pads(p, bulk, slim)
        # below the chest the shirt hangs as one loose tube to the hem
        k = V(.72 if big else .86 if slim else .80, 1, 1)
        top, low = loc(wld(V(0, .02, .0), "chest")[None], "hips")[0], V(0, -.36 if big else -.27, .004)
        r = (bulk if not slim else .97)
        if big:                                                 # over a goalie's chest protector it hangs straight, and longer
            base = smin(base, rcone(h * k, top * k, low, .178, .162), .08)
        else:
            base = smin(base, rcone(h * k, top * k, low, *((.146 * r, .172 * r) if slim else (.139, .160))), .10)
        for n in "LR":
            a, f = loc(p, "arm" + n), loc(p, "fore" + n)
            arm = arm_pads(p, n, bulk, slim)
            tube = rcone(f, (0, .05, -.004), (0, .32, 0), .058 * (bulk if not slim else .92), .040 * (bulk if not slim else .92))
            base = smin(base, smin(arm, tube, .03), .055)
        return base - (loose if not slim else .018)

    v, f = mesh_sdf(fn, (-.62, .55, -.55), (.62, 1.80, .75), cell)
    v, f = biggest(v, f)
    h = loc(v, "hips")
    v, f = clip(v, f, h[:, 1] + (.285 if big else .200) - .018 * np.cos(np.arctan2(h[:, 0], h[:, 2]) * 2))
    nk = loc(v, "neck")
    x, z = nk[:, 0], nk[:, 2] - .012
    a = np.abs(np.arctan2(x, z))
    hole = np.hypot(x, z * .92) - .0720 - .030 * np.clip(1 - a / .62, 0, 1) ** 1.1          # round, with a V in front
    v, f = clip(v, f, np.where(nk[:, 1] > -.14, hole, 1.0))
    for n in "LR":
        fo = loc(v, "fore" + n)
        near = np.hypot(fo[:, 0], fo[:, 2]) < .14
        v, f = clip(v, f, np.where(near, (.194 if not slim else .262) - fo[:, 1], .05))
    return biggest(v, f)


def _keep(v, f, keep):
    f = f[keep[f].all(axis=1)]
    used = np.unique(f)
    m = -np.ones(len(v), int)
    m[used] = np.arange(len(used))
    return v[used], m[f]


def biggest(v, f):
    """Only the largest connected piece."""
    from scipy.sparse.csgraph import connected_components
    _, lab = connected_components(adjacency(len(v), f), directed=False)
    return _keep(v, f, lab == np.bincount(lab).argmax())


def drapery(v):
    """How far each point of a shirt is raised by its folds: pulls from the armpit, breaks in the
    elbow, a twist round the upper arm and slack above the hem."""
    warp = lambda p, k, s: np.sin(p @ V(1.0, .6, -.8) * k + s) + .6 * np.sin(p @ V(-.7, 1.1, .5) * k * 1.7 + 2 * s) + .4 * np.sin(p @ V(.4, -.9, 1.2) * k * 2.9 + 3 * s)
    ridge = lambda u, w=.55: np.exp(-(np.sin(u) / w) ** 2)                       # rounded crest, broad valley
    c, h, d = loc(v, "chest"), loc(v, "hips"), np.zeros(len(v))
    arms = np.zeros(len(v))
    for n in "LR":
        q = S2[n]
        a, o = loc(v, "arm" + n), loc(v, "fore" + n)
        ra, ro = np.hypot(a[:, 0], a[:, 2]), np.hypot(o[:, 0], o[:, 2])
        up = sstep(.13, .10, ra) * sstep(-.02, .06, a[:, 1]) * sstep(.33, .27, a[:, 1])
        lo = sstep(.13, .10, ro) * sstep(-.01, .04, o[:, 1])
        pa, po = np.arctan2(a[:, 0], a[:, 2]), np.arctan2(o[:, 0], o[:, 2])
        d += up * (.0034 * ridge(pa * 1.5 + a[:, 1] * 15 + .55 * warp(v, 14, 1 + q)) * sstep(.02, .10, a[:, 1])
                   + .0040 * ridge((a[:, 1] - .30) * 62 + 1.3 * np.cos(pa - 2.6) + .5 * warp(v, 17, 3 + q)) * sstep(.15, .26, a[:, 1]))
        d += lo * (.0044 * ridge(o[:, 1] * 58 + 1.4 * np.cos(po) + .5 * warp(v, 17, 4 + q)) * sstep(.13, .03, o[:, 1])
                   + .0026 * ridge(po * 1.5 - o[:, 1] * 17 + .5 * warp(v, 13, 5 + q)) * sstep(.04, .10, o[:, 1]) * sstep(.20, .16, o[:, 1]))
        arms = np.maximum(arms, np.maximum(up, lo))
        x, y = c[:, 0] * q - .175, c[:, 1] - .02                                     # pulled from the armpit across the chest and the back
        r, w = np.hypot(x, y), np.arctan2(-x, -y)
        d += (1 - np.maximum(up, lo)) * .0036 * ridge(w * 5.2 + .7 * warp(v, 9, 7 + 2 * q)) * sstep(.05, .10, r) * sstep(.34, .14, r) * (x < .06) * sstep(-.5, .2, w) * sstep(2.3, 1.7, w)
    th = np.arctan2(h[:, 0], h[:, 2])
    skirt = sstep(.10, -.10, h[:, 1]) * (1 - arms)
    d += skirt * .0046 * ridge(th * 5.5 + .8 * warp(v, 8, 11) + h[:, 1] * 4)
    belt = np.exp(-((h[:, 1] - .10) / .075) ** 2) * (1 - arms)
    d += belt * .0030 * ridge(h[:, 1] * 46 + 1.2 * np.sin(th * 3 + 1) + .7 * warp(v, 10, 13))
    return d * 1.9


def jersey_weights(v, f=None, big=False):
    """Torso along the spine, arms along each sleeve, blended over the shoulder."""
    T = chain_weights(v, ["hips", "spine", "chest"], [.10, .10])
    c = loc(v, "chest")
    out = T.copy()
    for n in "LR":
        q = S2[n]
        A = chain_weights(v, ["arm" + n, "fore" + n], [.055])
        a = loc(v, "arm" + n)
        # how far out along the shoulder line, past the arm hole
        along = c[:, 0] * q
        below = np.clip((.165 - c[:, 1]) / .20, 0, 1)
        at = .048 if big else 0                                                    # a chest protector holds the front of the shirt still: only the arm hole gives
        t = sstep(.120 + at + .060 * below, .245 + .6 * at + .035 * below, along + .35 * np.clip(a[:, 1] - .05, 0, .3) * (along > .12))
        t = np.where(along < .06, 0, t)
        # the flank of the skirt hangs beside the sleeve but does not belong to it
        sleeve = np.minimum(rcone(a, (0, 0, 0), (0, .30, 0), 0, 0), rcone(loc(v, "fore" + n), (0, 0, 0), (0, .28, 0), 0, 0))
        t = t * (1 - sstep(.095, .150, sleeve) * sstep(.02, .16, -c[:, 1]))
        cl = BONES.index("clav" + n)
        W = A * 1.0
        out = out * (1 - t[:, None]) + W * t[:, None]
        # the shoulder cap follows the collarbone
        k = np.exp(-((along - .15) / .07) ** 2) * sstep(.05, .16, c[:, 1]) * (along > 0) * .55
        out *= (1 - k[:, None])
        out[:, cl] += k
    h = loc(v, "hips")                                                            # the skirt goes with the thighs under it, as the pants do
    arm = out[:, [BONES.index(b + n) for b in ("arm", "fore", "clav") for n in "LR"]].sum(1)
    down, side = .85 * sstep(.03, .16, .02 - h[:, 1]) * (1 - np.clip(arm * 3, 0, 1)), sstep(-.09, .09, h[:, 0])
    if big:                                                                       # a goalie's shirt stays a column: only its front and back give way to the thighs
        down *= .22 + .78 * np.abs(h[:, 2] / np.maximum(np.hypot(h[:, 0] * .8, h[:, 2]), 1e-4)) ** 1.5
    out *= (1 - down)[:, None]
    out[:, BONES.index("thighL")] += down * side
    out[:, BONES.index("thighR")] += down * (1 - side)
    if f is not None:
        out = smooth(out, f, 6, .5)
    return out / out.sum(axis=1, keepdims=True)


# ---------------------------------------------------------------- pants


def pants(wide=1.0, cell=.007, long=.350):
    def fn(p):
        d = pants_solid(p, wide)
        for n in "LR":
            t = loc(p, "thigh" + n)
            near = np.hypot(t[:, 0], t[:, 2]) - .24
            q = OUT[n]
            cut = np.maximum(plane(t, (0, long, 0), (0, 1, 0)), near)      # the leg opening
            hollow = rcone(t, (q * .004, .20, 0), (q * .004, .60, 0), .100 * wide, (.108 if long < .37 else .102) * wide)
            d = np.where(near < 0, smax(d, plane(t, (0, long, .0), (0, 1, .06)), .012), d)
            d = smax(d, -hollow, .010)
            # quilted panel lines on the thigh guard
            g = np.minimum(np.abs(t[:, 1] - .14 - .25 * np.abs(t[:, 0])), np.abs(t[:, 1] - .255 - .15 * np.abs(t[:, 0])))
            d = d + .0045 * np.exp(-(g / .0045) ** 2) * (t[:, 2] > .02)
            seam = np.abs(np.arctan2(t[:, 0] * q, t[:, 2]) - 1.15) * .13
            d = d + .003 * np.exp(-(seam / .004) ** 2) * (t[:, 1] > .02)
        h = loc(p, "hips")
        return smax(d, plane(h, (0, .11, 0), (0, 1, 0)), .01)

    v, f = mesh_sdf(fn, (-.42, .35, -.42), (.42, 1.15, .42), cell)
    v, f = biggest(v, f)
    v = smooth(v, f, 3, .4)
    rng = np.random.default_rng(3)
    v = v + vnormals(v, f) * folds(v, rng, .0035, 5.5)[:, None]
    h = loc(v, "hips")
    W = np.zeros((len(v), len(BONES)))
    side = sstep(-.05, .05, h[:, 0])
    down = sstep(.03, .16, -(h[:, 1]) + .02)
    W[:, BONES.index("hips")] = 1 - down
    W[:, BONES.index("thighL")] = down * side
    W[:, BONES.index("thighR")] = down * (1 - side)
    W = smooth(W, f, 10, .5)

    def zone(p, n):
        z = np.full(len(p), Z["pants"])
        for s in "LR":
            t, q = loc(p, "thigh" + s), OUT[s]
            mine = (loc(p, "hips")[:, 0] * S2[s]) > 0
            ang = np.arctan2(t[:, 0] * q, t[:, 2])
            band = np.abs(ang - 1.45) * np.hypot(t[:, 0], t[:, 2])
            z[mine & (band < .026) & (t[:, 1] < long + .01)] = Z["pantsStripe"]
        return z
    return dict(name="pants", v=v, f=f, W=W, zone=zone)


def folds(v, rng, amp, freq):
    """Soft random creases from a few stretched waves."""
    s = np.zeros(len(v))
    for i in range(7):
        k = rng.normal(size=3) * freq * (1 + i * .55)
        w = np.sin(v @ k * 2.2 + rng.uniform(0, 6.3) + 1.6 * np.sin(v @ rng.normal(size=3) * freq * 1.3))
        s += (np.abs(w) ** 1.6 * np.sign(w)) / (1 + i * .6)
    return s * amp


# ---------------------------------------------------------------- skates


def _fan(poly, x, flip):
    """Ear-clipped cap of an outline at x."""
    import mathutils
    t = mathutils.geometry.tessellate_polygon([[mathutils.Vector((p[0], p[1], 0)) for p in poly]])
    v = np.column_stack([np.full(len(poly), x), poly[:, 1], poly[:, 0]])
    f = np.array(t, int)
    return v, f[:, ::-1] if flip else f


def slab(poly, thick, round_=.0012):
    """A flat (z, y) outline as a plate of a thickness along x."""
    poly = np.asarray(poly, float)
    if np.sum(poly[:, 0] * np.roll(poly[:, 1], -1) - np.roll(poly[:, 0], -1) * poly[:, 1]) < 0:
        poly = poly[::-1]
    n = len(poly)
    d = np.roll(poly, -1, 0) - np.roll(poly, 1, 0)
    nrm = np.column_stack([d[:, 1], -d[:, 0]]) / np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-9)
    small = poly - nrm * round_
    parts = []
    rings = [(small, -thick / 2), (poly, -thick / 2 + round_), (poly, thick / 2 - round_), (small, thick / 2)]
    v = np.concatenate([np.column_stack([np.full(n, x), q[:, 1], q[:, 0]]) for q, x in rings])
    f = []
    for r in range(3):
        for i in range(n):
            a, b = r * n + i, r * n + (i + 1) % n
            f += [(a, b, a + n), (b, b + n, a + n)]
    parts.append((v, np.array(f), {}))
    for x, fl in ((-thick / 2, True), (thick / 2, False)):
        cv, cf = _fan(small, x, fl)
        parts.append((cv, cf, {}))
    v, f, _ = merge(parts)
    c = v[f].mean(axis=1)
    fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    if np.einsum("ij,ij->i", c - v.mean(axis=0), fn).sum() < 0:
        f = f[:, ::-1]
    return v, f


# ---------------------------------------------------------------- gloves, closed round the stick


GRIP = V(0, .088, -.036)  # where the shaft passes through the hand, along the hand's x


# ---------------------------------------------------------------- helmet

HC = V(0, .060, .012)          # centre of the skull in the head frame
HR = V(.0835, .099, .1055)     # skull radii every face is fitted to under the shell


def visor(nu=26, nv=9):
    """A clear half shield from the brow to the tip of the nose, following the helmet's front."""
    v = []
    for j in range(nv + 1):
        for i in range(nu + 1):
            u = (i / nu * 2 - 1)
            a = u * 1.22
            top, bot = .083 - .020 * u * u, -.022 + .034 * abs(u) ** 2.2
            y = top + (bot - top) * j / nv
            r = 1 + .035 * (j / nv) - .02 * (j / nv) ** 2
            v.append([np.sin(a) * .1085 * r, y, .010 + np.cos(a) * .1330 * r])
    v = np.array(v)
    f = []
    for j in range(nv):
        for i in range(nu):
            a = j * (nu + 1) + i
            f += [(a, a + nu + 1, a + 1), (a + 1, a + nu + 1, a + nu + 2)]
    return wld(v, "head"), np.array(f)


def strap():
    """Chin strap: a ribbon from each side of the helmet, a cup under the chin."""
    pts = np.array([[.091, .002, .010], [.083, -.034, .026], [.066, -.068, .050], [.038, -.092, .080], [0, -.099, .094]])
    pts = np.concatenate([pts, pts[-2::-1] * V(-1, 1, 1)])
    t = np.linspace(0, len(pts) - 1, 41)
    P = np.stack([np.interp(t, np.arange(len(pts)), pts[:, k]) for k in range(3)], 1)
    for _ in range(4):
        P[1:-1] = (P[:-2] + P[2:] + 2 * P[1:-1]) / 4
    T = np.gradient(P, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    outw = P - V(0, -.02, .0)
    outw -= T * np.einsum("ij,ij->i", outw, T)[:, None]
    outw /= np.linalg.norm(outw, axis=1, keepdims=True)
    side = np.cross(T, outw)
    w = np.interp(np.abs(t - 4), [0, .8, 1.4, 4], [.0125, .0115, .0065, .0065])
    v, f = [], []
    for i in range(len(P)):
        for a, b in ((-1, 0), (-.8, 1), (.8, 1), (1, 0)):
            v.append(P[i] + side[i] * a * w[i] + outw[i] * b * .0028)
    for i in range(len(P) - 1):
        for k in range(3):
            a = i * 4 + k
            f += [(a, a + 4, a + 1), (a + 1, a + 4, a + 5)]
    v, f = np.array(v), np.array(f)
    fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    if np.einsum("ij,ij->i", fn, v[f].mean(1) - V(0, -.02, 0)).sum() < 0:
        f = f[:, ::-1]
    v = wld(v, "head")
    return dict(name="strap", v=v, f=f, W=only(len(v), "head"), zone=lambda p, n: np.full(len(p), Z["strap"]))


# ---------------------------------------------------------------- wire


def tube(P, r, k=6):
    T = np.gradient(P, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    a = np.cross(T[0], V(0, 1, 0) if abs(T[0, 1]) < .9 else V(1, 0, 0))
    v, f = [], []
    for i, (p, t) in enumerate(zip(P, T)):                                                          # the frame is carried along, so it never flips
        a = unit(a - t * (a @ t)); b = np.cross(t, a)
        for j in range(k):
            w = 2 * np.pi * j / k
            v.append(p + r * (np.cos(w) * a + np.sin(w) * b))
    for i in range(len(P) - 1):
        for j in range(k):
            a, b = i * k + j, i * k + (j + 1) % k
            f += [(a, b, a + k), (b, b + k, a + k)]
    v, f = np.array(v), np.array(f)
    c, fn = v[f].mean(1), np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    near = P[np.argmin(np.linalg.norm(c[:, None] - P[None], axis=2), axis=1)]
    if np.einsum("ij,ij->i", c - near, fn).sum() < 0:
        f = f[:, ::-1]
    return v, f


# ---------------------------------------------------------------- officials


def trousers(cell=.007):
    def fn(p):
        h = loc(p, "hips")
        d = [ell(h, (0, .0, -.005), (.168, .17, .136))]
        for n in "LR":
            t, s = loc(p, "thigh" + n), loc(p, "shin" + n)
            d.append(sunion([rcone(t, (0, .02, 0), (0, .44, .004), .098, .074), rcone(s, (0, 0, .004), (0, .36, 0), .074, .070)], .03))
        d = sunion(d, .035)
        for n in "LR":
            s = loc(p, "shin" + n)
            near = np.hypot(s[:, 0], s[:, 2]) < .13
            d = np.where(near, smax(d, plane(s, (0, .375, 0), (0, 1, 0)), .006), d)
        return smax(d, plane(h, (0, .11, 0), (0, 1, 0)), .01)
    v, f = mesh_sdf(fn, (-.34, .12, -.45), (.34, 1.12, .42), cell)
    v = smooth(v, f, 3, .4)
    v = v + vnormals(v, f) * folds(v, np.random.default_rng(5), .0040, 6)[:, None]
    side = sstep(-.03, .03, loc(v, "hips")[:, 0])[:, None]
    A = chain_weights(v, ["thighL", "shinL"], [.07])
    B = chain_weights(v, ["thighR", "shinR"], [.07])
    W = A * side + B * (1 - side)
    down = sstep(.02, .15, -loc(v, "hips")[:, 1] + .02)[:, None]
    W = W * down
    W[:, 0] += (1 - down)[:, 0]
    W = smooth(W, f, 8, .5)
    return dict(name="trousers", v=v, f=f, W=W, zone=lambda p, n: np.full(len(p), Z["trouser"]))


def hand(n, cell=.0032):
    """A bare hand, half closed: officials."""
    b, t = "hand" + n, (1.0 if n == "L" else -1.0)

    def fn(p):
        q = loc(p, b) * V(t, 1, 1)
        d = smin(rbox(q, (.002, .044, .0), (.040, .046, .0145), .013), rcone(q, (0, -.05, 0), (0, .01, 0), .027, .028), .02)
        for i, x in enumerate((-.0300, -.0100, .0100, .0295)):
            r, k = (.0078, .0086, .0088, .0084)[i], (-.010, .002, .004, -.002)[i]
            a = [(x, .086, .002), (x, .122 + k, -.010), (x, .138 + k, -.036), (x, .126 + k, -.058)]
            d = smin(d, np.minimum(np.minimum(rcone(q, a[0], a[1], r * 1.1, r), rcone(q, a[1], a[2], r, r * .95)), rcone(q, a[2], a[3], r * .95, r * .85)), .006)
        th = np.minimum(rcone(q, (.030, .018, -.004), (.054, .056, -.020), .0135, .0105), rcone(q, (.054, .056, -.020), (.050, .088, -.034), .0102, .0085))
        return smin(d, th, .012)

    o = SK[b][0] + SK[b][1] @ V(0, .04, 0)
    v, f = mesh_sdf(fn, o - .14, o + .14, cell)
    v, f = biggest(v, f)
    v = smooth(v, f, 2, .35)
    return dict(name="hand" + n, v=v, f=f, W=only(len(v), b), zone=lambda p, nn: np.full(len(p), Z["none"]))
