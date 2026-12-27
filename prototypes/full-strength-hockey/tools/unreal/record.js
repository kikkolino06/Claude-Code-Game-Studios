// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
'use strict';
// Record animation clips from real matches for Unreal: node record.js <out.json> <seed> [seed...]
// Every clip is a stretch of the match film: the root on the ice, 19 bones, the stick and the face, 60 frames a second.
const F = require('../../tests/load.js'), fs = require('fs'); require('../../js/anim.js');
const { M, V, R } = F, STEP = 1 / 60, [, , out, ...seeds] = process.argv, best = new Map(), KEEP = 8 * 60;

/** Keep the better take of a clip: score first, then length. */
function take(name, film, W, key, from, to, score) {
  const a = Math.round((W.t - from) * 60), b = Math.round((W.t - to) * 60), old = best.get(name); if (a >= film.count - 1 || a > KEEP || a - b < 12 || (old && old.score >= score)) return;
  const n = a - b + 1, rows = []; let x0, z0, inv;
  for (let k = 0; k < n; k++) {
    const f = film.ago(a - k); let i = -1; for (let q = 0; q < f.n; q++) if (f.key[q] === key) i = q; if (i < 0 || (k && f.cut !== film.ago(a).cut)) return;
    const q = F.between(f, f, i, 1); if (!k) { x0 = q.x; z0 = q.z; inv = R.ry(-q.h); rows.h0 = q.h; }
    const at = p => R.apply(inv, [p[0] - x0, p[1], p[2] - z0]), row = [...at([q.x, 0, q.z]), M.wrap(q.h - rows.h0)];
    for (let j = 0; j < 19; j++) row.push(...at(q.bones.o[j]), ...R.mul(inv, q.bones.f[j]));
    if (q.stick) row.push(1, ...at([0, 1, 2].map(c => q.root.p[c] + (q.stick.o[c] - q.root.p[c]) / (q.size || 1))), ...R.mul(inv, q.stick.f)); else row.push(0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1); row.push(...q.face); if (row.some(v => !Number.isFinite(v))) return; rows.push(row);
  }
  best.set(name, { name, score, n, width: rows[0].length, data: Buffer.from(new Float32Array(rows.flat()).buffer).toString('base64') });
}

const BIG = /split|dive|stack|reach|sprawl|poke|paddle|post|cover/, nice = { back: 'Shot_Backhand', wrist: 'Shot_Wrist', snap: 'Shot_Snap', slap: 'Shot_Slap', one: 'Shot_OneTimer' };
for (const seed of seeds.map(Number)) {
  const W = new F.Match({ clubs: [seed % 6, (seed + 2) % 6], minutes: 2, seed, users: [] }), film = new F.Film(), G = [null, null], P = new Map(); W.fx.length = 0;
  for (let i = 0; i < 60 * 900 && W.phase !== 'final'; i++) {
    W.step(STEP); W.fx.length = 0; if (W.phase === 'break') W.next(); film.shoot(W, STEP);
    // goalies: from just before the move until he is back on his feet
    W.goalies.forEach((g, t) => {
      if (!g) { G[t] = null; return; } const busy = g.state === 'save' || g.state === 'slide', c = G[t];
      if (busy && (!c || (c.move !== g.move && BIG.test(g.move)))) G[t] = { move: g.move, t: W.t, up: 0, stop: false }; // a last-ditch move often grows out of another one
      if (c && G[t] !== c) return;
      if (c) { if (W.news.some(n => n.kind === 'save' && n.team === t)) c.stop = true; if (busy) c.up = 0; else if (!c.up) c.up = W.t; if (W.t - c.t > 3.2 || (c.up && W.t - c.up > 0.45)) { if (g.hand > 0) take('Goalie_' + c.move[0].toUpperCase() + c.move.slice(1), film, W, g.key, c.t - 0.35, W.t, (c.stop ? 10 : 0) + Math.min(2.4, W.t - c.t)); G[t] = null; } }
    });
    // skaters
    for (const p of W.skaters) {
      let s = P.get(p.key); if (!s) P.set(p.key, (s = { shots: p.stats.shots, down: 0, fwd: 0, back: 0, stop: 0, cheer: 0, kind: '', pend: [] })); const v = Math.hypot(p.vx, p.vz), key = p.key, right = p.info.hand > 0;
      const kind = p.act && (p.act.kind || p.act); if (typeof kind === 'string' && nice[kind] && s.kind !== kind) { s.pend.push({ at: W.t + 0.75, name: nice[kind], from: W.t - 0.55 }); } s.kind = typeof kind === 'string' ? kind : '';
      if (p.stats.shots > s.shots) { s.shots = p.stats.shots; }
      if (p.down && !s.down) s.down = W.t; if (!p.down && s.down) { s.pend.push({ at: W.t + 0.35, name: 'Skater_FallAndRise', from: s.down - 0.4, long: true }); s.down = 0; }
      const clean = !p.down && !p.act && !p.shot; s.fwd = clean && v > 7.2 && !(p.back > 0.2) ? s.fwd + 1 : 0; s.back = clean && v > 3.5 && p.back > 0.85 ? s.back + 1 : 0;
      if (s.fwd === 120) take(W.puck.owner === p ? 'Skater_CarryPuck' : 'Skater_Stride', film, W, key, W.t - 2, W.t, right ? 2 : 1); if (s.back === 100) take('Skater_Backward', film, W, key, W.t - 1.6, W.t, right ? 2 : 1);
      if (p.stop && !s.stop) s.pend.push({ at: W.t + 0.7, name: 'Skater_HockeyStop', from: W.t - 0.5 }); s.stop = p.stop; if (p.cheer && !s.cheer) s.pend.push({ at: W.t + 1.6, name: 'Skater_Celebrate', from: W.t - 0.2 }); s.cheer = p.cheer;
      if (p.checking && !s.check) s.pend.push({ at: W.t + 0.6, name: 'Skater_BodyCheck', from: W.t - 0.5 }); s.check = p.checking;
      s.pend = s.pend.filter(e => { if (W.t < e.at) return true; take(e.name, film, W, key, e.from, W.t, (right ? 2 : 1) + (e.long ? Math.min(3, W.t - e.from) : 0)); return false; });
    }
    W.news.length = 0;
  }
}
const clips = [...best.values()].sort((a, b) => a.name < b.name ? -1 : 1);
fs.writeFileSync(out, JSON.stringify({ fps: 60, bones: F.BONES, clips })); console.log(clips.map(c => `${c.name} ${(c.n / 60).toFixed(1)}s ${c.score.toFixed(1)}`).join('\n'));
