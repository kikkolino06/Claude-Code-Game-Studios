# PROTOTYPE - NOT FOR PRODUCTION
# Question: Is a match more fun when what a player can do depends on where their head is looking?
# Date: 2026-12-27
"""Put what run.py wrote into the game and into the Unreal folder:

  python pack.py <models-dir> <faces-dir> <wav-dir> <game-dir>

Writes assets/lips.js (the mouth shapes the game's heads lacked, and every shout's movement) and unreal/Speech/
(each recording with a curve sheet laid out as Live Link Face writes them). Run it with the Python that has Blender.
"""
import base64
import glob
import json
import os
import shutil
import sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, "..", "blender"), os.path.join(HERE, "..", "unreal")]
import faces
import human

MODELS, FACES, WAVS, GAME = sys.argv[1:5]
two = lambda n: [n + "Left", n + "Right"]
# new shapes of the game's heads: what each is made of
SHAPE = dict(funnel=["mouthFunnel"], pucker=["mouthPucker"], close=["mouthClose"], frown=two("mouthFrown"), upper=two("mouthUpperUp"), lower=two("mouthLowerDown"),
             stretch=two("mouthStretch"), roll=["mouthRollLower", "mouthRollUpper"], shrug=["mouthShrugLower", "mouthShrugUpper"], squint=two("eyeSquint") + two("cheekSquint"), wide=two("eyeWide"))
# what moves the seven the heads had, and how much a shout is more than speech
HAD = dict(open=["jawOpen"], smile=two("mouthSmile"), grit=two("noseSneer"), brow=two("browDown"), up=["browInnerUp"] + two("browOuterUp"))
GAIN = dict(open=2.6, smile=1.25, grit=2.0, brow=1.5, up=1.2, squint=1.4, wide=1.5, close=.9, pucker=.85, funnel=.8, shrug=.5, upper=.8, lower=1.2, frown=1.0, stretch=1.2, roll=1.0)

names = json.load(open(f"{FACES}/names.json"))
h = np.load(f"{MODELS}/heads.npz", allow_pickle=True)
S = faces.Faces(human.Base(), h["src"], .095).shapes(h["pos"].mean(0), h["eye"].mean(0), h["eyeR"].mean(0))
b64 = lambda a: base64.b64encode(a.tobytes()).decode()


def packed(d):
    s = float(np.abs(d).max() / 32767)
    return dict(t="i16", n=3, s=s, d=b64(np.round(d / s).astype("<i2")))


chan = list(HAD) + list(SHAPE)
words = {}
os.makedirs(f"{GAME}/unreal/Speech", exist_ok=True)
low = {n[0].upper() + n[1:]: i for i, n in enumerate(names)}
cols = [n[0].upper() + n[1:] for n in faces.ORDER] + "HeadYaw HeadPitch HeadRoll LeftEyeYaw LeftEyePitch LeftEyeRoll RightEyeYaw RightEyePitch RightEyeRoll".split()
for f in sorted(glob.glob(f"{FACES}/*.npy")):
    k, r = os.path.basename(f)[:-4], np.load(f)
    c = np.stack([np.clip(r[:, [names.index(n) for n in {**HAD, **SHAPE}[q]]].mean(1) * GAIN[q], 0, 1) for q in chan], 1)
    c[:, chan.index("close")] = np.minimum(c[:, chan.index("close")], c[:, 0])       # lips can only close what the jaw opened
    kiss = c[:, [chan.index("pucker"), chan.index("funnel")]]                          # both at once would push the lips off the face
    c[:, [chan.index("pucker"), chan.index("funnel")]] = kiss * np.minimum(1, .60 / np.maximum(kiss.sum(1, keepdims=True), 1e-6))
    words[k] = dict(n=len(c), d=b64(np.round(c * 255).astype("u1")))
    with open(f"{GAME}/unreal/Speech/{k}.csv", "w") as o:
        o.write(",".join(["Timecode", "BlendShapeCount"] + cols) + "\n")
        for i, row in enumerate(r):
            o.write(f"00:00:{i // 30:02d}:{i % 30:02d}.000,61," + ",".join(f"{row[low[q]]:.4f}" if q in low else "0" for q in cols) + "\n")
    shutil.copy(f"{WAVS}/{k}.wav", f"{GAME}/unreal/Speech/{k}.wav")
HEAD = "// PROTOTYPE - NOT FOR PRODUCTION\n// Question: Is a match more fun when what a player can do depends on where their head is looking?\n// Date: 2026-12-27\n// Written by tools/audio2face/pack.py from what NVIDIA's Audio2Face-3D v2.3 heard: do not edit by hand.\n"
data = dict(rate=30, had=list(HAD), names=list(SHAPE), shapes=[packed(sum(S[n] for n in l)) for l in SHAPE.values()], words=words)
js = HEAD + "FSH.DATA.lips = " + json.dumps(data, separators=(",", ":")).replace('},"', '},\n"') + ";\n"
open(f"{GAME}/assets/lips.js", "w").write(js)
print("lips.js", len(js) // 1024, "kB", len(words), "recordings;", {n: round(float(np.linalg.norm(sum(S[q] for q in l), axis=1).max() * 1000), 1) for n, l in SHAPE.items()}, "mm at most")
