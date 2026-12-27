// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
'use strict';
// Does every shout have a face to go with it, and does the face belong to that shout?
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const js = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const g = { console, Math, JSON, atob, performance: { now: () => 0 }, THREE: {} }; g.window = g.globalThis = g; vm.createContext(g); vm.runInContext(js('config.js') + js('js/core.js') + ';FSH.DATA = FSH.DATA || {};', g); for (const f of ['assets/lips.js', 'js/voice.js']) vm.runInContext(js(f), g, { filename: f });
const F = g.FSH, D = F.DATA.lips, ids = Object.keys(F.WORDS).flatMap(w => [0, 1, 2].map(v => [w, v])), names = [...D.had, ...D.names], most = (id, n) => { const l = F.lips(id), c = names.indexOf(n); let m = 0; for (let t = 0; t < l.length; t += 1 / 60) { const q = l.at(t); if (q) m = Math.max(m, q[c]); } return m; };

test('every word in every voice has a face, and closes its mouth a fifth of a second after the sound', () => {
  assert.equal(Object.keys(D.words).length, ids.length); for (const [w, v] of ids) { const l = F.lips(w + v), s = F.recording(w, v).length / F.VOICE_RATE; assert.ok(l, w + v); assert.ok(l.length - s > 0.1 && l.length - s < 0.3, `${w}${v}: face ${l.length.toFixed(2)} s, sound ${s.toFixed(2)} s`); }
});
test('a face stays a face: sixteen numbers, all between nothing and full', () => {
  for (const [w, v] of ids) { const l = F.lips(w + v); assert.equal(l.at(-0.1), null); assert.equal(l.at(l.length + 0.1), null); for (let t = 0; t < l.length; t += 0.013) { const q = l.at(t); if (!q) continue; assert.equal(q.length, 16); assert.ok(q.every(x => x >= 0 && x <= 1)); } }
});
test('mouths fit the words: ohh is round, whoo is astonished, yeah is open and glad', () => {
  for (const v of [0, 1, 2]) { const r = w => most(w + v, 'pucker') + most(w + v, 'funnel'); assert.ok(r('ohh') > r('hey') + 0.2, 'ohh rounder than hey'); assert.ok(most('whoo' + v, 'up') > 0.3, 'whoo lifts the brows'); assert.ok(most('whoo' + v, 'smile') < most('yeah' + v, 'smile'), 'whoo smiles less than yeah'); assert.ok(most('yeah' + v, 'open') > 0.25, 'yeah opens the mouth'); assert.ok(most('yeah' + v, 'smile') > most('ow' + v, 'smile'), 'yeah smiles more than ow'); }
});
test('the shapes in the file are as many as the names', () => { assert.equal(D.shapes.length, D.names.length); assert.ok(D.shapes.every(s => s.n > 0 && s.d.length > 100)); });
