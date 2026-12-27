// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
'use strict';
// Goalies. He follows the puck with his head, holds his angle, reads a shot after a human delay,
// and picks the save a pro would for that spot, distance and time. Every move below is a pose of
// the skeleton in js/pose.js, reached no faster than a goalie's legs and hands go; the puck then
// meets his real pads, glove, blocker, stick and body where they are at that moment.
// All thinking is done as if he caught with his left hand: x > 0 is always the glove side.
(function (F) {
  const { M, V, R, S, B, tune } = F, K = F.RINK, D = Math.PI / 180;

  // ---- the moves ------------------------------------------------------------------------------
  // legs of the butterfly: knees together on the ice, shins flared, pads square to the shooter
  const BL = { ankL: [0.585, 0.13, 0.14], ankR: [-0.585, 0.13, 0.14], footL: [0, 0, 0], footR: [0, 0, 0], kneeL: [-0.606, -0.497, 0.619], kneeR: [0.606, -0.497, 0.619], padL: [0.12, 0, 1], padR: [-0.12, 0, 1] };
  const GLOVE = { fingL: [0.45, 0.65, 0.35], backL: [-0.15, 0.25, -1] }, BLOCK = { fingR: [-0.42, -0.82, 0.30], backR: [0, 0.10, 1] };
  const mk = (...o) => F.spec(Object.assign({}, GLOVE, BLOCK, ...o));
  const MOVES = (F.SAVES = {
    // on his feet
    stance: mk({ hips: [0, 0.74, -0.16], hipsRot: [0, 34, 0], chestRot: [0, 44, 0], ankL: [0.37, 0.165, 0.02], ankR: [-0.37, 0.165, 0.02], footL: [16, 0, 1], footR: [-16, 0, 1], kneeL: [-0.28, 0, 1], kneeR: [0.28, 0, 1], handL: [0.47, 0.70, 0.30], handR: [-0.43, 0.66, 0.30], heel: [-0.10, 0, 0.50], padL: [0.12, 0, 1], padR: [-0.12, 0, 1] }),
    tall: mk({ hips: [0, 0.965, -0.05], hipsRot: [0, 8, 0], chestRot: [0, 13, 0], ankL: [0.215, 0.165, 0], ankR: [-0.215, 0.165, 0], footL: [10, 0, 1], footR: [-10, 0, 1], kneeL: [0, 0, 1], kneeR: [0, 0, 1], handL: [0.40, 0.84, 0.17], handR: [-0.36, 0.88, 0.22], heel: [0.02, 0, 0.50], padL: [0.12, 0, 1], padR: [-0.12, 0, 1] }),
    portrait: mk({ hips: [0, 0.965, -0.05], hipsRot: [0, 5, 0], chestRot: [0, 7, 0], ankL: [0.215, 0.165, 0], ankR: [-0.215, 0.165, 0], footL: [10, 0, 1], footR: [-10, 0, 1], kneeL: [0, 0, 1], kneeR: [0, 0, 1], handL: [0.42, 0.86, 0.14], handR: [-0.45, 1.06, 0.27], heel: [0.05, 0.54, 0.44], padL: [0.12, 0, 1], padR: [-0.12, 0, 1] }), // for a picture: the stick across his body
    relaxed: mk({ hips: [0, 0.94, -0.04], hipsRot: [0, 6, 0], chestRot: [0, 12, 0], ankL: [0.22, 0.165, 0], ankR: [-0.22, 0.165, 0], handL: [0.36, 0.78, 0.22], handR: [-0.38, 0.82, 0.24], heel: [-0.30, 0, 0.46], fingL: [0.2, -0.8, 0.4], backL: [0.9, 0.2, 0.2] }),
    // the blocking and reaction saves
    butterfly: mk(BL, { hips: [0, 0.47, -0.02], hipsRot: [0, 12, 0], chestRot: [0, 20, 0], handL: [0.47, 0.52, 0.30], handR: [-0.45, 0.50, 0.32], heel: [-0.10, 0, 0.46] }),
    tight: mk(BL, { hips: [0, 0.48, 0.0], hipsRot: [0, 8, 0], chestRot: [0, 12, 0], handL: [0.39, 0.46, 0.27], handR: [-0.38, 0.44, 0.28], heel: [-0.10, 0, 0.44] }),
    fiveHole: mk(BL, { hips: [0, 0.45, 0.02], hipsRot: [0, 14, 0], chestRot: [0, 30, 0], ankL: [0.56, 0.13, 0.12], ankR: [-0.56, 0.13, 0.12], handL: [0.34, 0.44, 0.36], handR: [-0.38, 0.50, 0.34], heel: [-0.19, 0, 0.44] }),
    smother: mk(BL, { hips: [0, 0.46, 0.04], hipsRot: [0, 16, 0], chestRot: [0, 36, 0], handL: [0.20, 0.46, 0.38], handR: [-0.24, 0.50, 0.36], heel: [-0.16, 0, 0.50], fingL: [-0.6, 0.2, 0.5], backL: [0.3, -0.2, 1] }),
    chest: mk({ hips: [0, 0.80, -0.10], hipsRot: [0, 18, 0], chestRot: [0, 22, 0], ankL: [0.34, 0.165, 0], ankR: [-0.34, 0.165, 0], footL: [12, 0, 1], footR: [-12, 0, 1], kneeL: [-0.2, 0, 1], kneeR: [0.2, 0, 1], handL: [0.24, 0.86, 0.34], handR: [-0.30, 0.84, 0.32], heel: [-0.16, 0, 0.5], fingL: [-0.4, 0.7, 0.4], backL: [0.3, -0.2, -1] }),
    // one leg extended, the other knee down
    kickL: mk(BL, { hips: [0.10, 0.44, -0.02], hipsRot: [0, 14, -6], chestRot: [0, 24, -10], ankL: [0.93, 0.13, 0.13], kneeL: [-0.2, -0.3, 1], ankR: [-0.42, 0.13, 0.06], padL: [0.22, 0.05, 1], handL: [0.62, 0.44, 0.32], handR: [-0.34, 0.50, 0.34], heel: [-0.02, 0, 0.46] }),
    kickR: mk(BL, { hips: [-0.10, 0.44, -0.02], hipsRot: [0, 14, 6], chestRot: [0, 24, 10], ankR: [-0.93, 0.13, 0.13], kneeR: [0.2, -0.3, 1], ankL: [0.42, 0.13, 0.06], padR: [-0.22, 0.05, 1], handL: [0.36, 0.52, 0.34], handR: [-0.62, 0.42, 0.34], heel: [-0.40, 0, 0.44] }),
    // sealing the post when the puck is low and wide
    postL: mk(BL, { hips: [0.10, 0.50, -0.04], hipsRot: [0, 8, -10], chestRot: [4, 14, -14], ankL: [0.60, 0.13, 0.12], ankR: [-0.44, 0.165, -0.12], footR: [-30, 0, 1], kneeR: [-0.25, 0.3, 1], padR: [-0.3, 0, 1], handL: [0.36, 0.60, 0.24], handR: [-0.20, 0.52, 0.36], heel: [-0.02, 0, 0.42] }),
    postR: mk(BL, { hips: [-0.10, 0.50, -0.04], hipsRot: [0, 8, 10], chestRot: [-4, 14, 14], ankR: [-0.60, 0.13, 0.12], ankL: [0.44, 0.165, -0.12], footL: [30, 0, 1], kneeL: [0.25, 0.3, 1], padL: [0.3, 0, 1], handL: [0.24, 0.50, 0.36], handR: [-0.38, 0.58, 0.26], heel: [-0.24, 0, 0.40] }),
    paddle: mk(BL, { hips: [0, 0.42, 0.02], hipsRot: [0, 20, 4], chestRot: [0, 44, 6], handL: [0.34, 0.36, 0.38], handR: [-0.60, 0.13, 0.36], fingR: [-0.6, -0.1, 0.7], backR: [0, 0.75, 0.65], heel: [0.10, 0, 0.44] }),
    poke: mk({ hips: [-0.06, 0.56, 0.06], hipsRot: [0, 34, 4], chestRot: [0, 58, 10], ankL: [0.42, 0.165, -0.26], ankR: [-0.34, 0.12, 0.10], footL: [30, 0, 1], footR: [0, 0, 0], kneeL: [0.1, 0.1, 1], kneeR: [0.2, -0.6, 0.8], handL: [0.40, 0.46, 0.30], handR: [-0.24, 0.40, 0.72], fingR: [0, -0.3, 1], backR: [-0.3, 0.9, 0.3], heel: [-0.24, 0, 1.96] }),
    cover: mk(BL, { hips: [0.04, 0.40, 0.08], hipsRot: [0, 34, -4], chestRot: [6, 66, -6], ankL: [0.50, 0.13, 0.02], ankR: [-0.50, 0.13, 0.02], handL: [0.16, 0.06, 0.62], handR: [-0.36, 0.30, 0.46], fingL: [0, -0.3, 1], backL: [0, 1, 0.3], heel: [-0.08, 0, 0.62] }),
    // desperation
    splitL: mk(BL, { hips: [0.30, 0.31, 0.0], hipsRot: [0, 16, -14], chestRot: [0, 26, -26], ankL: [1.12, 0.12, 0.12], kneeL: [0, -0.1, 1], ankR: [-0.34, 0.12, -0.26], kneeR: [-0.3, -0.7, 0.6], padL: [0.18, 0.12, 1], padR: [-0.3, -0.2, 1], handL: [0.98, 0.42, 0.32], handR: [-0.16, 0.36, 0.40], heel: [0.16, 0, 0.52] }),
    splitR: mk(BL, { hips: [-0.30, 0.31, 0.0], hipsRot: [0, 16, 14], chestRot: [0, 26, 26], ankR: [-1.12, 0.12, 0.12], kneeR: [0, -0.1, 1], ankL: [0.34, 0.12, -0.26], kneeL: [0.3, -0.7, 0.6], padR: [-0.18, 0.12, 1], padL: [0.3, -0.2, 1], handL: [0.14, 0.44, 0.42], handR: [-0.98, 0.34, 0.34], heel: [-0.62, 0, 0.44] }),
    diveL: mk({ hips: [0.42, 0.34, 0.02], hipsRot: [-6, 14, -58], chestRot: [0, 14, -66], ankL: [0.06, 0.12, 0.16], ankR: [-0.42, 0.165, -0.06], footL: [30, 0, 0], footR: [-20, 20, 0.6], kneeL: [0.2, 0, 1], kneeR: [0, 0.3, 1], handL: [1.36, 0.40, 0.28], handR: [0.28, 0.34, 0.46], elbowL: [0, 0.8, -0.3], heel: [0.62, 0, 0.72], padL: [0, 0, 1], padR: [-0.1, 0.1, 1] }),
    diveR: mk({ hips: [-0.42, 0.34, 0.02], hipsRot: [6, 14, 58], chestRot: [0, 14, 66], ankR: [-0.06, 0.12, 0.16], ankL: [0.42, 0.165, -0.06], footR: [-30, 0, 0], footL: [20, 20, 0.6], kneeR: [-0.2, 0, 1], kneeL: [0, 0.3, 1], handR: [-1.30, 0.36, 0.30], handL: [-0.26, 0.40, 0.44], elbowR: [0, 0.8, -0.3], heel: [-1.80, 0, 0.30], padL: [0.1, 0.1, 1], padR: [0, 0, 1] }),
    stackL: mk({ hips: [0.12, 0.22, 0], hipsRot: [0, 4, 82], chestRot: [0, 10, 56], ankL: [0.98, 0.40, 0.08], ankR: [0.99, 0.13, 0.10], footL: [0, 0, 0], footR: [0, 0, 0], kneeL: [0, 0.3, 1], kneeR: [0, 0.1, 1], padL: [0, 0.05, 1], padR: [0, 0, 1], handL: [0.22, 0.66, 0.28], handR: [-0.72, 0.13, 0.30], elbowR: [-0.2, -0.3, -1], fingL: [0.6, 0.6, 0.2], fingR: [-1, -0.1, 0.2], backR: [0, 0.5, 0.8], heel: [-0.10, 0, 0.52] }),
    stackR: mk({ hips: [-0.12, 0.22, 0], hipsRot: [0, 4, -82], chestRot: [0, 10, -56], ankR: [-0.98, 0.40, 0.08], ankL: [-0.99, 0.13, 0.10], footL: [0, 0, 0], footR: [0, 0, 0], kneeR: [0, 0.3, 1], kneeL: [0, 0.1, 1], padR: [0, 0.05, 1], padL: [0, 0, 1], handR: [-0.20, 0.64, 0.30], handL: [0.74, 0.14, 0.28], elbowL: [0.2, -0.3, -1], fingL: [1, 0.2, 0.2], backL: [0, 0.3, -1], heel: [-0.62, 0, 0.60] }),
    reachR: mk({ hips: [0.14, 0.24, -0.04], hipsRot: [18, 46, 14], chestRot: [-28, 60, 20], ankL: [0.66, 0.12, -0.34], ankR: [-0.30, 0.12, -0.66], footL: [0, 40, 0], footR: [0, 50, 0], kneeL: [0.3, -1, 0.4], kneeR: [-0.2, -1, 0.3], padL: [0.6, 0.2, 1], padR: [-0.3, -0.6, 0.6], handL: [0.36, 0.12, 0.52], handR: [-0.86, 0.13, 0.26], fingR: [-1, -0.05, 0.1], backR: [0, 0.6, 0.8], heel: [-1.52, 0, 0.20] }),
    reachL: mk({ hips: [-0.14, 0.24, -0.04], hipsRot: [-18, 46, -14], chestRot: [28, 60, -20], ankR: [-0.66, 0.12, -0.34], ankL: [0.30, 0.12, -0.66], footL: [0, 50, 0], footR: [0, 40, 0], kneeL: [0.2, -1, 0.3], kneeR: [-0.3, -1, 0.4], padL: [0.3, -0.6, 0.6], padR: [-0.6, 0.2, 1], handL: [0.98, 0.14, 0.26], fingL: [1, 0.1, 0.1], backL: [0, 0.3, -1], handR: [-0.34, 0.20, 0.50], heel: [0.24, 0, 0.62] }),
    sprawl: mk({ hips: [0, 0.18, -0.20], hipsRot: [0, 78, 0], chestRot: [0, 62, 0], ankL: [0.36, 0.50, -0.70], ankR: [-0.36, 0.50, -0.70], footL: [0, 0, 0], footR: [0, 0, 0], kneeL: [0.2, -1, 0.2], kneeR: [-0.2, -1, 0.2], padL: [0.2, -0.3, 1], padR: [-0.2, -0.3, 1], handL: [0.62, 0.12, 0.42], fingL: [0.8, 0.1, 0.5], backL: [0, 0.6, -0.8], handR: [-0.58, 0.14, 0.44], heel: [-0.10, 0, 0.68] }),
    // up again: one skate under him, then the other
    kneel: mk({ hips: [0, 0.58, -0.06], hipsRot: [0, 24, 0], chestRot: [0, 32, 0], ankL: [0.34, 0.165, 0.16], ankR: [-0.38, 0.13, -0.10], footL: [14, 0, 1], footR: [0, 0, 0], kneeL: [-0.1, 0.4, 1], kneeR: [0.4, -0.5, 0.7], handL: [0.44, 0.58, 0.32], handR: [-0.42, 0.52, 0.34], heel: [-0.12, 0, 0.50] }),
    play: mk({ hips: [0, 0.84, -0.10], hipsRot: [0, 22, 0], chestRot: [-10, 36, 0], ankL: [0.24, 0.165, 0.04], ankR: [-0.24, 0.165, -0.04], handL: [-0.02, 0.56, 0.50], fingL: [-0.7, -0.4, 0.4], backL: [0.3, 0.3, 0.9], handR: [-0.40, 0.92, 0.18], fingR: [0.3, -0.5, 0.7], backR: [-0.6, 0.6, 0.3], heel: [0.10, 0, 0.86] }),
  });
  /** What each move is called on screen, and how it is used. */
  F.SAVE_NAMES = { stance: 'Standing save', butterfly: 'Butterfly', tight: 'Blocking butterfly', fiveHole: 'Five-hole seal', smother: 'Chest smother', chest: 'Chest save', kickL: 'Pad kick, glove side', kickR: 'Pad kick, stick side', postL: 'Post seal, glove side', postR: 'Post seal, stick side', paddle: 'Paddle down', poke: 'Poke check', cover: 'Cover', splitL: 'Split save, glove side', splitR: 'Split save, stick side', diveL: 'Diving glove', diveR: 'Diving blocker', stackL: 'Two-pad stack, glove side', stackR: 'Two-pad stack, stick side', reachR: 'Reach-back paddle', reachL: 'Reach-back glove', sprawl: 'Sprawl', glove: 'Glove save', blocker: 'Blocker save', slide: 'Butterfly slide', kneel: 'Recovery', play: 'Playing the puck' };
  const DOWN = { butterfly: 1, tight: 1, fiveHole: 1, smother: 1, kickL: 1, kickR: 1, postL: 1, postR: 1, paddle: 1, cover: 1, splitL: 2, splitR: 2, diveL: 2, diveR: 2, stackL: 2, stackR: 2, reachR: 2, reachL: 2, sprawl: 2, poke: 1 };

  // how fast each part of him moves: hips, trunk, feet, hands (m/s or rad/s)
  const RATE = new Float64Array(S.N);
  const rates = g => {
    const q = 0.90 + 0.22 * g.a.agility, drop = 0.44 / tune.goalieDrop, hand = tune.goalieHands * (0.88 + 0.26 * g.a.glove);
    const set = (i, n, r) => { for (let j = 0; j < n; j++) RATE[i + j] = r; };
    set(S.P, 3, 3.0 * q); RATE[S.P + 1] = drop * q; set(S.HY, 3, 8); set(S.CY, 3, 9);
    set(S.AL, 3, 5.2 * q); set(S.AR, 3, 5.2 * q); set(S.FL, 3, 12); set(S.FR, 3, 12); set(S.KL, 6, 14);
    set(S.HL, 3, hand); set(S.HRT, 3, hand); set(S.EL, 6, 16); set(S.LY, 12, 20); set(S.PL, 6, 16); set(S.ST, 3, hand * 1.1);
    return RATE;
  };

  F.makeGoalie = (info, team) => ({
    info, team, id: info.num, goalie: true, hand: info.hand, a: info.a, style: info.style, mass: 98,
    x: 0, z: 0, vx: 0, vz: 0, h: 0, s: new Float64Array(MOVES.relaxed), sv: new Float64Array(S.N), T: new Float64Array(MOVES.relaxed),
    head: { yaw: 0, pitch: 0.2, tx: 0, tz: 0, ty: 0, up: true, down: false }, state: 'set', move: 'stance', t: 0, until: 0, read: null, shot: null, readAt: 0,
    eye: { x: 0, z: 0, y: 0, vx: 0, vz: 0, t: -9 }, screen: 0, slide: 0, slideX: 0, hold: 0.70, bones: null, prev: null, cols: [], held: 0, bumped: -9, look: 0,
    stats: { shots: 0, saves: 0, ga: 0, toi: 0, big: 0 }, key: null, seen: {}, pk: {}, phase: 0, twist: 0,
  });

  const loc = (g, x, z) => F.toBody(g, x, z);
  const side = (W, g) => -W.dir(g.team);                                  // the end he guards: +1 or -1
  F.guards = side;

  // ---- what he sees -----------------------------------------------------------------------------------
  /** How much of his view of the puck is blocked by bodies: 0 clear, 1 and up a full screen. */
  function screened(W, g, k) {
    let s = 0;
    const dx = k.x - g.x, dz = k.z - g.z, d = Math.hypot(dx, dz);
    if (d < 1.5) return 0;
    for (const p of W.skaters) {
      if (k.owner === p || p.down) continue;
      const t = ((p.x - g.x) * dx + (p.z - g.z) * dz) / (d * d);
      if (t < 0.06 || t > 0.94) continue;
      const off = Math.abs((p.x - g.x) * dz - (p.z - g.z) * dx) / d - g.look * 0.18;
      s += M.sat(1 - Math.max(0, off) / 0.42) * (1.1 - 0.5 * t);
    }
    return s;
  }
  function watch(W, g, dt) {
    const k = W.puck, e = g.eye;
    g.screen = M.damp(g.screen, screened(W, g, k), 14, dt);
    const seen = g.screen < 0.8 && F.sees(g, k.x, k.z) > 0;
    if (seen || k.held === g) { e.x = k.x; e.z = k.z; e.y = k.y; e.vx = k.vx; e.vz = k.vz; e.t = W.t; } else { e.x += e.vx * dt * 0.8; e.z += e.vz * dt * 0.8; const b = K.inside(e.x, e.z, 0.1); e.x = b[0]; e.z = b[1]; }
    g.look = M.damp(g.look, g.screen > 0.35 ? 1 : 0, 3, dt);               // he leans to find it round a body
    g.head.tx = e.x; g.head.tz = e.z; g.head.ty = e.y;
  }

  /** Where the puck will cross the plane just in front of him, in his own axes. */
  function meet(g, k, plane = 0.30) {
    const [lx, lz] = loc(g, k.x, k.z), n = Math.sin(g.h), c = Math.cos(g.h);
    const vx = (c * k.vx - n * k.vz) * g.hand, vz = n * k.vx + c * k.vz;
    if (vz > -2) return null;
    const t = (plane - lz) / vz;
    if (t < -0.02) return null;
    let y = k.y + k.vy * t - 4.905 * t * t;
    if (y < 0) y = 0.01;
    return { x: lx + vx * t, y, t: Math.max(0, t) };
  }
  /** Is that puck going in, or near enough to worry about? */
  function onNet(W, g, k) {
    const s = side(W, g), t = (s * K.GOAL - k.x) / (k.vx || 1e-6);
    if (t < 0 || t > 3) return { on: false, t: 9 };
    const z = k.z + k.vz * t, y = Math.max(0, k.y + k.vy * t - 4.905 * t * t);
    return { on: Math.abs(z) < K.POST + 0.16 && y < K.BAR + 0.14, z, y, t };
  }

  // ---- choosing the save ---------------------------------------------------------------------------------
  /** The move for a shot arriving at (x, y) in t seconds: x > 0 glove side. down: he is already on his knees. */
  F.pickSave = function (x, y, t, o) {
    const ax = Math.abs(x), gl = x > 0, S2 = n => n + (gl ? 'L' : 'R');
    const far = o.down ? 0.72 : 1.0, wild = o.style === 'acro';
    if (ax > (y > 0.45 ? 1.12 : far)) {                                    // out of reach of an ordinary save
      if (t > 0.42 && ax < 1.9) return { move: 'slide' };
      if (y > 0.42) return { move: S2('dive'), aim: true };                // full stretch with the hand
      if (o.down) return wild ? { move: o.speed > 1 ? S2('stack') : S2('dive'), aim: !(o.speed > 1) } : gl ? { move: 'splitL' } : { move: 'reachR' };
      if (wild && ax > 1.12) return { move: S2('stack') };
      return { move: S2('split') };
    }
    if (o.close && !(o.down && ax > 0.6)) return ax < 0.62 ? { move: 'tight' } : { move: y > 0.35 ? 'butterfly' : S2('kick'), aim: y > 0.35 }; // no time to react: fill the net
    if (y < 0.30) {                                                        // along the ice
      if (ax < 0.20) return { move: 'fiveHole' };
      if (ax < 0.60) return { move: 'butterfly', steer: !gl };
      return { move: S2('kick') };
    }
    if (y < 0.74) {                                                        // knee to waist
      if (ax < 0.24) return { move: 'smother' };
      return { move: 'butterfly', aim: true };
    }
    if (ax < 0.22) return { move: o.down ? 'tight' : 'chest' };
    return { move: o.down ? 'butterfly' : ax > 0.72 ? S2('kick') : 'stance', aim: true, high: true }; // glove or blocker
  };

  /** Put the glove's pocket or the blocker's board where the puck will be. */
  function reach(g, T, x, y, style) {
    const sh = [T[S.P] + (x > 0 ? 0.2 : -0.2), T[S.P + 1] + 0.44, T[S.P + 2] + 0.16];
    if (x > 0) {
      const at = [x, Math.max(0.10, y), 0.40], out = V.unit([x - sh[0], (at[1] - sh[1]) * 1.1 + 0.15, 0.25]);
      const f = R.frame(out, [-0.12, 0.15, -1]), w = V.sub(at, R.apply(f, [0.03, 0.118, -0.06]));
      F.s3(T, S.HL, w); F.s3(T, S.LY, out); F.s3(T, S.LZ, R.z(f));
      F.s3(T, S.EL, [0.5, -0.7, -0.4]);
    } else {
      const at = [x, Math.max(0.16, y), 0.40], tilt = M.clamp((at[1] - 0.7) * 0.9, -0.5, 0.8);
      const fing = V.unit([-0.55, -0.80 + tilt * 0.3, 0.12]), back = V.unit([-0.42, -0.12, 1]); // steer it to the corner
      const f = R.frame(fing, back), w = V.sub(at, R.apply(f, [0, 0.015, 0.075]));
      F.s3(T, S.HRT, w); F.s3(T, S.RY, fing); F.s3(T, S.RZ, back);
      F.s3(T, S.ER, [-0.5, -0.6, -0.4]);
      T[S.ST] = x + 0.30; T[S.ST + 1] = Math.max(0, y - 0.52); T[S.ST + 2] = 0.48;
    }
  }

  function commit(W, g, name, o = {}) {
    g.state = 'save'; g.move = name; g.t = 0; g.aim = o.aim ? o.at : null; g.until = W.t + (o.stay || 0.55);
    g.callName = o.aim && (name === 'stance' || name === 'butterfly' || name.startsWith('kick')) ? (o.at.x > 0 ? 'glove' : 'blocker') : name;
    if (DOWN[name] === 2) { g.until = W.t + 0.85; g.big = true; F.fx('slide', { x: g.x, z: g.z, k: 0.8 }); } else g.big = false;
  }

  function readShot(W, g) {
    const k = W.puck, r = onNet(W, g, k);
    if (!r.on) { g.read = { wide: true }; return; }
    const m = meet(g, k);
    if (!m) return;
    const err = tune.goalieError * (1.35 - 0.7 * g.a.angle) * (1 + 1.2 * Math.min(1, g.screen)) * (W.goalieEase ? W.goalieEase(g) : 1);
    const at = { x: m.x + W.rand.norm() * err, y: Math.max(0, m.y + W.rand.norm() * err * 0.8) };
    const down = g.s[S.P + 1] < 0.60, dist = Math.hypot(k.x - g.x, k.z - g.z);
    const c = F.pickSave(at.x, at.y, m.t, { down, style: g.style, speed: Math.hypot(g.vx, g.vz), close: dist < 2.9 && m.t < 0.12 });
    g.read = { at, t: m.t, c }; g.why = 'shot';
    if (c.move === 'slide') return push(W, g, at.x, 'butterfly');
    commit(W, g, c.move, { aim: c.aim, at, stay: 0.45 + m.t });
    // a small shift of the whole body towards it
    const sh = M.clamp(at.x * 1.6, -1.2, 1.2) * (DOWN[c.move] === 2 ? 1.7 : 1), cs = Math.cos(g.h), sn = Math.sin(g.h);
    g.vx += cs * sh * g.hand; g.vz -= sn * sh * g.hand;
  }

  /** Push across: on his feet a T-push, on his knees a butterfly slide. */
  function push(W, g, lx, pose) {
    // hard enough to arrive, and no harder: on his knees the ice slows him, on his feet he stops himself
    const T = pose === 'butterfly' ? 0.45 : 0.32, v = M.clamp((Math.abs(lx) + (pose === 'butterfly' ? 0.20 : 0)) / T, 1.0, tune.goaliePush * 0.9) * Math.sign(lx) * g.hand;
    g.vx = Math.cos(g.h) * v; g.vz = -Math.sin(g.h) * v;
    g.state = 'slide'; g.move = pose; g.t = 0; g.slideX = Math.sign(lx); g.until = W.t + T; g.aim = null; g.callName = 'slide'; g.pushT = W.t;
    F.fx('spray', { x: g.x, z: g.z, vx: -g.vx, vz: -g.vz, k: 0.5 });
  }

  // ---- beaten, but not done ------------------------------------------------------------------------------------
  /** The last-ditch move for a gap on one side. e: glove (the gap is on his glove side), down, belly,
   *  speed (m/s across), high (the puck is likely to be lifted), behind (it is already past him), acro. */
  F.lastDitch = function (e) {
    const S2 = n => n + (e.glove ? 'L' : 'R');
    if (e.behind) return e.glove ? 'diveL' : 'reachR';                       // back over the line with the glove or the paddle
    if (e.belly) return e.high ? S2('dive') : 'sprawl';                      // no time to get up: bodies and arms in the way
    if (e.down) return e.high || e.acro ? S2('dive') : e.glove ? 'splitL' : 'reachR';
    if (e.acro && e.speed > 1.5) return S2('stack');                         // moving across on his feet: two pads, feet first
    return e.high ? S2('dive') : S2('split');                                // one long push and the toe to the post
  };
  /** A pass across the slot, a rebound to the open side, a deke round him: can he still get there on his
   *  feet? If not, he throws himself at the open part of the net at the moment the puck will leave. */
  function beaten(W, g, k, s, gx, opp) {
    if ((g.state === 'save' && DOWN[g.move] === 2) || (g.bigT || 0) > W.t || (g.x - gx) * s > 0.05) return false;
    const c = k.owner, ps = k.pass, sp = Math.hypot(k.vx, k.vz), slow = tune.goalieReact * (1.20 - 0.40 * g.a.reflex); let q = null;
    if (ps && !c && ps.by.team === opp && W.t - ps.t > slow) { const d = Math.hypot(ps.x - k.x, ps.z - k.z); if ((gx - ps.x) * s > 0.4 && Math.hypot(gx - ps.x, ps.z) < 6 && Math.abs(ps.z) < 4.2) q = { x: ps.x, z: ps.z, t: d / Math.max(4, sp), why: 'pass' }; } else if (c && c.team === opp && Math.hypot(gx - k.x, k.z) < 3.4) {
      const a = c.act && c.act.k === 'shot' ? c.act.phase === 'fire' ? 0.03 : 0.16 : 0.34; q = { x: k.x + k.vx * a * 0.6, z: k.z + k.vz * a * 0.6, t: a, why: Math.abs(c.deke) > 0.3 || W.shootLive ? 'deke' : 'walk' };
    } else if (!c && !k.held && !k.shot && sp < 9) {
      let f = 9; for (const p of W.skaters) if (p.team === opp && !p.down) f = Math.min(f, Math.hypot(p.bx - k.x, p.bz - k.z)); const d = Math.hypot(gx - k.x, k.z), n = onNet(W, g, k);
      if (n.on && n.t < 0.7 && (k.x - g.x) * s > -0.2) q = { x: k.x, z: k.z, t: n.t * 0.6, why: 'trickle' }; else if (d < 3.4 && f < 0.9) q = { x: k.x, z: k.z, t: 0.10 + f / 7, why: 'rebound' };
    }
    if (!q || (gx - q.x) * s < 0.06) return false;
    // the open part of the net: where the lines to the two posts pass him
    const low = g.s[S.P + 1] < 0.60, cover = low ? 0.78 : 0.62, dx = gx - q.x, u = M.sat((g.x - q.x) / (dx || 1e-6)); let gap = 0, at = 0, mid = 0;
    const past = (q.x - g.x) * s > 0;
    for (const post of [-1, 1]) { const z = past ? q.z : M.lerp(q.z, post * (K.POST - 0.10), u), l = z - g.z, o = Math.abs(l) - cover; mid += l / 2; if (o > gap) { gap = o; at = l; } }
    if (gap < 0.22) return false;
    const turn = -Math.sin(g.h) * g.hand, lx = at * turn, go = (Math.abs(mid) > gap ? mid : Math.sign(at) * (gap + 0.05)) * turn, d = Math.hypot(gx - q.x, q.z), time = q.t + d / 26, legs = Math.max(0, time - 0.10) * tune.goaliePush * 0.66; // ground he covers with a proper push
    if (gap < legs * 0.8) { if ((g.pushT || 0) < W.t - 0.45 && g.state !== 'slide') { if (q.why === 'walk' || q.why === 'deke') return false; push(W, g, go, low || time < 0.42 ? 'butterfly' : 'stance'); return true; } return false; }
    // a pass can still go anywhere: he only throws himself when it is there and somebody is about to shoot
    const sure = q.why !== 'pass' || q.t < 0.10 && W.skaters.some(p => p.team === opp && (p.act || p.one > 0.3) && Math.hypot(p.bx - q.x, p.bz - q.z) < 1.2);
    if (!sure || gap < 0.34 || time > 0.36 + (g.style === 'acro' ? 0.06 : 0)) { if (q.why !== 'walk' && q.why !== 'deke' && (g.pushT || 0) < W.t - 0.45) { push(W, g, go, low || time < 0.42 ? 'butterfly' : 'stance'); return true; } return false; }
    const high = k.y > 0.4 || (low && d < 3 && W.rand() < 0.45), move = F.lastDitch({ glove: lx > 0, down: low, belly: g.s[S.P + 1] < 0.36, speed: Math.hypot(g.vx, g.vz), high, behind: past, acro: g.style === 'acro' });
    commit(W, g, move, { aim: move.startsWith('dive'), at: { x: M.clamp(lx, -1.3, 1.3), y: high ? 0.75 : 0.14 }, stay: 0.85 }); g.why = q.why; g.bigT = W.t + 2.2;
    lunge(g, lx, M.clamp((gap + 0.12) / (time + 0.10), 1.4, 3.3 + 1.2 * (g.a.agility || 0.5))); return true;
  }

  // ---- the brain ----------------------------------------------------------------------------------------------
  function brain(W, g, dt) {
    const k = W.puck, s = side(W, g), e = g.eye, opp = 1 - g.team;
    g.t += dt;
    const gx = s * K.GOAL, dist = Math.hypot(k.x - gx, k.z), low = g.s[S.P + 1] < 0.60;
    if (!W.live && !W.shootLive) { g.state = 'idle'; g.shot = null; g.read = null; }
    if (g.state === 'idle') {
      if (W.live || W.shootLive) g.state = 'set';
      else { g.move = W.ready ? 'tall' : k.held === g && g.t < 1.4 ? 'cover' : low && g.t < 0.7 ? 'kneel' : 'relaxed'; return home(W, g, gx, s, 0.9); }
    }
    if (g.pulled) { // off to the bench for an extra skater
      g.state = 'out'; g.move = 'tall'; const bz = -12.2, dx = g.benchX - g.x, dz = bz - g.z, out = Math.abs(g.x) > K.GOAL - 1.2 ? [Math.sign(g.x) * (K.GOAL - 2.4), g.z] : [g.benchX, bz];
      steer(g, out[0], out[1], 7.2, dt); if (Math.hypot(g.vx, g.vz) > 0.8) g.h = M.wrap(M.turn(g.h, Math.atan2(g.vx, g.vz), 6 * dt)); g.leaving = Math.hypot(dx, dz) < 3; return;
    }
    if (k.held === g) { g.move = 'cover'; g.state = 'cover'; return; }

    // a shot, a tip or a bounce he has to read: the clock starts when it leaves the stick
    if (k.shot && k.shot !== g.shot && k.shot.by.team === opp) {
      g.shot = k.shot; g.read = null;
      const tip = k.shot.kind === 'tip', ready = g.head && F.sees(g, k.x, k.z) === 1;
      let react = tune.goalieReact * (1.20 - 0.40 * g.a.reflex) * (tip ? 0.85 : 1) + tune.goalieScreen * Math.min(1, g.screen) + (ready ? 0 : 0.08);
      if (g.warn > W.t) react *= 0.60;                                      // he saw the wind-up
      g.readAt = W.t + react;
    }
    if (!k.shot) g.shot = k.owner ? null : g.shot;
    if (g.shot && !g.read && W.t >= g.readAt && !k.owner && !k.held) readShot(W, g);

    if ((W.live || W.shootLive) && beaten(W, g, k, s, gx, opp)) return;
    // the wind-up of a shooter: get set, and in close go down with the release
    const c = k.owner;
    if (c && c.team === opp && c.act && c.act.k === 'shot') {
      const d = Math.hypot(c.x - g.x, c.z - g.z);
      g.warn = W.t + 0.35;
      // no time to react from here: down with the release, body as big as it gets, hands still free
      if (c.act.phase === 'fire' && d < 6.2 && (g.state === 'set' || g.state === 'slide' || g.state === 'after' || g.state === 'post' && d < 3.5)) { commit(W, g, d < 2.2 ? 'tight' : 'butterfly', { stay: 0.6 }); g.read = null; }
    }
    if (g.state === 'save' || g.state === 'slide') {
      // the puck changed its mind, or he guessed: look again while there is time
      if (g.state === 'save' && g.read && g.read.at && !k.owner && k.shot === g.shot && g.t < 0.5) {
        const m = meet(g, k);
        if (m && m.t > 0.03 && g.aim) { g.aim.x = M.damp(g.aim.x, m.x, 9 * g.a.reflex + 3, dt); g.aim.y = M.damp(g.aim.y, m.y, 9 * g.a.reflex + 3, dt); }
      }
      if (W.t < g.until && !(k.owner && k.owner.team === g.team && g.t > 0.3)) return;
      g.state = 'after'; g.t = 0;
    }

    const loose = !k.owner && !k.held, near = Math.hypot(k.x - g.x, k.z - g.z), sp = Math.hypot(k.vx, k.vz);
    let foe = 99;
    for (const p of W.skaters) if (p.team === opp) foe = Math.min(foe, Math.hypot(p.x - k.x, p.z - k.z));
    // a loose puck he can reach: smother it when somebody is coming
    if (loose && near < 1.35 && sp < 7 && k.y < 0.5 && (k.x - gx) * s < 0.05 && foe < 4.5) { g.state = 'cover'; g.move = 'cover'; g.t = 0; const [lx, lz] = loc(g, k.x, k.z); g.grab = [lx, lz]; steer(g, k.x - s * 0.0, k.z, 2.2, dt); return; }
    if (g.state === 'cover' && !(loose && near < 1.6)) g.state = 'after';

    // a carrier walking in alone within stick range: take the puck off him
    if (c && c.team === opp && !low && near < 2.25 && near > 1.2 && (g.pokeT || 0) < W.t && F.sees(g, k.x, k.z) === 1 && Math.abs(c.deke) + Math.abs(c.bs - 0.4) > 0.25 && W.rand() < 0.035 * (g.style === 'acro' ? 1.3 : 0.8)) {
      g.state = 'poke'; g.move = 'poke'; g.t = 0; g.pokeT = W.t + 3; g.callName = 'poke'; return;
    }
    if (g.state === 'poke') { if (g.t < 0.34) { g.move = 'poke'; if (!g.poked && near < 2.3) pokePuck(W, g, k); return; } g.poked = false; g.state = 'after'; g.t = 0; }

    // down and beaten to one side by a quick pass or a rebound: get across however he can
    const behind = (k.x - gx) * s > -0.35, wide = Math.abs(k.z), [plx, plz] = loc(g, e.x, e.z);
    const threat = !behind && dist < 7 && (c ? c.team === opp : loose && foe < 1.6);
    const want = spot(W, g, gx, s), off = (want.x - g.x) * Math.cos(g.h) * g.hand - (want.z - g.z) * Math.sin(g.h) * g.hand;
    if (threat && Math.abs(off) > 0.55 && dist < 5.5 && (g.pushT || 0) < W.t - 0.42) {
      const hurry = c && c.act && c.act.k === 'shot' && c.act.phase === 'fire' || dist < 2.6 && Math.abs(off) > 0.9;
      if (hurry && low) { const p = F.pickSave(Math.sign(off) * 1.3, 0.1, 0.1, { down: true, style: g.style, speed: Math.hypot(g.vx, g.vz) }); commit(W, g, p.move, { stay: 0.7 }); lunge(g, off, 2.6); return; }
      if (hurry || low) return push(W, g, off, 'butterfly');
    }
    // low and wide: seal the post
    if (dist < 7.5 && (behind || (Math.abs(k.x - gx) < 2.1 && wide > 1.7)) && !(loose && sp > 14)) {
      const sg = Math.sign(e.z || 1), glove = sg * s * -g.hand > 0;           // which of his sides is that post
      const tight = wide < 5.5 && Math.abs(k.x - gx) < 3.2 && c;
      g.state = 'post'; g.move = tight ? (glove ? 'postL' : 'postR') : 'stance';
      if (behind && wide < 1.2 && c && c.team === opp) g.move = 'stance';
      const px = gx - s * 0.24, pz = sg * (tight ? 0.52 : 0.40), h = Math.atan2(-s * 0.9, sg * (behind ? 0.95 : 0.8));
      steer(g, px, pz, tight ? 3.2 : 2.6, dt);
      g.h = M.wrap(M.turn(g.h, h, 6 * dt));
      return;
    }
    // coming out of the net to play a dump-in
    if (g.state === 'play' || wantsToPlay(W, g, k, gx, s, foe)) return playPuck(W, g, k, gx, s, foe, dt);
    // up again, or stay down while the scramble lasts
    if (low && g.state !== 'set') {
      const scramble = dist < 4.5 && (loose || (c && c.team === opp));
      g.move = scramble && g.t < 1.6 ? 'butterfly' : 'kneel';
      if (g.move === 'kneel' && g.s[S.P + 1] > 0.54) g.state = 'set';
      if (scramble) { const [ox] = [off]; if (Math.abs(ox) > 0.22 && (g.pushT || 0) < W.t - 0.5) push(W, g, ox, 'butterfly'); }
      g.h = M.wrap(M.turn(g.h, Math.atan2(e.x - g.x, e.z - g.z), 4 * dt));
      return;
    }
    g.state = 'set';
    g.move = dist > 17 ? 'tall' : 'stance';
    if (threat && loose && dist < 2.6 && Math.abs(plx) < 1 && plz < 1.4) g.move = 'paddle';
    steer(g, want.x, want.z, Math.hypot(want.x - g.x, want.z - g.z) > 0.42 ? tune.goaliePush : 2.0, dt);
    const face = Math.atan2(e.x - g.x, e.z - g.z), mid = Math.atan2(-s, 0);
    g.h = M.wrap(M.turn(g.h, mid + M.clamp(M.wrap(face - mid), -1.35, 1.35), 5.5 * dt));
  }

  /** Square to the puck, far enough out to cut the angle, deeper as the play closes in. */
  function spot(W, g, gx, s) {
    const e = g.eye, k = W.puck;
    let tx = e.x, tz = e.z;
    if (k.pass && !k.owner && W.t - k.pass.t < 0.6 && k.pass.by.team !== g.team && W.t - k.pass.t > tune.goalieReact) { tx = M.lerp(tx, k.pass.x, 0.7); tz = M.lerp(tz, k.pass.z, 0.7); } // read the pass
    const dx = tx - gx, dz = tz, d = Math.hypot(dx, dz) || 1;
    const c = k.owner, rush = c && c.team !== g.team ? M.clamp(-(c.vx * dx + c.vz * dz) / d, 0, 9) : 0;
    let depth = tune.goalieDepth * (0.85 + 0.3 * g.a.angle) * M.smooth(1.2, 8, d) + 0.30;
    if (d > 13) depth *= 0.86;
    depth = Math.min(depth, d * 0.34) - 0.035 * rush * (d < 9 ? 1 : 0);
    depth = Math.max(0.38, depth);
    const ang = Math.abs(dz) / d;
    depth *= 1 - 0.55 * M.smooth(0.72, 0.98, ang);
    let x = gx + dx / d * depth, z = dz / d * depth * 1.0;
    if ((gx - x) * s < 0.30) x = gx - s * 0.30;
    return { x, z: M.clamp(z, -0.95, 0.95) };
  }
  function steer(g, x, z, v, dt) {
    const dx = x - g.x, dz = z - g.z, d = Math.hypot(dx, dz), t = Math.min(v, d * 7), ux = d > 1e-4 ? dx / d : 0, uz = d > 1e-4 ? dz / d : 0;
    const ax = ux * t - g.vx, az = uz * t - g.vz, a = Math.hypot(ax, az), m = 17 * dt;
    g.vx += a > m ? ax / a * m : ax; g.vz += a > m ? az / a * m : az;
  }
  const lunge = (g, off, v) => { const q = Math.sign(off) * v * g.hand; g.vx = Math.cos(g.h) * q; g.vz = -Math.sin(g.h) * q; };
  function home(W, g, gx, s, d) { steer(g, gx - s * d, 0, 1.6, 1 / 60); g.h = M.wrap(M.turn(g.h, Math.atan2(-s, 0), 0.05)); }

  function pokePuck(W, g, k) {
    const st = g.stick;
    if (!st || g.t < 0.08) return;
    const [bx, , bz] = V.add(st.o, V.mul(R.x(st.f), 0.2)), d = Math.hypot(bx - k.x, bz - k.z);
    if (d < 0.38 && (!k.owner || W.rand() < 0.62 + 0.3 * g.a.agility)) {
      const c = k.owner, a = Math.atan2(k.x - g.x, k.z - g.z) + W.rand.range(-0.9, 0.9);
      k.owner = null; k.vx = Math.sin(a) * 6; k.vz = Math.cos(a) * 6; if (c) c.noGrab = 0.45;
      F.touch(W, g, 'stick'); F.fx('stick', { x: k.x, z: k.z, k: 0.7 }); g.poked = true; W.onSave(g, 'poke', null);
    } else if (d < 0.38) g.poked = true;
  }

  // ---- playing the puck behind the net -------------------------------------------------------------------------
  function wantsToPlay(W, g, k, gx, s, foe) {
    if (k.owner || k.held || g.team === undefined || W.shootLive || (k.x - gx) * s > 3.2 || Math.abs(k.x) < 18 || k.vx * s < 1 && (k.x - gx) * s < 0) return false;
    if (W.lastTouch && W.lastTouch.team === g.team && W.lastTouch.goalie) return false;
    // will it round the back of the net slowly enough, inside the trapezoid, with nobody on it?
    const v = Math.hypot(k.vx, k.vz), stop = v * v / (2 * tune.iceFriction);
    const back = (k.x - gx) * s > -9 && v < 15 && v > 2 && Math.abs(k.z) < 6;
    if (!back || foe < 7.5 || stop < (gx - k.x) * s) return false;
    const n = onNet(W, g, k);
    return !n.on && n.t < 3 && Math.abs(n.z) < 3.0 && Math.abs(n.z) > 1.15;
  }
  function playPuck(W, g, k, gx, s, foe, dt) {
    if (g.state !== 'play') { g.state = 'play'; g.t = 0; g.playZ = Math.sign(k.z || 1); }
    g.move = 'play';
    const sg = g.playZ, stop = [gx + s * 0.62, sg * 1.75], out = Math.abs(g.z) > 1.25 || (g.x - gx) * s > -0.05;
    if (g.t > 3.2 || foe < 3.2 || k.owner || (g.done && g.t > 0.4)) {        // back to the crease the way he came
      const inNet = Math.abs(g.z) < 0.8 && (gx - g.x) * s > 0.1;
      if (inNet) { g.state = 'set'; g.done = false; return; }
      if ((g.x - gx) * s > -0.2) steer(g, gx - s * 0.5, sg * 1.35, 5, dt); else steer(g, gx - s * 0.6, 0, 5, dt);
      g.h = M.wrap(M.turn(g.h, Math.atan2(k.x - g.x, k.z - g.z), 6 * dt));
      return;
    }
    if (!out) steer(g, gx - s * 0.12, sg * 1.42, 4.4, dt); else steer(g, stop[0], stop[1], 4, dt);
    g.h = M.wrap(M.turn(g.h, Math.atan2(k.x - g.x, k.z - g.z), 7 * dt));
    if (Math.hypot(k.x - g.x, k.z - g.z) < 1.15 && K.inTrapezoid(k.x, k.z) && !g.done) { // stop it and leave it for the defence
      F.touch(W, g, 'stick'); k.vx *= 0.12; k.vz *= 0.12; k.vy = 0; g.done = true; g.t = 0; F.fx('stick', { x: k.x, z: k.z, k: 0.4 });
    }
  }

  // ---- moving the body ---------------------------------------------------------------------------------------------
  F.goalieStep = function (W, g, dt) {
    watch(W, g, dt);
    brain(W, g, dt);
    look(g, dt);
    const T = g.T, base = MOVES[g.move] || MOVES.stance, low = g.s[S.P + 1] < 0.60;
    T.set(base);
    if (g.aim) reach(g, T, g.aim.x, g.aim.y);
    const c = Math.cos(g.h), n = Math.sin(g.h), vl = (c * g.vx - n * g.vz) * g.hand, vf = n * g.vx + c * g.vz, sp = Math.hypot(g.vx, g.vz);
    if (g.state === 'cover' && g.move === 'cover') {
      const k = W.puck, [lx, lz] = loc(g, k.x, k.z);
      if (k.held !== g) { const l = Math.min(1.05, Math.hypot(lx, lz)) / (Math.hypot(lx, lz) || 1); F.s3(T, S.HL, [lx * l, 0.07, Math.max(0.15, lz * l) - 0.08]); T[S.CY] += M.clamp(lx * 0.6, -0.6, 0.6); }
    }
    if ((g.move === 'stance' || g.move === 'tall') && !low) {                // shuffles and T-pushes show in his feet
      const q = M.clamp(vl / 3, -1, 1), a = Math.abs(q);
      g.phase = (g.phase + dt * (1.2 + sp * 0.9)) % 1;
      const w = Math.sin(g.phase * M.PI2) * M.sat(sp / 1.4) * (1 - a * 0.7);
      const lead = q > 0 ? S.AL : S.AR, trail = q > 0 ? S.AR : S.AL, lf = q > 0 ? S.FL : S.FR, sgn = Math.sign(q || 1);
      T[lead] += sgn * 0.06 * a; T[trail] -= sgn * 0.20 * a; T[lf] += sgn * 0.95 * a; T[S.HR] -= q * 0.10; T[S.P] += q * 0.05;
      T[S.AL + 2] += w * 0.07; T[S.AR + 2] -= w * 0.07; T[S.AL] += w * 0.03; T[S.AR] += w * 0.03;
      const track = M.clamp((g.eye.y || 0) * 0.25, 0, 0.2); T[S.HL + 1] += track; T[S.HRT + 1] += track * 0.7;
      T[S.P] += g.look * 0.10 * Math.sin(W.t * 1.7); T[S.CR] += g.look * 0.16 * Math.sin(W.t * 1.7);
      if (g.warn > W.t) { T[S.P + 1] -= 0.05; T[S.CP] += 0.05; }
      if (sp > 3.4 && vf > 2) T[S.CP] += 0.15;
    }
    if (g.state === 'slide') {                                              // the push leg trails, then snaps shut
      const trail = g.slideX > 0 ? S.AR : S.AL, k = 1 - M.ease(g.t / 0.32);
      T[trail] += -g.slideX * 0.16 * k; T[trail + 1] += 0.05 * k; T[trail + 2] -= 0.22 * k; T[S.HR] += -g.slideX * 0.10; T[S.CR] += -g.slideX * 0.06;
    }
    // chase the pose: a push of acceleration, then a ceiling on speed
    const r = rates(g), eager = 1 - Math.exp(-34 * dt);
    for (let i = 0; i < S.N; i++) {
      const want = M.clamp((T[i] - g.s[i]) * 21, -r[i], r[i]);
      g.sv[i] += (want - g.sv[i]) * eager;
      g.s[i] += g.sv[i] * dt;
    }
    // sliding: pads glide, blades bite
    const flat = g.s[S.P + 1] < 0.60 ? 2.4 : g.state === 'save' ? 5 : 0, fr = flat ? Math.max(0, sp - flat * dt) / (sp || 1) : 1;
    g.vx *= fr; g.vz *= fr;
    if (g.state === 'idle' && low) { g.vx *= 0.95; g.vz *= 0.95; }
    g.x += g.vx * dt; g.z += g.vz * dt;
    const s = side(W, g), gx = s * K.GOAL;
    if (!g.pulled && g.state !== 'play') { if ((gx - g.x) * s < 0.16 && Math.abs(g.z) < K.POST + 0.35) { g.x = gx - s * 0.16; g.vx *= 0.3; } if (Math.abs(g.z) > 0.95 && g.z * g.vz > 0) g.vz *= Math.exp(-9 * dt); if ((gx - g.x) * s > 1.9 && g.vx * s < 0) g.vx *= Math.exp(-9 * dt); g.z = M.clamp(g.z, -1.9, 1.9); } // he knows where his posts are
    if (g.pulled) { const b = K.boards(g.x, g.z); if (b.d < 0.3 && !g.leaving) { g.x += b.nx * (0.3 - b.d); g.z += b.nz * (0.3 - b.d); } }
    else if (g.state === 'play') netBox(g, gx, s);
    contact(W, g);
    pose(g, dt);
  };
  function netBox(g, gx, s) { // he goes round his own net, not through it
    const ex = (g.x - gx) * s, ez = Math.abs(g.z);
    if (ex > -0.2 && ex < K.NET_D + 0.25 && ez < K.POST + 0.25) { if (K.POST + 0.25 - ez < ex + 0.2) g.z = Math.sign(g.z || 1) * (K.POST + 0.25); else g.x = gx - s * 0.2; }
  }
  function look(g, dt) {
    const h = g.head, dx = h.tx - g.x, dz = h.tz - g.z, d = Math.hypot(dx, dz);
    const rel = M.clamp(M.wrap(Math.atan2(dx, dz) - g.h), -1.75, 1.75);
    h.yaw = M.wrap(M.turn(h.yaw, g.h + rel, tune.headTurn * 1.2 * dt));
    h.pitch = M.toward(h.pitch, M.clamp(Math.atan2(1.2 - h.ty, Math.max(0.5, d)), -0.3, 0.8), 6 * dt);
  }

  /** Bones, the stick, and the shapes the puck can hit, at this instant. */
  function pose(g, dt) {
    const right = g.hand < 0, sp = right ? F.mirror(g.s) : g.s;
    const root = { p: [g.x, 0, g.z], f: R.ry(g.h) };
    g.prev = g.bones; g.prevStick = g.stick;
    const b = (g.bones = F.solve(sp, root, { yaw: M.wrap(g.head.yaw - g.h), pitch: g.head.pitch - 0.05 }, true));
    if (!g.prev) g.prev = b;
    const hb = right ? B.handL : B.handR, hg = right ? B.handR : B.handL;
    // the stick hangs from the blocker hand and lies on the ice where he wants it
    const G = V.add(b.o[hb], R.apply(b.f[hb], [0, 0.088, -0.036]));
    g.hold = M.toward(g.hold, g.move === 'poke' ? 1.22 : g.move === 'play' ? 1.12 : g.move === 'diveR' ? 1.0 : 0.70, 5 * dt);
    const want = V.add(root.p, R.apply(root.f, F.g3(sp, S.ST)));
    let hx = want[0] - G[0], hz = want[2] - G[2], hl = Math.hypot(hx, hz) || 1e-4;
    const drop = M.clamp(G[1] - want[1], 0, g.hold * 0.985), run = Math.sqrt(g.hold * g.hold - drop * drop);
    const heel = [G[0] + hx / hl * run, G[1] - drop, G[2] + hz / hl * run];
    g.stick = F.stickFrame(heel, V.unit(V.sub(G, heel)), F.GOALIE_LIE);
    if (!g.prevStick) g.prevStick = g.stick;
    const c = (g.cols = []), q = right ? -1 : 1, o = b.o, f = b.f, p = g.prev.o, at = (i, off) => [V.add(o[i], R.apply(f[i], off)), V.add(p[i], R.apply(g.prev.f[i], off))];
    const box = (part, i, ctr, half) => { const [a, a0] = at(i, ctr); c.push({ box: true, part, o: a, o0: a0, f: f[i], h: half }); };
    const cap = (part, i, j, r) => c.push({ part, a: o[i], b: o[j], a0: p[i], b0: p[j], r });
    box('pad', B.shinL, [0, 0.153, 0.095], [0.142, 0.379, 0.052]); box('pad', B.shinR, [0, 0.153, 0.095], [0.142, 0.379, 0.052]);
    box('glove', hg, [0.018 * q, 0.112, -0.03], [0.145, 0.178, 0.065]); box('blocker', hb, [0, 0.015, 0.064], [0.104, 0.195, 0.022]);
    box('body', B.chest, [0, 0.09, 0.02], [0.245, 0.20, 0.17]); box('body', B.spine, [0, 0.03, 0.02], [0.215, 0.17, 0.16]);
    cap('arm', B.armL, B.foreL, 0.092); cap('arm', B.armR, B.foreR, 0.092); cap('arm', B.foreL, B.handL, 0.070); cap('arm', B.foreR, B.handR, 0.070);
    cap('leg', B.thighL, B.shinL, 0.118); cap('leg', B.thighR, B.shinR, 0.118);
    const [m, m0] = at(B.head, [0, 0.045, 0.03]); c.push({ part: 'mask', a: m, b: m, a0: m0, b0: m0, r: 0.158 });
    const st = g.stick, s0 = g.prevStick, u = [-Math.cos(F.GOALIE_LIE), Math.sin(F.GOALIE_LIE), 0], w = [Math.sin(F.GOALIE_LIE), Math.cos(F.GOALIE_LIE), 0];
    const pf = R.mul(st.f, R.of(w, u, V.cross(w, u))), pc = V.mul(u, 0.36);
    c.push({ box: true, part: 'stick', o: V.add(st.o, R.apply(st.f, pc)), o0: V.add(s0.o, R.apply(s0.f, pc)), f: pf, h: [0.047, 0.31, 0.014] });
    const bc = [0.185, 0.047, 0.005]; c.push({ box: true, part: 'stick', o: V.add(st.o, R.apply(st.f, bc)), o0: V.add(s0.o, R.apply(s0.f, bc)), f: st.f, h: [0.19, 0.048, 0.013] });
  }
  F.goaliePose = pose;

  // ---- puck against goalie --------------------------------------------------------------------------------------------
  const PR = 0.030, BOUNCE = { pad: 0.19, blocker: 0.30, body: 0.05, arm: 0.08, leg: 0.08, mask: 0.22, stick: 0.20, glove: 0.12 };
  F.goaliePuck = function (W, g, k, frac, h) {
    if (k.held || Math.hypot(k.x - g.x, k.z - g.z) > 2.1 || k.y > 2) return false;
    const P = [k.x, k.y + 0.013, k.z];
    for (const c of g.cols) {
      let n, depth, cv, lp = null;
      if (c.box) {
        const o = V.lerp(c.o0, c.o, frac), l = R.inv(c.f, V.sub(P, o)), q = [M.clamp(l[0], -c.h[0], c.h[0]), M.clamp(l[1], -c.h[1], c.h[1]), M.clamp(l[2], -c.h[2], c.h[2])], e = V.sub(l, q), d = V.len(e);
        if (d > PR) continue;
        if (d > 1e-6) { n = R.apply(c.f, V.mul(e, 1 / d)); depth = PR - d; } else { // inside: out through the face it came at
          const v = R.inv(c.f, [k.vx, k.vy, k.vz]); let bi = 2, bt = 1e9;
          for (let i = 0; i < 3; i++) { const s = -Math.sign(v[i] || 1), t = (c.h[i] - l[i] * s) / (Math.abs(v[i]) + 1e-3); if (t < bt) { bt = t; bi = i; } }
          const s = -Math.sign(v[bi] || 1), a = [0, 0, 0]; a[bi] = s; n = R.apply(c.f, a); depth = c.h[bi] - l[bi] * s + PR;
        }
        lp = l; cv = V.mul(V.sub(c.o, c.o0), 60);
      } else {
        const a = V.lerp(c.a0, c.a, frac), b = V.lerp(c.b0, c.b, frac), ab = V.sub(b, a), L = V.dot(ab, ab), t = L > 1e-9 ? M.sat(V.dot(V.sub(P, a), ab) / L) : 0, e = V.sub(P, V.mad(a, ab, t)), d = V.len(e);
        if (d > c.r + PR || d < 1e-6) continue;
        n = V.mul(e, 1 / d); depth = c.r + PR - d; cv = V.mul(V.sub(c.a, c.a0), 60);
      }
      const v = [k.vx - cv[0], k.vy - cv[1], k.vz - cv[2]], vn = V.dot(v, n), sp = V.len(v);
      k.x += n[0] * depth; k.y = Math.max(0, k.y + n[1] * depth); k.z += n[2] * depth;
      if (vn >= 0) return false;
      const live = W.live || W.shootLive, shot = k.shot;
      if (c.part === 'glove' && lp[2] < 0.035 && sp > 3 && live) {           // into the pocket?
        const q = g.hand < 0 ? -1 : 1, off = Math.hypot((lp[0] - 0.03 * q) / 0.13, (lp[1] - 0.118) / 0.16);
        if (off < 1.12 && W.rand() < 0.985 - 0.34 * off * off + 0.10 * (g.a.glove - 0.5) - (sp > 40 ? 0.06 : 0)) return secure(W, g, k, 'glove', shot, sp);
      }
      const soft = (c.part === 'body' || c.part === 'arm' || c.part === 'leg') && sp > 5 && live;
      let e = BOUNCE[c.part] * (c.part === 'pad' ? 1.25 - 0.55 * g.a.rebound : 1);
      const spin = W.rand.range(-0.06, 0.06);
      k.vx -= (1 + e) * vn * n[0]; k.vy -= (1 + e) * vn * n[1]; k.vz -= (1 + e) * vn * n[2];
      const tv = 0.80; k.vx *= tv; k.vy *= tv; k.vz *= tv; const ca = Math.cos(spin), sa = Math.sin(spin); [k.vx, k.vz] = [k.vx * ca - k.vz * sa, k.vx * sa + k.vz * ca];
      if (vn < -1.5) {
        F.fx(c.part === 'stick' ? 'stick' : c.part === 'mask' ? 'mask' : 'pad', { x: k.x, y: k.y, z: k.z, k: M.sat(-vn / 32) });
        F.touch(W, g, c.part === 'stick' || c.part === 'blocker' ? 'stick' : 'body');
        if (shot) { W.onSave(g, c.part, shot); k.shot = null; }
        g.readAt = W.t + 0.12;
        if (soft && W.rand() < 0.30 + 0.55 * g.a.rebound) return secure(W, g, k, 'body', null, sp);
      }
      return true;
    }
    return false;
  };
  function secure(W, g, k, how, shot, sp) {
    k.held = g; k.owner = null; k.vx = k.vy = k.vz = 0; k.shot = null; g.heldBy = how; g.held = 0; g.state = 'cover'; g.keep = how === 'glove' ? 0.45 : 0.15;
    F.fx(how === 'glove' ? 'glove' : 'pad', { x: k.x, y: k.y, z: k.z, k: M.sat(sp / 34) });
    F.touch(W, g, 'body', { control: true });
    if (shot) W.onSave(g, how, shot);
    return true;
  }
  /** The puck is his: covered, until the whistle or until he gives it to a defender. */
  F.goalieHolds = function (W, g, dt) {
    const k = W.puck, b = g.bones, hg = g.hand < 0 ? B.handR : B.handL, q = g.hand < 0 ? -1 : 1;
    g.held += dt;
    if (g.held < g.keep && g.heldBy === 'glove') g.move = g.callHold || g.move;
    const at = g.heldBy === 'glove' || g.held > 0.35 ? V.add(b.o[hg], R.apply(b.f[hg], [0.03 * q, 0.13, -0.055])) : V.add(b.o[B.chest], R.apply(b.f[B.chest], [0, -0.02, 0.20]));
    k.x = M.damp(k.x, at[0], 30, dt); k.y = Math.max(0, M.damp(k.y, at[1], 30, dt)); k.z = M.damp(k.z, at[2], 30, dt);
    if (!W.live && !W.shootLive) return;
    let foe = 99, mate = null, md = 9;
    for (const p of W.skaters) { const d = Math.hypot(p.x - g.x, p.z - g.z); if (p.team !== g.team) foe = Math.min(foe, d); else if (d < md) { md = d; mate = p; } }
    if (W.shootLive) { if (g.held > 0.25) W.onFreeze(g, true); return; }
    if (g.held > 0.55 || foe < 1.8 && g.held > 0.25) {
      if (foe > 6.5 && mate && g.a.puck > 0.35 && g.held < 0.9) {            // nobody near: keep it moving
        k.held = null; const a = Math.atan2(mate.x - g.x, mate.z - g.z); k.x = g.x + Math.sin(a) * 0.7; k.z = g.z + Math.cos(a) * 0.7; k.y = 0.02; k.vx = Math.sin(a) * 5; k.vz = Math.cos(a) * 5; g.state = 'after'; g.t = 0; F.touch(W, g, 'stick');
      } else W.onFreeze(g, foe < 4);
    }
  };

  /** Skaters and the goalie. */
  function contact(W, g) {
    for (const p of W.skaters) {
      const dx = p.x - g.x, dz = p.z - g.z, d = Math.hypot(dx, dz), r = 0.68;
      if (d > r || d < 1e-5) continue;
      const nx = dx / d, nz = dz / d, vn = (p.vx - g.vx) * nx + (p.vz - g.vz) * nz;
      p.x += nx * (r - d); p.z += nz * (r - d);
      if (vn < 0) { p.vx -= vn * nx * 1.05; p.vz -= vn * nz * 1.05; if (vn < -1.6) { g.x += nx * vn * 0.012; g.z += nz * vn * 0.012; if (p.team !== g.team) { g.bumped = W.t; W.onGoalieContact(g, p, -vn); } if (vn < -5 && !p.down) F.knock(W, p, nx, nz, -vn); } }
    }
  }
})(globalThis.FSH);
