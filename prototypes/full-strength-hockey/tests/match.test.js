// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
'use strict';
// Whole matches from the first face-off to the final horn, and what must be true at every moment of them.
const test = require('node:test'), assert = require('node:assert'), F = require('./load.js'), K = F.RINK, STEP = 1 / 60;

/** Play a match out. each: called every step. */
function play(o, each) { const W = new F.Match(Object.assign({ clubs: [0, 1], minutes: 1, seed: 1, users: [] }, o)), goals = [0, 0]; let i = 0; for (; i < 60 * 1500 && W.phase !== 'final'; i++) { W.step(STEP); W.fx.length = 0; if (W.phase === 'break') W.next(); while (W.news.length) { const n = W.news.shift(); if (n.kind === 'goal') goals[n.team]++; } if (each) each(W, i); } return { W, goals, secs: i / 60 }; }

for (const [seed, clubs] of [[3, [0, 1]], [8, [4, 2]], [21, [5, 3]]]) test(`match ${seed} is legal from start to finish`, () => {
  let many = 0, out = 0, far = 0; const { W, goals } = play({ seed, clubs }, W => {
    const k = W.puck; assert.ok(Number.isFinite(k.x + k.y + k.z + k.vx + k.vz), 'the puck is somewhere'); if (Math.abs(k.x) > K.L + 0.3 || Math.abs(k.z) > K.W + 0.3) out++; assert.ok(k.y >= -0.01, 'the puck is on or over the ice');
    for (const p of W.skaters) { assert.ok(Number.isFinite(p.x + p.z + p.h + p.vx + p.vz), 'a skater is somewhere'); if (Math.hypot(p.vx, p.vz) > 13) far++; }
    if (W.live) for (let t = 0; t < 2; t++) { const on = W.skaters.filter(p => p.team === t && !p.leaving && F.fit(p)).length, top = W.rules.strength(t) + (W.goalies[t] ? 0 : 1); if (on > top) many++; }
  });
  assert.equal(W.phase, 'final'); assert.ok(W.winner === 0 || W.winner === 1); assert.ok(W.rules.score[W.winner] > W.rules.score[1 - W.winner] || W.rules.shootout, 'the winner has more goals');
  assert.ok(many < 60, `too many men for ${many} steps`); assert.equal(far, 0, 'nobody skates faster than people can'); assert.ok(out < 400, `puck out of the rink for ${out} steps`); if (!W.rules.shootout) assert.deepEqual(goals, Array.from(W.rules.score));
});
test('the same seed gives the same match', () => { const a = play({ seed: 12 }), b = play({ seed: 12 }); assert.deepEqual([a.W.rules.score, a.secs, a.W.stats[0].shots], [b.W.rules.score, b.secs, b.W.stats[0].shots]); });
test('a shootout is real attempts, some of them goals, and ends with a winner', () => {
  let tries = 0, hits = 0; for (let seed = 1; seed <= 10; seed++) { const W = new F.Match({ clubs: [seed % 6, (seed + 2) % 6], minutes: 5, seed, users: [], mode: 'shootout' }); let at = null, long = 0; for (let i = 0; i < 60 * 400 && !W.done; i++) { const was = W.phase; W.step(STEP); if (W.phase === 'shot' && was !== 'shot') at = W.t; if (was === 'shot' && W.phase === 'after') { tries++; assert.ok(W.t - at > 2.5, 'an attempt takes time'); if (W.shotOver.goal) hits++; } long = i; }
    const s = W.rules.shootout.shots.map(l => l.filter(Boolean).length); assert.ok(W.done, 'it ends'); assert.ok(s[W.winner] > s[1 - W.winner], 'more goals wins'); assert.ok(long > 60); }
  assert.ok(hits / tries > 0.15 && hits / tries < 0.65, `${hits} of ${tries} went in`);
});
