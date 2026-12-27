# PROTOTYPE - NOT FOR PRODUCTION
# Question: Is a match more fun when what a player can do depends on where their head is looking?
# Date: 2026-12-27
"""Write the players, heads, sticks and clips as FBX for Unreal, with Blender's own exporter:

  python export_unreal.py <dump-dir> <models-dir> <clips.json> <out-dir> people|heads|clips [part/of]

dump-dir comes from dump.js, clips.json from record.js, models-dir holds heads.npz and extras.npz from tools/blender.
Units are centimetres. The skeleton: root on the ice, 19 bones, and a bone for the stick.
"""
import base64
import json
import math
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "blender"))
import bpy
import mathutils
import numpy as np
from PIL import Image
import faces
import human

DUMP, MODELS, CLIPS, OUT, WHAT = sys.argv[1:6]
PART = [int(v) for v in sys.argv[6].split("/")] if len(sys.argv) > 6 else [0, 1]
G = json.load(open(f"{DUMP}/geometry.json"))
H, X, LK = (np.load(f"{MODELS}/{n}.npz", allow_pickle=True) for n in ("heads", "extras", "looks"))
BONES = G["bones"]
PARENT = dict(hips="root", spine="hips", chest="spine", neck="chest", head="neck", stick="root")
for s in "LR":
    PARENT.update({f"clav{s}": "chest", f"arm{s}": f"clav{s}", f"fore{s}": f"arm{s}", f"hand{s}": f"fore{s}", f"thigh{s}": "hips", f"shin{s}": f"thigh{s}", f"foot{s}": f"shin{s}"})
ORDER = ["root", "hips", "spine", "chest", "neck", "head"] + [f"{b}{s}" for s in "LR" for b in ("clav", "arm", "fore", "hand", "thigh", "shin", "foot")] + ["stick"]
CM = 100.0
AX = np.array([[1, 0, 0, 0], [0, 0, -1, 0], [0, 1, 0, 0], [0, 0, 0, 1]], float)     # the game's y up to Blender's z up


def arr(b, n=1, t="<f4"):
    a = np.frombuffer(base64.b64decode(b), t)
    return a.reshape(-1, n) if n > 1 else a


def mat(o, f):
    m = np.eye(4)
    m[:3, 0], m[:3, 1], m[:3, 2], m[:3, 3] = f[0:3], f[3:6], f[6:9], np.asarray(o) * CM
    return m


def to_b(p):
    p = np.asarray(p, float) * CM
    return np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1)


C = json.load(open(CLIPS))
STICK0 = None
for c in C["clips"]:
    if c["name"] == "Skater_Stride":
        r = arr(c["data"], c["width"])[0]
        STICK0 = (r[4 + 19 * 12 + 1:][:3], r[4 + 19 * 12 + 4:][:9])
REST = {b: mat(G["rest"][b]["o"], G["rest"][b]["f"]) for b in BONES}
REST["root"], REST["stick"] = np.eye(4), mat(*STICK0)


def scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.unit_settings.system, s.unit_settings.scale_length, s.render.fps = "METRIC", .01, C["fps"]
    a = bpy.data.objects.new("Armature", bpy.data.armatures.new("Skeleton"))
    s.collection.objects.link(a)
    bpy.context.view_layer.objects.active = a
    bpy.ops.object.mode_set(mode="EDIT")
    for b in ORDER:
        e = a.data.edit_bones.new(b)
        e.head, e.tail = (0, 0, 0), (0, 9, 0)
        e.matrix = mathutils.Matrix((AX @ REST[b]).tolist())
        if b in PARENT:
            e.parent = a.data.edit_bones[PARENT[b]]
    bpy.ops.object.mode_set(mode="OBJECT")
    return a


