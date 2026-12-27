// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
'use strict';
// Take the finished players out of the game for Unreal: node dump.js <out-dir> [clubs, e.g. 012] [no-shapes]   (needs Playwright and Chromium)
// The jerseys, equipment and masks are drawn by shaders; here each is laid flat along its UVs and saved as a picture.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), { pathToFileURL } = require('url'), OUT = path.resolve(process.argv[2] || 'dump'), TEX = path.join(OUT, 'tex'); fs.mkdirSync(TEX, { recursive: true });
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 640, height: 360 } }); p.on('pageerror', e => { console.log(e.stack); process.exitCode = 1; });
  await p.goto(pathToFileURL(path.join(__dirname, '../../index.html')).href + '?manual=1&scene=play&quality=high&seed=5'); await p.waitForFunction(() => document.body.dataset.ready, null, { timeout: 40000 });
  const save = (n, url) => fs.writeFileSync(path.join(TEX, n), Buffer.from(url.split(',')[1], 'base64'));
  const geo = await p.evaluate(() => { // shapes
    const F = FSH, L = F.Look, D = F.DATA.models, b64 = a => { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
    const pack = g => { const o = { i: b64(Uint32Array.from(g.index.array)) }; for (const [k, n] of [['position', 'p'], ['normal', 'n'], ['uv', 'uv'], ['skinIndex', 'si'], ['skinWeight', 'sw'], ['part', 'part'], ['color', 'c'], ['rim', 'rim']]) if (g.attributes[k]) o[n] = b64(Float32Array.from(g.attributes[k].array)); return o; };
    const out = { rest: D.rest, bones: F.BONES, geo: {}, teeth: [], decks: L.WOODS, faces: 10 };
    for (const k of ['skater', 'goalie', 'official']) { out.geo[k + '_jersey'] = pack(L.clothGeo(k, 0)); out.geo[k + '_gear'] = pack(L.geo(k + '_gear0')); out[k + '_parts'] = D[k + '_parts']; }
    out.geo.stick_skater = pack(L.geo('stick_skater0')); out.geo.stick_goalie = pack(L.geo('stick_goalie0')); for (let f = 0; f < 10; f++) out.teeth.push([pack(L.denture(f, false, -1)), pack(L.denture(f, true, -1))]); return out;
  });
  fs.writeFileSync(path.join(OUT, 'geometry.json'), JSON.stringify(geo));
  await p.evaluate(() => { // the flat bed
    const F = FSH, L = F.Look, T3 = THREE, r = game.view.r, scene = new T3.Scene(), cam = new T3.PerspectiveCamera(); scene.add(new T3.AmbientLight('#fff', 1));
    window.flat = (geo, mat, size, patch, type = 'image/jpeg') => {
      const ud = mat.userData; mat.userData = {}; const m = mat.clone(); mat.userData = ud; m.side = T3.DoubleSide; const tag = 'flat' + Math.random(); m.customProgramCacheKey = () => tag; const off = { value: new T3.Vector2() };
      m.onBeforeCompile = s => { mat.onBeforeCompile(s, r); s.uniforms.uOff = off; s.vertexShader = s.vertexShader.replace('#include <common>', 'uniform vec2 uOff;\n#include <common>').replace('#include <fog_vertex>', '#include <fog_vertex>\ngl_Position = vec4(uv*2. - 1. + uOff, 0., 1.);'); s.fragmentShader = s.fragmentShader.replace(/float inside = [^;]+;/, 'float inside = 1.;').replace('#include <opaque_fragment>', patch || 'gl_FragColor = sRGBTransferOETF(vec4(diffuseColor.rgb, 1.));').replace('#include <tonemapping_fragment>', '').replace('#include <colorspace_fragment>', ''); };
      const q = new T3.Mesh(geo, m), rt = new T3.WebGLRenderTarget(size, size, { depthBuffer: false }); q.frustumCulled = false; m.depthTest = false; m.depthWrite = false; scene.add(q); const old = r.getRenderTarget(), auto = r.autoClear, cc = r.getClearColor(new T3.Color()), ca = r.getClearAlpha(); r.setRenderTarget(rt); r.setClearColor(0x000000, 0); r.clear(); r.autoClear = false;
      for (const w of [5, 2, 0]) for (let a = 0; a < (w ? 4 : 1); a++) { off.value.set(Math.cos(a * Math.PI / 2 + w) * w * 2 / size, Math.sin(a * Math.PI / 2 + w) * w * 2 / size); r.render(scene, cam); } // a margin round every piece, so no seam shows
      const px = new Uint8Array(size * size * 4); r.readRenderTargetPixels(rt, 0, 0, size, size, px); r.setRenderTarget(old); r.autoClear = auto; r.setClearColor(cc, ca); scene.remove(q); m.dispose(); rt.dispose();
      const c = L.canvas(size, size), x = c.getContext('2d'), im = x.createImageData(size, size); for (let y = 0; y < size; y++) im.data.set(px.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4); for (let i = 3; i < im.data.length; i += 4) im.data[i] = 255; x.putImageData(im, 0, 0); return c.toDataURL(type, 0.9);
    };
    const paint = (img, type, q) => { const c = L.canvas(img.width, img.height); c.getContext('2d').drawImage(img, 0, 0); return c.toDataURL(type || 'image/jpeg', q || 0.9); }; window.picture = t => paint(t.image);
  });
  for (const c of (process.argv[3] || '012345').split('').map(Number)) for (const [n, url] of await p.evaluate(c => { // one skater and one goalie of every club, at home and away
    const F = FSH, P = game.view.people, club = [c, (c + 3) % 6], out = []; P.cast({ club }); club.forEach((q, t) => { const T = F.TEAMS[q], tag = `T_${T.id}_${t ? 'Away' : 'Home'}_`; for (const [info, kind, name] of [[T.F[0][0], 'skater', 'Skater'], [T.G[0], 'goalie', 'Goalie']]) { const R = P.rigs.get(t * 100 + info.num); out.push([tag + name + 'Jersey.jpg', flat(F.Look.clothGeo(kind, 0), R.mats.cloth, 1024)], [tag + name + 'Gear.jpg', flat(F.Look.geo(kind + '_gear0'), R.mats.gear, 1024)]); }
      const s = F.Look.stickTex(true).image, w = s.width / F.Look.WOODS, k = F.Look.canvas(w, s.height); k.getContext('2d').drawImage(s, (F.Look.DECKS + t) * w, 0, w, s.height, 0, 0, w, s.height); out.push([tag + 'GoalieStick.jpg', k.toDataURL('image/jpeg', 0.9)]); // his stick wears the club's colours
    }); return out;
  }, c)) save(n, url);
  if (!process.argv[4]) for (const [n, url] of await p.evaluate(() => { const F = FSH, L = F.Look, P = game.view.people, out = [], ref = P.rigs.get(900), G = [...P.rigs.values()], K = { skater: G.find(r => r.kind === 'skater'), goalie: G.find(r => r.kind === 'goalie'), official: ref };
    out.push(['T_Official_Jersey.jpg', flat(L.clothGeo('official', 0), ref.mats.cloth, 1024)], ['T_Official_Gear.jpg', flat(L.geo('official_gear0'), ref.mats.gear, 1024)]);
    for (const k in K) { const N = k[0].toUpperCase() + k.slice(1), m = K[k].mats; out.push([`T_${N}_Jersey_N.jpg`, flat(L.clothGeo(k, 0), m.cloth, 1024, 'gl_FragColor = vec4(mix(vec3(.5,.5,1.), texture2D(normalMap, vNormalMapUv).xyz, .1 + .9*smoothstep(.16,.40,vRim.y)), 1.);')], [`T_${N}_Gear_N.jpg`, picture(m.gear.normalMap)], [`T_${N}_Gear_ORM.jpg`, flat(L.geo(k + '_gear0'), m.gear, 1024, 'gl_FragColor = vec4(texture2D(aoMap, vAoMapUv).r, texture2D(roughnessMap, vRoughnessMapUv).g, texture2D(metalnessMap, vMetalnessMapUv).b, 1.);')], [`T_${N}_Jersey_ORM.jpg`, flat(L.clothGeo(k, 0), m.cloth, 512, 'gl_FragColor = vec4(mix(.92, texture2D(aoMap, vAoMapUv).r, smoothstep(.16,.40,vRim.y)), .86, 0., 1.);')]); }
    for (let f = 0; f < 10; f++) { const t = L.map('face_' + f, { color: true }); out.push([`T_Face_${String(f).padStart(2, '0')}.jpg`, picture(t)]); } out.push(['T_Stick_Skater.jpg', picture(L.stickTex(false))]); return out; })) save(n, url);
  await b.close(); console.log(fs.readdirSync(TEX).length, 'pictures');
})();
