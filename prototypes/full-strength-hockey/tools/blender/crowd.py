# PROTOTYPE - NOT FOR PRODUCTION
# Question: Is a match more fun when what a player can do depends on where their head is looking?
# Date: 2026-12-27
"""Spectators as sprites: python crowd.py bodies|heads <work-dir>

Posed MakeHuman figures, dressed by inflating their own surface, rendered from the front. Bodies
come without heads (4 poses x 6 people, with a shirt mask); heads come apart at 8 turns each, so
in the game every head in the stands can follow the puck.
"""
import json
import sys
import time
import bpy
import numpy as np
from PIL import Image
import bl
import human
from shapes import *

WHAT, OUTDIR = sys.argv[1], sys.argv[2]
t0 = time.time()
RIG = json.load(open(f"{human.DATA}/rigs/default.mhskel"))
WGT = json.load(open(f"{human.DATA}/rigs/default_weights.mhw"))["weights"]
CELL = (128, 240)                 # one body, 1.28 m x 2.40 m
HEAD = 64                         # one head, .34 m square
YAWS = [-70, -50, -30, -10, 10, 30, 50, 70]

PEOPLE = [
    dict(sex="male", eth="caucasian", old=.35, w=.6, skin=(.60, .40, .30), hair=(.075, .045, .028), cut="short"),
    dict(sex="female", eth="caucasian", old=.2, w=.45, skin=(.68, .47, .37), hair=(.34, .20, .085), cut="long"),
    dict(sex="male", eth="african", old=.15, w=.55, skin=(.17, .088, .052), hair=(.010, .008, .007), cut="short"),
    dict(sex="female", eth="asian", old=.1, w=.45, skin=(.62, .42, .29), hair=(.012, .010, .010), cut="long"),
    dict(sex="male", eth="caucasian", old=.9, w=.7, skin=(.62, .40, .32), hair=(.42, .40, .38), cut="cap"),
    dict(sex="female", eth="african", old=.4, w=.6, skin=(.26, .145, .092), hair=(.016, .012, .010), cut="beanie"),
]


def person(B, P):
    w, old = {}, P["old"]
    for age, a in (("young", 1 - old), ("old", old)):
        w[f"macrodetails/{P['eth']}-{P['sex']}-{age}"] = a
        k = (P["w"] - .5) * 2
        for n, s in (("averageweight", 1 - max(k, 0) - max(-k, 0)), ("maxweight", max(k, 0)), ("minweight", max(-k, 0))):
            w[f"macrodetails/universal-{P['sex']}-{age}-averagemuscle-{n}"] = a * s
    return B.morph(w)


def joint(v, name):
    return v[RIG["joints"][name]].mean(0)


def align(a, b):
    a, b = unit(a), unit(b)
    c, d = np.cross(a, b), float(a @ b)
    K = np.array([[0, -c[2], c[1]], [c[2], 0, -c[0]], [-c[1], c[0], 0]])
    return np.eye(3) + K + K @ K / (1 + d) if d > -.9999 else -np.eye(3)


HEADS = {}


