# PROTOTYPE - NOT FOR PRODUCTION
# Question: Is a match more fun when what a player can do depends on where their head is looking?
# Date: 2026-12-27
"""Write the building as FBX for Unreal: python export_arena.py <dump-dir> <out-dir>

dump-dir holds arena.json and arena/ from arena.js. Writes <out-dir>/Arena/SM_*.fbx, <out-dir>/Textures/T_Arena_* and
T_Crowd_*, and for the game Content/Data/looks.txt (what each material looks like) and crowd.bin (who sits where).
Units are centimetres.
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


def mesh(name, parts, second=None):
    """One object from several pieces, each with its own material: [(material, points, normals, uv, triangles)].
    second: another set of texture coordinates, one for every point."""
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
    if second is not None:
        m.uv_layers.new(name="UVPart").data.foreach_set("uv", second[F.ravel()].astype(np.float32).ravel())
    m.polygons.foreach_set("use_smooth", np.ones(len(F), bool))
    m.normals_split_custom_set(N[F.ravel()].tolist())
    o = bpy.data.objects.new(name, m)
    s.collection.objects.link(o)
    f = f"{OUT}/Arena/{name}.fbx"
    bpy.ops.export_scene.fbx(filepath=f, object_types={"MESH"}, use_mesh_modifiers=False, mesh_smooth_type="FACE", axis_forward="-Z", axis_up="Y", bake_anim=False)
    print(name, len(V), "points", len(F), "triangles", os.path.getsize(f) // 1024, "K", flush=True)


cap = min(range(len(A["meshes"])), key=lambda k: sum(abs(a - b) for a, b in zip(A["meshes"][k]["color"], A["cap"])) + 9 * (A["meshes"][k]["map"] >= 0 or A["meshes"][k]["glow"]))   # the rail in the home club's colour
SCREEN = 8                                                              # pictures 8 and 9: the scoreboard and the ribbon of light
assert all(Image.open(f"{DUMP}/arena/map{i}.png").size == (256, 416) for i in range(2, SCREEN))                  # the six banners
solid, glass, seats, looks = [], [], [], {}
for k, q in enumerate(A["meshes"]):
    n = f"M_Arena_{k:02d}"
    if q["map"] >= SCREEN:
        n = ("M_Board", "M_Ribbon")[q["map"] - SCREEN]                  # the game paints these while it runs
    elif 2 <= q["map"] < SCREEN:
        n = f"M_Banner_{q['map'] - 2}"
    elif q["seat"]:
        n = "M_Chairs"
    elif q["net"]:
        n = "M_Netting"
    elif k == cap:
        n = "M_Cap"
    else:
        looks[n] = {a: q[a] for a in ("color", "rough", "metal", "alpha", "glow")}
        looks[n]["map"] = f"T_Arena_{q['map']:02d}" if q["map"] >= 0 else "-"
    piece = (n, arr(q["p"], 3), arr(q["n"], 3), arr(q["u"], 2), arr(q["i"], 3, "<u4"))
    (seats if q["seat"] else glass if q["alpha"] < 1 or q["net"] else solid).append(piece)
mesh("SM_Hall", solid)
mesh("SM_Glass", glass)
mesh("SM_Seats", seats)
p, w, h = arr(A["ice"]["p"], 3), *A["ice"]["span"]
up = np.zeros_like(p)
up[:, 1] = 1
mesh("SM_Ice", [("M_Ice", p, up, np.stack([p[:, 0] / w + .5, .5 - p[:, 2] / h], 1), arr(A["ice"]["i"], 3, "<u4"))])
# one spectator: a card for the body and one for the head; M_Crowd turns them to the camera
q = np.array([[-.5, 0], [.5, 0], [-.5, 1], [.5, 1]])
p = np.array([[x * 1.28, y * 2.4, 0] for x, y in q] + [[x * .34, 1 + y * .34, 0] for x, y in q])
mesh("SM_Fan", [("M_Crowd", p, np.tile([[0, 0, 1.0]], (8, 1)), np.concatenate([q + (.5, 0)] * 2), np.array([[0, 1, 2], [2, 1, 3], [4, 5, 6], [6, 5, 7]]))], np.array([[0, 0]] * 4 + [[1, 0]] * 4, float))
for f in sorted(os.listdir(f"{DUMP}/arena")):
    if f.startswith("map") and int(f[3:-4]) < 2:
        Image.open(f"{DUMP}/arena/{f}").convert("RGB").save(f"{OUT}/Textures/T_Arena_{int(f[3:-4]):02d}.jpg", quality=92)
for k in ("body", "mask", "head"):
    Image.open(f"{DUMP}/arena/crowd_{k}.png").convert("RGB" if k == "mask" else "RGBA").save(f"{OUT}/Textures/T_Crowd_{k.title()}.png")
Image.open(f"{DUMP}/arena/grain.png").convert("RGB").save(f"{OUT}/Textures/T_Ice_Grain.png")
shutil.copy(f"{DUMP}/arena/crowd.bin", f"{OUT}/Content/Data/crowd.bin")
shutil.copy(f"{DUMP}/arena/crowd.json", f"{OUT}/Arena/crowd.json")
with open(f"{OUT}/Content/Data/looks.txt", "w") as f:
    f.write("# name, red green blue, roughness, metal, opacity, shines by itself, picture. Made by tools/unreal/export_arena.py\n")
    for n, q in looks.items():
        f.write(" ".join([n, *(f"{v:.4g}" for v in (*q["color"], q["rough"], q["metal"], q["alpha"])), str(int(q["glow"])), q["map"]]) + "\n")
