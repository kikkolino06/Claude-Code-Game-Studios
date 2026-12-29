# PROTOTYPE - NOT FOR PRODUCTION
# Question: Does stopping a puck through the mask feel tense and fair?
# Date: 2026-12-29
#
# Builds every 3D part of Blue Paint in Blender and exports assets/blue-paint.glb,
# assets/measurements.json and assets/models.js (the same GLB as base64, so the game
# plays from a double-clicked index.html).
#
# Run from the game folder:  python tools/build_models.py        (needs `pip install bpy`)
#                       or:  blender -b -P tools/build_models.py
#
# All geometry is written in GAME space: +x = the goalie's left, +y = up, +z = toward the
# shooter, metres. Each node is modelled around its own origin (the joint it hangs from);
# the game places and turns the nodes every frame.
#
# Equipment limits: NHL Official Rules 2024-2025, rules 1.7, 2.1, 10.2, 11.2-11.7, 13.1.
# Body segment lengths: Drillis and Contini proportions for a 1.88 m (6 ft 2 in) goalie.

import base64
import json
import math
import os
import random

import numpy as np

import bpy  # must come first: it provides bmesh and mathutils
import bmesh
from mathutils import Matrix, Vector, noise

IN = 0.0254
HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(HERE, "..", "assets")

HEIGHT = 1.88
BODY = {
    "upperArm": 0.186 * HEIGHT,
    "forearm": 0.146 * HEIGHT,
    "hand": 0.108 * HEIGHT,
    "thigh": 0.245 * HEIGHT,
    "shin": 0.246 * HEIGHT,
    "shoulderWidth": 0.259 * HEIGHT,
    "hipWidth": 0.191 * HEIGHT,
    "footLength": 0.152 * HEIGHT,
    "headHeight": 0.130 * HEIGHT,
    "ankleHeight": 0.13,  # sole of the skate blade to the ankle joint
}

# ---------------------------------------------------------------- scene and materials
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

MATS = {}


def mat(name, rgb, rough=0.6, metal=0.0, double=False):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (rgb[0], rgb[1], rgb[2], 1.0)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    m.use_backface_culling = not double
    MATS[name] = m
    return m


mat("jersey", (0.026, 0.042, 0.066), 0.86)
mat("trim", (0.006, 0.008, 0.012), 0.7)
mat("silver", (0.36, 0.39, 0.43), 0.45, 0.35)
mat("pants", (0.004, 0.0045, 0.006), 0.72)
mat("pad", (0.005, 0.0052, 0.0065), 0.40)
mat("padtrim", (0.40, 0.27, 0.085), 0.36, 0.3)
mat("leather", (0.009, 0.009, 0.011), 0.46)
mat("palm", (0.062, 0.034, 0.015), 0.55, 0.0, True)
mat("strap", (0.022, 0.023, 0.028), 0.7)
mat("lace", (0.60, 0.53, 0.34), 0.75)
mat("armor", (0.028, 0.030, 0.036), 0.82)
mat("armorface", (0.12, 0.13, 0.15), 0.7)
mat("maskshell", (0.005, 0.006, 0.009), 0.16, 0.1, True)
mat("maskart", (0.42, 0.28, 0.085), 0.22, 0.5, True)
mat("cage", (0.20, 0.21, 0.23), 0.26, 1.0)
mat("skin", (0.230, 0.102, 0.052), 0.52)
mat("lips", (0.14, 0.050, 0.038), 0.45)
mat("hair", (0.010, 0.007, 0.005), 0.75)
mat("eye", (0.008, 0.008, 0.01), 0.15)
mat("eyewhite", (0.34, 0.31, 0.28), 0.35)
mat("steel", (0.62, 0.64, 0.68), 0.16, 1.0)
mat("plastic", (0.035, 0.037, 0.042), 0.3)
mat("stick", (0.006, 0.0062, 0.0075), 0.34)
mat("tape", (0.009, 0.009, 0.011), 0.85)
mat("tapewhite", (0.80, 0.80, 0.78), 0.85)
mat("bone", (0.80, 0.83, 0.78), 0.55)
mat("socket", (0.03, 0.05, 0.07), 0.9)
mat("oppjersey", (0.30, 0.008, 0.016), 0.85)
mat("opptrim", (0.78, 0.62, 0.30), 0.75)
mat("oppdark", (0.014, 0.014, 0.018), 0.7)
mat("visor", (0.10, 0.14, 0.18), 0.05, 0.6, True)
mat("goalred", (0.55, 0.006, 0.010), 0.28, 0.3)
mat("goalwhite", (0.78, 0.79, 0.81), 0.35, 0.2)
mat("rubber", (0.006, 0.006, 0.007), 0.72)

# ---------------------------------------------------------------- painted textures
# All artwork here is original: claw slashes, streaks and a three-stroke puck mark.
GOLD = (0.70, 0.57, 0.33)
CREAM = (0.90, 0.86, 0.73)
INK = (0.050, 0.052, 0.062)


def canvas(w, h, rgb):
    a = np.zeros((h * 2, w * 2, 3), np.float32)
    a[...] = rgb
    return a


def fill(a, pts, rgb, alpha=1.0):
    h, w = a.shape[:2]
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    x0, x1 = max(0, int(min(xs) * w) - 1), min(w, int(max(xs) * w) + 2)
    y0, y1 = max(0, int(min(ys) * h) - 1), min(h, int(max(ys) * h) + 2)
    if x1 <= x0 or y1 <= y0:
        return
    u = (np.arange(x0, x1) + 0.5) / w
    v = ((np.arange(y0, y1) + 0.5) / h)[:, None]
    inside = np.zeros((y1 - y0, x1 - x0), bool)
    for i in range(len(pts)):
        (ax, ay), (bx, by) = pts[i], pts[(i + 1) % len(pts)]
        if abs(by - ay) < 1e-12:
            continue
        cross = (ay > v) != (by > v)
        inside ^= cross & (u[None, :] < (bx - ax) * (v - ay) / (by - ay) + ax)
    region = a[y0:y1, x0:x1]
    region[inside] = region[inside] * (1 - alpha) + np.array(rgb, np.float32) * alpha


def claw(a, size, p0, p1, width, rgb, teeth=5, jag=0.55, alpha=1.0):
    """A torn slash from p0 to p1. Points and width in metres over a size=(w, h) sheet."""
    ax, ay = p0
    dx, dy = p1[0] - ax, p1[1] - ay
    ln = math.hypot(dx, dy)
    nx, ny = -dy / ln, dx / ln
    top, bottom = [], []
    for i in range(teeth):
        t = i / teeth
        w = width * (1 - t) ** 0.55
        top.append((ax + dx * t + nx * w * 0.5, ay + dy * t + ny * w * 0.5))
        top.append((ax + dx * (t + 0.72 / teeth) + nx * w * (0.5 + jag), ay + dy * (t + 0.72 / teeth) + ny * w * (0.5 + jag)))
        bottom.append((ax + dx * t - nx * w * 0.5, ay + dy * t - ny * w * 0.5))
    pts = top + [p1] + bottom[::-1]
    fill(a, [(x / size[0], y / size[1]) for x, y in pts], rgb, alpha)


def ring(a, size, centre, r, rgb, inner=0.68):
    for rr, col in ((r, rgb), (r * inner, INK)):
        fill(a, [((centre[0] + rr * math.cos(t)) / size[0], (centre[1] + rr * math.sin(t)) / size[1]) for t in [i * math.pi / 14 for i in range(28)]], col)
    for i, ln in enumerate((0.7, 0.95, 0.6)):
        y = centre[1] - r * 0.34 + i * r * 0.30
        claw(a, size, (centre[0] + r * 0.45, y), (centre[0] - r * ln, y - r * 0.08), r * 0.17, rgb, 1, 0.0)


