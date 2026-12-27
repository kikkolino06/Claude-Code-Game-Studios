// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
'use strict';
// Shared maths, the seeded random stream, live tuning and the rink itself.
// World axes, in metres: x along the rink, y up, z across. A heading h faces (sin h, cos h) in
// (x, z), which is the models' front turned about y; their left is (cos h, -sin h).
globalThis.FSH = globalThis.FSH || {};
(function (F) {
  // ---- live tuning: F.tune.name is CONFIG.name.value, read every time -----------------------
  const CONFIG = globalThis.CONFIG || (globalThis.window && globalThis.window.CONFIG);
  F.tune = {};
  for (const k of Object.keys(CONFIG)) {
    Object.defineProperty(F.tune, k, { enumerable: true, get: () => (typeof CONFIG[k] === 'object' ? CONFIG[k].value : CONFIG[k]) });
  }

  // ---- numbers --------------------------------------------------------------------------
  const M = (F.M = {});
  M.PI2 = Math.PI * 2;
  M.clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  M.sat = x => (x < 0 ? 0 : x > 1 ? 1 : x);
  M.lerp = (a, b, t) => a + (b - a) * t;
  M.smooth = (a, b, x) => { const t = M.sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  M.ease = t => { t = M.sat(t); return t * t * (3 - 2 * t); };
  /** The angle brought into -PI..PI. */
  M.wrap = a => { a = (a + Math.PI) % M.PI2; return a < 0 ? a + Math.PI : a - Math.PI; };
  M.turn = (a, b, max) => { const d = M.wrap(b - a); return a + M.clamp(d, -max, max); };
  M.toward = (a, b, max) => (Math.abs(b - a) <= max ? b : a + Math.sign(b - a) * max);
  /** Exponential approach that gives the same result at any step length. */
  M.damp = (a, b, rate, dt) => b + (a - b) * Math.exp(-rate * dt);
  M.hyp = Math.hypot;
  M.dist = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
  /** Heading that faces from (ax, az) to (bx, bz). */
  M.head = (ax, az, bx, bz) => Math.atan2(bx - ax, bz - az);
  /** Distance from a point to a segment on the ice, and how far along it lies (0..1). */
  M.segDist = (px, pz, ax, az, bx, bz) => {
    const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz;
    const t = l > 1e-9 ? M.sat(((px - ax) * dx + (pz - az) * dz) / l) : 0;
    return { d: Math.hypot(px - ax - dx * t, pz - az - dz * t), t };
  };

  // ---- small vectors: plain [x, y, z] arrays ----------------------------------------------
  const V = (F.V = {});
  V.add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  V.sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  V.mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  V.mad = (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
  V.dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  V.cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  V.len = a => Math.hypot(a[0], a[1], a[2]);
  V.dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  V.unit = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  V.lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

  // 3x3 frames as nine numbers, columns X, Y, Z in turn (the same order the models were built in)
  const R = (F.R = {});
  R.of = (x, y, z) => [x[0], x[1], x[2], y[0], y[1], y[2], z[0], z[1], z[2]];
  R.x = f => [f[0], f[1], f[2]];
  R.y = f => [f[3], f[4], f[5]];
  R.z = f => [f[6], f[7], f[8]];
  R.apply = (f, v) => [f[0] * v[0] + f[3] * v[1] + f[6] * v[2], f[1] * v[0] + f[4] * v[1] + f[7] * v[2], f[2] * v[0] + f[5] * v[1] + f[8] * v[2]];
  R.inv = (f, v) => [f[0] * v[0] + f[1] * v[1] + f[2] * v[2], f[3] * v[0] + f[4] * v[1] + f[5] * v[2], f[6] * v[0] + f[7] * v[1] + f[8] * v[2]];
  R.mul = (a, b) => { const x = R.apply(a, R.x(b)), y = R.apply(a, R.y(b)), z = R.apply(a, R.z(b)); return R.of(x, y, z); };
  R.rx = a => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, s, 0, -s, c]; };
  R.ry = a => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, -s, 0, 1, 0, s, 0, c]; };
  R.rz = a => { const c = Math.cos(a), s = Math.sin(a); return [c, s, 0, -s, c, 0, 0, 0, 1]; };
  /** The frame whose Y runs along y and whose Z leans to hint: how every limb is built. */
  R.frame = (y, hint) => {
    y = V.unit(y);
    let x = V.cross(y, hint);
    if (V.len(x) < 1e-5) x = V.cross(y, Math.abs(y[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]);
    x = V.unit(x);
    return R.of(x, y, V.cross(x, y));
  };

  // ---- the seeded stream: every gameplay random call reads one of these ----------------------
  F.stream = seed => {
    let s = seed | 0;
    const r = () => { // mulberry32
      s = (s + 0x6D2B79F5) | 0;
      let t = Math.imul(s ^ (s >>> 15), s | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    r.range = (a, b) => a + (b - a) * r();
    r.norm = () => { let u = 0; for (let i = 0; i < 6; i++) u += r(); return (u - 3) * 1.4142; }; // near-normal, bounded
    r.pick = a => a[Math.floor(r() * a.length)];
    r.chance = p => r() < p;
    return r;
  };

  // ---- the rink ---------------------------------------------------------------------------
  const K = (F.RINK = {
    L: 30.48, W: 12.95, R: 8.53,          // half length, half width, corner radius
    GOAL: 27.13,                          // goal lines
    BLUE: 7.62, BLUE_IN: 7.925,           // the blue line's neutral edge and its zone edge
    POST: 0.915, BAR: 1.22, POST_R: 0.03, // the goal mouth
    NET_D: 1.12, NET_TOP: 0.56, NET_BACK: 0.78, // depth on the ice, depth at the top, half width at the back
    CREASE_R: 1.83, CREASE_W: 1.22,
    CIRCLE: 4.57, DOT_X: 21.03, DOT_Z: 6.71, NEUTRAL_X: 6.10,
    TRAP_IN: 3.35, TRAP_OUT: 4.27,        // the goalie's trapezoid behind the goal line
    BOARD: 1.07, GLASS_END: 2.44, GLASS_SIDE: 1.83,
    PUCK_R: 0.0381, PUCK_H: 0.0127,
    BENCH_Z: -12.95,                      // both benches, on the far side from the broadcast camera
  });
  /** The nine face-off spots; end says whose end they are in by the sign of x. */
  K.DOTS = [{ x: 0, z: 0 }];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) K.DOTS.push({ x: sx * K.NEUTRAL_X, z: sz * K.DOT_Z }, { x: sx * K.DOT_X, z: sz * K.DOT_Z });

  /** Room left to the boards at a point (positive inside) and the way back in. */
  K.boards = (x, z) => {
    const ax = Math.abs(x), az = Math.abs(z), qx = ax - (K.L - K.R), qz = az - (K.W - K.R);
    if (qx > 0 && qz > 0) {
      const l = Math.hypot(qx, qz) || 1e-6;
      return { d: K.R - l, nx: (-qx / l) * Math.sign(x), nz: (-qz / l) * Math.sign(z) };
    }
    const dx = K.L - ax, dz = K.W - az;
    return dx < dz ? { d: dx, nx: -Math.sign(x), nz: 0 } : { d: dz, nx: 0, nz: -Math.sign(z) };
  };
  /** A point pulled inside the boards by a margin. */
  K.inside = (x, z, m) => {
    for (let i = 0; i < 2; i++) { const b = K.boards(x, z); if (b.d < m) { x += b.nx * (m - b.d); z += b.nz * (m - b.d); } }
    return [x, z];
  };
  /** Glass height above the ice at a board position. */
  K.glass = x => K.BOARD + (Math.abs(x) > 18 ? K.GLASS_END : K.GLASS_SIDE);
  K.inCrease = (x, z, side) => {
    const d = (K.GOAL - side * x);
    return d >= -0.05 && Math.abs(z) <= K.CREASE_W && Math.hypot(d, z) <= K.CREASE_R;
  };
  /** Is a goalie behind the goal line allowed to touch the puck here? */
  K.inTrapezoid = (x, z) => {
    const d = Math.abs(x) - K.GOAL;
    if (d <= 0) return true;
    return Math.abs(z) <= K.TRAP_IN + (K.TRAP_OUT - K.TRAP_IN) * M.sat(d / (K.L - K.GOAL));
  };
  /** The nearest face-off spot to a point, out of those the filter allows. */
  K.nearestDot = (x, z, ok) => {
    let best = null, bd = 1e9;
    for (const d of K.DOTS) {
      if (ok && !ok(d)) continue;
      const q = Math.hypot(d.x - x, d.z - z);
      if (q < bd) { bd = q; best = d; }
    }
    return best;
  };
})(globalThis.FSH);
