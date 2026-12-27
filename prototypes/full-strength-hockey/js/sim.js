// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
'use strict';
// The ice: skating on edges, sticks, the puck, nets, boards and hits. It runs on the fixed step
// and knows nothing about drawing. Who wants what comes from js/ai.js or a person's hands.
(function (F) {
  const { M, V, R, tune } = F, K = F.RINK, D = Math.PI / 180, G = 9.81;

  // ---- people --------------------------------------------------------------------------------
  /** A skater ready for the ice, from his roster entry. */
  F.makeSkater = (info, team) => ({
    info, team, id: info.num, key: team * 100 + info.num, hand: info.hand, a: info.a, mass: 78 + info.weight * 24,
    pk: { t: -9, x: 0, z: 0, vx: 0, vz: 0 }, checking: 0, brace: 0, hitCool: 0, hold: 0, gotAt: -9, guard: null, slot: info.pos, job: null,
    x: 0, z: 0, vx: 0, vz: 0, h: 0, ax: 0, az: 0, legs: 1, shift: 0,
    wish: { x: 0, z: 0, hustle: false, brake: false }, face: null,       // what he wants to do
    bs: 0.5, bf: 1.05, by: 0, vs: 0, vf: 0, vy: 0,                       // blade: side, forward, height in body axes
    bx: 0, bz: 0, bvx: 0, bvz: 0, ts: 0.5, tf: 1.05, ty: 0,             // blade in the world; its target
    deke: 0, dekeF: 0, protect: 0, one: 0,                               // stickhandling, shielding, one hand on the stick
    head: { yaw: 0, pitch: 0.2, tx: 0, tz: 0, up: false, down: false, ty: 1 },
    act: null, stagger: 0, down: null, noGrab: 0, noAct: 0, poke: 0, immune: 0,
    phase: info.num * 0.37 % 1, drive: 0, back: 0, stop: 0, stopSide: 1, cross: 0, twist: 0, pump: 0, crouch: 0, pitch: 0,
    seen: {}, role: info.pos, on: false, stats: { g: 0, a: 0, sog: 0, hits: 0, toi: 0, pim: 0, blk: 0, fow: 0, fol: 0, pm: 0 },
  });

  F.toWorld = (p, s, f) => { const n = Math.sin(p.h), c = Math.cos(p.h); return [p.x + c * s * p.hand + n * f, p.z - n * s * p.hand + c * f]; };
  F.toBody = (p, x, z) => { const n = Math.sin(p.h), c = Math.cos(p.h), dx = x - p.x, dz = z - p.z; return [(c * dx - n * dz) * p.hand, n * dx + c * dz]; };
  /** Can this head see that spot? 0 no, 0.5 in the corner of the eye, 1 clearly. */
  F.sees = (p, x, z) => {
    const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
    if (d < 0.7) return 1;
    const a = Math.abs(M.wrap(Math.atan2(dx, dz) - p.head.yaw)) / D;
    const see = p.head.down ? tune.seeAngle * 0.55 : tune.seeAngle, foc = tune.focusAngle;
    if (p.head.down && d > 7) return a < foc * 0.6 ? 0.5 : 0;
    return a < foc ? 1 : a < see ? 0.5 : 0;
  };

  // ---- skating -----------------------------------------------------------------------------------
  function skate(p, dt) {
    const w = p.wish, a = p.a, sp = Math.hypot(p.vx, p.vz), carry = F.W.puck.owner === p;
    const legs = 1 - tune.tiredLoss * (1 - M.sat(p.legs * 1.6));
    const fx = Math.sin(p.h), fz = Math.cos(p.h);
    const vdx = sp > 0.25 ? p.vx / sp : fx, vdz = sp > 0.25 ? p.vz / sp : fz;
    const facing = vdx * fx + vdz * fz;                                   // 1 forwards, -1 backwards
    let top = tune.topSpeed * (0.90 + 0.20 * a.speed) * legs * (w.hustle ? 1 : tune.cruise) * (carry ? tune.carrySpeed : 1) * (p.hurt ? 0.36 : 1);
    top *= facing < -0.2 ? tune.backSpeed : facing < 0.45 ? 0.86 : 1;
    if (p.head.up && carry) top *= 0.97;
    if (p.act && p.act.slow) top *= p.act.slow;
    let wl = Math.hypot(w.x, w.z), ax = 0, az = 0, brake = false;
    if (p.stagger > 0) wl *= 0.25;
    if (p.down) {                                                        // sliding on the ice
      const s = Math.max(0, sp - 2.1 * dt) / (sp || 1);
      p.vx *= s; p.vz *= s;
    } else {
      const ux = wl > 0.05 ? w.x / wl : 0, uz = wl > 0.05 ? w.z / wl : 0, m = Math.min(1, wl);
      const cos = ux * vdx + uz * vdz;
      let al, an = 0;
      const nx = vdz, nz = -vdx;                                          // left of the way he moves
      const slowing = wl < 0.05;
      if (slowing) al = w.brake ? -tune.stopDecel : -tune.glide - 0.03 * sp;
      else if (cos < -0.35 && sp > 2.2) { al = -tune.stopDecel; an = (ux * nx + uz * nz) * 2.5; brake = true; }
      else {
        const dvx = ux * top * m - p.vx, dvz = uz * top * m - p.vz;
        const long = dvx * vdx + dvz * vdz, lat = dvx * nx + dvz * nz;
        const grip = tune.grip * (0.86 + 0.28 * a.edges) * (0.42 + 0.58 * Math.min(1, sp / 4)) * (facing < -0.2 ? 0.86 : 1);
        an = M.clamp(lat * 7, -grip, grip);
        const load = Math.abs(an) / grip;
        const push = tune.accel * (0.88 + 0.24 * a.accel) * legs * (1 + 0.28 * Math.max(0, 1 - sp / 3)) * Math.max(0, 1 - Math.pow(sp / Math.max(top, 0.1), 2.2)) * (1 - 0.42 * load);
        al = long > 0 ? Math.min(long * 5, push) : Math.max(long * 3, w.brake ? -tune.stopDecel : -2.6);
        al -= 0.055 * Math.abs(an);
        if (sp < 1.2) { ax = M.clamp(dvx * 6, -push - 2, push + 2); az = M.clamp(dvz * 6, -push - 2, push + 2); al = an = 0; }
      }
      if (w.brake && sp > 1.5) brake = true;
      if (p.stagger > 0) { al = Math.min(al, 0); an *= 0.4; brake = false; }
      ax += vdx * al + nx * an; az += vdz * al + nz * an;
      if (al < 0 && slowing && -al * dt > sp) { ax = -p.vx / dt; az = -p.vz / dt; }
      p.vx += ax * dt; p.vz += az * dt;
      // the body turns to where he looks to go, or to what he has to face
      let want = p.face;
      if (want === null) want = sp > 1.4 && !brake ? Math.atan2(p.vx + ux * 2.4, p.vz + uz * 2.4) : wl > 0.05 ? Math.atan2(ux, uz) : p.h;
      const rate = tune.turnRate * (0.85 + 0.3 * a.edges) * (1 - 0.42 * Math.min(1, sp / 9)) * (p.stagger > 0 ? 0.3 : 1) * (p.act && p.act.turn !== undefined ? p.act.turn : 1);
      p.h = M.wrap(M.turn(p.h, want, rate * dt));
    }
    p.x += p.vx * dt; p.z += p.vz * dt;
    // tired legs
    const effort = p.down ? 0 : wl > 0.1 ? (w.hustle ? tune.tireHustle : tune.tireCruise) * Math.min(1, 0.25 + sp / 8) : tune.tireCruise * 0.3;
    p.legs = M.clamp(p.legs - effort * (1.25 - 0.5 * a.stamina) * dt, 0, 1);
    // what the animation reads
    const sp2 = Math.hypot(p.vx, p.vz), long = p.vx * Math.sin(p.h) + p.vz * Math.cos(p.h);
    const bodyL = ax * Math.cos(p.h) - az * Math.sin(p.h), bodyF = ax * Math.sin(p.h) + az * Math.cos(p.h);
    p.ax = M.damp(p.ax, bodyL, 9, dt); p.az = M.damp(p.az, bodyF, 8, dt);
    const working = p.down || p.stagger > 0 || brake ? 0 : wl > 0.1 ? M.clamp(0.25 + (ax * vdx + az * vdz) * 0.18 + (w.hustle ? 0.30 : 0.05), 0, 1) : 0;
    p.drive = M.damp(p.drive, working, 6, dt);
    p.back = M.damp(p.back, sp2 > 0.8 && long < -0.35 * sp2 ? 1 : 0, 9, dt);
    if (brake && sp2 > 1.6) {
      if (Math.abs(p.stop) < 0.05) p.stopSide = (p.vx * Math.cos(p.h) - p.vz * Math.sin(p.h)) > 0 ? -1 : 1;
      p.stop = M.toward(p.stop, p.stopSide, dt * 7);
      if (sp2 > 2.6) F.fx('spray', { x: p.x + vdx * 0.25, z: p.z + vdz * 0.25, vx: p.vx, vz: p.vz, k: Math.min(1, sp2 / 8) });
    } else p.stop = M.toward(p.stop, 0, dt * 6);
    const xo = Math.abs(p.ax) > 3.4 && sp2 > 3 && p.back < 0.5 && !brake && wl > 0.1 ? Math.sign(p.ax) : 0;
    p.cross = M.damp(p.cross, xo, 6, dt);
    p.phase = (p.phase + dt * (0.55 + 0.95 * p.drive + 0.35 * Math.abs(p.cross)) * (sp2 > 0.4 ? 1 : 0.2)) % 1;
    p.pump = M.damp(p.pump, p.one, 6, dt);
  }

  // ---- the stick -------------------------------------------------------------------------------------
  function blade(p, dt) {
    const free = !p.down && !(p.stagger > 0.25), w = tune.bladeSpring * (0.85 + 0.3 * p.a.hands) * (p.act && p.act.quick ? p.act.quick : 1);
    const s = free ? p.ts : 0.55, f = free ? p.tf : 0.9, y = free ? p.ty : 0;
    const max = 13 * (p.act && p.act.quick ? p.act.quick : 1);
    const go = (x, v, t) => { v += (w * w * (t - x) - 2 * w * 0.92 * v) * dt; v = M.clamp(v, -max, max); return [x + v * dt, v]; };
    [p.bs, p.vs] = go(p.bs, p.vs, s); [p.bf, p.vf] = go(p.bf, p.vf, f); [p.by, p.vy] = go(p.by, p.vy, y);
    if (p.by < 0) { p.by = 0; p.vy = 0; }
    const [bx, bz] = F.toWorld(p, p.bs, p.bf);
    p.bvx = (bx - p.bx) / dt; p.bvz = (bz - p.bz) / dt;
    if (Math.hypot(p.bvx, p.bvz) > 40) { p.bvx = p.vx; p.bvz = p.vz; }
    // no reaching through the boards
    const b = K.boards(bx, bz);
    p.bx = b.d < 0.06 ? bx + b.nx * (0.06 - b.d) : bx; p.bz = b.d < 0.06 ? bz + b.nz * (0.06 - b.d) : bz;
  }
  F.placeBlade = p => { const [x, z] = F.toWorld(p, p.bs, p.bf); p.bx = x; p.bz = z; p.bvx = p.vx; p.bvz = p.vz; };

  /** Where the blade rests: on the puck when he has it, towards it when it is near, else ahead of him. */
  function stickhandle(p, dt) {
    const k = F.W.puck;
    p.one = M.damp(p.one, 0, 5, dt);
    if (p.act) return;                                                   // js/moves.js drives it
    if (k.owner === p) {
      p.hold = (p.hold || 0) + dt;
      const sp = Math.hypot(p.vx, p.vz), up = p.head.up, busy = up ? 0.35 : 1;
      const beat = Math.sin(p.hold * (5.0 + 3.0 * p.a.hands) * (up ? 0.7 : 1)) * 0.17 * busy * (1 - 0.35 * M.sat((sp - 6) / 4));
      const shield = p.protect;
      p.ts = M.lerp(0.44 + beat + p.deke, shield > 0 ? 0.92 : -0.42, Math.abs(shield));
      p.tf = M.lerp(1.10 + 0.10 * M.sat(sp / 9) + p.dekeF - Math.abs(p.deke) * 0.16, 0.55, Math.abs(shield));
      p.ty = 0;
      p.twist = M.damp(p.twist, (0.22 + p.deke * 0.35 - shield * 0.1) * p.hand, 9, dt);
      p.pitch = M.damp(p.pitch, up ? -0.06 : 0.05, 6, dt);
      return;
    }
    p.hold = 0;
    const dx = k.x - p.x, dz = k.z - p.z, d = Math.hypot(dx, dz), loose = !k.owner && !k.held;
    let s = 0.40, f = 1.12, y = 0;
    if (loose && d < tune.reach + 1.4 && k.y < 0.5) {                    // meet the puck where it is going
      const q = M.clamp((d - 0.8) / Math.max(6, Math.hypot(k.vx, k.vz)), 0, 0.16);
      const [bs, bf] = F.toBody(p, k.x + (k.vx - p.vx * 0.5) * q, k.z + (k.vz - p.vz * 0.5) * q), l = Math.hypot(bs, bf) || 1;
      const r = Math.min(l, tune.reach + 0.12);
      if (bf > -0.35) { s = (bs / l) * r; f = (bf / l) * r; }
      if (l > tune.reach) p.one = 1;
    } else if (p.guard) {                                                // a defender's stick in the lane
      const [bs, bf] = F.toBody(p, p.guard[0], p.guard[1]), l = Math.hypot(bs, bf) || 1, r = Math.min(l, tune.reach);
      if (bf > 0.1) { s = (bs / l) * r; f = (bf / l) * r; }
    } else if (p.drive > 0.6 && p.wish.hustle) { p.one = 1; s = 0.34; f = 1.02; y = 0.10; }
    p.ts = s; p.tf = f; p.ty = y;
    p.twist = M.damp(p.twist, M.clamp(0.16 + (s - 0.4) * 0.35, -0.4, 0.6) * p.hand, 7, dt);
    p.pitch = M.damp(p.pitch, 0, 6, dt);
  }

  // ---- heads --------------------------------------------------------------------------------------------
  /** Turn the head to its target as fast as a neck allows, and keep a note of whom he has seen. */
  function look(p, dt) {
    const h = p.head, dx = h.tx - p.x, dz = h.tz - p.z, d = Math.hypot(dx, dz);
    if (d > 0.05) {
      const body = p.h + p.twist * 0.6, rel = M.clamp(M.wrap(Math.atan2(dx, dz) - body), -1.35, 1.35);
      h.yaw = M.wrap(M.turn(h.yaw, body + rel, tune.headTurn * dt));
      const back = M.clamp(M.wrap(h.yaw - body), -1.4, 1.4);
      h.yaw = M.wrap(body + back);
      const pit = M.clamp(Math.atan2(1.55 - (h.ty || 0), Math.max(0.6, d)), -0.35, 0.95);
      h.pitch = M.toward(h.pitch, pit, tune.headTurn * 0.6 * dt);
    }
    h.down = h.pitch > 0.62;
  }
  /** Ten times a second: what each head has in view. */
  function notice(p, W) {
    for (const q of W.skaters) if (q !== p && F.sees(p, q.x, q.z)) { const m = p.seen[q.key] || (p.seen[q.key] = {}); m.t = W.t; m.x = q.x; m.z = q.z; m.vx = q.vx; m.vz = q.vz; m.q = q; }
    const k = W.puck;
    if (k.owner === p || F.sees(p, k.x, k.z)) { p.pk.t = W.t; p.pk.x = k.x; p.pk.z = k.z; p.pk.vx = k.vx; p.pk.vz = k.vz; }
  }
  F.lastSaw = (p, q, W) => { const m = p.seen[q.key]; return m ? W.t - m.t : 99; };

  // ---- the puck --------------------------------------------------------------------------------------------
  F.makePuck = () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, owner: null, held: null, spin: 0, ang: 0, tilt: 0, tiltA: 0, inNet: 0, shot: null, free: 0, still: 0,
    out: false, counted: false, wobble: 0, pass: null, hand: null, direct: false, shotPost: 0 });

  function touch(W, p, kind, o = {}) {
    const k = W.puck;
    k.direct = kind === 'stick' && !o.control;
    if (W.rules) W.rules.touch(Object.assign({ team: p.team, id: p.id, kind, x: k.x, z: k.z, y: k.y, goalie: !!p.goalie, control: false }, o));
    W.lastTouch = p;
  }
  F.touch = touch;

  /** Give a skater the puck. */
  function take(W, p) {
    const k = W.puck;
    k.owner = p; k.held = null; k.vy = 0; k.shot = null; k.inNet = 0;
    p.hold = 0; p.gotAt = W.t;
    touch(W, p, 'stick', { control: true, faceoff: false });
    F.fx('stick', { x: k.x, z: k.z, k: 0.25 });
    W.onTake(p);
  }
  /** Let it go with a velocity. */
  function release(W, p, vx, vy, vz, o = {}) {
    const k = W.puck;
    k.owner = null; k.vx = vx; k.vy = vy; k.vz = vz; k.free = 0;
    if (vy > 0) k.y = Math.max(k.y, 0.02);
    k.spin = 28 * p.hand;
    p.noGrab = o.wait || 0.32;
    k.shot = o.shot || null;
    touch(W, p, o.kind || 'stick', { faceoff: o.faceoff });
  }
  F.release = release; F.take = take;

  function carried(W, dt) {
    const k = W.puck, p = k.owner, n = 4, h = dt / n;
    const grip = (p.head.up ? tune.headsUpGrip : 1) * (0.8 + 0.4 * p.a.hands) * (p.stagger > 0 ? 0.35 : 1);
    const soft = M.sat(1 - (W.t - p.gotAt) / 0.45);                      // soft hands: the blade gives as the puck arrives
    const w = 24 * grip + 8, max = tune.holdForce * grip * (1 + 1.2 * soft);
    const spot = p.act && p.act.spot ? F.toWorld(p, p.act.spot[0], p.act.spot[1]) : null; // winding up: it slides beside him
    const tx = spot ? spot[0] : p.bx, tz = spot ? spot[1] : p.bz, tvx = spot ? p.vx : p.bvx, tvz = spot ? p.vz : p.bvz;
    for (let i = 0; i < n; i++) {
      const ex = tx - k.x, ez = tz - k.z;
      let ax = w * w * ex + 1.9 * w * (tvx - k.vx), az = w * w * ez + 1.9 * w * (tvz - k.vz);
      const a = Math.hypot(ax, az);
      if (a > max) { ax *= max / a; az *= max / a; }
      k.vx += ax * h; k.vz += az * h; k.x += k.vx * h; k.z += k.vz * h;
    }
    k.y = M.damp(k.y, 0, 20, dt); k.vy = 0;
    const b = K.boards(k.x, k.z);
    if (b.d < K.PUCK_R) { k.x += b.nx * (K.PUCK_R - b.d); k.z += b.nz * (K.PUCK_R - b.d); }
    if (Math.hypot(tx - k.x, tz - k.z) > tune.loseDistance * (1 + 1.4 * soft * (p.stagger > 0 ? 0 : 1))) { k.owner = null; p.noGrab = 0.12; touch(W, p, 'stick'); }
  }

  /** The posts, bar and mesh of one net. Returns true once the puck is wholly over the line. */
  function net(W, k, px, py, pz, s, h) {
    if (W.nets[s > 0 ? 1 : 0].off) return false;
    const gx = s * K.GOAL, r = K.POST_R + 0.03;
    // posts and bar: round steel
    for (const pz1 of [-K.POST, K.POST]) {
      const dx = k.x - gx, dz = k.z - pz1, d = Math.hypot(dx, dz);
      if (d < r && k.y < K.BAR + 0.03 && d > 1e-6) {
        const nx = dx / d, nz = dz / d, vn = k.vx * nx + k.vz * nz;
        k.x = gx + nx * r; k.z = pz1 + nz * r;
        if (vn < 0) { k.vx -= (1 + tune.postBounce) * vn * nx; k.vz -= (1 + tune.postBounce) * vn * nz; if (vn < -4) { F.fx('post', { x: gx, z: pz1, y: k.y, k: M.sat(-vn / 30) }); k.shotPost = W.t; } }
      }
    }
    if (Math.abs(k.z) < K.POST) {
      const dx = k.x - gx, dy = k.y - K.BAR, d = Math.hypot(dx, dy);
      if (d < r && d > 1e-6) {
        const nx = dx / d, ny = dy / d, vn = k.vx * nx + k.vy * ny;
        k.x = gx + nx * r; k.y = K.BAR + ny * r;
        if (vn < 0) { k.vx -= (1 + tune.postBounce) * vn * nx; k.vy -= (1 + tune.postBounce) * vn * ny; if (vn < -4) F.fx('post', { x: gx, z: k.z, y: K.BAR, k: M.sat(-vn / 30) }); }
      }
    }
    // the mesh: sides, back and top give way and swallow the speed
    const e = (k.x - gx) * s, pe = (px - gx) * s;                       // depth behind the line
    const depth = M.lerp(K.NET_D, K.NET_TOP, M.sat(k.y / K.BAR)), side = z => M.lerp(K.POST, K.NET_BACK, M.sat(z / K.NET_D));
    const inside = k.inNet === s;
    if (!inside && pe <= 0.02 && e > 0.02 && Math.abs(k.z) < K.POST - 0.01 && k.y < K.BAR - 0.01) k.inNet = s; // through the mouth
    if (k.inNet === s) {
      if (e > depth - 0.03) { k.x = gx + s * (depth - 0.03); k.vx = -k.vx * 0.12; k.vz *= 0.35; k.vy *= 0.4; F.fx('mesh', { x: k.x, y: k.y, z: k.z, side: s }); }
      const w = side(e) - 0.03;
      if (Math.abs(k.z) > w) { k.z = Math.sign(k.z) * w; k.vz *= -0.15; k.vx *= 0.5; }
      if (k.y > K.BAR - 0.04) { k.y = K.BAR - 0.04; k.vy = -Math.abs(k.vy) * 0.15; }
      const f = Math.exp(-2.2 * h); k.vx *= f; k.vz *= f;
      if (e < -0.03) k.inNet = 0;
      return e > K.PUCK_R + 0.03;
    }
    if (e > 0.03 && e < depth && Math.abs(k.z) < side(e) && k.y < K.BAR) { // from outside: off the mesh
      const outZ = side(e) - Math.abs(k.z), outX = depth - e;
      if (outZ < outX) { k.z = Math.sign(k.z || 1) * (side(e) + 0.01); k.vz = -k.vz * 0.18; k.vx *= 0.8; } else { k.x = gx + s * (depth + 0.01); k.vx = -k.vx * 0.18; k.vz *= 0.8; }
      if (k.y > 0.9 && k.vy < 0) { k.vy *= -0.1; }
    }
    return false;
  }

  function wall(W, k) {
    const b = K.boards(k.x, k.z);
    if (b.d >= K.PUCK_R) return;
    const top = K.glass(k.x), bench = k.z < 0 && Math.abs(k.x) < 9.6 && Math.abs(k.x) > 1.2 && b.nz > 0.9;
    if (k.y > top || (bench && k.y > K.BOARD)) {
      if (b.d < -0.3 && !k.out) { k.out = true; W.puckOut(bench && k.y < top ? 'bench' : 'glass'); }
      return;
    }
    const vn = k.vx * b.nx + k.vz * b.nz, e = k.y < K.BOARD ? tune.boardBounce : tune.glassBounce;
    k.x += b.nx * (K.PUCK_R - b.d); k.z += b.nz * (K.PUCK_R - b.d);
    if (vn >= 0) return;
    const tx = -b.nz, tz = b.nx, vt = (k.vx * tx + k.vz * tz) * 0.93 + k.spin * 0.006;
    const lively = Math.max(0.05, e / (1 - vn / 28) + W.rand.range(-0.03, 0.03));   // boards swallow a hard shot
    k.vx = tx * vt - b.nx * vn * lively; k.vz = tz * vt - b.nz * vn * lively;
    k.spin *= 0.6;
    if (-vn > 1.2) F.fx(k.y < K.BOARD ? 'boards' : 'glass', { x: k.x, z: k.z, y: k.y, k: M.sat(-vn / 26) });
  }

  /** Bodies and sticks in the way of a loose puck. */
  function obstacles(W, k, h) {
    for (const p of W.skaters) {
      if (p.noGrab > 0.18 && W.lastTouch === p) continue;
      const dx = k.x - p.x, dz = k.z - p.z, d = Math.hypot(dx, dz);
      if (d > 1.1) continue;
      const lying = p.down && p.down.k > 0.4 || (p.act && p.act.k === 'block');
      if (lying) {
        const L = 0.85, ax = Math.cos(p.h), az = -Math.sin(p.h), q = M.segDist(k.x, k.z, p.x - ax * L, p.z - az * L, p.x + ax * L, p.z + az * L);
        if (q.d < 0.20 && k.y < 0.42) return bounce(W, k, p, (k.x - (p.x + ax * L * (2 * q.t - 1))) / (q.d || 1), 0, (k.z - (p.z + az * L * (2 * q.t - 1))) / (q.d || 1), 0.18, 0.21 - q.d);
        continue;
      }
      if (k.y > 1.55) continue;
      const body = k.y > 0.85;
      if (body ? d < 0.27 : false) return bounce(W, k, p, dx / (d || 1), 0, dz / (d || 1), 0.16, 0.28 - d);
      if (!body) for (const q of [-1, 1]) {                              // two legs with daylight between them
        const lx = p.x + Math.cos(p.h) * q * 0.17, lz = p.z - Math.sin(p.h) * q * 0.17, ex = k.x - lx, ez = k.z - lz, e = Math.hypot(ex, ez);
        if (e < 0.115) return bounce(W, k, p, ex / (e || 1), 0, ez / (e || 1), 0.24, 0.118 - e);
      }
    }
    return false;
  }
  function bounce(W, k, p, nx, ny, nz, e, push) {
    const vx = k.vx - p.vx, vy = k.vy, vz = k.vz - p.vz, vn = vx * nx + vy * ny + vz * nz;
    k.x += nx * push; k.z += nz * push;
    if (vn >= 0) return false;
    k.vx -= (1 + e) * vn * nx; k.vz -= (1 + e) * vn * nz; k.vy *= 0.5;
    const drop = k.shot && -vn > 14;
    touch(W, p, 'body');
    F.fx('body', { x: k.x, z: k.z, k: M.sat(-vn / 30) });
    if (drop && k.shot.by.team !== p.team) { p.stats.blk++; W.stats[p.team].blocks++; if (k.shot) k.shot.blocked = true; W.onBlock(p, -vn); }
    k.shot = null;
    return true;
  }

  /** Any stick that can play a loose puck: pick it up, or get a piece of it. */
  function sticks(W, k) {
    if (k.y > 1.6) return;
    let best = null, bd = 9;
    for (const p of W.skaters) {
      if (p.noGrab > 0 || p.down || p.stagger > 0.2) continue;
      if (p.act && !p.act.grab) continue;
      const d = Math.hypot(p.bx - k.x, p.bz - k.z), up = Math.abs(k.y - p.by);
      const theirs = k.pass && k.pass.by.team !== p.team;                  // somebody else's pass: he has to react to it
      const rad = (0.20 + 0.08 * p.a.hands) * (theirs ? (k.free < 0.16 ? 0.45 : 0.75) : 1);
      if (d < rad && up < 0.16 && d < bd) { best = p; bd = d; }
    }
    if (!best) return;
    const p = best, rvx = k.vx - p.bvx * 0.6 - p.vx * 0.4, rvz = k.vz - p.bvz * 0.6 - p.vz * 0.4, rv = Math.hypot(rvx, rvz);
    const saw = F.sees(p, k.x, k.z), limit = tune.catchSpeed * (0.72 + 0.5 * p.a.hands) * (saw ? 1 : 0.5) * (k.y > 0.05 ? 0.8 : 1) * (k.pass && k.pass.by.team !== p.team ? 0.55 : 1);
    // two sticks on it: nobody has it yet
    const rival = W.skaters.find(q => q.team !== p.team && !q.down && q.noGrab <= 0 && Math.hypot(q.bx - k.x, q.bz - k.z) < 0.24);
    if (rival && k.free < 0.8 && W.rand() < 0.6) {
      const w = W.rand() < 0.5 + 0.3 * (p.a.strength - rival.a.strength) ? p : rival, a = w.h + W.rand.range(-1.2, 1.2), v = W.rand.range(1.5, 4);
      k.vx = k.vx * 0.3 + Math.sin(a) * v; k.vz = k.vz * 0.3 + Math.cos(a) * v; w.noGrab = 0.04; rival.noGrab = Math.max(rival.noGrab, 0.10);
      touch(W, w, 'stick'); F.fx('stick', { x: k.x, z: k.z, k: 0.4 });
      return;
    }
    if (rv < limit * 0.62 || (rv < limit && W.rand() > (rv / limit - 0.62) * 0.9)) return take(W, p);
    // too hot to hold: it glances off the blade
    const nx = (k.x - p.bx) / (bd || 1), nz = (k.z - p.bz) / (bd || 1), vn = Math.min(0, rvx * nx + rvz * nz), sp = Math.hypot(k.vx, k.vz);
    k.vx = (k.vx - 1.25 * vn * nx) * 0.62; k.vz = (k.vz - 1.25 * vn * nz) * 0.62;
    const a = Math.atan2(k.vx, k.vz) + W.rand.range(-0.35, 0.35), v = Math.max(1, Math.hypot(k.vx, k.vz));
    k.vx = Math.sin(a) * v; k.vz = Math.cos(a) * v;
    if (sp > 16) k.vy = Math.max(k.vy, W.rand.range(0, 2.4));
    p.noGrab = 0.16;
    touch(W, p, 'stick'); F.fx('stick', { x: k.x, z: k.z, k: 0.5 });
  }

  function flight(W, dt) {
    const k = W.puck, sp = Math.hypot(k.vx, k.vy, k.vz), near = Math.abs(k.x) > 22;
    const n = M.clamp(Math.ceil(sp * dt / (near ? 0.022 : 0.05)), 4, 40), h = dt / n;
    let goal = 0;
    for (let i = 0; i < n; i++) {
      const px = k.x, py = k.y, pz = k.z;
      if (k.y > 0.0005 || k.vy > 0) {
        k.vy -= G * h; const dr = 1 - 0.0035 * sp * h * 4; k.vx *= dr; k.vz *= dr;
      } else {
        const v = Math.hypot(k.vx, k.vz), f = Math.max(0, v - tune.iceFriction * h) / (v || 1);
        k.vx *= f; k.vz *= f;
      }
      k.x += k.vx * h; k.y += k.vy * h; k.z += k.vz * h;
      if (k.y < 0) {
        k.y = 0;
        if (k.vy < -0.9) { F.fx('ice', { x: k.x, z: k.z, k: M.sat(-k.vy / 8) }); k.vy = -k.vy * tune.iceBounce; k.vx *= 0.94; k.vz *= 0.94; k.wobble = 0.35; } else k.vy = 0;
      }
      if (k.out) continue;
      wall(W, k);
      if (near) {
        const s = Math.sign(k.x), over = net(W, k, px, py, pz, s, h);
        if (over && !k.counted) { goal = s; k.counted = true; }
        for (const g of W.goalies) if (g && F.goaliePuck(W, g, k, (i + 1) / n, h)) break;
        if (k.held) break;
      }
      if (i % 2 === 0) obstacles(W, k, h);
    }
    k.ang += k.spin * dt; k.spin *= Math.exp(-0.4 * dt); k.free += dt;
    if (k.wobble) k.wobble = Math.max(0, k.wobble - dt * 0.6);
    if (!k.held && !k.out) sticks(W, k);
    if (goal) W.onGoalLine(goal);
  }

  // ---- bodies meeting ----------------------------------------------------------------------------------------
  const RAD = 0.36;
  function bump(W, a, b) {
    const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
    const ra = a.down ? 0.30 : RAD, rb = b.down ? 0.30 : RAD;
    if (d >= ra + rb || d < 1e-6) return;
    const nx = dx / d, nz = dz / d, over = ra + rb - d, ma = a.mass, mb = b.mass, tot = ma + mb;
    a.x -= nx * over * mb / tot; a.z -= nz * over * mb / tot; b.x += nx * over * ma / tot; b.z += nz * over * ma / tot;
    const vn = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;                  // negative: closing
    if (vn >= 0) return;
    if (a.down || b.down) { a.vx += vn * nx * 0.25; a.vz += vn * nz * 0.25; b.vx -= vn * nx * 0.25; b.vz -= vn * nz * 0.25; return; }
    const same = a.team === b.team, hitA = !same && a.checking > 0, hitB = !same && b.checking > 0;
    let close = -vn;
    const drive = tune.checkDrive * ((hitA ? 0.7 + 0.6 * a.a.strength : 0) + (hitB ? 0.7 + 0.6 * b.a.strength : 0));
    const j = ((1.12 * close + drive) * ma * mb) / tot;
    const da = j / ma, db = j / mb;
    a.vx -= nx * da * (hitA && !hitB ? 0.6 : 1); a.vz -= nz * da * (hitA && !hitB ? 0.6 : 1);
    b.vx += nx * db * (hitB && !hitA ? 0.6 : 1); b.vz += nz * db * (hitB && !hitA ? 0.6 : 1);
    if (same) { if (close > 3) { a.stagger = Math.max(a.stagger, 0.15); b.stagger = Math.max(b.stagger, 0.15); } return; }
    if (hitA !== hitB || close > 2.4) {
      if (hitA || !hitB) feel(W, b, a, db, nx, nz, close);
      if (hitB || !hitA) feel(W, a, b, da, -nx, -nz, close);
    }
  }
  /** One player takes a hit: how hard it lands depends on whether he saw it coming. */
  function feel(W, p, by, dv, nx, nz, close) {
    if (p.immune > 0) return;
    const saw = F.lastSaw(p, by, W) < 0.45 && F.sees(p, by.x, by.z) > 0, checked = by.checking > 0;
    const brace = saw ? (p.checking > 0 || p.brace > 0 ? 0.68 : 0.86) : tune.blindHit;
    const solid = 1.18 - 0.36 * p.a.balance;
    const spin = Math.abs(p.ax) > 5 ? 1.12 : 1;
    const hit = dv * brace * solid * spin, had = W.puck.owner === p;
    p.immune = 0.35;
    const b = K.boards(p.x, p.z), wall = b.d < 1.15 && b.nx * nx + b.nz * nz < -0.35;
    const info = { p, by, hit, saw, wall, checked, close, had, nx, nz, d: b.d };
    if (hit > tune.staggerHit || (checked && hit > 1.4)) {
      F.fx('hit', { x: p.x, z: p.z, k: M.sat(hit / 8), wall });
      if (checked && by.team !== p.team && by.hitCool <= 0) { by.stats.hits++; W.stats[by.team].hits++; by.hitCool = 1; }
    }
    if (hit > tune.downHit) knock(W, p, nx, nz, hit);
    else if (hit > tune.staggerHit) { p.stagger = Math.max(p.stagger, 0.25 + 0.16 * (hit - tune.staggerHit)); p.act = null; }
    if (had && (p.down || p.stagger > 0.2 || W.rand() < hit * 0.16)) { W.puck.owner = null; const a = W.rand.range(-1, 1); W.puck.vx = p.vx * 0.7 + nx * 1.5 + a; W.puck.vz = p.vz * 0.7 + nz * 1.5 + a; p.noGrab = 0.4; touch(W, p, 'body'); }
    W.onHit(info);
  }
  /** Off his feet: he falls the way he was hit, slides, and has to climb up again. */
  function knock(W, p, nx, nz, hit, kind) {
    if (p.down) return;
    const along = nx * Math.sin(p.h) + nz * Math.cos(p.h), side = nx * Math.cos(p.h) - nz * Math.sin(p.h);
    const pose = kind || (Math.abs(side) > Math.abs(along) * 1.15 ? 'side' : along > 0 ? 'belly' : 'back');
    p.down = { t: 0, k: 0, pose, dir: side >= 0 ? 1 : -1, stay: 0.55 + 0.16 * Math.min(6, hit) * (1.2 - 0.5 * p.a.balance) + W.rand.range(0, 0.25), up: 0.95 - 0.2 * p.a.balance, twist: W.rand.range(-0.5, 0.5) };
    p.act = null; p.checking = 0; p.stagger = 0;
    if (W.puck.owner === p) { W.puck.owner = null; p.noGrab = 1; touch(W, p, 'body'); }
    F.fx('fall', { x: p.x, z: p.z, k: M.sat(hit / 8) });
  }
  F.knock = knock;

  function edges(W, p) { // the boards and the nets
    const b = K.boards(p.x, p.z), r = 0.34;
    if (b.d < r && !p.leaving) {
      const vn = p.vx * b.nx + p.vz * b.nz;
      p.x += b.nx * (r - b.d); p.z += b.nz * (r - b.d);
      if (vn < 0) {
        p.vx -= 1.12 * vn * b.nx; p.vz -= 1.12 * vn * b.nz;
        if (vn < -2.4) { F.fx('bodyboards', { x: p.x - b.nx * r, z: p.z - b.nz * r, k: M.sat(-vn / 8) }); if (vn < -5.6 && !p.down) { p.stagger = Math.max(p.stagger, 0.4); if (vn < -7.6) { knock(W, p, b.nx, b.nz, -vn); if (W.risk) W.risk(p, { cause: 'boards', force: -vn }); } } }
      }
    }
    for (const s of [-1, 1]) {
      const n = W.nets[s > 0 ? 1 : 0];
      if (n.off) continue;
      const ex = (p.x - s * K.GOAL) * s, ez = Math.abs(p.z), m = 0.27;
      if (ex > -m && ex < K.NET_D + m && ez < K.POST + m) {
        const o = [[ex + m, -1, 0], [K.NET_D + m - ex, 1, 0], [K.POST + m - ez, 0, 1]].sort((q, w) => q[0] - w[0])[0];
        const nx = o[1] * s, nz = o[2] * Math.sign(p.z || 1), vn = p.vx * nx + p.vz * nz;
        p.x += nx * o[0]; p.z += nz * o[0];
        if (vn < 0) {
          p.vx -= 1.05 * vn * nx; p.vz -= 1.05 * vn * nz;
          if (vn < -6.2 && W.live) { n.off = 1; n.push = [p.vx * 0.1, p.vz * 0.1]; n.a = W.rand.range(-0.3, 0.3); F.fx('netoff', { x: s * K.GOAL, z: 0, k: 1 }); W.onNetOff(s, p); }
        }
      }
    }
  }

  // ---- one step of everything on the ice -----------------------------------------------------------------------
  F.simStep = function (W, dt) {
    F.W = W;
    W.t += dt; W.tick++;
    const k = W.puck, folk = W.skaters;
    for (const p of folk) {
      p.noGrab -= dt; p.noAct -= dt; p.stagger = Math.max(0, p.stagger - dt); p.immune -= dt; p.hitCool = (p.hitCool || 0) - dt;
      p.checking = Math.max(0, (p.checking || 0) - dt); p.brace = Math.max(0, (p.brace || 0) - dt);
      if (p.down) {
        const q = p.down; q.t += dt; q.k = Math.min(1, q.k + dt * 4.2);
        if (q.t > q.stay) { q.rise = (q.rise || 0) + dt / q.up; if (q.rise >= 1) { p.down = null; p.immune = 0.5; p.noAct = 0.1; } }
      }
      skate(p, dt);
      if (p.act) F.actStep(W, p, dt);
      stickhandle(p, dt);
      blade(p, dt);
      look(p, dt);
      if ((W.tick + p.id) % 6 === 0) notice(p, W);
    }
    for (let i = 0; i < folk.length; i++) for (let j = i + 1; j < folk.length; j++) bump(W, folk[i], folk[j]);
    for (const p of folk) edges(W, p);
    for (const g of W.goalies) if (g) F.goalieStep(W, g, dt);
    for (const o of W.officials) { skate(o, dt); look(o, dt); const b = K.boards(o.x, o.z); if (b.d < 0.3) { o.x += b.nx * (0.3 - b.d); o.z += b.nz * (0.3 - b.d); } }
    if (k.owner) carried(W, dt);
    else if (k.held) F.goalieHolds(W, k.held, dt);
    else if (k.hand) { k.x = k.hand.x; k.y = k.hand.y; k.z = k.hand.z; k.vx = k.vy = k.vz = 0; }
    else flight(W, dt);
    k.still = Math.hypot(k.vx, k.vz) < 0.4 ? k.still + dt : 0;
  };
})(globalThis.FSH);