def weave(a, amount=0.018):
    h, w = a.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    n = (((xx // 4) + (yy // 4)) % 2).astype(np.float32) - 0.5
    a += (n * amount)[..., None]
    a += (np.random.default_rng(5).random((h, w)).astype(np.float32) - 0.5)[..., None] * amount
    np.clip(a, 0, 1, out=a)


def texmat(name, a, rough, metal=0.0, double=False):
    h, w = a.shape[0] // 2, a.shape[1] // 2
    small = a.reshape(h, 2, w, 2, 3).mean(axis=(1, 3))
    rgba = np.ones((h, w, 4), np.float32)
    rgba[..., :3] = small
    img = bpy.data.images.new(name, w, h, alpha=True)
    img.pixels.foreach_set(rgba.ravel())
    img.pack()
    m = mat(name, (1, 1, 1), rough, metal, double)
    nt = m.node_tree
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    nt.links.new(tex.outputs["Color"], nt.nodes["Principled BSDF"].inputs["Base Color"])
    return m


SLATE, SLATE_D, SLATE_L = (0.128, 0.172, 0.228), (0.072, 0.098, 0.134), (0.222, 0.285, 0.358)


def paint_jersey():
    size = (1.0, 1.0)
    a = canvas(768, 512, SLATE)
    h = a.shape[0]
    shade = np.linspace(0.0, 1.0, h, dtype=np.float32)[:, None, None]
    a[...] = np.array(SLATE_D, np.float32) * (1 - shade) + np.array(SLATE_L, np.float32) * shade * 0.55 + np.array(SLATE, np.float32) * shade * 0.45
    for side in (-1, 1):
        for i in range(14):
            u0 = 0.5 + side * (0.070 + i * 0.016)
            claw(a, size, (u0 + side * 0.075, 0.09), (u0, 0.50 - i * 0.012), 0.0050, SLATE_L, 1, 0.0, 0.55)
        for i in range(4):
            u0 = 0.5 + side * (0.10 + i * 0.045)
            claw(a, size, (u0 + side * 0.03, 0.10), (u0 - side * 0.02, 0.46 - i * 0.04), 0.022, SLATE_D, 6, 0.35, 0.8)
    for u in [i / 80 for i in range(81)]:
        fill(a, [(u, 0.11), (u + 0.004, 0.11), (u + 0.004, 0.14), (u, 0.14)], SLATE_L, 0.6)
    fill(a, [(0, 0.055), (1, 0.055), (1, 0.075), (0, 0.075)], (0.44, 0.49, 0.56))
    fill(a, [(0, 0.0), (1, 0.0), (1, 0.04), (0, 0.04)], SLATE_D)
    weave(a, 0.030)
    texmat("jerseytex", a, 0.86)


def paint_sleeve():
    size = (1.0, 1.0)
    a = canvas(384, 384, SLATE)
    for u in (0.04, 0.12, 0.20, 0.62, 0.70, 0.78):
        claw(a, size, (u, 0.20), (u + 0.10, 0.84), 0.012, SLATE_L, 3, 0.2, 0.55)
    fill(a, [(0, 0.20), (1, 0.20), (1, 0.232), (0, 0.232)], (0.44, 0.49, 0.56))
    fill(a, [(0, 0.0), (1, 0.0), (1, 0.20), (0, 0.20)], SLATE_D)
    weave(a)
    texmat("sleevetex", a, 0.84)


def paint_pad():
    size = (11 * IN, 33.1 * IN)
    W, H = size
    a = canvas(384, 1152, INK)
    # seam breaks on the shin
    for y in (0.20, 0.47, 0.60):
        fill(a, [(0, y), (1, y), (1, y + 0.004), (0, y + 0.004)], (0.16, 0.17, 0.19))
    # the lower half: level torn stripes with black between, spikes pointing inward
    for i in range(6):
        v = 0.064 + i * 0.066
        col = CREAM if i % 2 == 0 else GOLD
        edge = GOLD if i % 2 == 0 else CREAM
        y = H * v
        tip = W * (0.10 + 0.10 * (i % 2))
        fill(a, [(1.0, (y + 0.015) / H), (0.60, (y + 0.011) / H), (tip / W, y / H), (0.55, (y + 0.002) / H), (tip / W + 0.16, (y - 0.010) / H),
                 (0.62, (y - 0.004) / H), (tip / W + 0.28, (y - 0.018) / H), (0.80, (y - 0.010) / H), (1.0, (y - 0.012) / H)], col)
        fill(a, [(0.0, (y + 0.012) / H), (0.30, (y + 0.004) / H), (0.46, (y - 0.001) / H), (0.22, (y - 0.001) / H), (0.34, (y - 0.011) / H), (0.0, (y - 0.008) / H)], col)
        claw(a, size, (W * 1.02, y - 0.020), (W * 0.52, y - 0.024), 0.005, edge, 3, 0.45)
    # edges, mark on the thigh rise and on the toe
    fill(a, [(0.940, 0), (0.968, 0), (0.968, 1), (0.940, 1)], GOLD)
    fill(a, [(0.030, 0), (0.048, 0), (0.048, 1), (0.030, 1)], (0.55, 0.58, 0.64))
    ring(a, size, (W * 0.60, H - 0.080), 0.046, CREAM)
    ring(a, size, (W * 0.78, 0.040), 0.024, CREAM)
    for k, col in enumerate((GOLD, CREAM, GOLD)):
        claw(a, size, (W * 0.98, H * 0.705 + k * 0.020), (W * 0.55, H * 0.645 + k * 0.020), 0.010, col, 3, 0.4)
    weave(a, 0.010)
    texmat("padface", a, 0.40)


def paint_blocker():
    size = (8 * IN, 15 * IN)
    W, H = size
    a = canvas(320, 600, INK)
    # four long, thin scratches raked across the board
    for k, col in enumerate((CREAM, GOLD, CREAM, GOLD)):
        x = W * (0.20 + 0.22 * k)
        claw(a, size, (x + 0.050, H * (0.66 - 0.035 * k)), (x - 0.062, H * (0.10 + 0.015 * k)), 0.0095, col, 3, 0.55)
        claw(a, size, (x + 0.030, H * (0.50 - 0.035 * k)), (x - 0.006, H * (0.34 - 0.02 * k)), 0.0035, GOLD, 1, 0.0)
    ring(a, size, (W * 0.50, H * 0.80), 0.046, CREAM)
    fill(a, [(0, 0.955), (1, 0.955), (1, 0.975), (0, 0.975)], GOLD)
    weave(a, 0.010)
    texmat("blockertex", a, 0.40)


def paint_glove():
    size = (0.38, 0.52)
    a = canvas(384, 512, INK)
    for k, col in enumerate((CREAM, GOLD, CREAM, GOLD)):
        claw(a, size, (0.345, 0.17 + k * 0.062), (0.075, 0.10 + k * 0.062), 0.017, col, 3, 0.55)
    claw(a, size, (0.035, 0.43), (0.10, 0.20), 0.015, GOLD, 3, 0.5)
    for y in (0.035, 0.058):
        fill(a, [(0.20, y / 0.52), (0.80, y / 0.52), (0.80, (y + 0.010) / 0.52), (0.20, (y + 0.010) / 0.52)], CREAM if y < 0.05 else GOLD)
    ring(a, size, (0.19, 0.070), 0.026, CREAM)
    for k in range(3):
        claw(a, size, (0.085 + k * 0.026, 0.082), (0.062 + k * 0.026, 0.028), 0.009, GOLD if k % 2 else CREAM, 3, 0.55)
    weave(a, 0.010)
    texmat("glovetex", a, 0.44, 0.0, True)


def paint_mask():
    size = (1.0, 1.0)
    a = canvas(768, 512, (0.045, 0.048, 0.062))
    for s in (-1, 1):
        for k, col in enumerate((GOLD, CREAM, GOLD, GOLD)):
            claw(a, size, (0.5 + s * 0.012, 0.99 - k * 0.022), (0.5 + s * (0.13 + 0.05 * k), 0.66 - k * 0.075), 0.040 - k * 0.004, col, 6, 0.55)
        claw(a, size, (0.5 + s * 0.40, 0.55), (0.5 + s * 0.15, 0.20), 0.070, GOLD, 6, 0.5)
        claw(a, size, (0.5 + s * 0.46, 0.42), (0.5 + s * 0.22, 0.14), 0.035, CREAM, 5, 0.5)
        claw(a, size, (0.5 + s * 0.015, 0.17), (0.5 + s * 0.12, 0.02), 0.040, GOLD, 3, 0.4)
    for s in (-1, 1):
        claw(a, size, (0.5, 0.995), (0.5 + s * 0.22, 0.80), 0.055, GOLD, 5, 0.5)
        claw(a, size, (0.5 + s * 0.30, 0.98), (0.5 + s * 0.40, 0.66), 0.045, CREAM, 5, 0.55)
    fill(a, [(0.485, 0.66), (0.515, 0.66), (0.53, 0.98), (0.47, 0.98)], CREAM)
    fill(a, [(0.0, 0.34), (0.06, 0.52), (0.0, 0.70)], GOLD)
    fill(a, [(1.0, 0.34), (0.94, 0.52), (1.0, 0.70)], GOLD)
    texmat("masktex", a, 0.18, 0.15, True)


def paint_paddle():
    size = (3.5 * IN, 26 * IN)
    W, H = size
    a = canvas(128, 768, CREAM)
    for u, col in ((0.07, INK), (0.17, GOLD), (0.27, INK), (0.69, INK), (0.79, GOLD), (0.89, INK)):
        fill(a, [(u, 0), (u + 0.05, 0), (u + 0.05, 1), (u, 1)], col)
    fill(a, [(0, 0.30), (1, 0.38), (1, 0.62), (0, 0.54)], INK)
    ring(a, size, (W * 0.5, H * 0.46), 0.036, CREAM)
    claw(a, size, (W * 1.02, H * 0.20), (W * 0.05, H * 0.11), 0.026, INK, 4, 0.5)
    claw(a, size, (W * -0.02, H * 0.76), (W * 0.95, H * 0.86), 0.026, INK, 4, 0.5)
    texmat("paddletex", a, 0.34)


paint_jersey()
paint_sleeve()
paint_pad()
paint_blocker()
paint_glove()
paint_mask()
paint_paddle()


# ---------------------------------------------------------------- surfaces
# CC0 scans from Poly Haven give the grain; their sources are in assets/provenance.yaml.
TEXTURES = os.path.join(ASSETS, "textures")
SCANS = {}


def scan(name):
    if name not in SCANS:
        img = bpy.data.images.load(os.path.join(TEXTURES, name + "_normal.jpg"))
        img.colorspace_settings.name = "Non-Color"
        img.pack()
        SCANS[name] = img
    return SCANS[name]


def grain(material, name, tile, strength):
    """A normal map laid on the second UV set, which is measured in metres."""
    m = MATS[material]
    nt = m.node_tree
    uv = nt.nodes.new("ShaderNodeUVMap")
    uv.uv_map = "detail"
    mapping = nt.nodes.new("ShaderNodeMapping")
    mapping.inputs["Scale"].default_value = (1 / tile, 1 / tile, 1)
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = scan(name)
    normal = nt.nodes.new("ShaderNodeNormalMap")
    normal.uv_map = "detail"
    normal.inputs["Strength"].default_value = strength
    nt.links.new(uv.outputs["UV"], mapping.inputs["Vector"])
    nt.links.new(mapping.outputs["Vector"], tex.inputs["Vector"])
    nt.links.new(tex.outputs["Color"], normal.inputs["Color"])
    nt.links.new(normal.outputs["Normal"], nt.nodes["Principled BSDF"].inputs["Normal"])


def finish(material, coat=0.0, coat_rough=0.1, sheen=0.0, rough=None):
    b = MATS[material].node_tree.nodes["Principled BSDF"]
    b.inputs["Coat Weight"].default_value = coat
    b.inputs["Coat Roughness"].default_value = coat_rough
    if sheen:
        b.inputs["Sheen Weight"].default_value = sheen
        b.inputs["Sheen Roughness"].default_value = 0.55
        b.inputs["Sheen Tint"].default_value = (0.35, 0.45, 0.6, 1.0)
    if rough is not None:
        b.inputs["Roughness"].default_value = rough


for name in ("jerseytex", "sleevetex", "trim", "jersey", "oppjersey", "opptrim", "tapewhite"):
    grain(name, "waffle_pique_cotton", 0.075, 0.42)
for name in ("pants", "oppdark", "strap", "armor", "armorface"):
    grain(name, "poly_wool_herringbone", 0.11, 0.6)
for name in ("pad", "padface", "blockertex", "glovetex", "padtrim", "leather"):
    grain(name, "leather_red_02", 0.20, 0.42)
grain("palm", "brown_leather", 0.17, 1.0)
for name in ("jerseytex", "sleevetex"):
    finish(name, sheen=0.04, rough=0.86)
for name in ("maskshell", "masktex", "maskart"):
    finish(name, coat=0.75, coat_rough=0.07)
for name in ("pad", "padface", "blockertex", "glovetex", "padtrim"):
    finish(name, coat=0.22, coat_rough=0.22, rough=0.46)
for name in ("plastic", "stick", "paddletex"):
    finish(name, coat=0.7, coat_rough=0.10)

CYLINDRICAL = ("jerseytex", "sleevetex", "pants", "trim", "oppjersey", "oppdark", "jersey")


def uv_of(material, nd, p):
    """Where a point of a painted piece lands on its sheet (p in the node's own space)."""
    if material in ("jerseytex", "sleevetex"):
        u = math.atan2(p.x, p.z) / (2 * math.pi) + 0.5
        return (u, (p.y + 0.06) / 0.62 if material == "jerseytex" else (p.y + 0.36) / 0.44)
    if material == "padface":
        hw = 5.5 * IN
        u = (p.x + hw) / (2 * hw)
        return (1 - u if nd.endswith("_R") else u, (p.y + BODY["ankleHeight"]) / (33.1 * IN))
    if material == "blockertex":
        return ((p.x + 4 * IN) / (8 * IN), (p.y - 0.045 + 7.5 * IN) / (15 * IN))
    if material == "glovetex":
        return ((p.x + 0.19) / 0.38, (p.y + 0.11) / 0.52)
    if material == "masktex":
        return (math.atan2(p.x, p.z) / (2 * math.pi) + 0.5, (0.135 + (p.y - 0.135) / 1.085) / 0.29)
    if material == "paddletex":
        return ((p.x + 1.75 * IN) / (3.5 * IN), (p.y + 26 * IN) / (26 * IN))
    return None


# ---------------------------------------------------------------- geometry store
GEO = {}  # (node, layer, material) -> [verts, faces]
NODES = []
MEASURE = {}


def node(name):
    if name not in NODES:
        NODES.append(name)


def add(nd, verts, faces, m, layer="gear"):
    node(nd)
    store = GEO.setdefault((nd, layer, m), [[], []])
    off = len(store[0])
    store[0].extend(Vector(v) for v in verts)
    store[1].extend([[i + off for i in f] for f in faces])


def bmesh_piece(verts, faces, bevel=0.0, segments=2):
    """Weld and bevel one closed piece before it joins its node."""
    bm = bmesh.new()
    bv = [bm.verts.new(v) for v in verts]
    for f in faces:
        try:
            bm.faces.new([bv[i] for i in f])
        except ValueError:
            pass
    bm.normal_update()
    if bevel > 0:
        edges = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(35)]
        bmesh.ops.bevel(bm, geom=edges, offset=bevel, segments=segments, profile=0.5, affect="EDGES", clamp_overlap=True)
    bm.verts.index_update()
    out_v = [v.co.copy() for v in bm.verts]
    out_f = [[v.index for v in f.verts] for f in bm.faces]
    bm.free()
    return out_v, out_f


# ---------------------------------------------------------------- primitives
def superellipse(a, rx, rz, e):
    c, s = math.cos(a), math.sin(a)
    return (rx * math.copysign(abs(c) ** (2 / e), c), rz * math.copysign(abs(s) ** (2 / e), s))


def resample(sections, count):
    """Evenly spaced rings along the same outline, for cloth that has to fold."""
    lengths = [0.0]
    for a, b in zip(sections, sections[1:]):
        lengths.append(lengths[-1] + abs(b[0] - a[0]))
    out, k = [], 0
    for i in range(count):
        d = lengths[-1] * i / (count - 1)
        while k < len(sections) - 2 and d > lengths[k + 1]:
            k += 1
        f = 0 if lengths[k + 1] == lengths[k] else (d - lengths[k]) / (lengths[k + 1] - lengths[k])
        out.append(tuple(x + (y - x) * f for x, y in zip(sections[k], sections[k + 1])))
    return out


def fbm(x, y, z):
    return noise.noise(Vector((x, y, z)))


def cloth_noise(a, y, big=0.0030, small=0.0011):
    x, z = math.cos(a), math.sin(a)
    return big * fbm(x * 2.3, y * 10.0, z * 2.3) + small * fbm(x * 7.0, y * 27.0, z * 7.0)


def torso_folds(a, y):
    x, z = math.cos(a), math.sin(a)
    d = cloth_noise(a, y, 0.0040, 0.0013)
    waist = max(0.0, 1.0 - abs(y - 0.035) / 0.095)  # bunched above the pants
    d += 0.0075 * waist * math.sin(y * 150.0 + 4.5 * fbm(x * 3, y * 4, z * 3))
    pit = max(0.0, 1.0 - abs(y - 0.33) / 0.12)  # pulled creases under the arms
    d += 0.0078 * abs(x) ** 3 * pit * math.sin((y + abs(z) * 0.11) * 125.0 + 2.0 * fbm(x * 5, y * 5, z * 5))
    return d


def crease_at(y0, reach=0.075, depth=0.0050):
    """Folds that gather around one height: an elbow, a knee, a hip."""
    def folds(a, y):
        x, z = math.cos(a), math.sin(a)
        near = max(0.0, 1.0 - abs(y - y0) / reach)
        return cloth_noise(a, y, 0.0017, 0.0006) + depth * near * math.sin(y * 165.0 + 3.0 * a + 4.0 * fbm(x * 4, y * 6, z * 4))
    return folds


def loft(nd, sections, m, n=28, layer="gear", caps=True, axis="y", face_mat=None, folds=None, rings_n=0):
    """sections: (t, ra, rb, ca, cb, exp). axis y: rings in x/z at height t.
    axis z: rings in x/y at depth t. axis x: rings in y/z at side position t."""
    verts, faces = [], []
    if folds:
        sections = resample(sections, rings_n)
    for (t, ra, rb, ca, cb, e) in sections:
        for i in range(n):
            a = 2 * math.pi * i / n
            u, w = superellipse(a, ra, rb, e)
            if folds:
                ln = math.hypot(u, w) or 1.0
                push = folds(math.atan2(w, u), t)
                u, w = u + u / ln * push, w + w / ln * push
            if axis == "y":
                verts.append((ca + u, t, cb + w))
            elif axis == "z":
                verts.append((ca + u, cb + w, t))
            else:
                verts.append((t, ca + u, cb + w))
    rings = len(sections)
    for r in range(rings - 1):
        for i in range(n):
            j = (i + 1) % n
            a, b, c, d = r * n + i, r * n + j, (r + 1) * n + j, (r + 1) * n + i
            faces.append([a, b, c, d])
    if caps:
        faces.append([i for i in range(n)])
        faces.append([(rings - 1) * n + i for i in range(n)][::-1])
    verts, faces = bmesh_piece(verts, faces)
    add(nd, verts, faces, m, layer)


def ellipsoid(nd, c, r, m, seg=24, rings=16, layer="gear", keep=None, face_mat=None):
    verts, faces = [], []
    for j in range(rings + 1):
        phi = math.pi * j / rings
        for i in range(seg):
            th = 2 * math.pi * i / seg
            verts.append((c[0] + r[0] * math.sin(phi) * math.cos(th),
                          c[1] + r[1] * math.cos(phi),
                          c[2] + r[2] * math.sin(phi) * math.sin(th)))
    groups = {}
    for j in range(rings):
        for i in range(seg):
            k = (i + 1) % seg
            a, b, cc, d = j * seg + i, j * seg + k, (j + 1) * seg + k, (j + 1) * seg + i
            face = [a, b, cc, d]
            if j == 0:
                face = [a, cc, d]
            if j == rings - 1:
                face = [a, b, cc]
            mid = sum((Vector(verts[q]) for q in face), Vector()) / len(face)
            if keep and not keep(mid):
                continue
            mm = face_mat(mid) if face_mat else m
            groups.setdefault(mm, []).append(face)
    for mm, fs in groups.items():
        used = sorted({q for f in fs for q in f})
        remap = {q: i for i, q in enumerate(used)}
        add(nd, [verts[q] for q in used], [[remap[q] for q in f] for f in fs], mm, layer)


def tube(nd, path, radius, m, n=8, closed=False, layer="gear", caps=True):
    pts = [Vector(p) for p in path]
    count = len(pts)
    radii = radius if isinstance(radius, (list, tuple)) else [radius] * count
    tangents = []
    for i in range(count):
        a = pts[(i - 1) % count] if (closed or i > 0) else pts[i]
        b = pts[(i + 1) % count] if (closed or i < count - 1) else pts[i]
        t = b - a
        tangents.append(t.normalized() if t.length > 1e-9 else Vector((0, 1, 0)))
    ref = Vector((0, 0, 1)) if abs(tangents[0].z) < 0.9 else Vector((1, 0, 0))
    nrm = (ref - tangents[0] * ref.dot(tangents[0])).normalized()
    verts, faces = [], []
    for i in range(count):
        t = tangents[i]
        nrm = nrm - t * nrm.dot(t)
        nrm = nrm.normalized() if nrm.length > 1e-6 else t.orthogonal().normalized()
        side = t.cross(nrm)
        for k in range(n):
            a = 2 * math.pi * k / n
            verts.append(pts[i] + (nrm * math.cos(a) + side * math.sin(a)) * radii[i])
    spans = count if closed else count - 1
    for i in range(spans):
        for k in range(n):
            j = (i + 1) % count
            l = (k + 1) % n
            faces.append([i * n + k, i * n + l, j * n + l, j * n + k])
    if caps and not closed:
        faces.append([k for k in range(n)][::-1])
        faces.append([(count - 1) * n + k for k in range(n)])
    add(nd, verts, faces, m, layer)


def smooth_path(points, per=6, closed=False):
    """Catmull-Rom through the control points."""
    p = [Vector(q) for q in points]
    n = len(p)
    out = []
    spans = n if closed else n - 1
    for i in range(spans):
        p0 = p[(i - 1) % n] if (closed or i > 0) else p[0]
        p1 = p[i]
        p2 = p[(i + 1) % n]
        p3 = p[(i + 2) % n] if (closed or i + 2 < n) else p[-1]
        for s in range(per):
            t = s / per
            t2, t3 = t * t, t * t * t
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3))
    if not closed:
        out.append(p[-1])
    return out


