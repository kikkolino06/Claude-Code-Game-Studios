# PROTOTYPE - NOT FOR PRODUCTION
# Question: Is a match more fun when what a player can do depends on where their head is looking?
# Date: 2026-12-27
"""Sticks, visor and teeth: python extras.py <work-dir>"""
import sys
import numpy as np
import bl
import gear
import human
import sticks
from shapes import *

OUTDIR = sys.argv[1]
out = {}
for kind in ("skater", "goalie"):
    for q, d in ((0, 1.6), (1, .7), (2, .2)):
        v, f, n, uv = sticks.stick(kind, d)
        for k, x in (("p", v), ("idx", f), ("n", n), ("uv", uv)):
            out[f"stick_{kind}{q}_{k}"] = x
        print(kind, q, len(v), len(f))
v, f = gear.visor()
out["visor_p"], out["visor_idx"], out["visor_n"] = loc(v, "head"), f, vnormals(loc(v, "head"), f)
B = human.Base()
teeth = []
for F in human.FACES:
    w = human.body_weights(F["eth"], F["old"])
    for k, x in F["t"].items():
        w[k] = w.get(k, 0) + x
    m = B.morph(w)
    P = sticks.face_parts(B, m, B.joint(m, "head"), .095)
    teeth.append(P)
bl.reset()
for g, name, tris in (("helper-upper-teeth", "teethU", 260), ("helper-lower-teeth", "teethL", 240), ("helper-tongue", "tongue", 120)):
    base = np.mean([t[g][0] for t in teeth], 0)
    f = teeth[0][g][1]
    dv, df = bl.decimate(base, f, tris)
    from scipy.spatial import cKDTree
    near = cKDTree(base).query(dv)[1]
    out[name + "_p"] = np.array([t[g][0][near] for t in teeth], np.float32)
    out[name + "_n"] = vnormals(dv, df)
    out[name + "_idx"] = df
    print(name, len(dv), len(df))
np.savez(f"{OUTDIR}/extras.npz", **out)
