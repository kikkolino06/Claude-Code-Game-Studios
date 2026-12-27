// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
'use strict';
// Injuries. Heavy hits, blocked shots, high sticks and falls into the boards can hurt a player.
// A hit he saw coming hurts him far less often than one he never saw. He is shaken up (off for a
// few shifts), out for the period, or out for the match. The whistle follows the real rule: play
// goes on until his own team has the puck, unless it looks serious.
(function (F) {
  const { M, tune } = F, K = F.RINK, H = Math.hypot, GATE = -12.2, BENCH = [-5.4, 5.4];
  const LINES = { 1: 'Shaken up', 2: 'out for the period', 3: 'will not return' };
  const PARTS = { head: 'Upper-body injury', shoulder: 'Upper-body injury', ribs: 'Upper-body injury', hand: 'Upper-body injury', knee: 'Lower-body injury', foot: 'Lower-body injury', cut: 'Cut on the cheek' };

  /** The chance (0..1) that this blow hurts somebody, before the match length is taken into account.
   *  e: cause hit | boards | block | stick | goalie, force (m/s), saw (0..1), wall, behind. */
  F.hurtOdds = function (e) {
    const over = { hit: [5.6, 6], boards: [7.4, 5], block: [22, 24], goalie: [5.4, 5], stick: [0, 1] }[e.cause], x = M.sat((e.force - over[0]) / over[1]);
    const top = { hit: 0.15, boards: 0.13, block: 0.05, goalie: 0.16, stick: 1 }[e.cause];
    return Math.min(1, top * (e.cause === 'stick' ? 1 : Math.pow(x, 1.3)) * (e.cause === 'hit' ? (e.saw ? 0.5 : 1.7) * (e.wall ? 1.4 : 1) * (e.behind ? 1.4 : 1) : 1));
  };
  /** How bad: 1 shaken up, 2 out for the period, 3 out for the match. r: 0..1. */
  F.hurtHow = function (e, r) { if (e.cause === 'stick') return 1; const bad = M.sat((e.force - (e.cause === 'block' ? 34 : 7.5)) / (e.cause === 'block' ? 14 : 5)) * 0.35 + (e.saw === false ? 0.10 : 0); return r < 0.62 - bad ? 1 : r < 0.88 - bad * 0.5 ? 2 : 3; };
  /** Can he play right now? */
  F.fit = p => !p.boxed && !p.hurt && !p.gone;

  const P = F.Match.prototype;
  /** Something hit him that might hurt: roll for it. */
  P.risk = function (p, e) {
    if (!this.o.injuries || p.hurt || p.gone || !this.live || this.shootLive) return false;
    const pace = M.clamp(5 / this.o.minutes, 0.25, 1.4) * tune.injuryRate, fewer = this.men[p.team].filter(q => q.hurt || q.gone).length >= 3 ? 0 : 1;
    if (this.rand() > F.hurtOdds(e) * (e.cause === 'stick' ? 1 : pace) * fewer) return false;
    const r = this.rand(), part = e.cause === 'stick' ? 'cut' : e.cause === 'block' ? (r < 0.45 ? 'foot' : r < 0.75 ? 'hand' : 'ribs') : e.cause === 'boards' ? (r < 0.6 ? 'shoulder' : 'ribs') : r < 0.35 && !e.saw ? 'head' : r < 0.7 ? 'shoulder' : r < 0.86 ? 'ribs' : 'knee';
    this.injure(p, F.hurtHow(e, this.rand()), part, e); return true;
  };
  P.injure = function (p, sev, part, e = {}) {
    const R = this.rand;
    p.hurt = { sev, part, how: e.cause || 'hit', at: this.t, period: this.rules.period, back: sev === 1 ? this.t + R.range(40, 85) * tune.injuryTime * M.clamp(this.o.minutes / 5, 0.6, 3) : Infinity, side: R() < 0.5 ? -1 : 1, off: false };
    if (part === 'cut') p.mark = p.hurt.side;
    if (!p.goalie) {
      if (!p.down) F.knock(this, p, R.range(-1, 1), R.range(-1, 1), 3, part === 'knee' || part === 'foot' ? 'side' : part === 'cut' ? 'fours' : undefined);
      if (p.down) { p.down.stay = [0, R.range(2.2, 3.4), R.range(5, 6), R.range(6, 7.5)][sev]; p.down.up = 2.1; p.down.hurt = true; }
      for (const u of this.users) if (u.p === p) u.p = this.nearest(u.team, p) || u.p;
    }
    this.stats[p.team].hurt = (this.stats[p.team].hurt || 0) + 1;
    F.fx('hurt', { x: p.x, z: p.z, k: sev / 3, who: p });
    this.say('injury', part === 'cut' ? 'Cut by a high stick' : sev === 1 ? LINES[1] : p.goalie ? 'Goalie down' : 'Down on the ice', { team: p.team, who: p });
    this.rules.injured({ team: p.team, id: p.id, x: p.x, z: p.z, serious: sev === 3 || !!p.goalie }); this.hear();
  };
  /** The verdict from the bench, once he is off the ice. */
  P.verdict = function (p) {
    const h = p.hurt; if (!h || h.off) return; h.off = true;
    if (h.sev === 1) { if (h.part === 'cut') this.say('injury', 'Cut on the cheek: being stitched', { team: p.team, who: p }); return; }
    if (h.sev === 3) p.gone = true;
    this.say('injury', `${PARTS[h.part]}: ${LINES[h.sev]}`, { team: p.team, who: p, out: true });
  };
  /** Hurt while the play goes on: up slowly, then to the bench, and a teammate over the boards. */
  P.nurse = function (p) {
    p.wish.x = p.wish.z = 0; p.wish.hustle = false; p.face = null; p.checking = 0; p.noGrab = 0.4; p.act = null; p.head.tx = p.x + Math.sin(p.h) * 1.1; p.head.tz = p.z + Math.cos(p.h) * 1.1; p.head.ty = 0;
    if (p.down || p.leaving) return;
    if (p.hurt.sev === 1) this.rules.recovered(p.team, p.id);                       // he can make his own way off
    const d = p.info.pos === 'LD' || p.info.pos === 'RD', n = this.men[p.team].filter(q => !q.on && F.fit(q)).sort((a, b) => ((b.info.pos === 'LD' || b.info.pos === 'RD') === d) - ((a.info.pos === 'LD' || a.info.pos === 'RD') === d) || b.legs - a.legs)[0];
    if (n) n.on = true; p.leaving = { x: BENCH[p.team] + this.rand.range(-2, 2), next: n || null, early: false };
  };
  /** Play has stopped with somebody hurt: his nearest teammates go to him and see him off. */
  P.tend = function (p, dt) {
    const hurt = this.skaters.find(q => q.hurt); if (!hurt) { this.look = null; return false; }
    const x = BENCH[hurt.team], gone = H(hurt.x - x, hurt.z - GATE) < 1.0 && !hurt.down;
    if (p === hurt) {
      this.look = p; this.hold = Math.max(this.hold, Math.min(9.5, this.phaseT + 0.5));
      if (p.down) { p.wish.x = p.wish.z = 0; if (this.phaseT > 2.4) p.down.stay = Math.min(p.down.stay, p.down.t + 0.1); } else { F.goTo(this, p, x, GATE + 0.3, 0, 0, 0.75); p.wish.hustle = false; }
      p.face = null; p.head.tx = p.x + Math.sin(p.h) * 1.1; p.head.tz = p.z + Math.cos(p.h) * 1.1; p.head.ty = 0;
      if (gone) { this.skaters.splice(this.skaters.indexOf(p), 1); p.on = false; p.leaving = null; this.verdict(p); this.look = null; this.hold = Math.min(this.hold, this.phaseT + 1.3); } else if (this.phaseT > 9.2) this.verdict(p);
      return true;
    }
    const helpers = this.skaters.filter(q => q.team === hurt.team && q !== hurt).sort((a, b) => H(a.x - hurt.x, a.z - hurt.z) - H(b.x - hurt.x, b.z - hurt.z)).slice(0, 2), i = helpers.indexOf(p);
    if (i < 0) { p.head.tx = hurt.x; p.head.tz = hurt.z; p.head.ty = 0.6; p.wish.x = p.wish.z = 0; p.cheer = 0; return true; }
    const s = i ? -1 : 1, c = Math.cos(hurt.h), n = Math.sin(hurt.h), far = hurt.down ? 1.0 : 0.62; // one at each side of him
    F.goTo(this, p, hurt.x + s * c * far - n * 0.1, hurt.z - s * n * far - c * 0.1, hurt.vx, hurt.vz, hurt.down ? 0.45 : 0.4); p.wish.hustle = false;
    if (H(p.x - hurt.x, p.z - hurt.z) < 1.5) p.face = hurt.down ? Math.atan2(hurt.x - p.x, hurt.z - p.z) : hurt.h;
    p.head.tx = hurt.x; p.head.tz = hurt.z; p.head.ty = hurt.down ? 0.2 : 1.2; p.cheer = 0; return true;
  };
  /** Every so often: who is ready to play again. */
  P.heal = function () {
    for (const l of this.men) for (const p of l) if (p.hurt && !p.on) { this.verdict(p); if (!p.gone && (this.t > p.hurt.back || (p.hurt.sev === 2 && this.rules.period > p.hurt.period))) { p.hurt = null; p.legs = Math.max(0.7, p.legs); this.say('small', 'Back on the bench and ready', { team: p.team, who: p }); } }
    for (let t = 0; t < 2; t++) for (const g of this.keepers[t]) if (g.hurt && g.hurt.sev === 1 && !this.live && this.phase !== 'dead') g.hurt = null;
  };
  /** A goalie who cannot go on gives way to the one on the bench. */
  P.relieve = function () {
    for (let t = 0; t < 2; t++) { const g = this.goalies[t]; if (!g || !g.hurt) continue; if (g.hurt.sev === 1 || this.keepers[t][1 - this.net[t]].gone) { g.hurt = null; continue; } g.gone = true; g.hurt.off = true; this.net[t] = 1 - this.net[t]; this.goalies[t] = this.keepers[t][this.net[t]]; this.say('injury', 'Goalie change: ' + PARTS[g.hurt.part].toLowerCase(), { team: t, who: g, out: true }); }
  };
})(globalThis.FSH);