def box(nd, c, size, m, bevel=0.008, rot=None, layer="gear", segments=2):
    hx, hy, hz = size[0] / 2, size[1] / 2, size[2] / 2
    vs = [Vector((sx * hx, sy * hy, sz * hz)) for sx in (-1, 1) for sy in (-1, 1) for sz in (-1, 1)]
    fs = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]]
    R = rot if rot else Matrix.Identity(3)
    vs = [R @ v + Vector(c) for v in vs]
    bevel = min(bevel, min(size) * 0.45)
    vs, fs = bmesh_piece(vs, fs, bevel, segments)
    add(nd, vs, fs, m, layer)


def prism(nd, outline, z0, z1, m, bevel=0.006, layer="gear", warp=None, segments=2):
    """Extrude a flat x/y outline from z0 to z1. warp(v) bends the result."""
    n = len(outline)
    vs = [Vector((x, y, z0)) for x, y in outline] + [Vector((x, y, z1)) for x, y in outline]
    fs = [[i for i in range(n)][::-1], [n + i for i in range(n)]]
    for i in range(n):
        j = (i + 1) % n
        fs.append([i, j, n + j, n + i])
    vs, fs = bmesh_piece(vs, fs, bevel, segments)
    if warp:
        vs = [warp(v) for v in vs]
    add(nd, vs, fs, m, layer)


def rounded_rect(w, h, r, cx=0.0, cy=0.0, steps=5):
    pts = []
    for (sx, sy, a0) in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for i in range(steps + 1):
            a = math.radians(a0 + 90 * i / steps)
            pts.append((cx + sx * (w / 2 - r) + r * math.cos(a), cy + sy * (h / 2 - r) + r * math.sin(a)))
    return pts


def scale_outline(outline, perimeter):
    total = sum(math.dist(outline[i], outline[(i + 1) % len(outline)]) for i in range(len(outline)))
    k = perimeter / total
    return [(x * k, y * k) for x, y in outline]


def outline_length(outline):
    return sum(math.dist(outline[i], outline[(i + 1) % len(outline)]) for i in range(len(outline)))


def text_mesh(nd, text, size, centre, m, facing=1, depth=0.002, layer="decal"):
    cu = bpy.data.curves.new("txt", "FONT")
    cu.body = text
    cu.size = size
    cu.align_x = "CENTER"
    cu.align_y = "CENTER"
    cu.extrude = depth
    cu.offset = size * 0.022
    ob = bpy.data.objects.new("txt", cu)
    scene.collection.objects.link(ob)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    verts = [(centre[0] + facing * v.co.x, centre[1] + v.co.y, centre[2] + facing * v.co.z) for v in me.vertices]
    faces = [list(p.vertices) for p in me.polygons]
    add(nd, verts, faces, m, layer)
    bpy.data.objects.remove(ob)
    bpy.data.meshes.remove(me)


# ================================================================ SKATE (shared)
def skate(nd, boot_mat, accent, goalie=True):
    """Origin at the ankle joint; the blade's running edge is ankleHeight below."""
    base = -BODY["ankleHeight"]
    loft(nd, [(-0.095, 0.030, 0.038, 0, -0.038, 3), (-0.075, 0.052, 0.062, 0, -0.022, 3),
              (-0.010, 0.056, 0.068, 0, -0.012, 3), (0.050, 0.055, 0.047, 0, -0.035, 3),
              (0.130, 0.052, 0.034, 0, -0.050, 2.6), (0.185, 0.043, 0.028, 0, -0.056, 2.4),
              (0.205, 0.016, 0.012, 0, -0.064, 2.2)], boot_mat, axis="z", n=24)
    loft(nd, [(0.000, 0.052, 0.062, 0, -0.012, 2.6), (0.060, 0.050, 0.055, 0, -0.012, 2.4),
              (0.078, 0.047, 0.050, 0, -0.012, 2.4)], boot_mat, n=24, caps=False)
    for i, z in enumerate((0.035, 0.062, 0.090, 0.118, 0.146)):
        y = 0.014 - i * 0.012
        tube(nd, [(-0.032, y - 0.010, z), (0, y + 0.004, z + 0.012), (0.032, y - 0.010, z)], 0.0028, "lace", 6)
    ellipsoid(nd, (0, -0.068, 0.158), (0.042, 0.024, 0.040), accent, 18, 10)
    for sx in (-1, 1):
        tube(nd, smooth_path([(sx * 0.056, -0.075, -0.075), (sx * 0.059, -0.055, 0.02), (sx * 0.050, -0.072, 0.14)], 5), 0.006, accent, 6)
    box(nd, (0, base + 0.052, -0.040), (0.036, 0.040, 0.078), "plastic", 0.010)
    box(nd, (0, base + 0.052, 0.110), (0.032, 0.038, 0.084), "plastic", 0.010)
    box(nd, (0, base + 0.031, 0.035), (0.020, 0.016, 0.245), "plastic", 0.005)
    front = 0.215 if goalie else 0.19
    blade = [(-0.115, 0.012), (-0.095, 0.000), (front - 0.035, 0.000), (front, 0.016), (front - 0.012, 0.032), (-0.105, 0.032)]
    vs = [Vector((-0.0015, base + y, z)) for z, y in blade] + [Vector((0.0015, base + y, z)) for z, y in blade]
    k = len(blade)
    fs = [[i for i in range(k)], [k + i for i in range(k)][::-1]]
    fs += [[i, k + i, k + (i + 1) % k, (i + 1) % k] for i in range(k)]
    vs, fs = bmesh_piece(vs, fs)
    add(nd, vs, fs, "steel")