def material(name, colour=None, normal=None, orm=None, rgb=None, rough=.5, metal=0.0, alpha=1.0):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t, p = m.node_tree, next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    p.inputs["Roughness"].default_value, p.inputs["Metallic"].default_value, p.inputs["Alpha"].default_value = rough, metal, alpha

    def tex(f, data):
        n = t.nodes.new("ShaderNodeTexImage")
        n.image = bpy.data.images.load(f"{OUT}/Textures/{f}", check_existing=True)
        if data:
            n.image.colorspace_settings.name = "Non-Color"
        return n
    if rgb is not None:
        p.inputs["Base Color"].default_value = (*[(v / 255) ** 2.2 for v in rgb], 1)
    colour, normal, orm = (f if f and os.path.exists(f"{OUT}/Textures/{f}") else None for f in (colour, normal, orm))   # club colours are painted by the game
    if colour:
        t.links.new(tex(colour, False).outputs[0], p.inputs["Base Color"])
    if normal:
        n = t.nodes.new("ShaderNodeNormalMap")
        t.links.new(tex(normal, True).outputs[0], n.inputs["Color"])
        t.links.new(n.outputs[0], p.inputs["Normal"])
    if orm:
        q = t.nodes.new("ShaderNodeSeparateColor")
        t.links.new(tex(orm, True).outputs[0], q.inputs[0])
        t.links.new(q.outputs[1], p.inputs["Roughness"])
        t.links.new(q.outputs[2], p.inputs["Metallic"])
    return m


def mesh(name, rig, pieces, shapes=None):
    """pieces: (points, normals, uv, triangles, material, {bone: weight array}, and perhaps a second uv for every corner).
    shapes: {name: offsets of all points}."""
    n0, V, N, T, W, MI, UV, U2, mats = 0, [], [], [], {}, [], [], [], []
    for p, nr, uv, tri, m, w, *more in pieces:
        U2.append(more[0] if more else np.zeros((len(tri) * 3, 2)))
        k = len(p)
        V.append(p); N.append(nr); T.append(np.asarray(tri) + n0); MI += [len(mats)] * len(tri); mats.append(m)
        UV.append(uv if uv is not None else np.full((k, 2), .5))
        for b, a in w.items():
            W.setdefault(b, []).append((np.arange(k) + n0, a))
        n0 += k
    V, N, T, UV = np.concatenate(V), np.concatenate(N), np.concatenate(T), np.concatenate(UV)
    me = bpy.data.meshes.new(name)
    me.from_pydata(to_b(V).tolist(), [], T.tolist())
    for m in mats:
        me.materials.append(m)
    me.polygons.foreach_set("material_index", MI)
    me.polygons.foreach_set("use_smooth", [True] * len(T))
    me.uv_layers.new(name="UVMap").data.foreach_set("uv", UV[T.reshape(-1)].reshape(-1).astype(np.float32))
    if any(len(q) > 6 for q in pieces):
        me.uv_layers.new(name="UVMask").data.foreach_set("uv", np.concatenate(U2).reshape(-1).astype(np.float32))
    nb = np.stack([N[:, 0], -N[:, 2], N[:, 1]], 1)
    me.normals_split_custom_set_from_vertices((nb / np.maximum(np.linalg.norm(nb, axis=1, keepdims=True), 1e-9)).tolist())
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    for b, l in W.items():
        g = o.vertex_groups.new(name=b)
        for ids, a in l:
            for i in np.nonzero(a > .002)[0]:
                g.add([int(ids[i])], float(a[i]), "REPLACE")
    if shapes:
        o.shape_key_add(name="Basis")
        for k, d in shapes.items():
            q = o.shape_key_add(name=k)
            q.data.foreach_set("co", to_b(V + d).reshape(-1).astype(np.float32))
            q.value = 0.0       # new shapes start switched on
    if rig:
        o.parent = rig
        o.modifiers.new("Armature", "ARMATURE").object = rig
    return o


