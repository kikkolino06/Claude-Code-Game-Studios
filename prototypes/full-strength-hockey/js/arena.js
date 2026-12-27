// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
'use strict';
// The building round the ice: boards with invented sponsors, glass, nets, benches, stands, a
// crowd whose heads follow the puck, the scoreboard and the lamps.
(function (F) {
  const T3 = globalThis.THREE, { M } = F, K = F.RINK, L = F.Look, H = Math.hypot;
  const MAIN = 1;

  // ---- the line of the boards as one long path ---------------------------------------------------------
  const SX = 2 * (K.L - K.R), SZ = 2 * (K.W - K.R), ARC = K.R * Math.PI / 2, LAPS = [SX, ARC, SZ, ARC, SX, ARC, SZ, ARC], AROUND = LAPS.reduce((a, b) => a + b, 0);
  /** A point s metres along the boards, d metres behind them: near side first, left to right from the camera. */
  function along(s, d = 0) {
    s = ((s % AROUND) + AROUND) % AROUND; let i = 0; while (s > LAPS[i] && i < 7) s -= LAPS[i++];
    const cx = K.L - K.R, cz = K.W - K.R, r = K.R + d;
    if (i === 0) return [-cx + s, K.W + d, 0, 1]; if (i === 2) return [K.L + d, cz - s, 1, 0]; if (i === 4) return [cx - s, -K.W - d, 0, -1]; if (i === 6) return [-K.L - d, -cz + s, -1, 0];
    const a = s / K.R + [0, Math.PI / 2, 0, Math.PI, 0, Math.PI * 1.5][i === 1 ? 0 : i === 3 ? 1 : i === 5 ? 3 : 5], sx = Math.sin(a), cz2 = Math.cos(a);
    return [(sx > 0 ? cx : -cx) * (i === 1 || i === 3 ? 1 : 1) + r * sx, (cz2 > 0 ? cz : -cz) + r * cz2, sx, cz2];
  }
  const bend = []; { let s = 0; LAPS.forEach((l, i) => { const n = i % 2 ? 20 : Math.max(1, Math.round(l / 1.22)); for (let k = 0; k < n; k++) bend.push(s + l * k / n); s += l; }); bend.push(AROUND); }
  const atX = (x, near) => (near ? x + SX / 2 : SX + ARC + SZ + ARC + (SX / 2 - x)); // path length at x on a long side

  /** A band standing on the path: profile [d, y, colour], faces towards the ice. */
  function band(profile, stops = bend) {
    const p = [], n = [], c = [], ix = [], col = new T3.Color();
    for (let j = 0; j + 1 < profile.length; j++) {
      const [d0, y0, c0] = profile[j], [d1, y1] = profile[j + 1], l = H(d1 - d0, y1 - y0) || 1, nd = -(y1 - y0) / l, ny = (d1 - d0) / l, base = p.length / 3; col.set(c0);
      stops.forEach((s, i) => { const [x0, z0, nx, nz] = along(s, d0), [x1, z1] = along(s, d1); p.push(x0, y0, z0, x1, y1, z1); n.push(nx * nd, ny, nz * nd, nx * nd, ny, nz * nd); c.push(col.r, col.g, col.b, col.r, col.g, col.b); if (i) { const k = base + i * 2; ix.push(k - 2, k - 1, k, k, k - 1, k + 1); } });
    }
    const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T3.Float32BufferAttribute(n, 3)); g.setAttribute('color', new T3.Float32BufferAttribute(c, 3)); g.setIndex(ix); return g;
  }
  /** Many pictures on the boards in one mesh: [s centre, width, y0, y1, cell]. */
  function posters(list, d) {
    const p = [], n = [], u = [], ix = [];
    for (const [s, w, y0, y1, [cu, cv, cw, ch]] of list) { const N = 16, b = p.length / 3; for (let i = 0; i <= N; i++) { const [x, z, nx, nz] = along(s + (i / N - 0.5) * w, d); p.push(x, y0, z, x, y1, z); n.push(-nx, 0, -nz, -nx, 0, -nz); u.push(cu + cw * (1 - i / N), cv, cu + cw * (1 - i / N), cv + ch); if (i) { const k = b + i * 2; ix.push(k - 2, k - 1, k, k, k - 1, k + 1); } } }
    const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T3.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new T3.Float32BufferAttribute(u, 2)); g.setIndex(ix); return g;
  }

  // ---- sponsors who do not exist -----------------------------------------------------------------------------
  const ADS = [['VELKOR', 'WINTER TYRES', '#0d2a52', '#ffffff', '#f2b632'], ['Marlow & Finch', 'COFFEE ROASTERS', '#f3ead9', '#4a2a18', '#a5552a'], ['BRIGHTWATER', 'CREDIT UNION', '#0f6d8c', '#ffffff', '#9be0ee'], ['OSTWIN RAIL', 'EVERY TOWN BY NINE', '#b3202c', '#ffffff', '#ffd9a0'], ['TOLVANE', 'MOTOR WORKS', '#15181c', '#e9ecee', '#e2592b'], ['Quillfeather', 'INSURANCE', '#ffffff', '#2b3f7a', '#6d86cf'], ['GRAYLING', 'OUTFITTERS', '#1f4a35', '#f2efe2', '#d3b25a'], ['Lumora', 'ELECTRIC', '#ffd21f', '#14213a', '#14213a'], ['SKARSHOLM', 'SKATES & STEEL', '#e9edf0', '#101418', '#c22a30'], ['Fernwick', 'FARM DAIRY', '#e6f1f7', '#21618c', '#5fa648'], ['OAKENSHAW', 'TIMBER', '#5b3a22', '#f5e7cd', '#e0a452'], ['DRUMLIN', 'RADIO 887', '#46206e', '#ffffff', '#ff8fb3'], ['Zephrin', 'AIR', '#ffffff', '#0b5fa5', '#0b5fa5'], ['HOLLOWELL', 'HARDWARE', '#e8491d', '#ffffff', '#2a0f06']];
  const adSheet = () => { // two columns of seven, 6.6 : 1 each
    const c = L.canvas(2048, 1086), g = c.getContext('2d'), w = 1024, h = 155;
    ADS.forEach(([a, b, bg, fg, ac], i) => {
      const x = (i % 2) * w, y = Math.floor(i / 2) * h; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = bg; g.fillRect(x, y, w, h);
      g.fillStyle = ac; g.save(); g.translate(x + 96, y + h / 2); const s = 46;
      [() => { g.beginPath(); for (let k = 0; k < 6; k++) { g.save(); g.rotate(k * Math.PI / 3); g.fillRect(-7, -s, 14, s * 0.8); g.fillRect(-20, -s * 0.72, 40, 10); g.restore(); } }, () => { g.fillRect(-34, -24, 54, 52); g.lineWidth = 9; g.strokeStyle = ac; g.strokeRect(20, -12, 18, 26); g.fillRect(-42, 34, 74, 8); }, () => { for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(-46, -22 + k * 22); g.bezierCurveTo(-20, -48 + k * 22, 8, 4 + k * 22, 44, -22 + k * 22); g.lineTo(44, -8 + k * 22); g.bezierCurveTo(8, 18 + k * 22, -20, -34 + k * 22, -46, -8 + k * 22); g.fill(); } }, () => { g.fillRect(-46, -8, 92, 7); g.fillRect(-46, 14, 92, 7); for (let k = -4; k <= 4; k++) g.fillRect(k * 10 - 3, -20, 6, 52); }, () => { for (let k = 0; k < 8; k++) { g.save(); g.rotate(k * Math.PI / 4); g.fillRect(-10, -s, 20, s * 0.55); g.restore(); } g.beginPath(); g.moveTo(30, 0); for (let k = 1; k <= 24; k++) g.lineTo(Math.cos(k / 24 * 6.283) * 32, Math.sin(k / 24 * 6.283) * 32); g.fill(); g.fillStyle = bg; g.fillRect(-11, -11, 22, 22); }, () => { g.beginPath(); g.moveTo(-34, 40); g.quadraticCurveTo(-30, -20, 38, -44); g.quadraticCurveTo(30, 18, -20, 24); g.lineTo(-28, 42); g.fill(); }, () => { g.beginPath(); g.moveTo(-46, 0); g.quadraticCurveTo(0, -40, 34, 0); g.lineTo(50, -20); g.lineTo(50, 20); g.lineTo(34, 0); g.quadraticCurveTo(0, 40, -46, 0); g.fill(); }, () => { g.beginPath(); g.moveTo(10, -48); g.lineTo(-28, 8); g.lineTo(-4, 8); g.lineTo(-12, 48); g.lineTo(30, -10); g.lineTo(6, -10); g.fill(); }, () => { g.fillRect(-44, 14, 84, 9); g.beginPath(); g.moveTo(-38, 12); g.lineTo(-38, -36); g.lineTo(-10, -36); g.lineTo(0, -8); g.lineTo(38, 0); g.lineTo(38, 12); g.fill(); }, () => { g.beginPath(); g.moveTo(-26, 44); g.lineTo(-26, -8); g.lineTo(-12, -28); g.lineTo(-12, -46); g.lineTo(12, -46); g.lineTo(12, -28); g.lineTo(26, -8); g.lineTo(26, 44); g.fill(); }, () => { for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(0, -48 + k * 22); g.lineTo(-22 - k * 8, -12 + k * 22); g.lineTo(22 + k * 8, -12 + k * 22); g.fill(); } g.fillRect(-6, 30, 12, 18); }, () => { g.lineWidth = 9; g.strokeStyle = ac; for (let k = 1; k < 4; k++) { g.beginPath(); g.arc(-26, 26, k * 20, -Math.PI / 2, 0); g.stroke(); } g.fillRect(-34, 18, 16, 16); }, () => { g.beginPath(); g.moveTo(-46, 12); g.lineTo(46, -34); g.lineTo(12, 40); g.lineTo(0, 10); g.fill(); }, () => { g.save(); g.rotate(-0.7); g.fillRect(-7, -30, 14, 76); g.fillRect(-28, -46, 56, 24); g.restore(); }][i]();
      g.restore(); g.fillStyle = fg; g.textBaseline = 'middle'; let f = 104; const it = a !== a.toUpperCase(); g.font = `${it ? 'italic 800' : '700'} ${f}px ${L.FONT}`; const m = g.measureText(a).width, room = 520; if (m > room) f *= room / m; g.font = `${it ? 'italic 800' : '700'} ${f}px ${L.FONT}`; g.textAlign = 'left'; g.fillText(a, x + 172, y + h / 2 + 4); const x2 = x + 172 + g.measureText(a).width + 34;
      g.fillStyle = ac; g.fillRect(x2 - 16, y + 42, 5, h - 84); g.fillStyle = fg; g.font = `500 ${b.length > 12 ? 44 : 54}px ${L.FONT}`; g.fillText(b, x2 + 6, y + h / 2 + 4, x + w - x2 - 22); g.restore();
    });
    return L.tex(c, { color: true });
  };
  const adCell = i => [(i % 2) * 0.5, 1 - (Math.floor(i / 2) + 1) * 155 / 1086, 0.5, 155 / 1086];

  // ---- nets -------------------------------------------------------------------------------------------------------
  class Net {
    constructor(side, scene, tex) {
      this.side = side; const g = (this.g = new T3.Group()), red = new T3.MeshStandardMaterial({ color: '#b80d18', roughness: 0.32 }), white = new T3.MeshStandardMaterial({ color: '#e9ecee', roughness: 0.45 }), r = K.POST_R;
      const tube = (pts, rad, mat, closed) => { const c = new T3.CatmullRomCurve3(pts.map(p => new T3.Vector3(...p)), closed, 'catmullrom', 0.12), m = new T3.Mesh(new T3.TubeGeometry(c, 40, rad, 10, false), mat); m.castShadow = true; g.add(m); };
      const W = K.POST + r, T = K.BAR + r; // local: x back from the goal line, z across
      tube([[0, 0, -W], [0, 0.5, -W], [0, T - 0.05, -W], [0, T, -W + 0.05], [0, T, 0], [0, T, W - 0.05], [0, T - 0.05, W], [0, 0.5, W], [0, 0, W]], r, red);
      const back = K.NET_D, bw = K.NET_BACK, td = K.NET_TOP, bot = [[0, 0.03, -W], [0.5, 0.03, -W + 0.02], [back - 0.12, 0.03, -bw - 0.02], [back, 0.03, -bw + 0.18], [back, 0.03, 0], [back, 0.03, bw - 0.18], [back - 0.12, 0.03, bw + 0.02], [0.5, 0.03, W - 0.02], [0, 0.03, W]];
      tube(bot, 0.026, white); tube([[0, T, -W + 0.06], [td - 0.10, T, -bw + 0.08], [td, T, -bw + 0.25], [td, T, 0], [td, T, bw - 0.25], [td - 0.10, T, bw - 0.08], [0, T, W - 0.06]], 0.020, white); tube([[back, 0.03, 0], [back - 0.05, 0.4, 0], [td + 0.12, T - 0.14, 0], [td, T, 0]], 0.020, white);
      // the mesh: a sheet from post to post round the back, and the roof
      this.hit = { value: new T3.Vector4(0, 0, 0, 0) };
      const cord = new T3.MeshStandardMaterial({ color: '#f4f6f7', alphaMap: tex, transparent: true, side: T3.DoubleSide, roughness: 0.9, depthWrite: false }); cord.onBeforeCompile = s => { s.uniforms.uHit = this.hit; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec4 uHit;').replace('#include <begin_vertex>', '#include <begin_vertex>\n{ vec3 d = position-uHit.xyz; float k = uHit.w*exp(-dot(d,d)*9.); transformed += vec3(1.,.1,0.)*k + normal*0.; }'); };
      const sheet = (fn, nu, nv, su, sv) => { const p = [], u = [], ix = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { p.push(...fn(i / nu, j / nv)); u.push(i / nu * su, j / nv * sv); if (i && j) { const k = j * (nu + 1) + i; ix.push(k - nu - 2, k - nu - 1, k - 1, k - nu - 1, k, k - 1); } } const q = new T3.BufferGeometry(); q.setAttribute('position', new T3.Float32BufferAttribute(p, 3)); q.setAttribute('uv', new T3.Float32BufferAttribute(u, 2)); q.setIndex(ix); q.computeVertexNormals(); const m = new T3.Mesh(q, cord); m.renderOrder = 3; m.layers.set(MAIN); g.add(m); };
      const wall = t => { const a = t * 3; if (a < 1) { const e = M.ease(a); return [a * back, M.lerp(W, bw, e), a * td, M.lerp(W - 0.04, bw - 0.03, e)]; } if (a < 2) { const e = 1 - 2 * (a - 1); return [back, bw * e, td, (bw - 0.03) * e]; } const e = M.ease(3 - a); return [(3 - a) * back, -M.lerp(W, bw, e), (3 - a) * td, -M.lerp(W - 0.04, bw - 0.03, e)]; };
      sheet((a, b) => { const [x0, z0, x1, z1] = wall(a), e = Math.pow(b, 1.15); return [M.lerp(x0, x1, e), 0.03 + b * (T - 0.04), M.lerp(z0, z1, e)]; }, 48, 10, 4.1 / 0.32, 1.3 / 0.32);
      sheet((a, b) => [b * td, T - 0.02 * Math.sin(b * 3.14), M.lerp(-W + 0.05, W - 0.05, a) * (1 - 0.16 * b)], 10, 5, 1.8 / 0.32, 0.56 / 0.32);
      const pad = new T3.Mesh(new T3.BoxGeometry(0.05, 0.16, 1.2), white); pad.position.set(back - 0.05, 0.10, 0); g.add(pad);
      const bottle = new T3.Group(), b1 = new T3.Mesh(new T3.CylinderGeometry(0.036, 0.036, 0.17, 14), new T3.MeshStandardMaterial({ color: '#d9e6ea', roughness: 0.3 })), b2 = new T3.Mesh(new T3.CylinderGeometry(0.014, 0.037, 0.05, 14), new T3.MeshStandardMaterial({ color: '#1f8a4c', roughness: 0.4 })); b1.position.y = 0.085; b2.position.y = 0.195; bottle.add(b1, b2); bottle.position.set(0.30, T + 0.02, side * 0.42); g.add(bottle); this.bottle = bottle; this.pop = 0;
      g.traverse(o => { if (o.isMesh) o.receiveShadow = true; }); g.position.set(side * K.GOAL, 0, 0); g.scale.x = side; scene.add(g); this.amp = 0; this.vel = 0;
    }
    /** nets array of the film: moved x, z, angle, shake. */
    update(x, z, a, dt) { const s = this.side; this.g.position.set(s * K.GOAL + x, 0, z); this.g.rotation.y = a; this.vel += (-this.amp * 320 - this.vel * 9) * dt; this.amp += this.vel * dt; this.hit.value.w = this.amp; if (this.pop > 0) { this.pop -= dt; const t = 0.9 - this.pop, b = this.bottle; b.position.y = Math.max(0.03 + 0, K.BAR + 0.05 + 2.2 * t - 4.9 * t * t); b.position.x = 0.30 + t * 0.9; b.rotation.z = -t * 9; } }
    strike(x, y, z, k) { this.hit.value.set(M.clamp((x - this.side * K.GOAL) * this.side, 0, 1.1), y, z, 0); this.vel = 3.4 * k; if (y > 0.95 && k > 0.6 && Math.abs(z - this.side * 0.42) < 0.25) this.pop = 0.9; }
    reset() { this.pop = 0; const b = this.bottle; b.position.set(0.30, K.BAR + K.POST_R + 0.02, this.side * 0.42); b.rotation.z = 0; }
  }

  // ---- the crowd ----------------------------------------------------------------------------------------------------
  const CROWD_V = `
    attribute vec4 seat; attribute vec4 soul; attribute vec3 shirt; uniform vec3 uPuck, uHouse, uShow; uniform vec4 uMood; uniform float uTime; uniform vec4 uJoint[24];
    varying vec2 vU; varying vec3 vTint, vLight; varying float vHead;
    float h1(float n){ return fract(sin(n)*43758.5453); }
    void main(){
      vec3 base = seat.xyz; vec2 to = cameraPosition.xz - base.xz; float cam = atan(to.x, to.y), face = seat.w, off = abs(mod(cam-face+9.42478, 6.28319)-3.14159);
      float who = soul.x, ph = soul.y, eager = soul.z, slow = floor(uTime*(.35+.25*ph)+ph*17.), q = h1(slow*1.7+ph*91.);
      // what he is doing: 0 at rest, 1 clapping, 2 leaning in, 3 on his feet
      float pose = q < .16 ? 2. : 0.; if (uMood.x > eager*.9+.08) pose = q < .5 ? 2. : 1.; if (uMood.y > eager) pose = 3.; if (uMood.z > .5+eager*.5) pose = q < .3 ? 0. : 2.;
      float hop = pose > 2.5 ? abs(sin(uTime*(5.+ph*3.)+ph*40.))*.10*uMood.y : pose > .5 && pose < 1.5 ? abs(sin(uTime*(9.+ph*3.)+ph*40.))*.015 : 0.;
      vec3 rt = vec3(cos(cam), 0., -sin(cam)); int id = int(who + .5)*4 + int(pose + .5); vec4 joint = uJoint[id]; vec3 p;
      vHead = position.z;
      if (position.z < .5) { p = base + rt*position.x*1.28 + vec3(0., position.y*2.40 + hop, 0.); float ps = pose > .5 && pose < 1.5 && sin(uTime*(9.+ph*3.)+ph*40.) > .2 ? 0. : pose; vU = vec2((who + position.x + .5)/6., 1.-(ps + 1. - position.y)/4.); }
      else { vec2 tp = uPuck.xz - base.xz; float lag = .22*sin(uTime*.6+ph*50.)*(1.-min(1., uMood.x*2.)), look = q > .93 ? cam + (ph-.5)*2. : atan(tp.x, tp.y) + lag, y = mod(look-cam+9.42478, 6.28319)-3.14159; float col = clamp(floor(degrees(y)/20.+4.), 0., 7.);
        p = base + rt*(joint.x + position.x*.34) + vec3(0., joint.y + .02 + (position.y-.5)*.34 + hop, 0.) + vec3(sin(cam), 0., cos(cam))*.03; vU = vec2((col + position.x + .5)/8., 1.-(who + 1. - position.y)/6.); }
      vTint = shirt; float rimlit = exp(-max(0., base.y-.4)*.16);
      vLight = uHouse*(.45 + 1.25*rimlit)*mix(1., .16, smoothstep(1.35, 1.9, off)) + uShow*(.4+.6*h1(floor(uTime*7.)+ph*33.));
      gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.);
    }`;
  const CROWD_F = `
    uniform sampler2D tBody, tMask, tHead; uniform float uDim; varying vec2 vU; varying vec3 vTint, vLight; varying float vHead;
    void main(){
      vec4 c; if (vHead < .5) { c = texture2D(tBody, vU); float m = texture2D(tMask, vU).r; float l = dot(c.rgb, vec3(.33)); c.rgb = mix(c.rgb, vTint*(l*1.9), m); } else c = texture2D(tHead, vU);
      if (c.a < .5) discard; c.rgb = mix(vec3(dot(c.rgb, vec3(.33))), c.rgb, .80)*uDim; gl_FragColor = vec4(c.rgb*vLight, 1.); // the house lights are down
    }`;

  F.Arena = class {
    constructor(renderer, scene, q) {
      this.scene = scene; this.q = q; this.t = 0; this.mood = { hum: 0, cheer: 0, groan: 0 }; this.show = 0; this.lamp = [0, 0]; this.flashes = []; this.shiny = []; // materials that look for reflections on the screen: [material, metres, how thick things are]
      const add = (geo, mat, main) => { const m = new T3.Mesh(geo, mat); m.matrixAutoUpdate = false; if (main) m.layers.set(MAIN); scene.add(m); return m; };
      this.add = add;
      // light: one strong bank of lamps that casts shadows, everything else from the building's picture
      const sun = (this.sun = new T3.DirectionalLight('#fff9f0', 2.1)); sun.position.set(6, 34, 11); sun.target.position.set(0, 0, 0); sun.castShadow = true; sun.shadow.mapSize.set(q.shadow, q.shadow / 2); const c = sun.shadow.camera; c.left = -32; c.right = 32; c.top = 15.5; c.bottom = -15.5; c.near = 8; c.far = 60; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.018; sun.shadow.radius = 2.6; sun.shadow.intensity = 0.80; c.up.set(0, 0, -1); scene.add(sun, sun.target);
      // boards
      const plastic = new T3.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, envMapIntensity: 0.85 });
      plastic.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vP; float hh(vec2 p){ return fract(sin(dot(p, vec2(41.3,289.1)))*45758.5); } float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f *= f*(3.-2.*f); return mix(mix(hh(i),hh(i+vec2(1.,0.)),f.x), mix(hh(i+vec2(0.,1.)),hh(i+1.),f.x), f.y); }').replace('#include <color_fragment>', '#include <color_fragment>\n{ float s = vP.x+vP.z*1.31, k = smoothstep(.62,.95, ns(vec2(s*2.3, vP.y*9.)))*.28*smoothstep(1.05,.1,vP.y) + smoothstep(.80,.97, ns(vec2(s*14., vP.y*40.)))*.30*smoothstep(.9,.2,vP.y); diffuseColor.rgb *= 1.-k; }'); };
      if (q.post) F.Surface.lay(plastic, 'plastic', { size: q.tex, deep: 0.6, rough: 0.55 }); this.cap = '#17375e'; this.boardMat = plastic; this.boards = add(this.boardGeo(), plastic);
      this.lines = add(posters([], 0), new T3.MeshBasicMaterial()); this.lines.visible = false;
      const ads = adSheet(), spots = []; let n = 0;
      for (const near of [1, 0]) for (const x of [-16.6, -11.1, -4.05, 4.05, 11.1, 16.6]) spots.push([atX(x, near), 4.9, 0.27, 0.95, adCell((n++ * 5 + (near ? 0 : 2)) % ADS.length)]);
      const c0 = SX, laps = [c0, c0 + ARC + SZ, c0 * 2 + ARC * 2 + SZ, c0 * 2 + ARC * 3 + SZ * 2]; for (const s of laps) for (const k of [0.27, 0.73]) spots.push([s + ARC * k, 4.6, 0.27, 0.95, adCell((n++ * 5 + 1) % ADS.length)]); for (const s of [c0 + ARC, c0 * 2 + ARC * 3 + SZ]) spots.push([s + SZ / 2, 4.6, 0.27, 0.95, adCell((n++ * 5 + 3) % ADS.length)]);
      this.shiny.push([add(posters(spots, -0.012), new T3.MeshStandardMaterial({ map: ads, roughness: 0.30, envMapIntensity: 0.8 })).material, 6, 0.35]);
      // the lines go on up the boards
      const paint = (x, w, col) => { const l = []; for (const near of [1, 0]) l.push([atX(x, near), w, 0.0, 1.03, [0, 0, 1, 1]]); add(posters(l, -0.005), new T3.MeshStandardMaterial({ color: col, roughness: 0.34, envMapIntensity: 0.8 })); };
      for (const s of [-1, 1]) paint(s * 7.7725, 0.3048, '#0d3f9c'); paint(0, 0.3048, '#b01020');
      // glass: only its shine and its edges can be seen
      const bench = s => { const [x, z] = along(s); return z < -K.W + 0.05 && Math.abs(x) > 1.2 && Math.abs(x) < 9.6; }, stops = []; for (let i = 0; i + 1 < bend.length; i++) stops.push([bend[i], bend[i + 1]]);
      const gp = [], gn = [], gi = [], seams = [], tops = [];
      for (const [a, b] of stops) { if (bench((a + b) / 2)) continue; const [x0, z0, nx, nz] = along(a, 0.05), [x1, z1] = along(b, 0.05), top = K.glass((x0 + x1) / 2), k = gp.length / 3; gp.push(x0, K.BOARD, z0, x1, K.BOARD, z1, x0, top, z0, x1, top, z1); for (let i = 0; i < 4; i++) gn.push(-nx, 0, -nz); gi.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); if (Math.round(a * 10) % 1 === 0) seams.push([x0, z0, Math.max(top, 0), Math.atan2(nx, nz)]); tops.push([x0, z0, x1, z1, top]); }
      const gg = new T3.BufferGeometry(); gg.setAttribute('position', new T3.Float32BufferAttribute(gp, 3)); gg.setAttribute('normal', new T3.Float32BufferAttribute(gn, 3)); gg.setIndex(gi);
      this.glass = add(gg, (q.post ? new T3.MeshStandardMaterial({ color: '#04090b', roughness: 0.07, transparent: true, opacity: 0.05, side: T3.DoubleSide, envMapIntensity: q.post ? 0.09 : 0.06, depthWrite: false, blending: T3.CustomBlending, blendSrc: T3.OneFactor, blendDst: T3.OneMinusSrcAlphaFactor }) : new T3.MeshBasicMaterial({ color: '#8fa6b0', transparent: true, opacity: 0.045, depthWrite: false, side: T3.DoubleSide })), true); this.glass.renderOrder = 6;
      const box = new T3.BoxGeometry(1, 1, 1), edge = new T3.MeshStandardMaterial({ color: '#b9cbd2', roughness: 0.25, transparent: true, opacity: 0.42, depthWrite: false }), many = (geo, mat, list, main) => { const m = new T3.InstancedMesh(geo, mat, list.length), o = new T3.Object3D(); list.forEach((f, i) => { o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); f(o); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.frustumCulled = false; m.matrixAutoUpdate = false; if (main) m.layers.set(MAIN); scene.add(m); return m; };
      this.many = many;
      const e1 = many(box, edge, seams.map(([x, z, top, a]) => o => { o.position.set(x, (K.BOARD + top) / 2, z); o.rotation.y = a; o.scale.set(0.011, top - K.BOARD, 0.014); }), true); e1.renderOrder = 7;
      const e2 = many(box, edge, tops.map(([x0, z0, x1, z1, t]) => o => { o.position.set((x0 + x1) / 2, t, (z0 + z1) / 2); o.rotation.y = Math.atan2(x1 - x0, z1 - z0); o.scale.set(0.014, 0.012, H(x1 - x0, z1 - z0)); }), true); e2.renderOrder = 7;
      // cord for the goals and the high netting at the ends
      const gc = L.canvas(256, 256), gx = gc.getContext('2d'); gx.fillStyle = '#000'; gx.fillRect(0, 0, 256, 256); gx.strokeStyle = '#fff'; gx.lineWidth = 3.4; for (let i = -8; i <= 16; i++) { gx.beginPath(); gx.moveTo(i * 32, 0); gx.lineTo(i * 32 + 256, 256); gx.moveTo(i * 32, 256); gx.lineTo(i * 32 + 256, 0); gx.stroke(); }
      const cord = L.tex(gc, { repeat: true }); this.nets = [-1, 1].map(s => new Net(s, scene, cord)); this.nets = [this.nets[1], this.nets[0]]; // the +x net first, like the lamps; the match and its film keep -x first
      if (q.crowd > 0.3) { const p = [], u = [], ix = []; for (let e = 0; e < 2; e++) { const s0 = e ? laps[2] - 5 : c0 - 5, len = ARC * 2 + SZ + 10; for (let i = 0; i <= 40; i++) { const [x, z] = along(s0 + len * i / 40, 0.06), [x2, z2] = along(s0 + len * i / 40, 1.2), k = p.length / 3; p.push(x, K.glass(x), z, x2, 11, z2); u.push(i * len / 40 / 0.5, 0, i * len / 40 / 0.5, 15); if (i) ix.push(k - 2, k, k - 1, k, k + 1, k - 1); } } const g2 = new T3.BufferGeometry(); g2.setAttribute('position', new T3.Float32BufferAttribute(p, 3)); g2.setAttribute('uv', new T3.Float32BufferAttribute(u, 2)); g2.setIndex(ix); const m = add(g2, new T3.MeshBasicMaterial({ color: '#05070a', alphaMap: cord, transparent: true, opacity: 0.55, side: T3.DoubleSide, depthWrite: false }), true); m.renderOrder = 8; this.high = m; }
      this.shiny.push([plastic, 6, 0.35], [this.glass.material, 9, 0.35, 0.30]);
      this.stands(q); this.furniture(); this.roof(); this.screens();
    }
    boardGeo() { return band([[0.012, 0, '#e8b81c'], [-0.012, 0.0, '#e8b81c'], [-0.012, 0.20, '#d8a814'], [0, 0.205, '#eef1f3'], [0, 1.03, this.cap], [-0.018, 1.035, this.cap], [-0.018, 1.068, this.cap], [0.10, 1.07, '#30353b'], [0.10, 0, '#30353b']]); }

    // ---- stands ----------------------------------------------------------------------------------------------------------
    stands(q) {
      const tread = '#16191e', riser = '#12151a', prof = [], rows = []; let d = 0.10, y = 0; prof.push([d, 0, '#1b1e23']);
      d = 1.35; prof.push([d, 0, riser]);
      for (let r = 0; r < 20; r++) { y = 0.32 + r * 0.40; prof.push([d, y, tread]); rows.push({ d: d + 0.34, y, r, rise: r ? 0.40 : 0.32 }); d += 0.84; prof.push([d, y, riser]); }
      prof.push([d, y + 2.9, '#0c0e12'], [d + 3.2, y + 2.9, '#0c0e12']); this.ribbonAt = { d: d - 0.05, y: y + 1.9 }; const suite = { d, y };
      d += 3.2; y += 2.9; for (let r = 0; r < 14; r++) { y += 0.52; prof.push([d, y, tread]); rows.push({ d: d + 0.34, y, r: r + 20, rise: 0.52 }); d += 0.86; prof.push([d, y, riser]); }
      prof.push([d, 30, '#08090c'], [0, 30, '#08090c']);
      const mat = new T3.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: T3.DoubleSide, envMapIntensity: 0.32 }); this.standMat = mat; if (q.post) F.Surface.lay(mat, 'concrete', { size: q.tex, deep: 0.9, rough: 0.6 });
      const steps = []; for (let s = 0, i = 0; i < 8; i++) { const n = i % 2 ? 12 : 1; for (let k = 0; k < n; k++) steps.push(s + LAPS[i] * k / n); s += LAPS[i]; } steps.push(AROUND);
      const geo = band(prof, steps), shell = this.add(geo, mat);
      // people, row by row, with aisles
      const rnd = F.stream(3131), low = [], high = [], empty = [], aisles = [];
      for (const { d, y, r, rise } of rows) {
        const ring = AROUND + 2 * Math.PI * d, laps = LAPS.map((l, i) => (i % 2 ? (K.R + d) * Math.PI / 2 : l)); let i = 0, base = 0, off = 0.3;
        for (let u = 0.2; u < ring; u += 0.56) {
          while (i < 7 && u - off0(laps, i) > laps[i]) i++;
          const local = u - off0(laps, i); if (local > laps[i]) break; const s = LAPS.slice(0, i).reduce((a, b) => a + b, 0) + local * (LAPS[i] / laps[i]), [x, z, nx, nz] = along(s, d), a = Math.atan2(-nx, -nz);
          const cut = r < 3 && ((z < 0 && Math.abs(x) < 11.5) || (z > 0 && Math.abs(x) < 6.5)), way = ((Math.round(s / 0.56) % 17) + 17) % 17; if (way < 2) { if (way === 0 && !cut && !aisles.some(a => a[5] === r && Math.abs(a[0] - Math.round(s / 0.56) * 0.56 - 0.28) < 0.5)) aisles.push([Math.round(s / 0.56) * 0.56 + 0.28, d - 0.34, y, rise, 0.84, r]); continue; }
          if (cut) continue;
          if (rnd() > (r < 20 ? 0.95 : 0.86) || (r >= 20 && rnd() > q.crowd)) { if (r < 20) empty.push([x, y, z, a, false]); continue; }
          (r < 20 ? low : high).push([x + rnd.range(-0.04, 0.04), y, z, a]);
        }
      }
      function off0(l, i) { let s = 0; for (let k = 0; k < i; k++) s += l[k]; return s; }
      if (q.post) F.furnish(this, { seats: low.map(p => [...p, true]).concat(empty), aisles, along }, q);
      const quad = new T3.BufferGeometry(); quad.setAttribute('position', new T3.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, -0.5, 1, 0, 0.5, 1, 0, -0.5, 0, 1, 0.5, 0, 1, -0.5, 1, 1, 0.5, 1, 1], 3)); quad.setIndex([0, 1, 2, 2, 1, 3, 4, 5, 6, 6, 5, 7]);
      const joints = []; for (const p of F.DATA.models.crowd) for (const [x, y] of p) joints.push(new T3.Vector4(x, y, 0, 0));
      this.cu = { uPuck: { value: new T3.Vector3() }, uHouse: { value: new T3.Color(0.27, 0.285, 0.33) }, uShow: { value: new T3.Color(0, 0, 0) }, uMood: { value: new T3.Vector4() }, uTime: { value: 0 }, uDim: { value: q.post ? 0.30 : 1.15 }, uJoint: { value: joints }, tBody: { value: L.map('crowd_body', { color: true }) }, tMask: { value: L.map('crowd_mask') }, tHead: { value: L.map('crowd_head', { color: true }) } };
      this.crowdMat = new T3.ShaderMaterial({ uniforms: this.cu, vertexShader: CROWD_V, fragmentShader: CROWD_F, side: T3.DoubleSide });
      this.fans = [low, high].map((l, i) => { const g = new T3.InstancedBufferGeometry(); g.index = quad.index; g.setAttribute('position', quad.attributes.position); const seat = new Float32Array(l.length * 4), soul = new Float32Array(l.length * 4), shirt = new Float32Array(l.length * 3); l.forEach((p, k) => { seat.set(p, k * 4); soul.set([Math.floor(rnd() * 6), rnd(), rnd(), rnd()], k * 4); }); g.setAttribute('seat', new T3.InstancedBufferAttribute(seat, 4)); g.setAttribute('soul', new T3.InstancedBufferAttribute(soul, 4)); g.setAttribute('shirt', new T3.InstancedBufferAttribute(shirt, 3)); g.instanceCount = l.length; const m = new T3.Mesh(g, this.crowdMat); m.frustumCulled = false; m.matrixAutoUpdate = false; if (i || q.mirror < 0.4) m.layers.set(MAIN); this.scene.add(m); return m; });
      this.people = low.length + high.length;
      // private boxes behind the lower bowl: warm windows
      const win = []; for (let s = 2; s < AROUND; s += 4.1) win.push([s, 3.5, suite.y + 0.55, suite.y + 1.55, [0, 0, 1, 1]]); const wc = L.canvas(256, 64), w = wc.getContext('2d'), gr = w.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, '#3a2c1c'); gr.addColorStop(0.5, '#6b4e2c'); gr.addColorStop(1, '#20160d'); w.fillStyle = gr; w.fillRect(0, 0, 256, 64); w.fillStyle = '#120d09'; for (let i = 0; i < 7; i++) { const x = 12 + i * 36 + (i % 3) * 5; w.beginPath(); w.ellipse(x, 34, 6, 8, 0, 0, 7); w.fill(); w.fillRect(x - 9, 42, 18, 22); } w.fillStyle = '#ffdf9a'; for (let i = 0; i < 4; i++) w.fillRect(20 + i * 62, 5, 26, 4);
      this.add(posters(win, suite.d - 0.04), new T3.MeshBasicMaterial({ map: L.tex(wc, { color: true }), color: '#b9b0a4' }), true);
    }
    /** Seat the home crowd in its colours. */
    dress(match) {
      const h = F.TEAMS[match.club[0]].home, a = F.TEAMS[match.club[1]].away, r = F.stream(77), pal = [h.base, h.base, h.base, L.mix(h.trim, h.base, 0.35), L.mix(h.line, '#8d949c', 0.45), a.trim, '#1b1d21', '#2c3036', '#555960', '#6b6357', '#22304a', '#4a2323', '#a9aaa6'].map(c => new T3.Color(c));
      for (const m of this.fans) { const s = m.geometry.attributes.shirt; for (let i = 0; i < s.count; i++) { const q = r(), c = pal[q < 0.46 ? Math.floor(r() * 5) : q < 0.51 ? 5 : 6 + Math.floor(r() * 7)], k = r.range(0.7, 1.1); s.setXYZ(i, c.r * k, c.g * k, c.b * k); } s.needsUpdate = true; }
      this.cap = L.lum(h.base) < 0.06 ? L.mix(h.base, h.trim, 0.55) : h.base; this.boards.geometry.dispose(); this.boards.geometry = this.boardGeo(); this.home = h; this.away = a; this.match = match; this.lampCol = new T3.Color(h.trim); if (this.chairs) for (const c of this.chairs) if (c) c.material.color.set(L.mix(L.lum(h.base) > 0.35 ? h.trim : h.base, '#0a0c10', 0.45)); this.drawBanners(match);
    }

    // ---- benches, penalty boxes, the scorer ---------------------------------------------------------------------------------
    furniture() {
      const q = this.q;
      const dark = new T3.MeshStandardMaterial({ color: '#1c2026', roughness: 0.8, envMapIntensity: 0.6 }), wood = new T3.MeshStandardMaterial({ color: '#7d8790', roughness: 0.6 }), white = new T3.MeshStandardMaterial({ color: '#aeb6bd', roughness: 0.5 }), box = (x, y, z, w, h, d, m) => { const q = new T3.Mesh(new T3.BoxGeometry(w, h, d), m); q.position.set(x, y, z); q.updateMatrix(); q.matrixAutoUpdate = false; this.scene.add(q); return q; };
      const pane = (q.post ? new T3.MeshStandardMaterial({ color: '#04090b', roughness: 0.08, transparent: true, opacity: 0.06, envMapIntensity: this.q.post ? 0.12 : 0.06, depthWrite: false, side: T3.DoubleSide, blending: T3.CustomBlending, blendSrc: T3.OneFactor, blendDst: T3.OneMinusSrcAlphaFactor }) : new T3.MeshBasicMaterial({ color: '#8fa6b0', transparent: true, opacity: 0.045, depthWrite: false, side: T3.DoubleSide })), clear = (...a) => { const p = box(...a, pane); p.layers.set(MAIN); p.renderOrder = 6; };
      if (this.q.post) { const Q = F.Surface, size = this.q.tex > 1024 ? 1024 : 512; Q.lay(dark, 'rubber', { size }); Q.lay(wood, 'plastic', { size, deep: 0.7 }); Q.lay(white, 'plastic', { size, deep: 0.8 }); }
      for (const s of [-1, 1]) {
        box(s * 5.4, 0.12, -14.35, 8.6, 0.24, 2.6, dark); box(s * 5.4, 0.62, -14.02, 7.9, 0.06, 0.36, wood); box(s * 5.4, 0.42, -14.02, 7.6, 0.36, 0.08, dark); box(s * 5.4, 0.36, -15.05, 8.6, 0.24, 1.0, dark); box(s * 5.4, 0.85, -15.72, 8.7, 1.5, 0.10, white); box(s * 9.75, 0.53, -14.35, 0.06, 1.06, 2.6, white); box(s * 1.05, 0.53, -14.35, 0.06, 1.06, 2.6, white); clear(s * 9.75, 1.5, -14.35, 0.02, 0.86, 2.6); clear(s * 1.05, 1.5, -14.35, 0.02, 0.86, 2.6); clear(s * 5.4, 2.0, -15.72, 8.7, 0.8, 0.02);
        box(s * 3.3, 0.12, 13.95, 2.9, 0.24, 1.8, dark); box(s * 3.3, 0.60, 14.35, 2.5, 0.06, 0.36, wood); box(s * 4.85, 0.53, 13.95, 0.06, 1.06, 1.8, white); box(s * 1.75, 0.53, 13.95, 0.06, 1.06, 1.8, white); clear(s * 4.85, 1.5, 13.95, 0.02, 0.86, 1.8); clear(s * 1.75, 1.5, 13.95, 0.02, 0.86, 1.8);
      }
      box(0, 0.12, 13.95, 3.3, 0.24, 1.8, dark); box(0, 0.80, 13.45, 3.2, 0.06, 0.55, wood); box(0, 0.5, 13.72, 3.2, 0.7, 0.05, white);
      for (const x of [-0.9, 0, 0.9]) box(x, 0.98, 13.42, 0.36, 0.26, 0.03, dark);
      // red lamps on the glass behind each goal
      this.beacons = [1, -1].map(s => { const m = new T3.MeshStandardMaterial({ color: '#5a0a0c', emissive: '#ff1a12', emissiveIntensity: 0, roughness: 0.3 }), q = new T3.Mesh(new T3.CylinderGeometry(0.10, 0.12, 0.22, 16), m); q.position.set(s * (K.L + 0.12), K.glass(30) + 0.14, 0); q.updateMatrix(); q.matrixAutoUpdate = false; this.scene.add(q); return q; });
    }

    // ---- roof, lamps, banners --------------------------------------------------------------------------------------------------
    roof() {
      const steel = new T3.MeshStandardMaterial({ color: '#23282f', roughness: 0.7, metalness: 0.4, envMapIntensity: 0.5 }), glow = new T3.MeshBasicMaterial({ color: new T3.Color(7.5, 7.9, 8.4) }), box = new T3.BoxGeometry(1, 1, 1), beams = [], lamps = [], cans = [];
      for (let i = -5; i <= 5; i++) beams.push(o => { o.position.set(i * 7.4, 23.6, 0); o.scale.set(0.35, 0.5, 78); }); for (const z of [-26, -8.5, 8.5, 26]) beams.push(o => { o.position.set(0, 23.0, z); o.scale.set(92, 0.35, 0.35); });
      for (const z of [-8.5, 8.5]) for (let j = 0; j < 9; j++) for (const k of [-1.5, -0.5, 0.5, 1.5]) { lamps.push(o => { o.position.set(-26 + j * 6.5 + k * 1.05, 21.2, z); o.scale.set(0.86, 0.04, 1.35); }); cans.push(o => { o.position.set(-26 + j * 6.5 + k * 1.05, 21.45, z); o.scale.set(0.98, 0.42, 1.5); }); }
      if (this.q.post) { F.Surface.lay(steel, 'steel', { deep: 0.4 }); beams.length = 0; } // trusses stand in their place (js/build.js)
      if (beams.length) this.many(box, steel, beams); this.lamps = this.many(box, glow, lamps); this.many(box, steel, cans); this.glow = glow;
      this.banners = []; for (let i = 0; i < 6; i++) { const m = new T3.Mesh(new T3.PlaneGeometry(2.6, 4.2), new T3.MeshStandardMaterial({ roughness: 0.9, side: T3.DoubleSide, envMapIntensity: 0.7 })); if (this.q.post) F.Surface.lay(m.material, 'weave', { deep: 0.6 }); m.position.set(-20 + i * 8, 17.6, i % 2 ? -21 : 21); m.rotation.y = i % 2 ? 0 : Math.PI; this.scene.add(m); m.layers.set(MAIN); this.banners.push(m); }
    }
    drawBanners(match) {
      const T = F.TEAMS[match.club[0]], lines = [['FOUNDED', '1951'], ['CUP', 'WINNERS'], ['DIVISION', 'TITLE'], ['CUP', 'FINAL'], ['DIVISION', 'TITLE'], ['THE BARN', 'IS LOUD']];
      this.banners.forEach((m, i) => { const c = L.canvas(256, 416), g = c.getContext('2d'), k = T.home; g.fillStyle = k.base; g.fillRect(0, 0, 256, 416); g.strokeStyle = k.trim; g.lineWidth = 12; g.strokeRect(8, 8, 240, 400); L.crest(g, T.crest, k, 128, 138, 88); g.fillStyle = k.line; g.textAlign = 'center'; g.font = `700 56px ${L.FONT}`; g.fillText(lines[i][0], 128, 290); g.fillStyle = k.trim; g.font = `italic 800 72px ${L.FONT}`; g.fillText(lines[i][1], 128, 360); if (m.material.map) m.material.map.dispose(); m.material.map = L.tex(c, { color: true }); m.material.needsUpdate = true; });
    }

    // ---- scoreboard and the ribbon of light ----------------------------------------------------------------------------------------
    screens() {
      this.sc = L.canvas(1024, 512); this.st = L.tex(this.sc, { color: true }); this.st.generateMipmaps = false; this.st.minFilter = T3.LinearFilter; const face = new T3.MeshBasicMaterial({ map: this.st, color: new T3.Color(1.5, 1.5, 1.5) }), g = new T3.Group(), body = new T3.MeshStandardMaterial({ color: '#14171c', roughness: 0.6 });
      const cube = new T3.Mesh(new T3.BoxGeometry(8.6, 4.6, 6.6), body); g.add(cube); for (const [x, z, a, w] of [[0, 3.36, 0, 8.2], [0, -3.36, Math.PI, 8.2], [4.36, 0, Math.PI / 2, 6.2], [-4.36, 0, -Math.PI / 2, 6.2]]) { const m = new T3.Mesh(new T3.PlaneGeometry(w, 4.1), face); m.position.set(x, 0, z); m.rotation.y = a; g.add(m); } g.position.set(0, 17.2, 0); g.traverse(o => { if (o.isMesh) o.updateMatrix(); }); this.scene.add(g); this.cube = g;
      this.rc = L.canvas(2048, 64); this.rt = L.tex(this.rc, { color: true, repeat: true }); const { d, y } = this.ribbonAt, l = [], laps = 6; for (let i = 0; i < 48; i++) l.push([AROUND * (i + 0.5) / 48, AROUND / 48 + 0.02, y, y + 0.72, [1 - (i + 1) / 48 * laps, 0, laps / 48, 1]]);
      this.ribbon = this.add(posters(l, d), new T3.MeshBasicMaterial({ map: this.rt, color: new T3.Color(1.15, 1.15, 1.15) }), true); this.clockT = 9;
    }
    drawScreens(match) {
      const g = this.sc.getContext('2d'), R = match.rules, [h, a] = match.club.map(c => F.TEAMS[c]), W = 1024, big = this.message && this.message.until > this.t ? this.message : null; g.fillStyle = '#05070b'; g.fillRect(0, 0, W, 512); g.textBaseline = 'middle';
      if (big) { g.fillStyle = big.back; g.fillRect(0, 0, W, 512); g.globalAlpha = 0.25; L.crest(g, big.crest, big.kit, 512, 256, 330); g.globalAlpha = 1; g.textAlign = 'center'; g.fillStyle = big.front; g.font = `italic 800 ${big.text.length > 7 ? 190 : 260}px ${L.FONT}`; g.fillText(big.text, 512, 225 + 8 * Math.sin(this.t * 9), 980); g.font = `700 74px ${L.FONT}`; g.fillText(big.sub || '', 512, 420, 960); this.st.needsUpdate = true; return; }
      [[h, 0, h.home], [a, 1, a.away]].forEach(([T, i, k]) => { const x = i ? 768 : 256; g.fillStyle = L.lum(k.base) > 0.5 ? k.trim : k.base; g.fillRect(i ? 520 : 8, 8, 496, 300); L.crest(g, T.crest, k, i ? 900 : 124, 122, 92); g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = `700 190px ${L.FONT}`; g.fillText(String(R.score[i]), i ? 660 : 364, 132); g.font = `700 52px ${L.FONT}`; g.fillText(T.name.toUpperCase(), x, 268, 470); });
      g.fillStyle = '#ffd45e'; g.font = `700 150px ${L.FONT}`; g.textAlign = 'center'; g.fillText(F.clockText(R.clock), 512, 400); g.fillStyle = '#c9d3dc'; g.font = `700 44px ${L.FONT}`; g.fillText(`PERIOD ${Math.min(R.period, 4)}`, 160, 366); g.fillText(`SHOTS ${match.stats[0].shots} : ${match.stats[1].shots}`, 860, 366); g.font = `500 38px ${L.FONT}`; g.fillText('FULL STRENGTH HOCKEY', 160, 440, 290); g.fillText(match.arena || '', 860, 440, 290); this.st.needsUpdate = true;
      const r = this.rc.getContext('2d'); r.fillStyle = '#04060c'; r.fillRect(0, 0, 2048, 64); r.textBaseline = 'middle'; r.font = `700 50px ${L.FONT}`; r.textAlign = 'left'; const parts = [[h.name.toUpperCase(), h.home.trim], ['VELKOR', '#ffffff'], [`${R.score[0]} - ${R.score[1]}`, '#ffd45e'], ['BRIGHTWATER', '#9be0ee'], ['MAKE SOME NOISE', '#ffffff'], ['OSTWIN RAIL', '#ff8d80']]; let x = 20; for (const [t, c] of parts) { r.fillStyle = c; r.fillText(t, x, 34, 330); x += 345; } this.rt.needsUpdate = true;
    }
    /** Words across the big screen for a while. */
    announce(text, sub, team) { const m = this.match, T = F.TEAMS[m.club[team]], k = team ? T.away : T.home; this.message = { text, sub, until: this.t + 6, back: L.lum(k.base) > 0.5 ? k.trim : k.base, front: '#ffffff', crest: T.crest, kit: k }; this.clockT = 9; }

    /** hum 0..1 follows the play; cheer and groan come from what happened. */
    update(match, puck, nets, dt) {
      this.t += dt; const u = this.cu, m = this.mood; if (this.high && this.eye) this.high.visible = Math.abs(this.eye.x) < 30.4 && Math.abs(this.eye.z) < 13; // a camera behind the glass looks through a hole in the netting
      u.uTime.value = this.t; u.uPuck.value.set(puck[0], puck[1], puck[2]);
      m.cheer = Math.max(0, m.cheer - dt * 0.16); m.groan = Math.max(0, m.groan - dt * 0.5); u.uMood.value.set(m.hum, Math.min(1, m.cheer), m.groan, 0);
      this.show = Math.max(0, this.show - dt); const beat = this.show > 0 ? 0.5 + 0.5 * Math.sin(this.t * 14) : 0; if (this.lampCol) u.uShow.value.copy(this.lampCol).multiplyScalar(0.55 * beat * Math.min(1, this.show));
      for (let i = 0; i < 2; i++) { this.lamp[i] = Math.max(0, this.lamp[i] - dt); this.beacons[i].material.emissiveIntensity = this.lamp[i] > 0 ? 9 * (0.55 + 0.45 * Math.sin(this.t * 22)) * Math.min(1, this.lamp[i] * 2) : 0; const n = 4 - i * 4; this.nets[i].update(nets[n], nets[n + 1], nets[n + 2], dt); }
      this.rt.offset.x = (this.t * 0.012) % 1; this.clockT += dt; if (match && this.clockT > (this.message && this.message.until > this.t ? 0.12 : 0.25)) { this.clockT = 0; this.drawScreens(match); }
    }
  };
})(globalThis.FSH);
