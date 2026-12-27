// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
'use strict';
// The ways the players skate in the opening. Run: node --test tests/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const F = require('./load.js'); require('../js/opening.js');
const RING = [0, 1, 2, 3, 4, 5, 6, 7].map(i => [Math.cos(i * Math.PI / 4) * 9, Math.sin(i * Math.PI / 4) * 8]), LINE = [[0, 0], [0, 6], [4, 10], [12, 10]];

test('equal steps along a way are equal steps over the ice', () => { const w = F.way(RING, true); for (let s = 0; s < w.len; s += 0.5) { const a = w.at(s), b = w.at(s + 0.5), d = Math.hypot(b.x - a.x, b.z - a.z); assert.ok(d > 0.47 && d < 0.505, `${d} at ${s}`); } });
test('a ring joins up and turns one way only', () => { const w = F.way(RING, true), a = w.at(0), b = w.at(w.len); assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 1e-6); let turn = 0; for (let s = 0; s < w.len; s += 0.25) turn += F.M.wrap(w.at(s + 0.25).h - w.at(s).h); assert.ok(Math.abs(Math.abs(turn) - Math.PI * 2) < 0.1, String(turn)); });
test('an open way starts and ends where it was told, facing along it', () => { const w = F.way(LINE), a = w.at(0), b = w.at(w.len); assert.ok(Math.hypot(a.x, a.z) < 0.01); assert.ok(Math.hypot(b.x - 12, b.z - 10) < 0.4); assert.ok(Math.abs(a.h) < 0.2); assert.ok(Math.abs(b.h - Math.PI / 2) < 0.2); });
