// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
'use strict';
// The goalie picks the save a real one would, for the situation he is in. Run: node --test tests/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const F = require('./load.js'), K = F.RINK, DT = 1 / 60;
const set = { down: false, style: 'hybrid', speed: 0, close: false }, move = (x, y, t = 0.25, o = {}) => F.pickSave(x, y, t, Object.assign({}, set, o)).move;

test('along the ice between the legs: he shuts the five-hole', () => assert.equal(move(0.05, 0.02), 'fiveHole'));
test('low to a side: butterfly, wider: a kick with that pad', () => { assert.equal(move(0.4, 0.1), 'butterfly'); assert.equal(move(0.85, 0.1), 'kickL'); assert.equal(move(-0.85, 0.1), 'kickR'); });
test('at the body he smothers it, high at the body he takes it on the chest', () => { assert.equal(move(0.1, 0.5), 'smother'); assert.equal(move(0.1, 1.0), 'chest'); });
test('high to the glove he stays up and catches it', () => { const s = F.pickSave(0.5, 1.0, 0.3, set); assert.equal(s.move, 'stance'); assert.equal(s.aim, true); });
test('far away with time to spare he pushes across; without time he stretches', () => { assert.equal(move(1.5, 0.1, 0.6), 'slide'); assert.match(move(1.5, 0.1, 0.1), /^split/); assert.match(move(1.5, 0.9, 0.1), /^dive/); });
test('beaten on his feet: a split, or two pads stacked if that is his style and he is moving', () => {
  assert.equal(F.lastDitch({ glove: true }), 'splitL'); assert.equal(F.lastDitch({ glove: false, acro: true, speed: 3 }), 'stackR'); assert.equal(F.lastDitch({ glove: true, high: true }), 'diveL');
});
test('beaten on his knees: glove side the glove or the toe, stick side the paddle reached back', () => { assert.equal(F.lastDitch({ down: true, glove: false }), 'reachR'); assert.equal(F.lastDitch({ down: true, glove: true, high: true }), 'diveL'); });
test('the puck is already past him: he goes back for it', () => { assert.equal(F.lastDitch({ behind: true, glove: true }), 'diveL'); assert.equal(F.lastDitch({ behind: true, glove: false }), 'reachR'); });
test('flat on the ice he does not try to stand up first', () => assert.equal(F.lastDitch({ belly: true }), 'sprawl'));

/** The goalie hugging one post, down, and the puck on an opponent's stick at the other side. */
function openSide(spread) {
  const m = new F.Match({ clubs: [0, 1], minutes: 5, seed: 11, injuries: false }); for (let i = 0; i < 900 && m.phase !== 'play'; i++) m.step(DT);
  const d = m.dir(0), g = m.goalies[1], p = m.skaters.find(q => q.team === 0); m.skaters = [p]; F.think = () => {}; p.wish.x = p.wish.z = 0;
  g.x = d * (K.GOAL - 0.5); g.z = -0.7; g.h = Math.atan2(-d, 0); g.s.set(F.SAVES.butterfly); g.state = 'after'; g.move = 'butterfly';
  m.place(p, d * (K.GOAL - 1.6), spread, Math.atan2(d, 0)); Object.assign(m.puck, F.makePuck()); m.puck.x = p.bx; m.puck.z = p.bz; m.puck.owner = p; m.rules.last = null;
  return { m, g, p };
}
test('a man with the puck at the open side makes him throw himself across', () => {
  const think = F.think, { m, g, p } = openSide(1.5); F.startShot(m, p, 'snap', { z: 0.6, y: 0.1 }); let big = null;
  for (let i = 0; i < 40 && !big; i++) { m.step(DT); m.fx.length = 0; if (g.state === 'save' && /split|dive|stack|reach|sprawl/.test(g.move)) big = g.move; }
  F.think = think; assert.ok(big, 'he made a last-ditch save');
});
test('square to the shooter he keeps to the ordinary saves', () => {
  const think = F.think, { m, g, p } = openSide(0); g.z = 0; g.s.set(F.SAVES.stance); let big = false;
  for (let i = 0; i < 30; i++) { m.step(DT); m.fx.length = 0; if (/split|dive|stack|reach|sprawl/.test(g.move)) big = true; }
  F.think = think; assert.equal(big, false);
});
