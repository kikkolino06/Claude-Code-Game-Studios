// PROTOTYPE - NOT FOR PRODUCTION
// Question: Does stopping a puck through the mask feel tense and fair?
// Date: 2026-12-29
//
// Everything seen in 3D: the rink to NHL dimensions (rules 1.2 to 1.9), the net, the
// crowd, the lights, and the Blender models. The goal line is z = 0, the net is behind
// it, the ice runs toward +z. Units are metres.
(function () {
  'use strict';
  const FT = 0.3048, IN = 0.0254;
  const RINK = { halfW: 42.5 * FT, back: -11 * FT, length: 200 * FT, corner: 28 * FT };
  RINK.front = RINK.back + RINK.length;
  const NET = { halfW: 3 * FT, height: 4 * FT, post: 0.030 };

  const W = { ready: false, RINK, NET };
  let renderer, scene, camera, cheap, canvas;
  let glbNodes = {};
  let ice, scratch, scratchCtx, scratchTex, scratchDirty = false;
  let netLines, netBase, netGeo, ripple = null, goalLamp, goalLampLight, crowdMesh = [];
  let puck, puckShadow, targetRing, cageGroup;
  const trail = [];
  // graphics levels: what each one draws
  const LEVELS = {
    ultra: { post: true, ao: true, bloom: true, reflect: 0.75, shadows: 2048, ratio: 1.75 },
    high: { post: true, ao: false, bloom: true, reflect: 0.5, shadows: 2048, ratio: 1.35 },
    fast: { post: false, ao: false, bloom: false, reflect: 0, shadows: 1024, ratio: 1 },
  };
  let level = LEVELS.high, composer, gtao, bloom, grade, lights = [];
  let mirror = null, ribbonTex, board = null, boardKey = '', fans = [], frameCount = 0;
  const hiddenForAO = [], hiddenForMirror = [];

  function makeRng(seed) { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

  // ---------------------------------------------------------------- ice markings
  function iceTexture() {
    const x0 = -RINK.halfW, z0 = RINK.back, wM = RINK.halfW * 2, hM = RINK.length / 2;
    const ppm = cheap ? 36 : 72;
    const c = document.createElement('canvas');
    c.width = Math.round(wM * ppm); c.height = Math.round(hM * ppm);
    const g = c.getContext('2d');
    // canvas u grows with -x so the picture is not mirrored when laid on the plane
    const X = x => (x - x0) * ppm, Z = z => (z - z0) * ppm, M = m => m * ppm;
    g.fillStyle = '#dfe9f2'; g.fillRect(0, 0, c.width, c.height);
    const r = makeRng(77);
    for (let i = 0; i < 2600; i++) {
      g.strokeStyle = r() < 0.5 ? 'rgba(255,255,255,0.35)' : 'rgba(120,150,180,0.10)';
      g.lineWidth = 1 + r() * 1.4;
      const px = r() * c.width, py = r() * c.height, a = r() * 6.28, len = 12 + r() * 90;
      g.beginPath(); g.moveTo(px, py);
      g.quadraticCurveTo(px + Math.cos(a) * len * 0.5 + r() * 16, py + Math.sin(a) * len * 0.5 + r() * 16, px + Math.cos(a) * len, py + Math.sin(a) * len);
      g.stroke();
    }
    const RED = '#c4122f', BLUE = '#1c4fa8';
    const line = (z, w, color) => { g.fillStyle = color; g.fillRect(0, Z(z) - M(w) / 2, c.width, M(w)); };
    // crease: 6 ft radius, side lines 1 ft outside the posts, 4 ft 6 in long (rule 1.7)
    const R = 6 * FT, half = 4 * FT, side = 4.5 * FT;
    g.beginPath();
    g.moveTo(X(-half), Z(0)); g.lineTo(X(-half), Z(side));
    const a0 = Math.atan2(side, -half), a1 = Math.atan2(side, half);
    g.arc(X(0), Z(0), M(R), a0, a1, true);
    g.lineTo(X(half), Z(0)); g.closePath();
    g.fillStyle = '#8fc4ea'; g.fill();
    g.strokeStyle = RED; g.lineWidth = M(2 * IN); g.stroke();
    for (const s of [-1, 1]) { g.fillStyle = RED; g.fillRect(X(s * half) - (s > 0 ? M(5 * IN) : 0), Z(4 * FT) - M(IN), M(5 * IN), M(2 * IN)); }
    g.fillStyle = '#f7fafc'; g.fillRect(X(-NET.halfW), Z(-1.0), M(NET.halfW * 2), M(1.0));
    line(0, 2 * IN, RED);
    // trapezoid behind the goal (rule 1.8)
    g.strokeStyle = RED; g.lineWidth = M(2 * IN);
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(X(s * 11 * FT), Z(0)); g.lineTo(X(s * 14 * FT), Z(RINK.back)); g.stroke(); }
    // end-zone circles and dots: 20 ft out, 22 ft off centre, 15 ft radius (rule 1.9)
    for (const s of [-1, 1]) {
      const cx = s * 22 * FT, cz = 20 * FT;
      g.strokeStyle = RED; g.lineWidth = M(2 * IN);
      g.beginPath(); g.arc(X(cx), Z(cz), M(15 * FT), 0, Math.PI * 2); g.stroke();
      g.fillStyle = RED; g.beginPath(); g.arc(X(cx), Z(cz), M(1 * FT), 0, Math.PI * 2); g.fill();
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        g.fillRect(X(cx + sx * 2 * FT) - (sx < 0 ? M(4 * FT) : 0), Z(cz + sz * 0.9 * FT) - M(IN), M(4 * FT), M(2 * IN));
        g.fillRect(X(cx + sx * 2 * FT) - M(IN), Z(cz + sz * 0.9 * FT) - (sz < 0 ? M(3 * FT) : 0), M(2 * IN), M(3 * FT));
        g.fillRect(X(cx + sx * 4 * FT) - M(IN), Z(cz + sz * 15 * FT * 0.962) - (sz < 0 ? M(2 * FT) : 0), M(2 * IN), M(2 * FT));
      }
    }
    line(64 * FT, 12 * IN, BLUE);
    for (const s of [-1, 1]) { g.fillStyle = RED; g.beginPath(); g.arc(X(s * 22 * FT), Z(69 * FT), M(1 * FT), 0, Math.PI * 2); g.fill(); }
    line(RINK.back + RINK.length / 2, 12 * IN, RED);
    g.strokeStyle = BLUE; g.lineWidth = M(2 * IN);
    g.beginPath(); g.arc(X(0), Z(RINK.back + RINK.length / 2), M(15 * FT), 0, Math.PI * 2); g.stroke();
    // our mark at centre ice
    const cz = RINK.back + RINK.length / 2;
    g.save(); g.globalAlpha = 0.82;
    g.fillStyle = '#16233c'; g.beginPath(); g.arc(X(0), Z(cz), M(3.1), 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#c29a45'; g.lineWidth = M(0.28); g.stroke();
    g.fillStyle = '#e8eef6';
    for (let i = 0; i < 3; i++) g.fillRect(X(-2.3) + M(i * 0.18), Z(cz - 0.9 + i * 0.75), M(2.0), M(0.32));
    g.fillStyle = '#05070c'; g.beginPath(); g.ellipse(X(1.0), Z(cz), M(1.0), M(0.5), 0, 0, Math.PI * 2); g.fill();
    g.restore();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return tex;
  }

  function canvasTexture(w, h, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return t;
  }

  // board adverts for companies that do not exist
  const ADS = [['BLUE PAINT', '#13356e', '#f4f7fb'], ['TOP SHELF COLA', '#a3172b', '#ffffff'], ['FIVE HOLE PIZZA', '#f2f4f7', '#1d2a44'],
    ['GLOVE SIDE BANK', '#0f5a4a', '#e9f6ef'], ['CREASE KING SKATES', '#111418', '#e0bd6c'], ['BISCUIT & BASKET', '#e0a52a', '#241a08']];
  function adsTexture() {
    const t = canvasTexture(3072, 128, (g, w, h) => {
      g.fillStyle = '#eef2f6'; g.fillRect(0, 0, w, h);
      ADS.forEach(([name, bg, fg], i) => {
        const x = i * w / ADS.length, span = w / ADS.length;
        g.fillStyle = bg; g.fillRect(x + 22, 14, span - 44, h - 28);
        g.fillStyle = fg; g.font = '800 46px "Segoe UI", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(name, x + span / 2, h / 2 + 3, span - 80);
      });
    });
    t.wrapS = THREE.RepeatWrapping;
    return t;
  }
  function ledTexture() {
    const t = canvasTexture(2048, 64, (g, w, h) => {
      g.fillStyle = '#060c1c'; g.fillRect(0, 0, w, h);
      g.font = '800 40px "Segoe UI", Arial, sans-serif'; g.textBaseline = 'middle';
      ['BLUE PAINT ARENA', 'STOP EVERY PUCK', 'MAKE SOME NOISE'].forEach((word, i) => {
        const x = i * w / 3;
        g.fillStyle = i === 1 ? '#f0c661' : '#7fc4ff'; g.fillText(word, x + 70, h / 2 + 2, w / 3 - 140);
        g.fillStyle = '#e9f1ff'; g.save(); g.translate(x + 30, h / 2); g.rotate(Math.PI / 4); g.fillRect(-9, -9, 18, 18); g.restore();
      });
    });
    t.wrapS = THREE.RepeatWrapping;
    return t;
  }

  // the outline of the boards: a 200 x 85 ft rectangle with 28 ft corners
  function outline(offset = 0) {
    const pts = [], R = RINK.corner + offset;
    const xm = RINK.halfW - RINK.corner, z0 = RINK.back + RINK.corner, z1 = RINK.front - RINK.corner;
    for (const [cx, cz, a0] of [[xm, z1, 0], [-xm, z1, 90], [-xm, z0, 180], [xm, z0, 270]]) {
      for (let i = 0; i <= 12; i++) {
        const a = (a0 + i * 7.5) * Math.PI / 180;
        pts.push(new THREE.Vector2(cx + R * Math.cos(a), cz + R * Math.sin(a)));
      }
    }
    pts.push(pts[0].clone());
    return pts;
  }

  function wall(pts, y0, y1, material, every = 0) {
    const v = [], idx = [], uv = [];
    let run = 0;
    for (let i = 0; i < pts.length; i++) {
      v.push(pts[i].x, y0, pts[i].y, pts[i].x, y1, pts[i].y);
      if (i) run += pts[i].distanceTo(pts[i - 1]);
      if (every) uv.push(run / every, 0, run / every, 1);
    }
    for (let i = 0; i < pts.length - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    if (every) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, material);
    scene.add(m);
    return m;
  }

  function buildRink() {
    const tex = iceTexture();
    const iceMat = new THREE.MeshStandardMaterial({ map: tex, color: 0xcbd7e4, roughness: 0.33, metalness: 0.0, envMapIntensity: 0.4 });
    const half = RINK.length / 2;
    for (let k = 0; k < 2; k++) {
      const g = new THREE.PlaneGeometry(RINK.halfW * 2, half);
      // lay flat with texture top at the end boards
      g.rotateX(-Math.PI / 2);
      const uv = g.attributes.uv, pos = g.attributes.position;
      for (let i = 0; i < uv.count; i++) {
        const px = pos.getX(i), pz = pos.getZ(i);
        uv.setXY(i, (px + RINK.halfW) / (RINK.halfW * 2), k === 0 ? 1 - (pz + half / 2) / half : (pz + half / 2) / half);
      }
      const m = new THREE.Mesh(g, iceMat);
      m.position.set(0, 0, RINK.back + half / 2 + k * half);
      m.receiveShadow = true;
      scene.add(m);
      hiddenForMirror.push(m);
    }
    ice = iceMat;
    // fresh skate marks near the crease go on their own sheet
    scratch = document.createElement('canvas'); scratch.width = scratch.height = 1024;
    scratchCtx = scratch.getContext('2d');
    scratchTex = new THREE.CanvasTexture(scratch);
    scratchTex.colorSpace = THREE.SRGBColorSpace;
    const sg = new THREE.PlaneGeometry(5, 5); sg.rotateX(-Math.PI / 2);
    const uv = sg.attributes.uv, pos = sg.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) + 2.5) / 5, 1 - (pos.getZ(i) + 2.5) / 5);
    const sm = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ map: scratchTex, transparent: true, roughness: 0.6, depthWrite: false }));
    sm.position.set(0, 0.002, 1.9);
    sm.receiveShadow = true;
    scene.add(sm);
    hiddenForMirror.push(sm); hiddenForAO.push(sm);

    const white = new THREE.MeshStandardMaterial({ map: adsTexture(), roughness: 0.3, side: THREE.DoubleSide });
    const yellow = new THREE.MeshStandardMaterial({ color: 0xd9a514, roughness: 0.55, side: THREE.DoubleSide });
    const blue = new THREE.MeshStandardMaterial({ color: 0x163a78, roughness: 0.4, side: THREE.DoubleSide });
    const glass = new THREE.MeshStandardMaterial({ color: 0xa8cdea, roughness: 0.02, metalness: 0.5, transparent: true, opacity: 0.11, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.2 });
    const o = outline(0);
    wall(o, 0, 0.20, yellow); wall(o, 0.20, 1.02, white, 16); wall(o, 1.02, 1.09, blue);
    hiddenForAO.push(wall(o, 1.09, 2.85, glass));
    const postMat = new THREE.MeshStandardMaterial({ color: 0x6d7682, roughness: 0.4, metalness: 0.7 });
    const posts = [];
    for (let i = 0; i < o.length - 1; i++) {
      const a = o[i], b = o[i + 1], n = Math.max(1, Math.round(a.distanceTo(b) / 2.4));
      for (let j = 0; j < n; j++) posts.push(a.clone().lerp(b, j / n));
    }
    const pm = new THREE.InstancedMesh(new THREE.BoxGeometry(0.04, 1.8, 0.04), postMat, posts.length);
    const mm = new THREE.Matrix4();
    posts.forEach((p, i) => pm.setMatrixAt(i, mm.makeTranslation(p.x, 1.98, p.y)));
    scene.add(pm);
  }

  // stitch a few primitives into one shape
  function weld(parts) {
    const pos = [], nor = [];
    for (const [geo, x, y, z, sx = 1, sy = 1, sz = 1, rz = 0] of parts) {
      const g = geo.index ? geo.toNonIndexed() : geo.clone();
      g.scale(sx, sy, sz); g.rotateZ(rz); g.translate(x, y, z);
      pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array);
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    return out;
  }

  function buildStands() {
    const r = makeRng(1234);
    const stepMat = new THREE.MeshStandardMaterial({ color: 0x141a26, roughness: 0.9, side: THREE.DoubleSide });
    const rows = cheap ? 4 : 11, nearRows = cheap ? 0 : 3;
    const near = [], far = [];
    for (let row = 0; row < rows; row++) {
      const off = 0.9 + row * 0.82, y = 0.55 + row * 0.47;
      const o = outline(off);
      wall(o, y - 0.6, y, stepMat);
      for (let i = 0; i < o.length - 1; i++) {
        const a = o[i], b = o[i + 1], n = Math.max(1, Math.round(a.distanceTo(b) / 0.58));
        const face = Math.atan2(b.y - a.y, -(b.x - a.x)) - Math.PI / 2;
        for (let j = 0; j < n; j++) if (r() < 0.9) {
          const p = a.clone().lerp(b, (j + r() * 0.3) / n);
          (row < nearRows ? near : far).push([p.x, y + (r() - 0.5) * 0.07, p.y, face]);
        }
      }
    }
    const shirts = [0x23355c, 0x5c1f2a, 0x2f3b45, 0x8b8f99, 0x1d4a44, 0x4a3b2a, 0x39404f, 0xb9bcc4, 0x262b36, 0x17254a, 0x7a1f2c];
    const skins = [0xc9936f, 0x8c5b3f, 0xe0b18e, 0x6b4330, 0xb07a58, 0xf0c7a5];
    const hairs = [0x1a1310, 0x3b2618, 0x6b4a26, 0x111113, 0x8a8a8a, 0xb08a4a];
    const cyl = (a, b, h, n) => new THREE.CylinderGeometry(a, b, h, n);
    const ball = (rad, w, h) => new THREE.SphereGeometry(rad, w, h);
    const bodies = {
      near: weld([[cyl(0.19, 0.145, 0.46, 9), 0, 0.28, 0, 1, 1, 0.66], [ball(0.085, 7, 5), -0.155, 0.46, 0], [ball(0.085, 7, 5), 0.155, 0.46, 0],
        [cyl(0.058, 0.046, 0.34, 6), -0.225, 0.31, 0.03, 1, 1, 1, -0.18], [cyl(0.058, 0.046, 0.34, 6), 0.225, 0.31, 0.03, 1, 1, 1, 0.18],
        [new THREE.BoxGeometry(0.34, 0.13, 0.36), 0, 0.05, 0.14]]),
      far: weld([[new THREE.CapsuleGeometry(0.19, 0.24, 2, 7), 0, 0.30, 0, 1.05, 1, 0.7]]),
    };
    const heads = { near: weld([[ball(0.108, 10, 8), 0, 0.66, 0.01, 0.95, 1.1, 0.98], [cyl(0.05, 0.055, 0.1, 6), 0, 0.55, 0]]), far: weld([[ball(0.11, 7, 5), 0, 0.64, 0]]) };
    const hair = weld([[new THREE.SphereGeometry(0.116, 10, 6, 0, Math.PI * 2, 0, 1.7), 0, 0.685, -0.008]]);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color(), one = new THREE.Vector3();
    const group = (geo, list, colours, shade, rough) => {
      const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: rough, envMapIntensity: 0.25 }), list.length);
      list.forEach((s, i) => {
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), s[3] + (r() - 0.5) * 0.5);
        const k = 0.9 + ((i * 37) % 17) / 100;
        mesh.setMatrixAt(i, m.compose(new THREE.Vector3(s[0], s[1], s[2]), q, one.set(k, k, k)));
        mesh.setColorAt(i, col.setHex(colours[(r() * colours.length) | 0]).multiplyScalar(shade[0] + r() * shade[1]));
      });
      scene.add(mesh);
      fans.push(mesh); hiddenForMirror.push(mesh); hiddenForAO.push(mesh);
    };
    for (const [name, list] of [['near', near], ['far', far]]) {
      if (!list.length) continue;
      group(bodies[name], list, shirts, [0.35, 0.4], 0.92);
      group(heads[name], list, skins, [0.35, 0.3], 0.8);
      if (name === 'near') group(hair, list, hairs, [0.6, 0.4], 0.7);
    }
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x0a0e17, roughness: 1, side: THREE.DoubleSide });
    wall(outline(0.9 + rows * 0.82), 0, 11, wallMat);
    // the ribbon board between the lower and upper seats, and a second one under the roof
    ribbonTex = ledTexture();
    const led = new THREE.MeshBasicMaterial({ map: ribbonTex, side: THREE.DoubleSide, fog: false });
    led.color.setScalar(1.25);
    wall(outline(0.9 + rows * 0.82 - 0.04), 0.55 + rows * 0.47 + 0.15, 0.55 + rows * 0.47 + 0.75, led, 22);
    // the cube over centre ice
    const c = document.createElement('canvas'); c.width = 512; c.height = 288;
    board = { canvas: c, tex: new THREE.CanvasTexture(c) };
    board.tex.colorSpace = THREE.SRGBColorSpace;
    const screen = new THREE.MeshBasicMaterial({ map: board.tex, fog: false });
    const dark = new THREE.MeshStandardMaterial({ color: 0x0c1018, roughness: 0.4, metalness: 0.6 });
    const cube = new THREE.Mesh(new THREE.BoxGeometry(7, 3.9, 7), [screen, screen, dark, dark, screen, screen]);
    cube.position.set(0, 9.4, RINK.back + RINK.length / 2);
    scene.add(cube);
    W.setScore(0, 0, 'BLUE PAINT');
  }

  W.setScore = function (saves, goals, label) {
    const key = saves + '/' + goals + label;
    if (!board || key === boardKey) return;
    boardKey = key;
    const g = board.canvas.getContext('2d');
    g.fillStyle = '#070d1d'; g.fillRect(0, 0, 512, 288);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#e0bd6c'; g.font = '800 44px "Segoe UI", Arial, sans-serif'; g.fillText(label, 256, 46, 480);
    g.fillStyle = '#7fe0a0'; g.font = '800 130px "Segoe UI", Arial, sans-serif'; g.fillText(String(saves), 138, 152);
    g.fillStyle = '#ff6a5c'; g.fillText(String(goals), 374, 152);
    g.fillStyle = '#a9b8cc'; g.font = '600 34px "Segoe UI", Arial, sans-serif'; g.fillText('SAVES', 138, 244); g.fillText('GOALS', 374, 244);
    board.tex.needsUpdate = true;
  };

  // a rough copy of the building, only for reflections: what the mask and pads mirror
  function arenaEnvironment() {
    const s = new THREE.Scene();
    const flat = (r, g, b) => { const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }); m.color.setRGB(r, g, b); return m; };
    const add = (geo, mat, x, y, z, rx = 0, ry = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); s.add(m); };
    s.background = new THREE.Color(0.02, 0.03, 0.05);
    add(new THREE.PlaneGeometry(40, 60), flat(0.62, 0.70, 0.80), 0, -1.2, 0, -Math.PI / 2);
    for (const side of [-1, 1]) {
      add(new THREE.PlaneGeometry(60, 1.4), flat(0.8, 0.82, 0.86), side * 14, -0.4, 0, 0, Math.PI / 2);
      add(new THREE.PlaneGeometry(40, 1.4), flat(0.8, 0.82, 0.86), 0, -0.4, side * 24);
      for (let i = 0; i < 14; i++) add(new THREE.PlaneGeometry(3.6, 4.5), flat(0.05 + (i % 3) * 0.04, 0.07, 0.12 + (i % 2) * 0.06), side * 18, 3.5, -26 + i * 4, 0, Math.PI / 2);
      add(new THREE.PlaneGeometry(50, 0.6), flat(0.5, 1.2, 2.6), side * 17.5, 6.4, 0, 0, Math.PI / 2);
    }
    for (let i = -2; i <= 2; i++) for (let j = -3; j <= 3; j++) add(new THREE.PlaneGeometry(2.0, 0.9), flat(5.5, 5.8, 6.3), i * 5.5, 11, j * 7, Math.PI / 2);
    return s;
  }

  function buildLights() {
    scene.background = new THREE.Color(0x05080f);
    scene.fog = new THREE.Fog(0x070b14, 34, 90);
    scene.add(new THREE.HemisphereLight(0xdce8ff, 0x3a4a66, 0.55));
    const bank = (x, y, z, power, colour) => {
      const l = new THREE.DirectionalLight(colour, power);
      l.position.set(x, y, z); l.target.position.set(0, 0, 2.5);
      l.castShadow = !cheap;
      l.shadow.mapSize.set(2048, 2048);
      const c = l.shadow.camera; c.left = -6; c.right = 6; c.top = 6; c.bottom = -6; c.near = 2; c.far = 30;
      l.shadow.bias = -0.0003; l.shadow.normalBias = 0.018; l.shadow.radius = 4.5;
      scene.add(l, l.target);
      lights.push(l);
    };
    bank(4.5, 10, 7.5, 1.15, 0xfff6ea);
    bank(-6.0, 9, 2.0, 0.75, 0xdde9ff);
    const rim = new THREE.DirectionalLight(0xcfe0ff, 0.9);
    rim.position.set(2, 4, -9); scene.add(rim);
    const lamp = new THREE.MeshBasicMaterial({ fog: false });
    lamp.color.setRGB(2.0, 2.1, 2.3);
    for (let i = -2; i <= 2; i++) for (let j = 0; j < 7; j++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.1, 0.45), lamp);
      b.position.set(i * 4.6, 12.5, -1 + j * 8.4); scene.add(b);
    }
    // the red goal lamp behind the glass
    goalLamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), new THREE.MeshBasicMaterial({ color: 0x3a0505 }));
    goalLamp.position.set(0, 2.45, RINK.back - 0.12);
    goalLampLight = new THREE.PointLight(0xff1a1a, 0, 9, 1.6);
    goalLampLight.position.set(0, 2.2, RINK.back + 0.4);
    scene.add(goalLamp, goalLampLight);
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(arenaEnvironment(), 0.02).texture;
    scene.environmentIntensity = 0.46;
  }

  // ---------------------------------------------------------------- reflections in the ice
  function buildMirror() {
    const target = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType });
    const material = new THREE.ShaderMaterial({
      uniforms: { map: { value: target.texture }, toMirror: { value: new THREE.Matrix4() }, strength: { value: 1 } },
      vertexShader: `uniform mat4 toMirror; varying vec4 vUv; varying vec3 vWorld;
        void main() { vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; vUv = toMirror * w; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform sampler2D map; uniform float strength; varying vec4 vUv; varying vec3 vWorld;
        void main() {
          vec3 view = normalize(cameraPosition - vWorld);
          float fresnel = 0.05 + 0.55 * pow(1.0 - clamp(view.y, 0.0, 1.0), 4.0);
          vec2 uv = vUv.xy / vUv.w;
          // scratched ice smears a reflection downward
          float n = fract(sin(dot(floor(vWorld.xz * 140.0), vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
          vec3 c = vec3(0.0);
          for (int i = 0; i < 6; i++) { float k = float(i) - 2.5; c += texture2D(map, uv + vec2(n * 0.0025 + k * 0.0006, k * 0.0042)).rgb; }
          gl_FragColor = vec4(min(c / 6.0, vec3(1.25)), fresnel * strength);
        }`,
      transparent: true, depthWrite: false,
    });
    const g = new THREE.PlaneGeometry(RINK.halfW * 2 - 3, 34); g.rotateX(-Math.PI / 2);
    const plane = new THREE.Mesh(g, material);
    plane.position.set(0, 0.0012, RINK.back + 18);
    plane.renderOrder = -1;
    scene.add(plane);
    mirror = { target, material, plane, camera: new THREE.PerspectiveCamera() };
    hiddenForAO.push(plane);
  }

  function renderMirror() {
    const cam = mirror.camera, dir = camera.getWorldDirection(new THREE.Vector3()), up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    cam.position.set(camera.position.x, -camera.position.y, camera.position.z);
    cam.up.set(up.x, -up.y, up.z);
    cam.lookAt(cam.position.x + dir.x, cam.position.y - dir.y, cam.position.z + dir.z);
    cam.projectionMatrix.copy(camera.projectionMatrix);
    cam.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    cam.updateMatrixWorld();
    mirror.material.uniforms.toMirror.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    const shown = [mirror.plane, cageGroup, ...hiddenForMirror].map(o => { const v = o.visible; o.visible = false; return [o, v]; });
    renderer.setRenderTarget(mirror.target);
    renderer.clear();
    renderer.render(scene, cam);
    renderer.setRenderTarget(null);
    for (const [o, v] of shown) o.visible = v;
  }

  // ---------------------------------------------------------------- the finishing passes
  function buildPost() {
    const target = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, samples: 4 });
    composer = new THREE.EffectComposer(renderer, target);
    composer.addPass(new THREE.RenderPass(scene, camera));
    gtao = new THREE.GTAOPass(scene, camera, 16, 16);
    gtao.updateGtaoMaterial({ radius: 0.22, distanceExponent: 1.4, thickness: 0.6, scale: 1.15, samples: 16 });
    gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
    // see-through things and the cage must not shade what is behind them
    const draw = gtao.render.bind(gtao);
    gtao.render = (...args) => {
      const shown = [cageGroup, ...hiddenForAO].map(o => { const v = o.visible; o.visible = false; return [o, v]; });
      draw(...args);
      for (const [o, v] of shown) o.visible = v;
    };
    composer.addPass(gtao);
    bloom = new THREE.UnrealBloomPass(new THREE.Vector2(16, 16), 0.16, 0.35, 1.25);
    composer.addPass(bloom);
    composer.addPass(new THREE.OutputPass());
    // the broadcast look: a little contrast and colour, dark corners, fine grain
    grade = new THREE.ShaderPass({
      uniforms: { tDiffuse: { value: null }, seed: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D tDiffuse; uniform float seed; varying vec2 vUv;
        void main() {
          vec3 c = texture2D(tDiffuse, vUv).rgb;
          float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
          c = mix(vec3(l), c, 1.07);
          c = mix(c, c * c * (3.0 - 2.0 * c), 0.16);
          vec2 d = vUv - 0.5;
          c *= 1.0 - 0.34 * smoothstep(0.30, 0.82, length(d * vec2(1.0, 0.9)));
          c += (fract(sin(dot(gl_FragCoord.xy + seed, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.018;
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    composer.addPass(grade);
  }

  let cssSize = [1280, 720], deviceRatio = 1;
  function sizeAll() {
    const ratio = cheap ? 0.5 : Math.min(deviceRatio, level.ratio);
    renderer.setPixelRatio(ratio);
    renderer.setSize(cssSize[0], cssSize[1], false);
    if (composer) { composer.setPixelRatio(ratio); composer.setSize(cssSize[0], cssSize[1]); }
    if (mirror && level.reflect) mirror.target.setSize(Math.round(cssSize[0] * ratio * level.reflect), Math.round(cssSize[1] * ratio * level.reflect));
  }
  W.setQuality = function (name) {
    W.quality = cheap ? 'fast' : LEVELS[name] ? name : 'high';
    level = LEVELS[W.quality];
    if (!W.ready) return;
    if (mirror) mirror.plane.visible = level.reflect > 0;
    if (gtao) gtao.enabled = level.ao;
    if (bloom) bloom.enabled = level.bloom;
    for (const l of lights) {
      if (l.shadow.mapSize.x !== level.shadows) { l.shadow.mapSize.set(level.shadows, level.shadows); if (l.shadow.map) { l.shadow.map.dispose(); l.shadow.map = null; } }
    }
    if (lights[1]) lights[1].castShadow = !cheap && W.quality !== 'fast';
    sizeAll();
  };

  // ---------------------------------------------------------------- the net
  function netCurves() {
    const hx = NET.halfW + NET.post, hy = NET.height + NET.post;
    const curve = pts => new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], p[2])), false, 'centripetal');
    const base = curve([[-hx, 0.03, 0], [-1.08, 0.03, -0.45], [-0.70, 0.03, -1.02], [0, 0.03, -1.12], [0.70, 0.03, -1.02], [1.08, 0.03, -0.45], [hx, 0.03, 0]]);
    const top = curve([[-hx + 0.02, hy - 0.03, 0], [-0.80, hy - 0.01, -0.34], [0, hy - 0.02, -0.50], [0.80, hy - 0.01, -0.34], [hx - 0.02, hy - 0.03, 0]]);
    const bar = u => new THREE.Vector3(-hx + 0.02 + (hx - 0.02) * 2 * u, hy, 0);
    return { base, top, bar };
  }

  function buildNet() {
    const { base, top, bar } = netCurves();
    const v = [];
    const surf = (fa, fb, nu, nv) => {
      const at = (u, w) => fa(u).clone().lerp(fb(u), w);
      for (let i = 0; i <= nu; i++) for (let j = 0; j < nv; j++) v.push(at(i / nu, j / nv), at(i / nu, (j + 1) / nv));
      for (let j = 0; j <= nv; j++) for (let i = 0; i < nu; i++) v.push(at(i / nu, j / nv), at((i + 1) / nu, j / nv));
    };
    surf(u => base.getPoint(u), u => top.getPoint(u), 46, 20);
    surf(u => top.getPoint(u), bar, 34, 8);
    netBase = new Float32Array(v.length * 3);
    v.forEach((p, i) => { netBase[i * 3] = p.x; netBase[i * 3 + 1] = p.y; netBase[i * 3 + 2] = p.z; });
    netGeo = new THREE.BufferGeometry();
    netGeo.setAttribute('position', new THREE.BufferAttribute(netBase.slice(), 3));
    netLines = new THREE.LineSegments(netGeo, new THREE.LineBasicMaterial({ color: 0xe9eef5, transparent: true, opacity: 0.5 }));
    W.netMaterial = netLines.material;
    netLines.frustumCulled = false;
    scene.add(netLines);
  }

  W.rippleNet = function (point, strength) { if (!W.ready) return; ripple = { p: point.clone(), s: strength, t: 0 }; };

  function updateNet(dt) {
    if (!ripple) return;
    ripple.t += dt;
    const a = netGeo.attributes.position.array, k = ripple.s * Math.exp(-ripple.t * 4) * Math.cos(ripple.t * 24);
    for (let i = 0; i < a.length; i += 3) {
      const dx = netBase[i] - ripple.p.x, dy = netBase[i + 1] - ripple.p.y, dz = netBase[i + 2] - ripple.p.z;
      const f = Math.exp(-(dx * dx + dy * dy + dz * dz) * 5) * Math.min(1, Math.abs(netBase[i + 2]) * 4);
      a[i + 2] = netBase[i + 2] - k * f;
    }
    netGeo.attributes.position.needsUpdate = true;
    if (ripple.t > 1.4) { ripple = null; netGeo.attributes.position.array.set(netBase); netGeo.attributes.position.needsUpdate = true; }
  }

  // ---------------------------------------------------------------- models
  function parseModels(done, fail) {
    const bin = atob(window.MODEL_GLB);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    // Textures are read through <img>, which every host allows; the loader's other way
    // fetches blob: addresses, which some page rules refuse.
    const bitmaps = window.createImageBitmap;
    window.createImageBitmap = undefined;
    try {
      new THREE.GLTFLoader().parse(bytes.buffer, '', gltf => {
        gltf.scene.traverse(o => { if (o.parent === gltf.scene) glbNodes[o.name] = o; });
        done();
      }, fail);
    } finally { window.createImageBitmap = bitmaps; }
  }

  const meshInfo = m => { const [node, layer, material] = m.name.split('__'); return { node, layer, material: (material || '').replace(/_\d+$/, '') }; };

  // A rig is a group of the model's nodes; the pose writes each node's matrix.
  function rig(prefixes, ownMaterials) {
    const group = new THREE.Group();
    group.matrixAutoUpdate = false;
    const nodes = {}, meshes = [], mats = {};
    for (const name in glbNodes) {
      if (!prefixes.some(p => name.startsWith(p))) continue;
      const n = glbNodes[name].clone(true);
      n.matrixAutoUpdate = false;
      nodes[name] = n;
      group.add(n);
      n.traverse(o => {
        if (!o.isMesh) return;
        o.userData = meshInfo(o.name.includes('__') ? o : o.parent);
        o.castShadow = !cheap; o.receiveShadow = !cheap;
        for (const map of [o.material.map, o.material.normalMap]) if (map) map.anisotropy = renderer.capabilities.getMaxAnisotropy();
        if (ownMaterials) {
          const key = o.userData.layer + ':' + o.material.name;
          if (!mats[key]) mats[key] = o.material.clone();
          o.material = mats[key];
        }
        meshes.push(o);
      });
    }
    scene.add(group);
    return { group, nodes, meshes, mats };
  }

  W.apply = function (r, pose) {
    for (const name in r.nodes) if (pose[name]) { r.nodes[name].matrix.copy(pose[name]); r.nodes[name].matrixWorldNeedsUpdate = true; }
  };
  W.place = function (r, x, z, yaw, mirror) {
    r.group.matrix.makeRotationY(yaw).setPosition(x, 0, z);
    if (mirror < 0) r.group.matrix.multiply(new THREE.Matrix4().makeScale(-1, 1, 1));
    r.group.matrixWorldNeedsUpdate = true;
    // numbers and names must not read backwards on a mirrored skater
    for (const m of r.meshes) if (m.userData.layer === 'decal') m.scale.x = mirror < 0 ? -1 : 1;
  };

  // what of the goalie is drawn: 'game' | 'mask' | 'xray' | 'under' | 'skeleton' | 'full'
  W.layers = function (r, mode, firstPerson) {
    for (const m of r.meshes) {
      const { node, layer } = m.userData;
      let vis = layer !== 'bone' && layer !== 'armor';
      let ghost = false;
      if (mode === 'under') vis = layer !== 'bone' && layer !== 'jersey' && layer !== 'decal';
      if (mode === 'skeleton') vis = layer === 'bone';
      if (mode === 'xray') { vis = layer !== 'armor'; ghost = layer !== 'bone'; }
      if (firstPerson && (node === 'g_head' || node === 'b_head')) vis = false;
      if (firstPerson && /^g_(chest|pelvis|thigh|uparm)/.test(node) && layer !== 'bone') vis = false;
      m.visible = vis;
      const mat = m.material;
      // X-ray: the gear turns into a dim blue glass and the bones are drawn over it
      if (mat.userData.ghost !== ghost) {
        mat.userData.ghost = ghost;
        if (!mat.userData.color) mat.userData.color = mat.color.clone();
        mat.color.copy(mat.userData.color);
        if (ghost) mat.color.setRGB(0.01, 0.05, 0.12);
        // a glass ghost has no gloss coat and no cloth sheen
        for (const k of ['clearcoat', 'sheen']) if (mat[k] !== undefined) {
          if (mat.userData[k] === undefined) mat.userData[k] = mat[k];
          mat[k] = ghost ? 0 : mat.userData[k];
        }
        mat.transparent = ghost; mat.opacity = ghost ? 0.20 : 1; mat.depthWrite = !ghost;
        mat.needsUpdate = true;
      }
      if (layer === 'bone') {
        const glow = mode === 'xray' || mode === 'skeleton', over = mode === 'xray';
        mat.emissive.setRGB(glow ? 0.10 : 0, glow ? 0.42 : 0, glow ? 0.62 : 0);
        if (mat.transparent !== over) { mat.transparent = over; mat.depthTest = !over; mat.needsUpdate = true; }
        m.renderOrder = over ? 5 : 0;
      }
    }
  };

  // ---------------------------------------------------------------- puck, cage, aim ring
  function buildProps() {
    puck = glbNodes.n_puck.clone(true);
    puck.traverse(o => { if (o.isMesh) o.castShadow = !cheap; });
    scene.add(puck);
    puckShadow = new THREE.Mesh(new THREE.CircleGeometry(0.06, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x14202e, transparent: true, opacity: 0.35, depthWrite: false }));
    scene.add(puckShadow);
    const frame = glbNodes.n_frame.clone(true);
    frame.traverse(o => { if (o.isMesh) { o.castShadow = !cheap; o.receiveShadow = !cheap; } });
    scene.add(frame);
    for (let i = 0; i < 6; i++) {
      const t = new THREE.Mesh(new THREE.SphereGeometry(0.034 - i * 0.003, 10, 8), new THREE.MeshBasicMaterial({ color: 0x0b0d12, transparent: true, opacity: 0.30 - i * 0.043, depthWrite: false }));
      t.visible = false; trail.push(t); scene.add(t);
    }
    targetRing = new THREE.Mesh(new THREE.RingGeometry(0.085, 0.11, 32), new THREE.MeshBasicMaterial({ color: 0xffa51f, transparent: true, opacity: 0.8, depthTest: false, side: THREE.DoubleSide }));
    targetRing.renderOrder = 9; targetRing.visible = false;
    scene.add(targetRing);
    // the cage as the goalie sees it: thin bars close to the eyes, clear in the middle
    cageGroup = new THREE.Group();
    const bar = new THREE.MeshBasicMaterial({ color: 0x7b828e, transparent: true, opacity: 0.55, depthTest: false, fog: false });
    const rimMat = new THREE.MeshBasicMaterial({ color: 0x07080b, depthTest: false, fog: false });
    W.cageTrim = new THREE.MeshBasicMaterial({ color: 0x8a6a26, depthTest: false, fog: false });
    const tube = (pts, rad, mat) => {
      const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], -0.1)));
      const m = new THREE.Mesh(new THREE.TubeGeometry(c, 40, rad, 6, false), mat);
      m.renderOrder = 20; m.frustumCulled = false;
      cageGroup.add(m);
      return m;
    };
    W.cageTube = tube; W.cageBar = bar; W.cageRim = rimMat;
    scene.add(cageGroup);
    layoutCage(16 / 9, 82);
  }

  let cageKey = '';
  function layoutCage(aspect, fov) {
    const key = aspect.toFixed(3) + '/' + fov;
    if (key === cageKey) return;
    cageKey = key;
    while (cageGroup.children.length) { const c = cageGroup.children.pop(); c.geometry.dispose(); }
    const hh = Math.tan(fov * Math.PI / 360) * 0.1, hw = hh * aspect;
    const P = (u, v) => [u * hw, v * hh];
    for (const v of [0.74, -0.80]) W.cageTube([P(-1.05, v - 0.06), P(-0.5, v), P(0, v + 0.02), P(0.5, v), P(1.05, v - 0.06)], 0.00055, W.cageBar);
    W.cageTube([P(-1.05, 0.34), P(-0.80, 0.37), P(-0.62, 0.36)], 0.00045, W.cageBar);
    W.cageTube([P(0.62, 0.36), P(0.80, 0.37), P(1.05, 0.34)], 0.00045, W.cageBar);
    for (const s of [-1, 1]) {
      W.cageTube([P(s * 0.52, 1.05), P(s * 0.60, 0.5), P(s * 0.64, 0), P(s * 0.60, -0.5), P(s * 0.52, -1.05)], 0.00045, W.cageBar);
      W.cageTube([P(s * 0.93, 1.1), P(s * 1.02, 0.4), P(s * 1.03, -0.4), P(s * 0.93, -1.1)], 0.0034, W.cageRim);
      W.cageTube([P(s * 0.895, 1.1), P(s * 0.985, 0.4), P(s * 0.995, -0.4), P(s * 0.895, -1.1)], 0.0005, W.cageTrim);
    }
    W.cageTube([P(-0.9, 1.06), P(0, 1.005), P(0.9, 1.06)], 0.0022, W.cageRim);
  }

  W.trail = function (p, v) {
    const speed = v ? v.length() : 0;
    trail.forEach((t, i) => { t.visible = speed > 6; if (t.visible) t.position.copy(p).addScaledVector(v, -(i + 1) * 0.0042); });
  };
  let spin = 0;
  W.setPuck = function (p, visible, normal) {
    puck.visible = puckShadow.visible = visible;
    puck.position.copy(p);
    if (normal) puck.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal);
    else puck.rotation.set(0, spin, 0);
    puckShadow.visible = visible && !normal;
    puckShadow.position.set(p.x, 0.004, p.z);
    const s = 1 + Math.min(1.5, p.y);
    puckShadow.scale.setScalar(s); puckShadow.material.opacity = 0.42 / s;
  };
  W.spinPuck = function (dt) { spin += dt * 18; };
  W.target = function (p) { if (!W.ready) return; targetRing.visible = !!p; if (p) { targetRing.position.copy(p); targetRing.lookAt(camera.position); } };

  W.scratch = function (x0, z0, x1, z1, alpha) {
    if (!W.ready) return;
    const px = x => (x + 2.5) / 5 * 1024, pz = z => (z - 1.9 + 2.5) / 5 * 1024;
    scratchCtx.strokeStyle = `rgba(255,255,255,${alpha})`;
    scratchCtx.lineWidth = 2.2;
    scratchCtx.beginPath(); scratchCtx.moveTo(px(x0), pz(z0)); scratchCtx.lineTo(px(x1), pz(z1)); scratchCtx.stroke();
    scratchCtx.strokeStyle = `rgba(90,130,170,${alpha * 0.5})`;
    scratchCtx.lineWidth = 1;
    scratchCtx.beginPath(); scratchCtx.moveTo(px(x0) + 3, pz(z0) + 2); scratchCtx.lineTo(px(x1) + 3, pz(z1) + 2); scratchCtx.stroke();
    scratchDirty = true;
  };
  W.clearScratches = function () { if (W.ready) scratchCtx.clearRect(0, 0, 1024, 1024); scratchDirty = true; };

  W.init = function (el, isCheap, done, fail) {
    canvas = el; cheap = isCheap;
    renderer = new THREE.WebGLRenderer({ canvas: el, antialias: !cheap, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    renderer.shadowMap.autoUpdate = true;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.9;
    renderer.shadowMap.enabled = !cheap;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.03, 140);
    scene.add(camera);
    W.scene = scene; W.camera = camera; W.renderer = renderer;
    parseModels(() => {
      buildLights(); buildRink(); buildStands(); buildNet(); buildProps();
      if (!cheap) { buildMirror(); buildPost(); }
      W.goalie = rig(['g_', 'b_'], true);
      W.shooter = rig(['s_'], false);
      W.crasher = rig(['s_'], false);
      W.ready = true;
      W.setQuality(W.quality);
      done();
    }, fail);
  };

  W.resize = function (cssW, cssH, ratio) {
    cssSize = [cssW, cssH]; deviceRatio = ratio;
    sizeAll();
  };

  W.setCamera = function (pos, look, fov, roll = 0) {
    camera.position.copy(pos);
    camera.up.set(Math.sin(roll), Math.cos(roll), 0);
    camera.lookAt(look);
    if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
  };

  W.cage = function (on, fov) {
    cageGroup.visible = on;
    if (on) { layoutCage(camera.aspect, fov); cageGroup.position.copy(camera.position); cageGroup.quaternion.copy(camera.quaternion); }
  };

  let lampT = 0;
  W.goalLight = function (seconds) { lampT = seconds; };

  W.update = function (dt) {
    updateNet(dt);
    if (ribbonTex) ribbonTex.offset.x = (ribbonTex.offset.x + dt * 0.035) % 1;
    if (lampT > 0) lampT -= dt;
    const on = lampT > 0 && (Math.floor(lampT * 8) % 2 === 0);
    goalLamp.material.color.setHex(on ? 0xff2a2a : 0x3a0505);
    goalLampLight.intensity = on ? 9 : 0;
  };

  W.render = function () {
    if (scratchDirty) { scratchTex.needsUpdate = true; scratchDirty = false; }
    camera.updateMatrixWorld();
    if (!level.post || !composer) { if (mirror) mirror.plane.visible = false; renderer.render(scene, camera); return; }
    if (level.reflect) renderMirror();
    grade.uniforms.seed.value = (frameCount++ % 97) * 1.7;
    composer.render();
  };

  W.project = function (v) {
    const p = v.clone().project(camera);
    return { x: (p.x + 1) / 2, y: (1 - p.y) / 2, front: p.z < 1 };
  };

  globalThis.BlueWorld = W;
})();
