# PROTOTYPE - NOT FOR PRODUCTION
# Question: Is a match more fun when what a player can do depends on where their head is looking?
# Date: 2026-12-27
"""Signed-distance modelling helpers, the rest-stance skeleton and mesh utilities.

Axes: x = the character's left, y = up, z = front, metres. Each bone has an origin and a frame
whose columns are X, Y, Z: Y runs along the bone, Z is its front. The game builds the same
frames at run time, so a point keeps its place on the bone.
"""
import math
import numpy as np
from skimage import measure

# ---------------------------------------------------------------- vectors and frames


def V(*a):
    return np.array(a, float)


def unit(a):
    a = np.asarray(a, float)
    return a / np.linalg.norm(a)


def frame(y, z_hint):
    y = unit(y)
    x = unit(np.cross(y, z_hint))
    return np.stack([x, y, np.cross(x, y)], axis=1)


def rot(axis, deg):
    a = math.radians(deg)
    c, s = math.cos(a), math.sin(a)
    return {
        "x": np.array([[1, 0, 0], [0, c, -s], [0, s, c]]),
        "y": np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]]),
        "z": np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]]),
    }[axis]


# ---------------------------------------------------------------- the rest stance

LEN = dict(thigh=0.44, shin=0.43, upper=0.30, fore=0.27, ankle=0.165, hip_x=0.10,
           spine=0.13, chest=0.17, neck=0.215, head=0.10, shoulder_x=0.195, shoulder_y=0.138)


def rest_skeleton():
    """{bone: (origin, frame)} of the modelling stance: knees and elbows bent, slight lean."""
    L, S = LEN, {}
    thigh = lambda s: rot("z", s * 9) @ (rot("x", -34) @ V(0, -1, 0))
    shin = lambda s: rot("z", s * 3) @ (rot("x", 22) @ V(0, -1, 0))
    hip_y = L["ankle"] + 0.43 * math.cos(math.radians(22)) + 0.44 * math.cos(math.radians(34)) * 0.985
    lean = [12, 22, 28, 14, 0]  # hips, spine, chest, neck, head: degrees forward
    up = [rot("x", a) @ V(0, 1, 0) for a in lean]
    fr = [rot("x", a) for a in lean]
    hips = V(0, hip_y, -0.05)
    S["hips"] = (hips, fr[0])
    S["spine"] = (hips + up[0] * L["spine"], fr[1])
    S["chest"] = (S["spine"][0] + up[1] * L["chest"], fr[2])
    S["neck"] = (S["chest"][0] + up[2] * L["neck"], fr[3])
    S["head"] = (S["neck"][0] + up[3] * L["head"], fr[4])
    for n, s in (("L", 1), ("R", -1)):
        co, cf = S["chest"]
        S["clav" + n] = (co + cf @ V(s * 0.03, 0.135, 0.03), frame(cf @ V(s, 0.06, -0.02), cf @ V(0, 0, 1)))
        sh = co + cf @ V(s * L["shoulder_x"], L["shoulder_y"], 0.0)
        ua = unit(V(s * 0.50, -0.74, 0.40))
        el = sh + ua * L["upper"]
        fa = unit(V(-s * 0.18, -0.30, 0.93))
        wr = el + fa * L["fore"]
        crease = unit(fa - ua * np.dot(fa, ua))       # the inside of the elbow
        S["arm" + n] = (sh, frame(ua, crease))
        S["fore" + n] = (el, frame(fa, unit(-ua + fa * np.dot(fa, ua))))
        S["hand" + n] = (wr, frame(fa, V(0, 1, 0.2)))  # Z: the back of the hand
        hp = hips + fr[0] @ V(s * L["hip_x"], -0.03, 0)
        kn = hp + thigh(s) * L["thigh"]
        an = kn + shin(s) * L["shin"]
        S["thigh" + n] = (hp, frame(thigh(s), V(0, 0, 1)))
        S["shin" + n] = (kn, frame(shin(s), V(0, 0, 1)))
        S["foot" + n] = (an, rot("y", s * 8))
    low = min(S["footL"][0][1], S["footR"][0][1]) - L["ankle"]
    return {k: (o - V(0, low, 0), f) for k, (o, f) in S.items()}


SK = rest_skeleton()
BONES = ["hips", "spine", "chest", "neck", "head", "clavL", "armL", "foreL", "handL", "clavR", "armR",
         "foreR", "handR", "thighL", "shinL", "footL", "thighR", "shinR", "footR"]


def loc(p, bone):
    """World points in a bone's frame."""
    o, f = SK[bone]
    return (p - o) @ f


def wld(p, bone):
    o, f = SK[bone]
    return np.asarray(p) @ f.T + o


