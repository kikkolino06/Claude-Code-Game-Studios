// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
'use strict';
// One match from the opening draw to the last horn: who is on the ice, face-offs, line changes,
// penalties and boxes, goals, penalty shots and the shootout. It joins the ice (js/sim.js), the
// players' heads (js/ai.js, js/control.js) and the rulebook (js/rules.js), and tells the screen
// and the speakers what happened through fx (small things) and news (things worth a line).
(function (F) {
  const { M, tune } = F, K = F.RINK, H = Math.hypot;
  const BENCH = [-5.4, 5.4], BOX = [-3.3, 3.3], GATE = -12.2;
  let sink = null;
  F.fx = (type, o) => { if (sink && sink.length < 400) sink.push(Object.assign({ type }, o)); };

  F.Match = class {
    /** o: clubs [home, away], minutes, playoff, seed, users [{team}], levels [t0, t1], mode 'match' | 'shootout'. */
    constructor(o) {
      this.o = Object.assign({ clubs: [0, 1], minutes: tune.periodMinutes, playoff: false, seed: 1, users: [], mode: 'match', goalies: [0, 0], injuries: true }, o);
      this.club = this.o.clubs.slice();
      this.rand = F.stream(this.o.seed * 7919 + 13);
      this.rules = new F.Rules({ minutes: this.o.minutes, playoff: this.o.playoff, otMinutes: tune.overtimeMinutes });
      this.t = 0; this.tick = 0; this.phase = 'setup'; this.phaseT = 0; this.cut = 0;
      this.puck = F.makePuck(); this.lastTouch = null; this.live = false; this.shootLive = false; this.ready = false;
      this.nets = [0, 1].map(() => ({ off: 0, push: [0, 0], a: 0, shake: 0 }));
      this.fx = []; this.news = []; this.log = [];
      this.stats = [0, 1].map(() => ({ shots: 0, hits: 0, blocks: 0, takeaways: 0, giveaways: 0, pim: 0, ppg: 0, pp: 0, fow: 0, passes: 0, passOk: 0, attack: 0, looks: 0, blind: 0 }));
      this.ai = { poss: 0, was: 0, since: 0, first: [null, null], way: null };
      this.men = this.club.map((c, t) => F.TEAMS[c].F.flat().concat(F.TEAMS[c].D.flat()).map(i => F.makeSkater(i, t)));
      this.keepers = this.club.map((c, t) => F.TEAMS[c].G.map(i => { const g = F.makeGoalie(i, t); g.key = t * 100 + i.num; return g; }));
      this.net = this.o.goalies.slice();                 // which of the two is in goal
      this.goalies = [0, 1].map(t => this.keepers[t][this.net[t]]);
      this.officials = F.makeOfficials();
      this.skaters = [];
      this.line = [{ F: 0, D: 0 }, { F: 0, D: 0 }];
      this.box = [[], []];
      this.users = this.o.users.map((u, i) => Object.assign({ team: 0, p: null, in: {}, was: {}, idle: 0, slot: i, marks: [], aim: null }, u));
      this.dot = K.DOTS[0]; this.pullAsk = [0, 0]; this.changeAsk = [0, 0]; this.lastPoss = -1;
      for (const g of this.goalies) this.sendHome(g);
      if (this.o.mode === 'shootout') { this.rules.period = 5; this.rules.startShootout(this.rand() < 0.5 ? 0 : 1); this.hear(); this.next(); } else this.faceoff(K.DOTS[0], true);
    }
    dir(t) { return this.rules.dir(t); }
    level(t) { const mine = this.users.some(u => u.team === t); return this.users.length === 1 ? (mine ? Math.max(1.6, tune.difficulty) : tune.difficulty) : 2; }
    aim(p) { return this.users.some(u => u.p === p) ? 0.92 : [1.8, 1.55, 1.35, 1.05][Math.round(this.level(p.team))] || 1; }
    goalieEase(g) { if (this.users.length !== 1) return 1; return this.users[0].team === g.team ? [0.75, 0.9, 1, 1.1][tune.difficulty] : [1.7, 1.15, 0.9, 0.7][tune.difficulty]; }
    find(team, id) { return this.men[team].find(p => p.id === id) || this.keepers[team].find(g => g.id === id) || null; }
    userOf(p) { return this.users.find(u => u.p === p) || null; }
    say(kind, text, o) { const n = Object.assign({ kind, text, t: this.t }, o); this.news.push(n); if (this.news.length > 40) this.news.shift(); if (kind !== 'tip') this.log.push(n); return n; }

    sendHome(g) {
      const s = F.guards(this, g); g.x = s * (K.GOAL - 0.7); g.z = 0; g.vx = g.vz = 0; g.h = Math.atan2(-s, 0); g.pulled = false; g.leaving = false; g.state = 'idle'; g.move = 'tall'; g.t = 0;
      g.head.yaw = g.h; g.s.set(F.SAVES.tall); g.sv.fill(0); g.bones = null; g.stick = null; g.aim = null; g.shot = null; g.hold = 0.70; F.goaliePose(g, 1 / 60);
    }

    // ---- who plays ---------------------------------------------------------------------------
    /** The skaters for the next shift, by situation, freshest good line first. */
    pick(t) {
      const n = this.rules.strength(t) + (this.goalies[t] ? 0 : 1), adv = this.rules.advantage(t), T = this.club[t], out = [];
      const ok = p => F.fit(p) && !out.some(q => q.p === p), fresh = l => l.reduce((s, p) => s + p.legs, 0) / l.length;
      const groups = (k, size) => { const list = []; for (let i = 0; i < k.length; i++) list.push({ i, l: k[i].map(info => this.men[t].find(p => p.info === info)) }); const pow = adv > 0 || n >= 6 || this.rules.isOvertime; return list.map(g => ({ ...g, v: fresh(g.l) - g.i * (pow ? 0.20 : 0.055) + (g.i === this.line[t][size] ? -0.05 : 0) })).sort((a, b) => b.v - a.v); };
      const FL = groups(F.TEAMS[T].F, 'F'), DL = groups(F.TEAMS[T].D, 'D'), nF = n >= 6 ? 4 : n === 5 ? 3 : n === 4 ? 2 : adv < 0 ? 1 : 2, nD = n >= 6 ? 2 : n - nF;
      const add = (list, count, slots) => { const all = list.flatMap(g => g.l).filter(ok); for (const s of slots) { if (count-- <= 0) break; const p = all.find(q => ok(q) && (q.info.pos === s || s === 'X')) || all.find(ok); if (p) out.push({ p, slot: s }); } };
      add(FL, nF, nF === 1 ? ['C'] : nF === 2 ? ['C', 'LW'] : ['C', 'LW', 'RW', 'X']); add(DL, nD, ['LD', 'RD']);
      this.line[t] = { F: FL[0].i, D: DL[0].i };
      return out;
    }
    place(p, x, z, h) {
      p.x = x; p.z = z; p.h = h; p.vx = p.vz = 0; p.act = null; p.down = null; p.stagger = 0; p.ax = p.az = 0; p.checking = 0; p.noGrab = 0; p.deke = p.dekeF = p.protect = p.one = 0; p.leaving = null; p.entering = 0; p.job = null; p.cheer = 0;
      p.bs = 0.5; p.bf = 1.05; p.by = 0; p.vs = p.vf = p.vy = 0; p.head.yaw = h; p.head.up = p.head.down = false; F.placeBlade(p); p.cross = p.stop = p.back = 0; p.twist = 0; p.crouch = 0; p.pitch = 0;
    }

    // ---- face-offs ------------------------------------------------------------------------------
    /** Line everybody up. first: straight into place (opening draw, after a cut). */
    faceoff(dot, first) {
      this.dot = dot; this.phase = 'setup'; this.phaseT = 0; this.cut++; this.ready = true; this.shootLive = false; this.goalNow = null;
      for (const n of this.nets) { n.off = 0; n.a = 0; n.push = [0, 0]; }
      const k = this.puck; Object.assign(k, F.makePuck()); this.lastTouch = null;
      this.look = null; this.heal(); this.relieve();
      this.drawers = [null, null]; this.press = [null, null]; this.jumped = [0, 0];
      for (let t = 0; t < 2; t++) {
        const late = this.wantsExtra(t);
        if (!this.goalies[t] && !late) { this.goalies[t] = this.keepers[t][this.net[t]]; }
        if (this.goalies[t]) this.sendHome(this.goalies[t]);
        const held = this.rules.noChange === t && this.skaters.some(p => p.team === t), old = this.skaters.filter(p => p.team === t && !p.leaving && F.fit(p)), need = this.rules.strength(t) + (this.goalies[t] ? 0 : 1);
        let list = held && old.length === need ? old.map(p => ({ p, slot: p.slot })) : this.pick(t);
        const spots = this.drawSpots(t, dot), d = this.dir(t), h = Math.atan2(d, 0);
        this.skaters = this.skaters.filter(p => p.team !== t);
        for (const { p, slot } of list) {
          p.slot = slot; p.on = true; const s = spots[slot] || spots.X; p.post = { x: s[0], z: s[1], h };
          const back = first ? 0 : slot === 'C' ? 1.6 : 2.6, side = first ? 0 : this.rand.range(-1, 1);
          const [x, z] = K.inside(s[0] - d * back, s[1] + side, 0.6);
          this.place(p, x, z, h); if (!held) p.shift = 0; p.seen = {};
          if (slot === 'C') this.drawers[t] = p;
          this.skaters.push(p);
        }
        if (!this.drawers[t]) this.drawers[t] = this.skaters.find(p => p.team === t);
        for (const p of this.men[t]) if (!this.skaters.includes(p)) { p.on = false; p.leaving = null; }
      }
      this.rules.noChange = -1;
      for (const u of this.users) { u.p = this.drawers[u.team]; u.idle = 0; u.off = 0; }
      const kind = dot.x === 0 ? 'referee' : 'linesman';
      this.dropper = F.nearestOfficial(this, dot.x, dot.z, kind);
      for (const o of this.officials) { o.act = null; o.vx = o.vz = 0; if (o === this.dropper) { o.x = dot.x; o.z = dot.z - 1.02 - (first ? 0 : 0.8); o.h = 0; } else { const i = o.idx; o.x = i < 2 ? (i ? 1 : -1) * M.clamp(Math.abs(dot.x) + 5, 9, 26) : (i === 2 ? -1 : 1) * 8.6; if (i < 2 && dot.x * (i ? 1 : -1) < 0) o.x = (i ? 1 : -1) * 6; o.z = i < 2 ? -Math.sign(dot.z || (i ? -1 : 1)) * 9.4 : (i === 2 ? 1 : -1) * 11.7; } o.h = o === this.dropper ? 0 : Math.atan2(dot.x - o.x, dot.z - o.z); }
      this.setFor = this.rand.range(0.75, 1.35);
      this.ai.poss = -1; this.ai.first = [null, null]; this.ai.way = null;
    }
    /** Everyone's place for a draw at this dot, on his own side of it and outside the circle. */
    drawSpots(t, dot) {
      const f = F.frameOf(this, t), X = f.X(dot.x), S = f.S(dot.z), inn = S > 0 ? -1 : 1, o = { C: [X - 0.95, S] };
      const wing = (side, x, s) => { o[side] = [x, s]; };
      if (Math.abs(X) < 15) { wing('LW', X - 1.0, S + 5.2); wing('RW', X - 1.0, S - 5.2); o.LD = [X - 6.4, S + 3.0]; o.RD = [X - 6.4, S - 3.0]; o.X = [X - 4.9, S + inn * 6.4]; } else {
        const inner = [X - 0.9, S + inn * 5.2], wall = [X - 0.9, S - inn * 4.8], L = inn > 0;
        if (X > 0) { o[L ? 'LW' : 'RW'] = inner; o[L ? 'RW' : 'LW'] = wall; o[L ? 'RD' : 'LD'] = [9.6, S - inn * 0.6]; o[L ? 'LD' : 'RD'] = [9.6, S + inn * 7.4]; o.X = [X - 5.2, S + inn * 2.2]; } else {
          o[L ? 'LW' : 'RW'] = inner; o[L ? 'RD' : 'LD'] = wall; o[L ? 'LD' : 'RD'] = [X - 4.2, S + inn * 3.6]; o[L ? 'RW' : 'LW'] = [X - 5.1, S - inn * 1.2]; o.X = [X - 2.2, S + inn * 7.4];
        }
      }
      const out = {}; for (const k of Object.keys(o)) out[k] = K.inside(f.x(o[k][0]), f.z(o[k][1]), 0.6); return out;
    }
    /** A person at the dot pressed: too soon is a false start, otherwise the time counts. dir: where he wants it. */
    pressDraw(t, dir) {
      if (this.phase === 'set' || this.phase === 'setup' && this.phaseT > 0.8) {
        if (this.jumped[t]++ === 0) { this.say('tip', 'Too early: wait for the puck to leave the hand', { team: t }); this.setFor = this.phaseT + 0.9; } else if (this.jumped[t] === 3) { this.rules.foul({ team: t, id: this.drawers[t].id, type: 'faceoff', x: this.dot.x, z: this.dot.z }); this.rules.settle(); this.hear(); this.faceoff(this.rules.dot || this.dot, false); }
      } else if (this.phase === 'draw' && !this.press[t]) this.press[t] = { at: this.phaseT, dir };
    }
    settleDraw() { // the puck has just landed
      const LAND = 0.40, k = this.puck, [a, b] = this.drawers, win = [];
      this.rules.drop(); this.live = this.rules.live; this.phase = 'play'; this.phaseT = 0; this.ready = false; k.hand = null; k.free = 0; this.dropper = null;
      for (let t = 0; t < 2; t++) { const p = this.drawers[t], u = this.users.find(q => q.team === t && !q.auto), q = this.press[t]; win[t] = 0.38 * p.a.draw + (u && (q || u.idle < 6) ? (q ? 0.70 * (1 - M.sat(Math.abs(q.at - LAND) / 0.30)) : 0.10) : 0.64 * this.rand() + 0.03 * this.level(t)); }
      const t = win[0] > win[1] ? 0 : 1, p = this.drawers[t], l = this.drawers[1 - t], tie = Math.abs(win[0] - win[1]) < 0.07, f = F.frameOf(this, t), q = this.press[t];
      let a0 = f.d > 0 ? -Math.PI / 2 : Math.PI / 2;               // straight back, towards his own defence
      const mates = this.skaters.filter(m => m.team === t && m !== p), back = mates.sort((m, n) => H(m.x - f.x(f.X(this.dot.x) - 5), m.z - this.dot.z) - H(n.x - f.x(f.X(this.dot.x) - 5), n.z - this.dot.z))[0];
      if (back) a0 = Math.atan2(back.x - k.x, back.z - k.z);
      if (q && q.dir) a0 = Math.atan2(q.dir[0], q.dir[1]);
      const v = tie ? this.rand.range(1.5, 3) : this.rand.range(6.5, 9), a1 = tie ? this.rand.range(-3.1, 3.1) : a0 + this.rand.range(-0.18, 0.18);
      p.act = { k: 'draw', t: 0, dir: a1 }; l.act = { k: 'draw', t: 0, dir: null };
      p.noGrab = l.noGrab = tie ? 0.25 : 0.55; k.vx = Math.sin(a1) * v; k.vz = Math.cos(a1) * v; k.y = 0; k.vy = 0;
      F.touch(this, p, 'stick', { faceoff: true }); F.fx('stick', { x: k.x, z: k.z, k: 0.8 });
      this.stats[t].fow++; p.stats.fow++; l.stats.fol++;
      this.ai.poss = t; if (!tie) this.say('small', 'Face-off won', { team: t, who: p });
    }

    // ---- the ice tells the match ---------------------------------------------------------------------
    onTake(p) {
      const k = this.puck, s = this.stats[p.team];
      if (k.pass) { if (k.pass.by.team === p.team && k.pass.by !== p) { s.passOk++; this.assist = k.pass; } else if (k.pass.by.team !== p.team) { this.stats[k.pass.by.team].giveaways++; } k.pass = null; }
      if (this.lastPoss !== p.team) { this.lastPoss = p.team; this.possAt = this.t; }
      for (const u of this.users) if (u.team === p.team && u.p !== p && !this.users.some(q => q !== u && q.p === p)) { u.p = p; u.took = this.t; }
    }
    onShot(shot) { this.lastShot = shot; const p = shot.by; p.shots = (p.shots || 0) + 1; }
    onPass(p, q, seen) { this.stats[p.team].passes++; if (seen === 1) this.stats[p.team].looks++; const u = this.userOf(p); if (u && q) { u.next = q; if (!this.users.some(w => w !== u && w.p === q)) { u.p = q; u.took = this.t; } if (seen === 0) this.say('head', 'Blind pass', { team: p.team }); } }
    onBlock(p, v) { this.risk(p, { cause: 'block', force: v || 0 }); this.say('small', 'Shot blocked', { team: p.team, who: p }); }
    onSave(g, how, shot) {
      if (how === 'poke') { this.say('save', 'Poke check', { team: g.team, who: g }); return; }
      const wide = g.read && g.read.wide && g.shot === shot;
      if (wide || shot.saved) return;
      shot.saved = true; g.stats.shots++; g.stats.saves++;
      const s = shot.by; if (s.team !== g.team) { this.stats[s.team].shots++; s.stats.sog++; }
      const d = H(shot.x - g.x, shot.z - g.z), v = H(this.puck.vx, this.puck.vz), name = how === 'glove' ? 'glove' : how === 'blocker' && g.callName === 'blocker' ? 'blocker' : g.callName || g.move;
      g.big ? g.stats.big++ : 0;
      F.fx('save', { x: g.x, z: g.z, k: g.big ? 1 : how === 'glove' ? 0.8 : 0.4, team: g.team });
      this.say('save', F.SAVE_NAMES[name] || 'Save', { team: g.team, who: g, big: g.big || how === 'glove', d, v });
    }
    onFreeze(g, pressed) { if (this.shootLive) return this.endShot(false); this.rules.freeze({ team: g.team, id: g.id, x: g.x, z: g.z, goalie: true, pressed }); }
    onGoalieContact(g, p, v) {
      if (!this.live) return;
      g.bumpBy = p; g.bumpV = v; if (this.risk(g, { cause: 'goalie', force: v })) this.foul('goalieInterference', p, g);
      if (v > 4.2 && this.rand() < 0.4 && K.inCrease(g.x, g.z, F.guards(this, g))) this.foul('goalieInterference', p, g);
    }
    onNetOff(s, p) { this.rules.netMoved({ x: s * K.GOAL, z: p.z, team: p.team, id: p.id }); }
    puckOut(over) { if (this.shootLive) return this.endShot(false); this.rules.puckOut({ x: this.puck.x, z: this.puck.z, over, direct: this.puck.direct }); F.fx('out', { x: this.puck.x, z: this.puck.z }); }
    onGoalLine(side) {
      const def = this.dir(0) === side ? 1 : 0, g = this.goalies[def], k = this.puck;
      F.fx('lamp', { side });
      if (this.shootLive) return this.endShot(this.shooter && this.dir(this.shooter.team) === side);
      const bad = g && this.t - g.bumped < 1.1 && g.bumpV > 1.9 && K.inCrease(g.x, g.z, side);
      this.goalBy = k.shot; this.goalScreen = g ? g.screen : 0;
      this.rules.goalLine({ side, interference: bad, empty: !g });
    }
    onHit(i) {
      const { p, by, hit, saw, wall, checked, had } = i, t = by.team;
      if (by.team === p.team) return;
      const at = F.toBody(p, by.x, by.z);
      if (checked) {
        by.hitAt = this.t;
        if (!saw && hit > tune.staggerHit) { this.stats[t].blind++; this.say('head', p.down ? 'Never saw it coming' : 'Blind-side hit', { team: t, who: by, on: p }); } else if (p.down) this.say('small', 'Big hit', { team: t, who: by, on: p });
        if (!this.live) return;
        this.risk(p, { cause: 'hit', force: hit, saw: !!saw, wall: !!wall, behind: at[1] < -0.22 && Math.abs(at[0]) < 0.34 });
        const from = at, behind = from[1] < -0.22 && Math.abs(from[0]) < 0.34, late = !had && this.t - (p.lostAt || -9) > 0.85, speed = H(by.vx, by.vz);
        if (behind && wall && hit > 3.6) this.foul(hit > 7 ? 'behind' : 'board', by, p);
        else if (wall && p.down && i.d > 0.7 && hit > 5.8 && this.rand() < 0.45) this.foul(hit > 8 ? 'boardMajor' : 'board', by, p);
        else if (late && hit > 2.0 && H(p.x - this.puck.x, p.z - this.puck.z) > 2.2) { if (this.rand() < 0.75) this.foul('interference', by, p); } else if (!saw && hit > 6.2 && this.rand() < 0.16) this.foul('head', by, p);
        else if (speed > 8.4 && hit > 6.8 && this.rand() < 0.22) this.foul('charge', by, p);
        else if (behind && hit > 3.4 && this.rand() < 0.25) this.foul('crosscheck', by, p);
        if (hit > 7 && this.rand() < 0.035) { this.foul('rough', by, p); this.foul('rough', p, by); }
      }
    }
    /** Something illegal: called only if a referee saw it. */
    foul(type, by, on) {
      if (!this.live || !by) return;
      const o = F.sawFoul(this, on ? on.x : by.x, on ? on.z : by.z);
      if (!o) { if (this.users.length) this.say('head', 'No call: the referees never saw it', { team: by.team }); return; }
      let clear = false;
      if (on && F.FOULS[type].ps && !on.goalie && (this.puck.owner === on || this.t - (on.lostAt || -9) < 0.7)) {
        const f = F.frameOf(this, on.team), X = f.X(on.x);
        clear = X > -5 && !this.skaters.some(q => q.team === by.team && q !== by && f.X(q.x) > X - 0.4) && F.toBody(on, by.x, by.z)[1] < 0.2;
      }
      this.caller = o;
      this.rules.foul({ team: by.team, id: by.id, type, x: on ? on.x : by.x, z: on ? on.z : by.z, breakaway: clear, victim: on ? on.id : null, goalie: !!by.goalie });
    }

    // ---- the officials' decisions ------------------------------------------------------------------------
    hear() {
      const R = this.rules;
      while (R.out.length) {
        const e = R.out.shift(), k = this.puck;
        if (e.t === 'arm') {
          const o = e.kind === 'penalty' ? this.caller || F.nearestOfficial(this, k.x, k.z, 'referee') : F.nearestOfficial(this, this.dir(e.team) * (e.kind === 'offside' ? 8 : -8), 0, 'linesman');
          F.show(o, 'arm', 9, e.kind); this.say('wait', e.kind === 'penalty' ? 'Delayed penalty' : e.kind === 'offside' ? 'Delayed offside' : 'Icing if untouched', { team: e.team, name: e.name });
        } else if (e.t === 'wave') { const o = this.officials.find(q => q.sig && q.sig.hold === e.kind); F.lower(this, e.kind); if (o) F.show(o, 'washout', 0.9); if (e.kind === 'icing') this.say('small', 'Icing waved off', { team: e.team }); }
        else if (e.t === 'whistle') {
          for (const h of ['penalty', 'offside', 'icing']) F.lower(this, h);
          F.fx('whistle', { x: k.x, z: k.z }); this.stop();
          const o = e.signal === 'offside' || e.signal === 'icing' ? F.nearestOfficial(this, k.x, k.z, 'linesman') : this.caller || F.nearestOfficial(this, k.x, k.z, 'referee');
          if (e.signal === 'offside' || e.signal === 'icing') F.show(o, e.signal, 1.8); else if (e.signal === 'washout') F.show(o, 'washout', 1.6); else if (!e.signal) F.show(o, 'whistle', 0.6); else if (e.signal === 'highstick' || e.signal === 'handpass') F.show(o, 'washout', 1.2);
          if (e.signal !== 'penalty') this.say('call', e.why, { team: e.team });
          this.dot = e.dot;
        } else if (e.t === 'penalty') {
          let p = this.find(e.team, e.id); const o = this.caller || F.nearestOfficial(this, k.x, k.z, 'referee');
          if (e.served || !p || p.goalie) { const spare = this.men[e.team].filter(q => F.fit(q) && !q.on); p = spare[Math.floor(this.rand() * spare.length)] || p; }
          const real = R.boxes[e.team].find(q => q.id === e.id && q.type === e.type && !q.man);
          if (real) real.man = p; if (p) { p.boxed = real || true; p.stats.pim += e.min; }
          this.box[e.team] = R.boxes[e.team].map(q => q.man).filter(Boolean);
          this.stats[e.team].pim += e.min; if (e.counts) this.stats[1 - e.team].pp++;
          F.show(o, F.signalFor(e.type), 2.2); if (this.phase === 'dead') { this.hold = Math.max(this.hold || 0, 2.6); }
          const who = this.find(e.team, e.id);
          this.say('penalty', e.name, { team: e.team, who: who || null, min: e.min, bench: e.served && !who });
          if (this.live === false && this.phase === 'play') this.stop();
        } else if (e.t === 'release') {
          const p = this.men[e.team].find(q => q.boxed && (q.boxed.id === e.id || q.id === e.id) && !R.boxes[e.team].includes(q.boxed)); if (p) { p.boxed = null; p.legs = Math.max(p.legs, 0.8); }
          this.box[e.team] = R.boxes[e.team].map(q => q.man).filter(Boolean);
          if (e.counts) this.say('small', 'Full strength', { team: e.team });
          if (p && this.live && e.counts && !this.skaters.includes(p) && this.count(e.team) < R.strength(e.team) + (this.goalies[e.team] ? 0 : 1)) { // out of the box and into the play
            this.place(p, BOX[e.team], 12.1, Math.PI); p.slot = this.freeSlot(e.team, p); p.on = true; p.entering = 0.4; p.shift = 0; this.skaters.push(p); this.line[e.team].F = -1;
          }
        } else if (e.t === 'goal') this.goal(e);
        else if (e.t === 'nogoal') { this.say('call', 'No goal: ' + e.why, { team: e.team }); const o = F.nearestOfficial(this, k.x, k.z, 'referee'); F.show(o, 'washout', 2); this.stop(); this.hold = 2.8; } else if (e.t === 'penaltyShot') { this.psNext = e; } else if (e.t === 'period') { F.fx('horn', { k: 0.8 }); this.stop(); this.phase = 'break'; this.phaseT = 0; this.say('period', 'End of ' + this.periodName(e.period), {}); } else if (e.t === 'shootout') { this.phase = 'break'; this.phaseT = 0; this.shootNext = e.first; this.say('period', 'Shootout', {}); } else if (e.t === 'final') { this.done = true; this.winner = e.winner; if (this.phase !== 'goal') { this.stop(); this.phase = 'final'; this.phaseT = 0; } this.say('final', 'Final', { team: e.winner }); }
      }
      this.live = R.live; this.caller = R.pending.length ? this.caller : null;
    }
    periodName(n) { return ['', 'the first period', 'the second period', 'the third period', 'overtime'][Math.min(4, n)]; }
    stop() {
      this.phase = 'dead'; this.phaseT = 0; this.hold = 1.7; this.live = false; const k = this.puck;
      for (const p of this.skaters) { p.checking = 0; p.leaving = p.leaving || null; p.wish.hustle = false; if (p.act && p.act.k !== 'shot') p.act = null; }
      if (k.owner) { const p = k.owner; k.owner = null; k.vx = p.vx * 0.6; k.vz = p.vz * 0.6; p.noGrab = 0.3; }
      k.shot = null; k.pass = null;
    }
    goal(e) {
      const k = this.puck, p = this.find(e.team, e.scorer), as = e.assists.map(i => this.find(e.team, i)).filter(Boolean), g = this.goalies[1 - e.team];
      for (const h of ['penalty', 'offside', 'icing']) F.lower(this, h);
      this.phase = 'goal'; this.phaseT = 0; this.live = false; this.replayed = false;
      if (p && p.stats) { p.stats.g = (p.stats.g || 0) + 1; if (!p.goalie) p.stats.sog++; } as.forEach(a => { a.stats.a = (a.stats.a || 0) + 1; });
      this.stats[e.team].shots++; if (g) { g.stats.shots++; g.stats.ga++; } if (e.kind === 'power play') this.stats[e.team].ppg++;
      for (const q of this.skaters) if (q.stats) { if (q.team === e.team) { q.stats.pm++; q.cheer = 1; } else q.stats.pm--; q.act = null; q.leaving = null; }
      this.goalNow = Object.assign({ who: p, as, x: k.x, z: k.z, screen: this.goalScreen }, e);
      F.show(F.nearestOfficial(this, k.x, k.z, 'referee'), 'goal', 2.4); F.fx('goal', { team: e.team, side: e.side });
      this.say('goal', p ? F.shortName(p.info) : F.TEAMS[this.club[e.team]].name, { team: e.team, who: p, as, how: e.kind, clock: e.clock, period: e.period });
      if (this.goalScreen > 0.55 && g) this.say('head', 'Goalie screened: he never saw it', { team: e.team });
    }
    /** Who sits where right now: the bench by the boards, the penalized men across the ice. */
    bench() {
      const out = [];
      for (let t = 0; t < 2; t++) {
        const rest = this.men[t].filter(p => !p.boxed && !p.gone && !(p.hurt && p.hurt.sev > 1) && !this.skaters.includes(p)).concat(this.keepers[t].filter(g => g !== this.goalies[t] && !g.gone));
        rest.forEach((p, i) => { const slot = p.seat === undefined ? (p.seat = i) : p.seat; out.push({ key: p.key || t * 100 + p.info.num, who: p, goalie: !!p.goalie, size: p.goalie ? 1 : p.info.size || 1, x: Math.sign(BENCH[t]) * (1.75 + (slot % 14) * 0.555), y: 0.24, z: slot >= 14 ? -14.9 : -13.98, h: 0 }); });
        this.box[t].forEach((p, i) => { if (p && !this.skaters.includes(p)) out.push({ key: p.key || t * 100 + p.info.num, who: p, size: p.info.size || 1, x: BOX[t] + (i - 0.5) * 0.7, y: 0.24, z: 14.32, h: Math.PI }); });
      }
      return out;
    }
    count(t) { return this.skaters.filter(p => p.team === t && !p.leaving).length; }
    freeSlot(t, p) { const used = this.skaters.filter(q => q.team === t && !q.leaving).map(q => q.slot), d = p.info.pos === 'LD' || p.info.pos === 'RD', want = d ? ['LD', 'RD', 'LW', 'RW', 'C'] : [p.info.pos, 'C', 'LW', 'RW', 'LD', 'RD']; return want.find(s => !used.includes(s)) || 'X'; }

    // ---- changing on the fly -----------------------------------------------------------------------------------
    changes(dt) {
      for (let t = 0; t < 2; t++) {
        const f = F.frameOf(this, t), px = f.X(this.puck.x), us = this.skaters.filter(p => p.team === t && !p.leaving && !p.entering), mine = this.ai.poss === t;
        const safe = mine ? px > 1 : px > 13; const user = this.users.find(u => u.team === t);
        const groups = [us.filter(p => p.slot !== 'LD' && p.slot !== 'RD'), us.filter(p => p.slot === 'LD' || p.slot === 'RD')];
        groups.forEach((g, gi) => {
          if (!g.length) return;
          const legs = g.reduce((s, p) => s + p.legs, 0) / g.length, shift = Math.max(...g.map(p => p.shift)), ask = this.changeAsk[t] > this.t, over = legs < 0.42 || shift > 34;
          for (const p of g) p.shiftOver = over;
          if (!(ask || (over && safe && this.rand() < dt * 2.2)) || this.skaters.some(p => p.team === t && p.leaving && (p.slot === 'LD' || p.slot === 'RD') === !!gi) || this.rules.noChange === t) return;
          const deep = p => f.X(p.x) < -9 || (gi && f.X(p.x) > 16) || H(p.x - this.puck.x, p.z - this.puck.z) < 5 || this.puck.owner === p || (user && user.p === p && !ask);
          const out = g.filter(p => !deep(p)); if (!out.length) return;
          const pool = this.men[t].filter(p => !p.on && F.fit(p) && (p.info.pos === 'LD' || p.info.pos === 'RD') === !!gi).sort((a, b) => b.legs - a.legs - 0.0 + (b.info.a.sense - a.info.a.sense) * 0.1);
          const club = F.TEAMS[this.club[t]], lines = gi ? club.D : club.F, next = lines.map(l => l.map(i => this.men[t].find(p => p.info === i))).filter(l => l.every(p => !p.on && F.fit(p))).sort((a, b) => b.reduce((s, p) => s + p.legs, 0) - a.reduce((s, p) => s + p.legs, 0))[0];
          out.forEach(p => { const n = (next && next.find(q => q.info.pos === p.slot && !q.on)) || (next && next.find(q => !q.on)) || pool.find(q => !q.on); if (!n) return; n.on = true; p.leaving = { x: BENCH[t] + this.rand.range(-2.6, 2.6), next: n, early: !user && this.rand() < 0.012 }; });
          if (ask) this.changeAsk[t] = 0;
        });
      }
      for (const p of this.skaters.slice()) {
        const l = p.leaving; if (!l) continue;
        p.noGrab = 0.3; const d = H(p.x - l.x, p.z - GATE);
        F.goTo(this, p, l.x, GATE + 0.2, 0, 0, d > 2 ? 0.9 : 0.5); p.face = null; p.head.tx = l.x; p.head.tz = GATE; p.head.ty = 1.2;
        if (l.next && (d < 1.5 || (l.early && d < 7))) { // over the boards comes his replacement
          const n = l.next; this.place(n, l.x + (l.early ? 1.6 : 0.5), GATE + 0.3, 0); n.vz = 2.5; n.slot = p.slot; n.entering = 0.45; n.shift = 0; n.seen = {}; this.skaters.push(n); l.next = null; l.on = n;
          const u = this.userOf(p); if (u) u.p = n;
        }
        if (l.early && !l.next && this.live && [p, l.on].some(q => H(q.x - this.puck.x, q.z - this.puck.z) < 2.4)) { l.early = false; this.rules.tooMany(p.team, p.x, p.z); }
        if (d < 0.75 && !l.next) { this.skaters.splice(this.skaters.indexOf(p), 1); p.on = false; p.leaving = null; if (p.hurt) this.verdict(p); const u = this.userOf(p); if (u) u.p = l.on || this.nearest(u.team); }
      }
    }
    nearest(t, not) { const k = this.puck; return this.skaters.filter(p => p.team === t && p !== not && !p.leaving && !p.hurt && !this.users.some(u => u.p === p)).sort((a, b) => (F.reachTime(a, k.x, k.z)) - F.reachTime(b, k.x, k.z))[0] || this.skaters.find(p => p.team === t && !p.hurt) || this.skaters.find(p => p.team === t); }

    // ---- an empty net ---------------------------------------------------------------------------------------------
    wantsExtra(t) {
      const R = this.rules, behind = R.score[1 - t] - R.score[t], c = R.clock;
      if (this.pullAsk[t] > 0) return true; if (this.users.some(u => u.team === t)) return this.pullAsk[t] > 0;
      return R.period >= 3 && !R.isOvertime && (behind === 1 && c < 95 || behind === 2 && c < 170) || false;
    }
    empties() {
      for (let t = 0; t < 2; t++) {
        const g = this.goalies[t], R = this.rules, f = F.frameOf(this, t), delayed = R.pending.some(p => p.team !== t) && this.puck.owner && this.puck.owner.team === t;
        if (g && !g.pulled && g.state !== 'cover' && (delayed || (this.wantsExtra(t) && this.ai.poss === t && f.X(this.puck.x) > -2))) { g.pulled = true; g.benchX = BENCH[t]; g.back = delayed; }
        if (g && g.pulled && H(g.x - g.benchX, g.z - GATE) < 1.6) {
          this.goalies[t] = null; const n = this.men[t].filter(p => !p.on && F.fit(p) && p.info.pos !== 'LD' && p.info.pos !== 'RD').sort((a, b) => b.info.a.acc + b.legs * 0.3 - a.info.a.acc - a.legs * 0.3)[0];
          if (n && this.count(t) < R.strength(t) + 1) { this.place(n, g.benchX, GATE + 0.3, 0); n.vz = 3; n.slot = 'X'; n.on = true; n.entering = 0.4; n.shift = 0; this.skaters.push(n); this.say('small', 'Goalie to the bench: extra attacker', { team: t }); }
        }
      }
    }

    // ---- one on one: penalty shots and the shootout -------------------------------------------------------------------
    startShot(team, id) {
      const p = this.find(team, id) || this.men[team].filter(q => F.fit(q) && !q.psDone).sort((a, b) => b.a.hands + b.a.acc - a.a.hands - a.a.acc)[0] || this.men[team][0], d = this.dir(team);
      p.psDone = true; this.shooter = p; this.phase = 'one'; this.phaseT = 0; this.cut++; this.skaters = [p]; p.on = true; this.dropper = null; this.shotOver = null; this.shotHad = false; this.goalNow = null; this.ready = true;
      this.place(p, -d * 7.5, 0, Math.atan2(d, 0)); p.slot = 'C'; p.legs = 1; p.seen = {}; p.ps = null;
      Object.assign(this.puck, F.makePuck()); this.lastTouch = null;
      for (let t = 0; t < 2; t++) { this.goalies[t] = this.keepers[t][this.net[t]]; this.sendHome(this.goalies[t]); }
      for (const n of this.nets) n.off = 0;
      for (const u of this.users) if (u.team === team) { u.p = p; u.idle = 0; } else u.p = null;
      for (const o of this.officials) { const i = o.idx; o.vx = o.vz = 0; o.x = i < 2 ? d * (i ? 27.4 : 14) : d * 3 * (i === 2 ? -1 : 1); o.z = i < 2 ? (i ? 4.6 : -10) : (i === 2 ? 11 : -11); o.h = Math.atan2(-o.x, -o.z); }
    }
    endShot(goal) {
      if (this.shotOver) return;
      this.shotOver = { goal, t: this.t }; this.shootLive = false; const p = this.shooter, R = this.rules;
      if (goal) { p.cheer = 1; F.fx('goal', { team: p.team, side: this.dir(p.team) }); }
      F.fx('whistle', {}); this.phase = 'after'; this.phaseT = 0;
      this.say(goal ? 'goal' : 'call', goal ? F.shortName(p.info) : 'No goal', { team: p.team, who: p, as: [], how: R.shootout ? 'shootout' : 'penalty shot', clock: R.clock, period: R.period });
    }
    oneOnOne(dt) {
      const p = this.shooter, k = this.puck, d = this.dir(p.team), X = k.x * d, g = this.goalies[1 - p.team];
      if (this.phase === 'one' && this.phaseT > 1.1) { this.phase = 'shot'; this.phaseT = 0; this.shootLive = true; this.ready = false; F.fx('whistle', {}); }
      if (this.phase !== 'shot') return;
      if (k.owner === p) this.shotHad = true;
      const gone = this.shotHad && !k.owner && !k.held && (k.free > 0.3 && this.lastTouch !== p || k.free > 1.4);
      if (X > K.GOAL + 0.3 && !k.inNet || this.phaseT > 16 || gone && (k.vx * d < 1 || k.free > 0.9) || (X < -12 && k.owner)) this.endShot(false);
      if (k.owner === p && k.vx * d < -1.2 && X > 9) { this.back = (this.back || 0) + dt; if (this.back > 0.35) this.endShot(false); } else this.back = 0;
    }
    /** The computer's shooter: in with speed, one move, then forehand, backhand or a quick shot. */
    aiShooter(p, dt) {
      const k = this.puck, d = this.dir(p.team), X = p.x * d, g = this.goalies[1 - p.team], s = p.ps || (p.ps = { side: this.rand() < 0.5 ? -1 : 1, kind: this.rand() < 0.45 ? 'shoot' : 'deke', at: this.rand.range(5.2, 8.5), t: 0 });
      const has = k.owner === p, dist = K.GOAL - X; p.face = null; p.protect = 0; p.head.up = X < 16; p.head.tx = X < 14 ? d * K.GOAL : k.x; p.head.tz = 0; p.head.ty = X < 14 ? 0.8 : 0;
      if (!has && !p.act) { p.wish.x = k.x - p.x; p.wish.z = k.z - p.z; const l = H(p.wish.x, p.wish.z) || 1; p.wish.x /= l; p.wish.z /= l; p.wish.hustle = false; return; }
      const zt = s.kind === 'deke' ? (dist > 6 ? s.side * 2.0 : dist > 2.6 ? s.side * 0.4 : -s.side * 1.25) : s.side * (dist > 12 ? 2.8 : 1.6), xt = d * (X + 4), dx = xt - p.x, dz = zt - p.z, l = H(dx, dz) || 1;
      const sp = dist > 14 ? 0.9 : s.kind === 'deke' ? 0.62 : 0.72; p.wish.x = dx / l * sp; p.wish.z = dz / l * sp; p.wish.hustle = X < 4;
      p.deke = M.damp(p.deke, has && dist < 9 && s.kind === 'deke' ? (dist > 3.0 ? 0.5 * Math.sin(this.t * 6.5) : -s.side * d * p.hand * 0.85) : 0.18 * Math.sin(this.t * 6), 12, dt);
      if (p.act && p.act.k === 'shot') { if (p.act.phase === 'load' && this.t > p.fireAt) F.fireShot(this, p, 0.8); return; }
      if (!has) return;
      const c = F.chance(this, p.team, k.x, k.z);
      if (s.kind === 'shoot' && dist < s.at) { F.startShot(this, p, 'wrist', c.aim); p.fireAt = this.t + 0.2; }
      if (s.kind === 'deke' && dist < 2.35) { const down = g.s[1] < 0.6; F.startShot(this, p, 'snap', { z: M.clamp(k.z * 1.2, -0.8, 0.8), y: down ? 0.85 : 0.1 }); p.fireAt = this.t + 0.03; }
    }
    nextShooter() { const s = this.rules.shootout; this.startShot(s.turn); }

    // ---- everyone who is not playing right now ------------------------------------------------------------------------
    stage(p, dt) {
      const k = this.puck; p.deke = p.dekeF = p.protect = 0; p.guard = null; p.head.up = false;
      if (this.phase === 'setup' || this.phase === 'set' || this.phase === 'draw') {
        const s = p.post; if (!s) { p.wish.x = p.wish.z = 0; return; }
        const d = H(p.x - s.x, p.z - s.z); F.goTo(this, p, s.x, s.z, 0, 0, 0.45); p.wish.hustle = false; p.face = d < 1.8 ? s.h : null;
        const c = this.drawers.includes(p); p.head.tx = c ? this.dot.x : k.x; p.head.tz = c ? this.dot.z : k.z; p.head.ty = c ? 0.1 : 0.6;
        if (c && d < 0.8) { p.crouch = M.damp(p.crouch, 0.13, 6, dt); p.pitch = M.damp(p.pitch, 0.22, 6, dt); }
        return;
      }
      if ((this.phase === 'dead' || this.phase === 'goal') && this.tend(p, dt)) return;
      const G = this.goalNow; p.wish.hustle = false; p.wish.brake = false; p.face = null; p.crouch = M.damp(p.crouch, 0, 5, dt); p.pitch = M.damp(p.pitch, 0, 5, dt);
      if ((this.phase === 'goal' && G && p.team === G.team) || (this.phase === 'final' && p.team === this.winner)) {
        const w = this.phase === 'final' ? this.goalies[this.winner] || p : G.who || p, i = this.skaters.indexOf(p);
        if (p === w) { const b = K.boards(p.x, p.z); p.wish.x = -b.nx * 0.55 + Math.sin(p.h) * 0.25; p.wish.z = -b.nz * 0.55 + Math.cos(p.h) * 0.25; if (b.d < 1.6) p.wish.x = p.wish.z = 0; p.cheer = 1; } else { const a = i * 1.3; F.goTo(this, p, w.x + Math.cos(a) * 1.05, w.z + Math.sin(a) * 1.05, w.vx, w.vz, 0.9); p.cheer = H(p.x - w.x, p.z - w.z) < 4 ? 1 : 0.6; if (H(p.x - w.x, p.z - w.z) < 2) p.face = Math.atan2(w.x - p.x, w.z - p.z); }
        p.head.tx = w === p ? p.x + Math.sin(p.h) * 5 : w.x; p.head.tz = w === p ? p.z + Math.cos(p.h) * 5 : w.z; p.head.ty = 1.7; return;
      }
      p.cheer = Math.max(0, (p.cheer || 0) - dt); p.wish.x = p.wish.z = 0;
      if (this.phase === 'goal' || this.phase === 'final') { p.head.tx = p.x + Math.sin(p.h) * 1.3; p.head.tz = p.z + Math.cos(p.h) * 1.3; p.head.ty = 0.2; return; }
      if (this.phaseT > 0.6 && p.leaving === null) { p.wish.x = -p.x * 0.004; p.wish.z = -0.05; }
      p.head.tx = k.x; p.head.tz = k.z; p.head.ty = k.y;
    }

    // ---- one step -------------------------------------------------------------------------------------------------------
    step(dt) {
      sink = this.fx; F.W = this;
      const R = this.rules, k = this.puck; this.phaseT += dt; this.live = R.live;
      if (this.phase === 'setup') { const o = this.dropper; if (this.phaseT > 1.0 && this.skaters.every(p => !p.post || H(p.x - p.post.x, p.z - p.post.z) < 0.5) || this.phaseT > 2.6) { this.phase = 'set'; this.phaseT = 0; } this.handPuck(o); } else if (this.phase === 'set') { this.handPuck(this.dropper); if (this.phaseT > this.setFor) { this.phase = 'draw'; this.phaseT = 0; k.hand = null; k.y = 0.86; k.vy = 0; F.fx('drop', { x: k.x, z: k.z }); } } else if (this.phase === 'draw') { const q = Math.min(1, this.phaseT / 0.40); k.hand = { x: this.dot.x, y: 0.86 * (1 - q * q), z: this.dot.z }; if (q >= 1) this.settleDraw(); }
      const play = this.phase === 'play' || this.phase === 'shot';
      if (this.phase === 'play') { if (this.tick % 6 === 0) F.readPlay(this); this.changes(dt); this.empties(); }
      for (const p of this.skaters) {
        if (p.entering) p.entering = Math.max(0, p.entering - dt);
        if (this.live) { p.shift += dt; p.stats.toi += dt; }
        if (p.hurt && play) { this.nurse(p); continue; }
        if (p.leaving && this.phase === 'play') continue;
        const u = this.userOf(p);
        if (k.owner === p) p.lostAt = this.t;
        if (u && !u.auto && u.idle < 6 && play) F.control(this, u, dt);
        else if (!play) { this.stage(p, dt); if (u) F.control(this, u, dt, true); } else if (this.phase === 'shot') { if (p === this.shooter) this.aiShooter(p, dt); if (u) F.control(this, u, dt, true); } else { F.think(this, p, dt); if (u) F.control(this, u, dt, true); }
      }
      for (const u of this.users) if (u.p && !this.skaters.includes(u.p) && this.phase === 'play') u.p = this.nearest(u.team);
      for (const o of this.officials) F.officiate(this, o, dt);
      F.simStep(this, dt);
      if (this.live) { R.step(dt, this.view()); this.stats[Math.max(0, this.ai.poss)].attack += Math.abs(k.x) > K.BLUE ? dt : 0; this.jam(dt); }
      if (this.phase === 'one' || this.phase === 'shot') this.oneOnOne(dt);
      this.hear();
      for (const l of this.men) for (const p of l) if (!p.on || !this.live) p.legs = Math.min(1, p.legs + tune.restBench * dt * (p.on ? 0.6 : 1));
      for (const n of this.nets) { n.shake = Math.max(0, n.shake - dt); if (n.off) { n.push[0] *= 0.97; n.push[1] *= 0.97; } }
      if (this.tick % 60 === 0) this.heal();
      this.flow();
    }
    handPuck(o) { const k = this.puck; k.hand = { x: this.dot.x, y: 0.86, z: this.dot.z - 0.02 }; if (o && H(o.x - this.dot.x, o.z - this.dot.z) > 1.8) k.hand = { x: o.x, y: 1.0, z: o.z + 0.4 }; }
    jam(dt) { // tied up along the boards or under a pile
      const k = this.puck; if (k.owner || k.held || k.still < 2.4) return;
      if (this.skaters.filter(p => H(p.x - k.x, p.z - k.z) < 1.3).length >= 2) this.rules.freeze({ team: this.ai.poss < 0 ? 0 : this.ai.poss, x: k.x, z: k.z });
    }
    view() {
      const k = this.puck, ic = this.rules.icing; let race = null;
      if (ic && ic.crossed) { const r = [0, 1].map(t => this.skaters.filter(p => p.team === t && !p.leaving && !p.down && !p.hurt).map(p => ({ p, v: F.reachTime(p, k.x, k.z) })).sort((a, b) => a.v - b.v)[0]).filter(Boolean).sort((a, b) => a.v - b.v)[0]; if (r) race = { x: r.p.x, team: r.p.team }; }
      return { puck: k, carrier: k.owner ? { team: k.owner.team, id: k.owner.id } : null, race, goalieOut: this.goalies.map(g => !!g && g.state === 'play'),
        skaters: this.skaters.map(p => { const c = Math.cos(p.h) * 0.17; return { team: p.team, id: p.id, x: p.x, z: p.z, back: [p.x + c, p.x - c] }; }) };
    }
    /** Move the evening along between plays. The screen holds it by setting wait. */
    flow() {
      if (this.wait) return;
      if (this.phase === 'dead' && this.phaseT > this.hold) { if (this.psNext) { const e = this.psNext; this.psNext = null; this.psDot = this.dot; this.startShot(e.team, e.id); } else this.faceoff(this.rules.dot || this.dot, false); }
      if (this.phase === 'goal' && this.phaseT > 3.6) { if (this.done) { this.phase = 'final'; this.phaseT = 0; } else this.faceoff(K.DOTS[0], false); }
      if (this.phase === 'break' && this.phaseT > (this.breakFor || 9)) this.next();
      if (this.phase === 'after' && this.phaseT > 2.4) {
        const R = this.rules, s = this.shotOver, p = this.shooter;
        if (R.shootout) { R.shootoutResult(s.goal); this.hear(); if (!R.over) this.nextShooter(); } else {
          if (s.goal) { R.score[p.team]++; p.stats.g++; p.stats.sog++; this.stats[p.team].shots++; if (R.isOvertime) { R.finish(); this.hear(); return; } }
          const side = this.dir(p.team); this.faceoff(s.goal ? K.DOTS[0] : K.nearestDot(side * K.DOT_X, this.psDot ? this.psDot.z || 1 : 1), false);
        }
      }
    }
    /** After the break: next period, overtime or the shootout. */
    next() {
      if (this.phase !== 'break') return;
      if (this.rules.shootout && this.shootNext !== undefined && this.shootNext !== null) { this.shootNext = null; this.nextShooter(); return; }
      for (const l of this.men) for (const p of l) p.legs = 1;
      const r = this.rules.nextPeriod(); this.hear();
      if (r === 'shootout') { this.shootNext = null; this.phase = 'break'; this.nextShooter(); } else if (r !== 'final') this.faceoff(K.DOTS[0], true);
    }
    /** Three stars from what they did. */
    stars() {
      const all = this.men.flat().map(p => ({ p, v: p.stats.g * 3 + p.stats.a * 2 + p.stats.sog * 0.25 + p.stats.hits * 0.12 + p.stats.blk * 0.2 + p.stats.pm * 0.3 }));
      for (const g of this.keepers.flat()) if (g.stats.shots) all.push({ p: g, v: g.stats.saves * 0.28 - g.stats.ga * 1.1 + g.stats.big * 0.5 + (g.stats.ga === 0 ? 3 : 0) });
      for (const s of all) if (s.p.team === this.winner) s.v += 0.8;
      return all.sort((a, b) => b.v - a.v).slice(0, 3).map(s => s.p);
    }
  };

  /** The two centres' sticks at the drop. */
  F.drawStep = (W, p, a, dt) => {
    a.t += dt; p.crouch = M.damp(p.crouch, a.t < 0.3 ? 0.13 : 0, 9, dt); p.pitch = M.damp(p.pitch, a.t < 0.25 ? 0.2 : 0, 9, dt);
    if (a.dir !== null && a.t < 0.22) { const r = M.wrap(a.dir - p.h), k = M.ease(a.t / 0.18); p.ts = M.lerp(0.05, Math.sin(r) * p.hand * 0.9, k); p.tf = M.lerp(0.9, 0.55 + 0.4 * Math.cos(r), k); p.ty = 0; } else { p.ts = 0.2; p.tf = 0.95; p.ty = 0; }
    if (a.t > 0.42) p.act = null;
  };
})(globalThis.FSH);
