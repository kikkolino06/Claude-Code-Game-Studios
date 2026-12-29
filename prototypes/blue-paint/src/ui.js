// PROTOTYPE - NOT FOR PRODUCTION
// Question: Does stopping a puck through the mask feel tense and fair?
// Date: 2026-12-29
//
// Everything flat on top of the 3D: menu, scoreboard, the little net that shows what you
// cover, pause, results and the gear room. Drawn on a 1280 x 720 logical canvas.
(function () {
  'use strict';
  const W = 1280, H = 720;
  const FONT = '"Segoe UI", "Helvetica Neue", Arial, sans-serif';
  const INK = '#f4f7fb', DIM = '#a9b8cc', GOLD = '#e0bd6c', PANEL = 'rgba(8,13,22,0.84)', RED = '#ff6a5c', GREEN = '#7fe0a0';
  let ctx;

  function text(s, x, y, size, color = INK, align = 'left', weight = 600) {
    ctx.fillStyle = color; ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillText(s, x, y);
  }
  function panel(x, y, w, h, accent) {
    ctx.fillStyle = PANEL; ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.fill();
    if (accent) { ctx.fillStyle = accent; ctx.fillRect(x + 14, y, w - 28, 3); }
  }
  const sv = (saves, faced) => faced ? (saves / faced).toFixed(3).replace(/^0/, '') : '—';

  // ---------------------------------------------------------------- the menu
  const MODES = ['match', 'endless', 'shootout', 'training'];
  const LABEL = { match: 'Match', endless: 'Endless', shootout: 'Shootout', training: 'Training', left: 'Left', right: 'Right',
    rookie: 'Rookie', pro: 'Pro', nhl: 'NHL (real)', auto: 'Auto', ultra: 'Ultra', fast: 'Fast', any: 'Any', wrist: 'Wrist', snap: 'Snap', slap: 'Slap', backhand: 'Backhand', deke: 'Breakaway', onetimer: 'One-timer',
    low: 'Along the ice', mid: 'Middle', high: 'Top shelf' };
  const BLURB = {
    match: 'Three periods. A goal only costs save percentage.',
    endless: 'Shooters keep coming until you quit.',
    shootout: 'Five skaters come in alone.',
    training: 'Pick the shot. Keys 1 2 3 change it while you play.',
  };

  function rows(st) {
    const r = [{ key: 'mode', name: 'Mode', values: MODES }];
    if (st.mode === 'match') r.push({ key: 'shots', name: 'Shots', values: [10, 30, 50] });
    if (st.mode === 'training') {
      r.push({ key: 'type', drill: true, name: 'Shot', values: ['any', 'wrist', 'snap', 'slap', 'backhand', 'onetimer', 'deke'] });
      r.push({ key: 'spot', drill: true, name: 'From', values: ['any', ...Object.keys(BlueGame.SPOTS)] });
      r.push({ key: 'height', drill: true, name: 'Aimed', values: ['any', 'low', 'mid', 'high'] });
    }
    r.push({ key: 'hand', name: 'Glove hand', values: ['left', 'right'] });
    r.push({ key: 'speed', name: 'Shot speed', values: ['rookie', 'pro', 'nhl'] });
    r.push({ key: 'graphics', name: 'Graphics', values: ['auto', 'ultra', 'high', 'fast'] });
    r.push({ button: 'play', name: 'Play' }, { button: 'demo', name: 'Watch a demo' }, { button: 'gear', name: 'Gear room' });
    return r;
  }

  const rowRect = (i, row, list) => {
    const settings = list.filter(r => !r.button).length;
    const y0 = 160;
    if (!row.button) return { x: 62, y: y0 + i * 38, w: 396, h: 33 };
    return { x: 62, y: y0 + settings * 38 + 10 + (i - settings) * 44, w: 396, h: 38 };
  };

  function change(st, row, dir) {
    const store = row.drill ? st.drill : st;
    const i = row.values.indexOf(store[row.key]);
    store[row.key] = row.values[(i + dir + row.values.length) % row.values.length];
  }

  function menu(st, sel) {
    const list = rows(st);
    panel(40, 36, 440, 650, GOLD);
    text('BLUE PAINT', 62, 86, 54, INK, 'left', 800);
    text('Your only job is to stop the puck.', 63, 130, 19, DIM);
    list.forEach((row, i) => {
      const r = rowRect(i, row, list), on = i === sel;
      if (row.button) {
        ctx.fillStyle = on ? GOLD : 'rgba(255,255,255,0.10)';
        ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 8); ctx.fill();
        text(row.name, r.x + r.w / 2, r.y + r.h / 2 + 1, 22, on ? '#10141c' : INK, 'center', 700);
        return;
      }
      if (on) { ctx.fillStyle = 'rgba(224,189,108,0.20)'; ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 8); ctx.fill(); }
      const value = (row.drill ? st.drill : st)[row.key];
      const label = typeof value === 'number' ? String(value) : LABEL[value] || value.replace(/^\w/, c => c.toUpperCase());
      text(row.name, r.x + 12, r.y + r.h / 2, 19, DIM);
      text('◀', r.x + 180, r.y + r.h / 2, 14, on ? GOLD : DIM, 'center');
      text(label, r.x + 280, r.y + r.h / 2, 21, INK, 'center', 700);
      text('▶', r.x + 380, r.y + r.h / 2, 14, on ? GOLD : DIM, 'center');
    });
    const last = list.length - 1, bottom = rowRect(last, list[last], list);
    if (bottom.y + 62 < 682) text(BLURB[st.mode], 62, bottom.y + 58, 16, DIM);
    panel(660, 590, 580, 100);
    text('Mouse: glove, blocker and stick.   WASD: move.', 682, 616, 16, INK);
    text('Space: butterfly.   Q / E: dive.   Shift: push.   Click: poke.', 682, 642, 16, INK);
    text('F or right button: paddle down.   V view   X skeleton   P pause   M mute', 682, 668, 15, DIM);
  }

  // returns 'play' | 'demo' | 'gear' | null
  function menuClick(st, x, y) {
    const list = rows(st);
    for (let i = 0; i < list.length; i++) {
      const row = list[i], r = rowRect(i, row, list);
      if (x < r.x || x > r.x + r.w || y < r.y || y > r.y + r.h) continue;
      if (row.button) return row.button;
      change(st, row, x < r.x + 230 ? -1 : 1);
      return 'changed';
    }
    return null;
  }
  function menuHover(st, x, y) {
    const list = rows(st);
    for (let i = 0; i < list.length; i++) { const r = rowRect(i, list[i], list); if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return i; }
    return -1;
  }

  // ---------------------------------------------------------------- in play
  function inset(game) {
    const S = game.S, x = 1032, y = 520, w = 232, h = 184;
    panel(x, y, w, h);
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    const scale = 84, cx = x + w / 2, base = y + h - 16;
    const M = BlueGame.goalieMatrix(S), P = S.goalie.pose.points, nodes = S.goalie.pose.nodes;
    const at = v => { const q = v.clone().applyMatrix4(M); return [cx - q.x * scale, base - q.y * scale]; };
    ctx.strokeStyle = '#d8342c'; ctx.lineWidth = 4;
    ctx.strokeRect(cx - 0.93 * scale, base - 1.23 * scale, 1.86 * scale, 1.23 * scale);
    ctx.lineCap = 'round';
    const stroke = (a, b, width, color) => { const p = at(a), q = at(b); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.stroke(); };
    const dot = (v, r, color) => { const p = at(v); ctx.fillStyle = color; ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, 7); ctx.fill(); };
    stroke(P.belly, P.chest, 34, '#3d5266');
    for (const s of ['L', 'R']) {
      stroke(P['ankle_' + s], new THREE.Vector3(0, 0.62, 0.09).applyMatrix4(nodes['g_pad_' + s]), 25, '#c9cfd8');
      stroke(P['shoulder_' + s], P['elbow_' + s], 11, '#3d5266');
      stroke(P['elbow_' + s], P['wrist_' + s], 9, '#3d5266');
    }
    stroke(P.paddleTop, P.heel, 6, '#e8dcb8');
    stroke(P.heel, P.toe, 8, '#e8dcb8');
    dot(P.head, 12, '#8291a3');
    stroke(P.blockerCentre.clone().add(new THREE.Vector3(0, -0.13, 0)), P.blockerCentre.clone().add(new THREE.Vector3(0, 0.13, 0)), 17, GOLD);
    dot(P.glovePocket, 17, GOLD); dot(P.glovePocket, 9, '#171c26');
    const pk = S.puck;
    if (pk.visible && !pk.held && pk.p.z < 9 && Math.abs(pk.p.x) < 1.2 && pk.p.y < 1.45) {
      ctx.fillStyle = RED; ctx.beginPath(); ctx.arc(cx - pk.p.x * scale, base - pk.p.y * scale, 6, 0, 7); ctx.fill();
    }
    ctx.lineCap = 'butt';
    ctx.restore();
    text('WHAT YOU COVER', x + w / 2, y + 14, 14, DIM, 'center');
  }

  const MODE_TITLE = { match: 'MATCH', endless: 'ENDLESS', shootout: 'SHOOTOUT', training: 'TRAINING' };

  function hud(game, view) {
    const S = game.S, st = S.settings;
    panel(16, 14, 290, 78, GOLD);
    text(MODE_TITLE[st.mode] + ' · ' + LABEL[st.speed], 34, 40, 18, GOLD, 'left', 700);
    const next = Math.min(S.attempts + 1, S.total);
    const where = st.mode === 'match' ? `Shot ${next} of ${S.total} · Period ${S.period}`
      : st.mode === 'shootout' ? `Skater ${next} of 5` : st.mode === 'endless' ? `Shot ${S.faced + 1} · Streak ${S.streak}` : `Shots seen ${S.faced}`;
    text(where, 34, 68, 21, INK);
    panel(480, 14, 320, 78);
    text(String(S.saves), 540, 46, 40, GREEN, 'center', 800); text('SAVES', 540, 76, 14, DIM, 'center');
    text(String(S.goals), 640, 46, 40, RED, 'center', 800); text('GOALS', 640, 76, 14, DIM, 'center');
    text(sv(S.saves, S.faced), 740, 46, 34, INK, 'center', 800); text('SAVE %', 740, 76, 14, DIM, 'center');
    panel(1030, 14, 234, 98);
    text(view.first ? 'V  view from behind the net' : 'V  view through your mask', 1048, 36, 15, DIM);
    text(view.xray ? 'X  hide the skeleton' : 'X  show the skeleton', 1048, 56, 15, DIM);
    text('Q / E  dive left / right', 1048, 76, 15, DIM);
    text('P  pause      M  mute', 1048, 96, 15, DIM);
    inset(game);
    if (S.coach && S.phase !== 'after' && S.phase !== 'banner' && S.msg.t <= 0) {
      ctx.font = `600 19px ${FONT}`;
      const wide = ctx.measureText(S.coach).width + 56;
      panel(640 - wide / 2, 104, wide, 58, GOLD);
      text('WARM-UP ' + Math.min(4, S.attempts + 1) + ' OF 4', 640, 119, 13, GOLD, 'center');
      text(S.coach, 640, 143, 19, INK, 'center');
    }
    if (st.mode === 'training') {
      const d = st.drill, cap = v => LABEL[v] || v.replace(/^\w/, c => c.toUpperCase());
      panel(16, 612, 300, 92);
      text('1  Shot: ' + cap(d.type), 34, 636, 17);
      text('2  From: ' + cap(d.spot), 34, 660, 17);
      text('3  Aimed: ' + cap(d.height), 34, 684, 17);
    }
    const m = S.msg;
    if (m.t > 0 && m.title) {
      ctx.globalAlpha = Math.min(1, m.t * 3);
      const color = m.title === 'GOAL' ? RED : m.title.startsWith('PERIOD') ? GOLD : GREEN;
      ctx.font = `600 19px ${FONT}`;
      const wide = Math.max(380, ctx.measureText(m.sub).width + 56);
      panel(640 - wide / 2, 108, wide, 100, color);
      text(m.title, 640, 144, 44, color, 'center', 800);
      text(m.sub, 640, 186, 19, INK, 'center');
      ctx.globalAlpha = 1;
    }
  }

  function cursor(x, y) {
    ctx.strokeStyle = 'rgba(10,15,25,0.8)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(x, y, 9, 0, 7); ctx.stroke();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, 9, 0, 7); ctx.stroke();
  }

  function demoTag() {
    panel(470, 660, 340, 44, GOLD);
    text('DEMO · press Enter for the menu', 640, 684, 17, INK, 'center');
  }

  function pause(game) {
    const S = game.S;
    ctx.fillStyle = 'rgba(3,6,12,0.62)'; ctx.fillRect(0, 0, W, H);
    panel(420, 220, 440, 280, GOLD);
    text('PAUSED', 640, 278, 44, INK, 'center', 800);
    text(`${S.saves} saves on ${S.faced} shots · ${sv(S.saves, S.faced)}`, 640, 334, 21, DIM, 'center');
    text('P or Esc: back to the crease', 640, 392, 21, INK, 'center');
    text(S.settings.mode === 'endless' || S.settings.mode === 'training' ? 'E: end the session and see the numbers' : 'R: start again', 640, 428, 21, INK, 'center');
    text('Q: menu', 640, 464, 21, INK, 'center');
  }

  function results(game) {
    const S = game.S;
    ctx.fillStyle = 'rgba(3,6,12,0.55)'; ctx.fillRect(0, 0, W, H);
    panel(290, 56, 700, 608, GOLD);
    const rate = S.faced ? S.saves / S.faced : 0;
    const verdict = rate >= 0.93 ? 'You shut the door.' : rate >= 0.9 ? 'A good night.' : rate >= 0.85 ? 'Kept it close.' : 'Rough one. Go again.';
    text(S.settings.mode === 'shootout' ? 'SHOOTOUT OVER' : 'FINAL', 640, 100, 22, GOLD, 'center', 700);
    text(sv(S.saves, S.faced), 640, 162, 76, INK, 'center', 800);
    text(verdict, 640, 222, 24, rate >= 0.9 ? GREEN : DIM, 'center');
    const cells = [['Saves', S.saves], ['Goals', S.goals], ['Best streak', S.bestStreak], ['Fastest saved', S.fastestSave ? S.fastestSave + ' mph' : '—']];
    cells.forEach(([k, v], i) => { const x = 380 + i * 174; text(String(v), x, 278, 32, INK, 'center', 800); text(k, x, 310, 15, DIM, 'center'); });
    text('WHERE THEY SHOT', 360, 358, 15, GOLD);
    text('saved', 790, 358, 15, DIM, 'right'); text('in', 900, 358, 15, DIM, 'right');
    BlueGame.ZONES.map(z => z.name).forEach((name, i) => {
      const y = 388 + i * 26, z = S.byZone[name] || [0, 0];
      text(name.replace(/^\w/, c => c.toUpperCase()), 360, y, 17, INK);
      text(String(z[0]), 790, y, 17, GREEN, 'right'); text(String(z[1]), 900, y, 17, z[1] ? RED : DIM, 'right');
    });
    text('Enter: play again      Q: menu', 640, 632, 20, INK, 'center');
  }

  // ---------------------------------------------------------------- the gear room
  function parts() {
    const M = window.MODEL_MEASURE;
    return [
      { name: 'Leg pads', nodes: ['g_pad_L', 'g_pad_R'], y: 0.45, d: 3.2, rule: 'Rule 11.2: at most 11 in wide, 10.5 in deep', have: [`${M.padWidthIn} in wide, ${M.padHeightIn} in tall`, 'height from the limiting-distance formula'] },
      { name: 'Catching glove', nodes: ['g_catcher'], y: 1.0, d: 2.0, side: 1, rule: 'Rule 11.6: at most 45 in around, 4 in cuff', have: [`${M.catcherPerimeterIn} in around`, `cuff ${M.catcherCuffWidthIn} x ${M.catcherCuffLengthIn} in`] },
      { name: 'Blocker', nodes: ['g_blocker'], y: 1.1, d: 2.0, side: -1, rule: 'Rule 11.7: at most 8 x 15 in, rectangular', have: [`${M.blockerWidthIn} x ${M.blockerLengthIn} in`, `thumb guard ${M.blockerThumbIn} in (limit 7)`] },
      { name: 'Stick', nodes: ['g_stick', 'g_blade'], y: 0.75, d: 3.2, rule: 'Rule 10.2: blade 3.5 x 15.5 in, paddle 26 in', have: [`blade ${M.bladeHeightIn} x ${M.bladeLengthIn} in, heel ${M.bladeHeelIn}`, `paddle ${M.paddleLengthIn} x ${M.paddleWidthIn} in`] },
      { name: 'Mask and throat guard', nodes: ['g_head'], y: 1.72, d: 1.35, rule: 'Rule 11.8: a League-approved design', have: ['cage, shell, straps, backplate,', 'neck guard and throat dangler'] },
      { name: 'Chest and arm protector', nodes: ['g_chest', 'g_uparm_L', 'g_uparm_R', 'g_forearm_L', 'g_forearm_R'], layer: 'armor', y: 1.3, d: 2.8, rule: 'Rule 11.3: bicep 5.5 in, forearm 4.5 in', have: [`bicep ${M.bicepPadIn} in, forearm ${M.forearmPadIn} in`, `clavicle floaters ${M.clavicleFloaterIn} in`] },
      { name: 'Pants', nodes: ['g_pelvis', 'g_thigh_L', 'g_thigh_R'], y: 0.85, d: 2.8, rule: 'Rule 11.4: thigh guard 9 in wide, 8 to 11 long', have: [`thigh guard ${M.thighGuardWidthIn} x ${M.thighGuardLengthIn} in`] },
      { name: 'Knee guards', nodes: ['g_shin_L', 'g_shin_R'], y: 0.55, d: 2.3, rule: 'Rule 11.5: at most 9 in, strapped on', have: [`${M.kneeGuardIn} in, under the pant leg`] },
      { name: 'Skates', nodes: ['g_skate_L', 'g_skate_R'], y: 0.2, d: 2.1, rule: 'No size limit in the rulebook', have: ['boot, laces, toe cap,', 'holder and steel'] },
      { name: 'Puck and goal', nodes: [], y: 0.75, d: 5.0, rule: 'Rules 2.1, 13.1: 6 x 4 ft goal, 3 x 1 in puck', have: [`goal ${M.netWidthIn} x ${M.netHeightIn} in inside`, `puck ${M.puckDiameterIn} x ${M.puckThicknessIn} in`] },
    ];
  }

  function gear(sel, layer) {
    const list = parts();
    panel(880, 26, 376, 668, GOLD);
    text('GEAR ROOM', 902, 66, 30, INK, 'left', 800);
    list.forEach((p, i) => {
      const y = 108 + i * 34;
      if (i === sel) { ctx.fillStyle = 'rgba(224,189,108,0.24)'; ctx.beginPath(); ctx.roundRect(894, y - 15, 348, 31, 7); ctx.fill(); }
      text(p.name, 908, y + 1, 18, i === sel ? INK : DIM, 'left', i === sel ? 700 : 500);
    });
    const p = list[sel];
    text('THE LIMIT', 902, 472, 14, GOLD);
    text(p.rule, 902, 496, 16, INK);
    text('ON THIS MODEL', 902, 534, 14, GOLD);
    p.have.forEach((s, i) => text(s, 902, 558 + i * 24, 16, INK));
    text('▲ ▼ part    ◀ ▶ or drag: turn', 902, 640, 15, DIM);
    text('L: ' + ({ full: 'take the jersey off', under: 'show the skeleton', skeleton: 'dress the goalie' })[layer] + '    Q: menu', 902, 666, 15, DIM);
  }

  globalThis.BlueUI = {
    init(c) { ctx = c; }, text, panel, menu, menuClick, menuHover, rows, change, hud, cursor, demoTag, pause, results, gear, parts,
  };
})();