# ---------------------------------------------------------------- distance functions (points: n x 3)


def rcone(p, a, b, ra, rb):
    a, b = np.asarray(a, float), np.asarray(b, float)
    ba = b - a
    t = np.clip(((p - a) @ ba) / (ba @ ba), 0, 1)
    return np.linalg.norm(p - a - t[:, None] * ba, axis=1) - (ra + (rb - ra) * t)


def ell(p, c, r, R=None):
    q = p - np.asarray(c, float)
    if R is not None:
        q = q @ R
    r = np.asarray(r, float)
    k0 = np.linalg.norm(q / r, axis=1)
    k1 = np.linalg.norm(q / (r * r), axis=1)
    return np.where(k1 > 1e-9, k0 * (k0 - 1) / np.maximum(k1, 1e-9), -r.min())


def rbox(p, c, h, r, R=None):
    q = p - np.asarray(c, float)
    if R is not None:
        q = q @ R
    q = np.abs(q) - (np.asarray(h, float) - r)
    return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(axis=1), 0) - r


def plane(p, c, n):
    return (p - np.asarray(c, float)) @ unit(n)


def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


def sunion(ds, k):
    d = ds[0]
    for e in ds[1:]:
        d = smin(d, e, k)
    return d


# ---------------------------------------------------------------- meshing


def mesh_sdf(fn, lo, hi, cell):
    """Marching cubes of fn over a box: (vertices, triangles), outward facing."""
    lo, hi = np.asarray(lo, float), np.asarray(hi, float)
    n = np.maximum(np.ceil((hi - lo) / cell).astype(int), 4) + 1
    ax = [lo[i] + np.arange(n[i]) * cell for i in range(3)]
    out = np.empty(n, np.float32)
    yz = np.stack(np.meshgrid(ax[1], ax[2], indexing="ij"), -1).reshape(-1, 2)
    step = max(1, int(400000 / len(yz)))
    for i in range(0, n[0], step):
        xs = ax[0][i:i + step]
        p = np.empty((len(xs) * len(yz), 3))
        p[:, 0] = np.repeat(xs, len(yz))
        p[:, 1:] = np.tile(yz, (len(xs), 1))
        out[i:i + step] = fn(p).reshape(len(xs), n[1], n[2])
    v, f, _, _ = measure.marching_cubes(out, 0.0, spacing=(cell,) * 3, gradient_direction="ascent")
    return v + lo, f[:, ::-1] if _inward(v, f) else f


def _inward(v, f):
    a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
    return np.einsum("ij,ij->i", a, np.cross(b, c)).sum() < 0


def vnormals(v, f):
    n = np.zeros_like(v)
    fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    for i in range(3):
        np.add.at(n, f[:, i], fn)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def adjacency(nv, f):
    from scipy.sparse import coo_matrix
    i = np.concatenate([f[:, 0], f[:, 1], f[:, 2], f[:, 1], f[:, 2], f[:, 0]])
    j = np.concatenate([f[:, 1], f[:, 2], f[:, 0], f[:, 0], f[:, 1], f[:, 2]])
    a = coo_matrix((np.ones(len(i)), (i, j)), shape=(nv, nv)).tocsr()
    a.data[:] = 1
    return a


def smooth(x, f, n=5, lam=0.5):
    """Laplacian smoothing of any per-vertex array."""
    a = adjacency(len(x), f)
    d = np.maximum(np.asarray(a.sum(axis=1)).ravel(), 1)
    x = x.astype(float).copy()
    for _ in range(n):
        x += lam * ((a @ x) / (d[:, None] if x.ndim > 1 else d) - x)
    return x


def merge(parts):
    """Join [(v, f, {attr: array})] into one, keeping attributes."""
    vs, fs, at, o = [], [], {}, 0
    for v, f, a in parts:
        vs.append(v)
        fs.append(f + o)
        o += len(v)
        for k, x in a.items():
            at.setdefault(k, []).append(x)
    return np.concatenate(vs), np.concatenate(fs), {k: np.concatenate(x) for k, x in at.items()}


def mirror(v, f, at):
    """The other side of the body: x flipped, faces turned, L and R bone weights swapped."""
    w = v * V(-1, 1, 1)
    a2 = dict(at)
    if "W" in at:
        perm = [BONES.index(b[:-1] + {"L": "R", "R": "L"}[b[-1]]) if b[-1] in "LR" else i for i, b in enumerate(BONES)]
        a2["W"] = at["W"][:, perm]
    if "N" in at:
        a2["N"] = at["N"] * V(-1, 1, 1)
    return w, f[:, ::-1], a2


# ---------------------------------------------------------------- skin weights


