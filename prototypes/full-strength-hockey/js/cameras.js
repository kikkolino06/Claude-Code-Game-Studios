// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
'use strict';
// Where you watch from: the broadcast camera, end to end behind your team, over the shoulder and
// from inside the helmet; close-ups between plays, replay angles, and the title's slow shots.
(function (F) {
  const T3 = globalThis.THREE, { M, tune } = F, K = F.RINK, B = F.B, H = Math.hypot;
  const VIEWS = (F.VIEWS = [['side', 'Broadcast'], ['end', 'End to end'], ['chase', 'Over the shoulder'], ['eyes', 'Helmet']]);

  F.Cameras = class {
    constructor(camera) { this.cam = camera; this.mode = 'side'; this.p = new T3.Vector3(0, 12, 29); this.at = new T3.Vector3(); this.fov = 28; this.fx = 0; this.fz = 0; this.yaw = 0; this.kick = 0; this.t = 0; this.cut = true; this.hide = 0; this.focus = 0; this.up = new T3.Vector3(0, 1, 0); this.r = F.stream(5); }
    get name() { return VIEWS.find(v => v[0] === this.mode)[1]; }
    next() { this.mode = VIEWS[(VIEWS.findIndex(v => v[0] === this.mode) + 1) % VIEWS.length][0]; this.cut = true; }
    /** Go to a place at once or glide there: k is how fast. */
    go(p, at, fov, k, dt) {
      const j = this.cut || !k; if (j) { this.p.set(...p); this.at.set(...at); this.fov = fov; } else { const q = 1 - Math.exp(-k * dt); this.p.lerp(V1.set(...p), q); this.at.lerp(V1.set(...at), q); this.fov += (fov - this.fov) * q; }
      this.cut = false;
    }
    /** Turn what was decided into the camera itself, with the shake of a hit or a goal. */
    apply(dt) {
      this.t += dt; this.kick = Math.max(0, this.kick - dt * 2.2); const c = this.cam, k = this.kick * this.kick * 0.10; c.up.copy(this.up);
      c.position.copy(this.p); if (k) c.position.add(V1.set(Math.sin(this.t * 71) * k, Math.sin(this.t * 83 + 1) * k, 0)); c.lookAt(this.at); const n = this.hide ? 0.34 : 0.12; if (c.fov !== this.fov || c.near !== n) { c.fov = this.fov; c.near = n; c.updateProjectionMatrix(); } c.updateMatrixWorld();
    }
    /** The way "up" on the stick points on the ice, as an angle. */
    get heading() { const d = V1.copy(this.at).sub(this.p); return this.mode === 'side' || this.shot ? Math.PI : Math.atan2(d.x, d.z); }

    /** s: puck [x,y,z,vx,vz], who: the drawn figure of the person's skater (F.between), dir, attack: his team has the puck, pointer [-1..1, -1..1], wide: a penalty shot */
    play(s, dt) {
      this.hide = 0; this.focus = 0; this.up.set(0, 1, 0); const [px, , pz] = s.puck, who = s.who; let m = this.mode; if (s.wide) m = 'end'; if ((m === 'chase' || m === 'eyes') && !who) m = 'end';
      this.shot = m === 'side'; const near = Math.max(0, pz - 4) / 9;
      if (m === 'side') {
        const tx = M.clamp(px + M.clamp(s.puck[3] * 0.38, -4.5, 4.5), -21, 21); this.fx = this.cut ? tx : M.damp(this.fx, tx, tune.camLag, dt); this.fz = this.cut ? pz : M.damp(this.fz, pz, 1.6, dt);
        const z = tune.camZoom * (s.dead ? 0.94 : 1); this.go([this.fx * 0.66, tune.camHeight, tune.camBack], [this.fx, 0, -1.1 + M.clamp(this.fz * 0.20, -1.4, 1.2) + 0.5 * near], z, 0, dt); return;
      }
      if (m === 'end') {
        const d = s.dir || 1, X = s.wide && who ? Math.min(px * d, who.x * d + 1) : px * d, tx = M.clamp(X + 1.5, -20, 22); this.fx = this.cut ? tx : M.damp(this.fx, tx, tune.camLag * 0.9, dt); this.fz = this.cut ? pz : M.damp(this.fz, pz, 2.2, dt);
        const back = Math.max(-37, this.fx - tune.endBack), lift = tune.endHeight + Math.max(0, -29 - back) * 0.35; this.go([d * back, lift, this.fz * 0.60], [d * (this.fx + 4.5), 0, this.fz * 0.86], tune.endZoom, 0, dt); return;
      }
      const goalA = Math.atan2(s.dir * K.GOAL - who.x, -who.z), puckA = Math.atan2(px - who.x, pz - who.z), dp = H(px - who.x, pz - who.z), dg = H(s.dir * K.GOAL - who.x, who.z);
      const want = s.attack || dp < 2 ? (dg > 3 ? goalA : this.yaw) : puckA; this.yaw = this.cut ? want : this.yaw + M.wrap(want - this.yaw) * (1 - Math.exp(-(m === 'eyes' ? 2.6 : 2.0) * dt));
      if (m === 'chase') {
        const a = this.yaw, sx = Math.sin(a), cz = Math.cos(a), [ix, iz] = K.inside(who.x - sx * tune.chaseBack + cz * 0.55, who.z - cz * tune.chaseBack - sx * 0.55, 0.35), sq = 1 - M.sat(H(ix - who.x, iz - who.z) / tune.chaseBack);
        this.go([ix, tune.chaseHeight + sq * 1.4, iz], [who.x + sx * 5, 0.75, who.z + cz * 5], tune.chaseZoom, 14, dt); return;
      }
      const h = who.bones.o[B.head], a = who.h + M.clamp(M.wrap(this.yaw - s.pointer[0] * 0.95 - who.h), -1.95, 1.95), pt = -0.10 - s.pointer[1] * 0.42, f = who.bones.f[B.head]; this.hide = who.key;
      const eye = [h[0] + f[3] * 0.06 + f[6] * 0.13, h[1] + f[4] * 0.06 + f[7] * 0.13, h[2] + f[5] * 0.06 + f[8] * 0.13]; this.go(eye, [eye[0] + Math.sin(a) * Math.cos(pt), eye[1] + Math.sin(pt), eye[2] + Math.cos(a) * Math.cos(pt)], tune.helmetZoom, 0, dt);
    }
    /** A close-up of one person. side: which way round him; back: metres away. */
    portrait(q, dt, o = {}) {
      if (this.cut || !this.side) { // a side nobody stands in, and where the boards leave room
        let best = 0.5, bv = -99; for (const t of [0.45, -0.45, 0.9, -0.9, 0.1, 1.4, -1.4, 2.0, -2.0]) { const a = q.h + t, d = o.back || 3, cx = q.x + Math.sin(a) * d, cz = q.z + Math.cos(a) * d; let v = 2.2 - Math.abs(t) * 0.25; const [ix, iz] = K.inside(cx, cz, 0.3); v -= Math.max(0, d - H(ix - q.x, iz - q.z)) * 1.6; for (const m of o.men || []) if (m.key !== q.key) v = Math.min(v, M.segDist(m.x, m.z, cx, cz, q.x + Math.sin(a) * 0.4, q.z + Math.cos(a) * 0.4).d * 1.3 - Math.abs(t) * 0.1); if (v > bv) { bv = v; best = t; } } this.side = best; this.t0 = this.t;
      }
      this.shot = true; const a = q.h + this.side + (o.drift || 0) * (this.t - this.t0), d = o.back || 3.0, h = q.bones.o[B.head]; let [x, z] = K.inside(q.x + Math.sin(a) * d, q.z + Math.cos(a) * d, 0.3);
      if (o.free) { x = q.x + Math.sin(a) * d; z = q.z + Math.cos(a) * d; } this.go([x, o.y || h[1] + 0.05, z], [h[0], h[1] - (o.low || 0.16), h[2]], (o.fov || 30) * M.clamp(d / Math.max(0.8, H(x - q.x, z - q.z)), 1, 1.9), o.k === undefined ? 7 : o.k, dt); this.focus = H(this.p.x - h[0], this.p.y - h[1], this.p.z - h[2]);
    }
    /** Replay angles for a goal at side s. p: the puck now; who: the scorer; g: the goalie. */
    replay(n, s, p, who, g, dt) {
      this.shot = true; const z0 = who ? who.z : 0, sz = Math.sign(z0 || 1), far = who ? H(p[0] - who.x, p[2] - who.z) : 0, w = Math.min(0.5, 1.3 / (far || 1)), mid = who ? [who.x + (p[0] - who.x) * w, 0.7, who.z + (p[2] - who.z) * w] : [p[0], 0.5, p[2]];
      const A = [ // over the glass from the far side, low by the boards, over the bar, from inside the net, by the circle, at the goalie's feet
        () => this.go([s * 13, 5.8, -sz * 15.2], [M.lerp(p[0], s * 25.5, 0.45), 0.5, p[2] * 0.6], 36, 6, dt),
        () => this.go([s * 22.5, 1.1, sz * 10.8 * (Math.abs(z0) > 7 ? -1 : 1)], [M.lerp(p[0], s * 25, 0.3), 0.75, p[2] * 0.8], 30, 5, dt),
        () => this.go([s * 26.2, 6.2, 0.4 * sz], [M.lerp(p[0], s * 25.4, 0.55), 0, p[2] * 0.7], 46, 5, dt),
        () => this.go([s * 28.05, 0.62, -0.30 * sz], [M.lerp(p[0], s * 22, 0.2), 0.75, p[2]], 62, 6, dt),
        () => this.go([s * 18, 1.5, z0 * 0.5 + sz * 5.5], [mid[0], mid[1], mid[2]], 28, 5, dt),
        () => this.go([mid[0] - s * 6.4, 0.95, mid[2] - sz * 2.4], [mid[0], 0.62, mid[2]], 30, 4, dt),
      ]; A[n % A.length](); const sharp = n === 4 || n === 5 ? mid : p; this.focus = n === 0 || n === 2 ? 0 : H(this.p.x - sharp[0], this.p.y - sharp[1], this.p.z - sharp[2]);
    }
    /** The title and the breaks: long slow looks round a live arena. */
    tour(t, puck, men, dt) {
      this.shot = true; this.focus = 0; const n = Math.floor(t / 11) % 5, q = (t % 11) / 11, j = t % 11 < dt * 1.5; if (j) this.cut = true; const g = men.filter(m => m.kind === 1), s = men.filter(m => m.kind === 0);
      if (n === 0) this.go([M.lerp(-24, -8, q), 9.5 - q * 2, 23], [puck[0] * 0.5, 0.5, -2], 40, this.cut ? 0 : 2, dt);
      else if (n === 1 && s.length) { const w = s.slice().sort((a, b) => H(a.x - puck[0], a.z - puck[2]) - H(b.x - puck[0], b.z - puck[2]))[0]; const [x, z] = K.inside(w.x + 3.6, w.z + 3.4, 0.4); this.go([x, 1.15, z], [w.x, 1.1, w.z], 36, this.cut ? 0 : 3.2, dt); this.focus = 5; } else if (n === 2 && g.length) { const w = g[Math.floor(t / 55) % g.length], d = Math.sign(w.x); this.go([w.x - d * (3.2 - q), 1.0 + q * 0.3, w.z + 2.4 - q * 3], [w.x, 1.0, w.z], 38, this.cut ? 0 : 4, dt); this.focus = 3.4; } else if (n === 3) this.go([M.lerp(2, 9, q), 1.75, -10.4], [M.lerp(4.4, 8.4, q) * 1.0, 1.05, -14], 40, this.cut ? 0 : 3, dt);
      else this.go([30.5 - q * 3, 5.5 + q * 2.2, M.lerp(-6, 6, q)], [M.lerp(8, puck[0], 0.3), 0, puck[2] * 0.4], 48, this.cut ? 0 : 2, dt);
    }
  };
  const V1 = new T3.Vector3();
})(globalThis.FSH);
