# PROTOTYPE - NOT FOR PRODUCTION
# Question: Is a match more fun when what a player can do depends on where their head is looking?
# Date: 2026-12-27
"""Load the exported FBX files back into an empty Blender and measure them against the game's own numbers:

  python check.py <clips.json> <out-dir> [picture.png people|faces]
"""
import base64
import glob
import json
import math
import os
import sys
import bpy
import mathutils
import numpy as np

CLIPS, OUT = json.load(open(sys.argv[1])), sys.argv[2]
PIC, SET = (sys.argv[3], sys.argv[4]) if len(sys.argv) > 4 else (None, None)
bad = []


def load(f):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.scale_length = .01
    bpy.ops.import_scene.fbx(filepath=f, automatic_bone_orientation=False)
    unglue()
    return [o for o in bpy.data.objects if o.type == "ARMATURE"][0], [o for o in bpy.data.objects if o.type == "MESH"]


def unglue():
    """Blender's importer joins bones that touch and then ignores how they move; game engines do not."""
    for a in [o for o in bpy.data.objects if o.type == "ARMATURE"]:
        bpy.context.view_layer.objects.active = a
        bpy.ops.object.mode_set(mode="EDIT")
        for b in a.data.edit_bones:
            b.use_connect = False
        bpy.ops.object.mode_set(mode="OBJECT")


def ok(what, good, more=""):
    print(("ok   " if good else "FAIL ") + what, more)
    if not good:
        bad.append(what)


def lit(n, w, h, cam, at, lens, out):
    s = bpy.context.scene
    s.render.engine, s.cycles.samples, s.cycles.use_denoising = "CYCLES", 24, False
    s.render.resolution_x, s.render.resolution_y, s.render.filepath = w, h, out
    s.world = bpy.data.worlds.new("w")
    s.world.use_nodes = True
    s.world.node_tree.nodes["Background"].inputs[0].default_value = (.55, .62, .70, 1)
    s.world.node_tree.nodes["Background"].inputs[1].default_value = .7
    for d, e in (((-.6, .5, -1), 2.2), ((.8, .4, -.5), .8)):
        l = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
        l.data.energy, l.rotation_mode = e, "QUATERNION"
        l.rotation_quaternion = mathutils.Vector(d).to_track_quat("-Z", "Y")
        s.collection.objects.link(l)
    c = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    s.collection.objects.link(c)
    c.location, c.data.lens, c.data.clip_end, c.rotation_mode = cam, lens, 5000, "QUATERNION"
    c.rotation_quaternion = (mathutils.Vector(at) - mathutils.Vector(cam)).to_track_quat("-Z", "Y")
    s.camera = c
    bpy.ops.render.render(write_still=True)


def play(rig, name, dx=0):
    """Put a clip on a character: the way a game engine joins the two files."""
    before = set(bpy.data.actions)
    old = set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=f"{OUT}/Animations/A_{name}.fbx", automatic_bone_orientation=False)
    unglue()
    act = [a for a in bpy.data.actions if a not in before][0]
    src = [o for o in bpy.data.objects if o not in old and o.type == "ARMATURE"][0]
    return src, act