# ================================================================ LEG PADS
def pad(nd, side):
    """side +1 = left leg. Origin at the ankle. 11 in wide; top follows rule 11.2's
    limiting distance: floor-to-knee + 45% of knee-to-pelvis + 4 in."""
    s = side
    inner = -s
    width = 11.0 * IN
    floor_to_knee = BODY["ankleHeight"] - 0.06 + BODY["shin"]
    limit = floor_to_knee + 0.45 * BODY["thigh"] + 4.0 * IN
    base = -BODY["ankleHeight"]
    top = base + limit
    hw = width / 2
    MEASURE["padWidthIn"] = round(width / IN, 2)
    MEASURE["padHeightIn"] = round(limit / IN, 1)

    face = [(base + 0.008, hw * 0.96, 0.036, 0, 0.118, 5), (base + 0.050, hw, 0.050, 0, 0.122, 7),
            (base + 0.140, hw, 0.052, 0, 0.112, 7), (base + 0.230, hw, 0.046, 0, 0.096, 7),
            (base + 0.400, hw, 0.046, 0, 0.092, 7), (base + 0.560, hw, 0.052, 0, 0.096, 7),
            (base + 0.660, hw, 0.046, 0, 0.092, 7), (base + limit - 0.050, hw * 0.98, 0.040, 0, 0.086, 6),
            (top - 0.012, hw * 0.90, 0.032, 0, 0.082, 5), (top, hw * 0.66, 0.018, 0, 0.080, 4)]
    loft(nd, face, "padface", n=64)

    def face_z(y):
        for a, b in zip(face, face[1:]):
            if a[0] <= y <= b[0]:
                t = (y - a[0]) / (b[0] - a[0])
                return (a[4] + a[2]) * (1 - t) + (b[4] + b[2]) * t
        return face[-1][4] + face[-1][2]

    for y in (base + 0.170, base + 0.400, base + 0.500):
        pts = [(x, y, face_z(y) + 0.0012) for x in [-hw * 0.95 + i * hw * 1.9 / 10 for i in range(11)]]
        tube(nd, pts, 0.0022, "strap", 6)
    for y, h in ((base + 0.512, 0.040), (base + 0.562, 0.044), (base + 0.614, 0.044), (base + 0.664, 0.038)):
        box(nd, (0, y, face_z(y) - 0.002), (width * 0.87, h, 0.028), "pad", 0.013, segments=3)
        tube(nd, [(x, y - h / 2 - 0.003, face_z(y) + 0.008) for x in (-width * 0.42, 0, width * 0.42)], 0.0017, "padtrim" if y > base + 0.6 else "strap", 6)
    box(nd, (0, base + 0.026, face_z(base + 0.03) - 0.008), (width * 0.90, 0.036, 0.022), "pad", 0.010)
    for sx in (-1, 1):
        tube(nd, smooth_path([(sx * (hw - 0.012), y, face_z(y) - 0.002) for y in (base + 0.05, base + 0.2, base + 0.4, base + 0.56, base + 0.66, top - 0.05)], 6), 0.0042, "padtrim" if sx == side else "strap", 7)

    # boot channel: two walls behind the toe, at least 7 in of boot
    for sx in (-1, 1):
        box(nd, (sx * 0.078, base + 0.118, 0.052), (0.030, 7.0 * IN, 0.085), "pad", 0.010)
    MEASURE["padBootIn"] = 7.0
    # knee stack on the inside: risers 7 x 5.5 in, strap pad 6 x 5.5 in
    knee_y = BODY["shin"]
    box(nd, (inner * (hw - 0.035), knee_y, -0.010), (0.062, 5.5 * IN, 7.0 * IN), "pad", 0.020)
    box(nd, (inner * (hw - 0.070), knee_y + 0.004, -0.085), (0.040, 5.5 * IN, 6.0 * IN * 0.5), "leather", 0.012)
    box(nd, (inner * (hw - 0.002), knee_y, 0.000), (0.008, 5.0 * IN, 5.6 * IN), "padtrim", 0.003)
    # thigh rise backing
    box(nd, (0, top - 0.085, 0.046), (width * 0.86, 0.12, 0.022), "leather", 0.008)
    # calf wrap, inset half an inch from the inner edge, under 1 in thick
    verts, faces = [], []
    cols, rows = 9, 7
    for r in range(rows):
        y = 0.05 + r * 0.052
        for c in range(cols):
            a = math.radians(-20 + 200 * c / (cols - 1))
            verts.append((inner * -1 * 0.010 + math.cos(a) * 0.098, y, -0.004 - math.sin(a) * 0.092))
    for r in range(rows - 1):
        for c in range(cols - 1):
            a = r * cols + c
            faces.append([a, a + cols, a + cols + 1, a + 1])
    add(nd, verts, faces, "pad")
    add(nd, [(v[0] * 0.9, v[1], v[2] * 0.9) for v in verts], [f[::-1] for f in faces], "armor")
    # straps around the back of the leg, with buckles
    for y in (-0.015, 0.11, 0.24, 0.37, 0.52):
        arc = [(math.cos(math.radians(a)) * (hw - 0.018), y, 0.055 - math.sin(math.radians(a)) * 0.165) for a in range(0, 181, 15)]
        tube(nd, arc, 0.0085, "strap", 6)
        box(nd, (s * 0.108, y, -0.035), (0.016, 0.034, 0.030), "steel", 0.003)
    # toe ties
    tube(nd, smooth_path([(-0.06, base + 0.03, 0.09), (0, base + 0.005, 0.20), (0.06, base + 0.03, 0.09)], 8), 0.0035, "lace", 6)


# ================================================================ CATCHER
# A real pocket: a bowl with a leather inside, built as two halves (thumb side and finger
# side) that the game folds shut around the puck.
POCKET_DEPTH = 0.095


def catcher():
    raw = [(-0.055, 0.005), (-0.115, 0.040), (-0.158, 0.120), (-0.172, 0.215), (-0.160, 0.305), (-0.128, 0.352),
           (-0.092, 0.352), (-0.066, 0.322), (-0.040, 0.372), (0.020, 0.404), (0.085, 0.400), (0.140, 0.368),
           (0.172, 0.300), (0.180, 0.210), (0.165, 0.110), (0.125, 0.040), (0.060, 0.002)]
    outline = scale_outline(raw, 44.75 * IN)
    MEASURE["catcherPerimeterIn"] = round(outline_length(outline) / IN, 2)
    MEASURE["catcherHeelToTrapIn"] = round(max(y for _, y in outline) / IN, 1)
    MEASURE["catcherPocketDepthIn"] = round(POCKET_DEPTH / IN, 1)
    ymin, ymax = min(y for _, y in outline), max(y for _, y in outline)

    def bowl(x, y):
        r = (x / 0.176) ** 2 + ((y - 0.205) / 0.212) ** 2
        return -POCKET_DEPTH * max(0.0, 1.0 - r) ** 0.62

    def span(y):
        xs = []
        for i in range(len(outline)):
            (ax, ay), (bx, by) = outline[i], outline[(i + 1) % len(outline)]
            if (ay - y) * (by - y) <= 0 and abs(by - ay) > 1e-9:
                xs.append(ax + (bx - ax) * (y - ay) / (by - ay))
        return (min(xs), max(xs))

    front = lambda x, y: (x, y, bowl(x, y) + 0.012)
    back = lambda x, y: (x, y, bowl(x, y) * 1.10 - 0.026)
    rows, cols = 40, 18
    for nd, lo, hi in (("g_catch_t", -1.0, 0.003), ("g_catch_f", -0.003, 1.0)):
        grid = []
        for r in range(rows + 1):
            y = min(max(ymin + (ymax - ymin) * r / rows, ymin + 0.0015), ymax - 0.0015)
            x0, x1 = span(y)
            x0, x1 = max(x0, lo), min(x1, hi)
            x1 = max(x1, x0)
            grid.append([(x0 + (x1 - x0) * c / cols, y) for c in range(cols + 1)])
        n = cols + 1
        fv = [front(x, y) for row in grid for x, y in row]
        bv = [back(x, y) for row in grid for x, y in row]
        ff, bf = [], []
        for r in range(rows):
            for c in range(cols):
                q = r * n + c
                ff.append([q, q + 1, q + n + 1, q + n])
                bf.append([q, q + n, q + n + 1, q + 1])
        add(nd, fv, ff, "palm")
        add(nd, bv, bf, "glovetex")
        # the edge that joins inside to outside
        loop = [c for c in range(n)] + [r * n + cols for r in range(1, rows + 1)] \
            + [rows * n + c for c in range(cols - 1, -1, -1)] + [r * n for r in range(rows - 1, 0, -1)]
        ev = [fv[i] for i in loop] + [bv[i] for i in loop]
        k = len(loop)
        add(nd, ev, [[i, (i + 1) % k, k + (i + 1) % k, k + i] for i in range(k)], "pad")

        # rim binding and lacing around this half's part of the outline
        side = -1 if nd == "g_catch_t" else 1
        ring_pts = []
        for i in range(len(outline)):
            (ax, ay), (bx, by) = outline[i], outline[(i + 1) % len(outline)]
            for j in range(8):
                t = j / 8
                ring_pts.append((ax + (bx - ax) * t, ay + (by - ay) * t))
        mine = [side * px >= -0.004 for px, _ in ring_pts]
        start = next(i for i in range(len(ring_pts)) if mine[i] and not mine[i - 1])
        arc = []
        for i in range(len(ring_pts)):
            j = (start + i) % len(ring_pts)
            if not mine[j]:
                break
            arc.append(ring_pts[j])
        rim = [(x, y, bowl(x, y) + 0.004) for x, y in arc]
        tube(nd, rim, 0.0105, "padtrim", 8)
        lace = [(x * 0.90, (y - 0.205) * 0.91 + 0.205) for x, y in arc]
        for i in range(0, len(lace) - 4, 5):
            a, b, c = lace[i], lace[i + 2], lace[i + 4]
            tube(nd, [front(*a), (b[0] * 1.04, b[1], bowl(*b) + 0.022), front(*c)], 0.0024, "lace", 5)

        # the T-trap webbing over the top of the pocket
        def web(p, q):
            pts = [(p[0] + (q[0] - p[0]) * t / 5, p[1] + (q[1] - p[1]) * t / 5) for t in range(6)]
            pts = [(x, y) for x, y in pts if side * x >= -0.003 and span(min(max(y, ymin + 0.002), ymax - 0.002))[0] <= x <= span(min(max(y, ymin + 0.002), ymax - 0.002))[1]]
            if len(pts) > 1:
                tube(nd, [(x, y, bowl(x, y) * 0.55 + 0.012) for x, y in pts], 0.0028, "lace", 5)

        for i in range(9):
            x = -0.100 + 0.200 * i / 8
            web((x, 0.270), (x + 0.050, 0.392))
            web((x + 0.050, 0.270), (x, 0.392))
        for yy in (0.268, 0.330, 0.392):
            web((-0.105, yy - 0.004), (0.0, yy + 0.006))
            web((0.0, yy + 0.006), (0.130, yy - 0.012))
    # finger stall seams, and the thumb panel
    for x0 in (0.080, 0.125):
        tube("g_catch_f", [front(x0 * (0.55 + 0.45 * math.sin(min(1.0, t / 0.6) * math.pi / 2)), 0.055 + 0.235 * t) for t in [i / 12 for i in range(13)]], 0.0034, "leather", 6)
    tube("g_catch_t", [front(x, y) for x, y in ((-0.135, 0.11), (-0.112, 0.18), (-0.105, 0.26), (-0.125, 0.32))], 0.0080, "padtrim", 7)
    # the pocket stitching where the puck lands
    tube("g_catch_f", [front(0.004 + 0.075 * math.sin(a), 0.205 - 0.085 * math.cos(a)) for a in [i * math.pi / 16 for i in range(17)]], 0.0022, "lace", 5)
    tube("g_catch_t", [front(-0.004 - 0.075 * math.sin(a), 0.205 - 0.085 * math.cos(a)) for a in [i * math.pi / 16 for i in range(17)]], 0.0022, "lace", 5)

    # cuff: 4 in wide, under 8 in long, and the heel that joins it to the pocket
    nd = "g_catcher"
    cuff_w, cuff_len = 4.0 * IN, 7.5 * IN
    MEASURE["catcherCuffWidthIn"] = round(cuff_w / IN, 2)
    MEASURE["catcherCuffLengthIn"] = round(cuff_len / IN, 2)
    prism(nd, rounded_rect(cuff_len, cuff_w, 0.022, 0.0, -cuff_w / 2 + 0.008), -0.034, 0.022, "glovetex", 0.014)
    prism(nd, rounded_rect(0.110, 0.042, 0.014, 0.0, 0.018), -0.046, 0.000, "pad", 0.012)
    tube(nd, [(-0.085, -0.065, 0.014), (0, -0.072, 0.028), (0.085, -0.065, 0.014)], 0.008, "strap", 7)


