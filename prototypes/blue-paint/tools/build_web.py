# PROTOTYPE - NOT FOR PRODUCTION
# Question: Does stopping a puck through the mask feel tense and fair?
# Date: 2026-12-29
#
# Writes a copy of the game for hosting on a web page: the same files, but three.js is
# loaded from its public CDN, so only this project's own files are uploaded.
#
# Run from the game folder:  python tools/build_web.py <out-folder>
import os
import re
import shutil
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.join(HERE, "..")
OUT = os.path.abspath(sys.argv[1])
VERSION = "0.186.1"
FILES = ["config.js", "assets/models.js", "src/pose.js", "src/audio.js", "src/world.js", "src/game.js", "src/ui.js"]

html = open(os.path.join(GAME, "index.html"), encoding="utf-8").read()
start = html.index('<script src="config.js"></script>')
inline = re.search(r"<script>\n('use strict';.*?)</script>", html, re.S).group(1)
order = FILES + ["main.js"]
loader = """<script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@%(v)s/build/three.module.js","three/addons/":"https://cdn.jsdelivr.net/npm/three@%(v)s/examples/jsm/"}}</script>
<script type="module">
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
window.THREE = Object.assign({}, T, { GLTFLoader, RoomEnvironment, EffectComposer, RenderPass, GTAOPass, UnrealBloomPass, OutputPass, ShaderPass });
// the game's own scripts, in order, once the library is there
for (const src of %(order)s) {
  await new Promise((done, fail) => { const s = document.createElement('script'); s.src = src; s.onload = done; s.onerror = fail; document.body.appendChild(s); });
}
</script>
</body>
</html>
""" % {"v": VERSION, "order": "[" + ", ".join("'%s'" % f for f in order) + "]"}

os.makedirs(OUT, exist_ok=True)  # files are written over; nothing is deleted
for f in FILES:
    os.makedirs(os.path.dirname(os.path.join(OUT, f)), exist_ok=True)
    shutil.copy(os.path.join(GAME, f), os.path.join(OUT, f))
open(os.path.join(OUT, "main.js"), "w", encoding="utf-8").write(inline)
open(os.path.join(OUT, "index.html"), "w", encoding="utf-8").write(html[:start] + loader)
print("WROTE", OUT)
