// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
'use strict';
// The browser game's half of the comparison: plays one evening and prints a number for every step
// made from everything on the ice. same.cpp does the same with the C++ game; same.sh compares them.
//   node same.js match <seed> <home> <away> <minutes> <flags> <steps> [dump this step]
//   node same.js clubs | poses | rules
// flags: p playoff, s shootout, u one person playing, U one on each side, i no injuries, h many injuries, f film, 0-3 difficulty
for (const k of ['sin', 'cos', 'atan', 'atan2', 'exp', 'pow']) { const f = Math[k]; Math[k] = (...a) => Math.fround(f(...a)); }
Math.hypot = (x, y, z = 0) => Math.fround(Math.sqrt(x * x + y * y + z * z));
const F = require('../../tests/load.js');
require('../../js/anim.js');
const STEP = 1 / 60;
const [mode, ...arg] = process.argv.slice(2);

// ---- one number for a list of numbers: FNV-1a over their 64 bits ------------------------------------------
const f64 = new Float64Array(1), u32 = new Uint32Array(f64.buffer);
let h1 = 0, h2 = 0, dump = null;
const begin = () => { h1 = 0x811c9dc5; h2 = 0x1b873593; };
const put = (name, v) => {
  v = v === true ? 1 : v ? +v : 0; f64[0] = v;
  h1 = Math.imul(h1 ^ u32[0], 16777619); h2 = Math.imul(h2 ^ u32[1], 16777619); h1 = (h1 + (h2 >>> 7)) | 0;
  if (dump) dump.push(name + ' ' + v.toPrecision(17).replace(/\.?0+$/, '').replace(/\.?0+e/, 'e') + ' ' + u32[1].toString(16).padStart(8, '0') + u32[0].toString(16).padStart(8, '0'));
};
const words = (name, s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); put(name, h >>> 0); };
const total = () => ((h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0'));

const SLOT = ['LW', 'C', 'RW', 'LD', 'RD', 'X'], PHASE = ['setup', 'set', 'draw', 'play', 'dead', 'goal', 'break', 'final', 'one', 'shot', 'after'], ACT = ['shot', 'pass', 'poke', 'lift', 'check', 'block', 'draw'];
const STATE = ['idle', 'set', 'save', 'slide', 'after', 'cover', 'poke', 'post', 'play', 'out'], KIND = ['wrist', 'snap', 'slap', 'one', 'back', 'tip'], FALL = ['belly', 'back', 'side', 'fours'];
const MOVE = ['stance', 'tall', 'portrait', 'relaxed', 'butterfly', 'tight', 'fiveHole', 'smother', 'chest', 'kickL', 'kickR', 'postL', 'postR', 'paddle', 'poke', 'cover', 'splitL', 'splitR', 'diveL', 'diveR', 'stackL', 'stackR', 'reachR', 'reachL', 'sprawl', 'kneel', 'play', 'slide', 'glove', 'blocker'];
const FX = ['whiff', 'shot', 'pass', 'stick', 'slide', 'spray', 'boards', 'glass', 'post', 'mesh', 'ice', 'body', 'pad', 'mask', 'glove', 'hit', 'fall', 'bodyboards', 'netoff', 'lamp', 'whistle', 'horn', 'drop', 'save', 'goal', 'out', 'hurt'];
const SIGN = ['none', 'arm', 'offside', 'icing', 'washout', 'goal', 'whistle', 'trip', 'hook', 'hold', 'slash', 'interference', 'highstick', 'rough', 'board', 'charge', 'crosscheck', 'delay', 'head', 'tooMany', 'penaltyShot', 'catch', 'drop'];
const JOB = ['', 'top', 'halfL', 'halfR', 'bumper', 'net', 'low', 'slot', 'support', 'pointS', 'pointW', 'high', 'cover', 'lane0', 'lane1', 'lane2', 'laneX', 'trail', 'last', 'wall', 'swing', 'stretch', 'stretch2', 'partner', 'net2', 'press', 'press2', 'contain', 'boards', 'gapS', 'gapW', 'gap', 'middle', 'back', 'mark', 'front', 'boxHL', 'boxHR', 'boxLL', 'boxLR', 'triH', 'triL', 'triR', 'boxM', 'loose', 'tag'];

function skater(p, n) {
  const q = (k, v) => put(n + '.' + k, v);
  q('key', p.key); q('slot', SLOT.indexOf(p.slot));
  for (const k of ['x', 'z', 'vx', 'vz', 'h', 'ax', 'az', 'legs', 'shift', 'stagger', 'noGrab', 'noAct', 'immune', 'checking', 'brace', 'hitCool', 'bs', 'bf', 'by', 'vs', 'vf', 'vy', 'bx', 'bz', 'ts', 'tf', 'ty', 'deke', 'dekeF', 'protect', 'one', 'hold', 'drive', 'back', 'stop', 'cross', 'twist', 'pump', 'crouch', 'pitch', 'phase', 'cheer', 'scan', 'thinkAt', 'entering']) q(k, p[k]);
  const h = p.head; for (const k of ['yaw', 'pitch', 'up', 'down']) q('head.' + k, h[k]);
  for (const k of ['x', 'z', 'hustle', 'brake']) q('wish.' + k, p.wish[k]);
  q('face', p.face === null || p.face === undefined ? -99 : p.face); q('guard', p.guard ? p.guard[0] : -99);
  q('job', p.job ? 1 : 0); if (p.job) { q('job.x', p.job.x); q('job.z', p.job.z); }
  const a = p.act; q('act', a ? ACT.indexOf(a.k) + 1 : 0); if (a) { q('act.t', a.t); if (a.k === 'shot') { q('act.kind', KIND.indexOf(a.kind)); q('act.load', a.load); q('act.aim', a.aim.z); q('act.phase', ['load', 'fire', 'follow'].indexOf(a.phase)); } }
  const d = p.down; q('down', d ? 1 : 0); if (d) for (const k of ['t', 'k', 'stay', 'up', 'twist', 'rise', 'dir', 'hurt']) q('down.' + k, d[k]);
  if (d) q('down.pose', FALL.indexOf(d.pose));
  q('leaving', p.leaving ? p.leaving.x : -99); q('hurt', p.hurt ? p.hurt.sev : 0); q('toi', p.stats.toi); q('pm', p.stats.pm); q('sog', p.stats.sog); q('hits', p.stats.hits); q('blk', p.stats.blk);
}
function state(W, film) {
  const k = W.puck, R = W.rules;
  put('phase', PHASE.indexOf(W.phase)); put('phaseT', W.phaseT); put('t', W.t); put('tick', W.tick); put('cut', W.cut); put('live', W.live); put('shootLive', W.shootLive); put('poss', W.ai.poss); put('since', W.ai.since); put('hold', W.phase === 'dead' ? W.hold : 0);
  for (const n of ['x', 'y', 'z', 'vx', 'vy', 'vz', 'spin', 'ang', 'free', 'still', 'wobble', 'inNet', 'out', 'counted']) put('puck.' + n, k[n]);
  put('puck.owner', k.owner ? k.owner.key : -1); put('puck.held', k.held ? k.held.key : -1); put('puck.shot', k.shot ? k.shot.by.key : -1); put('puck.pass', k.pass ? k.pass.by.key : -1); put('puck.hand', k.hand ? k.hand.z : -99);
  put('touch', W.lastTouch ? W.lastTouch.key : -1);
  put('men', W.skaters.length); W.skaters.forEach((p, i) => skater(p, 's' + i));
  W.goalies.forEach((g, i) => {
    const n = 'g' + i, q = (a, v) => put(n + '.' + a, v); q('in', g ? 1 : 0); if (!g) return;
    q('key', g.key); q('state', STATE.indexOf(g.state)); q('move', MOVE.indexOf(g.move)); for (const a of ['x', 'z', 'vx', 'vz', 'h', 't', 'until', 'screen', 'hold', 'held', 'bumped', 'pulled']) q(a, g[a]);
    q('head.yaw', g.head.yaw); q('head.pitch', g.head.pitch); g.s.forEach((v, j) => q('s' + j, v)); g.sv.forEach((v, j) => q('v' + j, v)); q('read', g.read ? (g.read.at ? 1 : -50) : -99); q('aim', g.aim ? g.aim.x : -99);
    for (const a of ['shots', 'saves', 'ga', 'big']) q('stats.' + a, g.stats[a]);
  });
  W.officials.forEach((o, i) => { const n = 'o' + i, q = (a, v) => put(n + '.' + a, v); for (const a of ['x', 'z', 'vx', 'vz', 'h', 'side']) q(a, o[a]); q('head.yaw', o.head.yaw); q('sig', o.sig ? SIGN.indexOf(o.sig.name) : 0); q('sig.k', o.sig ? o.sig.k : 0); });
  W.nets.forEach((n, i) => { put('net' + i + '.off', n.off); put('net' + i + '.a', n.a); put('net' + i + '.shake', n.shake); put('net' + i + '.push', n.push[0]); });
  put('period', R.period); put('clock', R.clock); put('score0', R.score[0]); put('score1', R.score[1]); put('time', R.time); put('pending', R.pending.length); put('offside', R.offside ? R.offside.team + 1 : 0); put('icing', R.icing ? R.icing.team + 1 : 0); put('noChange', R.noChange);
  for (let t = 0; t < 2; t++) { put('box' + t, R.boxes[t].length); for (const p of R.boxes[t]) put('left', p.left); put('zone' + t, R.inZone[t]); const s = W.stats[t]; for (const a of ['shots', 'hits', 'blocks', 'takeaways', 'giveaways', 'pim', 'ppg', 'pp', 'fow', 'passes', 'passOk', 'attack', 'looks', 'blind', 'hurt']) put('stats' + t + '.' + a, s[a]); }
  put('users', W.users.length); W.users.forEach((u, i) => { put('u' + i, u.p ? u.p.key : -1); put('u' + i + '.idle', u.idle); });
  put('fx', W.fx.length); for (const e of W.fx) { put('fx.type', FX.indexOf(e.type)); put('fx.x', e.x); put('fx.z', e.z); }
  put('news', W.news.length); for (const n of W.news) { words('news ' + (dump ? n.text : ''), n.text); put('news.team', n.team === undefined ? -1 : n.team); }
  if (film) { const f = film.shoot(W, STEP); put('film.n', f.n); for (let i = 0; i < f.n * F.A.N; i++) put('film' + Math.floor(i / F.A.N) + '.' + (i % F.A.N), f.data[i]); for (let i = 0; i < 8; i++) { put('film.puck' + i, f.puck[i]); put('film.net' + i, f.nets[i]); }
    for (let i = 0; i < f.n; i++) { const b = F.between(film.last, f, i, 0.37); put('between' + i + '.x', b.x); put('between' + i + '.h', b.h); b.face.forEach(v => put('between.face', v)); b.bones.o.forEach(v => v.forEach(w => put('between.bone', w))); b.bones.f.forEach(v => v.forEach(w => put('between.turn', w))); if (b.stick) b.stick.o.forEach(v => put('between.stick', v)); } }
}

/** Somebody at the keys: every few steps he presses something else. */
function script(seed) {
  const r = F.stream(seed); let next = 0, i = {};
  return (u, tick) => {
    if (tick >= next) {
      next = tick + 3 + Math.floor(r() * 30); i = {};
      const a = r() * 6.28, m = r() < 0.2 ? 0 : 1; i.x = Math.sin(a) * m; i.z = Math.cos(a) * m;
      for (const k of ['hustle', 'back', 'shoot', 'pass', 'check', 'lift', 'drop', 'look', 'change', 'pull']) i[k] = r() < { hustle: 0.5, back: 0.15, shoot: 0.3, pass: 0.25, check: 0.2, lift: 0.08, drop: 0.05, look: 0.25, change: 0.02, pull: 0.004 }[k];
      i.moved = r() < 0.5; const w = r(); i.aim = null; i.net = null;
      if (w < 0.4) { const x = -28 + r() * 56; i.aim = { x, z: -12 + r() * 24 }; } else if (w < 0.6) { const z = -1.5 + r() * 3; i.net = { z, y: r() * 1.4 }; }
      if (r() < 0.02) next = tick + 700; // he walks away for a while
      if (next > tick + 600) i = { x: 0, z: 0, aim: null, net: null };
    }
    u.in = Object.assign({}, i);
  };
}

if (mode === 'match') {
  const [seed, home, away, minutes, flags, steps, at] = arg, has = c => flags.includes(c), d = flags.match(/[0-3]/); if (d) window.CONFIG.difficulty.value = +d[0]; if (has('h')) window.CONFIG.injuryRate.value = 40;
  const users = has('U') ? [{ team: 0 }, { team: 1 }] : has('u') ? [{ team: 0 }] : [];
  const W = new F.Match({ clubs: [+home, +away], minutes: +minutes, seed: +seed, playoff: has('p'), mode: has('s') ? 'shootout' : 'match', injuries: !has('i'), users }), film = has('f') ? new F.Film() : null, hands = users.map((u, i) => script(+seed * 31 + i)), out = [];
  W.fx.length = 0;
  for (let n = 0; n < +steps; n++) {
    W.users.forEach((u, i) => hands[i](u, n)); if (W.phase === 'break') W.next();
    W.step(STEP);
    if (at !== undefined && n < +at) { W.fx.length = 0; W.news.length = 0; if (film) film.shoot(W, STEP); continue; }
    dump = at !== undefined ? [] : null; begin(); state(W, film);
    if (dump) { console.log(dump.join('\n')); break; }
    out.push(total()); W.fx.length = 0; W.news.length = 0;
    if (W.done && W.phase === 'final' && W.phaseT > 4) break;
  }
  if (out.length) { const R = W.rules; console.log(out.join('\n')); console.log(`end ${out.length} steps, score ${R.score.join('-')}, period ${R.period}, shots ${W.stats[0].shots}-${W.stats[1].shots}, penalties ${W.stats[0].pim}-${W.stats[1].pim}, hurt ${W.stats[0].hurt || 0}-${W.stats[1].hurt || 0}, stars ${W.stars().map(p => p.key).join(' ')}`); }
}
if (mode === 'clubs') {
  dump = []; const POS = ['LW', 'C', 'RW', 'LD', 'RD', 'X', 'G', 'O'];
  const man = (n, p) => { const q = (k, v) => put(n + '.' + k, v); q('num', p.num); words(n + '.name ' + p.first + ' ' + p.last, p.first + p.last); q('pos', POS.includes(p.pos) ? POS.indexOf(p.pos) : 7); q('hand', p.hand); q('weight', p.weight); q('size', p.size); q('face', p.face); q('letter', p.letter ? p.letter.charCodeAt(0) : 0); q('acrobat', p.style === 'acro'); for (const k of ['speed', 'accel', 'edges', 'hands', 'shot', 'acc', 'pass', 'stick', 'strength', 'balance', 'stamina', 'sense', 'draw', 'aggr', 'disc', 'angle', 'rebound', 'agility', 'reflex', 'glove', 'puck']) q(k, p.a[k]); };
  F.TEAMS.forEach((c, i) => { words('club ' + c.city + ' ' + c.name, c.city + c.name); for (const k of ['attack', 'defence', 'goal', 'rate', 'press']) put('club' + i + '.' + k, k in c ? c[k] : c.rating[k]); c.F.flat().concat(c.D.flat(), c.G).forEach((p, j) => man('club' + i + '.' + j, p)); });
  for (let i = 0; i < 4; i++) man('official' + i, F.officialInfo(i));
  console.log(dump.join('\n'));
}
if (mode === 'poses') { // skeletons: every goalie move, set piece and a few strides
  dump = []; const root = { p: [0, 0, 0], f: F.R.ry(0.7) }, look = { yaw: 0.3, pitch: 0.2 }, bones = (n, s, g) => { s.forEach((v, i) => put(n + '.s' + i, v)); const b = F.solve(s, root, look, g); b.o.forEach((p, i) => p.forEach((v, j) => put(n + '.p' + i + j, v))); b.f.forEach((f, i) => f.forEach((v, j) => put(n + '.f' + i + j, v))); };
  MOVE.slice(0, 27).forEach(m => { if (F.SAVES[m]) bones(m, F.SAVES[m], true); });
  for (const p of ['belly', 'back', 'side', 'kneel', 'fours', 'block', 'sit', 'cheer', 'stand']) if (F.POSES[p]) bones(p, F.POSES[p], false);
  for (let i = 0; i < 24; i++) { const s = new Float64Array(F.S.N), r = F.stream(i + 5), v = {}; v.speed = r() * 9; v.ax = r.range(-5, 5); v.az = r.range(-5, 5); v.phase = r(); v.drive = r(); v.back = r(); v.stop = r(); v.cross = r.range(-1, 1); v.crouch = r.range(-0.05, 0.2); v.twist = r.range(-0.5, 0.5); v.hand = i % 2 ? 1 : -1; v.pump = r(); v.pitch = r.range(-0.1, 0.4); F.skateSpec(v, s); bones('skate' + i, s, false); for (const g of SIGN.slice(1)) { const q = new Float64Array(s); F.signal(q, g, r() * 2, r()); q.forEach((x, j) => put(g + i + '.' + j, x)); } }
  console.log(dump.join('\n'));
}