# ================================================================ BLOCKER + STICK
def shaft_lettering(nd, text, size, centre, m):
    """Text running up a stick shaft, on its front face."""
    before = len(GEO.get((nd, "decal", m), [[], []])[0])
    text_mesh(nd, text, size, (0, 0, 0), m, depth=0.0006)
    verts = GEO[(nd, "decal", m)][0]
    for i in range(before, len(verts)):
        v = verts[i]
        verts[i] = Vector((centre[0] - v.y, centre[1] + v.x, centre[2] + v.z))


def blocker():
    nd = "g_blocker"
    w, h = 8.0 * IN, 15.0 * IN
    cy = 0.045
    MEASURE["blockerWidthIn"] = round(w / IN, 2)
    MEASURE["blockerLengthIn"] = round(h / IN, 2)

    def bend(v):
        lip = max(0.0, (v.y - cy - h * 0.30)) * -0.22
        return Vector((v.x, v.y, v.z + lip))

    prism(nd, rounded_rect(w, h, 0.028, 0, cy), 0.050, 0.092, "blockertex", 0.012, warp=bend, segments=3)
    rim = rounded_rect(w - 0.014, h - 0.014, 0.024, 0, cy)
    tube(nd, [(x, y, bend(Vector((x, y, 0.092))).z) for x, y in rim], 0.0055, "leather", 7, closed=True)
    tube(nd, [(x, y, bend(Vector((x, y, 0.0945))).z) for x, y in rounded_rect(w - 0.030, h - 0.030, 0.018, 0, cy)], 0.0016, "padtrim", 6, closed=True)
    prism(nd, rounded_rect(w * 0.86, h * 0.80, 0.02, 0, cy), 0.036, 0.052, "armor", 0.005)
    # gripping hand behind the board
    box(nd, (0.000, -0.005, 0.022), (0.105, 0.100, 0.042), "leather", 0.018)
    for i in range(4):
        y = 0.028 - i * 0.026
        tube(nd, smooth_path([(-0.050, y, 0.018), (-0.030, y, -0.030), (0.015, y, -0.036), (0.040, y, -0.014)], 5), 0.0125, "pad" if i % 2 else "padtrim", 8)
    tube(nd, smooth_path([(0.045, -0.035, 0.010), (0.040, 0.000, -0.026), (0.012, 0.030, -0.032)], 5), 0.0140, "pad", 8)
    # thumb and wrist protector (at most 7 in)
    box(nd, (0.078, 0.020, 0.012), (0.034, 6.5 * IN, 0.062), "pad", 0.014)
    MEASURE["blockerThumbIn"] = 6.5
    loft(nd, [(-0.085, 0.040, 0.036, 0, 0.000, 2.6), (-0.040, 0.052, 0.042, 0, 0.004, 2.6)], "padtrim", n=20)


def stick():
    nd = "g_stick"
    paddle_len, paddle_w = 26.0 * IN, 3.5 * IN
    MEASURE["paddleLengthIn"] = round(paddle_len / IN, 2)
    MEASURE["paddleWidthIn"] = round(paddle_w / IN, 2)
    heel = -paddle_len
    prism(nd, [(-paddle_w / 2, heel + 0.03), (paddle_w / 2, heel + 0.03), (paddle_w / 2, -0.090), (0.016, -0.030), (-0.016, -0.030), (-paddle_w / 2, -0.090)], -0.012, 0.012, "paddletex", 0.006)
    top = 1.50 - paddle_len
    box(nd, (0, top / 2 - 0.02, 0), (0.030, top + 0.04, 0.021), "stick", 0.006)
    for i in range(7):
        y = top - 0.04 - i * 0.017
        box(nd, (0, y, 0), (0.033, 0.012, 0.024), "tape", 0.003)
    ellipsoid(nd, (0, top + 0.004, 0), (0.026, 0.022, 0.022), "tape", 16, 10)
    shaft_lettering(nd, "BLUE PAINT", 0.040, (0, top * 0.50, 0.0118), "tapewhite")
    shaft_lettering(nd, "PRO 26", 0.026, (0, top * 0.20, 0.0118), "silver")
    MEASURE["stickKnobIn"] = round(0.044 / IN, 2)

    nd = "g_blade"  # origin at the heel, on the ice, running toward +x
    length, h, hh = 15.5 * IN, 3.5 * IN, 4.5 * IN
    MEASURE["bladeLengthIn"] = round(length / IN, 2)
    MEASURE["bladeHeightIn"] = round(h / IN, 2)
    MEASURE["bladeHeelIn"] = round(hh / IN, 2)
    outline = [(-0.045, 0.012), (-0.035, 0.0), (length - 0.035, 0.0), (length, 0.030), (length - 0.012, h - 0.008),
               (length - 0.045, h), (0.090, h), (0.0444, hh), (-0.0445, hh)]

    def curve(v):
        t = max(0.0, v.x / length)
        return Vector((v.x, v.y, v.z + t * t * 0.028))

    dense = []
    for i in range(len(outline)):
        a, b = Vector(outline[i] + (0,)), Vector(outline[(i + 1) % len(outline)] + (0,))
        k = max(1, int((b - a).length / 0.035))
        dense += [((a.lerp(b, j / k)).x, (a.lerp(b, j / k)).y) for j in range(k)]
    prism(nd, dense, -0.008, 0.008, "stick", 0.004, warp=curve)
    for i in range(14):
        x = 0.085 + i * 0.019
        prism(nd, [(x, 0.001), (x + 0.015, 0.001), (x + 0.022, h - 0.002), (x + 0.007, h - 0.002)], -0.0095, 0.0095, "trim", 0.001, warp=curve)


# ================================================================ TORSO, ARMS, HIPS
def chest():
    nd = "g_chest"
    loft(nd, [(-0.105, 0.232, 0.178, 0, -0.008, 2.8), (-0.015, 0.222, 0.168, 0, -0.002, 2.7), (0.080, 0.222, 0.166, 0, 0.004, 2.6),
              (0.200, 0.252, 0.185, 0, 0.008, 2.8), (0.320, 0.290, 0.185, 0, 0.006, 3.0),
              (0.415, 0.305, 0.160, 0, -0.004, 3.0), (0.475, 0.250, 0.128, 0, -0.010, 2.5),
              (0.512, 0.118, 0.092, 0, -0.008, 2.2), (0.524, 0.074, 0.070, 0, -0.004, 2)], "jerseytex", n=104, layer="jersey", folds=torso_folds, rings_n=72)
    loft(nd, [(-0.108, 0.239, 0.185, 0, -0.008, 2.8), (-0.078, 0.236, 0.181, 0, -0.007, 2.8)], "trim", n=56, layer="jersey", caps=False)
    tube(nd, [(0.072 * math.cos(a), 0.524, -0.004 + 0.068 * math.sin(a)) for a in [i * math.pi / 16 for i in range(32)]], 0.012, "trim", 8, closed=True, layer="jersey")
    # neck guard
    loft(nd, [(0.500, 0.074, 0.070, 0, -0.004, 2), (0.565, 0.062, 0.060, 0, -0.002, 2)], "armor", n=28, caps=False)
    tube(nd, [(0.063 * math.cos(a), 0.566, -0.002 + 0.061 * math.sin(a)) for a in [i * math.pi / 16 for i in range(32)]], 0.0055, "leather", 6, closed=True)
    # crest: an original mark, a puck struck by three strokes
    z = 0.200
    ring = [(0.094 * math.cos(a), 0.280 + 0.094 * math.sin(a), z - 0.008) for a in [i * math.pi / 20 for i in range(40)]]
    tube(nd, ring, 0.0085, "silver", 8, closed=True, layer="jersey")
    loft(nd, [(z - 0.028, 0.092, 0.092, 0, 0.280, 2), (z - 0.006, 0.090, 0.090, 0, 0.280, 2)], "trim", n=40, axis="z", layer="jersey")
    prism(nd, rounded_rect(0.064, 0.028, 0.013, 0.012, 0.272), z - 0.006, z + 0.002, "leather", 0.002, layer="jersey")
    for i, ln in enumerate((0.050, 0.064, 0.044)):
        y = 0.259 + i * 0.020
        prism(nd, [(-0.040 - ln * 0.5, y), (-0.018, y + 0.006), (-0.018, y + 0.015), (-0.040 - ln * 0.5, y + 0.007)], z - 0.004, z + 0.003, "silver", 0.001, layer="jersey")
    text_mesh(nd, "31", 0.215, (0, 0.270, -0.207), "silver", facing=-1)
    text_mesh(nd, "KEEPER", 0.052, (0, 0.415, -0.185), "silver", facing=-1)
    # ------------- chest and arm protector (rule 11.3), under the jersey
    loft(nd, [(0.030, 0.150, 0.100, 0, 0.000, 3), (0.170, 0.190, 0.128, 0, 0.006, 3), (0.330, 0.228, 0.130, 0, 0.004, 3),
              (0.420, 0.225, 0.110, 0, -0.008, 2.8), (0.480, 0.120, 0.080, 0, -0.008, 2.4)], "armor", n=36, layer="armor")
    for r, (y, w) in enumerate(((0.335, 0.300), (0.255, 0.290), (0.180, 0.260), (0.108, 0.230))):
        cols = 4 if r < 2 else 3
        for c in range(cols):
            x = -w / 2 + (c + 0.5) * w / cols
            box(nd, (x, y, 0.122 - r * 0.005 - abs(x) * 0.12), (w / cols - 0.010, 0.066, 0.034), "armorface", 0.012, layer="armor")
    for s in (-1, 1):
        box(nd, (s * 0.150, 0.458, 0.015), (5.4 * IN, 1.0 * IN, 0.150), "armorface", 0.010, rot=Matrix.Rotation(s * -0.24, 3, "Z"), layer="armor")
        ellipsoid(nd, (s * 0.232, 0.405, -0.004), (0.078, 0.058, 0.092), "armor", 20, 12, layer="armor")
        for k in range(3):
            box(nd, (s * 0.196, 0.140 + k * 0.070, 0.030), (0.030, 0.056, 0.150), "armorface", 0.010, layer="armor")
    box(nd, (0, 0.035, 0.100), (0.230, 0.070, 0.030), "armorface", 0.012, layer="armor")
    MEASURE["clavicleFloaterIn"] = 5.4


