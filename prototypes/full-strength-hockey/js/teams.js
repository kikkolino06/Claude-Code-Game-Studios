// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
'use strict';
// Six invented clubs and everybody who plays for them. Names, colours and crests are original.
(function (F) {
  const { M } = F;
  const FIRST = 'Aarne Abel Anders Anton Arlo Bastien Beck Bram Caleb Cas Colby Dario Davin Eero Eli Emeric Evan Felix Finn Florian Gael Garrick Hale Hugo Ilya Imre Ivo Jarek Jasper Joel Jonas Kade Kasper Koji Lars Leif Lev Linus Luc Mads Marek Mateo Mikko Milan Nico Niilo Noel Olin Oren Otto Pavel Per Quentin Rafe Remy Rhys Roan Rune Sami Sean Soren Stellan Tadeo Tarek Teo Timo Tobin Tomas Ulric Vance Viggo Wes Wyatt Yann Yuri Zane Ziggy'.split(' ');
  const LAST = 'Penhallow Thackery Brackwell Dunmoor Haskett Marrick Quillan Redfearn Tolliver Underhay Wexcombe Yarwood Ashdown Birchall Eddowes Fennimore Garroway Jessop Kettering Larkspur Nettles Pemberley Rainsford Treadgold Vickery Wainscott Stenholt Nyborg Granfelt Aldersen Rautamaa Virtala Hakkola Lindgard Sjovik Torvaldsen Hallsten Norrgard Soderholt Brannvik Isaksby Petrasek Hrubesh Zelenka Mirovny Kolenko Varhola Sokolnik Bartosik Novosad Kucharz Tomasik Yarovoy Orlansky Kasprow Beaulac Thibodet Delacourt Charbonnel Desmarchais Fontenelle Grandmaison Marchessac Duquesnel Gauthreaux Levasson Okonjo Adeyinka Nakashiro Moradian Castellane Marchetta Ferranti Tamihana Corrow Strandby Oakhurst Bexhill Harrowgate Inglewood Kestevan Lowick Merriden Northcote Oxley Purslow Rookwood Saltmarsh Tilbrook Umberfield Vantongeren Winterbourne Yellowlees Zandstra Blaskovar Cerny-Holt Dragoslav Ekelmark Fjeldmark Gudbrandt Holmvik Ivarson Jorvik Kjellmar Lysgaard Mortenby Nordstrand Ostbye Pihlaja Raskov Salvarsen Tuominiemi Uusikangas Vestergren Wendelboe Aubertin Bellegarde Clairmond Dauphinel Escoffery Gravelot Hennequin'.split(' ');

  F.TEAMS = [
    { id: 'PVB', city: 'Port Varen', name: 'Breakers', crest: 'wave', rate: 0.03, press: 0.55,
      home: { base: '#0c2146', trim: '#8fd3ee', line: '#f5f8fa', pants: '#0a1a38', stripe: '#8fd3ee', helmet: '#0c2146', gloves: '#0c2146', gloveTrim: '#8fd3ee', number: '#f5f8fa', edge: '#8fd3ee' },
      away: { base: '#f1f4f6', trim: '#0c2146', line: '#8fd3ee', pants: '#0a1a38', stripe: '#8fd3ee', helmet: '#f1f4f6', gloves: '#0c2146', gloveTrim: '#f1f4f6', number: '#0c2146', edge: '#8fd3ee' } },
    { id: 'KFF', city: 'Kessel Falls', name: 'Foundry', crest: 'anvil', rate: 0.02, press: 0.72,
      home: { base: '#26282b', trim: '#f07a1f', line: '#efe6d2', pants: '#1a1b1e', stripe: '#f07a1f', helmet: '#26282b', gloves: '#1f2023', gloveTrim: '#f07a1f', number: '#efe6d2', edge: '#f07a1f' },
      away: { base: '#f0e9d8', trim: '#26282b', line: '#f07a1f', pants: '#1a1b1e', stripe: '#f07a1f', helmet: '#f0e9d8', gloves: '#1f2023', gloveTrim: '#f07a1f', number: '#26282b', edge: '#f07a1f' } },
    { id: 'BBL', city: 'Boreal Bay', name: 'Lynx', crest: 'lynx', rate: 0.0, press: 0.50,
      home: { base: '#0f3d2a', trim: '#d9a92c', line: '#f3f3ec', pants: '#0c3022', stripe: '#d9a92c', helmet: '#0f3d2a', gloves: '#0f3d2a', gloveTrim: '#d9a92c', number: '#f3f3ec', edge: '#d9a92c' },
      away: { base: '#f3f3ec', trim: '#0f3d2a', line: '#d9a92c', pants: '#0c3022', stripe: '#d9a92c', helmet: '#f3f3ec', gloves: '#0f3d2a', gloveTrim: '#f3f3ec', number: '#0f3d2a', edge: '#d9a92c' } },
    { id: 'ASH', city: 'Ashgrove', name: 'Stags', crest: 'stag', rate: 0.01, press: 0.42,
      home: { base: '#6a1220', trim: '#c3c8cd', line: '#f4f1ee', pants: '#2a0a10', stripe: '#c3c8cd', helmet: '#6a1220', gloves: '#6a1220', gloveTrim: '#c3c8cd', number: '#f4f1ee', edge: '#c3c8cd' },
      away: { base: '#f2f0ee', trim: '#6a1220', line: '#aeb4ba', pants: '#2a0a10', stripe: '#c3c8cd', helmet: '#f2f0ee', gloves: '#6a1220', gloveTrim: '#f2f0ee', number: '#6a1220', edge: '#aeb4ba' } },
    { id: 'STA', city: 'Saint-Aurel', name: 'Lanterns', crest: 'lantern', rate: -0.01, press: 0.60,
      home: { base: '#3d1c63', trim: '#f3a72e', line: '#f6f1e6', pants: '#2b1247', stripe: '#f3a72e', helmet: '#3d1c63', gloves: '#3d1c63', gloveTrim: '#f3a72e', number: '#f6f1e6', edge: '#f3a72e' },
      away: { base: '#f5f1e8', trim: '#3d1c63', line: '#f3a72e', pants: '#2b1247', stripe: '#f3a72e', helmet: '#f5f1e8', gloves: '#3d1c63', gloveTrim: '#f3a72e', number: '#3d1c63', edge: '#f3a72e' } },
    { id: 'DSK', city: 'Duskmere', name: 'Owls', crest: 'owl', rate: -0.02, press: 0.46,
      home: { base: '#12161a', trim: '#17a59b', line: '#dfe7e8', pants: '#0d1013', stripe: '#17a59b', helmet: '#12161a', gloves: '#12161a', gloveTrim: '#17a59b', number: '#e8eeee', edge: '#17a59b' },
      away: { base: '#eef2f2', trim: '#12161a', line: '#17a59b', pants: '#0d1013', stripe: '#17a59b', helmet: '#eef2f2', gloves: '#12161a', gloveTrim: '#17a59b', number: '#12161a', edge: '#17a59b' } },
  ];

  // what kind of player: added to his line's level
  const KIND = {
    sniper: { shot: 0.16, acc: 0.18, hands: 0.06, pass: -0.06, strength: -0.05, disc: 0.05 },
    maker: { pass: 0.18, sense: 0.16, hands: 0.12, shot: -0.05, strength: -0.10, disc: 0.10 },
    power: { strength: 0.18, balance: 0.16, shot: 0.06, speed: -0.06, aggr: 0.14, disc: -0.08 },
    flyer: { speed: 0.18, accel: 0.16, edges: 0.12, strength: -0.12, acc: -0.04 },
    twoway: { stick: 0.12, sense: 0.10, draw: 0.12, stamina: 0.10, disc: 0.12 },
    grinder: { strength: 0.12, aggr: 0.22, stamina: 0.10, hands: -0.14, acc: -0.10, disc: -0.16 },
    mover: { pass: 0.16, speed: 0.10, sense: 0.12, shot: 0.06, strength: -0.08 },
    wall: { strength: 0.16, stick: 0.14, balance: 0.16, speed: -0.08, hands: -0.12, aggr: 0.10 },
  };
  const KEYS = ['speed', 'accel', 'edges', 'hands', 'shot', 'acc', 'pass', 'stick', 'strength', 'balance', 'stamina', 'sense', 'draw', 'aggr', 'disc'];

  const r = F.stream(71993), pool = LAST.slice(), taken = new Set();
  const lastName = () => pool.splice(Math.floor(r() * pool.length), 1)[0];
  const name = () => { for (;;) { const f = r.pick(FIRST); if (!taken.has(f + pool.length % 7)) { taken.add(f + pool.length % 7); return f; } } };
  const number = (used, lo, hi) => { for (;;) { const n = Math.floor(r.range(lo, hi)); if (!used.has(n) && n !== 99 && n !== 66) { used.add(n); return n; } } };

  F.TEAMS.forEach((T, ti) => {
    const used = new Set(), ppl = [];
    const skater = (pos, level, kinds) => {
      const kind = r.pick(kinds), a = {};
      for (const k of KEYS) a[k] = M.clamp(level + T.rate + (KIND[kind][k] || 0) + r.norm() * 0.055, 0.2, 0.98);
      if (pos !== 'C') a.draw = M.clamp(a.draw - 0.25, 0.1, 0.8);
      const hand = pos === 'LD' || pos === 'LW' ? (r() < 0.86 ? 1 : -1) : pos === 'RD' ? (r() < 0.9 ? -1 : 1) : r() < 0.62 ? (pos === 'RW' ? -1 : 1) : (pos === 'RW' ? 1 : -1);
      const weight = M.clamp(0.35 + (a.strength - 0.55) * 1.1 + r.norm() * 0.12, 0, 1);
      return { num: number(used, pos === 'LD' || pos === 'RD' ? 2 : 8, pos === 'LD' || pos === 'RD' ? 60 : 98), first: name(), last: lastName(), pos, hand, kind, a, weight, size: 0.965 + 0.055 * weight + r.range(0, 0.03), face: 0 };
    };
    T.F = [0.74, 0.665, 0.60, 0.54].map((l, i) => [
      skater('LW', l, i < 2 ? ['sniper', 'flyer', 'power'] : ['grinder', 'power', 'flyer', 'twoway']),
      skater('C', l + 0.01, i < 2 ? ['maker', 'twoway'] : ['twoway', 'grinder', 'maker']),
      skater('RW', l, i < 2 ? ['sniper', 'power', 'maker'] : ['flyer', 'grinder', 'twoway'])]);
    T.D = [0.70, 0.635, 0.57].map((l, i) => [skater('LD', l, i ? ['wall', 'twoway'] : ['mover']), skater('RD', l, ['wall', 'mover', 'twoway'])]);
    // two goalies with two temperaments: one still and economical, one all reflexes
    T.G = [0, 1].map(i => {
      const calm = (i + ti) % 2 === 0, base = i ? 0.60 : 0.70, a = {};
      const add = calm ? { angle: 0.16, rebound: 0.16, agility: 0.02, reflex: 0.02, glove: 0.03, puck: 0.14 } : { agility: 0.17, reflex: 0.15, glove: 0.12, angle: -0.03, rebound: -0.05, puck: 0.0 };
      for (const k of Object.keys(add)) a[k] = M.clamp(base + T.rate + add[k] + r.norm() * 0.04, 0.3, 0.98);
      return { num: number(used, 29, 41), first: name(), last: lastName(), pos: 'G', hand: r() < 0.88 ? 1 : -1, style: calm ? 'calm' : 'acro', a, weight: 0.5, size: 1.0 + r.range(0, 0.04), face: 0 };
    });
    T.all = [...T.F.flat(), ...T.D.flat(), ...T.G];
    // ten faces shared out so that nobody skates beside his double
    T.all.forEach((p, i) => { p.face = (i * 3 + ti * 4 + (i > 9 ? 1 : 0)) % 10; p.team = ti; ppl.push(p); });
    T.F[0][1].letter = 'C'; T.F[1][0].letter = T.D[0][0].letter = 'A'; // a captain and two alternates
    T.full = T.city + ' ' + T.name;
    T.byNum = Object.fromEntries(T.all.map(p => [p.num, p]));
    const avg = (l, k) => l.reduce((s, p) => s + k(p), 0) / l.length;
    const all = p => (p.a.speed + p.a.hands + p.a.shot + p.a.acc + p.a.pass + p.a.stick + p.a.strength + p.a.sense) / 8;
    T.rating = { attack: avg(T.F.slice(0, 3).flat(), p => (p.a.shot + p.a.acc + p.a.hands + p.a.speed) / 4), defence: avg(T.D.flat(), all), goal: avg(T.G.slice(0, 1), p => (p.a.agility + p.a.reflex + p.a.angle + p.a.glove + p.a.rebound) / 5) };
  });
  F.shortName = p => p.first[0] + '. ' + p.last;
  F.officialInfo = i => ({ num: 11 + i * 7, first: '', last: '', pos: i < 2 ? 'REF' : 'LINE', hand: 1, weight: 0.4, size: 0.98 + 0.01 * i, face: [2, 7, 5, 9][i], a: { speed: 0.62, accel: 0.6, edges: 0.7, hands: 0.5, stamina: 1, balance: 0.7, strength: 0.5 } });
})(globalThis.FSH);
