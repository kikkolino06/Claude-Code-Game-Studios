// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
'use strict';
// The rulebook, one rule at a time. Run: node --test tests/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.window = globalThis;
require('../config.js');
require('../js/core.js');
require('../js/rules.js');
const F = globalThis.FSH, K = F.RINK, DT = 1 / 60;

function live(opts) { const r = new F.Rules(opts); r.drop(); return r; }
const sk = (team, id, x, z = 0) => ({ team, id, x, z, back: [x - 0.2, x + 0.2] });
const view = (x, skaters = [], o = {}) => Object.assign({ puck: { x, y: 0, z: o.z || 0, vx: o.vx || 0, vz: 0 }, carrier: null, skaters }, o);
const last = (r, t) => r.out.filter(e => e.t === t).pop();

test('sides change every period and team 0 starts shooting at +x', () => {
  const r = new F.Rules();
  assert.equal(r.dir(0), 1); r.period = 2; assert.equal(r.dir(0), -1); r.period = 3; assert.equal(r.dir(1), -1);
});
test('carrying it in with a teammate already deep is offside at the neutral dot', () => {
  const r = live();
  r.touch({ team: 0, id: 1, x: 7, z: 4, control: true });
  const s = [sk(0, 1, 8.1, 4), sk(0, 2, 12, -3)];
  r.step(DT, view(7, s, { carrier: { team: 0, id: 1 }, z: 4 }));
  r.step(DT, view(8.2, s, { carrier: { team: 0, id: 1 }, z: 4 }));
  assert.equal(last(r, 'whistle').why, 'Offside');
  assert.deepEqual([r.dot.x, r.dot.z], [K.NEUTRAL_X, K.DOT_Z]);
});
test('the carrier may cross ahead of the puck he controls', () => {
  const r = live();
  r.touch({ team: 0, id: 1, x: 7, z: 0, control: true });
  r.step(DT, view(8.2, [sk(0, 1, 9)], { carrier: { team: 0, id: 1 } }));
  assert.equal(r.live, true);
});
test('a dump-in with a man deep is delayed, and tagging up washes it out', () => {
  const r = live();
  r.touch({ team: 0, id: 1, x: 2, z: 0 });
  r.step(DT, view(9, [sk(0, 1, 2), sk(0, 2, 12)], { vx: 15 }));
  assert.ok(r.offside && r.live);
  r.step(DT, view(14, [sk(0, 1, 5), sk(0, 2, 8.0)], { vx: 12 }));
  assert.equal(r.offside, null); assert.equal(r.live, true);
});
test('touching it before tagging up is whistled where the pass came from', () => {
  const r = live();
  r.touch({ team: 0, id: 1, x: -5, z: -5 });
  r.step(DT, view(9, [sk(0, 1, -5), sk(0, 2, 12)], { vx: 15 }));
  r.touch({ team: 0, id: 2, x: 12, z: 0, control: true });
  assert.equal(last(r, 'whistle').why, 'Offside');
  assert.deepEqual([r.dot.x, r.dot.z], [-K.NEUTRAL_X, -K.DOT_Z]);
});
test('defenders who play it back into their own zone cannot win an offside', () => {
  const r = live();
  r.touch({ team: 1, id: 1, x: 5, z: 0, control: true });
  r.step(DT, view(9, [sk(0, 2, 12)], { vx: 15 }));
  assert.equal(r.offside, null);
});
test('a goal during a delayed offside does not count', () => {
  const r = live();
  r.touch({ team: 0, id: 1, x: 2, z: 0 });
  r.step(DT, view(9, [sk(0, 2, 12)], { vx: 30 }));
  r.goalLine({ side: 1 });
  assert.deepEqual(r.score, [0, 0]); assert.match(last(r, 'nogoal').why, /offside/);
});
test('hybrid icing: the defender ahead at the dots means a whistle and tired legs stay out', () => {
  const r = live();
  r.touch({ team: 0, id: 1, x: -3, z: 5 });
  r.step(DT, view(12, [], { vx: 20 }));
  assert.ok(r.icing);
  r.step(DT, view(28, [], { vx: 5, race: { x: 21.5, team: 1 } }));
  assert.equal(last(r, 'whistle').why, 'Icing');
  assert.deepEqual([r.dot.x, r.dot.z], [-K.DOT_X, K.DOT_Z]); assert.equal(r.noChange, 0);
});
test('icing is waved off when the attacker wins the race, when short-handed, and past centre', () => {
  let r = live();
  r.touch({ team: 0, id: 1, x: -3, z: 5 });
  r.step(DT, view(12, [], { vx: 20 }));
  r.step(DT, view(28, [], { vx: 5, race: { x: 21.5, team: 0 } }));
  assert.equal(r.icing, null); assert.equal(r.live, true);
  r = live(); r.boxes[0].push({ id: 9, min: 2, left: 100, counts: true });
  r.touch({ team: 0, id: 1, x: -3, z: 5 }); r.step(DT, view(28, [], { vx: 9 }));
  assert.equal(r.icing, null);
  r = live(); r.touch({ team: 0, id: 1, x: 1, z: 5 }); r.step(DT, view(28, [], { vx: 9 }));
  assert.equal(r.icing, null);
});
test('a penalty is delayed until the offending team has the puck', () => {
  const r = live();
  r.touch({ team: 0, id: 1, x: 10, z: 3, control: true });
  r.foul({ team: 1, id: 7, type: 'trip', x: 10, z: 3 });
  assert.equal(r.live, true);
  r.touch({ team: 0, id: 2, x: 15, z: 3, control: true }); assert.equal(r.live, true);
  r.touch({ team: 1, id: 4, x: 18, z: 3, control: true }); assert.equal(r.live, false);
  assert.equal(r.strength(1), 4); assert.equal(r.advantage(0), 1);
  assert.equal(r.dot.x, K.DOT_X); // the power play starts in the short team's end
});
test('a power-play goal ends a minor, one half of a double minor, and no major', () => {
  for (const [min, left, after] of [[2, 100, 0], [4, 200, 120], [4, 100, 0], [5, 250, 250]]) {
    const r = live(); const p = { id: 7, min, left, counts: true }; r.boxes[1].push(p);
    r.touch({ team: 0, id: 2, x: 20, z: 0 }); r.goalLine({ side: 1 });
    assert.equal(p.left, after, `${min} minutes with ${left} left`); assert.equal(last(r, 'goal').kind, 'power play');
  }
});
test('a goal wipes out the waiting minor; a short-handed goal ends nothing', () => {
  let r = live();
  r.touch({ team: 0, id: 2, x: 20, z: 0, control: true }); r.foul({ team: 1, id: 7, type: 'hook', x: 20, z: 0 });
  r.goalLine({ side: 1 }); assert.equal(r.boxes[1].length, 0); assert.equal(r.strength(1), 5);
  r = live(); r.boxes[0].push({ id: 7, min: 2, left: 100, counts: true });
  r.touch({ team: 0, id: 2, x: 20, z: 0 }); r.goalLine({ side: 1 });
  assert.equal(r.boxes[0].length, 1); assert.equal(last(r, 'goal').kind, 'short-handed');
});
test('never fewer than three skaters; a third penalty waits its turn', () => {
  const r = live();
  for (const id of [1, 2, 3]) r.boxes[0].push({ id, min: 2, left: 120, counts: true });
  assert.equal(r.strength(0), 3);
  r.serve(60); assert.deepEqual(r.boxes[0].map(p => p.left), [60, 60, 120]);
  r.serve(61); assert.equal(r.boxes[0].length, 1); assert.equal(r.strength(0), 4);
});
test('one minor each at full strength is four a side; more pairs cancel', () => {
  let r = live(); r.foul({ team: 0, id: 1, type: 'rough', x: 0, z: 0 }); r.foul({ team: 1, id: 2, type: 'rough', x: 0, z: 0 });
  r.whistle('x', K.DOTS[0]); assert.deepEqual([r.strength(0), r.strength(1)], [4, 4]);
  r = live(); r.boxes[0].push({ id: 9, min: 2, left: 90, counts: true });
  r.foul({ team: 0, id: 1, type: 'rough', x: 0, z: 0 }); r.foul({ team: 1, id: 2, type: 'rough', x: 0, z: 0 });
  r.whistle('x', K.DOTS[0]); assert.deepEqual([r.strength(0), r.strength(1)], [4, 5]);
});
test('overtime is three a side and a penalty gives the other team a fourth skater', () => {
  const r = new F.Rules(); r.period = 3; r.clock = 0; r.live = true; r.endPeriod();
  assert.equal(r.over, false); assert.equal(r.nextPeriod(), 'overtime'); r.drop();
  assert.deepEqual([r.strength(0), r.strength(1)], [3, 3]);
  r.foul({ team: 0, id: 1, type: 'trip', x: 0, z: 0 }); r.whistle('x', K.DOTS[0]);
  assert.deepEqual([r.strength(0), r.strength(1)], [3, 4]);
  r.drop(); r.serve(121); assert.deepEqual([r.strength(0), r.strength(1)], [4, 4]);
  r.touch({ team: 1, id: 2, x: 0, z: 0 }); r.goalLine({ side: r.dir(1) }); assert.equal(r.over, true);
});
test('kicked, batted and high-sticked pucks do not count; a deflection off a skate does', () => {
  for (const [kind, y, ok] of [['kick', 0, 0], ['hand', 0.5, 0], ['stick', 1.3, 0], ['body', 0, 1], ['stick', 0.9, 1]]) {
    const r = live(); r.touch({ team: 0, id: 3, kind, x: 25, z: 0, y }); r.goalLine({ side: 1 });
    assert.equal(r.score[0], ok, `${kind} at ${y}`);
  }
});
test('hand passes are fine in your own end only', () => {
  let r = live(); r.touch({ team: 0, id: 1, kind: 'hand', x: -20, z: 0 }); r.touch({ team: 0, id: 2, x: -18, z: 0 }); assert.equal(r.live, true);
  r = live(); r.touch({ team: 0, id: 1, kind: 'hand', x: 0, z: 0 }); r.touch({ team: 0, id: 2, x: 2, z: 0 }); assert.equal(last(r, 'whistle').why, 'Hand pass');
});
test('puck over the glass from your own end is a minor, off a deflection it is not', () => {
  let r = live(); r.touch({ team: 0, id: 1, x: -20, z: 3 }); r.puckOut({ x: -10, z: 13, over: 'glass', direct: true }); assert.equal(r.strength(0), 4);
  r = live(); r.touch({ team: 0, id: 1, x: -20, z: 3 }); r.puckOut({ x: -10, z: 13, over: 'glass', direct: false }); assert.equal(r.strength(0), 5); assert.equal(r.live, false);
});
test('goalies: outside the trapezoid is a minor, a teammate serves it', () => {
  const r = live(); r.touch({ team: 0, id: 30, x: -28.5, z: 8, goalie: true, control: true });
  assert.equal(r.boxes[0][0].type, 'trapezoid'); assert.equal(r.boxes[0][0].served, true);
});
test('a breakaway foul from behind is a penalty shot, and so is covering it in the crease', () => {
  let r = live(); r.touch({ team: 0, id: 5, x: 18, z: 0, control: true });
  r.foul({ team: 1, id: 7, type: 'trip', x: 18, z: 0, breakaway: true, victim: 5 }); r.whistle('x', K.DOTS[0]);
  assert.deepEqual([r.penaltyShot.team, r.penaltyShot.id], [0, 5]); assert.equal(r.strength(1), 5);
  r = live(); r.foul({ team: 1, id: 7, type: 'cover', x: 26, z: 0, victim: 5 }); r.whistle('x', K.DOTS[0]); assert.equal(r.penaltyShot.team, 0);
});
test('three rounds of shootout stop early, then sudden death', () => {
  const run = seq => { const r = new F.Rules(); r.startShootout(0); let n = 0; for (const g of seq) { if (r.over) break; r.shootoutResult(g); n++; } return [r.over, r.score.join('-'), n]; };
  assert.deepEqual(run([1, 0, 1, 0, 1, 0]), [true, '1-0', 4]);
  assert.deepEqual(run([0, 0, 0, 0, 0, 0, 1, 1, 0, 1]), [true, '0-1', 10]);
  assert.deepEqual(run([1, 0, 0, 1, 0, 0]).slice(0, 1), [false]);
});
test('the clock counts twenty minutes in the real minutes chosen', () => {
  const r = live({ minutes: 5 }); for (let i = 0; i < 600; i++) r.step(DT, view(0));
  assert.ok(Math.abs(r.clock - 1160) < 0.01); assert.equal(F.clockText(61), '1:01'); assert.equal(F.clockText(9.94), '9.9');
});
test('leading after three periods ends it; a tie goes on', () => {
  let r = live(); r.period = 3; r.score = [2, 1]; r.clock = 0.001; r.step(DT, view(0)); assert.equal(last(r, 'final').winner, 0);
  r = live(); r.period = 3; r.score = [1, 1]; r.clock = 0.001; r.step(DT, view(0)); assert.equal(r.over, false);
});
