# PROTOTYPE - NOT FOR PRODUCTION
# Question: Is a match more fun when what a player can do depends on where their head is looking?
# Date: 2026-12-27
"""MakeHuman base mesh and morph targets (CC0) as numpy arrays.

The base mesh is in decimetres, y up, facing +z, the character's left at +x. Everything returned
here is in metres in the same axes.
"""
import os
import numpy as np

DATA = os.environ.get("MAKEHUMAN_DATA", "/home/user/makehumancommunity/makehuman/makehuman/data")


class Base:
    """Vertices, UVs and faces by group of MakeHuman's base.obj."""

    def __init__(self):
        verts, uvs, groups, cur = [], [], {}, None
        with open(f"{DATA}/3dobjs/base.obj") as f:
            for line in f:
                if line.startswith("v "):
                    verts.append([float(t) for t in line.split()[1:4]])
                elif line.startswith("vt "):
                    uvs.append([float(t) for t in line.split()[1:3]])
                elif line.startswith("g "):
                    cur = line.split()[1]
                elif line.startswith("f "):
                    face = []
                    for t in line.split()[1:]:
                        a = t.split("/")
                        face.append((int(a[0]) - 1, int(a[1]) - 1 if len(a) > 1 and a[1] else 0))
                    groups.setdefault(cur, []).append(face)
        self.v = np.array(verts)
        self.uv = np.array(uvs)
        self.groups = groups
        self._cache = {}

    def target(self, name):
        """(indices, offsets) of one morph target, in base units."""
        if name not in self._cache:
            idx, off = [], []
            with open(f"{DATA}/targets/{name}.target") as f:
                for line in f:
                    if line.startswith("#") or not line.strip():
                        continue
                    p = line.split()
                    idx.append(int(p[0]))
                    off.append([float(p[1]), float(p[2]), float(p[3])])
            self._cache[name] = (np.array(idx, int), np.array(off).reshape(-1, 3))
        return self._cache[name]

    def morph(self, weights):
        """Base vertices with {target: weight} applied, in base units."""
        v = self.v.copy()
        for name, w in weights.items():
            if w:
                i, o = self.target(name)
                v[i] += o * w
        return v

    def field(self, *names):
        """Per-vertex displacement size of targets, 0..1: a soft mask of the region they move."""
        m = np.zeros(len(self.v))
        for name in names:
            i, o = self.target(name)
            d = np.linalg.norm(o, axis=1)
            m[i] = np.maximum(m[i], d / max(d.max(), 1e-9))
        return m

    def joint(self, v, name):
        ids = sorted({i for f in self.groups[f"joint-{name}"] for i, _ in f})
        return v[ids].mean(axis=0)


def body_weights(ethnic, old=0.0, muscle=0.75, weight=0.55, height=0.65):
    """Macro target weights for a grown male athlete. ethnic: {african, asian, caucasian: share}."""
    w = {}
    ages = {"young": 1 - old, "old": old}
    mus = {"averagemuscle": 1 - (muscle - 0.5) * 2, "maxmuscle": (muscle - 0.5) * 2}
    wei = {"averageweight": 1 - (weight - 0.5) * 2, "maxweight": (weight - 0.5) * 2}
    for a, aw in ages.items():
        for e, ew in ethnic.items():
            w[f"macrodetails/{e}-male-{a}"] = aw * ew
        for m, mw in mus.items():
            for k, kw in wei.items():
                s = aw * mw * kw
                w[f"macrodetails/universal-male-{a}-{m}-{k}"] = s
                w[f"macrodetails/height/male-{a}-{m}-{k}-maxheight"] = s * (height - 0.5) * 2
                w[f"macrodetails/proportions/male-{a}-{m}-{k}-idealproportions"] = s * 0.55
    return w


def both(name, w):
    return {name.format(s="l"): w, name.format(s="r"): w}


