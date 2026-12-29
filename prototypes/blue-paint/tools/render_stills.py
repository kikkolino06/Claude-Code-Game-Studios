# PROTOTYPE - NOT FOR PRODUCTION
# Question: Does stopping a puck through the mask feel tense and fair?
# Date: 2026-12-29
#
# Renders studio pictures of the goalie in Blender (Cycles). The poses come from the
# game's own src/pose.js, run with Node.js, so a render shows what the game shows.
#
# Run from the game folder:  python tools/render_stills.py <out-folder> [samples]

import json
import math
import os
import subprocess
import sys

import bpy
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.join(HERE, "..")
OUT = os.path.abspath(sys.argv[1])
SAMPLES = int(sys.argv[2]) if len(sys.argv) > 2 else 32
ONLY = sys.argv[3].split(",") if len(sys.argv) > 3 else None
os.makedirs(OUT, exist_ok=True)

POSES_JS = r"""
const fs = require('fs'), vm = require('vm'), path = require('path');
const root = process.argv[1];
globalThis.window = globalThis; globalThis.self = globalThis;
vm.runInThisContext(fs.readFileSync(path.join(root, 'vendor/three.js'), 'utf8'));
vm.runInThisContext(fs.readFileSync(path.join(root, 'assets/models.js'), 'utf8'));
vm.runInThisContext(fs.readFileSync(path.join(root, 'src/pose.js'), 'utf8'));
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const poses = {
  stance: { b: 0, glove: V(0.50, 0.98, 0.34), block: V(-0.46, 0.86, 0.36), look: V(0.3, 0.3, 6) },
  butterfly: { b: 1, glove: V(0.56, 0.80, 0.36), block: V(-0.50, 0.62, 0.38), look: V(0, 0.1, 5) },
  showcase: { b: 0, tall: 1, glove: V(0.43, 0.93, 0.24), block: V(-0.38, 1.12, 0.36), look: V(0, 1.4, 6) },
  dive: { b: 0, dive: 1, diveSide: 1, diveH: 0.75, glove: V(0.50, 1.0, 0.5), block: V(-0.45, 0.9, 0.5), look: V(1.4, 0.8, 1.4) },
  glovesave: { b: 0.75, glove: V(0.72, 1.20, 0.36), block: V(-0.44, 0.64, 0.38), look: V(0.9, 1.3, 1.5), leanX: 0.8 },
};
const out = {};
for (const k in poses) {
  const r = BluePose.goalie(poses[k], window.MODEL_BODY);
  out[k] = {};
  for (const n in r.nodes) out[k][n] = r.nodes[n].elements;
}
process.stdout.write(JSON.stringify(out));
"""
poses = json.loads(subprocess.check_output(["node", "-e", POSES_JS, os.path.abspath(GAME)]))

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=os.path.join(GAME, "assets", "blue-paint.glb"))
nodes = {o.name: o for o in scene.objects if o.type == "EMPTY"}
meshes = [o for o in scene.objects if o.type == "MESH"]

C = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))  # game -> Blender


def to_matrix(e):  # THREE stores column-major
    return Matrix(((e[0], e[4], e[8], e[12]), (e[1], e[5], e[9], e[13]), (e[2], e[6], e[10], e[14]), (e[3], e[7], e[11], e[15])))


def apply(pose):
    for name, ob in nodes.items():
        if name in poses[pose]:
            ob.matrix_world = C @ to_matrix(poses[pose][name]) @ C.inverted()
    bpy.context.view_layer.update()


def show(filter_fn):
    for o in meshes:
        node, layer, _ = o.name.split("__")[0], o.name.split("__")[1], o.name.split("__")[2]
        o.hide_render = not (node.startswith(("g_", "b_")) and filter_fn(node, layer))


world = bpy.data.worlds.new("w")
scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes["Background"]


def plain(name, rgb, rough=0.4):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*rgb, 1)
    b.inputs["Roughness"].default_value = rough
    return m


