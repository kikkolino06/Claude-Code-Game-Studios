# PROTOTYPE - NOT FOR PRODUCTION
# Question: Is a match more fun when what a player can do depends on where their head is looking?
# Date: 2026-12-27
"""Let a shirt fall over its wearer: python drape.py skater|goalie|official <work-dir>

Writes <work-dir>/jersey_<kind>.npz, which build_body.py turns into the game's meshes.
"""
import sys
import time
import numpy as np
import bl
import gear
from shapes import *

kind, OUTDIR = sys.argv[1], sys.argv[2]
bulk, slim, wide = gear.BUILD[kind]
t0 = time.time()
bl.reset()
jv, jf = gear.jersey_start(bulk, slim, cell=.0125)


def body(p):
    d = [gear.torso_pads(p, bulk, slim), gear.pants_solid(p, wide) - .004 if not slim else ell(loc(p, "hips"), (0, 0, -.005), (.184, .17, .15))]
    for n in "LR":
        d.append(gear.arm_pads(p, n, bulk, slim))
    return sunion(d, .03)


bv, bf = mesh_sdf(body, (-.65, .5, -.55), (.65, 1.75, .8), .018)
nk = loc(jv, "neck")
r = np.hypot(nk[:, 0], nk[:, 2])
pin = np.clip((.128 - r) / .03, 0, 1) * (nk[:, 1] > -.14)                 # sewn collar and cuffs keep their shape
for n in "LR":
    q = loc(jv, "fore" + n)
    pin = np.maximum(pin, np.clip((q[:, 1] - .195) / .02, 0, 1) * (np.hypot(q[:, 0], q[:, 2]) < .13) * .8)
v, f = bl.cloth(jv, jf, [(bv, bf)], frames=30, pin=pin, shrink=-.05, mass=.22, stiff=14, bend=1.2)
v0 = v
for _ in range(2):                                                          # iron out dents smaller than a finger, keep the falls of the cloth
    v = smooth(v, f, 5, .5)
    v = v + (v - smooth(v, f, 5, .5)) * .9

# the skirt: no bunches at the waist, it hangs from the ribs to an even hem; and the sleeves end inside the gloves' cuffs
h = loc(v, "hips")
fo = {n: loc(v, "fore" + n) for n in "LR"}
trunk = (np.minimum(*[np.where(q[:, 1] > -.12, np.hypot(q[:, 0], q[:, 2]), 9) for q in fo.values()]) > .11) & (np.abs(h[:, 0]) < .30)
soft = (1 - sstep(-.10, .13, h[:, 1])) * trunk
e = np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1)
u, c = np.unique(e, axis=0, return_counts=True)
ring = u[c == 1]
ring = ring[soft[ring].min(1) > .5]
nb = np.zeros((len(v), 2), int)
seen = np.zeros(len(v), int)
for a, b in ring:
    for p, q in ((a, b), (b, a)):
        nb[p, min(seen[p], 1)] = q
        seen[p] += 1
on = seen == 2
A = adjacency(len(v), f)
deg = np.maximum(np.asarray(A.sum(1)).ravel(), 1)[:, None]


def out_of(v, gap):
    d = body(v)
    k = 1e-3
    g = np.stack([(body(v + V(*(k * (j == i) for j in range(3)))) - d) / k for i in range(3)], 1)
    return v + g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-9) * np.clip(gap - d, 0, .05)[:, None]


for turn in range(5):
    for _ in range(45):
        m = A @ v / deg
        m[on] = v[nb[on]].mean(1)
        v = v + (m - v) * (.5 * soft)[:, None]
    v = np.where(soft[:, None] > .02, out_of(v, .012 + .010 * soft), v)
for _ in range(6):
    m = A @ v / deg
    m[on] = v[nb[on]].mean(1)
    v = v + (m - v) * (.5 * soft)[:, None]
if not slim:
    for n in "LR":
        q = loc(v, "fore" + n)
        r = np.hypot(q[:, 0], q[:, 2])
        most = np.interp(q[:, 1], [.06, .12, .17, .25], [.30, .070, .056, .050])
        k = np.where((q[:, 1] > .06) & (r < .16), np.minimum(1, most / np.maximum(r, 1e-6)), 1)
        q = q * np.stack([k, np.ones(len(k)), k], 1)
        v = np.where((k < 1)[:, None], wld(q, "fore" + n), v)
# the collar is a band of its own, a little proud of the shirt
rim = np.zeros(len(v), bool)
e = np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1)
u, c = np.unique(e, axis=0, return_counts=True)
rim[u[c == 1].ravel()] = True
v[rim] = .5 * (v[rim] + v0[rim])
rim &= loc(v, "neck")[:, 1] > -.16
d = np.linalg.norm(v[:, None] - v[rim][None], axis=2).min(1)
v = v + vnormals(v, f) * (.0042 * sstep(.030, .024, d))[:, None]
np.savez(f"{OUTDIR}/jersey_{kind}.npz", v=v, f=f)
print(kind, len(v), len(f), round(time.time() - t0, 1), "moved", round(float(np.abs(v - jv).max()), 3))
