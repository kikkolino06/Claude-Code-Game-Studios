// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
'use strict';
// The game itself: which screen is up, one step at a time through the match, what the building,
// the speakers and the players' mouths do about it, replays, and the picture sixty times a second.
(function (F) {
  const { M, tune } = F, K = F.RINK, H = Math.hypot, $ = id => document.getElementById(id);
  const params = new URLSearchParams(location.search), STEP = 1 / 60, CHEAP = params.get('render') === 'cheap', MANUAL = params.get('manual') === '1', events = [];
  const clock = window.GAME_CLOCK || { now: () => performance.now() / 1000 };
  const S = new F.Settings(), snd = new F.Sound(), box = $('stage'), input = new F.Input(box), hud = new F.Hud($('hud')), menu = new F.Menu($('menu'), act);
  const RINKS = ['HARBOUR ICE HALL', 'FOUNDRY GARDEN', 'NORTHLIGHT ARENA', 'ASHGROVE COLISEUM', 'LANTERN PLACE', 'DUSKMERE DOME'];
  let view = null, cams = null, guides = null, W = null, film = null, scene = 'title', kind = 'setup', t = 0, back = [], replay = null, wipe = null, lineup = null, opening = null, was = { cut: -1, news: 0, phase: '' }, over = 0, talk = null, big = null, seedAt = params.has('seed') ? +params.get('seed') || 1 : (window.CONFIG.seed || 1) + S.v.games * 17;
  let ready = false, slow = 0, frames = 0, spent = 0, wantLevel = null;
  const V = S.v; if (params.has('camera')) V.camera = params.get('camera'); // a look at one camera, for checking

  // ---- one match ---------------------------------------------------------------------------------------
  function begin(k, demo) {
    kind = k; const two = k === 'two', shoot = k === 'shootout', users = demo || k === 'watch' ? [] : two ? [{ team: 0 }, { team: 1 }] : [{ team: V.side }];
    F.clubCustom && F.clubCustom();
    if (window.CONFIG.difficulty) window.CONFIG.difficulty.value = V.level; const goalies = [0, 0]; if (users.length === 1) goalies[V.side] = V.goalie;
    W = new F.Match({ clubs: [V.home, V.away], minutes: demo ? 5 : V.minutes, playoff: V.playoff, seed: seedAt, users, mode: shoot ? 'shootout' : 'match', goalies, injuries: V.injuries }); W.arena = RINKS[V.home % RINKS.length]; W.key = k;
    film = new F.Film(); replay = null; wipe = null; over = 0; big = null; talk = { r: F.stream(seedAt * 3 + 1), next: 2, warn: 0 }; was = { cut: -1, news: 0, phase: '' }; hud.clear(); film.shoot(W, STEP);
    if (view) { view.stage(W); view.fade = 1; } if (cams) { cams.cut = true; cams.mode = two && (V.camera === 'chase' || V.camera === 'eyes') ? 'side' : V.camera; }
    if (!demo) { seedAt += 17; V.games++; S.save(); events.push({ type: 'match', kind: k }); }
  }
  function show(name) {
    scene = name; input.play = name === 'play'; box.dataset.scene = name; hud.show(name === 'play' || name === 'rest'); $('labels').innerHTML = '';
    if (name === 'title') menu.open('title', F.SCREENS.title(S)); else if (name === 'play') menu.close(); if (cams) cams.cut = true;
  }
  /** The evening starts outside: the city, the walk-out, the warm-up. Any key goes on to the face-off. */
  function open_(k) {
    begin(k); if (!view || !ready || !F.Opening || k === 'shootout') return start(k, true); opening = new F.Opening({ view, W, cams, snd, seed: seedAt }); show('opening'); menu.close(); view.fade = 1; events.push({ type: 'opening' });
  }
  function dropPuck() { if (opening) { opening.close(); opening = null; view.last = null; view.fade = 1; } show('play'); if (kind !== 'watch' && snd.ac) snd.organ(seedAt % 4); events.push({ type: 'faceoff' }); }
  function start(k, begun) { if (!begun) begin(k); show('play'); if (k !== 'watch' && snd.ac) snd.organ(seedAt % 4); }
  function open(name, o = {}) { back.push([menu.name, scene]); menu.open(name, F.SCREENS[name === 'setup' ? 'setup' : name](S, Object.assign({ hud, W, kind, level: view ? view.level : '' }, o))); box.dataset.scene = name; }
  function redraw() { const n = menu.name; if (F.SCREENS[n]) menu.open(n, F.SCREENS[n](S, { hud, W, kind, level: view ? view.level : '' }), true); }
  function leave() { // one screen back
    const [n] = back.pop() || []; if (scene === 'studio') { F.studio.close(); show('title'); begin('watch', true); back = []; return; }
    if (scene === 'play' || !n) { if (scene === 'pause') return resume(); if (scene === 'title') { back = []; menu.open('title', F.SCREENS.title(S)); box.dataset.scene = 'title'; } return; }
    menu.open(n, F.SCREENS[n](S, { hud, W, kind })); box.dataset.scene = scene;
  }
  function pause() { if (scene !== 'play') return; scene = 'pause'; back = []; menu.open('pause', F.SCREENS.pause(S)); box.dataset.scene = 'pause'; snd.mute(true); snd.muted = quiet; if (snd.out) snd.out.gain.value = 0; }
  function resume() { scene = 'play'; back = []; menu.close(); box.dataset.scene = 'play'; snd.mute(quiet); }
  let quiet = false; const mute = () => { quiet = !quiet; snd.mute(quiet); $('mute').classList.toggle('on', quiet); };

  function volumes() { const C = window.CONFIG; C.volume.value = V.sound; C.crowdVolume.value = V.crowd; C.musicVolume.value = V.music; snd.mix(); if (scene === 'pause' && snd.out) snd.out.gain.value = 0; }
  /** Every button of every screen ends here. */
  function act(a, d, el) {
    const [verb, what] = [a.split(':')[0], a.slice(a.indexOf(':') + 1)]; if (scene === 'studio' && F.studio.act(a, d, el)) return;
    if (verb === 'pick') { if (what === 'goalie') { V.goalie = 1 - V.goalie; S.save(); } else S.pick(what, d || 1); volumes(); if (what === 'quality') level(V.quality); if (what === 'camera' && cams && scene === 'pause') cams.mode = V.camera; if ((what === 'home' || what === 'away') && scene === 'title') begin('watch', true); redraw(); } else if (verb === 'go') { if (what === 'studio') { back = []; scene = 'studio'; box.dataset.scene = 'studio'; hud.show(false); F.studio.open({ view, menu, settings: S, snd }); } else if (what === 'how' || what === 'settings') open(what); else { kind = what; open('setup'); } } else if (a === 'back') leave(); else if (verb === 'start') { back = []; if (V.opening && (!MANUAL || params.has('opening'))) open_(what); else start(what); } else if (a === 'resume') resume(); else if (a === 'again') { snd.mute(quiet); back = []; start(W.key); } else if (a === 'quit') { snd.mute(quiet); back = []; begin('watch', true); show('title'); } else if (a === 'next') { W.wait = false; W.next(); show('play'); } else if (a === 'full') { try { const q = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); if (q && q.catch) q.catch(() => {}); } catch (e) { /* the page may not */ } }
  }

  // ---- one step -----------------------------------------------------------------------------------------
  function step(dt) {
    t += dt; const hit = input.hit; if (hit.has('KeyM') && scene !== 'studio') mute();
    const pad = input.padHit; if (pad.size && scene !== 'play') { const P = { 12: 'ArrowUp', 13: 'ArrowDown', 14: 'ArrowLeft', 15: 'ArrowRight', 0: 'Enter', 1: 'Escape', 9: scene === 'pause' ? 'Escape' : 'Enter' }; for (const b of pad) if (P[b]) hit.add(P[b]); }
    if (scene === 'opening') { opening.step(dt); if (opening.done || opening.t > 0.6 && ((hit.size && !(hit.size === 1 && hit.has('KeyM'))) || pad.size)) dropPuck(); } else if (scene === 'play') play(dt, hit, pad); else if (scene === 'figures') { /* they stand still */ } else {
      if (hit.has('Escape') || (scene === 'pause' && hit.has('KeyP') && menu.name === 'pause')) { if (scene === 'pause' && menu.name === 'pause') resume(); else if (menu.name !== 'title') leave(); } else if ((scene === 'over' || scene === 'rest') && hit.has('KeyR')) { act('again'); } else for (const c of hit) if (menu.key(c)) break;
      if (scene === 'title') { W.wait = false; tick(dt); if (W.phase === 'final' && W.phaseT > 6) begin('watch', true); if (W.phase === 'break') W.next(); } else if (scene === 'over' || scene === 'rest') { W.wait = true; tick(dt); } else if (scene === 'studio') F.studio.step(dt);
    }
    if (view) view.spray.update(dt); input.after(dt); snd.update(W, dt, scene === 'play' && !replay);
  }
  /** The match moves on by one step, and everybody hears about it. */
  function tick(dt) {
    W.step(dt); film.shoot(W, dt); if (view) { if (W === was.rink && W.rules.period > was.period) view.ice.marks.fresh(0.6); was.rink = W; was.period = W.rules.period; view.ice.cut(film, dt); } // the ice is cleaned at every break
    listen(dt);
  }

  function play(dt, hit, pad) {
    if (hit.has('KeyP') || hit.has('Escape') || pad.has(9)) return pause(); if (hit.has('KeyV') && cams || pad.has(11)) { do cams.next(); while (W.users.length > 1 && (cams.mode === 'chase' || cams.mode === 'eyes')); V.camera = cams.mode; S.save(); hud.advice(cams.name, 1.6); }
    if (wipe) { wipe.t -= dt; if (wipe.t <= 0) { const f = wipe.f; wipe = null; f(); } }
    if (replay) { replay.t += dt; const s = replay.shots[replay.k]; s.at -= dt * 60 * s.speed * tune.replaySpeed / 0.42; const skip = replay.t > 0.4 && ['Enter', 'Space', 'Mouse0', 'KeyJ', 'KeyF'].some(c => hit.has(c)) || pad.has(0); if (!wipe && (skip || s.at <= s.to)) swipe(() => { if (skip || ++replay.k >= replay.shots.length) endReplay(); if (cams) cams.cut = true; }); return; }
    const two = W.users.length === 2; W.users.forEach((u, i) => { u.dir = W.dir(u.team); input.fill(u, { map: two ? (i ? F.KEYS.right : F.KEYS.left) : F.KEYS.one, pad: two ? (input.pads.length > 1 ? i : i === 1 && input.pads.length === 1 ? 0 : undefined) : input.pads.length ? 0 : undefined, mouse: i === 0, view: view && ready ? view : null, heading: cams ? cams.heading : Math.PI }); });
    tick(dt);
    // the flow of the evening
    if (W.phase === 'goal' && !W.replayed) { W.wait = true; if (W.phaseT > (V.replays && view ? 3.4 : 4.4) && !wipe) { if (V.replays && view) swipe(() => goalReplay()); else { W.replayed = true; W.wait = false; } } } else if (W.phase === 'dead' && big && W.t - big.t < 4.5 && W.phaseT > 1.1 && V.replays && view && !wipe) { const b = big; big = null; W.wait = true; swipe(() => bigReplay(b)); } else if (W.phase === 'after' && W.phaseT > 2.0 && W.shotOver && !W.shotOver.seen && V.replays && view && !wipe && W.shotOver.goal) { W.shotOver.seen = true; W.wait = true; swipe(() => shotReplay()); } else if (W.phase === 'break') { W.wait = true; if (W.phaseT > 3.2) { const so = W.rules.shootout, o = { title: so ? 'Shootout' : W.rules.period >= 3 ? 'All square' : W.rules.period === 1 ? 'First intermission' : 'Second intermission', next: so ? 'To the shootout' : W.rules.period >= 3 ? 'Overtime' : W.rules.period === 1 ? 'Second period' : 'Third period' }; scene = 'rest'; menu.open('rest', F.SCREENS.rest(S, Object.assign({ hud, W }, o))); box.dataset.scene = 'rest'; snd.organ(W.rules.period); } } else if (W.phase === 'final') { over += dt; W.wait = true; if (over > 5.5) { const T = W.winner === 0 || W.winner === 1 ? F.TEAMS[W.club[W.winner]].name + ' win' : 'Final'; scene = 'over'; menu.open('over', F.SCREENS.over(S, { hud, W, title: W.rules.shootout ? T + ' in the shootout' : W.rules.isOvertime ? T + ' in overtime' : T })); box.dataset.scene = 'over'; events.push({ type: 'over', score: W.rules.score.slice() }); } } else if (!wipe) W.wait = false;
    if (W.shootLive || W.phase === 'one') W.wait = false;
  }

  // ---- replays: the last nine seconds of film, slowed down ------------------------------------------------
  function swipe(f) { if (wipe) return; wipe = { t: 0.30, f }; const T = F.TEAMS[W.club[W.goalNow ? W.goalNow.team : 0]], k = W.goalNow && W.goalNow.team ? T.away : T.home, e = $('wipe'); e.style.setProperty('--c', F.strong(k)); e.style.setProperty('--d', k.trim); e.innerHTML = `<i></i><i></i><i></i><img src="${F.crestURL(T, k, 256)}" alt="">`; e.classList.remove('go'); void e.offsetWidth; e.classList.add('go'); }
  function clip(ago, from, to, speed, angle) { let a = Math.min(film.count - 2, Math.round(ago + from * 60)); const c = film.ago(Math.max(0, ago)).cut; while (a > ago && film.ago(a).cut !== c) a -= 4; return { at: a, to: Math.max(1, Math.round(ago - to * 60)), speed: speed * tune.replaySpeed, angle }; }
  function goalReplay() { const G = W.goalNow, ago = Math.round((W.t - W.log.filter(n => n.kind === 'goal').pop().t) * 60), z = Math.abs(G.z), r = talk.r, wide = 0, close = r() < 0.45 ? 3 : G.screen > 0.4 ? 3 : z > 0.4 ? 1 : 2; replay = { t: 0, k: 0, side: G.side, who: G.who && G.who.key, shots: [clip(ago, 3.6, 0.5, 1.7, wide), clip(ago, 1.5, 0.45, 0.85, close)], goal: true }; hud.replay(true, G.who && G.who.info ? `${G.who.info.num} ${F.shortName(G.who.info)}` : ''); hud.el.low.classList.remove('on'); cams.cut = true; events.push({ type: 'replay' }); }
  function shotReplay() { const ago = Math.round((W.t - W.shotOver.t) * 60), d = W.dir(W.shooter.team); replay = { t: 0, k: 0, side: d, who: W.shooter.key, shots: [clip(ago, 2.2, 0.4, 1.1, 1 + Math.floor(talk.r() * 3))] }; hud.replay(true, F.shortName(W.shooter.info)); cams.cut = true; }
  function bigReplay(b) { const ago = Math.round((W.t - b.t) * 60), hitting = b.kind === 'hit'; replay = { t: 0, k: 0, side: Math.sign(b.x) || 1, who: b.who && b.who.key, on: b.on && b.on.key, hit: hitting, shots: [clip(ago, hitting ? 1.4 : 1.05, 0.75, hitting ? 0.9 : 0.8, hitting ? 'hit' : talk.r() < 0.5 ? 5 : 4)] }; hud.replay(true, b.text); cams.cut = true; }
  function endReplay() { replay = null; hud.replay(false); W.wait = false; W.replayed = true; if (W.phase === 'goal') W.phaseT = 9; else if (W.phase === 'dead') W.phaseT = Math.max(W.phaseT, W.hold - 0.3); if (cams) cams.cut = true; if (view) view.fade = 1; }

  // ---- what the building does about it ---------------------------------------------------------------------
  function listen(dt) {
    const A = view && view.arena, sp = view && view.spray, on = scene === 'play';
    for (const e of W.fx) {
      if (on) snd.hear(e, W);
      if (view) {
        const s = e.x === undefined ? 0 : e.x > 0 ? 0 : 1; if (e.type === 'spray') { const l = H(e.vx, e.vz) || 1; sp.snow(e.x, e.z, e.vx / l, e.vz / l, e.k * tune.snow); } else if (e.type === 'slide' || e.type === 'fall') for (let i = 0; i < 4; i++) sp.snow(e.x, e.z, Math.sin(i * 1.7), Math.cos(i * 1.7), 0.35 * tune.snow); else if (e.type === 'mesh') A.nets[e.side > 0 ? 0 : 1].strike(e.x, e.y, e.z, 1); else if (e.type === 'post') sp.chips(e.x, e.y || 0.6, e.z, 9, 2.4, [1.6, 1.1, 0.9]); else if (e.type === 'glass' || e.type === 'boards') sp.chips(e.x, e.y || 0.3, e.z, 4, 1.1); else if (e.type === 'lamp') A.lamp[e.side > 0 ? 0 : 1] = 4; else if (e.type === 'hit') { sp.snow(e.x, e.z, 0.7, 0.7, 0.5 * e.k); sp.snow(e.x, e.z, -0.7, -0.7, 0.5 * e.k); if (e.k > 0.45) cams.kick = Math.max(cams.kick, 0.5 * e.k); } else if (e.type === 'stick' && e.k > 0.5) sp.chips(e.x, 0.03, e.z, 3, 0.8);
        if (e.type === 'goal') { if (e.team === 0) { A.mood.cheer = 1; A.show = 5; const T = F.TEAMS[W.club[0]]; sp.confetti([T.home.base, T.home.trim, '#ffffff'], W.rules.isOvertime || W.rules.shootout ? 600 : 160); } else A.mood.groan = 1; if (cams) cams.kick = 0.7; } else if (e.type === 'save' && e.team === 0) A.mood.cheer = Math.max(A.mood.cheer, 0.45 * e.k); else if (e.type === 'post') A.mood.groan = 0.6; else if (e.type === 'hit' && e.k > 0.5) A.mood.cheer = Math.max(A.mood.cheer, 0.35);
      }
    }
    W.fx.length = 0; if (view) A.mood.hum = snd.hum || 0.4;
    for (const n of W.news) { if (n.told) continue; n.told = true; if (!on) continue; hud.news(n, W); events.push({ type: n.kind, text: n.text, t: +n.t.toFixed(2) }); if (events.length > 400) events.shift(); if (n.kind === 'save' && n.big && n.who) big = { kind: 'save', t: W.t, text: n.text, who: n.who, x: n.who.x }; else if ((n.kind === 'head' || n.text === 'Big hit') && n.on && n.on.down) { big = { kind: 'hit', t: W.t, text: n.text, who: n.who, on: n.on, x: n.on.x }; snd.shout(n.on, 'ow', 0.5); } if (n.kind === 'goal') { if (view && n.team !== undefined) view.arena.announce('GOAL', n.who && n.who.info ? `${n.who.info.num}  ${n.who.info.last.toUpperCase()}` : '', n.team); if (n.who) snd.shout(n.who, 'yeah', 0.8); talk.cheer = { t: W.t + 0.5, team: n.team, n: 3 }; } else if (n.kind === 'penalty' && view && n.team !== undefined) view.arena.announce('PENALTY', n.text.toUpperCase(), n.team); }
    if (on) { chat(dt); advise(); }
  }
  /** Players talk: they call for the puck, warn a man about what is behind him, and make noise after a goal. */
  function chat(dt) {
    const c = talk, k = W.puck, o = k.owner; if (c.cheer && W.t > c.cheer.t) { const l = W.skaters.filter(p => p.team === c.cheer.team); const p = l[Math.floor(c.r() * l.length)]; if (p) snd.shout(p, c.r() < 0.5 ? 'whoo' : 'yeah', 0.6); if (--c.cheer.n <= 0) c.cheer = null; else c.cheer.t = W.t + 0.5 + c.r() * 0.5; }
    if (W.phase !== 'play' || !o || !o.info) return; c.next -= dt; c.warn -= dt; const mates = W.skaters.filter(p => p.team === o.team && p !== o && !p.down && !p.leaving), near = q => Math.min(...W.skaters.filter(p => p.team !== o.team).map(p => H(p.x - q.x, p.z - q.z)), 99);
    if (c.warn <= 0) { const d = F.threats(W, o).find(q => !q.seen && q.t < 1.05), m = d && mates.filter(q => H(q.x - o.x, q.z - o.z) < 16).sort((a, b) => H(a.x - o.x, a.z - o.z) - H(b.x - o.x, b.z - o.z))[0]; if (m) { snd.shout(m, 'manon', 0.75); c.warn = 2.6; if (tune.shoutHelps !== 0) o.warned = W.t; } }
    if (c.next <= 0) { c.next = 1.6 + c.r() * 3; const m = mates.filter(q => near(q) > 3.4 && H(q.x - o.x, q.z - o.z) < 22)[0], g = W.goalies[1 - o.team]; if (g && g.screen > 0.5) snd.shout(g, 'screen', 0.5); else if (m) snd.shout(m, ['hey', 'here', 'yes'][Math.floor(c.r() * 3)], 0.5); else if (near(o) > 5) snd.shout(mates[0] || o, 'wheel', 0.4); }
  }
  /** The first time something matters, say so. */
  function advise() {
    const u = W.users[0]; if (!u || !u.p || W.users.length > 1) return; const key = input.device === 'pad', k = W.puck, B = (a, b) => `<kbd>${key ? b : a}</kbd>`; if (hud.tipT > 0 || hud.lowT > 0) return;
    if ((W.phase === 'set' || W.phase === 'setup') && W.phaseT > 0.5 && W.drawers && W.drawers.includes(u.p)) hud.teach('draw', `Face-off: press ${B('Space', 'B')} as the puck hits the ice`, 3); else if (W.phase === 'play' && k.owner === u.p) { if ((u.marks || []).some(m => !m.seen && m.t < 1.4)) hud.teach('head', `Red ring: somebody he has not seen. Hold ${B('Q', 'LB')} to lift his head`, 3) || hud.teach('pass', `Point at a team-mate and press ${B('right button', 'A')}. Passes fly true to a man he looks at`, 2); else if (k.x * W.dir(u.team) > 14) hud.teach('shoot', `Point at the net. Tap ${B('left button', 'X')} to snap it, hold it for more`, 2); else hud.teach('pass', `Point at a team-mate and press ${B('right button', 'A')}. Passes fly true to a man he looks at`, 2); } else if (W.phase === 'play' && k.owner && k.owner.team !== u.team && H(k.owner.x - u.p.x, k.owner.z - u.p.z) < 6) hud.teach('hit', `${B('Space', 'B')} puts a shoulder into him, best when he is not looking`, 2); else if (W.phase === 'play' && u.p.legs < 0.3) hud.teach('legs', `His legs are gone. ${B('R', 'Back')} sends on a fresh line`, 2);
  }

  // ---- the picture --------------------------------------------------------------------------------------------
  let figs = new Map(), A = null, Bf = null, Q = 1;
  function find(key) { if (key === undefined || key === null) return null; if (!figs.has(key)) { let q = null; for (let i = 0; i < Bf.n; i++) if (Bf.key[i] === key) { q = F.between(A, Bf, i, Q); break; } figs.set(key, q); } return figs.get(key); }
  const spots = () => Array.from({ length: Bf.n }, (_, i) => ({ key: Bf.key[i], x: Bf.data[i * F.A.N], z: Bf.data[i * F.A.N + 1] }));
  function draw(alpha, dt) {
    if (!view || !ready) return; const o = { halo: true, focus: 0, face: q => snd.lips(q) }; figs = new Map(); view.fade = Math.max(0, view.fade - dt * 3.2);
    view.lens = 0; view.wide = false; if (scene === 'studio') { F.studio.draw(dt); return; } if (scene === 'opening') { opening.draw(dt); if (V.lens === 'off') view.wide = false; return; }
    if (scene === 'figures') { figures(dt); return; }
    if (replay) { const s = replay.shots[Math.min(replay.k, replay.shots.length - 1)], n = Math.max(1, s.at), i = Math.floor(n); A = film.ago(i + 1); Bf = film.ago(i); Q = 1 - (n - i); if (Q >= 1) Q = 1; } else { A = film.last; Bf = film.now; Q = alpha; }
    const pk = Bf.puck, same = A.cut === Bf.cut, puck = [0, 1, 2].map(i => same ? M.lerp(A.puck[i], pk[i], Q) : pk[i]); puck.push(W.puck.vx, W.puck.vz); const u = W.users.find(q => q.p && !q.auto);
    if (!replay && W.cut !== was.cut) { was.cut = W.cut; cams.cut = true; if (scene === 'play') view.fade = 1; }
    if (replay) { const s = replay.shots[Math.min(replay.k, replay.shots.length - 1)], w = find(replay.who); if (s.angle === 'hit') { const m = find(replay.on) || w; if (m) cams.go([...K.inside(m.x + 3.0, m.z + 3.4, 0.4).slice(0, 1), 1.5, K.inside(m.x + 3.0, m.z + 3.4, 0.4)[1]], [m.x, 0.8, m.z], 38, cams.cut ? 0 : 5, dt); cams.shot = true; } else cams.replay(s.angle, replay.side, puck, w, null, dt); o.focus = cams.focus; o.halo = false; } else if (scene === 'title') { const men = []; for (let i = 0; i < Bf.n; i++) men.push({ kind: Bf.kind[i], x: Bf.data[i * F.A.N], z: Bf.data[i * F.A.N + 1] }); cams.tour(t, puck, men, dt); o.focus = cams.focus; o.halo = false; } else if (scene === 'over' || scene === 'rest') { const g = find((W.goalies[W.winner] || {}).key), w = scene === 'over' && (g || find((W.skaters.find(p => p.team === W.winner) || {}).key)); if (w) { cams.portrait(w, dt, { back: 4.6, drift: 0.02, fov: 34, low: 0.35, men: spots() }); o.focus = cams.focus; } else cams.go([Math.sin(t * 0.05) * 14, 9, 22], [0, 0.5, -2], 40, 1.5, dt); } else {
      const G = W.goalNow, close = W.phase === 'goal' && W.phaseT > 0.7 && G && G.who ? find(G.who.key) : W.phase === 'final' && over > 0.8 ? find((W.goalies[W.winner] || W.skaters.find(p => p.team === W.winner) || {}).key) : W.phase === 'after' && W.phaseT > 0.9 && W.shooter ? find((W.shotOver.goal ? W.shooter : W.goalies[1 - W.shooter.team] || W.shooter).key) : W.phase === 'dead' && W.look && W.phaseT > 0.7 ? find(W.look.key) : null;
      if (close) { if (was.close !== close.key) cams.cut = true; cams.portrait(close, dt, { back: 3.3, drift: 0.05, men: spots() }); o.focus = cams.focus; o.halo = false; } else { if (was.close) { cams.cut = true; } const c = u && find(u.p.key); if (u && u.p) { const f = c || null; cams.play({ puck, who: f, dir: W.dir(u.team), attack: W.puck.owner ? W.puck.owner.team === u.team : W.ai.poss === u.team, pointer: input.pointer, wide: !!(W.shootLive || W.phase === 'one' || W.phase === 'shot'), dead: !W.live }, dt); } else cams.play({ puck, who: null, dir: W.users.length ? W.dir(W.users[0].team) : 1, attack: true, pointer: [0, 0], wide: !!(W.shootLive || W.phase === 'one' || W.phase === 'shot'), dead: !W.live }, dt); }
      was.close = close ? close.key : null; o.hide = close ? 0 : cams.hide;
    }
    { const film = !!replay, near = scene === 'title' || o.focus > 0; view.lens = V.lens === 'off' ? 0 : film || near ? 1 : V.lens === 'always' ? tune.lens : 0; view.wide = film && V.lens !== 'off'; }
    cams.apply(dt); snd.near = { x: cams.at.x, z: cams.at.z }; snd.flip = Math.sign(-Math.cos(Math.atan2(cams.at.x - cams.p.x, cams.at.z - cams.p.z))) || 1;
    guides.update(W, find, W.users.map((q, i) => ringColor(q, i)), dt, scene === 'play' && !replay && V.guides && !was.close && W.phase !== 'goal' && W.phase !== 'final', cams.hide);
    view.draw(A, Bf, Q, dt, o); if (hud.root.classList.contains('on')) hud.update(W, dt, { play: scene === 'play' && !replay && !was.close });
  }
  function ringColor(q, i) { const T = F.TEAMS[W.club[q.team]], k = q.team ? T.away : T.home, c = F.Look.lum(k.trim) > F.Look.lum(k.base) ? k.trim : k.base; return i && W.users[0].team !== q.team ? (F.Look.lum(c) < 0.16 ? '#ffb02e' : c) : F.Look.lum(c) < 0.16 ? '#35b8ff' : c; }
  function figures(dt) {
    if (!lineup) { lineup = F.lineUp(W); } cams.cut = true; const wide = view.w / view.h; cams.go([0.35, 1.55, 11.6 * Math.max(1, 1.6 / wide)], [0.35, 0.98, 0], 32, 0, dt); cams.apply(dt); view.fade = 0; A = Bf = film.now; Q = 1; view.draw(A, Bf, 1, dt, { men: lineup, halo: false }); guides.hide();
    const l = $('labels'); if (l.childElementCount !== lineup.length) l.innerHTML = lineup.map(q => `<span>${F.esc(q.name)}</span>`).join(''); lineup.forEach((q, i) => { const p = view.toScreen(q.x, 0, q.z + 0.5); if (p) { l.children[i].style.left = p[0] + 'px'; l.children[i].style.top = p[1] + 14 + 'px'; } });
  }

  // ---- getting ready, quality, and the clock --------------------------------------------------------------------
  function guess() { try { const g = document.createElement('canvas').getContext('webgl2'); if (!g) return 'low'; const x = g.getExtension('WEBGL_debug_renderer_info'), n = String(x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER)); if (/swiftshader|llvmpipe|software|basic render/i.test(n)) return 'low'; if (/RTX|RX [67-9]\d{3}|Apple M[1-9]|Arc/i.test(n)) return 'high'; if (/Intel|UHD|Iris|Mali|Adreno/i.test(n)) return 'medium'; return 'high'; } catch (e) { return 'medium'; } }
  function level(q) { wantLevel = q === 'auto' ? guess() : F.QUALITY[q] ? q : 'medium'; }
  function build(lv) { // a new canvas each time, so that every level starts clean
    const old = $('game'), c = document.createElement('canvas'); c.id = 'game'; if (view) view.dispose(); old.replaceWith(c); view = new F.View(c, lv, CHEAP); guides = new F.Guides(view.scene); const m = cams && cams.mode, f = cams && cams; cams = new F.Cameras(view.camera); if (f) { cams.mode = m; cams.yaw = f.yaw; } else cams.mode = V.camera; view.stage(W); F.studio && F.studio.rebuilt && F.studio.rebuilt(view); wantLevel = null; slow = 0; fit(); }
  function fit() { if (view) view.size(box.clientWidth || innerWidth, box.clientHeight || innerHeight); }
  addEventListener('resize', fit);
  /** Keep it smooth: a slow machine gets fewer pixels, then a lighter level at the next stoppage. */
  function pace(ms) { if (CHEAP || MANUAL || document.hidden) return; frames++; spent += Math.min(100, ms); if (frames < 50) return; const a = spent / frames; frames = spent = 0; if (a > 23) { if (view.scale > 0.62) view.rescale(view.scale - 0.12); else slow++; } else if (a < 17.5 && view.scale < 1) view.rescale(view.scale + 0.05); if (slow > 3 && V.quality === 'auto') { const L = ['low', 'medium', 'high', 'ultra'], i = L.indexOf(view.level); if (i > 0) wantLevel = L[i - 1]; slow = 0; } }

  let last = clock.now(), acc = 0, lastFrame = performance.now(); window.ALPHA = 1;
  function advance(draws) {
    const n = clock.now(), dt = Math.min(0.25, Math.max(0, n - last)); last = n; if (!ready) return; // nobody plays behind the loading screen
    acc += dt; input.poll(); snd.work(); let k = 0;
    while (acc >= STEP && k++ < 16) { step(STEP); acc -= STEP; } if (k >= 16) acc = 0; window.ALPHA = acc / STEP;
    if (wantLevel && ready && scene !== 'opening' && (scene !== 'play' || W.phase === 'setup' || W.phase === 'dead') && wantLevel !== view.level) build(wantLevel); else if (wantLevel && ready && wantLevel === view.level) wantLevel = null;
    if (draws) { draw(window.ALPHA, dt || STEP); if (ready) pace(dt * 1000); }
  }
  let broke = 0; function frame() { lastFrame = performance.now(); try { advance(true); broke = 0; } catch (e) { console.error(e); if (++broke > 30) return; } requestAnimationFrame(frame); }

  window.game = {
    get scene() { return scene; },
    get state() { const k = W.puck, u = W.users[0], p = u && u.p, r = v => Math.round(v * 1000) / 1000; return { t: r(t), scene, period: W.rules.period, clock: r(W.rules.clock), phase: W.phase, score: W.rules.score.slice(), puck: { x: r(k.x), y: r(k.y), z: r(k.z) }, me: p ? { num: p.info ? p.info.num : 0, x: r(p.x), z: r(p.z), h: r(p.h), look: r(p.head.yaw), legs: r(p.legs === undefined ? 1 : p.legs), has: k.owner === p } : null, shots: W.stats.map(s => s.shots), hits: W.stats.map(s => s.hits), menu: menu.name }; },
    get events() { return events; }, get match() { return W; }, get view() { return view; }, get cams() { return cams; }, get ready() { return ready; }, get input() { return input; }, get sound() { return snd; }, get replay() { return replay; }, get opening() { return opening; },
    press(code) { input.hit.add(code); snd.start(); }, hold(code, on = true) { on ? (input.down.add(code), input.hit.add(code)) : input.down.delete(code); },
    step(n = 1, d = true, alpha = 1) { for (let i = 0; i < n; i++) step(STEP); snd.work(); if (d) draw(alpha, STEP); }, start, show, act,
  };
  addEventListener('tune', volumes);
  input.listen(() => { snd.start(); volumes(); });

  // the match exists before the pictures do, so the first step never waits for them
  const first = params.get('scene'); const early = first === 'play' ? params.get('kind') || 'setup' : null;
  volumes(); begin(early || 'watch', !early); if (first === 'play') show('play'); else if (first === 'figures') show('figures'); else show('title');
  F.studio && first === 'studio' && (window.openStudio = true);
  (async () => {
    const bar = $('bar'), say = (k, s) => { bar.style.setProperty('--k', k); if (s) $('what').textContent = s; };
    try {
      say(0.08, 'Sharpening skates'); await F.custom.ready(); await F.Look.load(k => say(0.1 + 0.6 * (typeof k === 'number' ? k : 0.5))); say(0.75, 'Flooding the ice'); await new Promise(r => setTimeout(r, 0)); const q = params.get('quality') || V.quality; build(CHEAP ? 'low' : q === 'auto' ? guess() : F.QUALITY[q] ? q : 'medium');
      if (scene === 'title') { say(0.85, 'Warming up'); for (let i = 0; i < (CHEAP ? 60 : 900); i++) { W.step(STEP); W.fx.length = 0; if (i > (CHEAP ? 30 : 300)) { film.shoot(W, STEP); view.ice.cut(film, STEP); } if (i % 150 === 149) await new Promise(r => setTimeout(r, 0)); } }
      say(0.95, 'Doors open'); ready = true; if (window.openStudio) act('go:studio'); draw(1, STEP); last = clock.now(); acc = 0; $('load').classList.add('gone'); setTimeout(() => $('load').remove(), 700); document.body.dataset.ready = '1';
      if (MANUAL) return;
    } catch (e) { console.error(e); $('what').textContent = 'This browser could not draw the game: ' + (e && e.message ? e.message : e) + '. A current Chrome, Edge, Firefox or Safari with WebGL 2 is needed.'; $('load').classList.add('sad'); }
  })();
  if (!MANUAL) { requestAnimationFrame(frame); setInterval(() => { if (!document.hidden && performance.now() - lastFrame > 100) { lastFrame = performance.now(); try { advance(true); } catch (e) { console.error(e); } } }, 50); } })(globalThis.FSH);
