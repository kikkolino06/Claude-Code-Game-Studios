// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
'use strict';
// What a skater does with the stick and the shoulder: shots, one-timers, passes, pokes, lifts,
// checks and blocks. People and the computer use exactly the same moves with the same limits.
(function (F) {
  const { M, tune } = F, K = F.RINK, D = Math.PI / 180, G = 9.81;
  const has = (W, p) => W.puck.owner === p;
  const free = p => !p.down && p.stagger <= 0.12 && p.noAct <= 0;

  /** How close the nearest opponent is, and who. */
  F.pressure = (W, p) => {
    let d = 99, q = null;
    for (const o of W.skaters) if (o.team !== p.team && !o.down) { const e = Math.hypot(o.x - p.x, o.z - p.z); if (e < d) { d = e; q = o; } }
    return { d, q };
  };
  const backhand = (p, x, z) => { const [s] = F.toBody(p, x, z); return p.bs < 0.02 || s < -2.2 && p.bs < 0.35; };

  // ---- shots ---------------------------------------------------------------------------------------
  /** Begin a shot. kind: wrist, snap, slap or one (a one-timer waiting for the pass).
   *  aim: {z, y} on the goal line. The net is the one his team attacks. */
  F.startShot = (W, p, kind, aim) => {
    if (!free(p) || (p.act && p.act.k !== 'shot')) return false;
    if (kind !== 'one' && !has(W, p)) return false;
    const net = W.dir(p.team);
    if (kind === 'wrist' && backhand(p, net * K.GOAL, aim.z)) kind = 'back';
    p.act = { k: 'shot', kind, t: 0, load: 0, phase: 'load', aim: Object.assign({}, aim), net, turn: kind === 'slap' || kind === 'one' ? 0.55 : 0.8, slow: kind === 'slap' ? 0.72 : 0.9, fired: false, power: 0.4 };
    if (kind === 'slap') p.act.spot = [0.70, 0.42];
    return true;
  };
  /** Let it go: power 0..1 is how long it was loaded. */
  F.fireShot = (W, p, power) => {
    const a = p.act;
    if (!a || a.k !== 'shot' || a.phase !== 'load' || a.kind === 'one') return;
    a.power = M.sat(power); a.phase = 'fire'; a.t = 0;
  };

  function shotStep(W, p, a, dt) {
    a.t += dt;
    if (a.phase === 'load') {
      a.load += dt;
      if (a.kind !== 'one' && !has(W, p)) { p.act = null; return; }
      if (a.kind === 'slap' || a.kind === 'one') {
        const k = M.ease(a.load / 0.34);
        a.quick = 0.9;
        p.ts = M.lerp(0.7, 0.92, k); p.tf = M.lerp(0.6, -0.72, k); p.ty = M.lerp(0, a.kind === 'one' ? 0.95 : 1.35, k);
        p.twist = M.damp(p.twist, 0.95 * p.hand, 8, dt); p.pitch = M.damp(p.pitch, 0.10, 6, dt); p.crouch = M.damp(p.crouch, 0.05, 6, dt);
        if (a.kind === 'one') waitForPass(W, p, a);
      } else {
        const q = a.kind === 'back' ? -1 : 1, k = M.ease(a.load / 0.22);
        p.ts = M.lerp(0.45, q > 0 ? 0.86 : -0.52, k); p.tf = M.lerp(1.0, 0.30, k); p.ty = 0;
        p.twist = M.damp(p.twist, 0.62 * p.hand * q, 9, dt); p.crouch = M.damp(p.crouch, 0.06, 6, dt);
      }
      if (a.load > 2.2) { if (a.kind === 'one') p.act = null; else F.fireShot(W, p, 1); }
      return;
    }
    if (a.phase === 'fire') {
      const hard = a.kind === 'slap' || a.kind === 'one', len = hard ? 0.115 : a.kind === 'snap' ? 0.06 : 0.09;
      a.quick = hard ? 2.3 : 1.7;
      p.ts = hard ? 0.70 : a.kind === 'back' ? -0.1 : 0.5; p.tf = hard ? 0.62 : 1.05; p.ty = 0;
      p.twist = M.damp(p.twist, (a.kind === 'back' ? -0.35 : 0.0) * p.hand, 22, dt);
      if (a.t >= (a.strike !== undefined ? a.strike : len)) { a.phase = 'follow'; a.t = 0; strike(W, p, a); }
      return;
    }
    const high = M.clamp(0.25 + a.aim.y * 0.8 + (a.kind === 'slap' ? 0.45 : 0), 0.2, 1.7), q = a.kind === 'back' ? -1 : 1;
    a.quick = 1.4;
    p.ts = -0.15 * q; p.tf = 1.30; p.ty = high * M.ease(a.t / 0.12) * (1 - M.ease((a.t - 0.26) / 0.22));
    p.twist = M.damp(p.twist, -0.55 * p.hand * q, 14, dt); p.crouch = M.damp(p.crouch, 0, 6, dt);
    if (p.ty > 1.05) highStick(W, p);
    if (a.t > 0.42) p.act = null;
  }

  function waitForPass(W, p, a) {
    const k = W.puck;
    if (has(W, p)) { p.act = null; F.startShot(W, p, 'slap', a.aim); return; }
    if (k.owner || k.held || a.load < 0.16) return;
    const [sx, sz] = F.toWorld(p, 0.70, 0.55), rx = k.x - sx, rz = k.z - sz, vx = k.vx - p.vx, vz = k.vz - p.vz, v2 = vx * vx + vz * vz;
    if (v2 < 16) return;
    const t = -(rx * vx + rz * vz) / v2, miss = Math.hypot(rx + vx * t, rz + vz * t);
    if (t > 0 && t < 0.135 && miss < 0.55 && k.y < 0.35) { a.phase = 'fire'; a.t = 0; a.strike = Math.max(0.05, t); a.power = 1; a.off = miss; p.noGrab = 0.25; }
  }

  function strike(W, p, a) {
    const k = W.puck, [sx, sz] = F.toWorld(p, 0.70, 0.55);
    if (a.kind === 'one') {
      if (k.owner && k.owner !== p || k.held || Math.hypot(k.x - sx, k.z - sz) > 0.62) { F.fx('whiff', { x: sx, z: sz }); return; }
    } else if (!has(W, p)) return;
    const look = F.sees(p, a.net * K.GOAL, 0), sure = look === 1 && !p.head.down;
    const at = p.a, pow = a.power;
    let v, spread;
    if (a.kind === 'slap') { v = tune.slapSpeed * (0.82 + 0.18 * pow); spread = 1.55; }
    else if (a.kind === 'one') { v = tune.slapSpeed * 0.95; spread = 1.45 + (a.off || 0) * 2.2 + (k.wobble ? 0.8 : 0); }
    else if (a.kind === 'snap') { v = tune.snapSpeed; spread = 1.25; }
    else if (a.kind === 'back') { v = tune.backhandSpeed * (0.86 + 0.24 * pow); spread = 1.6; }
    else { v = tune.wristSpeed * (0.84 + 0.24 * pow); spread = 1.05 - 0.25 * pow; }
    v *= 0.90 + 0.18 * at.shot;
    spread *= tune.shotSpread * (1.55 - 0.95 * at.acc) * (sure ? 0.78 : look ? 1.15 : 1.75) * (W.aim ? W.aim(p) : 1);
    spread *= 1 + 0.5 * M.sat(p.stagger * 4) + 0.35 * M.sat((1.6 - F.pressure(W, p).d) / 1.2);
    launch(W, p, a.net * K.GOAL, M.clamp(a.aim.y, 0.02, 1.6), a.aim.z, v, spread, { by: p, kind: a.kind, t: W.t, looked: sure, x: k.x, z: k.z, aim: a.aim });
  }

  /** Send the puck at a point with gravity allowed for and some honest error. */
  function launch(W, p, tx, ty, tz, v, spread, shot) {
    const k = W.puck, dx = tx - k.x, dz = tz - k.z, d = Math.max(0.5, Math.hypot(dx, dz));
    const yaw = Math.atan2(dx, dz) + W.rand.norm() * spread * D;
    const t = d / v, up = (ty + 0.5 * G * t * t) / t + W.rand.norm() * spread * D * v * 0.62;
    const vy = ty < 0.06 && up < v * 0.05 ? 0 : M.clamp(up, 0, v * 0.6), vh = Math.sqrt(Math.max(1, v * v - vy * vy));
    F.release(W, p, Math.sin(yaw) * vh, vy, Math.cos(yaw) * vh, { shot, wait: 0.35 });
    F.fx('shot', { x: k.x, z: k.z, k: M.sat((v - 15) / 28), kind: shot.kind });
    W.onShot(shot);
  }
  F.launch = launch;

  // ---- passes ------------------------------------------------------------------------------------------
  /** Where to send it so it meets a moving teammate's blade. */
  F.lead = (W, p, q, v) => {
    const k = W.puck;
    let t = 0.3, x = q.x, z = q.z;
    for (let i = 0; i < 4; i++) {
      const [bx, bz] = F.toWorld(q, 0.45, 1.05), ox = bx - q.x, oz = bz - q.z;
      x = q.x + q.vx * t * 0.95 + ox; z = q.z + q.vz * t * 0.95 + oz;
      t = Math.hypot(x - k.x, z - k.z) / Math.max(4, v - 0.5 * tune.iceFriction * t);
    }
    const [ix, iz] = K.inside(x, z, 0.35);
    return { x: ix, z: iz, t };
  };
  F.passSpeedFor = d => M.clamp((9.5 + d * 0.62) * tune.passSpeed / 17, 8, 27);
  /** Pass to a teammate (to) or to a spot (x, z). saucer lifts it over sticks. */
  F.startPass = (W, p, o) => {
    if (!has(W, p) || !free(p) || (p.act && p.act.k !== 'shot')) return false;
    p.act = Object.assign({ k: 'pass', t: 0, turn: 0.9, slow: 0.95 }, o);
    return true;
  };
  function passStep(W, p, a, dt) {
    a.t += dt;
    if (!a.done) {
      if (!has(W, p)) { p.act = null; return; }
      p.ts = p.bs > 0 ? 0.62 : -0.42; p.tf = 0.62; p.ty = 0;
      if (a.t < 0.085) return;
      a.done = true; a.t = 0;
      const q = a.to, k = W.puck;
      let v = a.speed || F.passSpeedFor(q ? Math.hypot(q.x - k.x, q.z - k.z) : Math.hypot(a.x - k.x, a.z - k.z)), at = q ? F.lead(W, p, q, v) : { x: a.x, z: a.z };
      if (q) { v = a.speed || F.passSpeedFor(Math.hypot(at.x - k.x, at.z - k.z)); at = F.lead(W, p, q, v); }
      const seen = q ? (F.sees(p, q.x, q.z) === 1 && !p.head.down || F.lastSaw(p, q, W) < 0.35 && p.head.up ? 1 : F.lastSaw(p, q, W) < 0.8 ? 0.5 : 0) : 1;
      let spread = tune.passSpread * (1.5 - 0.95 * p.a.pass) * (seen === 1 ? tune.lookedPass : seen ? 1 : tune.blindPass);
      if (backhand(p, at.x, at.z)) spread *= 1.35;
      const face = Math.abs(M.wrap(Math.atan2(at.x - p.x, at.z - p.z) - p.h));
      if (face > 1.9) spread *= 1.7;
      spread *= 1 + 0.6 * M.sat((1.5 - F.pressure(W, p).d) / 1.1);
      const yaw = Math.atan2(at.x - k.x, at.z - k.z) + W.rand.norm() * spread * D, d = Math.hypot(at.x - k.x, at.z - k.z);
      const vy = a.saucer ? M.clamp(G * d * 0.36 / v, 0.8, 3.3) : a.lift || 0;
      a.yaw = yaw;
      F.release(W, p, Math.sin(yaw) * v, vy, Math.cos(yaw) * v, { wait: 0.42 });
      W.puck.pass = { by: p, to: q || null, t: W.t, x: at.x, z: at.z, looked: seen === 1 };
      F.fx('pass', { x: k.x, z: k.z, k: M.sat(v / 28) });
      W.onPass(p, q, seen);
      return;
    }
    const f = M.wrap((a.yaw || p.h) - p.h) * p.hand;
    p.ts = M.clamp(0.3 + Math.sin(f) * 0.8, -0.8, 1.1); p.tf = 0.75 + 0.5 * Math.max(0, Math.cos(f)); p.ty = 0.10;
    if (a.t > 0.20) p.act = null;
  }
  /** Fire it down the ice or off the glass. */
  F.dump = (W, p, x, z, v, lift) => F.startPass(W, p, { x, z, speed: v, lift });

  // ---- defending ------------------------------------------------------------------------------------------
  /** One hand on the stick, blade at the puck. */
  F.startPoke = (W, p) => {
    if (!free(p) || p.act || has(W, p) || p.poke > W.t) return false;
    p.act = { k: 'poke', t: 0, quick: 1.55 }; p.poke = W.t + 0.75;
    return true;
  };
  function pokeStep(W, p, a, dt) {
    a.t += dt;
    const k = W.puck, [s, f] = F.toBody(p, k.x + k.vx * 0.03, k.z + k.vz * 0.03), l = Math.hypot(s, f) || 1, r = Math.min(l, tune.pokeReach);
    p.one = 1;
    if (a.t < 0.22 && f > -0.6) { p.ts = s / l * r; p.tf = f / l * r; } else { p.ts = 0.4; p.tf = 1.0; }
    p.ty = 0;
    if (!a.hit && a.t < 0.26 && Math.hypot(p.bx - k.x, p.bz - k.z) < 0.27) {
      a.hit = true;
      const c = k.owner;
      if (!c) { k.vx += Math.sin(p.h) * 3 + p.bvx * 0.15; k.vz += Math.cos(p.h) * 3 + p.bvz * 0.15; F.touch(W, p, 'stick'); p.noGrab = 0.1; return; }
      if (c.team === p.team) return;
      const saw = F.sees(c, p.x, p.z) > 0, shield = Math.abs(c.protect) > 0.5;
      const win = 0.56 + 0.45 * (p.a.stick - c.a.hands) + (saw ? -0.10 : 0.14) - (shield ? 0.26 : 0) - (c.head.up ? -0.06 : 0);
      if (W.rand() < win) {
        const h = Math.atan2(p.bx - p.x, p.bz - p.z) + W.rand.range(-0.8, 0.8), v = W.rand.range(2.5, 6);
        k.owner = null; k.vx = Math.sin(h) * v + c.vx * 0.4; k.vz = Math.cos(h) * v + c.vz * 0.4; c.noGrab = 0.42; p.noGrab = 0.06;
        F.touch(W, p, 'stick'); F.fx('stick', { x: k.x, z: k.z, k: 0.6 }); W.stats[p.team].takeaways++;
      } else F.fx('stick', { x: k.x, z: k.z, k: 0.4 });
    }
    // a stick that finds skates instead of the puck trips him
    if (!a.hit && !a.fouled) for (const q of W.skaters) {
      if (q.team === p.team || q.down) continue;
      if (Math.hypot(p.bx - q.x, p.bz - q.z) < 0.20 && a.t > 0.05) { a.fouled = true; if (W.rand() < 0.30 + 0.25 * (1 - p.a.stick)) { F.knock(W, q, Math.sin(q.h), Math.cos(q.h), 2.5, 'belly'); W.foul('trip', p, q); } }
    }
    if (a.t > 0.40) p.act = null;
  }
  /** Lift an opponent's stick off the puck. */
  F.startLift = (W, p) => {
    if (!free(p) || p.act || has(W, p) || p.poke > W.t) return false;
    let best = null, bd = 1.55;
    for (const q of W.skaters) if (q.team !== p.team && !q.down) { const d = Math.hypot(q.bx - p.x, q.bz - p.z); if (d < bd) { bd = d; best = q; } }
    if (!best) return false;
    p.act = { k: 'lift', t: 0, on: best, quick: 1.3 }; p.poke = W.t + 0.9;
    return true;
  };
  function liftStep(W, p, a, dt) {
    a.t += dt;
    const q = a.on, [s, f] = F.toBody(p, q.bx, q.bz);
    p.ts = M.clamp(s, -1, 1.3); p.tf = M.clamp(f - 0.1, 0.2, 1.7); p.ty = a.t < 0.12 ? 0.05 : 0.30;
    if (!a.hit && a.t > 0.13) {
      a.hit = true;
      if (Math.hypot(p.bx - q.bx, p.bz - q.bz) < 0.55) {
        const behind = Math.cos(M.wrap(q.h - p.h)) > 0.4 && F.toBody(q, p.x, p.z)[1] < -0.2, win = 0.60 + 0.4 * (p.a.stick - q.a.hands) - (F.sees(q, p.x, p.z) ? 0.08 : -0.1);
        if (W.rand() < win) { q.noGrab = 0.55; if (has(W, q)) { W.puck.owner = null; F.touch(W, p, 'stick'); W.stats[p.team].takeaways++; } F.fx('stick', { x: q.bx, z: q.bz, k: 0.6 }); }
        else if (behind && W.rand() < 0.30) { q.stagger = Math.max(q.stagger, 0.35); W.foul(W.rand() < 0.5 ? 'hook' : 'slash', p, q); }
      }
    }
    if (a.t > 0.34) p.act = null;
  }

  /** Step into a hit. */
  F.startCheck = (W, p, on) => {
    if (!free(p) || p.act || has(W, p) || (p.checkT || 0) > W.t) return false;
    p.checking = 0.5; p.checkT = W.t + 1.15; p.checkOn = on || null;
    const h = on ? Math.atan2(on.x + on.vx * 0.12 - p.x, on.z + on.vz * 0.12 - p.z) : p.h;
    if (Math.abs(M.wrap(h - p.h)) < 1.1) { p.vx += Math.sin(h) * 1.0; p.vz += Math.cos(h) * 1.0; }
    p.act = { k: 'check', t: 0, turn: 1.4, grab: false };
    return true;
  };
  function checkStep(W, p, a, dt) {
    a.t += dt;
    p.ts = 0.30; p.tf = 0.95; p.ty = 0.12; p.twist = M.damp(p.twist, 0.55 * p.hand, 14, dt); p.crouch = M.damp(p.crouch, a.t < 0.3 ? 0.10 : 0, 10, dt); p.pitch = M.damp(p.pitch, 0.10, 8, dt);
    if (a.t > 0.52) { p.act = null; p.crouch = 0; }
  }
  /** Go down in the lane of a shot. */
  F.startBlock = (W, p) => {
    if (!free(p) || p.act || has(W, p)) return false;
    p.act = { k: 'block', t: 0, turn: 0.15, slow: 0.4, k2: 0 };
    F.fx('slide', { x: p.x, z: p.z, k: 0.5 });
    return true;
  };
  function blockStep(W, p, a, dt) {
    a.t += dt; a.k2 = a.t < 0.75 ? M.ease(a.t / 0.20) : 1 - M.ease((a.t - 0.75) / 0.55);
    p.ts = -0.2; p.tf = 0.9; p.ty = 0;
    if (a.t > 1.30) p.act = null;
  }

  /** A blade above the shoulders near somebody's face. */
  function highStick(W, p) {
    if (p.hsT > W.t) return;
    for (const q of W.skaters) if (q.team !== p.team && !q.down && Math.hypot(q.x - p.bx, q.z - p.bz) < 0.34) {
      p.hsT = W.t + 2;
      if (W.rand() < 0.5) { q.stagger = Math.max(q.stagger, 0.5); const cut = W.live && W.rand() < 0.22 && W.risk(q, { cause: 'stick', force: 1 }); W.foul(cut ? 'highstickBlood' : 'highstick', p, q); }
    }
  }

  F.actStep = (W, p, dt) => {
    const a = p.act;
    if (p.down) { p.act = null; return; }
    if (a.k === 'shot') shotStep(W, p, a, dt);
    else if (a.k === 'pass') passStep(W, p, a, dt);
    else if (a.k === 'poke') pokeStep(W, p, a, dt);
    else if (a.k === 'lift') liftStep(W, p, a, dt);
    else if (a.k === 'check') checkStep(W, p, a, dt);
    else if (a.k === 'block') blockStep(W, p, a, dt);
    else if (a.k === 'draw') F.drawStep(W, p, a, dt);
    else p.act = null;
    if (!p.act) { p.crouch = 0; }
  };

  // ---- a stick on a shot going by ------------------------------------------------------------------------------
  /** Somebody at the net gets a blade on a shot: a small change of line the goalie has to read again. */
  F.tip = (W, p) => {
    const k = W.puck;
    if (!k.shot || k.owner || p.noGrab > 0 || p.act || p.down || k.y > 1.3) return false;
    const d = Math.hypot(p.bx - k.x, p.bz - k.z), v = Math.hypot(k.vx, k.vz);
    if (d > 0.42 || v < 12) return false;
    if (W.rand() > 0.30 + 0.35 * p.a.hands) { p.noGrab = 0.3; return false; }
    const h = Math.atan2(k.vx, k.vz) + W.rand.range(-0.16, 0.16), keep = W.rand.range(0.78, 0.94);
    k.vx = Math.sin(h) * v * keep; k.vz = Math.cos(h) * v * keep; k.vy = W.rand() < 0.45 ? W.rand.range(0.5, 3.4) : Math.min(k.vy, 0.3);
    const s = k.shot; F.touch(W, p, 'stick'); k.shot = { by: p, kind: 'tip', t: W.t, x: k.x, z: k.z, aim: s.aim, from: s.by };
    p.noGrab = 0.4; F.fx('stick', { x: k.x, z: k.z, k: 0.7 }); W.onShot(k.shot);
    return true;
  };
})(globalThis.FSH);