def dressed(kind, part, m):
    g = G["geo"][f"{kind}_{part}"]
    si, sw = arr(g["si"], 4).astype(int), arr(g["sw"], 4)
    w = {}
    for b in range(19):
        a = (sw * (si == b)).sum(1)
        if a.max() > .002:
            w[BONES[b]] = a
    p, n, uv, t = arr(g["p"], 3).astype(float), arr(g["n"], 3), arr(g["uv"], 2), arr(g["i"], 3, "<u4").astype(int)
    if part == "gear":                                      # the pants: slimmer under the shirt, and gone where nobody can see them
        pants, y, mid = arr(g["part"])[:, 0] < .5 if arr(g["part"]).ndim > 1 else arr(g["part"]) < .5, p[:, 1].copy(), G["rest"]["hips"]["o"]
        s = G["geo"][f"{kind}_jersey"]
        q, rim = arr(s["p"], 3), arr(s["rim"], 4)
        way = lambda v: ((np.arctan2(v[:, 0] - mid[0], v[:, 2] - mid[2]) / (2 * math.pi) + .5) * 32).astype(int) % 32
        hem = np.full(32, np.nan)
        low = (rim[:, 1] < .05) & (rim[:, 2] > .33)
        for k, v in zip(way(q[low]), (q[:, 1] - rim[:, 1])[low]):
            hem[k] = v if np.isnan(hem[k]) else (hem[k] + v) / 2
        hem = np.interp(np.arange(32), np.nonzero(~np.isnan(hem))[0], hem[~np.isnan(hem)], period=32)
        k = np.clip((y - .79) / .08, 0, 1)
        p[pants] -= (n * (.034 * k * k * (3 - 2 * k))[:, None])[pants]
        up = pants & (y - hem[way(p)] > .075)
        t = t[~up[t].all(1)]
    return p, n, uv, t, m, w


MASK_C, MASK_R = np.array([0, 1.546, .180]), np.array([.112, .184, .146])       # as in js/custom.js


def goalie_gear():
    """The goalie's equipment in three pieces, for he wears one of two cages, with the mask's own coordinates: the
    picture of a mask is wrapped round an egg."""
    p, n, uv, t, m, w = dressed("goalie", "gear", material("M_Goalie_Gear", "T_PVB_Home_GoalieGear.jpg", "T_Goalie_Gear_N.jpg", "T_Goalie_Gear_ORM.jpg"))
    d = (p - MASK_C) / MASK_R
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    q = np.stack([np.arctan2(d[:, 0], d[:, 2]) / (2 * math.pi) + .5, .5 + np.arcsin(np.clip(d[:, 1], -1, 1)) / math.pi], 1)
    part, cage, out = arr(G["geo"]["goalie_gear"]["part"]).astype(int)[t[:, 0]], G["goalie_parts"].index("cage"), []
    for slot, mine in (("Gear", (part < cage) | (part > cage + 1)), ("Bars", part == cage), ("Eyes", part == cage + 1)):
        ids, back = np.unique(t[mine], return_inverse=True)
        c = q[t[mine]]
        c[:, 1:, 0] -= np.round(c[:, 1:, 0] - c[:, :1, 0])                                               # no triangle runs the long way round
        out.append((p[ids], n[ids], uv[ids], back.reshape(-1, 3), m if slot == "Gear" else material(f"M_Goalie_{slot}", rgb=(200, 206, 212), rough=.3, metal=1.0), {b: a[ids] for b, a in w.items()}, c.reshape(-1, 2)))
    return out


def eyeball(c, r, side):
    p, uv, t, A, Bn = [], [], [], 20, 24
    for i in range(A + 1):
        for j in range(Bn + 1):
            a, b = math.pi * i / A, 2 * math.pi * j / Bn        # rings round the line of sight, so the iris is a true circle
            q = (math.sin(a) * math.cos(b), math.sin(a) * math.sin(b), math.cos(a))
            p.append(q); uv.append((.5 + q[0] * .49, .5 + q[1] * .49) if q[2] > 0 else (.5 + .49 * math.cos(b), .5 + .49 * math.sin(b)))
    for i in range(A):
        for j in range(Bn):
            u, v = i * (Bn + 1) + j, (i + 1) * (Bn + 1) + j
            t += [(u, v, u + 1), (u + 1, v, v + 1)]
    p = np.array(p)
    return p * r + c, p, np.array(uv), t