def pose(v, name):
    """Bend the rig: aim whole limbs, then skin."""
    J = {b: joint(v, d["head"]) for b, d in RIG["bones"].items()}
    par = {b: d["parent"] for b, d in RIG["bones"].items()}
    stand = name == "cheer"
    lean = {"rest": 7, "clap": 4, "cheer": -3, "watch": 24}[name]
    R = {}

    def limb(bones, a, b, d):
        r = align(J[b] - J[a], d)
        for x in bones:
            R[x] = r

    trunk = rot("x", lean)
    for b in J:
        if b.startswith("spine") and b != "spine05" or b.startswith("clavicle") or b.startswith("shoulder") or b.startswith("breast"):
            R[b] = trunk
    R["spine05"] = rot("x", lean * .5)
    for b in J:
        if b.startswith("neck"):
            R[b] = rot("x", lean * .4)
    for s, S in ((1, "L"), (-1, "R")):
        ua, fa = {
            "rest": (V(s * .30, -.86, .38), V(-s * .42, -.34, .84)),
            "clap": (V(s * .36, -.70, .56), V(-s * .50, .44, .74)),
            "cheer": (V(s * .52, .72, .18), V(-s * .06, .97, .10) if s > 0 else V(s * .22, .95, .16)),
            "watch": (V(s * .26, -.72, .64), V(-s * .30, -.44, .84)),
        }[name]
        limb([f"upperarm01.{S}", f"upperarm02.{S}"], f"upperarm01.{S}", f"lowerarm01.{S}", ua)
        limb([f"lowerarm01.{S}", f"lowerarm02.{S}", f"wrist.{S}"], f"lowerarm01.{S}", f"wrist.{S}", fa)
        if not stand:
            limb([f"upperleg01.{S}", f"upperleg02.{S}"], f"upperleg01.{S}", f"lowerleg01.{S}", V(s * .20, -.10, 1))
            limb([f"lowerleg01.{S}", f"lowerleg02.{S}", f"foot.{S}"], f"lowerleg01.{S}", f"foot.{S}", V(s * .03, -1, .04))
            R[f"foot.{S}"] = np.eye(3)
    G, T = {}, {}

    def solve(b):
        if b in G:
            return
        p = par[b]
        if p is None:
            G[b], T[b] = np.eye(3), J[b].copy()
            return
        solve(p)
        G[b] = R.get(b, G[p])
        T[b] = T[p] + G[p] @ (J[b] - J[p])
    for b in J:
        solve(b)
    HEADS["last"] = T["head"] + G["head"] @ (joint(v, RIG["bones"]["head"]["head"]) - J["head"])
    out, tot = np.zeros_like(v), np.zeros(len(v))
    for b, lst in WGT.items():
        if not lst:
            continue
        i = np.array([int(a) for a, _ in lst])
        k = np.array([float(x) for _, x in lst])
        out[i] += k[:, None] * ((v[i] - J[b]) @ G[b].T + T[b])
        tot[i] += k
    m = tot > 1e-6
    out[m] /= tot[m][:, None]
    out[~m] = v[~m]
    return out


def regions(n):
    """Which part of the outfit each vertex belongs to: 0 skin, 1 top, 2 trousers, 3 shoes, 4 head."""
    kinds = np.zeros((n, 5))
    for b, lst in WGT.items():
        k = 0
        if b.startswith(("spine", "clavicle", "shoulder", "upperarm", "lowerarm", "breast", "root")):
            k = 1
        if b.startswith(("pelvis", "upperleg", "lowerleg")):
            k = 2
        if b.startswith(("foot", "toe")):
            k = 3
        if b.startswith(("head", "neck02", "neck03", "jaw", "eye", "oris", "special", "levator", "orbicularis", "oculi", "temporalis", "risorius", "tongue")):
            k = 4
        for a, x in lst:
            kinds[int(a), k] += float(x)
    return kinds.argmax(1)


def quads(faces):
    f = []
    for q in faces:
        i = [a for a, _ in q]
        f += [(i[0], i[1], i[2]), (i[0], i[2], i[3])] if len(i) == 4 else [tuple(i)]
    return np.array(f)


def sub(v, f):
    u, i = np.unique(f, return_inverse=True)
    return v[u], np.asarray(i).reshape(-1, 3), u


def scene(ortho, look, w, h):
    s = bl.reset()
    bl.light((-1.2, 3.2, 3.4), (0, 1, 0), 95, 1.6)
    bl.light((1.8, 2.8, 2.6), (0, 1, 0), 45, 1.6, (.9, .95, 1))
    bl.light((0, 3.0, -1.8), (0, 1.2, 0), 30, 1.2)
    bl.world((.55, .60, .70), .42)
    bl.camera((0, look + 1.1, 9), (0, look, 0), 50, ortho=ortho)
    s.render.resolution_x, s.render.resolution_y = w, h
    return s