def arm(side):
    s = "L" if side > 0 else "R"
    L1, L2 = BODY["upperArm"], BODY["forearm"]
    nd = "g_uparm_" + s
    ellipsoid(nd, (-side * 0.008, -0.010, 0), (0.108, 0.098, 0.108), "sleevetex", 28, 18, layer="jersey")
    loft(nd, [(0.045, 0.046, 0.046, -side * 0.012, 0, 2), (0.015, 0.098, 0.100, 0, 0, 2.2), (-0.110, 0.094, 0.097, 0, 0, 2.3),
              (-0.230, 0.080, 0.082, 0, 0, 2.3), (-L1, 0.074, 0.076, 0, 0, 2.3)], "sleevetex", n=64, layer="jersey", folds=crease_at(-L1 + 0.035), rings_n=40)
    for k, (y, w) in enumerate(((-0.055, 5.5 * IN), (-0.145, 5.0 * IN), (-0.235, 4.5 * IN))):
        box(nd, (0, y, 0.012), (w, 0.082, 0.085), "armorface" if k % 2 else "armor", 0.026, layer="armor")
    ellipsoid(nd, (0, -L1, -0.008), (3.0 * IN, 0.075, 3.2 * IN), "armorface", 18, 12, layer="armor")

    nd = "g_forearm_" + s
    ellipsoid(nd, (0, 0.008, 0), (0.079, 0.074, 0.081), "sleevetex", 28, 18, layer="jersey")  # a rounded elbow
    loft(nd, [(0.030, 0.058, 0.060, 0, 0, 2.2), (0.000, 0.077, 0.079, 0, 0, 2.3), (-0.110, 0.072, 0.074, 0, 0, 2.3),
              (-0.215, 0.058, 0.060, 0, 0, 2.3), (-L2 + 0.015, 0.050, 0.052, 0, 0, 2.3)], "sleevetex", n=64, layer="jersey", folds=crease_at(-0.030), rings_n=36)
    for k, (y, w) in enumerate(((-0.060, 4.5 * IN), (-0.140, 4.2 * IN), (-0.215, 4.0 * IN))):
        box(nd, (0, y, 0.006), (w * 0.92, 0.074, 0.074), "armor" if k % 2 else "armorface", 0.022, layer="armor")
    MEASURE["bicepPadIn"] = 5.5
    MEASURE["forearmPadIn"] = 4.5


def pelvis():
    nd = "g_pelvis"
    loft(nd, [(-0.085, 0.140, 0.128, 0, -0.012, 2.6), (-0.030, 0.222, 0.176, 0, -0.018, 3.0),
              (0.060, 0.230, 0.182, 0, -0.014, 3.0), (0.150, 0.204, 0.156, 0, 0.000, 2.7),
              (0.185, 0.192, 0.144, 0, 0.000, 2.6)], "pants", n=80, folds=crease_at(-0.02, 0.10, 0.0055), rings_n=30)
    loft(nd, [(0.135, 0.196, 0.152, 0, -0.001, 2.7), (0.178, 0.186, 0.142, 0, 0.000, 2.6)], "leather", n=40, caps=False)
    for sx in (-1, 1):
        tube(nd, smooth_path([(sx * 0.231, -0.05, -0.018), (sx * 0.238, 0.06, -0.014), (sx * 0.212, 0.135, -0.002)], 5), 0.009, "padtrim", 8)
    tube(nd, smooth_path([(-0.03, 0.165, 0.142), (0, 0.120, 0.160), (0.03, 0.165, 0.142)], 8), 0.0042, "lace", 6)


def leg(side):
    s = "L" if side > 0 else "R"
    L1, L2 = BODY["thigh"], BODY["shin"]
    nd = "g_thigh_" + s
    loft(nd, [(0.020, 0.085, 0.110, 0, -0.010, 2.6), (-0.070, 0.114, 0.128, 0, 0.000, 3), (-0.220, 0.110, 0.114, 0, 0.004, 3),
              (-0.330, 0.104, 0.098, 0, 0.004, 3), (-0.345, 0.092, 0.086, 0, 0.004, 3)], "pants", n=64, folds=crease_at(-0.06, 0.11, 0.005), rings_n=32)
    # thigh guard: at most 9 in wide, 8 to 11 in long
    w, ln = 9.0 * IN, 10.0 * IN
    verts, faces = [], []
    cols, rows = 13, 8
    for r in range(rows):
        y = -0.085 - ln * r / (rows - 1)
        for c in range(cols):
            x = -w / 2 + w * c / (cols - 1)
            verts.append((x, y, 0.140 - (x / (w / 2)) ** 2 * 0.050 - 0.020 * r / (rows - 1)))
    for r in range(rows - 1):
        for c in range(cols - 1):
            a = r * cols + c
            faces.append([a, a + cols, a + cols + 1, a + 1])
    add(nd, verts, faces, "pants")
    tube(nd, [verts[c] for c in range(cols)], 0.0045, "padtrim", 6)
    MEASURE["thighGuardWidthIn"] = round(w / IN, 2)
    MEASURE["thighGuardLengthIn"] = round(ln / IN, 2)
    tube(nd, smooth_path([(side * 0.112, -0.02, 0.0), (side * 0.116, -0.14, 0.004), (side * 0.104, -0.325, 0.004)], 5), 0.009, "padtrim", 8)
    loft(nd, [(-0.300, 0.072, 0.072, 0, 0, 2), (-L1, 0.060, 0.062, 0, 0, 2)], "trim", n=24, layer="jersey")

    nd = "g_shin_" + s
    loft(nd, [(0.030, 0.055, 0.058, 0, 0, 2), (-0.040, 0.066, 0.068, 0, -0.004, 2.2), (-0.150, 0.068, 0.074, 0, -0.012, 2.2),
              (-0.300, 0.050, 0.052, 0, -0.004, 2.2), (-L2 + 0.02, 0.043, 0.046, 0, 0, 2.2)], "trim", n=48, layer="jersey", folds=crease_at(-L2 + 0.07, 0.07, 0.0035), rings_n=36)
    for y, r in ((-0.190, 0.0655), (-0.245, 0.0585)):
        loft(nd, [(y, r, r + 0.004, 0, -0.008, 2.2), (y - 0.022, r - 0.003, r + 0.001, 0, -0.008, 2.2)], "jersey", n=28, layer="jersey", caps=False)
    # knee guard (rule 11.5: 9 in or less, strapped)
    for k, (y, h) in enumerate(((0.048, 0.070), (-0.025, 0.080), (-0.100, 0.060))):
        box(nd, (0, y, 0.052 - k * 0.002), (0.130 - k * 0.012, h, 0.052), "armor" if k != 1 else "armorface", 0.022)
    for y in (0.035, -0.085):
        tube(nd, [(0.074 * math.cos(a), y, 0.074 * math.sin(a)) for a in [i * math.pi / 12 for i in range(24)]], 0.006, "strap", 6, closed=True)
    MEASURE["kneeGuardIn"] = 8.5


# ================================================================ HEAD AND MASK
def face_parts(nd, layer="body"):
    loft(nd, [(-0.010, 0.056, 0.056, 0, -0.006, 2), (0.075, 0.050, 0.052, 0, -0.002, 2)], "skin", n=20, layer=layer, caps=False)
    ellipsoid(nd, (0, 0.135, 0.008), (0.074, 0.108, 0.090), "skin", 32, 24, layer=layer)
    ellipsoid(nd, (0, 0.075, 0.040), (0.046, 0.034, 0.048), "skin", 20, 12, layer=layer)
    for sx in (-1, 1):
        ellipsoid(nd, (sx * 0.028, 0.152, 0.086), (0.0105, 0.0052, 0.0075), "eyewhite", 12, 8, layer=layer)
        ellipsoid(nd, (sx * 0.028, 0.152, 0.0935), (0.0052, 0.0052, 0.0030), "eye", 10, 6, layer=layer)
        tube(nd, [(sx * 0.014, 0.167, 0.094), (sx * 0.030, 0.171, 0.094), (sx * 0.046, 0.165, 0.086)], 0.0036, "hair", 6, layer=layer)
        ellipsoid(nd, (sx * 0.076, 0.138, -0.002), (0.010, 0.026, 0.017), "skin", 10, 8, layer=layer)
    tube(nd, [(0, 0.156, 0.092), (0, 0.135, 0.103), (0, 0.120, 0.111)], [0.006, 0.008, 0.010], "skin", 8, layer=layer)
    ellipsoid(nd, (0, 0.118, 0.103), (0.016, 0.009, 0.010), "skin", 12, 8, layer=layer)
    tube(nd, smooth_path([(-0.024, 0.096, 0.090), (0, 0.098, 0.098), (0.024, 0.096, 0.090)], 6), 0.0042, "lips", 6, layer=layer)
    ellipsoid(nd, (0, 0.160, -0.012), (0.080, 0.096, 0.090), "hair", 28, 18, layer=layer,
              keep=lambda p: p.z < 0.020 or p.y > 0.205)


def mask():
    nd = "g_head"
    face_parts(nd)
    C = Vector((0, 0.145, 0.006))
    R = Vector((0.110, 0.140, 0.128))

    def opening(p):
        dx, dy = p.x / 0.078, (p.y - 0.128) / 0.082
        return p.z > 0.035 and (dx * dx + dy * dy) < 1.0

    def keep(p):
        if opening(p):
            return False
        return p.y > 0.050 or (p.z > 0.040 and p.y > 0.020)

    def paint(p):
        band = p.y - 0.232 + 0.55 * (p.z - 0.02)
        side = abs(p.x) > 0.070 and abs((p.y - 0.10) - 0.35 * p.z) < 0.022
        chin = p.y < 0.052 and p.z > 0.05
        stripe = abs(p.x) < 0.013 and p.y > 0.215
        return "maskart" if (abs(band) < 0.016 or side or chin or stripe) else "maskshell"

    ellipsoid(nd, C, R, "masktex", 72, 52, keep=keep)
    rim = []
    for i in range(48):
        a = 2 * math.pi * i / 48
        x, y = 0.078 * math.cos(a), 0.128 + 0.082 * math.sin(a)
        q = 1 - (x / R.x) ** 2 - ((y - C.y) / R.y) ** 2
        rim.append((x, y, C.z + R.z * math.sqrt(max(q, 0.02))))
    tube(nd, rim, 0.0060, "maskart", 8, closed=True)

    def cage_z(x, y):
        return 0.152 - (x / 0.085) ** 2 * 0.040 - ((y - 0.125) / 0.095) ** 2 * 0.026

    for y in (0.060, 0.092, 0.124, 0.158, 0.192):
        span = 0.082 * math.sqrt(max(0.05, 1 - ((y - 0.126) / 0.088) ** 2))
        pts = [(x, y, cage_z(x, y)) for x in [-span + 2 * span * i / 14 for i in range(15)]]
        tube(nd, pts, 0.0026, "cage", 8)
    for x in (-0.052, -0.020, 0.020, 0.052):
        y0 = 0.126 - 0.086 * math.sqrt(max(0, 1 - (x / 0.082) ** 2))
        y1 = 0.126 + 0.086 * math.sqrt(max(0, 1 - (x / 0.082) ** 2))
        tube(nd, [(x * (1 - 0.12 * abs(i / 14 - 0.5)), y0 + (y1 - y0) * i / 14, cage_z(x, y0 + (y1 - y0) * i / 14)) for i in range(15)], 0.0026, "cage", 8)
    # vents, chin cup, straps, backplate, throat protector
    for x, y, z in ((-0.035, 0.262, 0.055), (0.035, 0.262, 0.055), (-0.028, 0.280, -0.010), (0.028, 0.280, -0.010)):
        ellipsoid(nd, (x, y, z), (0.010, 0.0042, 0.026), "leather", 10, 6)
    loft(nd, [(0.020, 0.030, 0.022, 0, 0.100, 2.4), (0.050, 0.052, 0.034, 0, 0.090, 2.4)], "maskshell", n=24)
    for y in (0.085, 0.165):
        tube(nd, [(0.114 * math.cos(math.radians(a)), y, 0.006 - 0.132 * math.sin(math.radians(a))) for a in range(0, 181, 12)], 0.0055, "leather", 6)
    ellipsoid(nd, (0, 0.135, -0.088), (0.068, 0.085, 0.038), "maskshell", 20, 14)
    for sx in (-1, 1):
        tube(nd, [(sx * 0.028, 0.030, 0.102), (sx * 0.030, -0.004, 0.104)], 0.0028, "lace", 5)
    prism(nd, [(-0.066, 0.004), (-0.050, -0.052), (0.0, -0.078), (0.050, -0.052), (0.066, 0.004), (0.0, 0.012)], 0.100, 0.108, "plastic", 0.002)


