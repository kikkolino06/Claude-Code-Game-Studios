# PROTOTYPE - NOT FOR PRODUCTION
# Question: Is a match more fun when what a player can do depends on where their head is looking?
# Date: 2026-12-27
"""Play recordings to NVIDIA's open Audio2Face-3D network and write what the face does, on the processor:

  python run.py <model-dir> <wav-dir> <out-dir> [part/of]

model-dir holds the files of huggingface.co/nvidia/Audio2Face-3D-v2.3-Mark (NVIDIA Open Model License; not kept
in this repository). Out comes one <name>.npy per recording: 30 frames a second by the 52 ARKit face shapes.
NVIDIA's own SDK runs the network on an NVIDIA card and solves the skin for the shapes with its own solver; here
onnxruntime runs the same network, and a bounded least squares does the solving with the shapes that came with it.
"""
import json
import os
import sys
import wave
import numpy as np
import onnxruntime as ort
from scipy.optimize import lsq_linear
from scipy.signal import resample_poly

MODEL, WAVS, OUT = sys.argv[1:4]
PART = [int(v) for v in sys.argv[4].split("/")] if len(sys.argv) > 4 else [0, 1]
FPS, RATE, BUF = 30, 16000, 8320
# how it is said: weights on the network's own moods
MOOD = dict(hey={"anger": .6}, here={"anger": .4}, yes={"joy": .9}, yeah={"joy": 1}, whoo={"amazement": .8}, go={"anger": .6}, manon={"fear": .4, "anger": .4}, shoot={"anger": .7},
            wheel={"anger": .5}, ohh={"amazement": 1}, ahh={"anger": .8}, ow={"pain": 1}, screen={"anger": .5})

cfg = json.load(open(f"{MODEL}/model_config.json"))["config"]
moods = json.load(open(f"{MODEL}/network_info.json"))["params"]["explicit_emotions"]
active = np.array(json.load(open(f"{MODEL}/bs_skin_config.json"))["blendshape_params"]["bsSolveActivePoses"]) > 0
z = np.load(f"{MODEL}/bs_skin.npz", allow_pickle=False)
front = z["frontalMask"]
names = [n.decode() for n in z["poseNames"] if n != b"neutral"]
shapes = np.stack([z[n][front].ravel() for n in names], 1).astype(np.float64)[:, active]
m = np.load(f"{MODEL}/model_data.npz", allow_pickle=False)
moves = m["shapes_matrix_skin"][:, front].reshape(272, -1).astype(np.float64)
still = (m["shapes_mean_skin"][front] - z["neutral"][front]).ravel().astype(np.float64)
e = np.load(f"{MODEL}/implicit_emo_db.npz", allow_pickle=False)
calm = e["emo_db"][e["emo_spec_start"][[n.decode() for n in e["emo_spec_names"]].index(cfg["source_shot"])] + cfg["source_frame"]]
opt = ort.SessionOptions()
opt.intra_op_num_threads = 1
net = ort.InferenceSession(f"{MODEL}/network.onnx", opt, providers=["CPUExecutionProvider"])
gram = shapes.T @ shapes
chol = np.linalg.cholesky(gram + np.eye(len(gram)) * np.trace(gram) / len(gram) * .01)
lift, rest = shapes.T @ moves.T, shapes.T @ still


def listen(x, mood):
    """What the network says the skin does: 272 numbers a frame."""
    x = x / max(1e-6, np.abs(x).max()) * .8 * cfg["input_strength"] if np.abs(x).max() > 0 else x
    pad = np.concatenate([np.zeros(BUF // 2), x, np.zeros(BUF)]).astype(np.float32)
    n = int(np.ceil(len(x) / RATE * FPS)) + 6
    a = np.stack([pad[k * RATE // FPS:][:BUF] for k in range(n)])[:, None]
    f = np.concatenate([calm, [mood.get(k, 0) for k in moods]]).astype(np.float32)
    f = np.tile(f, (n, 1, 1))
    return np.concatenate([net.run(None, {"input": a[k:k + 8], "emotion": f[k:k + 8]})[0][:, 0, :272] for k in range(0, n, 8)])


def solve(c):
    out = np.zeros((len(c), 52))
    for k, q in enumerate(c):
        out[k, active] = lsq_linear(chol.T, np.linalg.solve(chol, lift @ q * cfg["skin_strength"] + rest), (0, 1), tol=1e-6).x
    return out


os.makedirs(OUT, exist_ok=True)
quiet = solve(listen(np.zeros(RATE // 2), {})[:2]).mean(0)          # this actor's resting mouth is not ours
for f in sorted(os.listdir(WAVS))[PART[0]::PART[1]]:
    if not f.endswith(".wav"):
        continue
    w = wave.open(f"{WAVS}/{f}")
    x = np.frombuffer(w.readframes(w.getnframes()), "<i2") / 32768
    x = resample_poly(x, 320, 441) if w.getframerate() == 22050 else resample_poly(x, RATE, w.getframerate())
    r = np.clip(solve(listen(x, MOOD.get(f[:-5], {}))) - quiet, 0, 1)
    np.save(f"{OUT}/{f[:-4]}.npy", r.astype(np.float32))
    top = np.argsort(-r.max(0))[:5]
    print(f[:-4], len(r), " ".join(f"{names[i]} {r[:, i].max():.2f}" for i in top), flush=True)
json.dump(names, open(f"{OUT}/names.json", "w"))
