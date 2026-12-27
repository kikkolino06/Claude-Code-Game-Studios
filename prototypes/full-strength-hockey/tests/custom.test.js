// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
'use strict';
// What a person made their own: is it kept, does it come back, and can it always be undone?
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const js = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

/** The game's club data and custom.js, with a store that stays between visits. */
function visit(store) {
  const g = { console, Math, JSON, performance: { now: () => 0 }, THREE: {}, localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { if (store.full) throw new Error('full'); store[k] = v; } }, Image: class { set src(v) { this.complete = true; this.naturalWidth = 8; } } }; g.window = g.globalThis = g; vm.createContext(g);
  for (const f of ['config.js', 'js/core.js', 'js/pose.js', 'js/rules.js', 'js/teams.js']) { if (f === 'js/pose.js') g.FSH.DATA = g.FSH.DATA || {}; try { vm.runInContext(js(f), g, { filename: f }); } catch (e) { if (f !== 'js/pose.js') throw e; } }
  g.FSH.Look = { FONT: 'Arial', lum: c => parseInt(c.slice(1, 3), 16) / 255 }; vm.runInContext(js('js/custom.js'), g, { filename: 'custom.js' }); return g.FSH;
}
const picture = { toDataURL: () => 'data:image/png;base64,AAAA', width: 8, height: 8 }, plain = o => JSON.parse(JSON.stringify(o));

test('every goalie comes with a full mask of his own', () => {
  const F = visit({}), seen = new Set(); for (const T of F.TEAMS) T.G.forEach((g, i) => { const m = F.custom.mask(T, i); assert.ok(m.pattern >= 0 && m.pattern < F.PATTERNS.length); assert.equal(m.colors.length, 3); assert.ok(F.FINISH[m.finish]); assert.ok(m.layers.some(l => l.kind === 'crest' && l.club === T.key)); assert.ok(m.layers.some(l => l.text === String(g.num))); assert.ok(m.layers.some(l => l.text === g.last.toUpperCase())); seen.add(m.pattern + m.colors.join()); });
  assert.equal(seen.size, 12, 'no two of the twelve goalies look alike');
});
test('a changed mask is there again on the next visit, and only that one', () => {
  const store = {}, F = visit(store), T = F.TEAMS[2], m = plain(F.custom.mask(T, 1)); m.pattern = 8; m.colors[0] = '#123456'; m.layers.push(plain(F.newLayer('shape', { shape: 'bolt', color: '#ffffff' }))); F.custom.setMask(T, 1, m);
  const G = visit(store), n = G.custom.mask(G.TEAMS[2], 1); assert.deepEqual(plain(n), m); assert.notEqual(G.custom.mask(G.TEAMS[2], 0).colors[0], '#123456');
  G.custom.setMask(G.TEAMS[2], 1, null); assert.notEqual(visit(store).custom.mask(G.TEAMS[2], 1).pattern, 8);
});
test('a club can be renamed and recoloured, and put back as it came', () => {
  const store = {}, F = visit(store), T = F.TEAMS[0], was = plain([T.id, T.city, T.name, T.crest, T.home, T.away]), c = F.custom.club(T); Object.assign(c, { id: 'NWD', city: 'Northwold', name: 'Wind', crest: 'owl', home: { base: '#ff0000' } }); F.clubCustom(); F.custom.save();
  const G = visit(store), U = G.TEAMS[0]; assert.deepEqual([U.id, U.city, U.name, U.crest, U.home.base, U.key], ['NWD', 'Northwold', 'Wind', 'owl', '#ff0000', was[0]]); assert.equal(U.home.trim, was[4].trim); assert.equal(U.away.base, was[5].base);
  G.custom.reset(U); assert.deepEqual(plain([U.id, U.city, U.name, U.crest, U.home, U.away]), was);
});
test('deleting an own logo takes it off every mask and jersey', () => {
  const F = visit({}), T = F.TEAMS[1], l = F.custom.addLogo('Bear', picture), m = plain(F.custom.mask(T, 0)), n = m.layers.length; m.layers.push(plain(F.newLayer('logo', { logo: l.id }))); F.custom.setMask(T, 0, m); F.custom.club(T).crest = 'own:' + l.id; F.clubCustom(); assert.equal(T.crest, 'own:' + l.id);
  F.custom.dropLogo(l.id); F.clubCustom(); assert.equal(F.custom.mask(T, 0).layers.length, n); assert.equal(T.crest, 'anvil'); assert.equal(F.custom.data.logos.length, 0);
});
test('two logos never share a name tag, also after one is deleted', () => { const F = visit({}), a = F.custom.addLogo('A', picture), b = F.custom.addLogo('B', picture); F.custom.dropLogo(a.id); const c = F.custom.addLogo('C', picture); assert.notEqual(b.id, c.id); });
test('a broken or missing store never stops the game', () => { for (const bad of ['', '{', 'null', '[]', '{"v":9}', '{"v":1}']) { const F = visit({ 'fsh-club': bad }); assert.equal(F.TEAMS.length, 6); assert.ok(F.custom.mask(F.TEAMS[0], 0).layers.length); } });
test('a full store is noticed, not hidden', () => { const F = visit({ full: true }); F.custom.addLogo('Big', picture); assert.equal(F.custom.kept, false); });
