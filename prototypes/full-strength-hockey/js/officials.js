// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
'use strict';
// Two referees and two linesmen. They skate out of the way, hold up an arm for a waiting call and
// give the signal for it. They have heads too: a foul is only called when a referee saw it.
(function (F) {
  const { M } = F, K = F.RINK, H = Math.hypot;
  const SIGN = { trip: 'trip', hook: 'hook', hold: 'hold', slash: 'slash', interference: 'interference', goalieInterference: 'interference', crosscheck: 'crosscheck', rough: 'rough', board: 'board', boardMajor: 'board', behind: 'board', charge: 'charge', head: 'head', highstick: 'highstick', highstickBlood: 'highstick', tooMany: 'tooMany', cover: 'penaltyShot' };

  F.makeOfficials = () => [0, 1, 2, 3].map(i => {
    const o = F.makeSkater(F.officialInfo(i), -1);
    o.official = i < 2 ? 'referee' : 'linesman'; o.idx = i; o.key = 900 + i; o.sig = null; o.side = i % 2 ? 1 : -1;
    o.x = [-14, 14, -8.6, 8.6][i]; o.z = [-9.5, 9.5, 11.6, -11.6][i]; o.h = 0;
    return o;
  });

  /** Show a signal: secs, or held until it is dropped. */
  F.show = (o, name, secs, hold) => { if (o) o.sig = { name, t: 0, secs: secs || 1.6, hold: hold || null, k: o.sig ? o.sig.k : 0 }; };
  F.lower = (W, hold) => { for (const o of W.officials) if (o.sig && o.sig.hold === hold) o.sig.hold = null, o.sig.secs = 0; };
  F.nearestOfficial = (W, x, z, kind) => W.officials.filter(o => !kind || o.official === kind).sort((a, b) => H(a.x - x, a.z - z) - H(b.x - x, b.z - z))[0];
  F.signalFor = type => SIGN[type] || 'delay';

  /** Did a referee see that? Returns the one who did. */
  F.sawFoul = (W, x, z) => {
    for (const o of W.officials) {
      if (o.official !== 'referee') continue;
      const d = H(o.x - x, o.z - z), v = F.sees(o, x, z);
      if (!v || d > 30) continue;
      let clear = 1;
      for (const p of W.skaters) if (H(p.x - x, p.z - z) > 1.2 && M.segDist(p.x, p.z, o.x, o.z, x, z).d < 0.35) clear -= 0.45;
      if (W.rand() < (v === 1 ? 0.95 : 0.55) * Math.max(0.1, clear) * (1 - 0.35 * M.sat((d - 12) / 18))) return o;
    }
    return null;
  };

  F.officiate = function (W, o, dt) {
    const k = W.puck, i = o.idx; let x, z, urg = 0.6;
    if (o.sig) { const s = o.sig; s.t += dt; const on = s.hold || s.t < s.secs; s.k = M.toward(s.k, on ? 1 : 0, dt * 4.5); if (!on && s.k <= 0) o.sig = null; }
    o.head.tx = k.x; o.head.tz = k.z; o.head.ty = k.y; o.face = null;
    if (W.dropper === o) { // holding the puck over the dot, back to the far boards
      x = W.dot.x; z = W.dot.z - 1.02;
      const d = H(o.x - x, o.z - z);
      F.goTo(W, o, x, z, 0, 0, 0.7);
      if (d < 1.4) o.face = 0;
      o.head.tx = W.dot.x; o.head.tz = W.dot.z + 1.5; o.head.ty = 0.6;
      return;
    }
    if (o.official === 'referee') {
      const end = i === 0 ? -1 : 1, deep = k.x * end > 6;
      if (k.z * o.side > 6.5 && Math.abs(k.x - o.x) < 13) o.side = -o.side;   // always across from the puck
      if (deep) { x = end * (K.GOAL - 0.4 + (Math.abs(k.z) < 4 ? 0.8 : 0)); z = o.side * 9.6; if (k.x * end > 23 && k.z * o.side > 1) x = end * 20.5; } else { x = M.clamp(k.x + end * 9.5, -25, 25); z = o.side * 9.4; }
      urg = 0.8;
    } else {
      const line = i === 2 ? -1 : 1, near = Math.abs(k.x - line * 8) < 13;
      x = line * (near ? 8.6 : 4.0); z = (i === 2 ? 1 : -1) * 11.7;
    }
    const d = H(k.x - o.x, k.z - o.z);
    if (d < 3.2 && W.live) { const b = K.boards(o.x, o.z); x = o.x + (o.x > k.x ? 2.6 : -2.6); z = b.d < 1.6 ? o.z : z; urg = 1; }
    F.goTo(W, o, x, z, 0, 0, urg);
    if (H(o.wish.x, o.wish.z) < 0.62) o.face = Math.atan2(k.x - o.x, k.z - o.z);
  };
})(globalThis.FSH);