def eye_picture(f):
    fn = f"{OUT}/Textures/T_Eye_{f:02d}.jpg"
    if os.path.exists(fn):
        return os.path.basename(fn)
    y, x = np.mgrid[1:-1:512j, -1:1:512j]
    r, a = np.hypot(x, y), np.arctan2(y, x)
    ss = lambda e0, e1, v: faces.step(e0, e1, v)[..., None]
    c = np.array([.80, .77, .74]) * np.ones((512, 512, 3))
    c = c + (np.array([.62, .36, .32]) - c) * ss(.62, 1, r) * .6
    fib = (.75 + .25 * np.sin(a * 23 + np.sin(a * 7) * 2) * np.sin(r * 30))[..., None]
    i = (LK["eye"][f] / 255) ** 2.2 * (1.35 - .65 * ss(.2, .45, r)) * fib
    i = i * (1 - ss(.40, .47, r) * .85) + .02 * ss(.40, .47, r) * .85
    i = .004 + (i - .004) * ss(.17, .20, r)
    c = i + (c - i) * ss(.455, .49, r)
    Image.fromarray((np.clip(c, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)).save(fn, quality=92)
    return os.path.basename(fn)


BASE = None


def head(rig, f, hair=True):
    """One face with its eyes, teeth, tongue and hair as one mesh, and the 52 shapes over all of it."""
    global BASE
    BASE = BASE or human.Base()
    o, P, E, R = np.array(G["rest"]["head"]["o"]), H["pos"][f].astype(float), H["eye"][f], H["eyeR"][f]
    wh = H["headw"].astype(float)
    S = faces.Faces(BASE, H["src"], .095).shapes(P, E, R)
    skin = material(f"M_Face_{f:02d}", f"T_Face_{f:02d}.jpg", rough=.48)
    pieces, off = [(P + o, H["nor"][f], H["uv"], H["idx"], skin, {"head": wh, "neck": 1 - wh})], {k: [S[k] * 1.0] for k in faces.ORDER}
    one = lambda n: {"head": np.ones(n)}
    for i, side in enumerate(("Left", "Right")):
        p, n, uv, t = eyeball(E[i], R[i], side)
        pieces.append((p + o, n, uv, t, material(f"M_Eye_{f:02d}", eye_picture(f), rough=.06), one(len(p))))
        out = 1 if side == "Left" else -1
        look = {f"eyeLookUp{side}": (0, .42), f"eyeLookDown{side}": (0, -.50), f"eyeLookOut{side}": (.60 * out, 0), f"eyeLookIn{side}": (-.60 * out, 0)}
        for k in faces.ORDER:
            off[k].append(faces.turn(p, E[i], *look[k]) if k in look else np.zeros_like(p))
    jaw = lambda p, dy, dz: (lambda c, s: np.stack([p[:, 0], p[:, 1] * c - p[:, 2] * s + dy, p[:, 1] * s + p[:, 2] * c + dz], 1) - p)(math.cos(.20), math.sin(.20))
    for low, g in enumerate(G["teeth"][f]):
        p = arr(g["p"], 3).astype(float) + ((0, -.0025, -.0105) if low else (0, .0025, -.0105))
        tone = material("M_Teeth", rgb=(214, 206, 190), rough=.28)
        pieces.append((p + o, arr(g["n"], 3), None, arr(g["i"], 3, "<u4").astype(int), tone, one(len(p))))
        for k in faces.ORDER:
            d = np.zeros_like(p)
            if k == "jawOpen":
                d = jaw(p, -.0105, .0025) if low else d + (0, -.0120, .0085)
            elif low and k in ("jawForward", "jawLeft", "jawRight"):
                d = d + dict(jawForward=(0, 0, .006), jawLeft=(.006, 0, 0), jawRight=(-.006, 0, 0))[k]
            off[k].append(d)
    p = X["tongue_p"][f].astype(float) + (0, -.0025, -.0165)
    pieces.append((p + o, X["tongue_n"], None, X["tongue_idx"], material("M_Tongue", rgb=(142, 59, 58), rough=.45), one(len(p))))
    for k in faces.ORDER:
        d = np.zeros_like(p)
        if k == "jawOpen":
            d = jaw(p, -.0145, .0)
        elif k == "tongueOut":
            d = faces.step(.03, .09, p[:, 2])[:, None] * np.array([[0, .004, .030]])
        off[k].append(d)
    if hair and LK["flow"][f] == 1:
        a = np.load(f"{MODELS}/hair.npz")
        pieces.append((a["p"] + o, a["n"], None, a["idx"], material(f"M_Hair_{f:02d}", rgb=LK["hair"][f], rough=.55), one(len(a["p"]))))
        for k in faces.ORDER:
            off[k].append(np.zeros((len(a["p"]), 3)))
    return mesh(f"Head_{f:02d}", rig, pieces, {k: np.concatenate(off[k]) for k in faces.ORDER})


def visor():
    o = np.array(G["rest"]["head"]["o"])
    return X["visor_p"] + o, X["visor_n"], None, X["visor_idx"], material("M_Visor", rgb=(40, 48, 52), rough=.04, alpha=.16), {"head": np.ones(len(X["visor_p"]))}


def stick(kind, hand):
    """A stick by itself, its heel at the middle of the world; hand 1 shoots left, -1 right."""
    g = G["geo"][f"stick_{kind}"]
    p, n, uv, t = arr(g["p"], 3).copy(), arr(g["n"], 3).copy(), arr(g["uv"], 2).copy(), arr(g["i"], 3, "<u4").astype(int)
    if hand < 0:
        p[:, 2] *= -1
        n[:, 2] *= -1
        t = t[:, ::-1]
        uv[:, 0] = 1 - uv[:, 0]
    uv[:, 0] = .04 + .92 * (uv[:, 0] % 1)                                                            # the material picks which of the pictures side by side
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.unit_settings.system, s.unit_settings.scale_length = "METRIC", .01
    name = f"SM_Stick_{kind.title()}_{'L' if hand > 0 else 'R'}"
    mesh(name, None, [(p, n, uv, t, material(f"M_Stick_{kind.title()}", rgb=(24, 24, 26), rough=.42), {})])
    f = f"{OUT}/Characters/{name}.fbx"
    bpy.ops.export_scene.fbx(filepath=f, object_types={"MESH"}, use_mesh_modifiers=False, mesh_smooth_type="FACE", axis_forward="-Z", axis_up="Y", bake_anim=False)
    print(name, os.path.getsize(f) // 1024, "K", flush=True)


def save(name, anim=False):
    os.makedirs(os.path.dirname(f"{OUT}/{name}"), exist_ok=True)
    bpy.ops.export_scene.fbx(filepath=f"{OUT}/{name}", object_types={"ARMATURE"} if anim else {"ARMATURE", "MESH"}, add_leaf_bones=False, bake_anim=anim, bake_anim_use_all_actions=False, bake_anim_use_nla_strips=False, bake_anim_force_startend_keying=True, bake_anim_simplify_factor=0.0,
                             mesh_smooth_type="FACE", use_mesh_modifiers=False, path_mode="RELATIVE", axis_forward="-Z", axis_up="Y", primary_bone_axis="Y", secondary_bone_axis="X", armature_nodetype="NULL")
    print(name, os.path.getsize(f"{OUT}/{name}") // 1024, "K", flush=True)


def clip(rig, c):
    """Keys for every bone, straight into the curves."""
    D = arr(c["data"], c["width"]).astype(float)
    n = len(D)
    world = {"root": np.array([mat(r[:3], [math.cos(r[3]), 0, -math.sin(r[3]), 0, 1, 0, math.sin(r[3]), 0, math.cos(r[3])]) for r in D])}
    for j, b in enumerate(BONES):
        q = D[:, 4 + j * 12:]
        world[b] = np.array([mat(r[:3], r[3:12]) for r in q])
    q = D[:, 4 + 19 * 12:]
    has = q[:, 0] > .5
    world["stick"] = np.array([mat(r[1:4], r[4:13]) for r in q])
    last = np.maximum.accumulate(np.where(has, np.arange(n), -1))       # a dropped stick stays where it last was in the hand
    world["stick"] = world["stick"][np.where(last < 0, has.argmax(), last)]
    act = bpy.data.actions.new(c["name"])
    slot = act.slots.new(id_type="OBJECT", name="Armature")
    bag = act.layers.new("Base").strips.new(type="KEYFRAME").channelbag(slot, ensure=True)
    for b in ORDER:
        par = PARENT.get(b)
        rest = AX @ REST[b] if par is None else np.linalg.inv(REST[par]) @ REST[b]
        loc = np.linalg.inv(rest) @ (AX @ world[b] if par is None else np.linalg.inv(world[par]) @ world[b])
        rot, lastq = [], None
        for m in loc:
            k = mathutils.Matrix(m[:3, :3].tolist()).to_quaternion()
            if lastq is not None and k.dot(lastq) < 0:
                k.negate()
            rot.append(k); lastq = k
        for path, vals in (("location", loc[:, :3, 3]), ("rotation_quaternion", np.array([list(k) for k in rot]))):
            for i in range(vals.shape[1]):
                fc = bag.fcurves.new(f'pose.bones["{b}"].{path}', index=i)
                fc.keyframe_points.add(n)
                fc.keyframe_points.foreach_set("co", np.stack([np.arange(n, dtype=float), vals[:, i]], 1).reshape(-1))
                fc.update()
    rig.animation_data_create()
    rig.animation_data.action, rig.animation_data.action_slot = act, slot
    s = bpy.context.scene
    s.frame_start, s.frame_end = 0, n - 1
    s.frame_set(0)
    return world


def looks():
    """What the materials of heads and visors look like, for the game: Content/Data/heads.txt."""
    rows = [("M_Teeth", (214, 206, 190), .28, 1, "-"), ("M_Tongue", (142, 59, 58), .45, 1, "-"), ("M_Visor", (40, 48, 52), .04, .16, "-")]
    for f in range(10):
        rows += [(f"M_Face_{f:02d}", (255, 255, 255), .48, 1, f"T_Face_{f:02d}"), (f"M_Eye_{f:02d}", (255, 255, 255), .06, 1, f"T_Eye_{f:02d}"), (f"M_Hair_{f:02d}", tuple(LK["hair"][f]), .55, 1, "-")]
    with open(f"{OUT}/Content/Data/heads.txt", "w") as o:
        o.write("# name, red green blue, roughness, metal, opacity, shines by itself, picture. Made by tools/unreal/export_unreal.py\n")
        for n, rgb, rough, alpha, pic in rows:
            o.write(" ".join([n, *(f"{(v / 255) ** 2.2:.4g}" for v in rgb), str(rough), "0", str(alpha), "0", pic]) + "\n")


if __name__ == "__main__":
    if WHAT == "people":
        looks()
        for kind, f, tag in (("skater", 0, "KFF_Home"), ("goalie", 6, "PVB_Home"), ("official", 5, None)):
            K = kind.title()
            rig = scene()
            col = (lambda p: f"T_{tag}_{K}{p}.jpg") if tag else (lambda p: f"T_Official_{p}.jpg")
            mesh("Body", rig, [dressed(kind, "jersey", material(f"M_{K}_Jersey", col("Jersey"), f"T_{K}_Jersey_N.jpg", f"T_{K}_Jersey_ORM.jpg")), *(goalie_gear() if kind == "goalie" else [dressed(kind, "gear", material(f"M_{K}_Gear", col("Gear"), f"T_{K}_Gear_N.jpg", f"T_{K}_Gear_ORM.jpg")), visor()])])
            save(f"Characters/SK_{K}.fbx")
        for kind in ("skater", "goalie"):
            for hand in (1, -1):
                stick(kind, hand)
    elif WHAT == "heads":
        for f in range(10):
            if f % PART[1] == PART[0]:
                rig = scene()
                head(rig, f)
                save(f"Heads/SK_Head_{f:02d}.fbx")
    else:
        for i, c in enumerate(C["clips"]):
            if i % PART[1] == PART[0]:
                rig = scene()
                clip(rig, c)
                save(f"Animations/A_{c['name']}.fbx", True)
