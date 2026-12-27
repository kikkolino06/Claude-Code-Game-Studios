# PROTOTYPE - NOT FOR PRODUCTION
# Question: Is a match more fun when what a player can do depends on where their head is looking?
# Date: 2026-12-27
"""Skater and goalie sticks as one swept body, and the small parts of a face.

Stick axes: the heel of the blade is the origin on the ice, x runs to the toe, y up, z out of the
forehand face. This is the left-hand shot; the game mirrors it for the right. uv: u round the
section, v from the butt end (0) to the toe (1).
"""
import numpy as np
from shapes import *


def sweep(path, tang, wide, w, t, round_, k=12):
    """A rounded-rectangle section carried along a path. wide: the section's long axis."""
    n = len(path)
    v, uv, f = [], [], []
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
    s /= s[-1]
    a = np.linspace(0, 2 * np.pi, k + 1)
    for i in range(n):
        T = unit(tang[i])
        H = unit(wide[i] - T * np.dot(wide[i], T))
        N = np.cross(T, H)
        # superellipse: squarer for the shaft, rounder at the edges of the blade
        c, q = np.cos(a), np.sin(a)
        e = 2 / round_[i]
        x = np.sign(c) * np.abs(c) ** e * w[i] / 2
        y = np.sign(q) * np.abs(q) ** e * t[i] / 2
        v.append(path[i] + x[:, None] * H + y[:, None] * N)
        uv.append(np.stack([a / (2 * np.pi), np.full(k + 1, s[i])], -1))
    v, uv = np.concatenate(v), np.concatenate(uv)
    m = k + 1
    for i in range(n - 1):
        for j in range(k):
            p = i * m + j
            f += [(p, p + 1, p + m), (p + 1, p + m + 1, p + m)]
    for i, flip in ((0, True), (n - 1, False)):
        c = len(v)
        v = np.vstack([v, path[i][None]])
        uv = np.vstack([uv, [[.5, s[i]]]])
        for j in range(k):
            p = i * m + j
            f.append((c, p + 1, p) if flip else (c, p, p + 1))
    f = np.array(f)
    fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    mid = v[f].mean(1)
    near = path[np.argmin(np.linalg.norm(mid[:, None] - path[None], axis=2), axis=1)]
    if np.einsum("ij,ij->i", mid - near, fn).sum() < 0:
        f = f[:, ::-1]
    # normals shared across the uv seam and the caps' rim
    nn = np.zeros_like(v)
    fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    for q in range(3):
        np.add.at(nn, f[:, q], fn)
    for i in range(n):
        s0 = nn[i * m] + nn[i * m + k]
        nn[i * m] = nn[i * m + k] = s0
    nn /= np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-12)
    return v, f, nn, uv


def stick(kind, detail=1.0):
    """The path runs from the butt end down the shaft, round the heel and along the blade."""
    if kind == "skater":
        L, B, lie, hh, curve, r = 1.45, .300, 47, (.062, .076), .020, .055
        paddle = 0
    else:
        L, B, lie, hh, curve, r = 1.30, .385, 58, (.088, .098), .018, .060
        paddle = .665
    a = np.radians(lie)
    up = V(-np.cos(a), np.sin(a), 0)
    ns, nh, nb = int(16 * detail) + 4, int(9 * detail) + 3, int(16 * detail) + 4
    P, T, W, w, t, rd = [], [], [], [], [], []
    shaft = np.linspace(L, r * 1.3, ns)
    if paddle:
        shaft = np.unique(np.concatenate([np.linspace(L, paddle + .05, ns // 2), [paddle + .03, paddle + .012, paddle - .004, paddle - .03], np.linspace(paddle - .08, r * 1.3, ns // 2)]))[::-1]
    for d in shaft:
        P.append(up * d + V(0, .030, 0))
        T.append(-up)
        W.append(V(np.sin(a), np.cos(a), 0))
        k = float(sstep(paddle + .02, paddle - .02, np.array([d]))[0]) if paddle else 0
        w.append(.030 + (.092 - .030) * k)
        t.append(.0205 + (.026 - .0205) * k)
        rd.append(5.0 if not k else 5.5)
    p0, c0 = P[-1].copy(), np.array([w[-1], t[-1], rd[-1]])
    x1 = .055
    p1 = V(x1, hh[0] / 2, curve * (x1 / B) ** 2.2)
    for i in range(1, nh):                               # the heel
        q = i / nh
        h = q * q * (3 - 2 * q)
        c = up * 0 + V(-.012, .026, 0)
        P.append((1 - q) ** 2 * p0 + 2 * q * (1 - q) * c + q * q * p1)
        T.append(unit((1 - h) * -up + h * V(1, 0, 0)))
        W.append(unit((1 - h) * V(np.sin(a), np.cos(a), 0) + h * V(0, 1, 0)))
        cs = c0 + (V(hh[0], .0105, 4.0) - c0) * h
        w.append(cs[0]); t.append(cs[1]); rd.append(cs[2])
    for i in range(nb):                                  # the blade
        q = i / (nb - 1)
        x = x1 + (B - x1) * (1 - (1 - q) ** 1.35)
        s = x / B
        h = hh[0] + (hh[1] - hh[0]) * s
        cut = np.sqrt(max(0, 1 - max(0, (s - .80) / .2) ** 2.4))
        h *= max(cut, .12)
        rocker = .004 * max(0, s - .6) / .4 + (hh[1] - h) * .28 * (s > .8)
        P.append(V(x, h / 2 + rocker, curve * s ** 2.2))
        T.append(V(1, 0, curve * 2.2 * s ** 1.2 / B))
        W.append(V(0, 1, 0))
        w.append(h); t.append((.0105 - .0045 * s) * (max(cut, .3))); rd.append(4.0)
    k = 12 if detail >= 1 else 8
    return sweep(np.array(P), np.array(T), np.array(W), w, t, rd, k)


def face_parts(B, v, hd, scale):
    """Teeth and tongue of one face, in the head frame."""
    out = {}
    for g in ("helper-upper-teeth", "helper-lower-teeth", "helper-tongue"):
        ids = sorted({i for f in B.groups[g] for i, _ in f})
        mp = {a: i for i, a in enumerate(ids)}
        f = []
        for q in B.groups[g]:
            i = [mp[a] for a, _ in q]
            f += [(i[0], i[1], i[2]), (i[0], i[2], i[3])] if len(i) == 4 else [tuple(i)]
        out[g] = ((v[ids] - hd) * scale, np.array(f))
    return out
