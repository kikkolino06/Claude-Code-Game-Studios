# PROTOTYPE - NOT FOR PRODUCTION
# Question: Is a match more fun when what a player can do depends on where their head is looking?
# Date: 2026-12-27
"""The 52 standard face shapes (the names Apple's ARKit gave them, which Audio2Face and Unreal's Live Link
speak) for the game's heads, from MakeHuman's expression units and a few drawn by hand.

Everything is in metres in the head frame: x to his left, y up, z forward.
"""
import numpy as np

U = "expression/units/caucasian/"


def step(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


class Faces:
    def __init__(self, base, src, scale):
        self.B, self.src, self.k = base, src, scale
        self.n = len(base.v)

    def t(self, name):
        d = np.zeros((self.n, 3))
        i, o = self.B.target(U + name)
        d[i] = o
        return d[self.src] * self.k

    def shapes(self, P, eye, eye_r):
        """{name: offsets} for a head's vertices P."""
        t, x, y, z = self.t, P[:, 0], P[:, 1], P[:, 2]
        L, R = step(-.010, .010, x)[:, None], step(-.010, .010, -x)[:, None]
        pull = np.linalg.norm(t("mouth-corner-puller"), axis=1)
        top = pull > np.quantile(pull, .985)
        my, mz = P[top, 1].mean(), P[np.abs(x) < .008][:, 2].max()       # the line of the mouth
        jaw = t("mouth-open")
        down = np.clip(-jaw[:, 1] / np.quantile(-jaw[:, 1], .995), 0, 1)[:, None]
        front = step(.02, .07, z)
        lips = (np.exp(-(x / .030) ** 4) * np.exp(-((y - my) / .013) ** 2) * front)[:, None]
        above, below = step(-.002, .004, y - my)[:, None], step(-.002, .004, my - y)[:, None]
        mouth = (np.exp(-(x / .038) ** 2 - ((y - my) / .026) ** 2) * front)[:, None]
        v = lambda a, b, c: np.array([a, b, c], float)[None]
        s = {"jawOpen": jaw, "jawForward": down * v(0, .0005, .0070), "jawLeft": down * v(.0070, 0, 0), "jawRight": down * v(-.0070, 0, 0)}
        s["mouthClose"] = -jaw * np.clip(np.exp(-(x / .034) ** 4) * np.exp(-((y - my) / .012) ** 2) * front, 0, 1)[:, None]
        s["mouthFunnel"] = .8 * t("mouth-eversion") + .5 * t("mouth-protusion") + .12 * jaw
        s["mouthPucker"] = t("mouth-pursing") + .5 * t("mouth-protusion")
        s["mouthLeft"], s["mouthRight"] = mouth * v(.0080, 0, -.0008), mouth * v(-.0080, 0, -.0008)
        s["mouthRollLower"], s["mouthRollUpper"] = lips * below * v(0, .0030, -.0050), lips * above * v(0, -.0030, -.0050)
        s["mouthShrugLower"] = (t("mouth-protusion") * .6 + mouth * v(0, .0035, .0010)) * below
        s["mouthShrugUpper"] = t("mouth-elevation") * above + mouth * above * v(0, .0010, .0008)
        s["browInnerUp"] = t("eyebrows-left-inner-up") + t("eyebrows-right-inner-up")
        two = {
            "mouthSmile": t("mouth-corner-puller") + .2 * t("mouth-elevation"), "mouthFrown": t("mouth-depression"), "mouthDimple": .5 * t("mouth-retraction") + .2 * t("mouth-corner-puller"),
            "mouthStretch": t("mouth-depression-retraction"), "mouthPress": t("mouth-compression"), "mouthLowerDown": t("mouth-part-later") * below + mouth * below * v(0, -.0040, .0006), "mouthUpperUp": t("mouth-upward-retraction") * above + mouth * above * v(0, .0022, .0004),
        }
        for side, half, eyec, sg in (("Left", L, eye[0], 1), ("Right", R, eye[1], -1)):
            w = side.lower()
            for k, d in two.items():
                s[k + side] = d * half
            under = np.exp(-((x - eyec[0]) / .020) ** 2 - ((y - eyec[1] + .024) / .013) ** 2)[:, None] * front[:, None]
            cheek = np.exp(-((x - sg * .044) / .020) ** 2 - ((y - my - .006) / .024) ** 2)[:, None] * step(-.01, .05, z)[:, None]
            s.setdefault("cheekPuff", 0)
            s["cheekPuff"] = s["cheekPuff"] + cheek * v(sg * .0075, 0, .0055)
            s["cheekSquint" + side] = under * v(0, .0040, .0014) + .25 * t(f"eye-{w}-slit")
            shut, wide = t(f"eye-{w}-closure"), t(f"eye-{w}-opened-up")
            s["eyeBlink" + side], s["eyeWide" + side], s["eyeSquint" + side] = shut, wide, t(f"eye-{w}-slit")
            s["eyeLookUp" + side], s["eyeLookDown" + side], s["eyeLookIn" + side], s["eyeLookOut" + side] = .35 * wide, .35 * shut, 0 * shut, 0 * shut
            s["browDown" + side], s["browOuterUp" + side] = t(f"eyebrows-{w}-down"), t(f"eyebrows-{w}-extern-up")
            s["noseSneer" + side] = t(f"nose-{w}-elevation") + .3 * t(f"nose-{w}-dilatation")
        s["tongueOut"] = .15 * jaw
        return s


NAMES = ("eyeBlink eyeLookDown eyeLookIn eyeLookOut eyeLookUp eyeSquint eyeWide".split(), "jawForward jawLeft jawRight jawOpen mouthClose mouthFunnel mouthPucker mouthLeft mouthRight".split(),
         "mouthSmile mouthFrown mouthDimple mouthStretch".split(), "mouthRollLower mouthRollUpper mouthShrugLower mouthShrugUpper".split(), "mouthPress mouthLowerDown mouthUpperUp browDown".split(), ["browInnerUp"], ["browOuterUp"], ["cheekPuff"], ["cheekSquint", "noseSneer"], ["tongueOut"])
ORDER = [n + s for g, pair in zip(NAMES, (1, 0, 1, 0, 1, 0, 1, 0, 1, 0)) for s0 in ([("Left", "Right")] if pair else [("",)]) for n in g for s in s0]
assert len(ORDER) == 52, len(ORDER)


def turn(p, c, yaw, pitch):
    """Offsets that roll an eyeball round its centre. yaw to his left, pitch up."""
    q, cy, sy, cp, sp = p - c, np.cos(yaw), np.sin(yaw), np.cos(pitch), np.sin(pitch)
    a = np.stack([q[:, 0], q[:, 1] * cp + q[:, 2] * sp, -q[:, 1] * sp + q[:, 2] * cp], 1)
    return np.stack([a[:, 0] * cy + a[:, 2] * sy, a[:, 1], -a[:, 0] * sy + a[:, 2] * cy], 1) - q
