# PROTOTYPE - NOT FOR PRODUCTION
# Question: Is a match more fun when what a player can do depends on where their head is looking?
# Date: 2026-12-27
"""Write the building as FBX for Unreal: python export_arena.py <dump-dir> <out-dir>

dump-dir holds arena.json and arena/ from arena.js. Writes <out-dir>/Arena/SM_*.fbx, Arena/arena.json (what each
material looks like, where the lamps hang) and <out-dir>/Textures/T_Arena_*. Units are centimetres.
"""
import base64
import json
import os
import shutil
import sys
import bpy
import numpy as np
from PIL import Image

DUMP, OUT = sys.argv[1:3]
A = json.load(open(f"{DUMP}/arena.json"))
os.makedirs(f"{OUT}/Arena", exist_ok=True)
arr = lambda b, n, t="<f4": np.frombuffer(base64.b64decode(b), t).reshape(-1, n)
to_b = lambda p: np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1)


def mesh(name, parts):
    """One object from several pieces, each with its own material: [(material, points, normals, uv, triangles)]."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.unit_settings.system, s.unit_settings.scale_length = "METRIC", .01
    V, N, U, F, M, at = [], [], [], [], [], 0
    m = bpy.data.meshes.new(name)
    for k, (mat, p, n, u, i) in enumerate(parts):
        m.materials.append(bpy.data.materials.new(mat))
        V.append(to_b(p) * 100), N.append(to_b(n)), U.append(u), F.append(i.astype(int) + at), M.append(np.full(len(i), k))
        at += len(p)
    V, N, U, F, M = (np.concatenate(q) for q in (V, N, U, F, M))
    m.from_pydata(V.tolist(), [], F.tolist())
    m.polygons.foreach_set("material_index", M.astype(np.int32))
    uv = m.uv_layers.new(name="UVMap")
    uv.data.foreach_set("uv", U[F.ravel()].astype(np.float32).ravel())
    m.polygons.foreach_set("use_smooth", np.ones(len(F), bool))
    m.normals_split_custom_set(N[F.ravel()].tolist())
    o = bpy.data.objects.new(name, m)
    s.collection.objects.link(o)
    f = f"{OUT}/Arena/{name}.fbx"
    bpy.ops.export_scene.fbx(filepath=f, object_types={"MESH"}, use_mesh_modifiers=False, mesh_smooth_type="FACE", axis_forward="-Z", axis_up="Y", bake_anim=False)
    print(name, len(V), "points", len(F), "triangles", os.path.getsize(f) // 1024, "K", flush=True)


solid, glass, seats, looks = [], [], [], {}
for k, q in enumerate(A["meshes"]):
    n = f"M_Arena_{k:02d}"
    looks[n] = {a: q[a] for a in ("color", "rough", "metal", "alpha", "glow", "two")}
    looks[n]["map"] = f"T_Arena_{q['map']:02d}" if q["map"] >= 0 else None
    piece = (n, arr(q["p"], 3), arr(q["n"], 3), arr(q["u"], 2), arr(q["i"], 3, "<u4"))
    (seats if q["seat"] else glass if q["alpha"] < 1 else solid).append(piece)
mesh("SM_Hall", solid)
mesh("SM_Glass", glass)
mesh("SM_Seats", seats)
p, w, h = arr(A["ice"]["p"], 3), *A["ice"]["span"]
up = np.zeros_like(p)
up[:, 1] = 1
mesh("SM_Ice", [("M_Ice", p, up, np.stack([p[:, 0] / w + .5, .5 - p[:, 2] / h], 1), arr(A["ice"]["i"], 3, "<u4"))])
for f in sorted(os.listdir(f"{DUMP}/arena")):
    if f.startswith("map"):
        Image.open(f"{DUMP}/arena/{f}").convert("RGB").save(f"{OUT}/Textures/T_Arena_{int(f[3:-4]):02d}.jpg", quality=92)
shutil.copy(f"{DUMP}/arena/ice.jpg", f"{OUT}/Textures/T_Arena_Ice.jpg")
json.dump(dict(materials=looks, lamps=A["lamps"]), open(f"{OUT}/Arena/arena.json", "w"), indent=1)