# ================================================================ SKELETON (the X-ray layer)
def long_bone(nd, a, b, r, knobs=(1.5, 1.6)):
    a, b = Vector(a), Vector(b)
    pts = [a.lerp(b, i / 8) for i in range(9)]
    radii = [r * k for k in (knobs[0], 1.15, 0.92, 0.82, 0.80, 0.84, 0.96, 1.2, knobs[1])]
    tube(nd, pts, radii, "bone", 10, layer="bone")
    for p, k in ((a, knobs[0]), (b, knobs[1])):
        ellipsoid(nd, p, (r * k * 1.05, r * k * 0.9, r * k), "bone", 12, 8, layer="bone")


def bones_pelvis():
    nd = "b_pelvis"
    for s in (-1, 1):
        def bend(v, s=s):
            return Vector((s * v.x, v.y, v.z + 0.55 * abs(v.x) - 0.070))
        prism(nd, [(0.022, 0.015), (0.060, 0.000), (0.122, 0.055), (0.128, 0.105), (0.095, 0.128), (0.045, 0.108), (0.020, 0.070)],
              -0.008, 0.008, "bone", 0.005, layer="bone", warp=bend)
        tube(nd, smooth_path([(s * 0.040, 0.000, -0.020), (s * 0.088, -0.035, 0.010), (s * 0.040, -0.072, 0.035), (s * 0.006, -0.050, 0.055)], 6), 0.011, "bone", 8, layer="bone")
        ellipsoid(nd, (s * 0.090, -0.004, 0.000), (0.028, 0.028, 0.028), "socket", 12, 8, layer="bone")
    for i in range(6):
        box(nd, (0, 0.105 - i * 0.022, -0.062 - i * 0.002), (0.062 - i * 0.008, 0.018, 0.028), "bone", 0.006, layer="bone")
    for i in range(4):
        box(nd, (0, 0.132 + i * 0.030, -0.052 + i * 0.002), (0.046, 0.022, 0.036), "bone", 0.008, layer="bone")


def bones_chest():
    nd = "b_chest"
    spine_z = lambda y: -0.055 - 0.030 * math.sin(max(0, y) / 0.52 * math.pi)
    for i in range(14):
        y = 0.020 + i * 0.033
        z = spine_z(y)
        box(nd, (0, y, z), (0.040 - i * 0.0008, 0.024, 0.032), "bone", 0.008, layer="bone")
        tube(nd, [(0, y, z - 0.014), (0, y - 0.010, z - 0.042)], [0.008, 0.004], "bone", 6, layer="bone")
    for i in range(10):
        y = 0.425 - i * 0.027
        w = 0.082 + 0.066 * math.sin(min(1.0, (i + 1.6) / 9.0) * math.pi * 0.62)
        for s in (-1, 1):
            front = (s * 0.018, y - 0.075 - i * 0.002, 0.092 - i * 0.003) if i < 7 else (s * (w * 0.75), y - 0.075, 0.055)
            tube(nd, smooth_path([(s * 0.020, y, spine_z(y)), (s * w * 0.78, y - 0.008, -0.070), (s * w, y - 0.035, -0.002),
                                  (s * w * 0.72, y - 0.062, 0.070), front], 6), 0.0055, "bone", 7, layer="bone")
    box(nd, (0, 0.290, 0.095), (0.036, 0.150, 0.014), "bone", 0.005, layer="bone")
    box(nd, (0, 0.375, 0.090), (0.052, 0.046, 0.015), "bone", 0.006, layer="bone")
    for s in (-1, 1):
        tube(nd, smooth_path([(s * 0.020, 0.395, 0.085), (s * 0.080, 0.415, 0.075), (s * 0.150, 0.420, 0.030), (s * 0.200, 0.432, -0.005)], 6), 0.0085, "bone", 8, layer="bone")
        prism(nd, [(s * 0.055, 0.405), (s * 0.150, 0.425), (s * 0.135, 0.370), (s * 0.078, 0.270)][:: s], -0.104, -0.092, "bone", 0.004, layer="bone")


def bones_head():
    nd = "b_head"
    ellipsoid(nd, (0, 0.163, -0.006), (0.070, 0.082, 0.086), "bone", 32, 24, layer="bone")
    loft(nd, [(0.095, 0.036, 0.030, 0, 0.048, 2.6), (0.140, 0.058, 0.042, 0, 0.040, 2.6)], "bone", n=24, layer="bone")
    for s in (-1, 1):
        ellipsoid(nd, (s * 0.028, 0.150, 0.076), (0.020, 0.017, 0.012), "socket", 14, 10, layer="bone")
    ellipsoid(nd, (0, 0.121, 0.083), (0.008, 0.013, 0.006), "socket", 10, 8, layer="bone")
    tube(nd, smooth_path([(-0.052, 0.112, -0.004), (-0.038, 0.062, 0.040), (0, 0.052, 0.076), (0.038, 0.062, 0.040), (0.052, 0.112, -0.004)], 8), 0.0095, "bone", 8, layer="bone")
    for y in (0.088, 0.075):
        for i in range(-4, 5):
            box(nd, (i * 0.0072, y, 0.080 - i * i * 0.0011), (0.0060, 0.0095, 0.006), "eyewhite", 0.0012, layer="bone")
    for i in range(6):
        box(nd, (0, -0.005 + i * 0.020, -0.030), (0.032, 0.014, 0.030), "bone", 0.005, layer="bone")


