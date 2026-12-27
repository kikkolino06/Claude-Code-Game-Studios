// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
'use strict';
// The rulebook. It never moves anyone: the match tells it what happened on the ice (touches,
// fouls an official saw, the puck over a line) and it answers with whistles, face-off spots,
// goals, penalties and the clock. No drawing, no physics, so every rule can be tested alone.
(function (F) {
  const K = F.RINK, M = F.M;
  const SHOULDER = 1.42;      // a puck batted above this is a high stick
  const PERIOD = 1200;        // seconds on the scoreboard

  /** What each foul costs. ps: a penalty shot when it stops a clear breakaway from behind. */
  F.FOULS = {
    trip: { name: 'Tripping', min: 2, ps: true },
    hook: { name: 'Hooking', min: 2, ps: true },
    hold: { name: 'Holding', min: 2, ps: true },
    slash: { name: 'Slashing', min: 2, ps: true },
    interference: { name: 'Interference', min: 2 },
    goalieInterference: { name: 'Goaltender interference', min: 2 },
    crosscheck: { name: 'Cross-checking', min: 2 },
    rough: { name: 'Roughing', min: 2 },
    board: { name: 'Boarding', min: 2 },
    boardMajor: { name: 'Boarding', min: 5 },
    behind: { name: 'Checking from behind', min: 5 },
    charge: { name: 'Charging', min: 2 },
    head: { name: 'Illegal check to the head', min: 2 },
    highstick: { name: 'High-sticking', min: 2 },
    highstickBlood: { name: 'High-sticking', min: 4 },
    delay: { name: 'Delay of game', min: 2 },
    puckOver: { name: 'Delay of game: puck over the glass', min: 2 },
    trapezoid: { name: 'Delay of game: goalie outside the trapezoid', min: 2 },
    faceoff: { name: 'Delay of game: face-off violation', min: 2 },
    tooMany: { name: 'Too many men on the ice', min: 2, bench: true },
    netOff: { name: 'Delay of game: net moved', min: 2 },
    cover: { name: 'Covering the puck in the crease', min: 0, ps: true },
  };

  F.Rules = class {
    /** opts: minutes (real minutes a period lasts), playoff, overtime minutes, startPeriod. */
    constructor(opts = {}) {
      this.opts = Object.assign({ minutes: 5, playoff: false, otMinutes: 5 }, opts);
      this.period = 1;
      this.clock = PERIOD;
      this.score = [0, 0];
      this.live = false;
      this.over = false;
      this.boxes = [[], []];      // penalties being served, oldest first
      this.pending = [];          // called, waiting for the whistle
      this.out = [];              // what the officials did, for the match to read and empty
      this.time = 0;              // seconds of live play, for ordering
      this.lastPP = false;
      this.shootout = null;
      this.noChange = -1;         // the team that iced it may not change lines
      this.reset();
    }

    /** Scoreboard seconds per real second. */
    get rate() { return PERIOD / 60 / this.opts.minutes; }
    get isOvertime() { return this.period > 3; }
    /** Which way a team shoots this period: +1 is towards +x. Ends change every period. */
    dir(team) { return (this.period % 2 ? 1 : -1) * (team === 0 ? 1 : -1); }

    /** Forget the play in progress: at every face-off. */
    reset() {
      this.last = null;           // the last touch: {team, id, kind, x, z, high, t, control}
      this.chain = [];            // recent touches by different players, newest first
      this.lastOf = [null, null]; // each team's own last touch, to credit a goal put in by a defender
      this.offside = null;        // {team, t, x, z}
      this.icing = null;          // {team, z, t, crossed}
      this.waved = null;          // the touch whose icing was waved off
      this.inZone = [false, false];
      this.handPass = null;
      this.highPuck = null;
      this.pressure = 0; this.hurt = null;
      this.dropped = this.time;
    }

    emit(t, o) { this.out.push(Object.assign({ t }, o)); }

    // ---- strength -----------------------------------------------------------------------
    /** Penalties that leave a team a skater short right now (two at most count). */
    short(team) { return this.boxes[team].filter(p => p.counts && p.left > 0).slice(0, 2); }
    /** Skaters each team may have on the ice, goalie not counted. */
    strength(team) {
      const me = this.short(team).length, them = this.short(1 - team).length;
      if (!this.isOvertime || this.opts.playoff) return Math.max(3, 5 - me);
      const base = this.otBase || 3;                     // three a side; a penalty adds a skater to the other team
      return Math.min(5, base + Math.max(0, them - me));
    }
    /** 1 on a power play, -1 short-handed, 0 even. */
    advantage(team) { return Math.sign(this.strength(team) - this.strength(1 - team)); }

    // ---- what the match reports ------------------------------------------------------------
    /** The puck met a player. kind: stick, body, hand, kick, goalie. control: he has it. */
    touch(e) {
      if (!this.live) return;
      const t = { team: e.team, id: e.id, kind: e.kind || 'stick', x: e.x, z: e.z, high: (e.y || 0) > SHOULDER, aboveBar: (e.y || 0) > K.BAR, control: !!e.control, goalie: !!e.goalie, faceoff: !!e.faceoff, t: this.time };
      const d = this.dir(t.team);
      // offside: a waiting call is made the moment the attackers play the puck in the zone
      if (this.offside && this.offside.team === t.team && t.x * d > K.BLUE) return this.callOffside(t);
      if (this.highPuck && this.highPuck.team === t.team && (this.highPuck.id !== t.id || t.control)) {
        const h = this.highPuck;
        return this.whistle('High stick on the puck', this.dotBack(h.team, h.x, h.z), { team: h.team, signal: 'highstick' });
      }
      if (this.handPass && this.handPass.team === t.team && this.handPass.id !== t.id) {
        const h = this.handPass, own = h.x * d < -K.BLUE && t.x * d < -K.BLUE; // allowed inside your own zone
        if (!own) return this.whistle('Hand pass', this.dotBack(h.team, h.x, h.z), { team: h.team, signal: 'handpass' });
      }
      if (t.kind !== 'body' || t.control) { this.handPass = null; this.highPuck = null; }
      if (t.kind === 'hand' && !t.goalie) this.handPass = t;
      if (t.high && t.kind === 'stick') this.highPuck = t;
      // a goalie may only play the puck behind the line inside the trapezoid
      if (t.goalie && t.x * -d > K.GOAL + 0.05 && !K.inTrapezoid(t.x, t.z)) this.foul({ team: t.team, id: t.id, type: 'trapezoid', x: t.x, z: t.z, goalie: true });
      if (this.icing) { if (t.team !== this.icing.team || t.x * d > 0 || t.control) this.waveIcing(); }
      if (this.last && (this.last.id !== t.id || this.last.team !== t.team)) { this.chain.unshift(this.last); this.chain.length = Math.min(this.chain.length, 6); }
      if (t.control && this.last && this.last.team !== t.team) this.chain = []; // possession changed: no assists from before
      this.last = this.lastOf[t.team] = t;
      // a delayed penalty is blown when the offending team controls the puck
      if (t.control && this.pending.some(p => p.team === t.team)) this.blowPending(t);
      if (t.control && this.live && this.hurt && this.hurt.team === t.team) this.blowInjury();
    }

    /** An official saw a foul: {team, id, type, x, z, breakaway, goalie}. */
    foul(e) {
      const f = F.FOULS[e.type];
      if (!f || this.over) return;
      const p = { team: e.team, id: e.id, type: e.type, name: f.name, min: f.min, bench: !!f.bench, goalie: !!e.goalie, x: e.x, z: e.z, victim: e.victim };
      if (f.ps && (e.breakaway || e.type === 'cover')) { p.min = 0; p.shot = true; }
      this.pending.push(p);
      this.emit('arm', { kind: 'penalty', team: p.team, id: p.id, name: p.name });
      if (!this.live) return;                             // after the whistle: given at this stoppage
      const l = this.last;
      if (l && l.team === p.team && l.control) this.blowPending(l);
    }
    blowPending(at) {
      const p = this.pending[this.pending.length - 1];
      this.whistle(p.name, null, { team: p.team, signal: 'penalty', from: at });
    }

    /** A player is down hurt: {team, id, x, z, serious}. Play goes on until his team has the puck; at once if it looks serious. */
    injured(e) {
      if (!this.live) return;
      this.hurt = e; const l = this.last;
      if (e.serious || (l && l.team === e.team && l.control && l.x * this.dir(e.team) < K.BLUE)) this.blowInjury();
    }
    /** He got up by himself. */
    recovered(team, id) { if (this.hurt && this.hurt.team === team && this.hurt.id === id) this.hurt = null; }
    blowInjury() { // a team that had it in the attacking zone draws outside the blue line
      const e = this.hurt, l = this.last || e, d = this.dir(e.team); this.hurt = null; if (!e || !this.live) return;
      this.whistle('Player hurt', l.x * d > K.BLUE ? K.nearestDot(d * K.NEUTRAL_X, l.z || 1, q => Math.abs(q.x) < K.BLUE && q.x !== 0) : K.nearestDot(l.x, l.z || 1), { team: e.team, injury: true });
    }

    /** The puck left the playing area. over: glass, bench. direct: straight off a stick, untouched since. */
    puckOut(e) {
      if (!this.live) return;
      const l = this.last || { team: 0, x: e.x, z: e.z, kind: 'body' }, d = this.dir(l.team);
      if (e.over === 'glass' && e.direct && l.kind === 'stick' && l.x * d < -K.BLUE) {
        this.pending.push({ team: l.team, id: l.id, type: 'puckOver', name: F.FOULS.puckOver.name, min: 2, x: l.x, z: l.z, goalie: l.goalie });
        return this.whistle(F.FOULS.puckOver.name, null, { team: l.team, signal: 'penalty', from: l });
      }
      this.whistle('Puck out of play', K.nearestDot(l.x, l.z), { team: l.team });
    }

    /** The goalie (or a pile) has it covered. pressed: an opponent was close enough to justify it. */
    freeze(e) {
      if (!this.live) return;
      const d = this.dir(e.team);
      if (e.goalie && !e.pressed && !K.inCrease(e.x, e.z, -d) && Math.hypot(K.GOAL + e.x * d, e.z) > 3.2) this.foul({ team: e.team, id: e.id, type: 'delay', x: e.x, z: e.z, goalie: true });
      if (!this.live) return;
      const l = this.chain[0] && this.last && this.last.goalie ? this.chain[0] : this.last;
      // a goalie who freezes a long shot with nobody near keeps the same tired skaters out there
      if (e.goalie && l && l.team !== e.team && l.x * this.dir(l.team) < 0 && !e.pressed) this.noChange = e.team;
      this.whistle(e.goalie ? 'Goalie covers' : 'Puck frozen', K.nearestDot(e.x, e.z), { team: e.team, frozen: true });
    }

    netMoved(e) {
      if (!this.live) return;
      const side = Math.sign(e.x), def = this.dir(0) === -side ? 0 : 1;
      if (e.team === def && e.deliberate) this.foul({ team: e.team, id: e.id, type: 'netOff', x: e.x, z: e.z });
      if (this.live) this.whistle('Net off its pegs', K.nearestDot(e.x, e.z || 1, q => q.x * side > 10), {});
    }

    /** The whole puck is over the goal line, between the posts and under the bar. side: +1 or -1 end. */
    goalLine(e) {
      const team = this.dir(0) === e.side ? 0 : 1, l = this.last;
      const no = why => { this.emit('nogoal', { team, why }); if (this.live) this.whistle('No goal: ' + why, K.nearestDot(e.side * 20, l ? l.z : 1, q => q.x * e.side > 10), { team, signal: 'washout' }); return false; };
      if (!this.live) return no('the whistle had gone');
      if (this.offside && this.offside.team === team) return no('offside');
      const shooter = l && l.team === team ? l : null;
      if (shooter && shooter.kind === 'kick') return no('kicked in');
      if (shooter && shooter.kind === 'hand') return no('batted in by hand');
      if (shooter && shooter.kind === 'stick' && shooter.aboveBar) return no('high stick');
      if (e.interference) return no('goaltender interference');
      if (this.pending.some(p => p.team === team)) return no('delayed penalty on the scoring team');
      this.score[team]++;
      const names = [];
      for (const c of [l, ...this.chain]) if (c && c.team === team && !names.includes(c.id) && names.length < 3) names.push(c.id);
      if (!names.length && this.lastOf[team]) names.push(this.lastOf[team].id);
      const mine = this.strength(team), theirs = this.strength(1 - team);
      const kind = e.empty ? 'empty net' : mine > theirs ? 'power play' : mine < theirs ? 'short-handed' : '';
      // the short-handed team gets its player back, unless he has a major
      if (mine > theirs) {
        const p = this.short(1 - team).filter(q => q.min !== 5).sort((a, b) => this.segment(a) - this.segment(b))[0];
        if (p) { p.left = p.min === 4 && p.left > 120 ? 120 : 0; if (!p.left) this.release(1 - team, p); }
      }
      // a waiting minor against the team scored on is wiped out by the goal
      const i = this.pending.findIndex(p => p.team !== team && (p.min === 2 || p.shot));
      if (i >= 0 && mine === theirs) this.pending.splice(i, 1);
      else if (i >= 0 && this.pending[i].min === 4) this.pending[i].min = 2;
      this.live = false;
      this.emit('goal', { team, scorer: names[0], assists: names.slice(1), kind, side: e.side, period: this.period, clock: this.clock });
      this.settle();
      this.dot = K.DOTS[0];
      if (this.isOvertime) this.finish();
      return true;
    }
    segment(p) { return p.min === 4 && p.left > 120 ? p.left - 120 : p.left; }

    // ---- watching the lines ------------------------------------------------------------------
    /** One step of live play. view: {puck:{x,y,z}, carrier:{team,id}|null, skaters:[{team,id,x,z,back:[x0,x1]}],
     *  goalieOut:[bool,bool], race:{lead, team}|null}. back: the x of each skate. */
    step(dt, view) {
      if (!this.live) return;
      this.time += dt;
      const s = dt * this.rate;
      this.clock = Math.max(0, this.clock - s);
      this.serve(s);
      this.lines(view, dt);
      if (this.live && this.clock <= 0) this.endPeriod();
    }

    lines(view, dt) {
      const p = view.puck, r = K.PUCK_R;
      for (let team = 0; team < 2; team++) {
        const d = this.dir(team), x = p.x * d, was = this.inZone[team];
        if (!was && x - r > K.BLUE_IN) { this.inZone[team] = true; this.enter(team, view); if (!this.live) return; }
        else if (was && x + r < K.BLUE) {
          this.inZone[team] = false;
          if (this.offside && this.offside.team === team) { this.offside = null; this.emit('wave', { kind: 'offside', team }); }
        }
      }
      const o = this.offside;
      if (o) {
        o.age += dt;
        const deep = view.skaters.some(s => s.team === o.team && this.past(s, this.dir(o.team)));
        if (!deep) { this.offside = null; this.emit('wave', { kind: 'offside', team: o.team }); }
        else if (view.carrier && view.carrier.team !== o.team) {
          // chasing the defender deeper instead of leaving the zone gets it called
          const c = view.skaters.find(s => s.id === view.carrier.id && s.team === view.carrier.team);
          const near = c && view.skaters.some(s => s.team === o.team && this.past(s, this.dir(o.team)) && Math.hypot(s.x - c.x, s.z - c.z) < 1.7);
          this.pressure = near ? this.pressure + dt : 0;
          if (this.pressure > 0.45) return this.callOffside({ team: o.team, x: c.x, z: c.z });
        }
      }
      this.watchIcing(view);
    }
    past(s, d) { return Math.min(s.back[0] * d, s.back[1] * d) > K.BLUE_IN; }

    enter(team, view) {
      const l = this.last, d = this.dir(team);
      if (!l) return;
      if (l.team !== team && l.kind !== 'body') return;   // the defenders put it there themselves
      const c = view.carrier, holds = c && c.team === team;
      const early = view.skaters.filter(s => s.team === team && this.past(s, d) && !(holds && s.id === c.id));
      if (!early.length) return;
      const from = holds || l.x * d > K.BLUE - 0.8 ? { x: d * K.NEUTRAL_X, z: view.puck.z, carried: true } : { x: l.x, z: l.z };
      this.offside = { team, age: 0, from };
      this.emit('arm', { kind: 'offside', team });
      if (holds) this.callOffside(l);
    }
    callOffside(t) {
      const o = this.offside, d = this.dir(o.team), meant = o.age > 2.5;
      const dot = meant ? K.nearestDot(-d * K.DOT_X, t.z, q => q.x * d < -10)
        : K.nearestDot(o.from.x, o.from.z || 0.1, q => q.x * d < 10 && (q.x !== 0 || Math.abs(o.from.x) < 3));
      this.whistle(meant ? 'Intentional offside' : 'Offside', dot, { team: o.team, signal: 'offside' });
    }

    watchIcing(view) {
      const l = this.last, p = view.puck;
      if (!this.icing) {
        if (!l || l === this.waved || l.control || l.goalie && l.x * this.dir(l.team) > -K.BLUE) return;
        const d = this.dir(l.team);
        if (l.x * d >= 0 || p.x * d < K.BLUE) return;
        if (l.faceoff || this.strength(l.team) < this.strength(1 - l.team)) return; // killing a penalty: allowed
        const v = view.puck.vx * d;
        if (p.x * d > K.GOAL + K.PUCK_R || (v > 0.5 && this.reaches(p, d))) {
          this.icing = { team: l.team, z: l.z, crossed: false };
          this.emit('arm', { kind: 'icing', team: l.team });
        }
        return;
      }
      const g = this.icing, d = this.dir(g.team), other = 1 - g.team;
      if (view.goalieOut && view.goalieOut[other]) return this.waveIcing();
      if (p.x * d > K.GOAL + K.PUCK_R) g.crossed = true;
      if (!g.crossed) { if (view.puck.vx * d < 0.3 || !this.reaches(p, d)) this.waveIcing(); return; }
      // hybrid: judged when the first skater in the race reaches the end-zone dots
      const r = view.race;
      if (r && r.x * d >= K.DOT_X) {
        if (r.team === g.team) this.waveIcing();
        else {
          this.noChange = g.team;
          this.whistle('Icing', K.nearestDot(-d * K.DOT_X, g.z || 0.1, q => q.x * d < -10), { team: g.team, signal: 'icing' });
        }
      }
    }
    /** Will a sliding puck still get to the goal line? */
    reaches(p, d) {
      const v = p.vx * d, need = K.GOAL - p.x * d;
      return need <= 0 || (v * v) / (2 * F.tune.iceFriction) > need;
    }
    /** Waved off: it stays off until somebody else plays the puck. */
    waveIcing() { if (this.icing) { this.emit('wave', { kind: 'icing', team: this.icing.team }); this.icing = null; this.waved = this.last; } }

    /** Too many skaters: called by the match once the extra one matters. */
    tooMany(team, x, z) { this.foul({ team, id: null, type: 'tooMany', x, z }); }

    /** The spot that costs a team most: where it did wrong, but never in its own attacking zone. */
    dotBack(team, x, z) {
      const d = this.dir(team);
      return x * d > K.BLUE ? K.nearestDot(d * K.NEUTRAL_X, z || 0.1, q => q.x * d > 1 && q.x * d < 10) : K.nearestDot(x, z || 0.1);
    }

    // ---- stoppages ---------------------------------------------------------------------------
    whistle(why, dot, o = {}) {
      if (!this.live) return;
      this.live = false;
      const at = this.last || { x: 0, z: 0 };
      this.dot = dot || K.nearestDot(at.x, at.z);
      this.emit('whistle', Object.assign({ why, dot: this.dot }, o));
      this.offside = this.icing = null;
      this.settle();
    }

    /** Send everyone called to the box; work out who is short and where the puck drops. */
    settle() {
      const list = this.pending;
      this.pending = [];
      if (!list.length) return;
      const shot = list.find(p => p.shot);
      const real = list.filter(p => !p.shot);
      const n = [0, 1].map(t => real.filter(p => p.team === t));
      // minors to both teams together: at full strength one each means four a side; otherwise they cancel
      const pairs = Math.min(n[0].length, n[1].length);
      const full = this.short(0).length + this.short(1).length === 0;
      for (let t = 0; t < 2; t++) {
        n[t].forEach((p, i) => {
          const cancels = i < pairs && n[0][i].min === n[1][i].min && !(full && pairs === 1 && n[0].length === 1 && n[1].length === 1 && p.min === 2);
          const q = { id: p.id, type: p.type, name: p.name, min: p.min, left: p.min * 60, counts: !cancels, served: p.goalie || p.bench, period: this.period, clock: this.clock };
          this.boxes[t].push(q);
          this.emit('penalty', Object.assign({ team: t }, q));
        });
      }
      if (this.isOvertime && !this.opts.playoff) this.otBase = 3;
      const adv = [this.advantage(0), this.advantage(1)];
      const gain = n[0].length !== n[1].length;
      if (gain && !this.over) {                          // a power play starts in the short team's end
        const t = adv[0] < 0 ? 0 : adv[1] < 0 ? 1 : -1;
        if (t >= 0) { const side = -this.dir(t); this.dot = K.nearestDot(side * K.DOT_X, (this.dot && this.dot.z) || (this.last && this.last.z) || 1, q => q.x * side > 10); }
      }
      if (shot) { this.penaltyShot = { team: 1 - shot.team, id: shot.victim, name: shot.name }; this.emit('penaltyShot', this.penaltyShot); }
    }

    /** Run the box clocks. A third penalty waits until one of the first two is done. */
    serve(s) {
      for (let t = 0; t < 2; t++) {
        const act = this.short(t);
        for (const p of this.boxes[t].slice()) {
          if (p.counts && !act.includes(p)) continue;
          p.left -= s;
          if (p.left <= 0) { p.left = 0; this.release(t, p); }
        }
      }
    }
    release(team, p) {
      this.boxes[team] = this.boxes[team].filter(q => q !== p);
      if (this.isOvertime && !this.opts.playoff && p.counts && this.short(0).length + this.short(1).length === 0) this.otBase = this.live ? 4 : 3; // four a side until the next whistle
      this.emit('release', { team, id: p.id, counts: p.counts, served: p.served });
    }

    /** Drop the puck: play is live. */
    drop() {
      if (this.over) return;
      if (!this.short(0).length && !this.short(1).length) this.otBase = 3;
      this.reset();
      this.live = true;
      this.penaltyShot = null;
      this.dropped = this.time;
    }

    // ---- periods -----------------------------------------------------------------------------
    endPeriod() {
      this.live = false;
      this.offside = this.icing = null;
      this.pending = this.pending.filter(p => !p.shot);
      this.settle();
      this.dot = K.DOTS[0];
      const tied = this.score[0] === this.score[1];
      this.emit('period', { period: this.period });
      if (this.period < 3 || tied) return;
      this.finish();
    }
    /** Move on after the break: the next period, overtime or the shootout. */
    nextPeriod() {
      if (this.over) return 'final';
      if (this.period >= 4 && !this.opts.playoff) { this.startShootout(); return 'shootout'; }
      this.period++;
      this.clock = this.period > 3 && !this.opts.playoff ? this.opts.otMinutes * 60 : PERIOD;
      this.otBase = 3;
      this.dot = K.DOTS[0];
      this.noChange = -1;
      this.reset();
      return this.period > 3 ? 'overtime' : 'period';
    }
    finish() {
      if (this.over) return;
      this.over = true;
      this.live = false;
      this.emit('final', { score: this.score.slice(), winner: this.score[0] > this.score[1] ? 0 : 1 });
    }

    // ---- shootout: three rounds, then one at a time until somebody misses alone ------------------
    startShootout(first = 0) {
      this.shootout = { first, turn: first, shots: [[], []], done: false };
      this.boxes = [[], []];
      this.emit('shootout', { first });
    }
    shootoutResult(goal) {
      const s = this.shootout, t = s.turn;
      if (!s || s.done) return;
      s.shots[t].push(!!goal);
      const g = q => s.shots[q].filter(Boolean).length, n = q => s.shots[q].length;
      const a = t, b = 1 - t;
      let win = -1;
      if (n(a) <= 3 && n(b) <= 3) {
        if (g(a) > g(b) + (3 - n(b))) win = a;
        else if (g(b) > g(a) + (3 - n(a))) win = b;
      } else if (n(a) === n(b) && g(a) !== g(b)) win = g(a) > g(b) ? a : b;
      s.turn = b;
      if (win < 0) return;
      s.done = true;
      this.score[win]++;
      this.finish();
    }
  };

  /** Scoreboard text for a number of seconds: tenths in the last minute. */
  F.clockText = s => {
    if (s < 60 && s > 0) return s.toFixed(1);
    const t = Math.ceil(s);
    return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
  };
})(globalThis.FSH);
