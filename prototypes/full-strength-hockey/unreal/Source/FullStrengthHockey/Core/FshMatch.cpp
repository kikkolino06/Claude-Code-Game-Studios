// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
// One match from the opening draw to the last horn: who is on the ice, face-offs, line changes,
// penalties and boxes, goals, penalty shots and the shootout.
#include "FshMatch.h"
#include <algorithm>

namespace fsh {

using namespace rink;

namespace {

constexpr double BENCH[2] = { -5.4, 5.4 }, BOX[2] = { -3.3, 3.3 }, GATE = -12.2;
using Men = std::vector<Skater*>;
bool guardsBack(const Skater* p) { return isDefence(p->info->pos); }
template <class T> bool has(const std::vector<T>& v, const T& a) { return std::find(v.begin(), v.end(), a) != v.end(); }
template <class T, class Less> void sorted(std::vector<T>& v, Less less) { std::stable_sort(v.begin(), v.end(), less); }
/** The best of a list by a number, the earliest on a tie. */
template <class V, class Key> auto leastOf(const V& v, Key key) { typename V::value_type best{}; double b = 0; for (const auto& p : v) { const double k = key(p); if (!best || k < b) { b = k; best = p; } } return best; }

void dress(Skater& p, const PlayerInfo& info, int team) {
  p.info = &info; p.team = team; p.id = info.number; p.key = team * 100 + info.number; p.hand = info.hand; p.a = info.a; p.mass = 78 + info.weight * 24;
  p.phase = std::fmod(info.number * 0.37, 1.0); p.slot = info.pos;
}

} // namespace

Match::Match(const MatchOptions& o) : options(o), rand(o.seed * 7919 + 13), rules([&] { RuleOptions r; r.minutes = o.minutes; r.overtimeMinutes = tune.overtimeMinutes; r.playoff = o.playoff; return r; }()) {
  for (int s = 0; s < 2; s++) {
    club[s] = o.clubs[s];
    const Club& c = clubs()[static_cast<size_t>(club[s])];
    const auto add = [&](const PlayerInfo& i) { auto p = std::make_unique<Skater>(); dress(*p, i, s); men[s].push_back(std::move(p)); };
    for (const auto& l : c.F) for (const PlayerInfo& i : l) add(i);
    for (const auto& l : c.D) for (const PlayerInfo& i : l) add(i);
    for (const PlayerInfo& i : c.G) {
      auto g = std::make_unique<Goalie>();
      g->info = &i; g->team = s; g->id = i.number; g->key = s * 100 + i.number; g->goalie = true; g->hand = i.hand; g->a = i.a; g->mass = 98;
      g->s = savePose(Move::Relaxed); g->want = savePose(Move::Relaxed); g->head.ty = 0; g->head.up = true;
      keepers[s].push_back(std::move(g));
    }
    inGoal[s] = o.goalies[s];
    goalies[s] = keepers[s][static_cast<size_t>(inGoal[s])].get();
  }
  for (int i = 0; i < 4; i++) officialInfos.push_back(officialInfo(i));
  static const double ox[4] = { -14, 14, -8.6, 8.6 }, oz[4] = { -9.5, 9.5, 11.6, -11.6 };
  for (int i = 0; i < 4; i++) {
    auto q = std::make_unique<Official>();
    dress(*q, officialInfos[static_cast<size_t>(i)], -1);
    q->referee = i < 2; q->idx = i; q->key = 900 + i; q->side = i % 2 ? 1 : -1; q->x = ox[i]; q->z = oz[i];
    officials.push_back(std::move(q));
  }
  for (const int team : o.users) { User u; u.team = team; users.push_back(u); }
  dot = DOTS[0];
  for (Goalie* g : goalies) sendHome(g);
  if (o.shootoutOnly) { rules.period = 5; rules.startShootout(rand.next() < 0.5 ? 0 : 1); hear(); next(); }
  else faceoff(DOTS[0], true);
}

double Match::level(int team) const {
  if (users.size() != 1) return 2;
  return users[0].team == team ? maxd(1.6, tune.difficulty) : tune.difficulty;
}
double Match::aimHelp(const Skater* p) const {
  for (const User& u : users) if (u.p == p) return 0.92;
  static const double ease[4] = { 1.8, 1.55, 1.35, 1.05 }; const double n = std::floor(level(p->team) + 0.5);
  return n >= 0 && n <= 3 ? ease[static_cast<int>(n)] : 1;
}
double Match::goalieEase(const Goalie* g) const {
  if (users.size() != 1) return 1;
  static const double mine[4] = { 0.75, 0.9, 1, 1.1 }, his[4] = { 1.7, 1.15, 0.9, 0.7 }; const int n = static_cast<int>(clampd(std::floor(tune.difficulty + 0.5), 0, 3));
  return users[0].team == g->team ? mine[n] : his[n];
}
Person* Match::find(int team, int id) {
  if (team < 0 || team > 1) return nullptr;
  for (const auto& p : men[team]) if (p->id == id) return p.get();
  for (const auto& g : keepers[team]) if (g->id == id) return g.get();
  return nullptr;
}
User* Match::userOf(const Skater* p) { for (User& u : users) if (u.p == p) return &u; return nullptr; }

News& Match::say(NewsKind kind, const std::string& text, int team, const Person* who) {
  const NewsPtr n = std::make_shared<News>(); n->kind = kind; n->text = text; n->t = t; n->team = team; n->who = who;
  if (kind != NewsKind::Tip) log.push_back(n);
  news.push_back(n);
  if (news.size() > 40) news.erase(news.begin());
  return *n;
}
Fx& Match::effect(FxType type) {
  if (fx.size() >= 400) { spare = Fx(); spare.type = type; return spare; }
  fx.emplace_back(); fx.back().type = type;
  return fx.back();
}
Fx& Match::effect(FxType type, double x, double z, double k) { Fx& e = effect(type); e.x = x; e.z = z; e.k = k; e.placed = true; return e; }

void Match::sendHome(Goalie* g) {
  const double s = guards(*this, g);
  g->x = s * (GOAL - 0.7); g->z = 0; g->vx = g->vz = 0; g->h = fatan2(-s, 0); g->pulled = false; g->leaving = false; g->state = Goalie::Idle; g->move = Move::Tall; g->t = 0;
  g->head.yaw = g->h; g->s = savePose(Move::Tall); g->v.fill(0); g->bones.reset(); g->stick.reset(); g->aim.reset(); g->shot = nullptr; g->hold = 0.70; goaliePose(g, 1.0 / 60);
}

// ---- who plays ---------------------------------------------------------------------------
/** The skaters for the next shift, by situation, freshest good line first. */
std::vector<Match::Pick> Match::pick(int team) {
  const int n = rules.strength(team) + (goalies[team] ? 0 : 1), adv = rules.advantage(team); const Club& T = clubs()[static_cast<size_t>(club[team])];
  std::vector<Pick> list;
  const auto ok = [&](const Skater* p) { return fit(p) && std::none_of(list.begin(), list.end(), [&](const Pick& q) { return q.p == p; }); };
  const auto man = [&](const PlayerInfo& i) { for (const auto& p : men[team]) if (p->info == &i) return p.get(); return static_cast<Skater*>(nullptr); };
  struct Group { int i; Men l; double v; };
  const auto weigh = [&](std::vector<Group>& g, int now) {
    const bool pow = adv > 0 || n >= 6 || rules.isOvertime();
    for (Group& q : g) { double legs = 0; for (const Skater* p : q.l) legs += p->legs; q.v = legs / static_cast<double>(q.l.size()) - q.i * (pow ? 0.20 : 0.055) + (q.i == now ? -0.05 : 0); }
    sorted(g, [](const Group& a, const Group& b) { return b.v < a.v; });
  };
  std::vector<Group> FL, DL;
  for (int i = 0; i < 4; i++) { Group g{ i, {}, 0 }; for (const PlayerInfo& q : T.F[i]) g.l.push_back(man(q)); FL.push_back(g); }
  for (int i = 0; i < 3; i++) { Group g{ i, {}, 0 }; for (const PlayerInfo& q : T.D[i]) g.l.push_back(man(q)); DL.push_back(g); }
  weigh(FL, line[team].F); weigh(DL, line[team].D);
  const int nF = n >= 6 ? 4 : n == 5 ? 3 : n == 4 ? 2 : adv < 0 ? 1 : 2, nD = n >= 6 ? 2 : n - nF;
  const auto add = [&](const std::vector<Group>& groups, int count, const std::vector<Slot>& slots) {
    Men all; for (const Group& g : groups) for (Skater* p : g.l) if (ok(p)) all.push_back(p);
    for (const Slot s : slots) {
      if (count-- <= 0) break;
      Skater* p = nullptr;
      for (Skater* q : all) if (ok(q) && (q->info->pos == s || s == Slot::X)) { p = q; break; }
      if (!p) for (Skater* q : all) if (ok(q)) { p = q; break; }
      if (p) list.push_back({ p, s });
    }
  };
  add(FL, nF, nF == 1 ? std::vector<Slot>{ Slot::C } : nF == 2 ? std::vector<Slot>{ Slot::C, Slot::LW } : std::vector<Slot>{ Slot::C, Slot::LW, Slot::RW, Slot::X });
  add(DL, nD, { Slot::LD, Slot::RD });
  line[team].F = FL[0].i; line[team].D = DL[0].i;
  return list;
}
void Match::place(Skater* p, double x, double z, double h) {
  p->x = x; p->z = z; p->h = h; p->vx = p->vz = 0; p->act = nullptr; p->down.reset(); p->stagger = 0; p->ax = p->az = 0; p->checking = 0; p->noGrab = 0; p->deke = p->dekeF = p->protect = p->one = 0; p->leaving.reset(); p->entering = 0; p->job = nullptr; p->cheer = 0;
  p->bs = 0.5; p->bf = 1.05; p->by = 0; p->vs = p->vf = p->vy = 0; p->head.yaw = h; p->head.up = p->head.down = false; placeBlade(*p); p->cross = p->stop = p->back = 0; p->twist = 0; p->crouch = 0; p->pitch = 0;
}

// ---- face-offs ------------------------------------------------------------------------------
/** Line everybody up. first: straight into place (opening draw, after a cut). */
void Match::faceoff(const Spot& at0, bool first) {
  const Spot at = at0;
  dot = at; phase = Phase::Setup; phaseT = 0; cut++; ready = true; shootLive = false; goalNow.reset();
  for (Net& n : nets) { n.off = false; n.a = 0; n.pushX = n.pushZ = 0; }
  puck = Puck(); lastTouch = nullptr;
  look = nullptr; heal(); relieve();
  for (int s = 0; s < 2; s++) { drawers[s] = nullptr; press[s].reset(); jumped[s] = 0; }
  for (int s = 0; s < 2; s++) {
    const bool late = wantsExtra(s);
    if (!goalies[s] && !late) goalies[s] = keepers[s][static_cast<size_t>(inGoal[s])].get();
    if (goalies[s]) sendHome(goalies[s]);
    const bool held = rules.noChange == s && std::any_of(skaters.begin(), skaters.end(), [&](const Skater* p) { return p->team == s; });
    Men old; for (Skater* p : skaters) if (p->team == s && !p->leaving && fit(p)) old.push_back(p);
    const int need = rules.strength(s) + (goalies[s] ? 0 : 1);
    std::vector<Pick> list;
    if (held && static_cast<int>(old.size()) == need) { for (Skater* p : old) list.push_back({ p, p->slot }); } else list = pick(s);
    const Spots spots = drawSpots(s, at); const double d = dir(s), h = fatan2(d, 0);
    skaters.erase(std::remove_if(skaters.begin(), skaters.end(), [&](const Skater* p) { return p->team == s; }), skaters.end());
    for (const Pick& q : list) {
      Skater* p = q.p;
      p->slot = q.slot; p->on = true; const Spot w = spots[static_cast<size_t>(q.slot)]; p->post = Skater::Post{ w.x, w.z, h };
      const double back = first ? 0 : q.slot == Slot::C ? 1.6 : 2.6, side = first ? 0 : rand.range(-1, 1);
      const Spot in = inside(w.x - d * back, w.z + side, 0.6);
      place(p, in.x, in.z, h); if (!held) p->shift = 0; p->seen.fill(-1);
      if (q.slot == Slot::C) drawers[s] = p;
      skaters.push_back(p);
    }
    if (!drawers[s]) for (Skater* p : skaters) if (p->team == s) { drawers[s] = p; break; }
    for (const auto& p : men[s]) if (!has(skaters, p.get())) { p->on = false; p->leaving.reset(); }
  }
  rules.noChange = -1;
  for (User& u : users) { u.p = drawers[u.team]; u.idle = 0; }
  dropper = nearestOfficial(*this, at.x, at.z, at.x == 0 ? Who::Referee : Who::Linesman);
  for (const auto& q : officials) {
    Official* o = q.get(); const int i = o->idx; o->act = nullptr; o->vx = o->vz = 0;
    if (o == dropper) { o->x = at.x; o->z = at.z - 1.02 - (first ? 0 : 0.8); o->h = 0; continue; }
    o->x = i < 2 ? (i ? 1 : -1) * clampd(std::fabs(at.x) + 5, 9, 26) : (i == 2 ? -1 : 1) * 8.6;
    if (i < 2 && at.x * (i ? 1 : -1) < 0) o->x = (i ? 1 : -1) * 6;
    o->z = i < 2 ? -sgn(at.z != 0 ? at.z : i ? -1 : 1) * 9.4 : (i == 2 ? 1 : -1) * 11.7;
    o->h = fatan2(at.x - o->x, at.z - o->z);
  }
  setFor = rand.range(0.75, 1.35);
  ai.poss = -1; ai.first[0] = ai.first[1] = nullptr; ai.way.clear();
}
/** Everyone's place for a draw at this dot, on his own side of it and outside the circle. */
Match::Spots Match::drawSpots(int team, const Spot& at) const {
  const TeamView f = teamView(*this, team); const double X = f.X(at.x), S = f.S(at.z), inn = S > 0 ? -1 : 1;
  Spots o{}; const auto set = [&](Slot s, double x, double side) { o[static_cast<size_t>(s)] = inside(f.x(x), f.z(side), 0.6); };
  set(Slot::C, X - 0.95, S);
  if (std::fabs(X) < 15) {
    set(Slot::LW, X - 1.0, S + 5.2); set(Slot::RW, X - 1.0, S - 5.2); set(Slot::LD, X - 6.4, S + 3.0); set(Slot::RD, X - 6.4, S - 3.0); set(Slot::X, X - 4.9, S + inn * 6.4);
    return o;
  }
  const bool L = inn > 0;
  set(L ? Slot::LW : Slot::RW, X - 0.9, S + inn * 5.2);
  if (X > 0) { set(L ? Slot::RW : Slot::LW, X - 0.9, S - inn * 4.8); set(L ? Slot::RD : Slot::LD, 9.6, S - inn * 0.6); set(L ? Slot::LD : Slot::RD, 9.6, S + inn * 7.4); set(Slot::X, X - 5.2, S + inn * 2.2); }
  else { set(L ? Slot::RD : Slot::LD, X - 0.9, S - inn * 4.8); set(L ? Slot::LD : Slot::RD, X - 4.2, S + inn * 3.6); set(L ? Slot::RW : Slot::LW, X - 5.1, S - inn * 1.2); set(Slot::X, X - 2.2, S + inn * 7.4); }
  return o;
}
/** A person at the dot pressed: too soon is a false start, otherwise the time counts. */
void Match::pressDraw(int team, const double* way) {
  if (phase == Phase::Set || (phase == Phase::Setup && phaseT > 0.8)) {
    const int before = jumped[team]++;
    if (before == 0) { say(NewsKind::Tip, "Too early: wait for the puck to leave the hand", team); setFor = phaseT + 0.9; }
    else if (jumped[team] == 3) {
      FoulCall f; f.team = team; f.id = drawers[team]->id; f.type = FoulType::Faceoff; f.x = dot.x; f.z = dot.z;
      rules.foul(f); rules.settle(); hear(); faceoff(rules.dot ? *rules.dot : dot, false);
    }
  } else if (phase == Phase::Draw && !press[team]) press[team] = PressAt{ phaseT, way != nullptr, way ? way[0] : 0, way ? way[1] : 0 };
}
void Match::settleDraw() { // the puck has just landed
  constexpr double LAND = 0.40; Puck& k = puck; double win[2];
  rules.drop(); live = rules.live; phase = Phase::Play; phaseT = 0; ready = false; k.hand.reset(); k.free = 0; dropper = nullptr;
  for (int s = 0; s < 2; s++) {
    const Skater* p = drawers[s]; const User* u = nullptr; const std::optional<PressAt>& q = press[s];
    for (const User& w : users) if (w.team == s && !w.automatic) { u = &w; break; }
    const double own = 0.38 * p->a.draw;
    if (u && (q || u->idle < 6)) win[s] = own + (q ? 0.70 * (1 - sat(std::fabs(q->at - LAND) / 0.30)) : 0.10);
    else win[s] = own + (0.64 * rand.next() + 0.03 * level(s));
  }
  const int s = win[0] > win[1] ? 0 : 1; Skater* p = drawers[s]; Skater* l = drawers[1 - s]; const bool tie = std::fabs(win[0] - win[1]) < 0.07; const TeamView f = teamView(*this, s); const std::optional<PressAt> q = press[s];
  double a0 = f.d > 0 ? -kPi / 2 : kPi / 2;                   // straight back, towards his own defence
  Men mates; for (Skater* m : skaters) if (m->team == s && m != p) mates.push_back(m);
  const Skater* back = leastOf(mates, [&](const Skater* m) { return hyp(m->x - f.x(f.X(dot.x) - 5), m->z - dot.z); });
  if (back) a0 = fatan2(back->x - k.x, back->z - k.z);
  if (q && q->aimed) a0 = fatan2(q->x, q->z);
  const double v = tie ? rand.range(1.5, 3) : rand.range(6.5, 9), a1 = tie ? rand.range(-3.1, 3.1) : a0 + rand.range(-0.18, 0.18);
  p->act = std::make_shared<Action>(); p->act->kind = Action::Draw; p->act->aimed = true; p->act->way = a1;
  l->act = std::make_shared<Action>(); l->act->kind = Action::Draw;
  p->noGrab = l->noGrab = tie ? 0.25 : 0.55; k.vx = fsin(a1) * v; k.vz = fcos(a1) * v; k.y = 0; k.vy = 0;
  touchPuck(*this, p, TouchKind::Stick, false, true); effect(FxType::Stick, k.x, k.z, 0.8);
  stats[s].fow++; p->stats.fow++; l->stats.fol++;
  ai.poss = s; if (!tie) say(NewsKind::Small, "Face-off won", s, p);
}

// ---- the ice tells the match ---------------------------------------------------------------------
void Match::onTake(Skater* p) {
  Puck& k = puck;
  if (k.pass) {
    if (k.pass->by->team == p->team && k.pass->by != p) stats[p->team].passOk++;
    else if (k.pass->by->team != p->team) stats[k.pass->by->team].giveaways++;
    k.pass = nullptr;
  }
  lastPoss = p->team;
  for (User& u : users) if (u.team == p->team && u.p != p && std::none_of(users.begin(), users.end(), [&](const User& q) { return &q != &u && q.p == p; })) { u.p = p; u.took = t; }
}
void Match::onShot(const ShotPtr&) {}
void Match::onPass(Skater* p, Skater* q, double seen) {
  stats[p->team].passes++;
  if (seen == 1) stats[p->team].looks++;
  User* u = userOf(p);
  if (!u || !q) return;
  u->next = q;
  if (std::none_of(users.begin(), users.end(), [&](const User& w) { return &w != u && w.p == q; })) { u->p = q; u->took = t; }
  if (seen == 0) say(NewsKind::Head, "Blind pass", p->team);
}
void Match::onBlock(Skater* p, double v) { Blow e; e.cause = HurtCause::Block; e.force = v; risk(p, e); say(NewsKind::Small, "Shot blocked", p->team, p); }
void Match::onSave(Goalie* g, Part how, bool poke, const ShotPtr& shot) {
  if (poke) { say(NewsKind::Save, "Poke check", g->team, g); return; }
  if ((g->read && g->read->wide && g->shot == shot) || shot->saved) return;
  shot->saved = true; g->stats.shots++; g->stats.saves++;
  Skater* s = shot->by; if (s->team != g->team) { stats[s->team].shots++; s->stats.sog++; }
  const Move name = how == Part::Glove ? Move::Glove : how == Part::Blocker && g->callName == Move::Blocker ? Move::Blocker : g->callName;
  if (g->big) g->stats.big++;
  effect(FxType::Save, g->x, g->z, g->big ? 1 : how == Part::Glove ? 0.8 : 0.4).team = g->team;
  say(NewsKind::Save, saveName(name), g->team, g).big = g->big || how == Part::Glove;
}
void Match::onFreeze(Goalie* g, bool pressed) { if (shootLive) { endShot(false); return; } rules.freeze(g->team, g->id, g->x, g->z, true, pressed); }
void Match::onGoalieContact(Goalie* g, Skater* p, double v) {
  if (!live) return;
  g->bumpV = v;
  Blow e; e.cause = HurtCause::Goalie; e.force = v;
  if (risk(g, e)) foul(FoulType::GoalieInterference, p, g);
  if (v > 4.2 && rand.next() < 0.4 && inCrease(g->x, g->z, guards(*this, g))) foul(FoulType::GoalieInterference, p, g);
}
void Match::onNetOff(double s, Skater* p) { rules.netMoved(s * GOAL, p->z, p->team, p->id); }
void Match::puckOut(bool intoBench) { // into a bench there is no penalty; over the glass there may be
  if (shootLive) { endShot(false); return; }
  rules.puckOut(puck.x, puck.z, !intoBench, puck.direct);
  effect(FxType::Out, puck.x, puck.z, 0);
}
void Match::onGoalLine(double side) {
  const int def = dir(0) == side ? 1 : 0; const Goalie* g = goalies[def];
  effect(FxType::Lamp).side = side;
  if (shootLive) { endShot(shooter && dir(shooter->team) == side); return; }
  const bool bad = g && t - g->bumped < 1.1 && g->bumpV > 1.9 && inCrease(g->x, g->z, side);
  goalScreen = g ? g->screen : 0;
  rules.goalLine(side, bad, !g);
}
void Match::onHit(const HitInfo& i) {
  Skater* p = i.p; Skater* by = i.by; const int s = by->team; const double hit = i.hit;
  if (by->team == p->team) return;
  const SideFront at = toBody(*p, by->x, by->z);
  if (!i.checked) return;
  by->hitAt = t;
  if (!i.saw && hit > tune.staggerHit) { stats[s].blind++; say(NewsKind::Head, p->down ? "Never saw it coming" : "Blind-side hit", s, by).on = p; }
  else if (p->down) say(NewsKind::Small, "Big hit", s, by).on = p;
  if (!live) return;
  const bool behind = at.f < -0.22 && std::fabs(at.s) < 0.34;
  Blow e; e.cause = HurtCause::Hit; e.force = hit; e.saw = i.saw; e.wall = i.wall; e.behind = behind;
  risk(p, e);
  const bool late = !i.had && t - p->lostAt > 0.85; const double speed = hyp(by->vx, by->vz);
  if (behind && i.wall && hit > 3.6) foul(hit > 7 ? FoulType::Behind : FoulType::Board, by, p);
  else if (i.wall && p->down && i.d > 0.7 && hit > 5.8 && rand.next() < 0.45) foul(hit > 8 ? FoulType::BoardMajor : FoulType::Board, by, p);
  else if (late && hit > 2.0 && hyp(p->x - puck.x, p->z - puck.z) > 2.2) { if (rand.next() < 0.75) foul(FoulType::Interference, by, p); }
  else if (!i.saw && hit > 6.2 && rand.next() < 0.16) foul(FoulType::Head, by, p);
  else if (speed > 8.4 && hit > 6.8 && rand.next() < 0.22) foul(FoulType::Charge, by, p);
  else if (behind && hit > 3.4 && rand.next() < 0.25) foul(FoulType::Crosscheck, by, p);
  if (hit > 7 && rand.next() < 0.035) { foul(FoulType::Rough, by, p); foul(FoulType::Rough, p, by); }
}
void Match::foul(FoulType type, Person* by, Person* on) {
  if (!live || !by) return;
  Official* o = sawFoul(*this, on ? on->x : by->x, on ? on->z : by->z);
  if (!o) { if (!users.empty()) say(NewsKind::Head, "No call: the referees never saw it", by->team); return; }
  bool clear = false;
  if (on && foulInfo(type).shot && !on->goalie) {
    const Skater* q = static_cast<Skater*>(on);
    if (puck.owner == q || t - q->lostAt < 0.7) {
      const TeamView f = teamView(*this, on->team); const double X = f.X(on->x);
      clear = X > -5 && std::none_of(skaters.begin(), skaters.end(), [&](const Skater* w) { return w->team == by->team && w != by && f.X(w->x) > X - 0.4; }) && toBody(*on, by->x, by->z).f < 0.2;
    }
  }
  caller = o;
  FoulCall f; f.team = by->team; f.id = by->id; f.type = type; f.x = on ? on->x : by->x; f.z = on ? on->z : by->z; f.breakaway = clear; f.victim = on ? on->id : -1; f.goalie = by->goalie;
  rules.foul(f);
}

// ---- the officials' decisions ------------------------------------------------------------------------
void Match::hear() {
  Rules& R = rules; const Puck& k = puck;
  const auto drop = [&] { for (const CallKind h : { CallKind::Penalty, CallKind::Offside, CallKind::Icing }) lowerSign(*this, h); };
  const auto full = [&](int team) { box[team].clear(); for (const PenaltyPtr& q : R.boxes[team]) if (q->man) box[team].push_back(q->man); };
  while (!R.out.empty()) {
    const RuleEvent e = R.out.front(); R.out.erase(R.out.begin());
    switch (e.type) {
    case RuleEvent::Arm: {
      Official* o = e.call == CallKind::Penalty ? (caller ? caller : nearestOfficial(*this, k.x, k.z, Who::Referee)) : nearestOfficial(*this, dir(e.team) * (e.call == CallKind::Offside ? 8 : -8), 0, Who::Linesman);
      showSign(o, Signal::Arm, 9, e.call);
      say(NewsKind::Wait, e.call == CallKind::Penalty ? "Delayed penalty" : e.call == CallKind::Offside ? "Delayed offside" : "Icing if untouched", e.team).name = e.text;
      break;
    }
    case RuleEvent::Wave: {
      Official* o = nullptr; for (const auto& q : officials) if (q->sign && q->sign->hold == e.call) { o = q.get(); break; }
      lowerSign(*this, e.call); if (o) showSign(o, Signal::Washout, 0.9);
      if (e.call == CallKind::Icing) say(NewsKind::Small, "Icing waved off", e.team);
      break;
    }
    case RuleEvent::Whistle: {
      drop();
      effect(FxType::Whistle, k.x, k.z, 0); stop();
      const bool lines = e.signal == SignalKind::Offside || e.signal == SignalKind::Icing;
      Official* o = lines ? nearestOfficial(*this, k.x, k.z, Who::Linesman) : caller ? caller : nearestOfficial(*this, k.x, k.z, Who::Referee);
      if (lines) showSign(o, e.signal == SignalKind::Offside ? Signal::Offside : Signal::Icing, 1.8);
      else if (e.signal == SignalKind::Washout) showSign(o, Signal::Washout, 1.6);
      else if (e.signal == SignalKind::None) showSign(o, Signal::Whistle, 0.6);
      else if (e.signal == SignalKind::Highstick || e.signal == SignalKind::Handpass) showSign(o, Signal::Washout, 1.2);
      if (e.signal != SignalKind::Penalty) say(NewsKind::Call, e.text, e.team);
      dot = e.dot;
      break;
    }
    case RuleEvent::PenaltyGiven: {
      Person* p = find(e.team, e.id); Official* o = caller ? caller : nearestOfficial(*this, k.x, k.z, Who::Referee); const int minutes = e.penalty.minutes;
      if (e.served || !p || p->goalie) { // a team-mate sits for him
        Men idle; for (const auto& q : men[e.team]) if (fit(q.get()) && !q->on) idle.push_back(q.get());
        const int i = static_cast<int>(rand.next() * static_cast<double>(idle.size())); if (!idle.empty()) p = idle[static_cast<size_t>(i)];
      }
      Skater* man = p && !p->goalie ? static_cast<Skater*>(p) : nullptr; PenaltyPtr real;
      for (const PenaltyPtr& q : R.boxes[e.team]) if (q->id == e.id && q->type == e.penalty.type && !q->man) { real = q; break; }
      if (real) real->man = man;
      if (man) { man->boxed = true; man->boxedFor = real; }
      if (p) p->stats.pim += minutes;
      full(e.team);
      stats[e.team].pim += minutes; if (e.counts) stats[1 - e.team].pp++;
      showSign(o, signFor(e.penalty.type), 2.2); if (phase == Phase::Dead) hold = maxd(hold, 2.6);
      const Person* who = find(e.team, e.id);
      News& n = say(NewsKind::Penalty, e.text, e.team, who); n.minutes = minutes; n.bench = e.served && !who;
      if (!live && phase == Phase::Play) stop();
      break;
    }
    case RuleEvent::Release: {
      Skater* p = nullptr;
      for (const auto& q : men[e.team]) if (q->boxed && ((q->boxedFor ? q->boxedFor->id : -1) == e.id || q->id == e.id) && !(q->boxedFor && has(R.boxes[e.team], q->boxedFor))) { p = q.get(); break; }
      if (p) { p->boxed = false; p->boxedFor = nullptr; p->legs = maxd(p->legs, 0.8); }
      full(e.team);
      if (e.counts) say(NewsKind::Small, "Full strength", e.team);
      if (p && live && e.counts && !has(skaters, p) && count(e.team) < R.strength(e.team) + (goalies[e.team] ? 0 : 1)) { // out of the box and into the play
        place(p, BOX[e.team], 12.1, kPi); p->slot = freeSlot(e.team, p); p->on = true; p->entering = 0.4; p->shift = 0; skaters.push_back(p); line[e.team].F = -1;
      }
      break;
    }
    case RuleEvent::Goal: goal(e); break;
    case RuleEvent::NoGoal: say(NewsKind::Call, "No goal: " + e.text, e.team); showSign(nearestOfficial(*this, k.x, k.z, Who::Referee), Signal::Washout, 2); stop(); hold = 2.8; break;
    case RuleEvent::PenaltyShot: penaltyShotNext = e; break;
    case RuleEvent::Period: {
      static const char* const names[5] = { "", "the first period", "the second period", "the third period", "overtime" };
      effect(FxType::Horn).k = 0.8; stop(); phase = Phase::Break; phaseT = 0; say(NewsKind::Period, std::string("End of ") + names[std::min(4, e.period)]);
      break;
    }
    case RuleEvent::Shootout: phase = Phase::Break; phaseT = 0; shootoutNext = e.first; say(NewsKind::Period, "Shootout"); break;
    case RuleEvent::Final: done = true; winner = e.winner; if (phase != Phase::Goal) { stop(); phase = Phase::Final; phaseT = 0; } say(NewsKind::Final, "Final", e.winner); break;
    }
  }
  live = R.live; if (R.pending.empty()) caller = nullptr;
}
void Match::stop() {
  phase = Phase::Dead; phaseT = 0; hold = 1.7; live = false; Puck& k = puck;
  for (Skater* p : skaters) { p->checking = 0; p->wish.hustle = false; if (p->act && p->act->kind != Action::Shot) p->act = nullptr; }
  if (k.owner) { Skater* p = k.owner; k.owner = nullptr; k.vx = p->vx * 0.6; k.vz = p->vz * 0.6; p->noGrab = 0.3; }
  k.shot = nullptr; k.pass = nullptr;
}
void Match::goal(const RuleEvent& e) {
  const Puck& k = puck; Person* p = find(e.team, e.scorer); std::vector<Person*> as; Goalie* g = goalies[1 - e.team];
  for (const int i : e.assists) if (Person* q = find(e.team, i)) as.push_back(q);
  for (const CallKind h : { CallKind::Penalty, CallKind::Offside, CallKind::Icing }) lowerSign(*this, h);
  phase = Phase::Goal; phaseT = 0; live = false; replayed = false;
  if (p) { p->stats.g++; if (!p->goalie) p->stats.sog++; }
  for (Person* q : as) q->stats.a++;
  stats[e.team].shots++; if (g) { g->stats.shots++; g->stats.ga++; }
  if (e.text == "power play") stats[e.team].ppg++;
  for (Skater* q : skaters) { if (q->team == e.team) { q->stats.pm++; q->cheer = 1; } else q->stats.pm--; q->act = nullptr; q->leaving.reset(); }
  goalNow = GoalNow{ p, as, k.x, k.z, goalScreen, e.side, e.team, e.text };
  showSign(nearestOfficial(*this, k.x, k.z, Who::Referee), Signal::Goal, 2.4);
  Fx& f = effect(FxType::Goal); f.team = e.team; f.side = e.side;
  News& n = say(NewsKind::Goal, p ? shortName(*p->info) : std::string(clubs()[static_cast<size_t>(club[e.team])].name), e.team, p);
  n.assists.assign(as.begin(), as.end()); n.how = e.text; n.clock = e.clock; n.period = e.period;
  if (goalScreen > 0.55 && g) say(NewsKind::Head, "Goalie screened: he never saw it", e.team);
}
std::vector<Match::Seat> Match::bench() {
  std::vector<Seat> list;
  for (int s = 0; s < 2; s++) {
    std::vector<Person*> rest;
    for (const auto& p : men[s]) if (!p->boxed && !p->gone && !(p->hurt && p->hurt->severity > 1) && !has(skaters, p.get())) rest.push_back(p.get());
    for (const auto& g : keepers[s]) if (g.get() != goalies[s] && !g->gone) rest.push_back(g.get());
    for (size_t i = 0; i < rest.size(); i++) {
      Person* p = rest[i]; if (p->seat < 0) p->seat = static_cast<int>(i);
      list.push_back({ p, sgn(BENCH[s]) * (1.75 + (p->seat % 14) * 0.555), 0.24, p->seat >= 14 ? -14.9 : -13.98, 0, p->goalie });
    }
    for (size_t i = 0; i < box[s].size(); i++) if (!has(skaters, box[s][i])) list.push_back({ box[s][i], BOX[s] + (static_cast<double>(i) - 0.5) * 0.7, 0.24, 14.32, kPi, false });
  }
  return list;
}
int Match::count(int team) const { return static_cast<int>(std::count_if(skaters.begin(), skaters.end(), [&](const Skater* p) { return p->team == team && !p->leaving; })); }
Slot Match::freeSlot(int team, const Skater* p) const {
  const std::vector<Slot> want = guardsBack(p) ? std::vector<Slot>{ Slot::LD, Slot::RD, Slot::LW, Slot::RW, Slot::C } : std::vector<Slot>{ p->info->pos, Slot::C, Slot::LW, Slot::RW, Slot::LD, Slot::RD };
  for (const Slot s : want) if (std::none_of(skaters.begin(), skaters.end(), [&](const Skater* q) { return q->team == team && !q->leaving && q->slot == s; })) return s;
  return Slot::X;
}

// ---- changing on the fly -----------------------------------------------------------------------------------
void Match::changes(double dt) {
  for (int s = 0; s < 2; s++) {
    const TeamView f = teamView(*this, s); const double px = f.X(puck.x); const bool safe = ai.poss == s ? px > 1 : px > 13;
    const User* user = nullptr; for (const User& u : users) if (u.team == s) { user = &u; break; }
    Men groups[2]; for (Skater* p : skaters) if (p->team == s && !p->leaving && p->entering == 0) groups[isDefence(p->slot) ? 1 : 0].push_back(p);
    for (int gi = 0; gi < 2; gi++) {
      const Men& g = groups[gi]; if (g.empty()) continue;
      double sum = 0, shift = g[0]->shift; for (const Skater* p : g) { sum += p->legs; shift = maxd(shift, p->shift); }
      const double legs = sum / static_cast<double>(g.size()); const bool ask = changeAsk[s] > t, over = legs < 0.42 || shift > 34;
      for (Skater* p : g) p->shiftOver = over;
      if (!(ask || (over && safe && rand.next() < dt * 2.2))) continue;
      if (std::any_of(skaters.begin(), skaters.end(), [&](const Skater* p) { return p->team == s && p->leaving && isDefence(p->slot) == (gi == 1); }) || rules.noChange == s) continue;
      Men off; for (Skater* p : g) if (!(f.X(p->x) < -9 || (gi && f.X(p->x) > 16) || hyp(p->x - puck.x, p->z - puck.z) < 5 || puck.owner == p || (user && user->p == p && !ask))) off.push_back(p);
      if (off.empty()) continue;
      Men pool; for (const auto& p : men[s]) if (!p->on && fit(p.get()) && guardsBack(p.get()) == (gi == 1)) pool.push_back(p.get());
      sorted(pool, [](const Skater* a, const Skater* b) { return b->legs - a->legs - 0.0 + (b->info->a.sense - a->info->a.sense) * 0.1 < 0; });
      const Club& c = clubs()[static_cast<size_t>(club[s])]; std::vector<Men> lines; const int rows = gi ? 3 : 4, wide = gi ? 2 : 3;
      for (int r = 0; r < rows; r++) {
        Men l; for (int i = 0; i < wide; i++) { const PlayerInfo* q = gi ? &c.D[r][i] : &c.F[r][i]; for (const auto& p : men[s]) if (p->info == q) { l.push_back(p.get()); break; } }
        if (std::all_of(l.begin(), l.end(), [](const Skater* p) { return !p->on && fit(p); })) lines.push_back(l);
      }
      const auto fresh = [](const Men& l) { double v = 0; for (const Skater* p : l) v += p->legs; return v; };
      sorted(lines, [&](const Men& a, const Men& b) { return fresh(b) - fresh(a) < 0; });
      const Men* next = lines.empty() ? nullptr : &lines[0];
      for (Skater* p : off) {
        Skater* n = nullptr;
        if (next) for (Skater* q : *next) if (q->info->pos == p->slot && !q->on) { n = q; break; }
        if (!n && next) for (Skater* q : *next) if (!q->on) { n = q; break; }
        if (!n) for (Skater* q : pool) if (!q->on) { n = q; break; }
        if (!n) continue;
        n->on = true; Leaving l; l.x = BENCH[s] + rand.range(-2.6, 2.6); l.next = n; l.early = !user && rand.next() < 0.012; p->leaving = l;
      }
      if (ask) changeAsk[s] = 0;
    }
  }
  const Men now = skaters;
  for (Skater* p : now) {
    if (!p->leaving) continue;
    Leaving& l = *p->leaving;
    p->noGrab = 0.3; const double d = hyp(p->x - l.x, p->z - GATE);
    goTo(*this, p, l.x, GATE + 0.2, 0, 0, d > 2 ? 0.9 : 0.5); p->face.reset(); p->head.at(l.x, GATE, 1.2);
    if (l.next && (d < 1.5 || (l.early && d < 7))) { // over the boards comes his replacement
      Skater* n = l.next; place(n, l.x + (l.early ? 1.6 : 0.5), GATE + 0.3, 0); n->vz = 2.5; n->slot = p->slot; n->entering = 0.45; n->shift = 0; n->seen.fill(-1); skaters.push_back(n); l.next = nullptr; l.on = n;
      if (User* u = userOf(p)) u->p = n;
    }
    const auto touches = [&](const Skater* q) { return q && hyp(q->x - puck.x, q->z - puck.z) < 2.4; };
    if (l.early && !l.next && live && (touches(p) || touches(l.on))) { l.early = false; rules.tooMany(p->team, p->x, p->z); }
    if (d < 0.75 && !l.next) {
      Skater* on = l.on;
      skaters.erase(std::find(skaters.begin(), skaters.end(), p)); p->on = false; p->leaving.reset(); if (p->hurt) verdict(p);
      if (User* u = userOf(p)) u->p = on ? on : nearest(u->team);
    }
  }
}
Skater* Match::nearest(int team, const Skater* except) {
  Men list; for (Skater* p : skaters) if (p->team == team && p != except && !p->leaving && !p->hurt && !userOf(p)) list.push_back(p);
  if (Skater* p = leastOf(list, [&](const Skater* q) { return reachTime(*q, puck.x, puck.z); })) return p;
  for (Skater* p : skaters) if (p->team == team && !p->hurt) return p;
  for (Skater* p : skaters) if (p->team == team) return p;
  return nullptr;
}

// ---- an empty net ---------------------------------------------------------------------------------------------
bool Match::wantsExtra(int team) const {
  const int behind = rules.score[1 - team] - rules.score[team]; const double c = rules.clock;
  if (pullAsk[team] > 0) return true;
  if (std::any_of(users.begin(), users.end(), [&](const User& u) { return u.team == team; })) return false;
  return rules.period >= 3 && !rules.isOvertime() && ((behind == 1 && c < 95) || (behind == 2 && c < 170));
}
void Match::empties() {
  for (int s = 0; s < 2; s++) {
    Goalie* g = goalies[s]; if (!g) continue;
    const TeamView f = teamView(*this, s);
    const bool delayed = std::any_of(rules.pending.begin(), rules.pending.end(), [&](const PenaltyPtr& p) { return p->team != s; }) && puck.owner && puck.owner->team == s;
    if (!g->pulled && g->state != Goalie::Covering && (delayed || (wantsExtra(s) && ai.poss == s && f.X(puck.x) > -2))) { g->pulled = true; g->benchX = BENCH[s]; }
    if (g->pulled && hyp(g->x - g->benchX, g->z - GATE) < 1.6) {
      goalies[s] = nullptr;
      Men list; for (const auto& p : men[s]) if (!p->on && fit(p.get()) && !guardsBack(p.get())) list.push_back(p.get());
      sorted(list, [](const Skater* a, const Skater* b) { return b->info->a.acc + b->legs * 0.3 - a->info->a.acc - a->legs * 0.3 < 0; });
      if (!list.empty() && count(s) < rules.strength(s) + 1) {
        Skater* n = list[0]; place(n, g->benchX, GATE + 0.3, 0); n->vz = 3; n->slot = Slot::X; n->on = true; n->entering = 0.4; n->shift = 0; skaters.push_back(n);
        say(NewsKind::Small, "Goalie to the bench: extra attacker", s);
      }
    }
  }
}

// ---- one on one: penalty shots and the shootout -------------------------------------------------------------------
void Match::startPenaltyShot(int team, int id) {
  Person* named = id >= 0 ? find(team, id) : nullptr; Skater* p = named && !named->goalie ? static_cast<Skater*>(named) : nullptr;
  if (!p) {
    Men list; for (const auto& q : men[team]) if (fit(q.get()) && !q->shotDone) list.push_back(q.get());
    sorted(list, [](const Skater* a, const Skater* b) { return b->a.hands + b->a.acc - a->a.hands - a->a.acc < 0; });
    p = list.empty() ? men[team][0].get() : list[0];
  }
  const double d = dir(team);
  p->shotDone = true; shooter = p; phase = Phase::One; phaseT = 0; cut++; skaters = { p }; p->on = true; dropper = nullptr; shotOver.reset(); shotHad = false; goalNow.reset(); ready = true;
  place(p, -d * 7.5, 0, fatan2(d, 0)); p->slot = Slot::C; p->legs = 1; p->seen.fill(-1); p->solo.reset();
  puck = Puck(); lastTouch = nullptr;
  for (int s = 0; s < 2; s++) { goalies[s] = keepers[s][static_cast<size_t>(inGoal[s])].get(); sendHome(goalies[s]); }
  for (Net& n : nets) n.off = false;
  for (User& u : users) if (u.team == team) { u.p = p; u.idle = 0; } else u.p = nullptr;
  for (const auto& o : officials) { const int i = o->idx; o->vx = o->vz = 0; o->x = i < 2 ? d * (i ? 27.4 : 14) : d * 3 * (i == 2 ? -1 : 1); o->z = i < 2 ? (i ? 4.6 : -10) : (i == 2 ? 11 : -11); o->h = fatan2(-o->x, -o->z); }
}
void Match::endShot(bool scored) {
  if (shotOver) return;
  shotOver = ShotOver{ scored, t }; shootLive = false; Skater* p = shooter;
  if (scored) { p->cheer = 1; Fx& f = effect(FxType::Goal); f.team = p->team; f.side = dir(p->team); }
  effect(FxType::Whistle); phase = Phase::After; phaseT = 0;
  News& n = say(scored ? NewsKind::Goal : NewsKind::Call, scored ? shortName(*p->info) : "No goal", p->team, p);
  n.how = rules.shootout ? "shootout" : "penalty shot"; n.clock = rules.clock; n.period = rules.period;
}
void Match::oneOnOne(double dt) {
  const Skater* p = shooter; const Puck& k = puck; const double d = dir(p->team), X = k.x * d;
  if (phase == Phase::One && phaseT > 1.1) { phase = Phase::Shot; phaseT = 0; shootLive = true; ready = false; effect(FxType::Whistle); }
  if (phase != Phase::Shot) return;
  if (k.owner == p) shotHad = true;
  const bool gone = shotHad && !k.owner && !k.held && ((k.free > 0.3 && lastTouch != p) || k.free > 1.4);
  if ((X > GOAL + 0.3 && !k.inNet) || phaseT > 16 || (gone && (k.vx * d < 1 || k.free > 0.9)) || (X < -12 && k.owner)) endShot(false);
  if (k.owner == p && k.vx * d < -1.2 && X > 9) { backing += dt; if (backing > 0.35) endShot(false); } else backing = 0;
}
/** The computer's shooter: in with speed, one move, then forehand, backhand or a quick shot. */
void Match::aiShooter(Skater* p, double dt) {
  const Puck& k = puck; const double d = dir(p->team), X = p->x * d; const Goalie* g = goalies[1 - p->team];
  if (!p->solo) { Skater::ShotPlan s{}; s.side = rand.next() < 0.5 ? -1 : 1; s.shoot = rand.next() < 0.45; s.at = rand.range(5.2, 8.5); p->solo = s; }
  const Skater::ShotPlan s = *p->solo; const bool carries = k.owner == p; const double dist = GOAL - X;
  p->face.reset(); p->protect = 0; p->head.up = X < 16; p->head.at(X < 14 ? d * GOAL : k.x, 0, X < 14 ? 0.8 : 0);
  if (!carries && !p->act) { p->wish.x = k.x - p->x; p->wish.z = k.z - p->z; const double l = orOne(hyp(p->wish.x, p->wish.z)); p->wish.x /= l; p->wish.z /= l; p->wish.hustle = false; return; }
  const double zt = !s.shoot ? (dist > 6 ? s.side * 2.0 : dist > 2.6 ? s.side * 0.4 : -s.side * 1.25) : s.side * (dist > 12 ? 2.8 : 1.6), xt = d * (X + 4), dx = xt - p->x, dz = zt - p->z, l = orOne(hyp(dx, dz));
  const double sp = dist > 14 ? 0.9 : !s.shoot ? 0.62 : 0.72; p->wish.x = dx / l * sp; p->wish.z = dz / l * sp; p->wish.hustle = X < 4;
  p->deke = damp(p->deke, carries && dist < 9 && !s.shoot ? (dist > 3.0 ? 0.5 * fsin(t * 6.5) : -s.side * d * p->hand * 0.85) : 0.18 * fsin(t * 6), 12, dt);
  if (p->act && p->act->kind == Action::Shot) { if (p->act->phase == Action::Load && t > p->fireAt) fireShot(*this, p, 0.8); return; }
  if (!carries) return;
  const Chance c = chance(*this, p->team, k.x, k.z);
  if (s.shoot && dist < s.at) { startShot(*this, p, ShotKind::Wrist, c.aim); p->fireAt = t + 0.2; }
  if (!s.shoot && dist < 2.35) { const bool low = g->s[spec::P + 1] < 0.6; startShot(*this, p, ShotKind::Snap, { clampd(k.z * 1.2, -0.8, 0.8), low ? 0.85 : 0.1 }); p->fireAt = t + 0.03; }
}

// ---- everyone who is not playing right now ------------------------------------------------------------------------
void Match::stage(Skater* p, double dt) {
  const Puck& k = puck; p->deke = p->dekeF = p->protect = 0; p->guard.reset(); p->head.up = false;
  if (phase == Phase::Setup || phase == Phase::Set || phase == Phase::Draw) {
    if (!p->post) { p->wish.x = p->wish.z = 0; return; }
    const Skater::Post s = *p->post; const double d = hyp(p->x - s.x, p->z - s.z); goTo(*this, p, s.x, s.z, 0, 0, 0.45); p->wish.hustle = false; p->face.reset(); if (d < 1.8) p->face = s.h;
    if (p == drawers[0] || p == drawers[1]) { p->head.at(dot.x, dot.z, 0.1); if (d < 0.8) { p->crouch = damp(p->crouch, 0.13, 6, dt); p->pitch = damp(p->pitch, 0.22, 6, dt); } }
    else p->head.at(k.x, k.z, 0.6);
    return;
  }
  if ((phase == Phase::Dead || phase == Phase::Goal) && tend(p, dt)) return;
  p->wish.hustle = false; p->wish.brake = false; p->face.reset(); p->crouch = damp(p->crouch, 0, 5, dt); p->pitch = damp(p->pitch, 0, 5, dt);
  if ((phase == Phase::Goal && goalNow && p->team == goalNow->team) || (phase == Phase::Final && p->team == winner)) {
    const Person* w = phase == Phase::Final ? static_cast<Person*>(goalies[winner]) : goalNow->who; if (!w) w = p;
    const double i = static_cast<double>(std::find(skaters.begin(), skaters.end(), p) - skaters.begin());
    if (p == w) { const Boards b = boards(p->x, p->z); p->wish.x = -b.nx * 0.55 + fsin(p->h) * 0.25; p->wish.z = -b.nz * 0.55 + fcos(p->h) * 0.25; if (b.d < 1.6) p->wish.x = p->wish.z = 0; p->cheer = 1; p->head.at(p->x + fsin(p->h) * 5, p->z + fcos(p->h) * 5, 1.7); }
    else { const double a = i * 1.3; goTo(*this, p, w->x + fcos(a) * 1.05, w->z + fsin(a) * 1.05, w->vx, w->vz, 0.9); p->cheer = hyp(p->x - w->x, p->z - w->z) < 4 ? 1 : 0.6; if (hyp(p->x - w->x, p->z - w->z) < 2) p->face = fatan2(w->x - p->x, w->z - p->z); p->head.at(w->x, w->z, 1.7); }
    return;
  }
  p->cheer = maxd(0, p->cheer - dt); p->wish.x = p->wish.z = 0;
  if (phase == Phase::Goal || phase == Phase::Final) { p->head.at(p->x + fsin(p->h) * 1.3, p->z + fcos(p->h) * 1.3, 0.2); return; }
  if (phaseT > 0.6 && !p->leaving) { p->wish.x = -p->x * 0.004; p->wish.z = -0.05; }
  p->head.at(k.x, k.z, k.y);
}

// ---- one step -------------------------------------------------------------------------------------------------------
void Match::step(double dt) {
  Rules& R = rules; Puck& k = puck; phaseT += dt; live = R.live;
  if (phase == Phase::Setup) {
    if ((phaseT > 1.0 && std::all_of(skaters.begin(), skaters.end(), [](const Skater* p) { return !p->post || hyp(p->x - p->post->x, p->z - p->post->z) < 0.5; })) || phaseT > 2.6) { phase = Phase::Set; phaseT = 0; }
    handPuck(dropper);
  } else if (phase == Phase::Set) {
    handPuck(dropper);
    if (phaseT > setFor) { phase = Phase::Draw; phaseT = 0; k.hand.reset(); k.y = 0.86; k.vy = 0; effect(FxType::Drop, k.x, k.z, 0); }
  } else if (phase == Phase::Draw) {
    const double q = mind(1, phaseT / 0.40); k.hand = Vec3{ dot.x, 0.86 * (1 - q * q), dot.z };
    if (q >= 1) settleDraw();
  }
  const bool play = phase == Phase::Play || phase == Phase::Shot;
  if (phase == Phase::Play) { if (tick % 6 == 0) readPlay(*this); changes(dt); empties(); }
  const int before = cut; const Men start = skaters; // a third false start lines everybody up again in the middle of this
  for (size_t i = 0;; i++) {
    const Men& list = cut == before ? skaters : start; if (i >= list.size()) break;
    Skater* p = list[i];
    if (p->entering != 0) p->entering = maxd(0, p->entering - dt);
    if (live) { p->shift += dt; p->stats.toi += dt; }
    if (p->hurt && play) { nurse(p); continue; }
    if (p->leaving && phase == Phase::Play) continue;
    User* u = userOf(p);
    if (k.owner == p) p->lostAt = t;
    if (u && !u->automatic && u->idle < 6 && play) control(*this, *u, dt, false);
    else if (!play) { stage(p, dt); if (u) control(*this, *u, dt, true); }
    else if (phase == Phase::Shot) { if (p == shooter) aiShooter(p, dt); if (u) control(*this, *u, dt, true); }
    else { think(*this, p, dt); if (u) control(*this, *u, dt, true); }
  }
  if (phase == Phase::Play) for (User& u : users) if (u.p && !has(skaters, u.p)) u.p = nearest(u.team);
  for (const auto& o : officials) officiate(*this, o.get(), dt);
  simStep(*this, dt);
  if (live) { R.step(dt, view()); stats[std::max(0, ai.poss)].attack += std::fabs(k.x) > BLUE ? dt : 0; jam(); }
  if (phase == Phase::One || phase == Phase::Shot) oneOnOne(dt);
  hear();
  for (auto& l : men) for (const auto& p : l) if (!p->on || !live) p->legs = mind(1, p->legs + tune.restBench * dt * (p->on ? 0.6 : 1));
  for (Net& n : nets) { n.shake = maxd(0, n.shake - dt); if (n.off) { n.pushX *= 0.97; n.pushZ *= 0.97; } }
  if (tick % 60 == 0) heal();
  flow();
}
void Match::handPuck(const Official* o) {
  puck.hand = Vec3{ dot.x, 0.86, dot.z - 0.02 };
  if (o && hyp(o->x - dot.x, o->z - dot.z) > 1.8) puck.hand = Vec3{ o->x, 1.0, o->z + 0.4 };
}
void Match::jam() { // tied up along the boards or under a pile
  const Puck& k = puck; if (k.owner || k.held || k.still < 2.4) return;
  if (std::count_if(skaters.begin(), skaters.end(), [&](const Skater* p) { return hyp(p->x - k.x, p->z - k.z) < 1.3; }) >= 2) rules.freeze(ai.poss < 0 ? 0 : ai.poss, -1, k.x, k.z, false, false);
}
RuleView Match::view() const {
  const Puck& k = puck; RuleView v; v.puckX = k.x; v.puckZ = k.z; v.puckVx = k.vx;
  if (k.owner) { v.carried = true; v.carrierTeam = k.owner->team; v.carrierId = k.owner->id; }
  if (rules.icing && rules.icing->crossed) {
    double best = 0;
    for (int s = 0; s < 2; s++) {
      const Skater* first = nullptr; double least = 0;
      for (const Skater* p : skaters) if (p->team == s && !p->leaving && !p->down && !p->hurt) { const double r = reachTime(*p, k.x, k.z); if (!first || r < least) { first = p; least = r; } }
      if (first && (!v.race || least < best)) { v.race = true; v.raceX = first->x; v.raceTeam = s; best = least; }
    }
  }
  for (int s = 0; s < 2; s++) v.goalieOut[s] = goalies[s] && goalies[s]->state == Goalie::Playing;
  for (const Skater* p : skaters) { const double c = fcos(p->h) * 0.17; v.men.push_back({ p->team, p->id, p->x, p->z, p->x + c, p->x - c }); }
  return v;
}
/** Move the evening along between plays. The screen holds it by setting wait. */
void Match::flow() {
  if (wait) return;
  if (phase == Phase::Dead && phaseT > hold) {
    if (penaltyShotNext) { const RuleEvent e = *penaltyShotNext; penaltyShotNext.reset(); penaltyShotDot = dot; startPenaltyShot(e.team, e.id); }
    else faceoff(rules.dot ? *rules.dot : dot, false);
  }
  if (phase == Phase::Goal && phaseT > 3.6) { if (done) { phase = Phase::Final; phaseT = 0; } else faceoff(DOTS[0], false); }
  if (phase == Phase::Break && phaseT > 9) next();
  if (phase == Phase::After && phaseT > 2.4) {
    const bool scored = shotOver && shotOver->goal; Skater* p = shooter;
    if (rules.shootout) { rules.shootoutResult(scored); hear(); if (!rules.over) startPenaltyShot(rules.shootout->turn, -1); return; }
    if (scored) { rules.score[p->team]++; p->stats.g++; p->stats.sog++; stats[p->team].shots++; if (rules.isOvertime()) { rules.finish(); hear(); return; } }
    faceoff(scored ? DOTS[0] : nearestDot(dir(p->team) * DOT_X, orOne(penaltyShotDot.z)), false);
  }
}
void Match::next() {
  if (phase != Phase::Break) return;
  if (rules.shootout && shootoutNext) { shootoutNext.reset(); startPenaltyShot(rules.shootout->turn, -1); return; }
  for (auto& l : men) for (const auto& p : l) p->legs = 1;
  const Rules::Next r = rules.nextPeriod(); hear();
  if (r == Rules::Next::Shootout) { shootoutNext.reset(); phase = Phase::Break; startPenaltyShot(rules.shootout->turn, -1); }
  else if (r != Rules::Next::Final) faceoff(DOTS[0], true);
}
/** Three stars from what they did. */
std::vector<Person*> Match::stars() {
  struct Star { Person* p; double v; };
  std::vector<Star> all;
  for (const auto& l : men) for (const auto& p : l) { const Stats& s = p->stats; all.push_back({ p.get(), s.g * 3 + s.a * 2 + s.sog * 0.25 + s.hits * 0.12 + s.blk * 0.2 + s.pm * 0.3 }); }
  for (const auto& l : keepers) for (const auto& g : l) if (g->stats.shots) all.push_back({ g.get(), g->stats.saves * 0.28 - g->stats.ga * 1.1 + g->stats.big * 0.5 + (g->stats.ga == 0 ? 3 : 0) });
  for (Star& s : all) if (s.p->team == winner) s.v += 0.8;
  sorted(all, [](const Star& a, const Star& b) { return b.v < a.v; });
  std::vector<Person*> best; for (size_t i = 0; i < 3 && i < all.size(); i++) best.push_back(all[i].p);
  return best;
}

/** The two centres' sticks at the drop. */
void drawStep(Match&, Skater* p, Action& a, double dt) {
  a.t += dt; p->crouch = damp(p->crouch, a.t < 0.3 ? 0.13 : 0, 9, dt); p->pitch = damp(p->pitch, a.t < 0.25 ? 0.2 : 0, 9, dt); p->ty = 0;
  if (a.aimed && a.t < 0.22) { const double r = wrap(a.way - p->h), k = ease(a.t / 0.18); p->ts = mix(0.05, fsin(r) * p->hand * 0.9, k); p->tf = mix(0.9, 0.55 + 0.4 * fcos(r), k); }
  else { p->ts = 0.2; p->tf = 0.95; }
  if (a.t > 0.42) p->act = nullptr; // this may be the last hold on the action: nothing after it
}

} // namespace fsh