def bones_limbs():
    L1, L2 = BODY["upperArm"], BODY["forearm"]
    T, S = BODY["thigh"], BODY["shin"]
    for side, s in ((1, "L"), (-1, "R")):
        long_bone("b_uparm_" + s, (0, 0, 0), (0, -L1, 0), 0.0135, (1.9, 1.7))
        nd = "b_forearm_" + s
        long_bone(nd, (side * 0.014, 0, 0.0), (side * 0.018, -L2, 0.004), 0.0085, (1.2, 1.8))
        long_bone(nd, (-side * 0.012, 0.012, -0.004), (-side * 0.014, -L2, 0), 0.0075, (1.9, 1.2))
        nd = "b_thigh_" + s
        long_bone(nd, (side * 0.030, -0.050, 0), (0, -T, 0), 0.0165, (1.6, 2.0))
        tube(nd, [(side * 0.030, -0.050, 0), (side * 0.004, -0.012, 0)], 0.016, "bone", 10, layer="bone")
        ellipsoid(nd, (0, 0, 0), (0.026, 0.026, 0.026), "bone", 14, 10, layer="bone")
        nd = "b_shin_" + s
        long_bone(nd, (-side * 0.004, -0.010, 0), (-side * 0.004, -S, 0), 0.0150, (2.1, 1.4))
        long_bone(nd, (side * 0.032, -0.040, -0.012), (side * 0.026, -S, -0.008), 0.0062, (1.5, 1.5))
        ellipsoid(nd, (0, 0.012, 0.048), (0.024, 0.026, 0.012), "bone", 14, 10, layer="bone")
        nd = "b_foot_" + s
        box(nd, (0, -0.055, -0.040), (0.050, 0.040, 0.060), "bone", 0.015, layer="bone")
        box(nd, (0, -0.040, 0.000), (0.055, 0.036, 0.045), "bone", 0.013, layer="bone")
        for i in range(5):
            x = -0.026 + i * 0.013
            tube(nd, [(x * 0.8, -0.050, 0.020), (x, -0.066, 0.085)], 0.0050, "bone", 7, layer="bone")
            tube(nd, [(x, -0.068, 0.092), (x * 1.08, -0.072, 0.130 - abs(i - 1) * 0.008)], 0.0042, "bone", 7, layer="bone")
    # hands, in the wrist space of the catcher and the blocker (fingers toward +y)
    for nd, curl in (("b_hand_L", 0.012), ("b_hand_R", -0.045)):
        for i in range(8):
            ellipsoid(nd, (-0.022 + (i % 4) * 0.015, 0.006 + (i // 4) * 0.016, 0), (0.008, 0.008, 0.007), "bone", 8, 6, layer="bone")
        for i in range(4):
            x = -0.026 + i * 0.018
            y = 0.042
            prev = Vector((x * 0.7, y - 0.006, 0))
            for k, ln in enumerate((0.058, 0.036, 0.024, 0.018)):
                z = curl * (k / 3.0) ** 1.4
                nxt = Vector((x * (1.0 + 0.1 * k), y + ln if k == 0 else prev.y + ln, z))
                tube(nd, [prev, nxt], [0.0058 - k * 0.0006, 0.0052 - k * 0.0006], "bone", 7, layer="bone")
                ellipsoid(nd, nxt, (0.0058 - k * 0.0005,) * 3, "bone", 8, 6, layer="bone")
                prev = nxt
                y = nxt.y
        sx = -1
        tube(nd, smooth_path([(sx * 0.022, 0.012, 0), (sx * 0.052, 0.048, curl * 0.3), (sx * 0.062, 0.084, curl * 0.6), (sx * 0.064, 0.108, curl)], 4), 0.0052, "bone", 7, layer="bone")


# ================================================================ SHOOTER
def shooter():
    loft("s_pelvis", [(-0.075, 0.120, 0.110, 0, -0.005, 2.6), (-0.020, 0.175, 0.140, 0, -0.010, 2.8),
                      (0.090, 0.178, 0.140, 0, -0.005, 2.8), (0.170, 0.155, 0.115, 0, 0, 2.6)], "oppdark", n=32)
    nd = "s_chest"
    loft(nd, [(-0.020, 0.172, 0.122, 0, 0, 2.6), (0.150, 0.190, 0.138, 0, 0.004, 2.6), (0.320, 0.240, 0.150, 0, 0.002, 2.7),
              (0.420, 0.250, 0.130, 0, -0.006, 2.7), (0.485, 0.150, 0.096, 0, -0.008, 2.3), (0.520, 0.070, 0.066, 0, -0.004, 2)], "oppjersey", n=56, folds=torso_folds, rings_n=40)
    for y0, y1, m in ((-0.014, 0.030, "opptrim"), (0.042, 0.062, "tapewhite")):
        loft(nd, [(y0, 0.176, 0.126, 0, 0.001, 2.6), (y1, 0.180, 0.130, 0, 0.002, 2.6)], m, n=40, caps=False)
    for y in (0.296,):
        tube(nd, [(-0.085, y - 0.045, 0.146), (0, y + 0.030, 0.156), (0.085, y - 0.045, 0.146)], 0.016, "opptrim", 8)
        tube(nd, [(-0.085, y - 0.095, 0.142), (0, y - 0.020, 0.153), (0.085, y - 0.095, 0.142)], 0.010, "tapewhite", 8)
    text_mesh(nd, "9", 0.22, (0, 0.260, -0.160), "tapewhite", facing=-1)
    nd = "s_head"
    face_parts(nd, "gear")
    ellipsoid(nd, (0, 0.165, -0.004), (0.104, 0.110, 0.122), "oppdark", 36, 24, keep=lambda p: p.y > 0.172 or (p.z < -0.02 and p.y > 0.095))
    ellipsoid(nd, (0, 0.165, 0.010), (0.100, 0.085, 0.112), "visor", 36, 24, keep=lambda p: p.z > 0.070 and 0.130 < p.y < 0.182)
    for y in (0.232, 0.205):
        tube(nd, [(0.106 * math.cos(math.radians(a)), y, -0.004 - 0.124 * math.sin(math.radians(a))) for a in range(-40, 221, 13)], 0.004, "opptrim", 6)
    for sx in (-1, 1):
        tube(nd, smooth_path([(sx * 0.082, 0.15, 0.02), (sx * 0.055, 0.075, 0.07), (0, 0.045, 0.085)], 6), 0.004, "oppdark", 6)
    L1, L2, T, S = BODY["upperArm"], BODY["forearm"], BODY["thigh"], BODY["shin"]
    for s in ("L", "R"):
        loft("s_uparm_" + s, [(0.040, 0.050, 0.050, 0, 0, 2), (0.000, 0.080, 0.082, 0, 0, 2.2), (-L1, 0.058, 0.060, 0, 0, 2.3)], "oppjersey", n=36, folds=crease_at(-L1 + 0.04), rings_n=22)
        loft("s_uparm_" + s, [(-0.20, 0.0680, 0.0700, 0, 0, 2.3), (-0.245, 0.064, 0.066, 0, 0, 2.3)], "opptrim", n=20, caps=False)
        loft("s_forearm_" + s, [(0.025, 0.052, 0.054, 0, 0, 2.2), (-0.060, 0.058, 0.060, 0, 0, 2.3), (-L2 + 0.04, 0.042, 0.044, 0, 0, 2.3)], "oppjersey", n=36, folds=crease_at(-0.03), rings_n=20)
        nd = "s_glove_" + s
        loft(nd, [(-0.060, 0.050, 0.048, 0, 0, 3), (0.000, 0.042, 0.040, 0, 0, 3), (0.040, 0.058, 0.044, 0, 0, 3),
                  (0.095, 0.054, 0.042, 0, 0, 3), (0.125, 0.032, 0.026, 0, 0, 2.6)], "oppdark", n=24)
        for i in range(4):
            box(nd, (-0.036 + i * 0.024, 0.078, 0.042), (0.020, 0.060, 0.016), "opptrim" if i % 2 else "oppdark", 0.006)
        loft("s_thigh_" + s, [(0.020, 0.080, 0.095, 0, 0, 2.5), (-0.080, 0.100, 0.108, 0, 0, 3), (-0.310, 0.086, 0.084, 0, 0, 3)], "oppdark", n=36, folds=crease_at(-0.07, 0.11, 0.0045), rings_n=20)
        loft("s_thigh_" + s, [(-0.29, 0.062, 0.064, 0, 0, 2), (-T, 0.056, 0.058, 0, 0, 2)], "oppjersey", n=20)
        nd = "s_shin_" + s
        loft(nd, [(0.030, 0.058, 0.064, 0, 0, 2), (-0.120, 0.064, 0.072, 0, -0.008, 2.2), (-S + 0.02, 0.042, 0.046, 0, 0, 2.2)], "oppjersey", n=36, folds=crease_at(-S + 0.07, 0.07, 0.003), rings_n=24)
        for y, r in ((-0.20, 0.060), (-0.25, 0.055)):
            loft(nd, [(y, r, r + 0.004, 0, -0.006, 2.2), (y - 0.022, r - 0.002, r + 0.002, 0, -0.006, 2.2)], "opptrim", n=24, caps=False)
        skate("s_skate_" + s, "leather", "oppdark", goalie=False)
    nd = "s_stick"  # origin at the butt end; shaft runs down -y
    box(nd, (0, -0.655, 0), (0.030, 1.31, 0.022), "leather", 0.006)
    for i in range(5):
        box(nd, (0, -0.015 - i * 0.022, 0), (0.033, 0.016, 0.025), "tapewhite", 0.003)
    prism(nd, [(-0.012, -1.02), (0.012, -0.98), (0.012, -0.70), (-0.012, -0.74)], 0.011, 0.0125, "opptrim", 0.001)
    nd = "s_blade"  # origin at the heel, on the ice, running toward +x
    outline = [(-0.015, 0.010), (0.0, 0.0), (0.27, 0.0), (0.305, 0.022), (0.295, 0.064), (0.24, 0.074), (0.05, 0.072), (0.016, 0.095), (-0.015, 0.095)]

    def curve(v):
        t = max(0.0, v.x / 0.305)
        return Vector((v.x, v.y, v.z + t * t * 0.042))

    prism(nd, outline, -0.0055, 0.0055, "leather", 0.003, warp=curve)
    for i in range(9):
        x = 0.055 + i * 0.022
        prism(nd, [(x, 0.001), (x + 0.018, 0.001), (x + 0.024, 0.069), (x + 0.006, 0.069)], -0.007, 0.007, "tape", 0.001, warp=curve)


# ================================================================ NET AND PUCK
def net_and_puck():
    nd = "n_frame"  # origin: centre of the goal line, on the ice
    r = 0.030
    hx = 3.0 * 12 * IN + r  # 6 ft between the insides of the posts
    hy = 4.0 * 12 * IN + r  # 4 ft under the crossbar
    MEASURE["netWidthIn"] = round((hx - r) * 2 / IN, 1)
    MEASURE["netHeightIn"] = round((hy - r) / IN, 1)
    front = [(-hx, 0.0, 0), (-hx, hy - 0.09, 0)]
    front += [(-hx + 0.09 - 0.09 * math.cos(a), hy - 0.09 + 0.09 * math.sin(a), 0) for a in [i * math.pi / 16 for i in range(1, 9)]]
    front += [(hx - 0.09 + 0.09 * math.sin(a), hy - 0.09 + 0.09 * math.cos(a), 0) for a in [i * math.pi / 16 for i in range(0, 9)]]
    front += [(hx, 0.0, 0)]
    tube(nd, front, r, "goalred", 14)
    base = smooth_path([(-hx, 0.03, 0), (-1.08, 0.03, -0.45), (-0.70, 0.03, -1.02), (0, 0.03, -1.12), (0.70, 0.03, -1.02), (1.08, 0.03, -0.45), (hx, 0.03, 0)], 10)
    tube(nd, base, 0.024, "goalwhite", 10)
    top = smooth_path([(-hx + 0.09, hy, 0), (-0.80, hy - 0.01, -0.34), (0, hy - 0.02, -0.50), (0.80, hy - 0.01, -0.34), (hx - 0.09, hy, 0)], 10)
    tube(nd, top, 0.020, "goalwhite", 10)
    for x in (-0.55, 0.55):
        tube(nd, smooth_path([(x, hy - 0.02, -0.44), (x * 1.18, 0.62, -0.92), (x * 1.22, 0.04, -1.07)], 8), 0.016, "goalwhite", 8)
    skirt = smooth_path([(-hx + 6 * IN, 0.014, -0.05), (-0.98, 0.014, -0.46), (-0.64, 0.014, -0.96), (0, 0.014, -1.05), (0.64, 0.014, -0.96), (0.98, 0.014, -0.46), (hx - 6 * IN, 0.014, -0.05)], 10)
    tube(nd, skirt, 0.022, "goalwhite", 8)

    nd = "n_puck"
    d, t = 3.0 * IN, 1.0 * IN
    MEASURE["puckDiameterIn"] = 3.0
    MEASURE["puckThicknessIn"] = 1.0
    loft(nd, [(-t / 2, d / 2 - 0.003, d / 2 - 0.003, 0, 0, 2), (-t / 2 + 0.003, d / 2, d / 2, 0, 0, 2),
              (t / 2 - 0.003, d / 2, d / 2, 0, 0, 2), (t / 2, d / 2 - 0.003, d / 2 - 0.003, 0, 0, 2)], "rubber", n=40)
    for i in range(40):
        a = 2 * math.pi * i / 40
        tube(nd, [(math.cos(a) * d / 2, -0.005, math.sin(a) * d / 2), (math.cos(a) * d / 2, 0.005, math.sin(a) * d / 2)], 0.0012, "rubber", 4)
    tube(nd, [(0.024 * math.cos(a), t / 2, 0.024 * math.sin(a)) for a in [i * math.pi / 16 for i in range(32)]], 0.0016, "silver", 5, closed=True)


# ================================================================ BUILD
pelvis()
chest()
mask()
for side in (1, -1):
    arm(side)
    leg(side)
    skate("g_skate_" + ("L" if side > 0 else "R"), "leather", "plastic")
    pad("g_pad_" + ("L" if side > 0 else "R"), side)
catcher()
blocker()
stick()
bones_pelvis()
bones_chest()
bones_head()
bones_limbs()
shooter()
net_and_puck()


for key, (verts, faces) in GEO.items():
    if key[0] == "g_head" and key[1] == "gear":
        pivot = Vector((0.0, 0.135, 0.0))
        for i, v in enumerate(verts):
            verts[i] = pivot + (v - pivot) * 1.085


def to_blender(v):
    return Vector((v.x, -v.z, v.y))


empties = {}
for name in NODES:
    e = bpy.data.objects.new(name, None)
    scene.collection.objects.link(e)
    empties[name] = e

tris = 0
for (nd, layer, m), (verts, faces) in GEO.items():
    me = bpy.data.meshes.new(f"{nd}__{layer}__{m}")
    me.from_pydata([to_blender(v) for v in verts], [], faces)
    me.validate()
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(MATS[m])
    painted = uv_of(m, nd, Vector((0, 0, 0))) is not None
    me.uv_layers.new(name="UVMap")
    me.uv_layers.new(name="detail")
    main, detail = me.uv_layers["UVMap"], me.uv_layers["detail"]
    round_r = 0.16
    for poly in me.polygons:
        pts = [me.vertices[me.loops[li].vertex_index].co for li in poly.loop_indices]
        pts = [Vector((c.x, c.z, -c.y)) for c in pts]  # back to game space
        if m in CYLINDRICAL:
            metres = [(math.atan2(q.x, q.z) * round_r, q.y) for q in pts]
            if max(u for u, _ in metres) - min(u for u, _ in metres) > math.pi * round_r:
                metres = [(u + 2 * math.pi * round_r if u < 0 else u, v) for u, v in metres]
        else:
            n = poly.normal
            n = Vector((n.x, n.z, -n.y))
            axis = max(range(3), key=lambda i: abs(n[i]))
            metres = [(q.z, q.y) if axis == 0 else (q.x, q.z) if axis == 1 else (q.x, q.y) for q in pts]
        design = metres
        if painted:
            design = [uv_of(m, nd, q) for q in pts]
            if m in ("jerseytex", "sleevetex", "masktex") and max(u for u, _ in design) - min(u for u, _ in design) > 0.5:
                design = [(u + 1 if u < 0.5 else u, v) for u, v in design]
        for li, d, t in zip(poly.loop_indices, design, metres):
            main.data[li].uv = d
            detail.data[li].uv = t
    main.active_render = True
    for p in me.polygons:
        p.use_smooth = True
    me.set_sharp_from_angle(angle=math.radians(42))
    tris += sum(len(p.vertices) - 2 for p in me.polygons)
    ob = bpy.data.objects.new(f"{nd}__{layer}__{m}", me)
    scene.collection.objects.link(ob)
    ob.parent = empties[nd]

MEASURE["triangles"] = tris
MEASURE["goalieHeightM"] = HEIGHT

os.makedirs(ASSETS, exist_ok=True)
glb = os.path.join(ASSETS, "blue-paint.glb")
bpy.ops.export_scene.gltf(filepath=glb, export_format="GLB", export_apply=False, export_yup=True,
                          export_texcoords=True, export_image_format="JPEG", export_image_quality=88, export_animations=False, export_cameras=False, export_lights=False)
with open(os.path.join(ASSETS, "measurements.json"), "w") as f:
    json.dump(MEASURE, f, indent=2)
with open(glb, "rb") as f:
    data = base64.b64encode(f.read()).decode("ascii")
with open(os.path.join(ASSETS, "models.js"), "w") as f:
    f.write("// PROTOTYPE - NOT FOR PRODUCTION\n// Written by tools/build_models.py; do not edit by hand.\n")
    f.write("window.MODEL_GLB = \"" + data + "\";\n")
    f.write("window.MODEL_MEASURE = " + json.dumps(MEASURE) + ";\n")
    f.write("window.MODEL_BODY = " + json.dumps(BODY) + ";\n")
print("TRIANGLES", tris)
print("GLB_BYTES", os.path.getsize(glb))
print(json.dumps(MEASURE))