def shade(name, col, rough=.75):
    return bl.material(name, col, rough)


def main():
    B = human.Base()
    F = quads(B.groups["body"])
    reg0 = reg = regions(len(B.v))
    rng = np.random.default_rng(3)
    if WHAT == "bodies":
        poses = ["rest", "clap", "watch", "cheer"]
        W, H = CELL
        sheet, mask = Image.new("RGBA", (W * 6, H * 4)), Image.new("L", (W * 6, H * 4))
        scene(2.40, 1.20, W, H)
        anchors = [[None] * 4 for _ in PEOPLE]
        for pi, P in enumerate(PEOPLE):
            v0 = person(B, P)
            # the sweater ends in a straight hem below the hips, whatever bone moves the skin there
            hip = (joint(v0, RIG["bones"]["upperleg01.L"]["head"])[1] + joint(v0, RIG["bones"]["upperleg01.R"]["head"])[1]) / 2
            arm = np.zeros(len(v0))
            for b, lst in WGT.items():
                if b.startswith(("upperarm", "lowerarm", "shoulder", "wrist", "finger", "metacarpal")):
                    for a, x in lst:
                        arm[int(a)] += float(x)
            reg = reg0.copy()
            body = (arm < .3) & np.isin(reg0, (1, 2))
            reg[body] = np.where(v0[body][:, 1] > hip - .35, 1, 2)
            wrinkle = rng.normal(0, 1, len(v0))
            wrinkle = smooth(wrinkle, F, 3)[:len(v0)]
            for qi, name in enumerate(poses):
                v = pose(v0, name)[:, :] * .1
                at = HEADS["last"] * .1
                n = vnormals(v, F)
                top, leg, shoe = reg == 1, reg == 2, reg == 3
                grow = np.where(top, .016 + .012 * np.clip(wrinkle, -1, 1), np.where(leg, .008, np.where(shoe, .012, 0)))
                v = v + n * smooth(grow, F, 1)[:, None]
                low = v[np.unique(F)][:, 1].min()
                v = v - V(0, low, 0)
                anchors[pi][qi] = [round(float(at[0]), 4), round(float(at[1] - low), 4)]
                fr = reg[F]
                made = []
                for k, col in ((0, P["skin"]), (1, (.74, .74, .74)), (2, [(.030, .036, .055), (.02, .02, .022), (.10, .085, .06)][pi % 3]), (3, (.03, .03, .03))):
                    kf = np.where((fr == k).sum(1) >= 2, True, False) & ~(fr == 4).all(1)
                    if k == 0:
                        kf |= ((fr == 4).any(1) & ~(fr == 4).all(1)) & ~((fr == 1).sum(1) >= 2)
                    if not kf.any():
                        continue
                    a, b, _ = sub(v, F[kf])
                    o = bl.obj("p", a, b)
                    o.data.materials.append(shade("m", col))
                    made.append((k, o))
                for mode in ("c", "m"):
                    if mode == "m":
                        for k, o in made:
                            e = bpy.data.materials.new("e")
                            e.use_nodes = True
                            nt = e.node_tree
                            em = nt.nodes.new("ShaderNodeEmission")
                            em.inputs[0].default_value = (1, 1, 1, 1) if k == 1 else (0, 0, 0, 1)
                            nt.links.new(em.outputs[0], nt.nodes["Material Output"].inputs[0])
                            o.data.materials.clear()
                            o.data.materials.append(e)
                    fn = f"{OUTDIR}/_b{pi}{qi}{mode}.png"
                    bl.render(fn, W, H, 20 if mode == "c" else 4, transparent=True, view="Standard")
                    im = Image.open(fn)
                    if mode == "c":
                        sheet.paste(im, (pi * W, qi * H))
                    else:
                        mask.paste(im.convert("RGBA").split()[0], (pi * W, qi * H))
                for _, o in made:
                    bpy.data.objects.remove(o)
            print("body", pi, round(time.time() - t0, 1), flush=True)
        sheet.save(f"{OUTDIR}/crowd_body.png")
        mask.save(f"{OUTDIR}/crowd_mask.png")
        json.dump(anchors, open(f"{OUTDIR}/crowd.json", "w"))
    else:
        sheet = Image.new("RGBA", (HEAD * 8, HEAD * 6))
        scene(.34, 0, HEAD, HEAD)
        for pi, P in enumerate(PEOPLE):
            v = person(B, P) * .1
            hd = joint(v, RIG["bones"]["head"]["head"])
            v = v - hd
            n = vnormals(v, F)
            keep = (reg[F] == 4).sum(1) >= 2
            keep &= v[F].mean(1)[:, 1] > -.16
            # the scalp: above and behind a line from the brow over the ears
            q = v
            az = np.abs(np.arctan2(q[:, 0], q[:, 2]))
            line = np.interp(az, [0, .5, .9, 1.35, 1.8, np.pi], [.106, .098, .072, .034, -.01, -.060] if P["cut"] != "long" else [.100, .092, .050, -.02, -.12, -.16])
            scalp = (q[:, 1] > line) & (reg == 4)
            parts = []
            a, b, _ = sub(v, F[keep])
            parts.append((a, b, P["skin"], .55))
            hf = scalp[F].all(1) & keep
            thick = .007 if P["cut"] != "long" else .018
            hv = v + n * (thick + .006 * rng.random(len(v)))[:, None]
            a, b, _ = sub(smooth(hv, F, 1), F[hf])
            parts.append((a, b, P["hair"], .6))
            if P["cut"] in ("cap", "beanie"):
                cl = np.interp(az, [0, .6, 1.4, np.pi], [.072, .070, .040, .010])
                cf = ((q[:, 1] > cl) & (reg == 4))[F].all(1) & keep
                a, b, _ = sub(smooth(v + n * (.024 if P["cut"] == "cap" else .034), F, 2), F[cf])
                parts.append((a, b, (.05, .08, .20) if P["cut"] == "cap" else (.30, .03, .04), .8))
                if P["cut"] == "cap":
                    g = np.linspace(-.95, .95, 13)
                    brim = np.concatenate([np.stack([np.sin(g) * .088, np.full(13, .074), np.cos(g) * .105 + .010], -1), np.stack([np.sin(g) * .080, .062 - .010 * np.cos(g), np.cos(g) * .105 + .070], -1)])
                    bf = np.array([t for i in range(12) for t in ((i, i + 13, i + 1), (i + 1, i + 13, i + 14))])
                    parts.append((brim, bf, (.05, .08, .20), .8))
            for g, col in (("helper-l-eye", (.03, .022, .018)), ("helper-r-eye", (.03, .022, .018))):
                a, b, _ = sub(v, quads(B.groups[g]))
                parts.append((a, b, col, .2))
            bi, bo = B.target("eyebrows/eyebrows-trans-up")
            d = np.linalg.norm(bo, axis=1)
            br = np.zeros(len(v), bool)
            br[bi[d > d.max() * .82]] = True
            a, b, _ = sub(v + n * .002, F[br[F].all(1)])
            if len(b):
                parts.append((a, b, tuple(np.array(P["hair"]) * .9), .8))
            for yi, yaw in enumerate(YAWS):
                R = rot("y", yaw) @ rot("x", 10)
                made = []
                for a, b, col, r in parts:
                    o = bl.obj("h", (a - V(0, .02, 0)) @ R.T, b)
                    o.data.materials.append(shade("m", col, r))
                    made.append(o)
                fn = f"{OUTDIR}/_h{pi}{yi}.png"
                bl.render(fn, HEAD, HEAD, 20, transparent=True, view="Standard")
                sheet.paste(Image.open(fn), (yi * HEAD, pi * HEAD))
                for o in made:
                    bpy.data.objects.remove(o)
            print("head", pi, round(time.time() - t0, 1), flush=True)
        sheet.save(f"{OUTDIR}/crowd_head.png")


if __name__ == "__main__":
    main()
