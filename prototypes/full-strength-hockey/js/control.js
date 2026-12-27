// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
'use strict';
// A person's hands on one skater. js/input.js fills u.in every step with what is held down, in
// rink directions; this turns it into the same moves the computer's skaters use.
//   in: x, z wished direction; hustle, back; aim {x, z} on the ice under the pointer, or null;
//       net {z, y} when the pointer is on the goal; shoot, pass, check, lift, drop, look; change, pull
(function (F) {
  const { M, tune } = F, K = F.RINK, H = Math.hypot;

  /** Opponents who could reach him soon: {q, t: seconds to contact, seen}. Nearest danger first. */
  F.threats = (W, p) => {
    const out = [];
    for (const q of W.skaters) {
      if (q.team === p.team || q.down) continue;
      const dx = p.x - q.x, dz = p.z - q.z, d = H(dx, dz); if (d > tune.threatRange) continue;
      const close = ((q.vx - p.vx) * dx + (q.vz - p.vz) * dz) / (d || 1), t = d / Math.max(0.8, close + 1.2);
      out.push({ q, t, d, seen: F.lastSaw(p, q, W) < 0.6 });
    }
    return out.sort((a, b) => a.t - b.t);
  };

  /** The team-mate the pointer or the stick is asking for. */
  F.passTarget = (W, p, dir, at) => {
    let best = null, bv = -9; const a = Math.atan2(dir[0], dir[1]);
    for (const q of W.skaters) {
      if (q.team !== p.team || q === p || q.down || q.leaving) continue;
      const dx = q.x + q.vx * 0.25 - p.x, dz = q.z + q.vz * 0.25 - p.z, d = H(dx, dz), off = Math.abs(M.wrap(Math.atan2(dx, dz) - a));
      let v = 1.6 - off * 2.1 - Math.max(0, d - 10) * 0.018 - (d < 2.5 ? 0.5 : 0);
      if (at) v = 1.5 - H(at.x - q.x, at.z - q.z) * 0.16 - off * 0.8;
      if (v > bv) { bv = v; best = q; }
    }
    return bv > (at ? -1.2 : -0.6) ? best : null;
  };

  /** Where a shot goes: the spot on the net under the pointer, or the best corner for the keys. */
  function shotAim(W, p, i) {
    const d = W.dir(p.team), k = W.puck, gx = d * K.GOAL;
    if (i.net) return { z: M.clamp(i.net.z, -2.2, 2.2), y: M.clamp(i.net.y, 0.02, 1.7) };
    const c = F.chance(W, p.team, k.x, k.z).aim;
    if (i.aim && (i.aim.x - k.x) * d > 0.5) { const z = k.z + (i.aim.z - k.z) * (gx - k.x) / (i.aim.x - k.x); if (Math.abs(z) < 3.2) return { z: M.clamp(z, -1.5, 1.5), y: i.hustle ? 0.95 : 0.22 }; return null; }
    if (!i.aim) return { z: Math.abs(i.z) > 0.4 ? Math.sign(i.z) * 0.76 : c.z, y: i.hustle ? 0.95 : c.y };
    return c;
  }

  /** passive: he is watching or the computer has him; only the buttons that still count are read. */
  F.control = function (W, u, dt, passive) {
    const i = u.in, w = u.was, p = u.p, k = W.puck, t = u.team;
    const press = n => !!i[n] && !w[n], letGo = n => !i[n] && !!w[n];
    const any = i.x || i.z || i.shoot || i.pass || i.check || i.look || i.lift || i.drop || i.back;
    u.idle = any || (i.moved && W.phase === 'play' && u.idle < 6) ? 0 : u.idle + dt;
    if (p && !u.auto) {
      if ((W.phase === 'setup' || W.phase === 'set' || W.phase === 'draw') && W.drawers.includes(p)) {
        if (press('shoot') || press('pass') || press('check') || press('lift')) W.pressDraw(t, H(i.x || 0, i.z || 0) > 0.3 ? [i.x, i.z] : null);
      }
      if (press('change') && W.phase === 'play') { W.changeAsk[t] = W.t + 4; W.say('tip', 'Line change', { team: t }); }
      if (press('pull')) { W.pullAsk[t] = W.pullAsk[t] ? 0 : 1; W.say('tip', W.pullAsk[t] ? 'Goalie to the bench when you have the puck' : 'Goalie stays in', { team: t }); }
    }
    if (passive || !p) { u.was = Object.assign({}, i); return; }

    const has = k.owner === p, sp = H(p.vx, p.vz), l = Math.min(1, H(i.x, i.z));
    p.wish.x = i.x; p.wish.z = i.z; p.wish.hustle = !!i.hustle && p.legs > 0.03; p.wish.brake = !!i.back && l < 0.1; p.job = p.job || null;
    p.face = i.back && !has ? Math.atan2(k.x - p.x, k.z - p.z) : null;
    // where the pointer or the keys point
    const aim = i.net ? { x: W.dir(t) * K.GOAL, z: i.net.z } : i.aim, ax = aim ? aim.x - p.x : l > 0.1 ? i.x : Math.sin(p.h), az = aim ? aim.z - p.z : l > 0.1 ? i.z : Math.cos(p.h), ad = H(ax, az) || 1;
    // the puck follows the pointer when it is close, and leans that way when it is not
    if (has && !p.act) {
      const [bs, bf] = aim ? F.toBody(p, aim.x, aim.z) : [0.4, 9], near = M.sat((4.2 - ad) / 1.6), side = aim ? M.clamp(bs / ad, -1, 1) : 0;
      const want = M.lerp(side * 0.42 - 0.05, M.clamp(bs - 0.44, -1.25, 0.60), near), f = near * M.clamp(bf - 1.15, -0.45, 0.40);
      u.busy = M.damp(u.busy || 0, Math.abs(want - p.deke) * 6 * near, 5, dt);
      p.deke = M.damp(p.deke, want, 13, dt); p.dekeF = M.damp(p.dekeF, f, 13, dt);
    } else { u.busy = 0; if (!has) p.deke = p.dekeF = 0; }
    // his head: looks where you point; the puck pulls it down when his hands are busy; the look key lifts it
    const h = p.head, danger = F.threats(W, p); u.marks = danger; h.up = false;
    if (i.look) {
      h.up = has; u.scan = (u.scan || 0) - dt;
      if (u.scan <= 0 || !u.at) {
        const un = danger.filter(q => !q.seen || q.t < 1), q = un[0] ? un[0].q : null, m = q ? null : W.skaters.filter(s => s.team === t && s !== p).sort((a, b) => F.lastSaw(p, b, W) - F.lastSaw(p, a, W))[0];
        u.at = q || m || null; u.scan = 0.34; if (w.look !== true) u.scan = 0.42;
      }
      const s = u.at; h.tx = s ? s.x : p.x + ax * 6; h.tz = s ? s.z : p.z + az * 6; h.ty = 1.3;
    } else {
      u.at = null; u.scan = 0;
      if (has && (u.busy > 1.1 || (aim && ad < 1.9))) { h.tx = k.x; h.tz = k.z; h.ty = 0; } else if (aim || l > 0.1) { h.tx = p.x + ax / ad * Math.max(3, ad); h.tz = p.z + az / ad * Math.max(3, ad); h.ty = has ? 0.7 : 0.9; } else { h.tx = has ? p.x + Math.sin(p.h) * 5 : k.x; h.tz = has ? p.z + Math.cos(p.h) * 5 : k.z; h.ty = has ? 0.7 : k.y; }
    }
    // shoot: tap for a snap shot, hold for a wrist shot, keep holding for a slap shot
    const a = p.act;
    if (press('shoot')) {
      if (has) { const s = shotAim(W, p, i); if (s) { F.startShot(W, p, 'wrist', s); u.load = 0; } else F.dump(W, p, p.x + ax / ad * 40, p.z + az / ad * 40, 24, 0.6); } else {
        const [, bf] = F.toBody(p, k.x, k.z), coming = !k.owner && !k.held && H(k.vx, k.vz) > 6 && ((p.x - k.x) * k.vx + (p.z - k.z) * k.vz) > 0 && M.segDist(p.x, p.z, k.x, k.z, k.x + k.vx * 1.6, k.z + k.vz * 1.6).d < 1.9;
        if (coming && bf > -1) F.startShot(W, p, 'one', shotAim(W, p, i) || { z: 0, y: 0.3 }); else F.startPoke(W, p);
      }
    }
    if (a && a.k === 'shot' && a.phase === 'load' && a.kind !== 'one') {
      const s = shotAim(W, p, i); if (s) a.aim = s;
      if (i.shoot && a.kind !== 'slap' && a.load > 0.50 && p.bs > 0) { a.kind = 'slap'; a.load = 0; a.spot = [0.70, 0.42]; a.turn = 0.55; a.slow = 0.72; }
      if (!i.shoot) { if (a.kind === 'wrist' && a.load < 0.13) { a.kind = 'snap'; F.fireShot(W, p, 1); } else if (a.kind !== 'slap' || a.load > 0.26) F.fireShot(W, p, a.load / (a.kind === 'slap' ? 0.7 : 0.45)); }
    }
    if (a && a.kind === 'one' && a.phase === 'load') { const s = shotAim(W, p, i); if (s) a.aim = s; p.face = Math.atan2(W.dir(t) * K.GOAL - p.x, a.aim.z - p.z) + 0.35 * p.hand; if (letGo('shoot') && a.load > 0.7) p.act = null; }
    // pass: tap along the ice, hold to lift it over a stick; without the puck, switch skater
    u.mate = has ? F.passTarget(W, p, [ax, az], i.aim || null) : null; // the ring on the ice shows whom a pass would find
    const send = high => { const q = F.passTarget(W, p, [ax, az], i.aim || null); if (q) F.startPass(W, p, { to: q, saucer: high }); else F.startPass(W, p, { x: p.x + ax / ad * 14, z: p.z + az / ad * 14, saucer: high }); u.passing = 0; };
    if (press('pass')) { if (has) u.passing = 0.001; else if (!(a && a.kind === 'one')) { const q = W.nearest(t, p); if (q) { u.p = q; u.took = W.t; } } }
    else if (u.passing && has) { u.passing += dt; if (!i.pass) send(false); else if (u.passing > 0.20) send(true); } else u.passing = 0;
    // the shoulder, or a body between him and the puck
    if (has) { p.protect = M.damp(p.protect, i.check ? guardSide(W, p) : 0, 11, dt); if (i.check) p.brace = Math.max(p.brace, danger[0] && danger[0].seen ? 0.35 : 0.1); } else if (press('check')) { let q = null, bd = 3.4; for (const s of W.skaters) if (s.team !== t && !s.down) { const d = H(s.x - p.x, s.z - p.z), f = Math.abs(M.wrap(Math.atan2(s.x - p.x, s.z - p.z) - p.h)); if (d < bd && (f < 1.3 || d < 1)) { bd = d; q = s; } } F.startCheck(W, p, q); }
    if (!has) p.protect = 0;
    if (press('lift')) { if (has) send(true); else F.startLift(W, p); }
    if (press('drop')) { if (has) clear(W, p); else F.startBlock(W, p); }
    // his stick covers the lane you point at
    p.guard = !has && k.owner && k.owner.team !== t && H(k.x - p.x, k.z - p.z) < 4.5 ? [k.x, k.z] : null;
    if (k.shot && k.shot.by.team === t && k.shot.by !== p) F.tip(W, p);
    p.shiftOver = p.legs < 0.3; u.speed = sp; u.was = Object.assign({}, i);
  };
  function guardSide(W, p) { const n = F.pressure(W, p); if (!n.q) return 0.6; const [s] = F.toBody(p, n.q.x, n.q.z); return s > 0 ? -1 : 0.95; }
  function clear(W, p) {
    const f = F.frameOf(W, p.team), X = f.X(p.x), S = f.S(p.z), side = Math.sign(S) || 1;
    if (X > 0.2) F.dump(W, p, f.x(29.2), f.z(side * 7.6), 19, 0); else F.dump(W, p, f.x(Math.min(8, X + 24)), f.z(side * 12.2), W.rules.advantage(p.team) < 0 ? 24 : Math.sqrt(2 * tune.iceFriction * (10 - X)) + 1.5, 2.8);
  }
})(globalThis.FSH);