def plane(size, z, m):
    bpy.ops.mesh.primitive_plane_add(size=size, location=(0, 0, z))
    o = bpy.context.object
    o.data.materials.append(m)
    return o


floor = plane(30, -0.004, plain("ice", (0.55, 0.62, 0.70), 0.22))
# the crease: 6 ft radius, light blue, red edge (rule 1.7)
pts, R, half = [], 1.829, 1.219
pts.append((half, 0.0))
start = math.asin(half / R)
for i in range(33):
    a = start - 2 * start * i / 32
    pts.append((R * math.sin(a), R * math.cos(a)))
pts.append((-half, 0.0))
me = bpy.data.meshes.new("crease")
me.from_pydata([(x, -z, 0.0) for x, z in pts], [], [list(range(len(pts)))])
me.materials.append(plain("blue", (0.20, 0.45, 0.72), 0.25))
crease = bpy.data.objects.new("crease", me)
scene.collection.objects.link(crease)


def light(kind, loc, energy, size=2.0, target=(0, 0, 0.9), color=(1, 1, 1)):
    l = bpy.data.lights.new("l", kind)
    l.energy = energy
    l.color = color
    if kind == "AREA":
        l.size = size
    o = bpy.data.objects.new("l", l)
    scene.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    return o


light("AREA", (2.4, -2.6, 3.2), 130, 1.6)
light("AREA", (-3.0, -1.6, 1.8), 45, 2.4, color=(0.82, 0.88, 1.0))
light("AREA", (-0.6, 2.6, 2.6), 120, 1.2, color=(0.72, 0.82, 1.0))

cam = bpy.data.cameras.new("cam")
camera = bpy.data.objects.new("cam", cam)
scene.collection.objects.link(camera)
scene.camera = camera

scene.render.engine = "CYCLES"
scene.cycles.samples = SAMPLES
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 6
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium High Contrast"


def shoot(name, pose, loc, target, lens, filt, size=(900, 1100), dark=False, sky=None):
    if ONLY and name not in ONLY:
        return
    apply(pose)
    show(filt)
    bg.inputs["Color"].default_value = sky if sky else (0.006, 0.010, 0.022, 1) if dark else (0.055, 0.075, 0.11, 1)
    bg.inputs["Strength"].default_value = 1.0
    camera.location = loc
    camera.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    cam.lens = lens
    scene.render.resolution_x, scene.render.resolution_y = size
    scene.render.filepath = os.path.join(OUT, name + ".png")
    bpy.ops.render.render(write_still=True)
    print("WROTE", name)


# Blender coords: the shooter is toward -y
full = lambda n, l: l in ("gear", "jersey", "body", "decal")
shoot("goalie-stance", "stance", (1.35, -3.6, 1.45), (0, 0, 0.82), 62, full)
shoot("goalie-butterfly", "butterfly", (-0.9, -3.8, 1.35), (0, 0, 0.62), 55, full, (1200, 900))
shoot("goalie-glovesave", "glovesave", (-1.2, -3.5, 1.25), (0.15, 0, 0.85), 58, full)
shoot("goalie-underlayer", "stance", (0.6, -3.7, 1.35), (0, 0, 0.82), 62, lambda n, l: l in ("gear", "armor", "body"))
shoot("goalie-exoskeleton", "stance", (0.9, -3.6, 1.35), (0, 0, 0.80), 62, lambda n, l: l == "bone", dark=True)
shoot("goalie-mask", "stance", (0.42, -1.35, 1.62), (0, -0.28, 1.50), 85, full, (900, 900))
shoot("goalie-back", "stance", (-1.3, 3.4, 1.5), (0, 0, 0.82), 62, full)
shoot("goalie-your-look", "showcase", (0.05, -4.0, 0.95), (0, 0, 0.93), 66, full, (880, 1130), sky=(0.012, 0.115, 0.165, 1))
shoot("goalie-dive", "dive", (-0.7, -4.3, 1.25), (0.35, 0, 0.55), 52, full, (1200, 850))
