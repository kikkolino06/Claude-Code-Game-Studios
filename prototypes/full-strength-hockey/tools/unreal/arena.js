// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
'use strict';
// Take the building out of the game for Unreal: node arena.js <out-dir>   (needs Playwright and Chromium)
// Writes arena.json (one mesh for every material: points, normals, texture coordinates, triangles, and what the
// material looks like), the pictures those materials use, and the crowd: who sits where, and their pictures.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), { pathToFileURL } = require('url'), OUT = path.resolve(process.argv[2] || 'dump'); fs.mkdirSync(path.join(OUT, 'arena'), { recursive: true });
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 320, height: 180 } }); p.on('pageerror', e => { console.log(e.stack); process.exitCode = 1; });
  await p.goto(pathToFileURL(path.join(__dirname, '../../index.html')).href + '?manual=1&scene=play&quality=high&seed=5'); await p.waitForFunction(() => document.body.dataset.ready, null, { timeout: 40000 });
  const res = await p.evaluate(() => {
    const T3 = THREE, V = game.view, scene = V.scene, A = V.arena, kinds = new Map(), skip = new Set([V.ice.mesh]); scene.updateMatrixWorld(true); game.step(2, true, 1);
    for (const o of [...A.nets.map(n => n.g), ...A.beacons]) o.traverse(q => skip.add(q)); // the game moves and lights these itself
    for (const v of Object.values(V.people)) if (v && v.isObject3D) skip.add(v); else if (v && typeof v === 'object' && !(v instanceof Map)) for (const w of Object.values(v)) if (w && w.isObject3D) skip.add(w);
    const m4 = new T3.Matrix4(), n3 = new T3.Matrix3(), v = new T3.Vector3(), pics = {}, ids = new Map();
    scene.traverse(o => {
      if (!o.isMesh || o.isSkinnedMesh || (!o.visible && o !== A.high) || skip.has(o) || o.userData.hide) return; const g = o.geometry, m = o.material, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv; if (Array.isArray(m) || !/Standard|Physical|Basic/.test(m.type) || !P || !P.count || (!N && !m.alphaMap)) return;
      if (m.map && !m.map.image) return; const seat = A.chairs && A.chairs.includes(o), glow = m.type.includes('Basic'), c = m.color, map = m.map ? (ids.has(m.map) || ids.set(m.map, ids.size), ids.get(m.map)) : -1;
      const C = m.vertexColors && g.attributes.color, kind = (r, q, l) => { const key = [glow, r.toFixed(3), q.toFixed(3), l.toFixed(3), glow ? 1 : m.roughness, glow ? 0 : m.metalness, m.transparent ? m.opacity : 1, map, seat, !!m.alphaMap].join(); let k = kinds.get(key);
        if (!k) kinds.set(key, (k = { glow, seat, color: [r, q, l], rough: glow ? 1 : m.roughness, metal: glow ? 0 : m.metalness, alpha: m.transparent ? m.opacity : 1, map, net: !!m.alphaMap, p: [], n: [], u: [], i: [] })); return k; };
      if (map >= 0 && !pics[map]) { const im = m.map.image, cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height; cv.getContext('2d').drawImage(im, 0, 0); pics[map] = cv.toDataURL('image/png'); }
      const ix = g.index ? g.index.array : Array.from({ length: P.count }, (_, i) => i), many = o.isInstancedMesh ? o.count : 1;
      for (let t = 0; t < many; t++) {
        m4.copy(o.matrixWorld); if (o.isInstancedMesh) { const l = new T3.Matrix4(); o.getMatrixAt(t, l); m4.multiply(l); } n3.getNormalMatrix(m4); const flip = m4.determinant() < 0, add = (k, i) => { v.fromBufferAttribute(P, i).applyMatrix4(m4); k.p.push(v.x, v.y, v.z); if (N) v.fromBufferAttribute(N, i).applyNormalMatrix(n3); else v.set(0, 1, 0); k.n.push(v.x, v.y, v.z); k.u.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0); };
        if (C) { // painted point by point: one material for each colour
          const step = x => Math.round(Math.pow(x, 1 / 2.2) * 16) / 16; for (let i = 0; i < ix.length; i += 3) { const T = [ix[i], ix[i + (flip ? 2 : 1)], ix[i + (flip ? 1 : 2)]], w = ['getX', 'getY', 'getZ'].map((f, a) => Math.pow(step(T.reduce((s, e) => s + C[f](e), 0) / 3 * [c.r, c.g, c.b][a]), 2.2)), k = kind(...w), at = k.p.length / 3; for (const e of T) add(k, e); k.i.push(at, at + 1, at + 2); } continue;
        }
        const k = kind(c.r, c.g, c.b), at = k.p.length / 3;
        for (let i = 0; i < P.count; i++) add(k, i);
        for (let i = 0; i < ix.length; i += 3) k.i.push(at + ix[i], at + ix[i + (flip ? 2 : 1)], at + ix[i + (flip ? 1 : 2)]);
      }
    });
    const b64 = a => { const u = new Uint8Array(a.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); };
    const ice = V.ice.mesh, P0 = ice.geometry.attributes.position, meshes = [...kinds.values()].map(k => Object.assign(k, { count: k.p.length / 3, p: b64(Float32Array.from(k.p)), n: b64(Float32Array.from(k.n)), u: b64(Float32Array.from(k.u)), i: b64(Uint32Array.from(k.i)) }));
    const lamps = []; for (let i = 0; i < A.lamps.count; i++) { const l = new T3.Matrix4(); A.lamps.getMatrixAt(i, l); v.setFromMatrixPosition(l); lamps.push([v.x, v.y, v.z].map(q => +q.toFixed(3))); }
    // eight numbers a seat: where, which way it faces, which of the six people sits there, and three of his own
    const fans = []; for (const f of A.fans) { const S = f.geometry.attributes.seat, Q = f.geometry.attributes.soul; for (let i = 0; i < f.geometry.instanceCount; i++) fans.push(S.getX(i), S.getY(i), S.getZ(i), S.getW(i), Q.getX(i), Q.getY(i), Q.getZ(i), Q.getW(i)); }
    const grain = V.ice.u.tGrain.value.image.toDataURL('image/png'); // fine old scratches: red cuts, green frost
    const crowd = {}; for (const k of ['body', 'mask', 'head']) crowd[k] = FSH.DATA.tex['crowd_' + k];
    return { grain, fans: b64(Float32Array.from(fans)), crowd, joints: FSH.DATA.models.crowd, json: JSON.stringify({ meshes, lamps, cap: new T3.Color(A.cap).toArray(), ice: { p: b64(Float32Array.from(P0.array)), i: b64(Uint32Array.from(ice.geometry.index.array)), span: [64, 32] } }), pics, list: meshes.map(k => [k.count, k.color.map(c => +c.toFixed(2)).join('/'), k.glow, k.map, k.alpha, k.seat].join(' ')) };
  });
  const save = (n, url) => fs.writeFileSync(path.join(OUT, 'arena', n), Buffer.from(url.split(',')[1], 'base64'));
  fs.writeFileSync(path.join(OUT, 'arena.json'), res.json); for (const k in res.pics) save(`map${k}.png`, res.pics[k]); for (const k in res.crowd) save(`crowd_${k}.png`, res.crowd[k]); save('grain.png', res.grain);
  fs.writeFileSync(path.join(OUT, 'arena', 'crowd.bin'), Buffer.from(res.fans, 'base64')); fs.writeFileSync(path.join(OUT, 'arena', 'crowd.json'), JSON.stringify(res.joints)); console.log(res.list.join('\n')); await b.close();
})();
