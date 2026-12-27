// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
'use strict';
// How the computer's skaters think. Ten times a second each bench reads the play and gives every
// skater a job (breakout, rush lane, cycle, power-play shape, forecheck, gap, coverage, box).
// Each skater then acts on what his own head has seen: he passes only to somebody he has looked
// at, and an opponent he has not noticed is not in his plans. Difficulty changes how fast and how
// well he reads the play, never how fast he skates or how the puck behaves.
(function (F) {
  const { M, tune } = F, K = F.RINK, H = Math.hypot;

  // Every rule below is written for a team shooting to the right: X grows towards the other net,
  // S is positive on the skater's left. These turn rink places into that view and back.
  const fr = (W, t) => { const d = W.dir(t); return { d, X: x => x * d, S: z => -z * d, x: X => X * d, z: S => -S * d }; };
  F.frameOf = fr;
  /** 0 beginner to 1 professional: how well this team's computer skaters read the play. */
  const wit = (W, t) => M.sat(0.34 + 0.22 * (W.level ? W.level(t) : tune.difficulty));

  // ---- reading the play ----------------------------------------------------------------------
  /** Where a loose puck will be, every tenth of a second for the next three. */
  function path(k) {
    const out = []; let { x, z, vx, vz, y, vy } = k;
    for (let i = 0; i <= 30; i++) {
      out.push([x, z, y]);
      const v = H(vx, vz), f = v > 0 ? Math.max(0, v - tune.iceFriction * 0.1) / v : 0;
      vx *= f; vz *= f; x += vx * 0.1; z += vz * 0.1; vy -= 0.981; y = Math.max(0, y + vy * 0.1); if (y === 0) vy = 0;
      const b = K.boards(x, z);
      if (b.d < 0.05) { x += b.nx * (0.05 - b.d); z += b.nz * (0.05 - b.d); const vn = vx * b.nx + vz * b.nz; if (vn < 0) { const e = 1 + tune.boardBounce / (1 - vn / 28); vx -= e * vn * b.nx; vz -= e * vn * b.nz; vx *= 0.94; vz *= 0.94; } }
      for (const s of [-1, 1]) if ((x - s * K.GOAL) * s > 0 && (x - s * K.GOAL) * s < K.NET_D && Math.abs(z) < 0.85) { vx *= 0.1; vz *= 0.1; }
    }
    return out;
  }
  /** Seconds this skater needs to get his stick to a spot. */
  function reachTime(p, x, z) {
    const dx = x - p.x, dz = z - p.z, l = H(dx, dz), d = l - 1.2;
    if (d <= 0) return p.down ? 1.2 : 0;
    const vt = tune.topSpeed * (0.9 + 0.2 * p.a.speed) * 0.95, a = 4.6;
    let v = (p.vx * dx + p.vz * dz) / l, t = p.down ? 1.4 : 0, rest = d;
    if (v < 0) { t += -v / 8; rest += v * v / 16; v = 0; }
    const run = (vt * vt - v * v) / (2 * a);
    return run >= rest ? t + (Math.sqrt(v * v + 2 * a * rest) - v) / a : t + (vt - v) / a + (rest - run) / vt;
  }
  F.reachTime = reachTime;
  function meetPuck(p, way) {
    for (let i = 0; i < way.length; i++) if (way[i][2] < 0.5 && reachTime(p, way[i][0], way[i][1]) <= i * 0.1 + 0.02) return { t: i * 0.1, x: way[i][0], z: way[i][1] };
    const e = way[way.length - 1]; return { t: 3 + reachTime(p, e[0], e[1]) * 0.5, x: e[0], z: e[1] };
  }

  /** Hand out spots so that the whole group skates the least; ties go to who was there already. */
  function fill(W, men, spots) {
    const n = Math.min(men.length, spots.length);
    if (!n) return;
    let best = null, bc = 1e9; const used = new Array(spots.length).fill(false), pick = [];
    const go = (i, c) => {
      if (c >= bc) return;
      if (i === men.length || pick.filter(q => q >= 0).length === n && i >= men.length) { bc = c; best = pick.slice(); return; }
      for (let j = 0; j < spots.length; j++) if (!used[j]) {
        const s = spots[j], m = men[i], cost = H(s.x - m.x, s.z - m.z) * (s.w || 1) + (m.job && m.job.kind === s.kind ? -1.8 : 0) + (s.like && !s.like.includes(m.slot) ? 3 : 0);
        used[j] = true; pick[i] = j; go(i + 1, c + cost + 2); used[j] = false;
      }
      if (men.length > spots.length) { pick[i] = -1; go(i + 1, c + 30); }
      pick.length = i;
    };
    go(0, 0);
    men.forEach((m, i) => { const s = best && best[i] >= 0 ? spots[best[i]] : null; if (s) m.job = s; });
  }

  // ---- the bench's plan: with the puck ----------------------------------------------------------
  function attack(W, t, us, c) {
    const f = fr(W, t), k = W.puck, px = f.X(k.x), ps = f.S(k.z), side = Math.sign(ps) || 1, adv = W.rules.advantage(t);
    const men = us.filter(p => p !== c), D = men.filter(p => p.slot === 'LD' || p.slot === 'RD'), Fw = men.filter(p => !D.includes(p));
    const sp = (X, S, kind, o) => Object.assign({ x: f.x(X), z: f.z(S), vx: 0, vz: 0, urg: 0.5, kind }, o);
    const zone = W.rules.inZone[t] || px > K.BLUE_IN, extra = us.length >= 6;
    if (zone) {
      const sway = Math.sin(W.t * 0.55 + t) * 0.9;
      if (adv > 0 || extra) {                                              // the umbrella
        const top = sp(9.8, side * 1.0 + sway, 'top'), half1 = sp(18.6, 8.6, 'halfL'), half2 = sp(18.6, -8.6, 'halfR'), bump = sp(19.4 + sway, -side * 1.0, 'bumper'), net = sp(24.75, -side * 0.45, 'net', { screen: true }), low = sp(26.0, side * 6.5, 'low');
        const list = [top, half1, half2, net, bump, low].filter(q => !c || H(q.x - c.x, q.z - c.z) > 4.2);
        fill(W, men, list.slice(0, men.length));
        return;
      }
      let front = [], back = [];
      if (px > 21.5) { front = [sp(24.9, -side * 1.15, 'net', { screen: true }), sp(19.4 + sway, side * 1.8, 'slot'), sp(22.6, side * 9.6, 'support')]; back = [sp(11.2, side * 8.4, 'pointS'), sp(9.4, -side * 3.2, 'pointW')]; }
      else if (px > 14.5) { front = [sp(24.8, -side * 0.8, 'net', { screen: true }), sp(20.6, -side * 3.4 + sway, 'slot'), sp(25.4, side * 7.4, 'low')]; back = [sp(9.6, side * 5.2, 'pointS'), sp(10.4, -side * 5.6, 'pointW')]; }
      else { front = [sp(24.75, side * 0.45, 'net', { screen: true }), sp(21.0, -side * 5.6 + sway, 'slot'), sp(19.6, side * 9.4, 'low')]; back = [sp(9.3, -side * 5.4, 'pointW'), sp(9.3, side * 5.4, 'pointS')]; }
      if (us.length <= 3) { front = [sp(23.0, -side * 4.2 + sway, 'slot'), sp(15.5, -side * 1.0, 'high')]; back = [sp(13.5, -side * 2.0, 'high'), sp(23, -side * 4.2, 'slot')]; }
      if (c && (c.slot === 'LD' || c.slot === 'RD') && px > 13) back.unshift(sp(10.2, side * 6, 'cover'));   // a forward minds the point
      const need = Fw.length; const mix = need > front.length ? front.concat(back) : front;
      fill(W, Fw, mix); fill(W, D, back.filter(q => !Fw.some(p => p.job === q)));
      if (c && (c.slot === 'LD' || c.slot === 'RD') && D.length < 2 && Fw.length > 2) { const high = Fw.slice().sort((a, b) => f.X(a.x) - f.X(b.x))[0]; high.job = back.find(q => !D.some(p => p.job === q)) || high.job; }
      return;
    }
    const speed = c ? Math.max(0, (c.vx * f.d)) : 2, line = K.BLUE - 0.45;   // nobody over the line before the puck
    const cap = X => Math.min(X, px > line - 0.6 ? px - 0.2 : line);
    if (px > -9.5) {                                                        // the rush: fill three lanes, a defenceman trails
      const lanes = [7.8, 0, -7.8], mine = lanes.reduce((b, s) => (Math.abs(s - ps) < Math.abs(b - ps) ? s : b), 0), rest = lanes.filter(s => s !== mine);
      const spots = rest.map(s => sp(cap(px + (Math.abs(s) > 1 ? 2.6 : 0.8)), s, 'lane' + s, { vx: f.d * speed * 0.9, urg: 0.8 }));
      if (extra) spots.push(sp(cap(px - 1.5), -ps * 0.4, 'laneX', { vx: f.d * speed * 0.8 }));
      fill(W, Fw, spots.concat(Fw.length > spots.length ? [sp(px - 6, 0, 'trail', { vx: f.d * speed * 0.8 })] : []));
      fill(W, D, [sp(Math.min(px - 5.5, 6.8), -side * 2.4, 'trail', { vx: f.d * speed * 0.8 }), sp(Math.min(px - 9, 4), side * 2.4, 'last', { vx: f.d * speed * 0.7 })]);
      return;
    }
    // coming out of our own end
    const isD = c && (c.slot === 'LD' || c.slot === 'RD');
    const front = isD || px < -21.5
      ? [sp(-17.6, side * 11.0, 'wall'), sp(-19.6 + 2 * Math.sin(W.t * 0.8), side * 2.4, 'swing', { vx: f.d * 2, like: ['C'] }), sp(cap(-6.5), -side * 5.6, 'stretch')]
      : [sp(px + 0.8, ps - side * 6.6, 'support', { vx: f.d * speed, like: ['C'] }), sp(cap(px + 10), -side * 4.4, 'stretch', { vx: f.d * speed * 0.6 }), sp(px + 5, side * 10.6, 'wall', { vx: f.d * speed * 0.6 })];
    fill(W, Fw, front.concat(Fw.length > 3 ? [sp(cap(2), 0, 'stretch2')] : []));
    fill(W, D, [sp(Math.max(-26.0, px - 4.5), -side * 4.6, 'partner'), sp(Math.max(-24.6, px - 6), side * 2.6, 'net2')]);
  }

  /** Slide each open man a stride or two to where the puck can actually get to him. */
  function getOpen(W, t, us, c) {
    if (!c || W.puck.owner !== c) return;
    for (const p of us) {
      const j = p.job; if (!j || p === c || /net|gap|last|tag/.test(j.kind)) continue;
      let bx = j.x, bz = j.z, bv = -9;
      for (const [ox, oz] of [[0, 0], [2.4, 0], [-2.4, 0], [0, 2.4], [0, -2.4], [1.8, 2.6], [-1.8, -2.6], [1.8, -2.6], [-1.8, 2.6]]) {
        const [x, z] = K.inside(j.x + ox, j.z + oz, 1.0), X = x * W.dir(t);
        if (W.rules.inZone[t] ? X < K.BLUE_IN + 0.4 : X > K.BLUE - 0.35 && j.x * W.dir(t) <= K.BLUE - 0.35) continue;
        const L = H(x - W.puck.x, z - W.puck.z); let near = 6;
        for (const o of W.skaters) if (o.team !== t && !o.down) near = Math.min(near, H(o.x - x, o.z - z));
        const v = through(W, c, p, x, z, F.passSpeedFor(L), false, true) + 0.05 * near - 0.045 * H(ox, oz) + (p.openAt && H(p.openAt[0] - x, p.openAt[1] - z) < 1.2 ? 0.10 : 0);
        if (v > bv) { bv = v; bx = x; bz = z; }
      }
      p.openAt = [bx, bz]; p.job = Object.assign({}, j, { x: bx, z: bz });
    }
  }

  // ---- and without it ---------------------------------------------------------------------------
  function defend(W, t, us, foe, c) {
    const f = fr(W, t), k = W.puck, px = f.X(c ? c.x : k.x), ps = f.S(c ? c.z : k.z), side = Math.sign(ps) || 1, adv = W.rules.advantage(t);
    const sp = (X, S, kind, o) => Object.assign({ x: f.x(X), z: f.z(S), vx: 0, vz: 0, urg: 0.6, kind, watch: true }, o);
    const D = us.filter(p => p.slot === 'LD' || p.slot === 'RD'), Fw = us.filter(p => !D.includes(p));
    const cvx = c ? f.X(c.vx) : 0, late = W.rules.period >= 3 && W.rules.clock < 240 && W.rules.score[t] < W.rules.score[1 - t], press = F.TEAMS[W.club[t]].press + (late ? 0.35 : 0) - (adv < 0 ? 0.5 : 0);
    const carrierSpot = (o) => ({ x: c ? c.x : k.x, z: c ? c.z : k.z, vx: c ? c.vx : 0, vz: c ? c.vz : 0, urg: 1, kind: 'press', press: true, watch: true, ...o });
    const goalside = (q, r) => { const gx = -K.GOAL, X = f.X(q.x), S = f.S(q.z), l = H(gx - X, S) || 1; return [X + (gx - X) / l * r, S - S / l * r]; };
    if (px > 7.2) {                                                         // forecheck
      const order = Fw.slice().sort((a, b) => H(a.x - k.x, a.z - k.z) - H(b.x - k.x, b.z - k.z)), hold = press < 0.25 || px < 13 && press < 0.5;
      order.forEach((p, i) => {
        if (i === 0) p.job = hold ? sp(Math.max(9, px - 6), ps * 0.4, 'contain') : carrierSpot({ inside: 1 });
        else if (i === 1) p.job = press > 0.68 ? sp(px - 2.5, side * 6.5, 'press2', { urg: 0.85 }) : sp(Math.max(8.5, px - 8.5), side * 8.4, 'boards');
        else p.job = sp(Math.max(7.5, px - 11), -side * 2.2, 'high');
      });
      const back = M.clamp(px - 17, -3, 6.4);
      fill(W, D, [sp(back, side * 4.6, 'gapS'), sp(back - 1.6, -side * 3.4, 'gapW')]);
      return;
    }
    if (px > -K.BLUE - 0.8) {                                               // the neutral zone: keep a gap, pick up the lanes
      const gap = 3.0 + 0.32 * Math.max(0, -cvx), order = D.concat(D.length < 2 ? Fw.slice().sort((a, b) => f.X(a.x) - f.X(b.x)).slice(0, 2 - D.length) : []);
      fill(W, order, [sp(Math.max(-22, px - gap), ps * 0.80 - side * 0.5, 'gap', { vx: f.d * cvx, urg: 0.9, gap: true }), sp(Math.max(-23, px - gap - 1.6), -side * 2.6, 'gapW', { vx: f.d * cvx, urg: 0.85, gap: true })]);
      const rest = Fw.filter(p => !order.includes(p)).sort((a, b) => H(a.x - k.x, a.z - k.z) - H(b.x - k.x, b.z - k.z));
      const men = foe.filter(q => q !== c).sort((a, b) => f.X(a.x) - f.X(b.x));
      rest.forEach((p, i) => {
        if (i === 0 && c) { p.job = carrierSpot({ inside: 1 }); return; }
        const q = men[i - 1];
        if (!q) { p.job = sp(px - 4, 0, 'middle', { vx: f.d * cvx }); return; }
        const [X, S] = goalside(q, 1.6); p.job = sp(X, S, 'back' + q.key, { vx: q.vx, vz: q.vz, urg: 1, mark: q });
      });
      return;
    }
    if (us.length < foe.length || adv < 0) return box(W, t, us, foe, c, f, sp, carrierSpot, px, ps, side);
    // our own end: one man on the puck, everyone else between his man and the net
    const free = us.slice(), take = p => free.splice(free.indexOf(p), 1);
    if (c || !k.held) {
      const near = free.map(p => { const [X, S] = [f.X(p.x), f.S(p.z)], gs = X < px + 0.4 ? 0 : 1.6; return { p, v: reachTime(p, c ? c.x : k.x, c ? c.z : k.z) * 3 + gs + ((px > -14.5) === (p.slot === 'LD' || p.slot === 'RD') ? 1.4 : 0) - (p.job && p.job.press ? 1.0 : 0) + Math.abs(S - ps) * 0.02 }; }).sort((a, b) => a.v - b.v)[0];
      if (near) { near.p.job = carrierSpot({ inside: 1, zone: true }); take(near.p); }
    }
    const threat = q => H(f.X(q.x) + K.GOAL, q.z) - (f.X(q.x) < -22 ? 1.5 : 0);
    for (const q of foe.filter(q => q !== c && !q.down).sort((a, b) => threat(a) - threat(b))) {
      if (!free.length) break;
      const X = f.X(q.x), low = X < -19.5, best = free.map(p => { const d = p.slot === 'LD' || p.slot === 'RD'; return { p, v: H(p.x - q.x, p.z - q.z) + (low !== d && p.slot !== 'C' ? 4.5 : 0) + (p.job && p.job.mark === q ? -2.5 : 0) }; }).sort((a, b) => a.v - b.v)[0].p;
      const dist = H(X + K.GOAL, f.S(q.z)), far = X > -16.5, [gx, gs] = goalside(q, far ? M.clamp(dist * 0.42, 1.5, 6.2) : dist < 3 ? 0.55 : 0.95);
      best.job = sp(Math.max(-26.3, gx), gs, 'mark', { vx: q.vx * (far ? 0.4 : 0.9), vz: q.vz * (far ? 0.4 : 0.9), mark: q, urg: 0.85, lane: true });
      take(best);
    }
    for (const p of free) p.job = sp(-25.0, side * 0.9, 'front', { urg: 0.8 });
  }

  /** Killing a penalty: a box that leans towards the puck, and only one man chases. */
  function box(W, t, us, foe, c, f, sp, carrierSpot, px, ps, side) {
    const n = us.length, lean = M.clamp(ps * 0.30, -2.6, 2.6), deep = M.clamp((px + 17) * 0.35, -2.4, 2.4);
    const spots = n >= 4 ? [sp(-16.6 + deep, 3.7 + lean, 'boxHL'), sp(-16.6 + deep, -3.7 + lean, 'boxHR'), sp(-23.6 + deep * 0.4, 2.7 + lean * 0.8, 'boxLL', { like: ['LD', 'RD'] }), sp(-23.6 + deep * 0.4, -2.7 + lean * 0.8, 'boxLR', { like: ['LD', 'RD'] })]
      : [sp(-17.0 + deep, lean, 'triH'), sp(-23.4, 2.5 + lean * 0.7, 'triL', { like: ['LD', 'RD'] }), sp(-23.4, -2.5 + lean * 0.7, 'triR', { like: ['LD', 'RD'] })];
    if (n > 4) spots.push(sp(-20, lean, 'boxM'));
    fill(W, us, spots);
    const near = us.slice().sort((a, b) => reachTime(a, c ? c.x : W.puck.x, c ? c.z : W.puck.z) - reachTime(b, c ? c.x : W.puck.x, c ? c.z : W.puck.z))[0];
    const d = near && H(near.x - W.puck.x, near.z - W.puck.z);
    if (near && (d < 4.6 || !c && d < 8)) near.job = carrierSpot({ inside: 1, zone: true });
  }

  /** Ten times a second: who will get a loose puck, whose play it is, and everybody's job. */
  F.readPlay = function (W) {
    const k = W.puck, A = W.ai, on = [0, 1].map(t => W.skaters.filter(p => p.team === t && !p.leaving && !p.entering));
    A.way = k.owner || k.held || k.hand ? null : path(k);
    for (const p of W.skaters) p.meet = A.way ? meetPuck(p, A.way) : null;
    A.first = on.map(l => (A.way ? l.slice().sort((a, b) => a.meet.t - b.meet.t)[0] || null : null));
    if (k.owner) A.poss = k.owner.team; else if (k.held) A.poss = k.held.team;
    else if (A.first[0] && A.first[1]) {
      const d = A.first[0].meet.t - A.first[1].meet.t;
      if (k.pass && k.free < 1.6 && !k.shot) A.poss = d > 0.35 ? 1 : d < -0.35 ? 0 : k.pass.by.team; else if (Math.abs(d) > 0.12) A.poss = d < 0 ? 0 : 1;
    }
    A.since = A.poss === A.was ? A.since + 0.1 : 0; A.was = A.poss;
    for (const p of W.skaters) if (!p.leaving) p.guard = null;
    for (let t = 0; t < 2; t++) {
      const c = k.owner || A.first[A.poss] || null, us = on[t].filter(p => !p.down || p.down.t > p.down.stay), foe = on[1 - t];
      if (A.poss === t) { attack(W, t, us, c && c.team === t ? c : null); getOpen(W, t, us, k.owner && k.owner.team === t ? k.owner : null); } else defend(W, t, us, foe, c && c.team !== t ? c : null);
      // a loose puck: the nearest goes for it, and the next one covers for him
      if (A.way && A.first[t]) { const p = A.first[t], q = p.meet; p.job = { x: q.x, z: q.z, vx: 0, vz: 0, urg: 1, kind: 'loose', loose: true }; }
      // coming back over the line on a delayed offside
      if (W.rules.offside && W.rules.offside.team === t) { const f = fr(W, t); for (const p of us) if (f.X(p.x) > K.BLUE - 0.6) p.job = { x: f.x(K.BLUE - 1.6), z: p.z, vx: 0, vz: 0, urg: 1, kind: 'tag' }; }
    }
  };

  // ---- getting there ---------------------------------------------------------------------------
  /** Round the net instead of through it. */
  function round(p, x, z) {
    for (const s of [-1, 1]) {
      const a = (p.x - s * K.GOAL) * s, b = (x - s * K.GOAL) * s;
      if (Math.max(a, b) < -0.4 || Math.min(a, b) > K.NET_D + 0.5) continue;
      for (let i = 1; i < 8; i++) {
        const q = i / 8, e = a + (b - a) * q, w = p.z + (z - p.z) * q;
        if (e > -0.45 && e < K.NET_D + 0.42 && Math.abs(w) < K.POST + 0.42) {
          const sg = Math.abs(p.z) > 0.6 ? Math.sign(p.z) : Math.sign(z || p.z || 1), deep = a > K.NET_D * 0.6;
          if (Math.abs(p.z) > K.POST + 0.35 && !deep) return [s * (K.GOAL + (b > a ? K.NET_D + 0.7 : -0.7)), sg * (K.POST + 0.75)];
          return [s * (K.GOAL + (deep ? K.NET_D + 0.75 : -0.8)), sg * (K.POST + 0.8)];
        }
      }
    }
    return [x, z];
  }
  function go(W, p, x, z, vx, vz, urg) {
    [x, z] = K.inside(x, z, 0.55);
    [x, z] = round(p, x, z);
    const dx = x - p.x, dz = z - p.z, d = H(dx, dz), top = tune.topSpeed;
    let wx = vx + dx * 1.9, wz = vz + dz * 1.9;
    for (const q of W.skaters) if (q !== p && q.team === p.team) { // give team-mates room
      const ex = p.x - q.x, ez = p.z - q.z, e = H(ex, ez);
      if (e < 2.2 && e > 0.01) { const s = (2.2 - e) * 1.7 / e; wx += ex * s; wz += ez * s; }
    }
    for (const g of W.goalies) if (g && !g.pulled) { // and stay off the goalies
      const ex = p.x + p.vx * 0.22 - g.x, ez = p.z + p.vz * 0.22 - g.z, e = H(ex, ez), r = p.team === g.team ? 1.2 : 1.75;
      if (e < r && e > 0.01) { const s = (r - e) * 7 / e; wx += ex * s; wz += ez * s; }
    }
    const l = H(wx, wz), cap = urg > 0.75 ? top : top * M.lerp(0.55, 0.85, M.sat(d / 9 + urg * 0.4)), m = Math.min(1, Math.min(l, cap) / (top * (urg > 0.75 && d > 3 ? 1 : tune.cruise)));
    p.wish.x = l > 0.01 ? wx / l * m : 0; p.wish.z = l > 0.01 ? wz / l * m : 0;
    p.wish.hustle = urg > 0.75 && (d > 2.5 || H(vx, vz) > 5) && p.legs > 0.06;
    p.wish.brake = d < 0.9 && l < 1.6 && H(p.vx, p.vz) > 2;
    if (d < 0.35 && H(vx, vz) < 0.5) { p.wish.x *= 0.4; p.wish.z *= 0.4; p.wish.brake = true; }
  }
  F.goTo = go;

  // ---- worth of things ------------------------------------------------------------------------------
  /** Chance of scoring from here: distance, angle, how much net the goalie leaves, bodies in the way. */
  F.chance = function (W, t, x, z, o = {}) {
    const d = W.dir(t), gx = K.GOAL * d, dx = gx - x, dist = H(dx, z), g = W.goalies[1 - t];
    if (dx * d < 0.25) return { v: 0, aim: { z: 0, y: 0.1 } };
    const ang = Math.atan2(Math.abs(z), dx * d) * 180 / Math.PI;
    let v = 0.30 * Math.exp(-dist / 5.6) * (1 - 0.78 * Math.pow(ang / 90, 1.5));
    let left = 1, right = 1, high = 0.35;
    if (g && !g.pulled) {                                                    // how far past his shoulders each post is, seen from the puck
      const r = (g.x - x) * d, q = r > 0.4 ? z + (g.z - z) * (dx * d) / r : g.z, wide = 0.54 * (dx * d) / Math.max(0.6, r);
      left = Math.max(0, q - wide + K.POST); right = Math.max(0, K.POST - q - wide);
      high = g.s[1] < 0.58 ? 0.85 : 0.38;
      v *= 0.60 + 1.35 * Math.max(left, right) + (g.s[1] < 0.58 && dist < 7 ? 0.35 : 0) + (g.screen > 0.5 ? 0.35 : 0);
    } else v = Math.max(v, 0.82 * Math.exp(-dist / 60));
    let block = 0;
    for (const p of W.skaters) if (p.team !== t && !p.down) { const s = M.segDist(p.x, p.z, x, z, gx, 0); if (s.t > 0.04 && s.t < 0.95 && s.d < 0.75) block += (0.75 - s.d) * 1.1; }
    v *= Math.max(0.12, 1 - block);
    if (o.quick) v *= 1.35;
    const s = left > right ? -1 : right > left ? 1 : W.rand() < 0.5 ? -1 : 1;
    return { v, aim: { z: g && !g.pulled ? s * K.POST * M.clamp(0.72 + W.rand.range(-0.05, 0.20), 0.6, 0.94) : W.rand.range(-0.5, 0.5), y: W.rand() < high ? W.rand.range(0.72, 1.06) : dist > 11 ? W.rand.range(0.02, 0.35) : W.rand.range(0.02, 0.45) }, dist, ang, block };
  };
  /** What holding the puck at a spot is worth, in goals. */
  const worth = (X, S) => (X > 7.9 ? 0.026 + 0.055 * Math.exp(-H(X - 23, S * 0.8) / 7) : X > -7.6 ? 0.010 + 0.0011 * (X + 7.6) : 0.004 - 0.0008 * Math.max(0, -X - 7.6) * (Math.abs(S) < 5 ? 1.3 : 0.6));

  /** Will a pass get through the sticks he knows about? */
  function through(W, p, q, tx, tz, v, saucer, all) {
    const k = W.puck, L = H(tx - k.x, tz - k.z);
    let ok = 1;
    for (const o of W.skaters) {
      if (o.team === p.team || o.down) continue;
      if (!all && F.lastSaw(p, o, W) > 1.4) continue;            // he does not know that man is there
      const s = M.segDist(o.x + o.vx * 0.15, o.z + o.vz * 0.15, k.x, k.z, tx, tz), when = s.t * L / v;
      const reach = (saucer && s.t > 0.12 && s.t < 0.75 ? 0.75 : 1.5) + 1.7 * Math.min(0.9, when); // his stick, and the step he has time for
      if (s.t < 0.02) continue;
      ok *= 1 - 0.95 * M.sat((reach - s.d) / 1.05);
    }
    for (const g of [W.goalies[1 - p.team]]) if (g && M.segDist(g.x, g.z, k.x, k.z, tx, tz).d < 0.9) ok *= 0.25;
    for (const s of [-1, 1]) for (let i = 1; i < 6; i++) { const x = k.x + (tx - k.x) * i / 6, z = k.z + (tz - k.z) * i / 6, e = (x - s * K.GOAL) * s; if (e > -0.1 && e < K.NET_D && Math.abs(z) < K.POST + 0.1) return 0; }
    return ok * (L < 2.2 ? 0.5 : 1) * (1 - 0.35 * M.sat((L - 14) / 16));
  }

  // ---- with the puck -------------------------------------------------------------------------------------
  function carry(W, p, dt) {
    const t = p.team, f = fr(W, t), k = W.puck, w = wit(W, t), X = f.X(p.x), S = f.S(p.z), a = p.a, held = W.t - p.gotAt;
    const near = F.pressure(W, p), fx = Math.sin(p.h), fz = Math.cos(p.h);
    p.face = null; p.guard = null;
    if (p.act && p.act.k === 'shot') {                                       // loaded: let it go when it is time
      const s = p.act;
      p.head.up = false;
      if (s.phase === 'load' && s.kind !== 'one' && W.t >= p.fireAt) { const c = F.chance(W, t, k.x, k.z); if (s.kind !== 'slap') s.aim = c.aim; F.fireShot(W, p, s.load / (s.kind === 'slap' ? 0.8 : 0.5)); }
      p.wish.x *= 0.7; p.wish.z *= 0.7; p.wish.hustle = false;
      p.head.tx = s.net * K.GOAL; p.head.tz = s.aim.z; p.head.ty = 0.7;
      return;
    }
    // his head: up to read the ice, down at the puck when somebody is on him
    p.scan = (p.scan || 0) - dt;
    if (p.scan <= 0) { p.scanUp = !p.scanUp; p.scan = p.scanUp ? 0.45 + 0.7 * a.sense * (0.6 + w) : 0.22 + 0.30 * (1 - a.hands) * (1.3 - w); if (p.scanUp) p.scanAt = pickLook(W, p, f, near); }
    p.head.up = p.scanUp && near.d < 5; const s = p.scanUp ? p.scanAt : null, at = !s ? [k.x + fx * 1.6, k.z + fz * 1.6, 0] : Array.isArray(s) ? s : [s.x, s.z, 1.2]; // a spot, or a man he was already watching
    p.head.tx = at[0]; p.head.tz = at[1]; p.head.ty = at[2];
    // protect it from the nearest man
    if (near.q && near.d < 2.1) { const [ps, pf] = F.toBody(p, near.q.x, near.q.z); p.protect = M.damp(p.protect, Math.abs(ps) > 0.25 || pf < 0.4 ? (ps > 0 ? -1 : 0.9) * M.sat((2.1 - near.d) / 0.9) : 0, 10, dt); } else p.protect = M.damp(p.protect, 0, 8, dt);

    if (W.t < (p.thinkAt || 0)) return steer(W, p, f, dt);
    p.thinkAt = W.t + 0.10 + 0.09 * (1 - w);
    const c = F.chance(W, t, k.x, k.z), g = W.goalies[1 - t], hot = near.d < 1.7, inZone = X > K.BLUE_IN - 0.4, held2 = held > (hot ? 0.10 : 0.22) + 0.25 * (1 - w);
    const noise = () => 1 + W.rand.norm() * (0.32 - 0.24 * w), left = W.rules.clock / W.rules.rate, sh = W.rules.advantage(t) < 0;
    // shoot
    const zoneT = W.ai.poss === t ? W.ai.since : 0;
    let uShot = c.v * (0.9 + 0.35 * a.shot + 0.2 * a.acc) * noise() * (hot ? 1.1 : 1) + (inZone && c.dist < 19.5 && c.block < 0.45 ? (c.dist < 13 ? 0.011 : 0.007) + 0.0017 * Math.min(14, zoneT) : 0);
    if (held < 0.30 && c.v < 0.08) uShot *= 0.35;                            // settle it first unless it is a tap-in
    if (left < 2.2 && X > 0) uShot += 0.2;
    if (!g && X > (sh ? -20 : 0.4) && c.block < 0.35) uShot += 0.25;
    if (!inZone && g) uShot = -1;                                            // never the length of the ice at a goalie
    if (g && (X > 25.4 || X > 21 && Math.abs(S) > (26.2 - X) * 2.3)) uShot = Math.min(uShot, 0.004); // no angle left
    // pass
    let best = null, bu = -1;
    const own = X < -K.BLUE;
    if (held2) for (const q of W.skaters) {
      if (q.team !== t || q === p || q.down || q.leaving || q.entering || q.stagger > 0.1) continue;
      const ago = F.lastSaw(p, q, W); if (ago > 0.35 + 0.8 * a.sense) continue; // never to somebody he has not looked at
      const qx = f.X(q.x); if (X < K.BLUE_IN && !W.rules.inZone[t] && qx + f.X(q.vx) * 0.3 > K.BLUE_IN) continue;
      if (inZone && qx < K.BLUE + 0.3) continue;
      const v = F.passSpeedFor(H(q.x - k.x, q.z - k.z)), L = F.lead(W, p, q, v);
      const flat = through(W, p, q, L.x, L.z, v, false), lift = through(W, p, q, L.x, L.z, v, true) * 0.82, sau = lift > flat + 0.12, ok = Math.max(flat, lift) * (0.80 + 0.18 * a.pass) * (Math.abs(M.wrap(Math.atan2(L.x - p.x, L.z - p.z) - p.h)) > 2.2 ? 0.7 : 1);
      const LX = f.X(L.x), LS = f.S(L.z);
      if (!W.rules.inZone[t] && LX > K.BLUE_IN - 0.3) continue;              // he would be over the line before the puck
      const qn = F.pressure(W, q).d, cq = F.chance(W, t, L.x, L.z, { quick: true });
      let u = ok * (worth(LX, LS) + 0.72 * cq.v + 0.0010 * Math.min(6, qn)) - (1 - ok) * (own ? 0.045 + (LX < -20 && Math.abs(LS) < 6 ? 0.05 : 0) : 0.014) - (X < 0 && LX > 3 && !sh ? (1 - ok) * 0.04 : 0);
      if (p.lastPass === q.key && W.t - p.lastPassT < 2.5) u *= 0.75;
      u *= noise();
      if (u > bu) { bu = u; best = { q, sau, ok }; }
    }
    // carry on
    const open = lane(W, p, f, w), keep = hot ? 0.62 + 0.3 * a.hands : near.d < 3.5 ? 0.88 : 0.97;
    let uCarry = keep * (worth(X + 4 * open.free * Math.cos(open.a), S) + (inZone ? 0.62 * c.v : 0.006 * open.free)) - (1 - keep) * (own ? 0.05 : 0.012);
    if (held > 3.2 && hot) uCarry *= 0.6;
    // dump it in, or get it out
    let uDump = -1;
    const wall = open.free < 0.35 && near.d < 4;
    if (X > 0.6 && X < 8.2 && wall && !W.rules.inZone[t]) uDump = 0.0155 * noise();
    if (own && hot && held > 0.35) uDump = (sh ? 0.012 : 0.0015) + 0.004 * M.sat(held - 0.6);
    if (sh && own && held2 && near.d < 5) uDump = 0.013;
    if (p.shiftOver && X > 0.6 && !inZone && near.d < 6) uDump = 0.02;
    const top = Math.max(uShot, bu, uCarry, uDump);
    p.plan = open;
    if (top === uShot && uShot > 0 && !p.act) {
      const slap = (p.slot === 'LD' || p.slot === 'RD' || c.dist > 12) && near.d > 3.6 && c.dist < 21 && W.rand() < 0.6, kind = slap ? 'slap' : near.d < 1.5 || c.dist < 4 ? 'snap' : 'wrist';
      if (F.startShot(W, p, kind, c.aim)) p.fireAt = W.t + (slap ? 0.46 + W.rand.range(0, 0.2) : kind === 'snap' ? 0.06 : 0.18 + W.rand.range(0, 0.22));
      return;
    }
    if (top === bu && best && !p.act) {
      if (F.startPass(W, p, { to: best.q, saucer: best.sau })) { p.lastPass = best.q.key; p.lastPassT = W.t; p.head.tx = best.q.x; p.head.tz = best.q.z; p.head.ty = 0.3; p.head.up = false; }
      return;
    }
    if (top === uDump && uDump > 0 && !p.act) {
      const side = Math.sign(S) || 1;
      if (X > 0.6) F.dump(W, p, f.x(29.2), f.z(W.rand() < 0.65 ? side * 7.5 : -side * 7.5), 19, W.rand() < 0.4 ? 2.4 : 0);
      else if (sh) F.dump(W, p, f.x(26), f.z(side * 8), 25, 2.2);
      else F.dump(W, p, f.x(Math.min(6, X + 22)), f.z(side * 12.2), Math.sqrt(2 * tune.iceFriction * (9 - X)) + 1.2, 2.4 + W.rand()); // chipped out, dying before the far end
      return;
    }
    steer(W, p, f, dt);
  }

  /** What a carrier with his head up looks at: the best option or the worst threat. */
  function pickLook(W, p, f, near) {
    const opts = [];
    for (const q of W.skaters) {
      if (q === p || q.down) continue;
      const ago = Math.min(4, F.lastSaw(p, q, W)), d = H(q.x - p.x, q.z - p.z);
      if (q.team === p.team) opts.push([ago * 0.7 + 1.5 * M.sat(1 - d / 25) + (f.X(q.x) > f.X(p.x) ? 0.7 : 0), q.x + q.vx * 0.3, q.z + q.vz * 0.3, 1.2]);
      else if (d < 9) opts.push([ago * 0.8 + 2.2 * M.sat(1 - d / 9), q.x, q.z, 1.2]);
    }
    if (f.X(p.x) > 10) opts.push([1.6 + W.rand(), f.x(K.GOAL), 0, 0.6]);
    opts.sort((a, b) => b[0] - a[0]);
    const o = opts[0]; return o ? [o[1], o[2], o[3]] : [f.x(K.GOAL), 0, 0.5];
  }

  /** The best way to skate it: straight at the goal unless somebody he knows of is in the way. */
  function lane(W, p, f, w) {
    const X = f.X(p.x), S = f.S(p.z), sp = Math.max(4, H(p.vx, p.vz)), out = { a: 0, free: 1, u: -9 };
    const vh = H(p.vx, p.vz) > 1 ? Math.atan2(f.S(p.vz), f.X(p.vx)) : null, goal = X < 7 ? Math.atan2(M.clamp(S, -9, 9) * 0.92 - S, 9) : Math.atan2(-S * (X > 20 ? 1 : 0.7), Math.max(0.5, 24.8 - X));
    for (let i = -7; i <= 7; i++) {
      const a = goal + i * 0.30, cx = Math.cos(a), cs = Math.sin(a);
      let free = 1, u = 0.62 * Math.cos(i * 0.30) + 0.10;
      for (const q of W.skaters) {
        if (q === p || q.down || (q.team !== p.team && F.lastSaw(p, q, W) > 1.2)) continue;
        for (const s of [0.35, 0.75, 1.2]) {
          const px = X + cx * sp * s, ps = S + cs * sp * s, qx = f.X(q.x) + f.X(q.vx) * s * 0.85, qs = f.S(q.z) + f.S(q.vz) * s * 0.85, d = H(px - qx, ps - qs);
          const r = q.team === p.team ? 1.0 : 2.3 - s * 0.3;
          if (d < r) free = Math.min(free, d / r * (q.team === p.team ? 0.9 : 0.8) + (s > 1 ? 0.15 : 0));
        }
      }
      for (const s of [0.4, 0.9]) { const b = K.boards(f.x(X + cx * sp * s), f.z(S + cs * sp * s)); if (b.d < 0.9) free = Math.min(free, 0.35 + b.d * 0.3); }
      if (X > 7.9 && X + cx * sp * 0.5 < 8.1) free *= 0.35;                  // do not leave the zone with it
      u += 0.95 * free + (vh !== null ? 0.22 * Math.cos(M.wrap(a - vh)) : 0) + (p.plan && Math.abs(M.wrap(a - p.plan.a)) < 0.2 ? 0.10 : 0);
      if (u > out.u) { out.u = u; out.a = a; out.free = free; }
    }
    return out;
  }
  function steer(W, p, f, dt) {
    const o = p.plan || { a: 0, free: 1 }, X = f.X(p.x), near = F.pressure(W, p);
    const inZone = X > 8, wait = inZone && o.free < 0.4 ? 0.55 : 1;
    // hold up at the line until the wingers are back onside
    const early = !W.rules.inZone[p.team] && X > 3.5 && X < 7.6 && W.skaters.some(q => q.team === p.team && q !== p && f.X(q.x) > K.BLUE_IN);
    const m = wait * (early ? 0.35 : 1);
    p.wish.x = f.x(Math.cos(o.a)) * m; p.wish.z = f.z(Math.sin(o.a)) * m;
    const g = W.goalies[1 - p.team];
    if (g) { const ex = p.x + p.vx * 0.3 - g.x, ez = p.z + p.vz * 0.3 - g.z, e = H(ex, ez); if (e < 2.0 && e > 0.01) { const s = (2.0 - e) * 0.9 / e; p.wish.x += ex * s; p.wish.z += ez * s; const l = H(p.wish.x, p.wish.z); if (l > 1) { p.wish.x /= l; p.wish.z /= l; } } }
    if (early) { p.wish.x *= 0.2; p.wish.z = f.z(Math.sign(f.S(p.z)) * -0.6); }
    p.wish.hustle = o.free > 0.6 && p.legs > 0.12 && !early; p.wish.brake = false;
    // a move on the man in front
    const q = near.q; let dk = 0;
    if (q && near.d < 3.4 && near.d > 0.9) { const [qs, qf] = F.toBody(p, q.x, q.z); if (qf > 0.3) dk = (qs > 0 ? -0.62 : 0.5) * (p.a.hands > 0.55 ? 1 : 0.6) + (p.a.hands > 0.68 ? 0.35 * Math.sin(W.t * 7) : 0); }
    p.deke = M.damp(p.deke, dk, 9, dt); p.dekeF = 0;
  }

  // ---- without the puck ------------------------------------------------------------------------------------
  function work(W, p, dt) {
    const j = p.job, k = W.puck, t = p.team, f = fr(W, t), c = k.owner, foe = c && c.team !== t ? c : null, w = wit(W, t);
    p.deke = M.damp(p.deke, 0, 6, dt); p.dekeF = 0; p.protect = M.damp(p.protect, 0, 6, dt); p.plan = null;
    if (!j) { p.wish.x = p.wish.z = 0; p.face = null; return; }
    let { x, z, vx, vz, urg } = j;
    const dp = H(k.x - p.x, k.z - p.z);
    // a pass on its way to him, or a shot to redirect
    if (!k.owner && !k.held && k.pass && k.pass.to === p && k.free < 2 && !k.shot && W.lastTouch === k.pass.by) {
      const way = p.meet; if (way) { x = way.x; z = way.z; vx = vz = 0; urg = way.t < 0.35 ? 0.4 : 0.9; }
      const cc = F.chance(W, t, k.pass.x, k.pass.z), [, bf] = F.toBody(p, k.x, k.z), face = Math.atan2(f.x(K.GOAL) - p.x, -p.z);
      if (f.X(p.x) > 14 && cc.v > 0.035 && !p.act && bf > -0.4 && H(k.vx, k.vz) > 7 && p.oneT !== k.pass && dp < 9 && F.pressure(W, p).d > 1.3) { p.oneT = k.pass; if (W.rand() < 0.45 + 0.4 * w) F.startShot(W, p, 'one', cc.aim); }
      if (p.act && p.act.k === 'shot') { p.face = face + 0.35 * p.hand; p.wish.brake = false; }
    } else if (j.loose) { urg = 1; if (dp < 3 && foe === null) { x = p.meet ? p.meet.x : k.x; z = p.meet ? p.meet.z : k.z; } }
    else if (j.press && foe) {                                              // close on the carrier from the inside, stick first
      const lead = M.clamp(dp / 9, 0, 0.7), gx = f.x(-K.GOAL), cx = foe.x + foe.vx * lead, cz = foe.z + foe.vz * lead, l = H(gx - cx, cz) || 1, gs = M.clamp(dp * 0.28, 0.2, 1.7) * (j.zone ? 1.1 : 1);
      x = cx + (gx - cx) / l * gs; z = cz - cz / l * gs; vx = foe.vx * 0.9; vz = foe.vz * 0.9;
      if (j.zone && dp < 2.4) urg = 0.7;
      if (p.checking > 0 || (p.wantHit > W.t && dp < 4)) { x = foe.x + foe.vx * 0.2; z = foe.z + foe.vz * 0.2; urg = 1; }
    }
    go(W, p, x, z, vx, vz, urg);
    if (W.ai.poss === t && !W.rules.inZone[t] && !j.loose && j.kind !== 'tag') { // wait at the line for the puck
      const X = f.X(p.x), ahead = X + f.X(p.vx) * 0.42;
      if (ahead > K.BLUE - 0.35 && X > 0) { const back = X > K.BLUE - 0.7 ? -0.8 : -0.15; p.wish.x = f.x(back); p.wish.brake = back > -0.5; p.wish.hustle = false; }
    }
    // face the play when he can keep up going backwards
    const sp = H(p.vx, p.vz), toP = Math.atan2(k.x - p.x, k.z - p.z), need = H(p.wish.x, p.wish.z) * tune.topSpeed;
    p.face = null;
    if (!j.loose && !(p.act && p.act.k === 'shot')) {
      const away = sp > 1 ? Math.abs(M.wrap(Math.atan2(p.vx, p.vz) - toP)) : 0;
      if (j.gap || j.watch && !j.press) { if (need < 6.6 || (j.gap && need < 7.4)) p.face = toP; else if (away < 1.2) p.face = toP; }
      else if (need < 2.6 || (j.press && dp < 3)) p.face = toP;
      if (j.screen && need < 3) p.face = toP;
    }
    // sticks in lanes
    if (j.mark && foe) { const q = M.segDist(p.x, p.z, k.x, k.z, j.mark.x, j.mark.z), lx = k.x + (j.mark.x - k.x) * q.t, lz = k.z + (j.mark.z - k.z) * q.t; p.guard = q.d < 1.9 ? [lx, lz] : null; } else if (foe && dp < 4) p.guard = [k.x, k.z]; else p.guard = null;
    if (foe) contest(W, p, foe, dp, w, dt);
    if (k.shot && k.shot.by.team === t && k.shot.by !== p && f.X(p.x) > 22) F.tip(W, p);
    // when somebody winds up, get in front of it
    if (foe && foe.act && foe.act.k === 'shot' && foe.act.phase === 'load' && !p.act && dp > 1.5 && dp < 8 && (p.blockT || 0) < W.t) {
      const s = M.segDist(p.x, p.z, k.x, k.z, f.x(-K.GOAL), 0); p.blockT = W.t + 0.3;
      if (s.d < 0.8 && s.t > 0.05 && W.rand() < (foe.act.kind === 'slap' ? 0.50 : 0.18) * (0.6 + 0.8 * p.a.aggr) * (W.rules.advantage(t) < 0 ? 1.6 : 1)) F.startBlock(W, p);
    }
    glance(W, p, dt, dp, foe);
  }

  /** Eyes and head without the puck: mostly on it, with looks at his man and over the shoulder. */
  function glance(W, p, dt, dp, foe) {
    const k = W.puck, h = p.head;
    p.scan = (p.scan || 0) - dt; h.up = false;
    if (p.scan <= 0) {
      p.scanUp = !p.scanUp;
      p.scan = p.scanUp ? 0.28 + 0.12 * W.rand() : 0.7 + 1.6 * (1 - p.a.sense) + 0.6 * W.rand();
      if (p.scanUp) { let b = null, bv = 0; for (const q of W.skaters) if (q !== p) { const d = H(q.x - p.x, q.z - p.z), v = Math.min(3, F.lastSaw(p, q, W)) * (q.team !== p.team ? 1.4 : 1) * M.sat(1.3 - d / 16); if (v > bv) { bv = v; b = q; } } p.scanAt = b; }
    }
    const q = p.scanUp && p.scanAt && !(dp < 3 && !k.owner) ? p.scanAt : null, at = !q ? [k.x, k.z, k.y] : Array.isArray(q) ? q : [q.x, q.z, 1.3];
    h.tx = at[0]; h.tz = at[1]; h.ty = at[2];
  }

  /** Near the man with the puck: poke, lift, hit or, when he is beaten and careless, hook. */
  function contest(W, p, c, dp, w, dt) {
    const d = H(c.x - p.x, c.z - p.z), a = p.a, k = W.puck;
    if (p.act || p.down || d > 4.5) return;
    const [cs, cf] = F.toBody(p, c.x, c.z), from = F.toBody(c, p.x, p.z), behind = from[1] < -0.15 && Math.abs(from[0]) < 0.6, rate = r => W.rand() < r * dt;
    const closing = -((c.vx - p.vx) * (c.x - p.x) + (c.vz - p.vz) * (c.z - p.z)) / (d || 1), b = K.boards(c.x, c.z);
    const careful = 0.35 + 0.65 * a.disc, aggr = (0.5 + a.aggr) * (0.7 + 0.5 * w) * (W.rules.boxes[p.team].length ? 0.6 : 1);
    if (d < 2.1 && cf > 0.2 && closing > 1.4) {
      const bad = behind && b.d < 2.2, blind = !F.sees(c, p.x, p.z);
      if (!bad && rate(3.4 * aggr * (blind ? 1.3 : 1) * (b.d < 2 ? 1.5 : 1)) || bad && rate(0.35 * aggr * (1.2 - careful))) { F.startCheck(W, p, c); return; }
    }
    if (d < 6 && (p.wantHit || 0) < W.t && rate(0.25 * aggr)) p.wantHit = W.t + 1.2;
    const reach = H(k.x - p.x, k.z - p.z);
    if (reach < tune.pokeReach - 0.15 && F.toBody(p, k.x, k.z)[1] > 0.2) {
      const danger = H(k.x - c.x, k.z - c.z) < 0.55 ? 0.5 : 1;                 // the puck is in his feet: a poke there trips him
      if (rate(1.9 * (0.4 + a.stick) * (0.5 + 0.7 * w) * danger * (Math.abs(c.protect) > 0.5 ? 0.45 : 1))) { F.startPoke(W, p); return; }
    }
    if (d < 1.55 && Math.cos(M.wrap(c.h - p.h)) > 0.2 && rate(1.3 * (0.4 + a.stick) * (0.5 + 0.7 * w))) { F.startLift(W, p); return; }
    // beaten: the lazy stick
    if (behind && d < 1.5 && H(c.vx, c.vz) > 4 && rate(0.16 * (1.25 - careful) * (1.3 - p.legs * 0.5))) { c.stagger = Math.max(c.stagger, 0.3); W.foul(W.rand() < 0.45 ? 'hook' : W.rand() < 0.6 ? 'hold' : 'trip', p, c); }
  }

  /** One skater, one step. */
  F.think = function (W, p, dt) {
    if (p.down) { p.wish.x = p.wish.z = 0; p.wish.hustle = false; return; }
    if (W.puck.owner === p) carry(W, p, dt); else { p.fireAt = 0; work(W, p, dt); }
  };
  F.scanFor = pickLook;
})(globalThis.FSH);
