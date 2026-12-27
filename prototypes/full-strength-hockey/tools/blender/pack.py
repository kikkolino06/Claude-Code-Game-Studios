# PROTOTYPE - NOT FOR PRODUCTION
# Question: Is a match more fun when what a player can do depends on where their head is looking?
# Date: 2026-12-27
"""Pack the builders' output into scripts the page can load from disk: python pack.py <work-dir> <assets-dir>

models.js holds quantised geometry, textures-*.js hold the images, all as base64 under FSH.DATA.
"""
import base64
import io
import json
import sys
import numpy as np
from PIL import Image
from shapes import *

W, OUT = sys.argv[1], sys.argv[2]
HEAD = """// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
// Written by tools/blender/pack.py: do not edit by hand.
globalThis.FSH = globalThis.FSH || {}; FSH.DATA = FSH.DATA || { models: {}, tex: {} };
"""


def b64(a):
    return base64.b64encode(np.ascontiguousarray(a).tobytes()).decode()


def pos(a):
    a = np.asarray(a, float)
    s = float(np.abs(a).max()) / 32767
    return dict(t="i16", n=a.shape[-1], s=s, d=b64(np.round(a / s).astype("<i2")))


def nor(a):
    return dict(t="i8", n=3, s=1 / 127, d=b64(np.round(np.asarray(a) * 127).clip(-127, 127).astype("i1")))


def uvs(a):
    a = np.asarray(a, float)
    s = max(1.0, float(a.max())) / 65535
    return dict(t="u16", n=2, s=s, d=b64(np.round(a.clip(0) / s).clip(0, 65535).astype("<u2")))


def idx(a):
    return dict(t="u16", n=1, s=1, d=b64(np.asarray(a).reshape(-1).astype("<u2")))


def skin(si, sw):
    q = np.floor(np.asarray(sw) * 255 + .5).astype(int)
    q[:, 0] += 255 - q.sum(1)
    return dict(t="u8", n=4, s=1, d=b64(np.asarray(si).astype("u1"))), dict(t="u8", n=4, s=1 / 255, d=b64(q.clip(0, 255).astype("u1")))


models = {}
for kind in ("skater", "goalie", "official"):
    z = np.load(f"{W}/{kind}.npz", allow_pickle=True)
    for g in ("jersey", "gear"):
        for q in range(3):
            k = f"{g}{q}_"
            i, w = skin(z[k + "si"], z[k + "sw"])
            m = dict(p=pos(z[k + "p"]), n=nor(z[k + "n"]), uv=uvs(z[k + "uv"]), i=idx(z[k + "idx"]), si=i, sw=w)
            if g == "gear":
                m["part"] = dict(t="u8", n=1, s=1, d=b64(z[k + "part"].astype("u1")))
            models[f"{kind}_{g}{q}"] = m
    models[f"{kind}_parts"] = [str(p) for p in z["parts"]]
h = np.load(f"{W}/heads.npz", allow_pickle=True)
models["heads"] = dict(uv=uvs(h["uv"]), i=idx(h["idx"]), w=dict(t="u8", n=1, s=1 / 255, d=b64(np.round(h["headw"] * 255).astype("u1"))),
                       pos=[pos(p) for p in h["pos"]], nor=[nor(p) for p in h["nor"]], expr=[pos(p) for p in h["expr"]], exprNames=[str(n) for n in h["exprNames"]],
                       lod1v=idx(h["lod1_v"]), lod1i=idx(h["lod1_idx"]), lod2v=idx(h["lod2_v"]), lod2i=idx(h["lod2_idx"]),
                       eye=np.round(h["eye"], 5).tolist(), eyeR=np.round(h["eyeR"], 5).tolist())
l = np.load(f"{W}/looks.npz")
models["looks"] = {k: l[k].tolist() for k in l.files}
a = np.load(f"{W}/hair.npz")
models["hair"] = dict(p=pos(a["p"]), n=nor(a["n"]), i=idx(a["idx"]))
e = np.load(f"{W}/extras.npz")
for k in ("skater", "goalie"):
    for q in range(3):
        models[f"stick_{k}{q}"] = dict(p=pos(e[f"stick_{k}{q}_p"]), n=nor(e[f"stick_{k}{q}_n"]), uv=uvs(e[f"stick_{k}{q}_uv"]), i=idx(e[f"stick_{k}{q}_idx"]))
models["visor"] = dict(p=pos(e["visor_p"]), n=nor(e["visor_n"]), i=idx(e["visor_idx"]))
for k in ("teethU", "teethL", "tongue"):
    models[k] = dict(p=[pos(p) for p in e[k + "_p"]], n=nor(e[k + "_n"]), i=idx(e[k + "_idx"]))
models["rest"] = {b: dict(o=np.round(o, 6).tolist(), f=np.round(f, 7).T.reshape(-1).tolist()) for b, (o, f) in SK.items()}  # f: X, Y, Z columns in turn
models["bones"] = BONES
models["len"] = LEN
models["crowd"] = json.load(open(f"{W}/crowd.json"))
js = HEAD + "FSH.DATA.models = " + json.dumps(models, separators=(",", ":")).replace('},"', '},\n"') + ";\n"
open(f"{OUT}/models.js", "w").write(js)
print("models.js", len(js) // 1024, "kB")


def img(path, fmt, size=None, mode=None, **kw):
    im = Image.open(path)
    if mode:
        im = im.convert(mode)
    if size and im.size[0] != size:
        im = im.resize((size, size), Image.LANCZOS)
    b = io.BytesIO()
    im.save(b, fmt, **kw)
    return f"data:image/{fmt.lower()};base64," + base64.b64encode(b.getvalue()).decode()


tex = {"gear": {}, "faces": {}, "crowd": {}}
for k in ("skater", "goalie", "official"):
    g = tex["gear"]
    g[f"{k}_jersey_n"] = img(f"{W}/{k}_jersey_n.png", "JPEG", mode="RGB", quality=90, subsampling=0)
    g[f"{k}_gear_n"] = img(f"{W}/{k}_gear_n.png", "JPEG", mode="RGB", quality=94 if k == "goalie" else 88, subsampling=0)
    g[f"{k}_jersey_ao"] = img(f"{W}/{k}_jersey_ao.png", "JPEG", mode="L", quality=86)
    g[f"{k}_gear_ao"] = img(f"{W}/{k}_gear_ao.png", "JPEG", mode="L", quality=86)
    g[f"{k}_gear_zone"] = img(f"{W}/{k}_gear_zone.png", "PNG", optimize=True)
for n in range(10):
    tex["faces"][f"face_{n}"] = img(f"{W}/face_{n}.png", "JPEG", mode="RGB", quality=90, subsampling=0)
    tex["faces"][f"bump_{n}"] = img(f"{W}/bump_{n}.png", "JPEG", mode="L", quality=84)
for k in ("body", "head"):
    tex["crowd"][f"crowd_{k}"] = img(f"{W}/crowd_{k}.png", "PNG", optimize=True)
tex["crowd"]["crowd_mask"] = img(f"{W}/crowd_mask.png", "PNG", optimize=True)
for g, t in tex.items():
    js = HEAD + "".join(f'FSH.DATA.tex["{k}"] = "{v}";\n' for k, v in t.items())
    open(f"{OUT}/textures-{g}.js", "w").write(js)
    print(f"textures-{g}.js", len(js) // 1024, "kB", {k: len(v) // 1024 for k, v in t.items()})
