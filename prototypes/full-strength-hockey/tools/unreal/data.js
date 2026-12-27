// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
'use strict';
// What the Unreal version needs to dress its players itself: node data.js <out: ../../unreal/Content/Data>   (needs Playwright and Chromium)
// Zone maps of the equipment, how much of each club colour every point of a jersey takes, and where on it the
// wearer's number lies. Saved as QOI pictures, which the game reads without the engine's help.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), { pathToFileURL } = require('url'), OUT = path.resolve(process.argv[2] || 'data'); fs.mkdirSync(OUT, { recursive: true });
/** The "quite OK image" format, https://qoiformat.org. */
function qoi(w, h, d) {
  const o = Buffer.alloc(14 + w * h * 5 + 8); let p = o.write('qoif', 0); p = o.writeUInt32BE(w, p); p = o.writeUInt32BE(h, p); o[p++] = 4; o[p++] = 0;
  const seen = new Uint8Array(256), px = [0, 0, 0, 255]; let run = 0;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2], a = d[i + 3];
    if (r === px[0] && g === px[1] && b === px[2] && a === px[3]) { if (++run === 62 || i + 4 === d.length) { o[p++] = 0xc0 | run - 1; run = 0; } continue; }
    if (run) { o[p++] = 0xc0 | run - 1; run = 0; }
    const k = (r * 3 + g * 5 + b * 7 + a * 11) % 64 * 4;
    if (seen[k] === r && seen[k + 1] === g && seen[k + 2] === b && seen[k + 3] === a) o[p++] = k / 4; else {
      seen.set([r, g, b, a], k);
      if (a === px[3]) { const s = v => (v << 24) >> 24, x = s(r - px[0]), y = s(g - px[1]), z = s(b - px[2]), u = x - y, v = z - y; if (x > -3 && x < 2 && y > -3 && y < 2 && z > -3 && z < 2) o[p++] = 0x40 | x + 2 << 4 | y + 2 << 2 | z + 2; else if (u > -9 && u < 8 && y > -33 && y < 32 && v > -9 && v < 8) { o[p++] = 0x80 | y + 32; o[p++] = u + 8 << 4 | v + 8; } else { o[p++] = 0xfe; o[p++] = r; o[p++] = g; o[p++] = b; } } else { o[p++] = 0xff; o[p++] = r; o[p++] = g; o[p++] = b; o[p++] = a; }
    }
    px[0] = r; px[1] = g; px[2] = b; px[3] = a;
  }
  o[p + 7] = 1; return o.subarray(0, p + 8);
}
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 640, height: 360 } }); p.on('pageerror', e => { console.log(e.stack); process.exitCode = 1; });
  await p.goto(pathToFileURL(path.join(__dirname, '../../index.html')).href + '?manual=1&scene=play&quality=high&seed=5'); await p.waitForFunction(() => document.body.dataset.ready, null, { timeout: 40000 });
  await p.evaluate(() => {
    const F = FSH, L = F.Look, T3 = THREE, r = game.view.r, scene = new T3.Scene(), cam = new T3.PerspectiveCamera(); scene.add(new T3.AmbientLight('#fff', 1));
    const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
    window.b64 = b64;
    window.flat = (geo, mat, size, patch) => { // the shader's own colours, linear, laid flat along the UVs
      const ud = mat.userData; mat.userData = {}; const m = mat.clone(); mat.userData = ud; m.side = T3.DoubleSide; const tag = 'flat' + Math.random(); m.customProgramCacheKey = () => tag; const off = { value: new T3.Vector2() };
      m.onBeforeCompile = s => { mat.onBeforeCompile(s, r); s.uniforms.uOff = off; s.vertexShader = s.vertexShader.replace('#include <common>', 'uniform vec2 uOff;\n#include <common>').replace('#include <fog_vertex>', '#include <fog_vertex>\ngl_Position = vec4(uv*2. - 1. + uOff, 0., 1.);'); s.fragmentShader = s.fragmentShader.replace(/float inside = [^;]+;/, 'float inside = 1.;').replace('#include <opaque_fragment>', patch || 'gl_FragColor = vec4(diffuseColor.rgb, 1.);').replace('#include <tonemapping_fragment>', '').replace('#include <colorspace_fragment>', ''); };
      const q = new T3.Mesh(geo, m), rt = new T3.WebGLRenderTarget(size, size, { depthBuffer: false }); q.frustumCulled = false; m.depthTest = false; m.depthWrite = false; scene.add(q); const old = r.getRenderTarget(), auto = r.autoClear, cc = r.getClearColor(new T3.Color()), ca = r.getClearAlpha(); r.setRenderTarget(rt); r.setClearColor(0x000000, 0); r.clear(); r.autoClear = false;
      for (const w of [5, 2, 0]) for (let a = 0; a < (w ? 4 : 1); a++) { off.value.set(Math.cos(a * Math.PI / 2 + w) * w * 2 / size, Math.sin(a * Math.PI / 2 + w) * w * 2 / size); r.render(scene, cam); }
      const px = new Uint8Array(size * size * 4), up = new Uint8Array(size * size * 4); r.readRenderTargetPixels(rt, 0, 0, size, size, px); r.setRenderTarget(old); r.autoClear = auto; r.setClearColor(cc, ca); scene.remove(q); m.dispose(); rt.dispose(); for (let y = 0; y < size; y++) up.set(px.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4); return up;
    };
    const one = (w, h, f) => { const d = new Uint8Array(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d.set(f((x + 0.5) / w, (y + 0.5) / h), (y * w + x) * 4); const t = new T3.DataTexture(d, w, h); t.magFilter = t.minFilter = T3.LinearFilter; t.needsUpdate = true; return t; };
    window.black = one(4, 4, () => [0, 0, 0, 255]); window.white = one(4, 4, () => [255, 255, 255, 255]); window.rampX = one(256, 4, x => [Math.round(x * 256 - 0.5), 0, 0, 255]); window.rampY = one(4, 256, (x, y) => [Math.round(y * 256 - 0.5), 0, 0, 255]); window.solid = one(4, 4, () => [255, 0, 0, 255]);
    window.join = (a, b, c, d) => { const o = new Uint8Array(a.length); for (let i = 0; i < o.length; i += 4) { o[i] = a[i]; o[i + 1] = b ? b[i] : 0; o[i + 2] = c ? c[i] : 0; o[i + 3] = d ? d[i] : 255; } return o; };
    window.rigs = club => { const P = game.view.people; P.cast({ club: [club, (club + 3) % 6] }); const T = F.TEAMS[club]; return { skater: P.rigs.get(T.F[0][0].num), goalie: P.rigs.get(T.G[0].num) }; };
    window.paint = (mat, o) => { const u = mat.userData.u; mat.map = o.map || black; u.uStripe.value[0].set(o.trim ? '#fff' : '#000'); u.uStripe.value[1].set(o.line ? '#fff' : '#000'); u.cNeck.value.set(o.neck ? '#fff' : '#000'); u.cInset.value.set(o.inset ? '#fff' : '#000'); u.cLace.value.set(o.lace ? '#fff' : '#000'); if (u.tNum) { u.tNum.value = o.num || black; u.cNum.value.set('#fff'); u.cEdge.value.set('#000'); u.uCell.value.set(0, 0, 1, 1); u.uLetter.value = 1; } };
  });
  const save = (n, s, size) => { const d = Buffer.from(s, 'base64'), q = qoi(size, d.length / size / 4, d); fs.writeFileSync(path.join(OUT, n + '.qoi'), q); console.log(n, size, d.length / size / 4, q.length >> 10, 'K'); };
  for (const kind of ['skater', 'goalie']) {
    const o = await p.evaluate(kind => { const F = FSH, L = F.Look, m = rigs(1)[kind].mats.cloth, g = L.clothGeo(kind, 0), S = 1024, f = q => (paint(m, q), flat(g, m, S)), W = 'white', all = f({ map: white, trim: 1, line: 1, neck: 1, inset: 1, lace: 1 });
      const at = 'vec2 q_ = vec2(dot(uCrest[0], vec3(vRest.xy, 1.)), dot(uCrest[1], vec3(vRest.xy, 1.))), r_ = (q_ - uCrest[2].xy)/uCrest[2].z; r_.y *= .92; bool in_ = (vMapUv.y < .38 ? vRim.z > .36 : vMapUv.x < .5) && vRest.z > .05 && dot(r_, r_) < 1.; gl_FragColor = in_ ? vec4((q_ - vMapUv)*8. + .5, 1., 1.) : vec4(.5, .5, 0., 1.);'; // the crest is sewn on flat
      return { sewn: b64(join(all, f({ neck: 1 }), f({ inset: 1 }), f({ lace: 1 }))), number: b64(join(f({ num: rampX }), f({ num: rampY }), f({ num: solid }))), crest: b64(flat(g, m, S, at)) }; }, kind);
    for (const k in o) save(`${kind}_${k}`, o[k], 1024);
  }
  for (let c = 0; c < 6; c++) { const o = await p.evaluate(c => { const F = FSH, L = F.Look, R = rigs(c), out = {}; for (const kind of ['skater', 'goalie']) { const m = R[kind].mats.cloth, g = L.clothGeo(kind, 0), f = q => (paint(m, q), flat(g, m, 1024)); out[kind + '_cut_' + F.TEAMS[c].key] = b64(join(f({ trim: 1 }), f({ line: 1 }))); } return out; }, c); for (const k in o) save(k, o[k], 1024); }
  const h = await p.evaluate(() => { const F = FSH, L = F.Look, m = rigs(1).skater.mats.gear, u = m.userData.u, g = L.geo('skater_gear0'), f = t => { u.tNum.value = t; return flat(g, m, 1024); }; m.map = black; u.uCell.value.set(0, 0, 1, 1); u.cHat.value.set('#fff'); return b64(join(f(rampX), f(rampY), f(solid))); }); save('skater_hat', h, 1024);
  for (const kind of ['skater', 'goalie']) { const o = await p.evaluate(kind => { const i = FSH.Look.img(kind + '_gear_zone'), c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(i, 0, 0); const d = g.getImageData(0, 0, i.width, i.height).data; for (let k = 0; k < d.length; k += 4) { d[k + 1] = d[k + 2] = 0; d[k + 3] = 255; } return { w: i.width, d: b64(new Uint8Array(d.buffer)) }; }, kind); save(kind + '_zone', o.d, o.w); }
  await b.close();
})();