if PIC and SET == "faces":
    rig, ms = load(f"{OUT}/Heads/SK_Head_00.fbx")
    m = ms[0]
    keys = m.data.shape_keys.key_blocks
    show = [{}, {"jawOpen": 1}, {"mouthSmileLeft": 1, "mouthSmileRight": 1}, {"mouthPucker": 1}, {"mouthFunnel": 1, "jawOpen": .3}, {"eyeBlinkLeft": 1}, {"browInnerUp": 1, "eyeWideLeft": 1, "eyeWideRight": 1}, {"browDownLeft": 1, "browDownRight": 1, "noseSneerLeft": 1, "noseSneerRight": 1}, {"cheekPuff": 1}, {"mouthLeft": 1, "eyeLookOutLeft": 1, "eyeLookInRight": 1}, {"tongueOut": 1, "jawOpen": .6}, {"mouthFrownLeft": 1, "mouthFrownRight": 1}, {"mouthClose": 1, "jawOpen": 1}, {"mouthUpperUpLeft": 1, "mouthUpperUpRight": 1, "mouthLowerDownLeft": 1, "mouthLowerDownRight": 1}]
    for i, w in enumerate(show[1:]):
        c = m.copy(); c.data = m.data.copy(); c.parent = rig
        bpy.context.scene.collection.objects.link(c)
        for k, v in w.items():
            c.data.shape_keys.key_blocks[k].value = v
        c.modifiers.clear(); c.matrix_world = mathutils.Matrix.Translation(((i + 1) % 7 * 24 - 72, 0, -((i + 1) // 7) * 32)) @ m.matrix_world
    mw = m.matrix_world.copy(); m.modifiers.clear(); m.matrix_world = mathutils.Matrix.Translation((-72, 0, 0)) @ mw
    lit(0, 1540, 660, (0, -420, 143), (0, 0, 143), 85, PIC)
    sys.exit()
if PIC:
    import re
    files = [("Goalie", "Goalie_SplitL", .45), ("Goalie", "Goalie_Butterfly", .30), ("Skater", "Shot_Slap", .40), ("Skater", "Skater_Stride", .5), ("Goalie", "Goalie_StackL", .5), ("Official", "Skater_Backward", .4)]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.scale_length = .01
    for i, (k, a, t) in enumerate(files):
        old = set(bpy.data.objects)
        bpy.ops.import_scene.fbx(filepath=f"{OUT}/Characters/SK_{k}.fbx")
        unglue()
        rig = [o for o in bpy.data.objects if o not in old and o.type == "ARMATURE"][0]
        src, act = play(rig, a)
        s = bpy.context.scene
        n = int(act.frame_range[1])
        s.frame_set(int(n * t)); bpy.context.view_layer.update()
        root = src.pose.bones["root"].matrix.copy()
        world = {q.name: root.inverted() @ q.matrix for q in src.pose.bones}
        base = rig.data.bones["root"].matrix_local.copy()
        def down(b):
            rig.pose.bones[b.name].matrix = base @ world[b.name]
            bpy.context.view_layer.update()
            for q in b.children:
                down(q)
        down(rig.data.bones["root"])
        bpy.data.objects.remove(src)
        rig.location = ((i - 2.5) * 190, 0, 0)
    bpy.context.view_layer.update()
    lit(0, 1600, 520, (0, -1700, 330), (0, 0, 78), 47, PIC)
    sys.exit()

for f in sorted(glob.glob(f"{OUT}/Characters/*.fbx") + glob.glob(f"{OUT}/Heads/*.fbx")):
    rig, ms = load(f)
    n = os.path.basename(f)
    ok(n + " skeleton", len(rig.data.bones) == 21, f"{len(rig.data.bones)} bones")
    h = [m for m in ms if m.data.shape_keys][0]
    ok(n + " face shapes", len(h.data.shape_keys.key_blocks) == 53, f"{len(h.data.shape_keys.key_blocks) - 1}")
    ok(n + " face at rest", all(k.value == 0 for k in h.data.shape_keys.key_blocks[1:]))
    loose = sum(1 for m in ms for v in m.data.vertices if sum(g.weight for g in v.groups) < .95)
    ok(n + " every point follows a bone", loose == 0, f"{loose} loose of {sum(len(m.data.vertices) for m in ms)}")
    z = [(m.matrix_world @ v.co).z for m in ms for v in m.data.vertices]
    ok(n + " height in cm", (150 if "Head" in n else 165) < max(z) < 200, f"{max(z):.1f}")
    miss = [i.filepath for i in bpy.data.images if i.source == "FILE" and not os.path.exists(bpy.path.abspath(i.filepath))]
    ok(n + " pictures found", not miss, str(miss[:3]) if miss else f"{len(bpy.data.images)}")
src = {c["name"]: c for c in CLIPS["clips"]}
for f in sorted(glob.glob(f"{OUT}/Animations/*.fbx")):
    rig, _ = load(f)
    c = src[os.path.basename(f)[2:-4]]
    D = np.frombuffer(base64.b64decode(c["data"]), "<f4").reshape(-1, c["width"])
    worst = 0
    for k in (0, len(D) // 3, len(D) * 2 // 3, len(D) - 1):
        bpy.context.scene.frame_set(int(rig.animation_data.action.frame_range[0]) + k)
        for j, b in enumerate(CLIPS["bones"]):
            o = D[k, 4 + j * 12:][:3] * 100
            worst = max(worst, (rig.matrix_world @ rig.pose.bones[b].head - mathutils.Vector((o[0], -o[2], o[1]))).length)
    ok(os.path.basename(f), worst < .15 and abs(rig.animation_data.action.frame_range[1] - rig.animation_data.action.frame_range[0] - len(D) + 1) < .6, f"{len(D)} frames, off by {worst * 10:.2f} mm at most")
print("BAD" if bad else "ALL GOOD", len(bad))
sys.exit(1 if bad else 0)
