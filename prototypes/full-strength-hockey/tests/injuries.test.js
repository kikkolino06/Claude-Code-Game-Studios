// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
'use strict';
// Injuries: who gets hurt, when the whistle goes, who sits out and for how long. Run: node --test tests/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const F = require('./load.js'), K = F.RINK, DT = 1 / 60;

/** A match past its opening draw, with the puck in play. */
function playing(o) { const m = new F.Match(Object.assign({ clubs: [0, 1], minutes: 5, seed: 3 }, o)); for (let i = 0; i < 900 && m.phase !== 'play'; i++) m.step(DT); assert.equal(m.phase, 'play'); m.rules.last = null; return m; }
const run = (m, s, until) => { for (let i = 0; i < s * 60; i++) { m.step(DT); m.fx.length = 0; if (until && until()) return true; } return false; };
const heavy = { cause: 'hit', force: 9, wall: false, behind: false };

test('a hit he saw coming hurts far less often than one he never saw', () => {
  const seen = F.hurtOdds({ ...heavy, saw: true }), blind = F.hurtOdds({ ...heavy, saw: false });
  assert.ok(blind > seen * 3, `${blind} against ${seen}`);
});
test('an ordinary check never hurts anybody', () => assert.equal(F.hurtOdds({ cause: 'hit', force: 5, saw: false }), 0));
test('a harder blow is never less dangerous', () => { let last = 0; for (let f = 4; f < 14; f += 0.5) { const o = F.hurtOdds({ ...heavy, force: f, saw: false }); assert.ok(o >= last); last = o; } });
test('a cut from a high stick is never worse than a few shifts', () => { for (let r = 0; r < 1; r += 0.05) assert.equal(F.hurtHow({ cause: 'stick', force: 1 }, r), 1); });
test('play goes on until the hurt team has the puck', () => {
  const r = new F.Rules(); r.drop(); r.touch({ team: 1, id: 9, x: 3, z: 2, control: true });
  r.injured({ team: 0, id: 1, x: 0, z: 0 }); assert.equal(r.live, true);
  r.touch({ team: 1, id: 8, x: 3, z: 2, control: true }); assert.equal(r.live, true);
  r.touch({ team: 0, id: 2, x: 2, z: 2, control: true }); assert.equal(r.live, false);
});
test('a serious injury stops play at once', () => { const r = new F.Rules(); r.drop(); r.touch({ team: 1, id: 9, x: 3, z: 2, control: true }); r.injured({ team: 0, id: 1, x: 0, z: 0, serious: true }); assert.equal(r.live, false); });
test('no whistle when he gets up and goes off by himself', () => {
  const r = new F.Rules(); r.drop(); r.touch({ team: 1, id: 9, x: 3, z: 2, control: true }); r.injured({ team: 0, id: 1, x: 0, z: 0 }); r.recovered(0, 1);
  r.touch({ team: 0, id: 2, x: 2, z: 2, control: true }); assert.equal(r.live, true);
});
test('a team hurt while attacking draws outside the blue line', () => { const r = new F.Rules(); r.drop(); r.touch({ team: 0, id: 2, x: 20, z: 5, control: true }); r.injured({ team: 0, id: 1, x: 20, z: 0, serious: true }); assert.ok(Math.abs(r.dot.x) < K.BLUE); });
test('a man who is shaken up leaves, sits out and comes back', () => {
  const m = playing(), p = m.skaters.find(q => q.team === 0); m.injure(p, 1, 'ribs');
  assert.ok(p.down && p.hurt); assert.ok(run(m, 60, () => !m.skaters.includes(p)), 'he left the ice');
  assert.ok(!F.fit(p)); assert.ok(m.pick(0).every(q => q.p !== p), 'not picked while he is out');
  assert.ok(run(m, 200, () => !p.hurt), 'he came back'); assert.ok(F.fit(p));
});
test('a serious injury ends his match and the news says so once', () => {
  const m = playing(), p = m.skaters.find(q => q.team === 1); m.injure(p, 3, 'knee'); assert.equal(m.rules.live, false);
  assert.ok(run(m, 30, () => m.phase === 'play')); assert.equal(p.gone, true); assert.ok(!m.skaters.includes(p));
  assert.equal(m.log.filter(n => n.kind === 'injury' && n.out).length, 1); assert.ok(m.bench().every(b => b.who !== p));
  assert.equal(m.skaters.filter(q => q.team === 1).length, m.rules.strength(1));
});
test('a goalie who cannot go on is replaced', () => { const m = playing(), g = m.goalies[0]; m.injure(g, 3, 'knee'); assert.ok(run(m, 30, () => m.phase === 'play')); assert.notEqual(m.goalies[0], g); assert.equal(m.goalies[0].hurt, undefined); });
test('with injuries off nobody is ever hurt', () => { const m = playing({ injuries: false }), p = m.skaters[0]; for (let i = 0; i < 200; i++) assert.equal(m.risk(p, { cause: 'stick', force: 1 }), false); assert.equal(p.hurt, undefined); });
test('a high stick that cuts costs four minutes', () => { assert.equal(F.FOULS.highstickBlood.min, 4); });
