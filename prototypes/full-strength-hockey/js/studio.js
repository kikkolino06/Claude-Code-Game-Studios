// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
'use strict';
// The mask studio: paint a goalie's mask, put crests, words, numbers and own logos on it, draw a logo or
// bring in a picture, colour the pads and gloves, and dress the club. The goalie stands on the ice
// beside the panel and wears every change at once. js/custom.js keeps it.
(function (F) {
  const T3 = globalThis.THREE, { M, V, R } = F, L = F.Look, C = F.custom, esc = F.esc, D2R = Math.PI / 180, B = F.B;
  const HEAD0 = F.DATA.models.rest.head.o, EGG = V.sub(F.MASK_C, HEAD0);
  const TINTS = ['#ffffff', '#d5dbe0', '#8a939b', '#2b2f33', '#0c0d0f', '#c8102e', '#7a1020', '#f07a1f', '#ffc531', '#d9a92c', '#1e7a3c', '#0f3d2a', '#17a59b', '#58b7e8', '#1f58c7', '#0c2146', '#4b2a86', '#e85aa0'];
  const TABS = [['paint', 'Paint'], ['layers', 'Crests and words'], ['draw', 'Draw a logo'], ['gear', 'Pads and gloves'], ['club', 'Club']];
  const st = { on: false, tab: 'paint', club: 0, gi: 0, side: 0, sel: 0, yaw: 0.75, pitch: 0.06, zoom: 1, yaw0: 0.75, pitch0: 0.06, zoom0: 1, t: 0 };
  let view = null, menu = null, S = null, W = null, m = null, g = null, undo = [], dirty = false, recast = 0, saveIn = 0, lastEdit = ['', 0], men = [], drag = null, board = null, thumbs = null, thumbKey = '', thumbIn = 0;
  const T = () => F.TEAMS[st.club], kit = () => (st.side ? T().away : T().home), copy = o => JSON.parse(JSON.stringify(o)), layer = () => m.layers[st.sel];

  // ---- the panel --------------------------------------------------------------------------------------------
  const btn = (a, t, o = '') => `<button data-act="${a}" ${o}>${t}</button>`;
  const tint = (path, name, value, extra = []) => { const own = [...new Set([...extra, T().home.base, T().home.trim, T().home.line].map(c => c.toLowerCase()))]; return `<div class="tint"><label><input type="color" data-set="${path}" value="${value || '#ffffff'}"><span>${name}</span></label><div>${[...own, ...TINTS.filter(c => !own.includes(c))].slice(0, 18).map(c => `<button data-act="is:${path}:${c}" style="--c:${c}" class="${c === (value || '').toLowerCase() ? 'is' : ''}" aria-label="${name} ${c}"></button>`).join('')}</div></div>`; };
  const slide = (path, name, v, lo, hi, step = 1, unit = '') => `<label class="slide"><span>${name}</span><input type="range" data-set="${path}" min="${lo}" max="${hi}" step="${step}" value="${v}"><b>${Math.round(v * 100) / 100}${unit}</b></label>`;
  const pickOne = (path, list, v) => `<div class="seg">${list.map(([k, n]) => btn(`is:${path}:${k}`, esc(n), k === String(v) ? 'class="is"' : '')).join('')}</div>`;
  const svg = (k, c = 'currentColor') => `<svg viewBox="0 0 200 200" aria-hidden="true"><path fill="${c}" fill-rule="evenodd" d="${F.SHAPES[k][1]}"/></svg>`;
  const label = l => l.kind === 'text' ? `&ldquo;${esc(l.text || '')}&rdquo;` : l.kind === 'crest' ? esc((F.TEAMS.find(t => t.key === l.club) || T()).name) + ' crest' : l.kind === 'shape' ? F.SHAPES[l.shape][0] : esc((C.data.logos.find(q => q.id === l.logo) || { name: 'Logo' }).name);
  const pictures = path => F.TEAMS.map(t => btn(`${path}:${path.startsWith('is:c.') ? t.crest0 : t.key}`, `<img src="${F.crestURL(t, t.home, 96)}" alt="${esc(t.name)}">`)).join('');

  const PANEL = {
    paint: () => `<h3>Pattern</h3><div class="pats">${F.PATTERNS.map((n, i) => `<button data-act="is:m.pattern:${i}" class="${i === (m.pattern | 0) ? 'is' : ''}"><img data-pat="${i}" src="${thumbs ? thumbs[i] : 'data:,'}" alt=""><span>${n}</span></button>`).join('')}</div>
      ${slide('m.scale', 'Size of the pattern', m.scale || 1, 0.5, 2, 0.05)}
      ${tint('m.colors.0', 'Main colour', m.colors[0])}${tint('m.colors.1', 'Second colour', m.colors[1])}${tint('m.colors.2', 'Lines', m.colors[2])}${tint('m.cage', 'Cage', m.cage)}
      <h3>Shape of the cage</h3>${pickOne('m.wires', Object.entries(F.WIRES), m.wires || F.bornWires(T().G[st.gi]))}
      <h3>Finish</h3>${pickOne('m.finish', Object.entries(F.FINISH).map(([k, f]) => [k, f[0]]), m.finish)}
      <div class="act">${btn('surprise', 'Surprise me')}${btn('twin', `Give it to ${esc(T().G[1 - st.gi].last)} too`)}</div>`,
    layers: () => { const l = layer(); return `<div class="adds">${btn('add:crest', `<img src="${F.crestURL(T(), T().home, 96)}" alt=""><span>Crest</span>`)}${btn('add:text', '<em>Aa</em><span>Word</span>')}${btn('add:num', `<em>${T().G[st.gi].num}</em><span>Number</span>`)}${btn('add:shape', svg('star') + '<span>Shape</span>')}${C.data.logos.length ? btn('add:logo', `<img src="${C.data.logos[C.data.logos.length - 1].img}" alt=""><span>Own logo</span>`) : btn('tab:draw', '<em>+</em><span>Own logo</span>')}</div>
      <p class="hint">Drag a crest or word on the mask to move it. The list is in order: the top one lies over the rest.</p>
      <ol class="layers">${m.layers.map((q, i) => [q, i]).reverse().map(([q, i]) => `<li class="${i === st.sel ? 'is' : ''}">${btn('sel:' + i, label(q))}${btn('up:' + i, '&#9650;', `aria-label="Up" ${i === m.layers.length - 1 ? 'disabled' : ''}`)}${btn('down:' + i, '&#9660;', `aria-label="Down" ${i ? '' : 'disabled'}`)}${btn('hide:' + i, q.hidden ? 'Show' : 'Hide')}${btn('drop:' + i, 'Remove')}</li>`).join('') || '<li class="none">Nothing on it yet. Add something above.</li>'}</ol>
      ${l ? `<h3 id="word-name">${label(l)}</h3>${l.kind === 'text' ? `<input class="word" type="text" maxlength="24" data-set="l.text" value="${esc(l.text)}" aria-label="The word">${pickOne('l.font', Object.entries(F.LETTERS).map(([k, f]) => [k, f[0]]), l.font)}${tint('l.color', 'Letters', l.color)}${tint('l.edge', 'Outline', l.edge)}${slide('l.bend', 'Curve', l.bend || 0, -0.6, 0.6, 0.02)}`
        : l.kind === 'crest' ? `<div class="pix">${pictures('is:l.club')}</div>` : l.kind === 'shape' ? `<div class="pix">${Object.keys(F.SHAPES).map(k => btn('is:l.shape:' + k, svg(k), `class="${k === l.shape ? 'is' : ''}" aria-label="${F.SHAPES[k][0]}"`)).join('')}</div>${tint('l.color', 'Colour', l.color)}${tint('l.edge', 'Outline', l.edge)}` : `<div class="pix">${C.data.logos.map(q => btn('is:l.logo:' + q.id, `<img src="${q.img}" alt="${esc(q.name)}">`, q.id === l.logo ? 'class="is"' : '')).join('')}</div>`}
      ${slide('l.size', 'Size', l.size, 4, 70)}${slide('l.wide', 'Width', l.wide || 1, 0.4, 2.2, 0.02)}${slide('l.turn', 'Tilt', l.turn, -180, 180, 1, '&deg;')}${slide('l.a', 'Round the head', Math.round(l.a), -180, 180, 1, '&deg;')}${slide('l.e', 'Up and down', Math.round(l.e), -85, 88, 1, '&deg;')}${slide('l.alpha', 'Strength', l.alpha === undefined ? 1 : l.alpha, 0.1, 1, 0.05)}
      <div class="act">${btn('flip:both', l.both ? 'On both sides' : 'On one side', l.both ? 'class="is"' : '')}${btn('flip:flip', 'Mirror it', l.flip ? 'class="is"' : '')}${btn('flip:edge', l.edge === null ? 'Add the outline' : 'No outline', l.kind === 'text' || l.kind === 'shape' ? '' : 'hidden')}${btn('double', 'Double it')}</div>` : ''}`; },
    draw: () => `<div class="board"><canvas id="board" width="512" height="512"></canvas><div class="tools">${[['brush', 'Brush'], ['line', 'Line'], ['box', 'Box'], ['oval', 'Oval'], ['fill', 'Fill'], ['rub', 'Rubber']].map(([k, n]) => btn('tool:' + k, n, board.tool === k ? 'class="is"' : '')).join('')}${btn('tool:mirror', 'Both halves', board.mirror ? 'class="is"' : '')}${btn('board:undo', 'Undo stroke')}${btn('board:clear', 'Clear')}</div></div>
      ${slide('b.size', 'Brush size', board.size, 2, 80)}${tint('b.color', 'Colour', board.color)}
      <div class="act"><label class="file">Bring in a picture<input type="file" accept="image/*" data-file="logo"></label>${btn('board:cut', 'Clear its background')}${btn('board:crest', `Start from the ${esc(T().name)} crest`)}</div>
      <input class="word" type="text" maxlength="24" data-set="b.name" value="${esc(board.name)}" aria-label="Name of the logo">
      <div class="act">${btn('board:mask', 'Put it on the mask', 'class="hot"')}${btn('board:crestof', `Make it the ${esc(T().name)} crest`)}</div>
      ${C.data.logos.length ? `<h3>Your logos</h3><div class="own">${C.data.logos.map(q => `<div class="${q.id === board.id ? 'is' : ''}"><img src="${q.img}" alt=""><span>${esc(q.name)}</span>${btn('logo:edit:' + q.id, 'Edit')}${btn('logo:drop:' + q.id, 'Delete')}</div>`).join('')}</div>` : ''}${C.kept ? '' : '<p class="hint">This page cannot keep more. Save fewer or smaller pictures, or they are gone when it closes.</p>'}`,
    gear: () => { const p = Object.assign(L.paint('goalie', kit()), g); const design = g.design || F.bornPads(T().G[st.gi]); return `<h3>Paint job</h3>${pickOne('g.design', Object.entries(L.PADS), design)}${tint('g.pad', 'Leather', p.pad)}${design === 'plain' ? '' : tint('g.padA', design === 'blade' ? 'Blade' : design === 'sweep' ? 'First stripe' : 'Band', p.padA)}${design === 'blade' || design === 'sweep' ? tint('g.padB', design === 'sweep' ? 'Second stripe' : 'Edge of the blade', p.padB) : design === 'bands' ? tint('g.padCut', 'Slashes', p.padCut || p.pad) : ''}<h3>Blocker and catching glove</h3>${tint('g.palm', 'Palm and pocket', p.palm)}${tint('g.lace', 'Laces and net', p.lace)}${tint('g.glove', 'Blocker hand', p.glove)}${tint('g.gloveAccent', 'Its trim', p.gloveAccent)}<h3>Straps and skates</h3>${tint('g.strap', 'Straps', p.strap)}${tint('g.holder', 'Blade holders', p.holder)}<div class="act">${btn('match', 'Match the mask')}${btn('plain', 'As the club wears them')}</div>`; },
    club: () => { const t = T(), k = kit(); return `<div class="names"><label>City<input class="word" type="text" maxlength="16" data-set="c.city" value="${esc(t.city)}"></label><label>Name<input class="word" type="text" maxlength="14" data-set="c.name" value="${esc(t.name)}"></label><label>Short<input class="word" type="text" maxlength="3" data-set="c.id" value="${esc(t.id)}"></label></div>
      <h3>Crest</h3><div class="pix">${F.TEAMS.map(q => btn('is:c.crest:' + q.crest0, `<img src="${F.crestURL({ id: q.key, crest: q.crest0 }, k, 96)}" alt="">`, t.crest === q.crest0 ? 'class="is"' : '')).join('')}${C.data.logos.map(q => btn('is:c.crest:own:' + q.id, `<img src="${q.img}" alt="${esc(q.name)}">`, t.crest === 'own:' + q.id ? 'class="is"' : '')).join('')}${btn('tab:draw', '<em>+</em>', 'aria-label="Draw a new one"')}</div>
      <h3>Colours</h3>${pickOne('s.side', [['0', 'Home'], ['1', 'Away']], st.side)}${[['base', 'Jersey'], ['trim', 'Stripes'], ['line', 'Thin lines'], ['number', 'Numbers'], ['pants', 'Pants'], ['helmet', 'Helmets'], ['gloves', 'Gloves']].map(([q, n]) => tint('k.' + q, n, k[q])).join('')}
      <div class="act">${btn('club:reset', `The ${esc(t.name)} as they came`)}</div>`; },
  };
  const page = () => { const t = T(); return `<div class="studio"><header><h2>Mask studio</h2><div class="who"><button data-act="club" data-pick style="--c:${F.strong(t.home)}"><i>&#8249;</i><img src="${F.crestURL(t, t.home, 96)}" alt=""><b>${esc(t.name)}</b><i>&#8250;</i></button>${t.G.map((q, i) => btn('goalie:' + i, `<small>${q.num}</small> ${esc(q.last)}`, i === st.gi ? 'class="is"' : '')).join('')}</div><nav class="tabs">${TABS.map(([k, n]) => btn('tab:' + k, n, k === st.tab ? 'class="is" data-first' : '')).join('')}</nav></header><div class="scroll">${PANEL[st.tab]()}</div><footer class="foot">${btn('undo', 'Undo', undo.length ? '' : 'disabled')}${btn('born', 'As it came')}<span></span>${btn('start:setup', `Play with ${esc(t.G[st.gi].last)}`)}${btn('back', 'Done', 'class="hot"')}</footer></div><p class="turn">Drag to turn &nbsp; wheel to come closer</p>`; };
  function show() { menu.open('studio-page', page(), true); if (st.tab === 'draw') board.bind(document.getElementById('board')); if (st.tab === 'paint') thumbIn = thumbs ? 0.3 : 0.05; }

  // ---- changing things -----------------------------------------------------------------------------------------
  function keep(name) { const now = performance.now(); if (lastEdit[0] === name && now - lastEdit[1] < 900) { lastEdit[1] = now; return; } lastEdit = [name, now]; undo.push({ i: st.club, gi: st.gi, m: copy(m), g: copy(g), c: copy(C.data.clubs[T().key] || {}) }); if (undo.length > 60) undo.shift(); }
  const touch = () => { dirty = true; saveIn = 0.5; };
  function put(path, v, o = {}) {
    const [root, ...rest] = path.split('.'), num = v !== '' && !isNaN(v) && typeof v !== 'boolean' && !/text|name|city|^c\.id|crest|color|edge/.test(path) ? +v : v; if (root !== 'b' && root !== 's' && !o.free) keep(path);
    if (root === 's') { st.side = +v; dress(); return; }
    if (root === 'b') { board[rest[0]] = rest[0] === 'size' ? +v : v; return; }
    if (root === 'm') { if (rest[0] === 'colors') m.colors[+rest[1]] = v; else m[rest[0]] = num; } else if (root === 'l') { const l = layer(); if (l) l[rest[0]] = num; } else if (root === 'g') { g[rest[0]] = v; view.people.regear(T(), st.gi, kit()); } else if (root === 'k') {
      const c = C.club(T()), k = (c[st.side ? 'away' : 'home'] = c[st.side ? 'away' : 'home'] || {}); k[rest[0]] = v; if (rest[0] === 'trim') k.stripe = k.gloveTrim = k.edge = v; F.clubCustom(); recast = 0.22;
    } else if (root === 'c') { const c = C.club(T()); c[rest[0]] = rest[0] === 'id' ? String(v).toUpperCase() : v; if (!v) delete c[rest[0]]; F.clubCustom(); if (rest[0] === 'crest') recast = 0.05; }
    touch();
  }
  /** Turn, so that a layer faces the camera. */
  function face(l) { if (!l) return; let a = l.a * D2R; if (l.both && Math.abs(a) > 0.1) { const o = [a, -a].map(x => M.wrap(x + st.yaw)); a = Math.abs(o[0]) <= Math.abs(o[1]) ? a : -a; } st.yaw0 = -a * 0.92; st.pitch0 = M.clamp(l.e * D2R * 0.8, -0.35, 1.1); }
  function add(o) { keep('add' + m.layers.length); m.layers.push(o); st.sel = m.layers.length - 1; st.tab = 'layers'; face(o); touch(); show(); }
  function load() { m = copy(C.mask(T(), st.gi)); g = copy(C.gear(T(), st.gi)); st.sel = M.clamp(st.sel, 0, Math.max(0, m.layers.length - 1)); thumbs = null; dress(); }
  function dress() { recast = 0; const i = st.club, o = (i + 1) % F.TEAMS.length; C.setGear(T(), st.gi, g); W = new F.Match({ clubs: st.side ? [o, i] : [i, o], minutes: 5, seed: 5, users: [], mode: 'match', goalies: st.side ? [0, st.gi] : [st.gi, 0], injuries: false }); view.people.cast(W); dirty = true; }
  function flush() { if (!m) return; saveIn = 0; const b = F.bornMask(T(), st.gi, T().G[st.gi]); C.setMask(T(), st.gi, JSON.stringify(b) === JSON.stringify(m) ? null : m); C.setGear(T(), st.gi, g); }
  function saveLogo() { const c = board.trimmed(); if (!c) return null; const old = C.data.logos.find(q => q.id === board.id); if (old) { old.name = board.name; C.setLogo(old, c); return old; } const l = C.addLogo(board.name, c); board.id = l.id; return l; }

  function act(a, d, el) {
    const p = a.split(':'), v = p[0], x = p.slice(1).join(':');
    if (v === 'set') { put(x, d); const b = el.type === 'range' && el.nextElementSibling; if (b) b.textContent = Math.round(d * 100) / 100 + (/turn|\.a$|\.e$/.test(x) ? '\u00b0' : ''); if (x.startsWith('m.colors') || x === 'm.scale') thumbIn = 0.25; if (el.type === 'color') el.closest('.tint').querySelectorAll('.is').forEach(q => q.classList.remove('is')); if (x === 'l.text') menu.root.querySelectorAll('.layers .is button:first-child, #word-name').forEach(q => { q.innerHTML = label(layer()); }); return true; }
    if (v === 'is') { const path = p[1], val = p.slice(2).join(':'); put(path, val); if (path.startsWith('m.colors')) thumbIn = 0.02; show(); return true; }
    if (v === 'file') { if (d) board.bring(d).then(() => { board.name = d.name.replace(/\.[^.]*$/, '').slice(0, 24) || board.name; show(); }, () => { board.say = 'That file is not a picture this browser can read.'; show(); }); return true; }
    if (v === 'tab') { st.tab = x; if (x === 'paint' || x === 'layers' || x === 'draw') { st.zoom0 = 1; st.pitch0 = 0.06; } else { st.zoom0 = 1; st.yaw0 = x === 'club' ? 0.15 : 0.35; st.pitch0 = 0.05; } menu.root.querySelector('.scroll').scrollTop = 0; show(); return true; }
    if (a === 'club') { flush(); st.club = (st.club + (d || 1) + F.TEAMS.length) % F.TEAMS.length; st.sel = 0; load(); show(); return true; }
    if (v === 'goalie') { flush(); st.gi = +x; st.sel = 0; load(); show(); return true; }
    if (v === 'add') { const k = T().home, dark = L.lum(k.base) < 0.4, base = { color: k.line, edge: dark ? k.trim : k.base }, spot = { a: M.clamp(Math.round(-st.yaw / D2R), -180, 180), e: 10, both: false, size: 26 }; if (Math.abs(spot.a) > 30 && Math.abs(spot.a) < 150) { spot.a = Math.abs(spot.a); spot.both = true; } add(F.newLayer(x === 'num' ? 'text' : x, Object.assign(spot, x === 'crest' ? { club: T().key } : x === 'text' ? Object.assign({ text: T().name.toUpperCase(), font: 'slant', size: 30, bend: 0, a: 0, e: 40, both: false }, base) : x === 'num' ? Object.assign({ text: String(T().G[st.gi].num), font: 'block' }, base) : x === 'shape' ? Object.assign({ shape: 'star' }, base) : { logo: C.data.logos[C.data.logos.length - 1].id }))); return true; }
    if (v === 'sel') { st.sel = +x; face(layer()); show(); return true; }
    if (v === 'up' || v === 'down') { const i = +x, j = v === 'up' ? i + 1 : i - 1; if (m.layers[j]) { keep('order' + i + j + undo.length); [m.layers[i], m.layers[j]] = [m.layers[j], m.layers[i]]; if (st.sel === i) st.sel = j; else if (st.sel === j) st.sel = i; touch(); show(); } return true; }
    if (v === 'hide') { keep('hide' + undo.length); m.layers[+x].hidden = !m.layers[+x].hidden; touch(); show(); return true; }
    if (v === 'drop') { keep('drop' + undo.length); m.layers.splice(+x, 1); st.sel = M.clamp(st.sel > +x ? st.sel - 1 : st.sel, 0, Math.max(0, m.layers.length - 1)); touch(); show(); return true; }
    if (v === 'flip') { const l = layer(); keep('flip' + undo.length); if (x === 'edge') l.edge = l.edge === null ? '#ffffff' : null; else l[x] = !l[x]; touch(); show(); return true; }
    if (a === 'double') { const l = copy(layer()); l.e = M.clamp(l.e + 18, -80, 85); add(l); return true; }
    if (a === 'surprise') { keep('surprise' + undo.length); const r = F.stream((performance.now() * 997) | 0), k = [T().home, T().away][r() < 0.6 ? 0 : 1], pool = [k.base, k.trim, k.line, T().home.base, '#0c0d0f', '#ffffff', r.pick(TINTS)], c = []; while (c.length < 3) { const q = r.pick(pool); if (!c.some(z => Math.abs(L.lum(z) - L.lum(q)) < 0.07)) c.push(q); else if (r() < 0.02) c.push(q); } Object.assign(m, { pattern: 1 + Math.floor(r() * (F.PATTERNS.length - 1)), scale: Math.round(r.range(0.7, 1.4) * 20) / 20, colors: c, finish: r.pick(Object.keys(F.FINISH)), cage: r.pick(['#d5dbe0', '#20242a', '#ffffff', '#d9a92c', c[1]]) }); touch(); show(); return true; }
    if (a === 'twin') { const o = copy(m); C.setMask(T(), 1 - st.gi, o); st.said = 1; el.textContent = 'Done'; return true; }
    if (a === 'match') { keep('match' + undo.length); Object.assign(g, { pad: m.colors[0], padA: m.colors[1], padB: m.colors[2], padCut: m.colors[2], glove: m.colors[0], gloveAccent: m.colors[1] }); view.people.regear(T(), st.gi, kit()); touch(); show(); return true; }
    if (a === 'plain') { keep('plain' + undo.length); g = {}; C.setGear(T(), st.gi, g); view.people.regear(T(), st.gi, kit()); touch(); show(); return true; }
    if (a === 'born') { keep('born' + undo.length); m = F.bornMask(T(), st.gi, T().G[st.gi]); g = {}; C.setGear(T(), st.gi, g); view.people.regear(T(), st.gi, kit()); st.sel = 0; touch(); show(); return true; }
    if (a === 'club:reset') { keep('reset' + undo.length); C.reset(T()); recast = 0.02; touch(); show(); return true; }
    if (a === 'undo') { const u = undo.pop(); lastEdit = ['', 0]; if (u) { if (u.i !== st.club || u.gi !== st.gi) flush(); st.club = u.i; st.gi = u.gi; C.data.clubs[T().key] = u.c; F.clubCustom(); m = u.m; g = u.g; st.sel = M.clamp(st.sel, 0, Math.max(0, m.layers.length - 1)); C.setMask(T(), st.gi, m); dress(); touch(); show(); } return true; }
    if (v === 'tool') { if (x === 'mirror') board.mirror = !board.mirror; else board.tool = x; show(); return true; }
    if (v === 'board') {
      if (x === 'undo') board.back(); else if (x === 'clear') { board.wipe(); board.id = null; } else if (x === 'cut') board.cutOut(); else if (x === 'crest') { board.save(); board.g.clearRect(0, 0, 512, 512); L.crest(board.g, T().crest, T().home, 256, 256, 240); board.paint(); board.id = null; } else {
        const l = saveLogo(); if (!l) { el.textContent = 'Draw something first'; return true; } thumbs = null; if (x === 'mask') { const i = m.layers.findIndex(q => q.logo === l.id); if (i >= 0) { st.sel = i; st.tab = 'layers'; face(m.layers[i]); touch(); show(); } else add(F.newLayer('logo', { logo: l.id, a: 62, e: 8, size: 30, both: true })); } else { put('c.crest', 'own:' + l.id); st.tab = 'club'; st.yaw0 = 0.15; show(); } return true;
      } show(); return true;
    }
    if (v === 'logo') { const id = p[2]; if (p[1] === 'edit') { const l = C.data.logos.find(q => q.id === id), pic = C.logo(id); board.id = id; board.name = l.name; board.save(); board.g.clearRect(0, 0, 512, 512); if (pic) board.fitIn(pic); board.paint(); } else { C.dropLogo(id); m.layers = m.layers.filter(l => l.logo !== id); if (board.id === id) board.id = null; st.sel = 0; F.clubCustom(); recast = 0.02; touch(); } show(); return true; }
    if (a === 'start:setup') { const v2 = S.v; v2.home = st.club; if (v2.away === v2.home) v2.away = (v2.home + 1) % F.TEAMS.length; v2.side = 0; v2.goalie = st.gi; S.save(); close(); return false; }
    return false;
  }

  // ---- the drawing board ------------------------------------------------------------------------------------------
  class Board {
    constructor() { this.c = L.canvas(512, 512); this.g = this.c.getContext('2d', { willReadFrequently: true }); this.tool = 'brush'; this.size = 18; this.color = '#c8102e'; this.mirror = false; this.name = 'My logo'; this.id = null; this.steps = []; this.el = null; }
    save() { this.steps.push(this.g.getImageData(0, 0, 512, 512)); if (this.steps.length > 24) this.steps.shift(); }
    back() { const s = this.steps.pop(); if (s) this.g.putImageData(s, 0, 0); this.paint(); }
    wipe() { this.save(); this.g.clearRect(0, 0, 512, 512); this.paint(); }
    paint(ghost) { if (!this.el) return; const g2 = this.el.getContext('2d'); g2.clearRect(0, 0, 512, 512); g2.drawImage(this.c, 0, 0); if (ghost) ghost(g2); }
    bind(el) {
      this.el = el; this.paint(); let at = null, from = null; const pos = e => { const r = el.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 512, (e.clientY - r.top) / r.height * 512]; };
      el.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); try { el.setPointerCapture(e.pointerId); } catch (x) { /* a pointer that cannot be held */ } this.save(); at = from = pos(e); if (this.tool === 'fill') { this.fill(at, this.color); if (this.mirror) this.fill([512 - at[0], at[1]], this.color); at = null; this.paint(); } else if (this.tool === 'brush' || this.tool === 'rub') { this.stroke(this.g, at, [at[0] + 0.01, at[1]]); this.paint(); } });
      el.addEventListener('pointermove', e => { if (!at) return; const p = pos(e); if (this.tool === 'brush' || this.tool === 'rub') { this.stroke(this.g, at, p); at = p; this.paint(); } else { at = p; this.paint(q => this.figure(q, from, p)); } });
      const end = () => { if (at && ['line', 'box', 'oval'].includes(this.tool)) this.figure(this.g, from, at); at = null; this.paint(); }; el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
    }
    both(g2, f) { f(g2); if (this.mirror) { g2.save(); g2.translate(512, 0); g2.scale(-1, 1); f(g2); g2.restore(); } }
    stroke(g2, a, b) { this.both(g2, q => { q.save(); q.globalCompositeOperation = this.tool === 'rub' ? 'destination-out' : 'source-over'; q.strokeStyle = this.color; q.lineWidth = this.size; q.lineCap = q.lineJoin = 'round'; q.beginPath(); q.moveTo(a[0], a[1]); q.lineTo(b[0], b[1]); q.stroke(); q.restore(); }); }
    figure(g2, a, b) { this.both(g2, q => { q.fillStyle = q.strokeStyle = this.color; q.lineWidth = this.size; q.lineCap = 'round'; q.beginPath(); if (this.tool === 'line') { q.moveTo(a[0], a[1]); q.lineTo(b[0], b[1]); q.stroke(); } else if (this.tool === 'box') q.fillRect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])); else { q.ellipse((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.abs(b[0] - a[0]) / 2, Math.abs(b[1] - a[1]) / 2, 0, 0, 7); q.fill(); } }); }
    /** Everything joined to a point and like it in colour. set: a colour, or null to clear it. */
    flood(im, starts, near, set) {
      const d = im.data, W2 = im.width, H2 = im.height, seen = new Uint8Array(W2 * H2), st2 = []; for (const [x, y] of starts) { const i = y * W2 + x; if (!seen[i]) { seen[i] = 1; st2.push(i); } } if (!st2.length) return; const s = st2[0] * 4, ref = [d[s], d[s + 1], d[s + 2], d[s + 3]];
      const like = i => { const k = i * 4, a = d[k + 3]; if (ref[3] < 30) return a < 140; return a >= 30 && Math.abs(d[k] - ref[0]) + Math.abs(d[k + 1] - ref[1]) + Math.abs(d[k + 2] - ref[2]) < near; };
      const hit = []; while (st2.length) { const i = st2.pop(); if (!like(i)) { if (set) hit.push(i); continue; } hit.push(i); const x = i % W2, y = (i / W2) | 0; if (x && !seen[i - 1]) { seen[i - 1] = 1; st2.push(i - 1); } if (x < W2 - 1 && !seen[i + 1]) { seen[i + 1] = 1; st2.push(i + 1); } if (y && !seen[i - W2]) { seen[i - W2] = 1; st2.push(i - W2); } if (y < H2 - 1 && !seen[i + W2]) { seen[i + W2] = 1; st2.push(i + W2); } }
      for (const i of hit) { const k = i * 4; if (set) { const own = ref[3] < 30 && !like(i) ? d[k + 3] / 255 : 0; for (let c = 0; c < 3; c++) d[k + c] = d[k + c] * own + set[c] * (1 - own); d[k + 3] = 255; } else d[k + 3] = 0; }
    }
    fill(p, color) { const im = this.g.getImageData(0, 0, 512, 512), n = parseInt(color.slice(1), 16); this.flood(im, [[M.clamp(p[0] | 0, 0, 511), M.clamp(p[1] | 0, 0, 511)]], 70, [n >> 16, (n >> 8) & 255, n & 255]); this.g.putImageData(im, 0, 0); }
    /** Take away the plain colour round a picture. */
    cutOut() { this.save(); const b = this.bounds(); if (!b) return; const [x0, y0, x1, y1] = b, im = this.g.getImageData(0, 0, 512, 512); for (const c of [[x0 + 1, y0 + 1], [x1 - 1, y0 + 1], [x0 + 1, y1 - 1], [x1 - 1, y1 - 1]]) this.flood(im, [c], 90, null); this.g.putImageData(im, 0, 0); this.paint(); }
    fitIn(pic) { const w = pic.naturalWidth || pic.width, h = pic.naturalHeight || pic.height, k = Math.min(500 / w, 500 / h); this.g.imageSmoothingQuality = 'high'; this.g.drawImage(pic, 256 - w * k / 2, 256 - h * k / 2, w * k, h * k); }
    bring(file) { return new Promise((ok, no) => { const r = new FileReader(); r.onerror = no; r.onload = () => { const i = new Image(); i.onerror = no; i.onload = () => { this.save(); this.id = null; this.g.clearRect(0, 0, 512, 512); this.fitIn(i.naturalWidth ? i : Object.assign(i, { width: 500, height: 500 })); this.paint(); ok(); }; i.src = r.result; }; r.readAsDataURL(file); }); }
    bounds() { const d = this.g.getImageData(0, 0, 512, 512).data; let x0 = 512, y0 = 512, x1 = -1, y1 = -1; for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) if (d[(y * 512 + x) * 4 + 3] > 12) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } return x1 < 0 ? null : [x0, y0, x1, y1]; }
    /** What was drawn, cut close and centred, small enough to keep. */
    trimmed() { const b = this.bounds(); if (!b) return null; const w = b[2] - b[0] + 1, h = b[3] - b[1] + 1, q = Math.max(w, h); let n = 512; for (;;) { const c = L.canvas(n, n), g2 = c.getContext('2d'), k = n / q; g2.imageSmoothingQuality = 'high'; g2.drawImage(this.c, b[0], b[1], w, h, (n - w * k) / 2, (n - h * k) / 2, w * k, h * k); if (n <= 256 || c.toDataURL('image/png').length < 420000) return c; n -= 128; } }
  }

  // ---- the goalie beside it --------------------------------------------------------------------------------------------
  /** The photographer's grey paper: a wall that runs into mist at the ice, only here. */
  let paper = null, paperFor = null;
  function backdrop(on) {
    const T3 = globalThis.THREE; if (paper && paperFor !== view) paper = null;
    if (on && !paper) { paperFor = view; paper = new T3.Mesh(new T3.PlaneGeometry(60, 16), new T3.ShaderMaterial({ uniforms: { uT: { value: 0 } }, vertexShader: 'varying vec2 vP; void main() { vP = position.xy + vec2(0., 8.); gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }', fragmentShader: 'varying vec2 vP; uniform float uT; float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1)))*45758.5); } float n(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f*(3. - 2.*f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + 1.), f.x), f.y); } void main() { float c = exp(-dot((vP - vec2(0., 1.6))*vec2(.13, .22), (vP - vec2(0., 1.6))*vec2(.13, .22))), m = .55*n(vP*vec2(.5, .9) + uT*.03) + .3*n(vP*1.3 - uT*.05) + .15*n(vP*3.1); float g = mix(.050, .235, c)*(.86 + .28*m) + .10*exp(-max(vP.y, 0.)*1.3)*(.5 + m); gl_FragColor = vec4(vec3(.97, 1., 1.03)*g, 1.); }' })); paper.position.set(0, 8, -6.2); view.scene.add(paper); }
    if (paper) paper.visible = on; view.ice.u.uPlain.value = on ? 1 : 0;
  }
  const close = () => { if (!st.on) return; flush(); st.on = false; backdrop(false); view.dim = 1; drag = null; menu.close(); };
  /** Where a pointer meets the mask: degrees round and up, or null. */
  function touchAt(px, py) {
    const q = men[0], r = q && view.people.rigs.get(q.key); if (!r) return null; const inv = new T3.Matrix4().copy(r.head).invert(), { o, d } = view.ray(px, py), a = new T3.Vector3(...o).applyMatrix4(inv), b = new T3.Vector3(...d).transformDirection(inv);
    const k = F.MASK_R.map(v => v * 1.05), O = [0, 1, 2].map(i => (a.getComponent(i) - EGG[i]) / k[i]), D = [0, 1, 2].map(i => b.getComponent(i) / k[i]), A = V.dot(D, D), H = V.dot(O, D), Q = H * H - A * (V.dot(O, O) - 1); if (Q < 0) return null; const t = (-H - Math.sqrt(Q)) / A; if (t < 0) return null; const p = [0, 1, 2].map(i => O[i] + D[i] * t); return { a: Math.atan2(p[0], p[2]) / D2R, e: Math.asin(M.clamp(p[1], -1, 1)) / D2R, p };
  }
  /** Is a spot of the mask inside a layer? Returns 1, -1 for the mirrored one, or 0. The same sum as the paint shop's. */
  function inside(l, p) {
    const w = l.kind === 'text' ? (l.text && /^\d+$/.test(l.text) ? 2 * 1.6 : 2) : 1, hx = l.size * D2R * (l.kind === 'text' ? 1.35 : 1) * (l.wide || 1), hy = l.size * D2R * (l.kind === 'text' ? 1.35 : 1) / 2 * (l.kind === 'text' ? 0.8 : 2), n = F.MASK_R.map(v => v / 0.142);
    for (const s of l.both && Math.abs(l.a) > 4 && Math.abs(l.a) < 176 ? [1, -1] : [1]) { const a = l.a * D2R * s, e = l.e * D2R, c = [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)], r = [Math.cos(a), 0, -Math.sin(a)], u = [-Math.sin(a) * Math.sin(e), Math.cos(e), -Math.cos(a) * Math.sin(e)], k = M.clamp(V.dot(p, c), -1, 1); let x = V.dot(p, r), y = V.dot(p, u); const q = Math.hypot(x, y), f = q > 1e-5 ? Math.acos(k) / q : 1; x *= f * Math.hypot(...r.map((v, i) => v * n[i])); y *= f * Math.hypot(...u.map((v, i) => v * n[i])); const t = l.turn * D2R * s, X = Math.cos(t) * x + Math.sin(t) * y, Y = -Math.sin(t) * x + Math.cos(t) * y; if (Math.abs(X) < hx * (w > 2 ? 0.5 : 0.95) && Math.abs(Y) < hy) return s; } return 0;
  }
  function listen(box) {
    const at = e => { const r = box.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    box.addEventListener('pointerdown', e => { if (!st.on || e.target.id !== 'game') return; const p = at(e), t = st.tab !== 'club' && st.tab !== 'gear' ? touchAt(...p) : null; drag = { p, yaw: st.yaw0, pitch: st.pitch0 }; if (t) for (let i = m.layers.length - 1; i >= 0; i--) { const l = m.layers[i], s = l.hidden ? 0 : inside(l, t.p); if (s) { keep('drag' + undo.length); drag = { l, s, a: l.a, e: l.e, t, turn: 0 }; if (st.sel !== i || st.tab !== 'layers') { st.sel = i; st.tab = 'layers'; show(); } break; } } });
    addEventListener('pointermove', e => { if (!drag || !st.on) return; const p = at(e); if (drag.l) { const t = touchAt(...p); if (!t) return; const l = drag.l; let a = drag.a + M.wrap((t.a - drag.t.a) * D2R) / D2R * drag.s; a = M.wrap(a * D2R) / D2R; if (Math.abs(a) < 3) a = 0; l.a = Math.round(a * 10) / 10; l.e = Math.round(M.clamp(drag.e + t.e - drag.t.e, -85, 88) * 10) / 10; touch(); for (const [k, v] of [['l.a', l.a], ['l.e', l.e]]) { const i = menu.root.querySelector(`[data-set="${k}"]`); if (i) { i.value = v; i.nextElementSibling.textContent = Math.round(v) + '\u00b0'; } } } else { st.yaw0 = drag.yaw + (p[0] - drag.p[0]) * 0.0085; st.pitch0 = M.clamp(drag.pitch + (p[1] - drag.p[1]) * 0.005, -0.5, 1.35); } });
    addEventListener('pointerup', () => { drag = null; }); box.addEventListener('wheel', e => { if (st.on && e.target.id === 'game') st.zoom0 = M.clamp(st.zoom0 * Math.exp(e.deltaY * 0.0011), 0.55, 2.2); }, { passive: true });
    addEventListener('keydown', e => { if (st.on && (e.ctrlKey || e.metaKey) && e.code === 'KeyZ' && !/INPUT/.test(e.target.tagName)) { e.preventDefault(); act('undo'); } });
  }

  F.studio = {
    st, act, close, get mask() { return m; }, get board() { return board; },
    open(o) { view = o.view; menu = o.menu; S = o.settings; if (!board) { board = new Board(); listen(document.getElementById('stage')); } st.on = true; st.club = S.v[S.v.side ? 'away' : 'home']; st.gi = S.v.goalie; st.tab = 'paint'; st.sel = 0; st.zoom = 1.35; st.zoom0 = 1; st.yaw = -0.5; st.yaw0 = 0.75; undo = []; load(); show(); },
    rebuilt(v) { view = v; if (st.on) { thumbs = null; dress(); } },
    step(dt) {
      if (!st.on) return; st.t += dt; const k = 1 - Math.exp(-dt * 9); st.yaw += (st.yaw0 - st.yaw) * k; st.pitch += (st.pitch0 - st.pitch) * k; st.zoom += (st.zoom0 - st.zoom) * k;
      if (recast > 0 && (recast -= dt) <= 0) { dress(); } if (saveIn > 0 && (saveIn -= dt) <= 0) flush();
      if (thumbIn > 0 && (thumbIn -= dt) <= 0 && st.tab === 'paint') { const key = JSON.stringify([m.colors, m.scale]); if (key !== thumbKey || !thumbs) { thumbKey = key; thumbs = view.people.shop.samples(m); } menu.root.querySelectorAll('[data-pat]').forEach(i => { i.src = thumbs[+i.dataset.pat]; }); }
    },
    draw(dt) {
      if (!st.on) return; if (dirty) { dirty = false; view.people.repaint(T(), st.gi, m); }
      const t = st.side, gl = W.goalies[t], wide = st.tab === 'club', pads = st.tab === 'gear', blink = st.t % 4.1 < 0.13 ? 1 : 0, look = { yaw: M.clamp(-st.yaw * 0.25, -0.25, 0.25) * (pads || wide ? 1 : 0), pitch: 0.02 };
      const q = F.goalieIn(gl, wide ? -0.95 : 0, wide ? -0.7 : 0, st.yaw, pads ? 'stance' : 'portrait', look); q.eye = [M.clamp(-st.yaw, -0.45, 0.45), 0]; q.face = [blink, blink, 0.03, 0, 0, 0.15, 0]; men = [q];
      if (wide) { const A = T(); men.push(F.standIn(A.F[0][1], t, 0.15, 0.35, st.yaw + 0.1, { eye: [M.clamp(-st.yaw, -0.45, 0.45), 0], face: [blink, blink, 0.05, 0.3, 0, 0.1, 0.2] }), F.standIn(A.D[0][0], t, 1.25, -0.45, st.yaw + Math.PI * 0.93, {})); }
      const cam = view.camera, f = q.bones.f[B.head], o = q.bones.o[B.head], c = pads ? [0, 0.80, 0.1] : wide ? [0.2, 1.02, 0] : V.add(o, [f[0] * EGG[0] + f[3] * EGG[1] + f[6] * EGG[2], f[1] * EGG[0] + f[4] * EGG[1] + f[7] * EGG[2], f[2] * EGG[0] + f[5] * EGG[1] + f[8] * EGG[2]]);
      const aspect = view.w / view.h, panel = Math.min(0.62, (menu.root.firstElementChild ? menu.root.firstElementChild.offsetWidth : 0) / view.w), room = 1 - panel, fov = pads || wide ? 30 : 22, half = pads ? 1.10 : wide ? 1.22 : 0.27, h = Math.max(half, half * (wide ? 1.5 : pads ? 1.05 : 0.95) / (aspect * room)) * st.zoom, dist = h / Math.tan(fov * D2R / 2), up = M.clamp(st.pitch, -0.5, 1.35);
      const p = [c[0], Math.max(0.12, c[1] + Math.sin(up) * dist), c[2] + Math.cos(up) * dist], side = panel * Math.tan(fov * D2R / 2) * aspect * dist; cam.fov = fov; cam.position.set(p[0] + side, p[1], p[2]); cam.up.set(0, 1, 0); cam.lookAt(c[0] + side, c[1], c[2]); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      backdrop(true); view.dim = 0.84; paper.material.uniforms.uT.value = st.t; view.fade = Math.max(0, view.fade - dt * 3); const fr = view.last || EMPTY; view.draw(fr, fr, 1, dt, { men, halo: false, focus: dist, blur: wide || pads ? 1.4 : 5 }); view.last = fr === EMPTY ? null : fr;
    },
  };
  const EMPTY = { cut: 0, n: 0, puck: [0, 0, 0, 0, 0, 1, 0], nets: new Float64Array(8), kind: [], key: [], data: [], who: [] };
})(globalThis.FSH);