# Distinct invented faces: shape, age and features. Colours live in the skin painter.
FACES = [
    dict(id="rugged", eth={"caucasian": 1.0}, old=0.18, t={
        "head/head-rectangular": .55, "chin/chin-width-incr": .45, "chin/chin-prominent-incr": .4,
        "nose/nose-hump-incr": .55, "nose/nose-scale-horiz-incr": .25, "forehead/forehead-trans-forward": .25,
        **both("cheek/{s}-cheek-bones-incr", .4), "eyebrows/eyebrows-trans-down": .35, "neck/neck-scale-horiz-incr": .5}),
    dict(id="lean", eth={"caucasian": 1.0}, old=0.02, t={
        "head/head-oval": .7, "head/head-fat-decr": .5, "chin/chin-triangle": .35, "nose/nose-scale-vert-incr": .3,
        "nose/nose-point-up": .25, **both("cheek/{s}-cheek-volume-decr", .55), "mouth/mouth-scale-horiz-decr": .15,
        "eyebrows/eyebrows-angle-down": .3, "neck/neck-scale-horiz-incr": .25}),
    dict(id="broad", eth={"caucasian": .8, "asian": .2}, old=0.12, t={
        "head/head-square": .65, "head/head-fat-incr": .3, "chin/chin-width-incr": .55, "chin/chin-cleft-incr": .7,
        "nose/nose-width2-incr": .5, "nose/nose-flaring-incr": .35, "mouth/mouth-scale-horiz-incr": .3,
        "eyebrows/eyebrows-trans-down": .2, "neck/neck-scale-horiz-incr": .75}),
    dict(id="sharp", eth={"caucasian": .75, "african": .25}, old=0.05, t={
        "head/head-diamond": .6, **both("cheek/{s}-cheek-bones-incr", .75), "chin/chin-prominent-incr": .5,
        "nose/nose-greek-incr": .5, "nose/nose-width1-decr": .4, "mouth/mouth-lowerlip-volume-incr": .35,
        "eyebrows/eyebrows-angle-up": .3, "neck/neck-scale-horiz-incr": .4}),
    dict(id="calm", eth={"african": .85, "caucasian": .15}, old=0.06, t={
        "head/head-oval": .4, "head/head-rectangular": .25, "chin/chin-width-incr": .25,
        "mouth/mouth-scale-horiz-incr": .15, "nose/nose-scale-horiz-decr": .2, "nose/nose-scale-depth-incr": .25,
        **both("cheek/{s}-cheek-bones-incr", .35), "neck/neck-scale-horiz-incr": .5}),
    dict(id="keen", eth={"asian": .8, "caucasian": .2}, old=0.03, t={
        "head/head-triangular": .25, "chin/chin-width-incr": .3, "chin/chin-height-incr": .3,
        "nose/nose-greek-incr": .35, "nose/nose-scale-depth-incr": .4, "nose/nose-width1-decr": .3,
        "eyebrows/eyebrows-angle-up": .25, "neck/neck-scale-horiz-incr": .4}),
    dict(id="veteran", eth={"caucasian": 1.0}, old=0.5, t={
        "head/head-rectangular": .35, "head/head-age-incr": .35, "nose/nose-hump-incr": .8, "nose/nose-volume-incr": .3,
        "asym/asym-nose-1-l": .6, "chin/chin-jaw-drop-incr": .3, "chin/chin-width-incr": .35,
        "mouth/mouth-laugh-lines-in": .4, **both("eyes/{s}-eye-bag-incr", .4), "neck/neck-scale-horiz-incr": .55}),
    dict(id="young", eth={"caucasian": .7, "asian": .3}, old=0.0, t={
        "head/head-round": .35, "head/head-age-decr": .3, "chin/chin-height-decr": .25, "nose/nose-point-up": .4,
        "nose/nose-volume-decr": .2, **both("cheek/{s}-cheek-volume-incr", .35), "mouth/mouth-cupidsbow-incr": .3,
        "neck/neck-scale-horiz-incr": .2}),
    dict(id="heavy", eth={"caucasian": .55, "african": .45}, old=0.22, t={
        "head/head-square": .35, "head/head-fat-incr": .55, "nose/nose-width3-incr": .5, "nose/nose-volume-incr": .25,
        "chin/chin-jaw-drop-incr": .35, "mouth/mouth-lowerlip-height-incr": .25, "forehead/forehead-nubian-incr": .3,
        "neck/neck-scale-horiz-incr": .9, "neck/neck-double-incr": .35}),
    dict(id="hawk", eth={"caucasian": 1.0}, old=0.25, t={
        "head/head-invertedtriangular": .4, "nose/nose-curve-convex": .75, "nose/nose-scale-depth-incr": .55,
        "nose/nose-point-down": .3, "chin/chin-prominent-incr": .3, **both("cheek/{s}-cheek-inner-decr", .5),
        "eyebrows/eyebrows-trans-down": .45, "forehead/forehead-scale-vert-incr": .3, "neck/neck-scale-horiz-incr": .35}),
]

# Expressions as morph shapes: name -> targets (weights may exceed 1 a little for readability).
EXPR = {
    "blinkL": {"eye-left-closure": 1.0},
    "blinkR": {"eye-right-closure": 1.0},
    "open": {"mouth-open": 1.0},
    "smile": {"mouth-corner-puller": 1.0, "mouth-elevation": .25},
    "grit": {"mouth-retraction": .7, "mouth-compression": .5, "nose-compression": .4},
    "brow": {"eyebrows-left-down": 1.0, "eyebrows-right-down": 1.0},
    "raise": {"eyebrows-left-up": 1.0, "eyebrows-right-up": 1.0},
}


def expression(base, name, eth="caucasian"):
    """Dense offsets of one expression in base units."""
    d = np.zeros_like(base.v)
    for t, w in EXPR[name].items():
        i, o = base.target(f"expression/units/{eth}/{t}")
        d[i] += o * w
    return d
