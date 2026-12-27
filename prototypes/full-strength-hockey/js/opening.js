// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
'use strict';
// Before the first face-off: the arena from outside with its city, the home side coming out of the
// gate, both clubs circling, a few warm-up shots (played by the real rules of the puck and the real
// goalie, a moment earlier, and shown as film), and the goalie getting loose. Any key goes to the game.
(function (F) {
  const T3 = globalThis.THREE, { M, V, R, S, B, tune } = F, K = F.RINK, L = F.Look, H = Math.hypot, GX = -15.5, GZ = -12.75;
  const SHOTS = [['city', 6.6], ['door', 5.2], ['gate', 7.4], ['lap', 5.0], ['shots', 0], ['stretch', 4.2], ['reflex', 6.2]];

  /** A way over the ice through some points, walked at even speed: place, heading and bend at any distance. */
  function way(pts, closed) {
    const P = []; const n = pts.length, at = i => pts[closed ? (i + n) % n : M.clamp(i, 0, n - 1)];
    for (let i = 0; i < (closed ? n : n - 1); i++) for (let k = 0; k < 14; k++) { const t = k / 14, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; P.push([0, 1].map(q => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t))); }
    const D = [0]; for (let i = 1; i < P.length; i++) D.push(D[i - 1] + H(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); const len = D[D.length - 1] + (closed ? H(P[0][0] - P[P.length - 1][0], P[0][1] - P[P.length - 1][1]) : 0);
    const spot = s => { s = closed ? ((s % len) + len) % len : M.clamp(s, 0, len); let a = 0, b = D.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (D[m] <= s) a = m; else b = m; } if (closed && s > D[D.length - 1]) { const t = (s - D[D.length - 1]) / (len - D[D.length - 1]), e = P[P.length - 1]; return [M.lerp(e[0], P[0][0], t), M.lerp(e[1], P[0][1], t)]; } const t = (s - D[a]) / (D[b] - D[a] || 1); return [M.lerp(P[a][0], P[b][0], t), M.lerp(P[a][1], P[b][1], t)]; };
    return { len, at(s) { const p = spot(s), a = spot(s - 0.35), b = spot(s + 0.35), h = Math.atan2(b[0] - a[0], b[1] - a[1]), a2 = spot(s - 1.0), b2 = spot(s + 1.0), bend = M.wrap(Math.atan2(b2[0] - p[0], b2[1] - p[1]) - Math.atan2(p[0] - a2[0], p[1] - a2[1])); return { x: p[0], z: p[1], h, bend }; } };
  }

  F.way = way;
  F.Opening = class {
    constructor(o) { // { view, W, cams, snd, seed, box }
      Object.assign(this, o); const { W } = this; this.t = 0; this.k = 0; this.at = 0; this.done = false; this.home = F.TEAMS[W.club[0]]; this.r = F.stream(o.seed * 7 + 3);
      this.city = new F.City(this.view.scene, o.seed * 3 + W.club[0], this.view.level !== 'low'); this.city.dress(this.home, W.arena); this.gate = this.build(); this.film = []; this.reel();
      const ring = (x, dir) => way([0, 1, 2, 3, 4, 5, 6, 7].map(i => { const a = -Math.PI / 2 + dir * i * Math.PI / 4; return [x + Math.cos(a) * 9.4, Math.sin(a) * 8.6]; }), true);
      this.line = way([[GX, GZ - 6], [GX, GZ - 2], [GX, -9.5], [GX + 0.6, -5.5], [GX + 3.6, -2.2], [GX + 7.8, -2.6], [GX + 11, -6.0], [GX + 14, -8.4], [GX + 20, -8.8], [GX + 28, -6]]); this.rings = [ring(-14.5, 1), ring(14.5, -1)];
      this.caption(this.home.city, W.arena);
    }
    /** The warm-up shots: a shootout that nobody counts, played ahead a little in every frame of the city. */
    reel() {
      const W = this.W, m = (this.warm = new F.Match({ clubs: W.club, minutes: 5, playoff: false, seed: this.seed + 11, users: [], mode: 'shootout', goalies: [0, 0], injuries: false })); this.roll = new F.Film(); this.want = 3; this.was = '';
      for (const g of W.goalies) if (g) g.loose = 0; m.step(1 / 60); this.roll.shoot(m, 1 / 60);
    }
    develop(steps) {
      const m = this.warm; for (let i = 0; i < steps && this.film.length < this.want; i++) {
        m.wait = false; m.step(1 / 60); this.roll.shoot(m, 1 / 60); m.fx.length = 0; if (m.phase === 'final') { this.want = this.film.length; break; }
        if (m.phase === 'after' && this.was !== 'after') this.over = m.t; if (m.phase === 'after' && this.over && m.t - this.over > 0.75) { this.over = 0; const f = this.roll, n = Math.min(f.count - 1, 165), cut = f.now.cut, l = []; for (let a = n; a >= 0; a--) { const q = f.ago(a); if (q.cut === cut) l.push({ n: q.n, t: q.t, cut: 1, key: q.key.slice(), kind: q.kind.slice(), who: q.who.slice(), data: q.data.slice(), puck: q.puck.slice(), nets: q.nets.slice() }); } if (l.length > 90) this.film.push({ l, side: Math.sign(l[l.length - 1].puck[0]) || 1, shooter: m.shooter }); }
        if (m.phase === 'break' && m.phaseT > 0.4) m.next(); this.was = m.phase;
      }
    }
    /** What stands where the players come out: a lit frame in the club's colours, black cloth behind it, and cold smoke. */
    build() {
      const k = this.home.home, g = new T3.Group(), lum = L.lum, b = lum(k.trim) > lum(k.base) ? k.trim : k.base, glow = new T3.Color(b), own = []; const put = (geo, mat, x = 0, y = 0, z = 0) => { const m = new T3.Mesh(geo, mat); m.position.set(x, y, z); m.layers.set(F.LAYER.MAIN); g.add(m); own.push(geo, mat); return m; };
      const dark = new T3.MeshStandardMaterial({ color: '#0b0c10', roughness: 0.55, metalness: 0.4 }), lamp = new T3.MeshBasicMaterial({ color: glow.clone().multiplyScalar(3.2) }), cloth = new T3.MeshStandardMaterial({ color: '#050607', roughness: 1, side: T3.DoubleSide });
      for (const s of [-1, 1]) { put(new T3.BoxGeometry(0.62, 3.5, 0.62), dark, s * 1.95, 1.75, 0.2); put(new T3.BoxGeometry(0.10, 3.3, 0.04), lamp, s * 1.95, 1.75, 0.53); put(new T3.BoxGeometry(0.04, 3.3, 0.10), lamp, s * 1.62, 1.75, 0.2); for (let i = 0; i < 6; i++) put(new T3.BoxGeometry(0.44, 0.03, 0.03), lamp, s * 1.95, 0.4 + i * 0.55, 0.53); put(new T3.PlaneGeometry(2.2, 3.4), cloth, s * 1.64, 1.7, -0.9).rotation.y = Math.PI / 2; }
      put(new T3.BoxGeometry(4.52, 0.95, 0.62), dark, 0, 3.9, 0.2); put(new T3.BoxGeometry(4.3, 0.06, 0.04), lamp, 0, 3.5, 0.53); put(new T3.BoxGeometry(4.3, 0.06, 0.04), lamp, 0, 4.32, 0.53); this.hall = new T3.ShaderMaterial({ uniforms: { uB: { value: glow }, uT: { value: 0 } }, vertexShader: 'varying vec3 vP; varying vec3 vE; void main(){ vP = position + vec3(0., 1.75, 0.); vE = (inverse(modelMatrix)*vec4(cameraPosition, 1.)).xyz + vec3(0., 1.75, 0.); gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }', // a passage behind the doorway, drawn on one flat sheet: the eye's ray is followed to the wall it would meet
        fragmentShader: 'varying vec3 vP, vE; uniform vec3 uB; uniform float uT; void main(){ vec3 d = normalize(vP - vE), a = vec3(d.x > 0. ? 1.6 : -1.6, d.y > 0. ? 3.4 : 0., -11.), t = (a - vP)/d; float k = min(t.x, min(t.y, t.z)); vec3 h = vP + d*k; vec3 c; float z = -h.z; if (k == t.z) c = vec3(1.5, 1.6, 1.7); else if (k == t.x) { c = vec3(.035, .040, .050); float s = smoothstep(.05, .02, abs(h.y - 1.15)) + smoothstep(.05, .02, abs(h.y - 2.55)); c += uB*1.6*s; } else if (h.y < 1.) { c = vec3(.020) + vec3(.5, .55, .6)*exp(-abs(h.x)*1.6)*.12*z/4.; } else { c = vec3(.02); float s = step(.72, fract(z*.42 + .3))*smoothstep(.55, .45, abs(h.x)); c += vec3(1.7, 1.8, 1.9)*s; } float f = 1. - exp(-k*.13); f *= .75 + .25*sin(h.x*1.7 + h.y*2.1 + uT*.6); gl_FragColor = vec4(mix(c, mix(vec3(.42, .47, .54), uB*.6, .25), f), 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }' }); put(new T3.PlaneGeometry(3.3, 3.5), this.hall, 0, 1.75, -0.42);
      { const c = L.canvas(1024, 224), q = c.getContext('2d'); L.crest(q, this.home.crest, k, 118, 112, 98); q.fillStyle = '#f4f6f8'; q.font = `700 128px ${L.FONT}`; q.textBaseline = 'middle'; const t = this.home.name.toUpperCase(), w = q.measureText(t).width, f = Math.min(1, 760 / w); q.translate(240, 120); q.scale(f, 1); q.fillText(t, 0, 0); const x = new T3.CanvasTexture(c); x.colorSpace = T3.SRGBColorSpace; own.push(x); put(new T3.PlaneGeometry(3.6, 0.787), new T3.MeshBasicMaterial({ map: x, transparent: true, color: '#d8dde2' }), 0, 3.91, 0.525); }
      const smoke = new T3.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: { value: 0 }, uB: { value: glow } }, vertexShader: 'attribute vec4 aS; varying vec2 vQ; varying float vA, vS; uniform float uT; void main(){ float a = fract(uT*(.16 + .10*aS.w) + aS.z); vec3 c = vec3(aS.x*(1. + a*1.3), .15 + a*(1.2 + aS.w), .1 + a*3.4 + aS.y); vec4 v = modelViewMatrix*vec4(c, 1.); float r = .55 + 1.5*a; v.xy += position.xy*r; vQ = position.xy; vS = aS.z*9.; vA = smoothstep(0., .12, a)*pow(1. - a, 1.6); gl_Position = projectionMatrix*v; }', fragmentShader: 'varying vec2 vQ; varying float vA, vS; uniform float uT; uniform vec3 uB; float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1)))*45758.5); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f *= f*(3. - 2.*f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + 1.), f.x), f.y); } void main(){ float r = length(vQ), m = n(vQ*1.6 + vS + uT*.2)*.6 + n(vQ*3.7 - uT*.3 + vS)*.4; float a = vA*smoothstep(1., .15, r + (m - .5)*.8)*.34; gl_FragColor = vec4(mix(vec3(.75, .80, .86), uB*1.3, .35)*(.5 + .6*m), a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }' });
      const pg = new T3.InstancedBufferGeometry(), pl = new T3.PlaneGeometry(2, 2); pg.index = pl.index; pg.setAttribute('position', pl.attributes.position); const a = []; for (let i = 0; i < 26; i++) a.push((i % 2 ? 1 : -1) * (0.7 + this.r() * 0.9), -0.5 + this.r() * 0.6, this.r(), this.r()); pg.setAttribute('aS', new T3.InstancedBufferAttribute(new Float32Array(a), 4)); const p = put(pg, smoke); p.frustumCulled = false; p.renderOrder = 6; this.smoke = smoke;
      g.position.set(GX, 0, GZ + 0.35); g.visible = false; this.view.scene.add(g); g.userData.own = own; return g;
    }
    caption(a, b) { const e = document.getElementById('caption'); if (!e) return; if (!a) { e.classList.remove('on'); return; } e.innerHTML = `<b>${F.esc(b)}</b><span>${F.esc(a)}</span>`; e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); }

    /** One skater of a line on a way: s metres along it, at speed v. */
    runner(info, team, w, s, v, o = {}) {
      const p = w.at(s), ph = (s / (v * 0.92) + (info.num * 0.37)) % 1, bend = M.clamp(p.bend, -0.5, 0.5), sp = { speed: v, ax: v * v * bend * 0.9, az: 0, phase: ph, drive: o.glide ? 0.15 : 0.75, cross: Math.abs(bend) > 0.13 ? Math.sign(bend) * 0.8 : 0, crouch: 0.02, look: { yaw: o.yaw === undefined ? 0.35 * Math.sin(info.num + this.t * 0.7) : o.yaw, pitch: 0.02 }, face: [0, 0, 0.10 + 0.08 * Math.sin(this.t * 4 + info.num), 0.12, 0, 0.2, 0] };
      const q = F.standIn(info, team, p.x, p.z, p.h, sp); q.speed = v; return q;
    }
    keeper(g, x, z, h, T, dt, v = 0) { // his joints chase a pose the way they do in a match
      const q = 1 / 60, e = 1 - Math.exp(-34 * q), n = M.clamp(Math.round((this.t - (this.posed === undefined ? this.t : this.posed)) / q), 1, 90); this.posed = this.t; if (!g.sv) g.sv = new Float64Array(S.N); for (let k = 0; k < n; k++) for (let i = 0; i < S.N; i++) { const w = M.clamp((T[i] - g.s[i]) * 13, -7.5, 7.5); g.sv[i] += (w - g.sv[i]) * e; g.s[i] += g.sv[i] * q; }
      g.x = x; g.z = z; g.h = h; g.vx = g.vz = 0; F.goaliePose(g, dt); return { key: g.key, x, z, h, size: 1, kind: 1, root: { p: [x, 0, z], f: R.ry(h) }, look: { yaw: M.wrap(g.head.yaw - h), pitch: g.head.pitch }, bones: g.bones, stick: g.stick, eye: [0, 0], face: [0, 0, 0.06, 0, 0, 0.3, 0], speed: v };
    }

    step(dt) {
      if (this.done) return; this.t += dt; this.at += dt; if (this.k < 4) this.develop(this.k < 2 ? 5 : 3); this.sway = dt; const [name, len] = SHOTS[this.k], long = name === 'shots' ? this.film.reduce((s, f) => s + f.l.length / 60 / 0.92, 0) : len;
      if (this.at >= long) this.next();
    }
    next() {
      this.k++; this.at = 0; if (this.k >= SHOTS.length) { this.k = SHOTS.length - 1; this.done = true; return; } const n = SHOTS[this.k][0], A = this.view.arena, T = this.home, W = this.W; this.view.fade = n === 'door' || n === 'reflex' ? 0.55 : 1; if (this.cams) this.cams.cut = true; this.pose = null;
      if (n === 'gate') { A.mood.cheer = 1; A.show = 14; this.caption('Home of the ' + T.name, W.arena); this.snd.cheer && this.snd.cheer(1); } else if (n === 'lap') { A.mood.cheer = 0.25; this.caption(`${T.name} and ${F.TEAMS[W.club[1]].name}`, 'Warm-up'); } else if (n === 'stretch') { A.mood.cheer = 0; const g = W.keepers ? W.keepers[0][W.net[0]] : W.goalies[0]; this.caption(`${T.city} ${T.name}`, `${g.info ? g.info.num : g.num || ''} ${(g.info || g).last || ''}`.trim()); } else if (n === 'door' || n === 'reflex' || n === 'shots') this.caption(null);
      if (n === 'shots' && !this.film.length) this.next();
    }

    draw(dt) {
      const { view, cams } = this, cam = view.camera, name = SHOTS[this.k][0], u = this.at / (SHOTS[this.k][1] || 1), e = M.ease(M.sat(u)), out = name === 'city' || name === 'door', o = { halo: false, focus: 0, men: null }, F0 = view.last || EMPTY; let A = F0, Bf = F0, Q = 1; view.fade = Math.max(0, view.fade - dt * 2.2); view.lens = 1; view.wide = true;
      this.city.group.visible = out; this.gate.visible = name === 'gate' || name === 'lap'; this.smoke.uniforms.uT.value = this.hall.uniforms.uT.value = this.t; view.dim = out ? 0.84 : name === 'gate' ? M.lerp(0.62, 0.9, e) : name === 'lap' ? 0.92 : 1; const W = this.W, look = (p, at, fov) => { cam.fov = fov * M.clamp(1.6 / (view.w / view.h), 1, 1.7); cam.up.set(0, 1, 0); cam.position.set(...p); cam.lookAt(...at); };
      if (out) {
        const Y = F.CITY_Y; if (name === 'city') { const a = M.lerp(0.62, 0.12, e), d = M.lerp(560, 330, e); look([Math.sin(a) * d, Y + M.lerp(215, 118, e), Math.cos(a) * d], [M.lerp(30, 0, e), Y + M.lerp(60, 30, e), M.lerp(-60, -6, e)], 38); } else look([M.lerp(-46, -5, e), Y + M.lerp(24, 4.6, e), M.lerp(196, 118, e)], [M.lerp(-6, 0, e), Y + M.lerp(17, 14.5, e), 40], M.lerp(46, 40, e));
        o.city = true; o.men = []; this.city.update(dt, new T3.Vector3(cam.position.x, cam.position.y - Y, cam.position.z), view.H);
      } else if (name === 'gate') {
        const T = this.home, men = [], g = this.goalieOf(0), go = this.at * 4.3 + 3.2, all = [...T.F.flat(), ...T.D.flat()]; const pg = this.line.at(go); { const Tm = F.spec(Object.assign({}, {})); Tm.set(F.SAVES.tall); const w = Math.sin(this.at * 7.2); Tm[S.AL + 2] += w * 0.16; Tm[S.AR + 2] -= w * 0.16; Tm[S.AL] += Math.max(0, -w) * 0.10; Tm[S.AR] -= Math.max(0, w) * 0.10; Tm[S.CP] += 0.12; if (!this.pose) { this.pose = 1; g.s.set(Tm); g.sv && g.sv.fill(0); } g.head.yaw = pg.h + 0.2 * Math.sin(this.at); g.head.pitch = 0.02; men.push(this.keeper(g, pg.x, pg.z, pg.h, Tm, dt || 1 / 60, 4.3)); }
        for (let i = 0; i < Math.min(16, all.length); i++) { const s = go - 2.9 - i * 1.72 + 0.22 * Math.sin(i * 2.1); if (s > 0.6 && s < this.line.len - 1) men.push(this.runner(all[(i * 5 + 1) % all.length], 0, this.line, s, 4.3)); } o.men = men;
        look([GX + M.lerp(5.4, 4.2, e), M.lerp(0.55, 1.35, e), M.lerp(-3.4, -5.4, e)], [GX + M.lerp(0.2, 0.9, e), M.lerp(1.55, 1.15, e), -11.2], M.lerp(40, 34, e)); o.focus = M.lerp(8.2, 6.6, e); o.blur = 2.4;
      } else if (name === 'lap') {
        const men = []; [0, 1].forEach(t => { const T = F.TEAMS[W.club[t]], all = [...T.F.flat(), ...T.D.flat()], w = this.rings[t]; for (let i = 0; i < 11; i++) men.push(this.runner(all[i], t, w, this.at * 6.4 + i * w.len / 11 + 0.7 * Math.sin(i * 1.7) + 6, 6.4, { glide: (i + Math.floor(this.at * 0.6)) % 5 === 0 })); }); o.men = men;
        look([M.lerp(-27, -21, e), M.lerp(1.5, 2.6, e), M.lerp(10.6, 11.2, e)], [M.lerp(-13, -9, e), 1.0, M.lerp(-1, -3, e)], 46); o.focus = 0;
      } else if (name === 'shots') {
        let a = this.at * 60 * 0.92, n = 0; while (n < this.film.length - 1 && a >= this.film[n].l.length) { a -= this.film[n].l.length; n++; } const f = this.film[n]; if (f) { if (this.reeling !== n) { this.reeling = n; view.fade = 0.6; view.arena.nets.forEach(q => q.reset()); if (f.shooter) this.caption(F.TEAMS[W.club[f.shooter.team]].name, `${f.shooter.info.num} ${f.shooter.info.last}`); }
          const i = Math.min(f.l.length - 2, Math.floor(a)); A = f.l[i]; Bf = f.l[i + 1]; Q = M.sat(a - i); const p = [0, 1, 2].map(c => M.lerp(A.puck[c], Bf.puck[c], Q)), s = f.side, z = M.lerp(0, p[2], 0.6); o.focus = 0; o.bench = true;
          if (n % 3 === 0) look([s * 21.5, 1.15, -9.8 + a * 0.004], [M.lerp(s * 25.2, p[0], 0.35), 0.75, z], 34); else if (n % 3 === 1) { look([s * 29.6, 2.3, 1.1], [M.lerp(s * 22, p[0], 0.35), 0.6, z], 48); } else look([p[0] - s * 7.5, 2.1, p[2] + 2.2], [s * 25.6, 0.6, z * 0.5], 40);
          o.extra = this.others(f, s); }
      } else {
        const g = this.goalieOf(0), t = this.at, x = -24.6, h = Math.PI / 2, T = new Float64Array(S.N); let px = x, pz = 0, puck = null; const mv = F.SAVES;
        if (name === 'stretch') { const side = Math.floor(t / 2.1) % 2, q = Math.sin(t * 3.2) * 0.5 + 0.5, m = side ? mv.splitR : mv.splitL; T.set(m); T[S.P + 1] -= 0.03 * q; T[S.CR] += (side ? 1 : -1) * 0.22 * q; T[S.CP] += 0.18 * q; if (!this.pose) { this.pose = 1; g.s.set(mv.butterfly); g.sv && g.sv.fill(0); } g.head.yaw = h + 0.35 * Math.sin(t * 0.8); g.head.pitch = 0.12; look([x + M.lerp(4.3, 3.7, e), 0.62, M.lerp(2.3, 1.2, e)], [x + 0.1, 0.72, 0], 36); o.focus = 4; } else {
          // side to side across the crease, then glove, blocker, pad: a puck for each
          const beat = [[0.0, 'stance', 0], [0.35, 'stance', 0.75], [1.15, 'stance', -0.75], [2.0, 'stance', 0], [2.35, 'glove', 0], [3.05, 'stance', 0], [3.45, 'blocker', 0], [4.10, 'stance', 0], [4.45, 'kickL', 0.05], [5.25, 'kneel', 0], [5.65, 'stance', 0]]; let b = beat[0], n = beat[1]; for (let i = 0; i < beat.length; i++) if (t >= beat[i][0]) { b = beat[i]; n = beat[i + 1] || [99, b[1], b[2]]; } if (!this.pose) { this.pose = 1; this.gz = 0; g.s.set(mv.stance); g.sv && g.sv.fill(0); }
          const m = b[1] === 'glove' || b[1] === 'blocker' ? 'stance' : b[1]; T.set(mv[m]); this.gz = M.toward(this.gz, b[2], 2.3 * dt); const d = M.clamp((b[2] - this.gz) * 3, -1, 1); if (m === 'stance') { const l = d > 0 ? 1 : 0; T[l ? S.AL : S.AR] += 0.10 * d; T[l ? S.AR : S.AL] -= 0.22 * d; T[S.HR] -= 0.10 * d; }
          if (b[1] === 'glove') { T[S.HL] = 0.66; T[S.HL + 1] = 1.16; T[S.HL + 2] = 0.36; T[S.CR] -= 0.10; } if (b[1] === 'blocker') { T[S.HRT] = -0.60; T[S.HRT + 1] = 1.00; T[S.HRT + 2] = 0.40; T[S.CR] += 0.10; } pz = -this.gz;
          const to = { glove: [0.45, 1.10, -0.68], blocker: [0.52, 0.94, 0.66], kickL: [0.36, 0.14, -0.95] }; for (const [q, w] of beat) if (to[w]) { const c = to[w], k = (t - q - 0.13) / 0.30; if (k > -1.6 && k < 2.2) { const from = [x + 13, 0.03, w === 'blocker' ? -2 : 1.5], hit = [x + c[0], c[1], c[2]]; puck = k < 0 ? null : k < 1 ? V.lerp(from, hit, k) : w === 'glove' ? null : V.add(hit, [(k - 1) * 1.6, w === 'kickL' ? 0.02 : -0.4 * (k - 1), (k - 1) * (w === 'kickL' ? -3 : 3)]); if (puck) puck[1] = Math.max(0.0, puck[1]); } }
          g.head.yaw = h + (puck ? M.clamp(Math.atan2(puck[0] - x, puck[2] - pz) - h, -0.6, 0.6) : 0); g.head.pitch = puck ? 0.10 : 0.02; look([x + M.lerp(5.6, 4.8, e), 1.15, M.lerp(-2.4, -0.6, e)], [x, 0.86, M.lerp(-0.1, 0.05, e)], 33); o.focus = 5.4;
        }
        o.men = [this.keeper(g, px, pz, h, T, dt || 1 / 60)]; if (puck) o.puck = puck;
      }
      if (!out) { cam.near = 0.12; } cam.updateProjectionMatrix(); cam.updateMatrixWorld(); view.draw(A, Bf, Q, dt, o); view.last = F0 === EMPTY ? null : F0;
    }
    /** Team-mates who wait their turn along the blue line while one man shoots. */
    others(f, s) { const t = f.shooter ? f.shooter.team : 0, T = F.TEAMS[this.W.club[t]], all = [...T.F.flat(), ...T.D.flat()].filter(p => !f.shooter || p !== f.shooter.info), out = []; for (let i = 0; i < 6; i++) { const x = s * (7.2 + 0.5 * Math.sin(i * 2.3)), z = (i < 3 ? -1 : 1) * (4.6 + (i % 3) * 1.9), sw = 0.05 * Math.sin(this.t * 1.3 + i); out.push(F.standIn(all[(i * 3 + 2) % all.length], t, x + sw, z, s * Math.PI / 2 - (z * 0.03) * s, { crouch: 0.05 + 0.03 * Math.sin(this.t * 0.9 + i * 2), look: { yaw: 0.2 * Math.sin(i + this.t * 0.6), pitch: 0.05 } })); } return out; }
    goalieOf(t) { const W = this.warm; return W.keepers[t][W.net[t]]; }
    close() { this.caption(null); this.city.dispose(); this.view.scene.remove(this.gate); for (const o of this.gate.userData.own) o.dispose(); this.view.dim = 1; this.view.arena.show = 0; this.view.arena.nets.forEach(n => n.reset()); this.view.camera.far = 160; }
  };
  const EMPTY = { cut: 0, n: 0, puck: [0, 0, 0, 0, 0, 1, 0], nets: new Float64Array(8), kind: [], key: [], data: [], who: [] };
})(globalThis.FSH);
