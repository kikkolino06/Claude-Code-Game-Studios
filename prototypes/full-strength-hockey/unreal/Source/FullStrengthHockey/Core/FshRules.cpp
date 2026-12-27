// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
#include "FshRules.h"
#include "FshTuning.h"
#include <algorithm>
#include <cstdio>

namespace fsh {

using namespace rink;

namespace {
constexpr double kShoulder = 1.42;     // a puck batted above this is a high stick
constexpr double kPeriodSeconds = 1200; // on the scoreboard

const FoulInfo kFouls[static_cast<int>(FoulType::Count)] = {
  { "Tripping", 2, true, false }, { "Hooking", 2, true, false }, { "Holding", 2, true, false }, { "Slashing", 2, true, false },
  { "Interference", 2, false, false }, { "Goaltender interference", 2, false, false }, { "Cross-checking", 2, false, false },
  { "Roughing", 2, false, false }, { "Boarding", 2, false, false }, { "Boarding", 5, false, false },
  { "Checking from behind", 5, false, false }, { "Charging", 2, false, false }, { "Illegal check to the head", 2, false, false },
  { "High-sticking", 2, false, false }, { "High-sticking", 4, false, false }, { "Delay of game", 2, false, false },
  { "Delay of game: puck over the glass", 2, false, false }, { "Delay of game: goalie outside the trapezoid", 2, false, false },
  { "Delay of game: face-off violation", 2, false, false }, { "Too many men on the ice", 2, false, true },
  { "Delay of game: net moved", 2, false, false }, { "Covering the puck in the crease", 0, true, false },
};
bool pastLine(const RuleView::Man& s, double d) { return mind(s.back0 * d, s.back1 * d) > BLUE_IN; }
} // namespace

const FoulInfo& foulInfo(FoulType type) { return kFouls[static_cast<int>(type)]; }

Rules::Rules(const RuleOptions& o) : clock(kPeriodSeconds), options(o) { reset(); }

double Rules::rate() const { return kPeriodSeconds / 60 / options.minutes; }

/** Forget the play in progress: at every face-off. */
void Rules::reset() {
  last.reset(); chain.clear(); lastOf[0].reset(); lastOf[1].reset();
  offside.reset(); icing.reset(); waved = 0;
  inZone[0] = inZone[1] = false;
  handPass.reset(); highPuck.reset();
  pressure = 0; hurt.reset();
}

RuleEvent& Rules::emit(RuleEvent::Type type, int team) {
  out.emplace_back();
  out.back().type = type; out.back().team = team;
  return out.back();
}

// ---- strength ---------------------------------------------------------------------------------
std::vector<PenaltyPtr> Rules::shortMen(int team) const {
  std::vector<PenaltyPtr> list;
  for (const PenaltyPtr& p : boxes[team]) if (p->counts && p->left > 0 && list.size() < 2) list.push_back(p);
  return list;
}
int Rules::strength(int team) const {
  const int me = static_cast<int>(shortMen(team).size()), them = static_cast<int>(shortMen(1 - team).size());
  if (!isOvertime() || options.playoff) return std::max(3, 5 - me);
  const int base = otBase ? otBase : 3; // three a side; a penalty adds a skater to the other team
  return std::min(5, base + std::max(0, them - me));
}
int Rules::advantage(int team) const { const int d = strength(team) - strength(1 - team); return d > 0 ? 1 : d < 0 ? -1 : 0; }

// ---- what the match reports --------------------------------------------------------------------
void Rules::touch(const Touch& e) {
  if (!live) return;
  Touch t = e;
  t.high = e.y > kShoulder; t.aboveBar = e.y > BAR; t.t = time; t.serial = ++serials;
  const double d = dir(t.team);
  // offside: a waiting call is made the moment the attackers play the puck in the zone
  if (offside && offside->team == t.team && t.x * d > BLUE) { callOffside(t.z); return; }
  if (highPuck && highPuck->team == t.team && (highPuck->id != t.id || t.control)) {
    const Touch h = *highPuck; const Spot at = dotBack(h.team, h.x, h.z);
    whistle("High stick on the puck", &at, h.team, SignalKind::Highstick);
    return;
  }
  if (handPass && handPass->team == t.team && handPass->id != t.id) {
    const Touch h = *handPass; const bool own = h.x * d < -BLUE && t.x * d < -BLUE; // allowed inside your own zone
    if (!own) { const Spot at = dotBack(h.team, h.x, h.z); whistle("Hand pass", &at, h.team, SignalKind::Handpass); return; }
  }
  if (t.kind != TouchKind::Body || t.control) { handPass.reset(); highPuck.reset(); }
  if (t.kind == TouchKind::Hand && !t.goalie) handPass = t;
  if (t.high && t.kind == TouchKind::Stick) highPuck = t;
  // a goalie may only play the puck behind the line inside the trapezoid
  if (t.goalie && t.x * -d > GOAL + 0.05 && !inTrapezoid(t.x, t.z)) {
    FoulCall f; f.team = t.team; f.id = t.id; f.type = FoulType::Trapezoid; f.x = t.x; f.z = t.z; f.goalie = true; foul(f);
  }
  if (icing && (t.team != icing->team || t.x * d > 0 || t.control)) waveIcing();
  if (last && (last->id != t.id || last->team != t.team)) { chain.insert(chain.begin(), *last); if (chain.size() > 6) chain.resize(6); }
  if (t.control && last && last->team != t.team) chain.clear(); // possession changed: no assists from before
  last = t; lastOf[t.team] = t;
  // a delayed penalty is blown when the offending team controls the puck
  if (t.control && std::any_of(pending.begin(), pending.end(), [&](const PenaltyPtr& p) { return p->team == t.team; })) blowPending();
  if (t.control && live && hurt && hurt->team == t.team) blowInjury();
}

void Rules::foul(const FoulCall& e) {
  if (over) return;
  const FoulInfo& f = foulInfo(e.type);
  const PenaltyPtr p = std::make_shared<Penalty>();
  p->team = e.team; p->id = e.id; p->type = e.type; p->name = f.name; p->minutes = f.minutes; p->bench = f.bench; p->goalie = e.goalie; p->x = e.x; p->z = e.z; p->victim = e.victim;
  if (f.shot && (e.breakaway || e.type == FoulType::Cover)) { p->minutes = 0; p->shot = true; }
  pending.push_back(p);
  RuleEvent& a = emit(RuleEvent::Arm, p->team); a.call = CallKind::Penalty; a.id = p->id; a.text = p->name;
  if (!live) return; // after the whistle: given at this stoppage
  if (last && last->team == p->team && last->control) blowPending();
}
void Rules::blowPending() {
  const PenaltyPtr p = pending.back();
  whistle(p->name, nullptr, p->team, SignalKind::Penalty);
}

/** A player is down hurt. Play goes on until his team has the puck; at once if it looks serious. */
void Rules::injured(const InjuryCall& e) {
  if (!live) return;
  hurt = e;
  if (e.serious || (last && last->team == e.team && last->control && last->x * dir(e.team) < BLUE)) blowInjury();
}
/** He got up by himself. */
void Rules::recovered(int team, int id) { if (hurt && hurt->team == team && hurt->id == id) hurt.reset(); }
void Rules::blowInjury() { // a team that had it in the attacking zone draws outside the blue line
  if (!hurt || !live) { hurt.reset(); return; }
  const InjuryCall e = *hurt; hurt.reset();
  const double lx = last ? last->x : e.x, lz = orOne(last ? last->z : e.z), d = dir(e.team);
  const Spot at = lx * d > BLUE ? nearestDot(d * NEUTRAL_X, lz, [](const Spot& q) { return std::fabs(q.x) < BLUE && q.x != 0; }) : nearestDot(lx, lz);
  whistle("Player hurt", &at, e.team, SignalKind::None);
}

/** The puck left the playing area. glass: over it, not into a bench. direct: straight off a stick. */
void Rules::puckOut(double x, double z, bool overGlass, bool direct) {
  if (!live) return;
  Touch l;
  if (last) l = *last; else { l.team = 0; l.x = x; l.z = z; l.kind = TouchKind::Body; }
  if (overGlass && direct && l.kind == TouchKind::Stick && l.x * dir(l.team) < -BLUE) {
    const PenaltyPtr p = std::make_shared<Penalty>();
    p->team = l.team; p->id = l.id; p->type = FoulType::PuckOver; p->name = foulInfo(FoulType::PuckOver).name; p->minutes = 2; p->x = l.x; p->z = l.z; p->goalie = l.goalie;
    pending.push_back(p);
    whistle(p->name, nullptr, l.team, SignalKind::Penalty);
    return;
  }
  const Spot at = nearestDot(l.x, l.z);
  whistle("Puck out of play", &at, l.team, SignalKind::None);
}

/** The goalie (or a pile) has it covered. pressed: an opponent was close enough to justify it. */
void Rules::freeze(int team, int id, double x, double z, bool goalie, bool pressed) {
  if (!live) return;
  const double d = dir(team);
  if (goalie && !pressed && !inCrease(x, z, -d) && hyp(GOAL + x * d, z) > 3.2) {
    FoulCall f; f.team = team; f.id = id; f.type = FoulType::Delay; f.x = x; f.z = z; f.goalie = true; foul(f);
  }
  if (!live) return;
  const Touch* l = !chain.empty() && last && last->goalie ? &chain[0] : last ? &*last : nullptr;
  // a goalie who freezes a long shot with nobody near keeps the same tired skaters out there
  if (goalie && l && l->team != team && l->x * dir(l->team) < 0 && !pressed) noChange = team;
  const Spot at = nearestDot(x, z);
  whistle(goalie ? "Goalie covers" : "Puck frozen", &at, team, SignalKind::None);
}

void Rules::netMoved(double x, double z, int team, int id, bool deliberate) {
  if (!live) return;
  const double side = sgn(x); const int def = dir(0) == -side ? 0 : 1;
  if (team == def && deliberate) { FoulCall f; f.team = team; f.id = id; f.type = FoulType::NetOff; f.x = x; f.z = z; foul(f); }
  if (live) { const Spot at = nearestDot(x, orOne(z), [side](const Spot& q) { return q.x * side > 10; }); whistle("Net off its pegs", &at, -1, SignalKind::None); }
}

/** The whole puck is over the goal line, between the posts and under the bar. side: +1 or -1 end. */
bool Rules::goalLine(double side, bool interference, bool empty) {
  const int team = dir(0) == side ? 0 : 1;
  const std::optional<Touch> l = last;
  const auto no = [&](const char* why) {
    emit(RuleEvent::NoGoal, team).text = why;
    if (live) { const Spot at = nearestDot(side * 20, l ? l->z : 1, [side](const Spot& q) { return q.x * side > 10; }); whistle(std::string("No goal: ") + why, &at, team, SignalKind::Washout); }
    return false;
  };
  if (!live) return no("the whistle had gone");
  if (offside && offside->team == team) return no("offside");
  if (l && l->team == team) {
    if (l->kind == TouchKind::Kick) return no("kicked in");
    if (l->kind == TouchKind::Hand) return no("batted in by hand");
    if (l->kind == TouchKind::Stick && l->aboveBar) return no("high stick");
  }
  if (interference) return no("goaltender interference");
  if (std::any_of(pending.begin(), pending.end(), [&](const PenaltyPtr& p) { return p->team == team; })) return no("delayed penalty on the scoring team");
  score[team]++;
  std::vector<int> names;
  const auto credit = [&](const Touch& c) { if (c.team == team && names.size() < 3 && std::find(names.begin(), names.end(), c.id) == names.end()) names.push_back(c.id); };
  if (l) credit(*l);
  for (const Touch& c : chain) credit(c);
  if (names.empty() && lastOf[team]) names.push_back(lastOf[team]->id);
  const int mine = strength(team), theirs = strength(1 - team);
  const char* kind = empty ? "empty net" : mine > theirs ? "power play" : mine < theirs ? "short-handed" : "";
  // the short-handed team gets its player back, unless he has a major
  if (mine > theirs) {
    std::vector<PenaltyPtr> list;
    for (const PenaltyPtr& q : shortMen(1 - team)) if (q->minutes != 5) list.push_back(q);
    std::stable_sort(list.begin(), list.end(), [&](const PenaltyPtr& a, const PenaltyPtr& b) { return segment(*a) < segment(*b); });
    if (!list.empty()) { const PenaltyPtr p = list[0]; p->left = p->minutes == 4 && p->left > 120 ? 120 : 0; if (p->left == 0) release(1 - team, p); }
  }
  // a waiting minor against the team scored on is wiped out by the goal
  const auto i = std::find_if(pending.begin(), pending.end(), [&](const PenaltyPtr& p) { return p->team != team && (p->minutes == 2 || p->shot); });
  if (i != pending.end() && mine == theirs) pending.erase(i);
  live = false;
  RuleEvent& g = emit(RuleEvent::Goal, team);
  g.scorer = names.empty() ? -1 : names[0];
  if (names.size() > 1) g.assists.assign(names.begin() + 1, names.end());
  g.text = kind; g.side = side; g.period = period; g.clock = clock;
  settle();
  dot = DOTS[0];
  if (isOvertime()) finish();
  return true;
}

// ---- watching the lines --------------------------------------------------------------------------
void Rules::step(double dt, const RuleView& view) {
  if (!live) return;
  time += dt;
  const double s = dt * rate();
  clock = maxd(0, clock - s);
  serve(s);
  lines(view, dt);
  if (live && clock <= 0) endPeriod();
}

void Rules::lines(const RuleView& view, double dt) {
  for (int team = 0; team < 2; team++) {
    const double x = view.puckX * dir(team); const bool was = inZone[team];
    if (!was && x - PUCK_R > BLUE_IN) { inZone[team] = true; enter(team, view); if (!live) return; }
    else if (was && x + PUCK_R < BLUE) {
      inZone[team] = false;
      if (offside && offside->team == team) { offside.reset(); emit(RuleEvent::Wave, team).call = CallKind::Offside; }
    }
  }
  if (offside) {
    offside->age += dt;
    const int team = offside->team; const double d = dir(team);
    const bool deep = std::any_of(view.men.begin(), view.men.end(), [&](const RuleView::Man& s) { return s.team == team && pastLine(s, d); });
    if (!deep) { offside.reset(); emit(RuleEvent::Wave, team).call = CallKind::Offside; }
    else if (view.carried && view.carrierTeam != team) {
      // chasing the defender deeper instead of leaving the zone gets it called
      const auto c = std::find_if(view.men.begin(), view.men.end(), [&](const RuleView::Man& s) { return s.id == view.carrierId && s.team == view.carrierTeam; });
      const bool close = c != view.men.end() && std::any_of(view.men.begin(), view.men.end(), [&](const RuleView::Man& s) { return s.team == team && pastLine(s, d) && hyp(s.x - c->x, s.z - c->z) < 1.7; });
      pressure = close ? pressure + dt : 0;
      if (pressure > 0.45) { callOffside(c->z); return; }
    }
  }
  watchIcing(view);
}

void Rules::enter(int team, const RuleView& view) {
  if (!last) return;
  const double d = dir(team);
  if (last->team != team && last->kind != TouchKind::Body) return; // the defenders put it there themselves
  const bool holds = view.carried && view.carrierTeam == team;
  const bool early = std::any_of(view.men.begin(), view.men.end(), [&](const RuleView::Man& s) { return s.team == team && pastLine(s, d) && !(holds && s.id == view.carrierId); });
  if (!early) return;
  if (holds || last->x * d > BLUE - 0.8) offside = Offside{ team, 0, d * NEUTRAL_X, view.puckZ };
  else offside = Offside{ team, 0, last->x, last->z };
  emit(RuleEvent::Arm, team).call = CallKind::Offside;
  if (holds) callOffside(last->z);
}
void Rules::callOffside(double z) {
  const Offside o = *offside; const double d = dir(o.team); const bool meant = o.age > 2.5;
  const Spot at = meant ? nearestDot(-d * DOT_X, z, [d](const Spot& q) { return q.x * d < -10; })
    : nearestDot(o.fromX, o.fromZ != 0 ? o.fromZ : 0.1, [d, &o](const Spot& q) { return q.x * d < 10 && (q.x != 0 || std::fabs(o.fromX) < 3); });
  whistle(meant ? "Intentional offside" : "Offside", &at, o.team, SignalKind::Offside);
}

void Rules::watchIcing(const RuleView& view) {
  if (!icing) {
    if (!last || last->serial == waved || last->control || (last->goalie && last->x * dir(last->team) > -BLUE)) return;
    const double d = dir(last->team);
    if (last->x * d >= 0 || view.puckX * d < BLUE) return;
    if (last->faceoff || strength(last->team) < strength(1 - last->team)) return; // killing a penalty: allowed
    if (view.puckX * d > GOAL + PUCK_R || (view.puckVx * d > 0.5 && reaches(view.puckX, view.puckVx, d))) {
      icing = Icing{ last->team, last->z, false };
      emit(RuleEvent::Arm, last->team).call = CallKind::Icing;
    }
    return;
  }
  Icing& g = *icing;
  const double d = dir(g.team); const int other = 1 - g.team;
  if (view.goalieOut[other]) { waveIcing(); return; }
  if (view.puckX * d > GOAL + PUCK_R) g.crossed = true;
  if (!g.crossed) { if (view.puckVx * d < 0.3 || !reaches(view.puckX, view.puckVx, d)) waveIcing(); return; }
  // hybrid: judged when the first skater in the race reaches the end-zone dots
  if (view.race && view.raceX * d >= DOT_X) {
    if (view.raceTeam == g.team) waveIcing();
    else {
      noChange = g.team;
      const Spot at = nearestDot(-d * DOT_X, g.z != 0 ? g.z : 0.1, [d](const Spot& q) { return q.x * d < -10; });
      whistle("Icing", &at, g.team, SignalKind::Icing);
    }
  }
}
/** Will a sliding puck still get to the goal line? */
bool Rules::reaches(double x, double vx, double d) const {
  const double v = vx * d, need = GOAL - x * d;
  return need <= 0 || (v * v) / (2 * tune.iceFriction) > need;
}
/** Waved off: it stays off until somebody else plays the puck. */
void Rules::waveIcing() {
  if (!icing) return;
  emit(RuleEvent::Wave, icing->team).call = CallKind::Icing;
  icing.reset(); waved = last ? last->serial : 0;
}

void Rules::tooMany(int team, double x, double z) { FoulCall f; f.team = team; f.type = FoulType::TooMany; f.x = x; f.z = z; foul(f); }

/** The spot that costs a team most: where it did wrong, but never in its own attacking zone. */
Spot Rules::dotBack(int team, double x, double z) const {
  const double d = dir(team), zz = z != 0 ? z : 0.1;
  return x * d > BLUE ? nearestDot(d * NEUTRAL_X, zz, [d](const Spot& q) { return q.x * d > 1 && q.x * d < 10; }) : nearestDot(x, zz);
}

// ---- stoppages -------------------------------------------------------------------------------------
void Rules::whistle(const std::string& why, const Spot* at, int team, SignalKind signal) {
  if (!live) return;
  live = false;
  dot = at ? *at : nearestDot(last ? last->x : 0, last ? last->z : 0);
  RuleEvent& e = emit(RuleEvent::Whistle, team); e.text = why; e.dot = *dot; e.signal = signal;
  offside.reset(); icing.reset();
  settle();
}

/** Send everyone called to the box; work out who is short and where the puck drops. */
void Rules::settle() {
  std::vector<PenaltyPtr> list; list.swap(pending);
  if (list.empty()) return;
  PenaltyPtr shot;
  std::vector<PenaltyPtr> n[2];
  for (const PenaltyPtr& p : list) { if (p->shot) { if (!shot) shot = p; } else n[p->team].push_back(p); }
  // minors to both teams together: at full strength one each means four a side; otherwise they cancel
  const size_t pairs = std::min(n[0].size(), n[1].size());
  const bool full = shortMen(0).size() + shortMen(1).size() == 0;
  for (int t = 0; t < 2; t++) for (size_t i = 0; i < n[t].size(); i++) {
    const PenaltyPtr& p = n[t][i];
    const bool cancels = i < pairs && n[0][i]->minutes == n[1][i]->minutes && !(full && pairs == 1 && n[0].size() == 1 && n[1].size() == 1 && p->minutes == 2);
    const PenaltyPtr q = std::make_shared<Penalty>(*p);
    q->left = p->minutes * 60; q->counts = !cancels; q->served = p->goalie || p->bench; q->period = period; q->clock = clock;
    boxes[t].push_back(q);
    RuleEvent& e = emit(RuleEvent::PenaltyGiven, t); e.id = q->id; e.text = q->name; e.penalty = *q; e.counts = q->counts; e.served = q->served;
  }
  if (isOvertime() && !options.playoff) otBase = 3;
  if (n[0].size() != n[1].size() && !over) { // a power play starts in the short team's end
    const int t = advantage(0) < 0 ? 0 : advantage(1) < 0 ? 1 : -1;
    if (t >= 0) {
      const double side = -dir(t), z = dot && dot->z != 0 ? dot->z : last && last->z != 0 ? last->z : 1;
      dot = nearestDot(side * DOT_X, z, [side](const Spot& q) { return q.x * side > 10; });
    }
  }
  if (shot) { RuleEvent& e = emit(RuleEvent::PenaltyShot, 1 - shot->team); e.id = shot->victim; e.text = shot->name; }
}

/** Run the box clocks. A third penalty waits until one of the first two is done. */
void Rules::serve(double s) {
  for (int t = 0; t < 2; t++) {
    const std::vector<PenaltyPtr> act = shortMen(t), all = boxes[t];
    for (const PenaltyPtr& p : all) {
      if (p->counts && std::find(act.begin(), act.end(), p) == act.end()) continue;
      p->left -= s;
      if (p->left <= 0) { p->left = 0; release(t, p); }
    }
  }
}
void Rules::release(int team, const PenaltyPtr& p) {
  std::vector<PenaltyPtr>& b = boxes[team];
  const PenaltyPtr keep = p; // the caller may be holding a reference into this list
  b.erase(std::remove(b.begin(), b.end(), keep), b.end());
  if (isOvertime() && !options.playoff && keep->counts && shortMen(0).size() + shortMen(1).size() == 0) otBase = live ? 4 : 3; // four a side until the next whistle
  RuleEvent& e = emit(RuleEvent::Release, team); e.id = keep->id; e.counts = keep->counts; e.served = keep->served;
}

/** Drop the puck: play is live. */
void Rules::drop() {
  if (over) return;
  if (shortMen(0).empty() && shortMen(1).empty()) otBase = 3;
  reset();
  live = true;
}

// ---- periods -----------------------------------------------------------------------------------------
void Rules::endPeriod() {
  live = false;
  offside.reset(); icing.reset();
  pending.erase(std::remove_if(pending.begin(), pending.end(), [](const PenaltyPtr& p) { return p->shot; }), pending.end());
  settle();
  dot = DOTS[0];
  emit(RuleEvent::Period, -1).period = period;
  if (period < 3 || score[0] == score[1]) return;
  finish();
}
/** Move on after the break: the next period, overtime or the shootout. */
Rules::Next Rules::nextPeriod() {
  if (over) return Next::Final;
  if (period >= 4 && !options.playoff) { startShootout(); return Next::Shootout; }
  period++;
  clock = period > 3 && !options.playoff ? options.overtimeMinutes * 60 : kPeriodSeconds;
  otBase = 3;
  dot = DOTS[0];
  noChange = -1;
  reset();
  return period > 3 ? Next::Overtime : Next::Period;
}
void Rules::finish() {
  if (over) return;
  over = true; live = false;
  emit(RuleEvent::Final, -1).winner = score[0] > score[1] ? 0 : 1;
}

// ---- shootout: three rounds, then one at a time until somebody misses alone ----------------------------
void Rules::startShootout(int first) {
  shootout = ShootoutState(); shootout->first = shootout->turn = first;
  boxes[0].clear(); boxes[1].clear();
  emit(RuleEvent::Shootout, -1).first = first;
}
void Rules::shootoutResult(bool goal) {
  if (!shootout || shootout->done) return;
  ShootoutState& s = *shootout;
  const int a = s.turn, b = 1 - a;
  s.shots[a].push_back(goal);
  const auto g = [&](int q) { return static_cast<int>(std::count(s.shots[q].begin(), s.shots[q].end(), true)); };
  const auto n = [&](int q) { return static_cast<int>(s.shots[q].size()); };
  int win = -1;
  if (n(a) <= 3 && n(b) <= 3) {
    if (g(a) > g(b) + (3 - n(b))) win = a;
    else if (g(b) > g(a) + (3 - n(a))) win = b;
  } else if (n(a) == n(b) && g(a) != g(b)) win = g(a) > g(b) ? a : b;
  s.turn = b;
  if (win < 0) return;
  s.done = true;
  score[win]++;
  finish();
}

std::string clockText(double s) {
  char text[24];
  if (s < 60 && s > 0) { std::snprintf(text, sizeof text, "%.1f", s); return text; }
  const int t = static_cast<int>(std::ceil(s));
  std::snprintf(text, sizeof text, "%d:%02d", t / 60, t % 60);
  return text;
}

} // namespace fsh