def only(n, bone):
    W = np.zeros((n, len(BONES)))
    W[:, BONES.index(bone)] = 1
    return W


def sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def chain_weights(v, chain, widths):
    """Weights along a chain of bones (each ends where the next begins), blended round each joint."""
    n = len(chain)
    W = np.zeros((len(v), len(BONES)))
    keep = np.ones(len(v))
    for i in range(n):
        if i == n - 1:
            W[:, BONES.index(chain[i])] += keep
            break
        o, f = SK[chain[i + 1]]
        a = unit(SK[chain[i]][1][:, 1] + f[:, 1])
        t = sstep(-widths[i], widths[i], (v - o) @ a)
        W[:, BONES.index(chain[i])] += keep * (1 - t)
        keep = keep * t
    return W


def top4(W):
    """Keep the four strongest weights: (indices n x 4, weights n x 4)."""
    i = np.argsort(-W, axis=1)[:, :4]
    w = np.take_along_axis(W, i, 1)
    w = np.where(w < 0.02, 0, w)
    return i, w / np.maximum(w.sum(axis=1, keepdims=True), 1e-9)


# ---------------------------------------------------------------- lines, seams and grain


def bump(d, w):
    return np.exp(-(d / w) ** 2)


def inside(P, u, v):
    """Which points (u, v) lie in the polygon P."""
    P = np.asarray(P, float)
    c = np.zeros(len(u), bool)
    for (x0, y0), (x1, y1) in zip(P, np.roll(P, -1, 0)):
        if y0 == y1:
            continue
        c ^= ((y0 > v) != (y1 > v)) & (u < (x1 - x0) * (v - y0) / (y1 - y0) + x0)
    return c


def polyline(P, x, y):
    """Distance to a line of points, and how far along it."""
    P = np.asarray(P, float)
    best, at, L = np.full(len(x), 9.0), np.zeros(len(x)), 0.0
    for a, b in zip(P[:-1], P[1:]):
        d, l = b - a, np.linalg.norm(b - a)
        t = np.clip(((x - a[0]) * d[0] + (y - a[1]) * d[1]) / (l * l), 0, 1)
        r = np.hypot(x - a[0] - t * d[0], y - a[1] - t * d[1])
        at = np.where(r < best, L + t * l, at)
        best = np.minimum(best, r)
        L += l
    return best, at


def stitched(d, s, pitch=.0075):
    """Height of a sewn seam: the leather pulled in, the thread lying on it."""
    t = np.abs((s / pitch) % 1 - .5)
    return -.0011 * bump(d, .0026) + .0012 * bump(d, .0012) * sstep(.46, .34, t)


def rrect(x, y, hx, hy, r):
    a, b = np.abs(x) - hx + r, np.abs(y) - hy + r
    return np.hypot(np.maximum(a, 0), np.maximum(b, 0)) + np.minimum(np.maximum(a, b), 0) - r


def grain(p, size=.0022, h=.00006):
    """The fine pebble of synthetic leather."""
    q = p / size
    return h * (np.sin(q[:, 0] * 2.1 + 1.7 * np.sin(q[:, 1] * 1.3)) * np.sin(q[:, 1] * 2.3 + 1.9 * np.sin(q[:, 2] * 1.7)) + np.sin(q[:, 2] * 2.2 + 1.3 * np.sin(q[:, 0] * 1.9)) * .6)


def soft(x, k):
    """A bend that starts gently: 0 below nought, x above."""
    return k * np.logaddexp(0, x / k)


def clip(v, f, g):
    """Cut a mesh along g = 0 and keep the side where g is positive; the new edge is smooth, not stepped."""
    s = g > 0
    new, cut = {}, []
    pts = list(v)

    def mid(a, b):
        k = (min(a, b), max(a, b))
        if k not in new:
            t = np.clip(g[a] / (g[a] - g[b]), .02, .98)
            new[k] = len(pts)
            pts.append(v[a] + (v[b] - v[a]) * t)
        return new[k]
    keep = f[s[f].all(1)]
    for t in f[s[f].any(1) & ~s[f].all(1)]:
        t = list(t)
        while not (s[t[0]] and not s[t[2]]):                      # turn it until the kept corners come first
            t = t[1:] + t[:1]
        if s[t[1]]:
            p, q = mid(t[1], t[2]), mid(t[2], t[0])
            cut += [(t[0], t[1], p), (t[0], p, q)]
        else:
            cut.append((t[0], mid(t[0], t[1]), mid(t[2], t[0])))
    f = np.concatenate([keep, np.array(cut, int).reshape(-1, 3)])
    pts = np.array(pts)
    used = np.unique(f)
    m = -np.ones(len(pts), int)
    m[used] = np.arange(len(used))
    return pts[used], m[f]
