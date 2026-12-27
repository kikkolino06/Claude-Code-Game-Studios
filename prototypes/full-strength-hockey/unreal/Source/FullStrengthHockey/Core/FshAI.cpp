// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
// How the computer's skaters think. Ten times a second each bench reads the play and gives every
// skater a job (breakout, rush lane, cycle, power-play shape, forecheck, gap, coverage, box).
// Each skater then acts on what his own head has seen: he passes only to somebody he has looked
// at, and an opponent he has not noticed is not in his plans. Difficulty changes how fast and how
// well he reads the play, never how fast he skates or how the puck behaves.
#include "FshMatch.h"
#include <algorithm>

namespace fsh {

using namespace rink;

namespace {

using Men = std::vector<Skater*>;
using Jobs = std::vector<JobPtr>;

/** 0 beginner to 1 professional: how well this team's computer skaters read the play. */
double wit(const Match& W, int t) { return sat(0.34 + 0.22 * W.level(t)); }
bool defends(const Skater* p) { return isDefence(p->slot); }
constexpr unsigned kCentre = 1u << static_cast<int>(Slot::C), kPair = 1u << static_cast<int>(Slot::LD) | 1u << static_cast<int>(Slot::RD);

template <class T, class Key> void sortBy(std::vector<T>& v, Key key) { std::stable_sort(v.begin(), v.end(), [&](const T& a, const T& b) { return key(a) < key(b); }); }
template <class T, class Test> std::vector<T> only(const std::vector<T>& v, Test ok) { std::vector<T> r; for (const T& a : v) if (ok(a)) r.push_back(a); return r; }
template <class T> bool has(const std::vector<T>& v, const T& a) { return std::find(v.begin(), v.end(), a) != v.end(); }
Jobs join(Jobs a, const Jobs& b) { a.insert(a.end(), b.begin(), b.end()); return a; }

struct Extra { double vx = 0, vz = 0, urgency = -1; bool screen = false, gap = false; const Skater* mark = nullptr; int key = 0; unsigned like = 0; };
/** Makes jobs from places in a team's own view. */
struct Placer {
  TeamView f; double urgency; bool watch;
  JobPtr operator()(double X, double S, Job::Kind kind, const Extra& e = {}) const {
    auto j = std::make_shared<Job>();
    j->kind = kind; j->x = f.x(X); j->z = f.z(S); j->vx = e.vx; j->vz = e.vz; j->urgency = e.urgency < 0 ? urgency : e.urgency;
    j->screen = e.screen; j->watch = watch; j->gap = e.gap; j->mark = e.mark; j->key = e.key; j->like = e.like;
    return j;
  }
};

// ---- reading the play ----------------------------------------------------------------------
/** Where a loose puck will be, every tenth of a second for the next three. */
std::vector<PathPoint> path(const Puck& k) {
  std::vector<PathPoint> out; double x = k.x, z = k.z, vx = k.vx, vz = k.vz, y = k.y, vy = k.vy;
  for (int i = 0; i <= 30; i++) {
    out.push_back({ x, z, y });
    const double v = hyp(vx, vz), f = v > 0 ? maxd(0, v - tune.iceFriction * 0.1) / v : 0;
    vx *= f; vz *= f; x += vx * 0.1; z += vz * 0.1; vy -= 0.981; y = maxd(0, y + vy * 0.1);
    if (y == 0) vy = 0;
    const Boards b = boards(x, z);
    if (b.d < 0.05) {
      x += b.nx * (0.05 - b.d); z += b.nz * (0.05 - b.d);
      const double vn = vx * b.nx + vz * b.nz;
      if (vn < 0) { const double e = 1 + tune.boardBounce / (1 - vn / 28); vx -= e * vn * b.nx; vz -= e * vn * b.nz; vx *= 0.94; vz *= 0.94; }
    }
    for (const double s : { -1.0, 1.0 }) if ((x - s * GOAL) * s > 0 && (x - s * GOAL) * s < NET_D && std::fabs(z) < 0.85) { vx *= 0.1; vz *= 0.1; }
  }
  return out;
}
Meeting meetPuck(const Skater& p, const std::vector<PathPoint>& way) {
  for (size_t i = 0; i < way.size(); i++) { const double t = static_cast<double>(i) * 0.1; if (way[i].y < 0.5 && reachTime(p, way[i].x, way[i].z) <= t + 0.02) return { t, way[i].x, way[i].z }; }
  const PathPoint& e = way.back();
  return { 3 + reachTime(p, e.x, e.z) * 0.5, e.x, e.z };
}

/** Hand out spots so that the whole group skates the least; ties go to who was there already. */
struct Filler {
  const Men& men; const Jobs& spots;
  std::vector<int> pick, best; std::vector<bool> used; double least = 1e9;
  void go(size_t i, double c) {
    if (c >= least) return;
    if (i == men.size()) { least = c; best = pick; return; }
    for (size_t j = 0; j < spots.size(); j++) if (!used[j]) {
      const Job& s = *spots[j]; const Skater& m = *men[i];
      const double cost = hyp(s.x - m.x, s.z - m.z) + (m.job && m.job->kind == s.kind ? -1.8 : 0) + (s.like && !(s.like >> static_cast<int>(m.slot) & 1u) ? 3 : 0);
      used[j] = true; pick[i] = static_cast<int>(j); go(i + 1, c + cost + 2); used[j] = false;
    }
    if (men.size() > spots.size()) { pick[i] = -1; go(i + 1, c + 30); }
  }
};
void fill(const Men& men, const Jobs& spots) {
  if (men.empty() || spots.empty()) return;
  Filler f{ men, spots, std::vector<int>(men.size(), -1), {}, std::vector<bool>(spots.size(), false) };
  f.go(0, 0);
  if (!f.best.empty()) for (size_t i = 0; i < men.size(); i++) if (f.best[i] >= 0) men[i]->job = spots[static_cast<size_t>(f.best[i])];
}

// ---- worth of things ------------------------------------------------------------------------------
/** What holding the puck at a spot is worth, in goals. */
double worth(double X, double S) {
  return X > 7.9 ? 0.026 + 0.055 * fexp(-hyp(X - 23, S * 0.8) / 7) : X > -7.6 ? 0.010 + 0.0011 * (X + 7.6) : 0.004 - 0.0008 * maxd(0, -X - 7.6) * (std::fabs(S) < 5 ? 1.3 : 0.6);
}
/** Will a pass get through the sticks he knows about? all: every stick there is. */
double through(const Match& W, const Skater& p, double tx, double tz, double v, bool saucer, bool all) {
  const Puck& k = W.puck; const double L = hyp(tx - k.x, tz - k.z);
  double ok = 1;
  for (const Skater* o : W.skaters) {
    if (o->team == p.team || o->down) continue;
    if (!all && lastSaw(p, *o, W) > 1.4) continue; // he does not know that man is there
    const SegHit s = segDist(o->x + o->vx * 0.15, o->z + o->vz * 0.15, k.x, k.z, tx, tz); const double when = s.t * L / v;
    const double reach = (saucer && s.t > 0.12 && s.t < 0.75 ? 0.75 : 1.5) + 1.7 * mind(0.9, when); // his stick, and the step he has time for
    if (s.t < 0.02) continue;
    ok *= 1 - 0.95 * sat((reach - s.d) / 1.05);
  }
  const Goalie* g = W.goalies[1 - p.team];
  if (g && segDist(g->x, g->z, k.x, k.z, tx, tz).d < 0.9) ok *= 0.25;
  for (const double s : { -1.0, 1.0 }) for (int i = 1; i < 6; i++) {
    const double x = k.x + (tx - k.x) * i / 6, z = k.z + (tz - k.z) * i / 6, e = (x - s * GOAL) * s;
    if (e > -0.1 && e < NET_D && std::fabs(z) < POST + 0.1) return 0;
  }
  return ok * (L < 2.2 ? 0.5 : 1) * (1 - 0.35 * sat((L - 14) / 16));
}

// ---- the bench's plan: with the puck ----------------------------------------------------------
void attack(Match& W, int t, const Men& us, Skater* c) {
  using J = Job;
  const TeamView f = teamView(W, t); const Puck& k = W.puck; const double px = f.X(k.x), ps = f.S(k.z), side = sgn(orOne(ps)); const int adv = W.rules.advantage(t);
  const Men men = only(us, [&](Skater* p) { return p != c; }), D = only(men, defends), Fw = only(men, [](Skater* p) { return !defends(p); });
  const Placer sp{ f, 0.5, false };
  const bool zone = W.rules.inZone[t] || px > BLUE_IN, extra = us.size() >= 6, pointMan = c && defends(c);
  if (zone) {
    const double sway = fsin(W.t * 0.55 + t) * 0.9;
    if (adv > 0 || extra) { // the umbrella
      const Jobs all = { sp(9.8, side * 1.0 + sway, J::Top), sp(18.6, 8.6, J::HalfL), sp(18.6, -8.6, J::HalfR), sp(24.75, -side * 0.45, J::Net, { .screen = true }), sp(19.4 + sway, -side * 1.0, J::Bumper), sp(26.0, side * 6.5, J::Low) };
      Jobs list = only(all, [&](const JobPtr& q) { return !c || hyp(q->x - c->x, q->z - c->z) > 4.2; });
      if (list.size() > men.size()) list.resize(men.size());
      fill(men, list);
      return;
    }
    Jobs front, back;
    if (px > 21.5) { front = { sp(24.9, -side * 1.15, J::Net, { .screen = true }), sp(19.4 + sway, side * 1.8, J::SlotMan), sp(22.6, side * 9.6, J::Support) }; back = { sp(11.2, side * 8.4, J::PointS), sp(9.4, -side * 3.2, J::PointW) }; }
    else if (px > 14.5) { front = { sp(24.8, -side * 0.8, J::Net, { .screen = true }), sp(20.6, -side * 3.4 + sway, J::SlotMan), sp(25.4, side * 7.4, J::Low) }; back = { sp(9.6, side * 5.2, J::PointS), sp(10.4, -side * 5.6, J::PointW) }; }
    else { front = { sp(24.75, side * 0.45, J::Net, { .screen = true }), sp(21.0, -side * 5.6 + sway, J::SlotMan), sp(19.6, side * 9.4, J::Low) }; back = { sp(9.3, -side * 5.4, J::PointW), sp(9.3, side * 5.4, J::PointS) }; }
    if (us.size() <= 3) { front = { sp(23.0, -side * 4.2 + sway, J::SlotMan), sp(15.5, -side * 1.0, J::High) }; back = { sp(13.5, -side * 2.0, J::High), sp(23, -side * 4.2, J::SlotMan) }; }
    if (pointMan && px > 13) back.insert(back.begin(), sp(10.2, side * 6, J::Cover)); // a forward minds the point
    fill(Fw, Fw.size() > front.size() ? join(front, back) : front);
    fill(D, only(back, [&](const JobPtr& q) { return std::none_of(Fw.begin(), Fw.end(), [&](const Skater* p) { return p->job == q; }); }));
    if (pointMan && D.size() < 2 && Fw.size() > 2) {
      Men order = Fw; sortBy(order, [&](const Skater* p) { return f.X(p->x); });
      for (const JobPtr& q : back) if (std::none_of(D.begin(), D.end(), [&](const Skater* p) { return p->job == q; })) { order[0]->job = q; break; }
    }
    return;
  }
  const double speed = c ? maxd(0, c->vx * f.d) : 2, line = BLUE - 0.45; // nobody over the line before the puck
  const auto cap = [&](double X) { return mind(X, px > line - 0.6 ? px - 0.2 : line); };
  if (px > -9.5) { // the rush: fill three lanes, a defenceman trails
    const double lanes[3] = { 7.8, 0, -7.8 }; double mine = 0;
    for (const double s : lanes) if (std::fabs(s - ps) < std::fabs(mine - ps)) mine = s;
    Jobs spots;
    for (int i = 0; i < 3; i++) if (lanes[i] != mine) spots.push_back(sp(cap(px + (std::fabs(lanes[i]) > 1 ? 2.6 : 0.8)), lanes[i], i == 0 ? J::Lane0 : i == 1 ? J::Lane1 : J::Lane2, { .vx = f.d * speed * 0.9, .urgency = 0.8 }));
    if (extra) spots.push_back(sp(cap(px - 1.5), -ps * 0.4, J::LaneX, { .vx = f.d * speed * 0.8 }));
    if (Fw.size() > spots.size()) spots.push_back(sp(px - 6, 0, J::Trail, { .vx = f.d * speed * 0.8 }));
    fill(Fw, spots);
    fill(D, { sp(mind(px - 5.5, 6.8), -side * 2.4, J::Trail, { .vx = f.d * speed * 0.8 }), sp(mind(px - 9, 4), side * 2.4, J::Last, { .vx = f.d * speed * 0.7 }) });
    return;
  }
  // coming out of our own end
  Jobs front;
  if (pointMan || px < -21.5) front = { sp(-17.6, side * 11.0, J::Wall), sp(-19.6 + 2 * fsin(W.t * 0.8), side * 2.4, J::Swing, { .vx = f.d * 2, .like = kCentre }), sp(cap(-6.5), -side * 5.6, J::Stretch) };
  else front = { sp(px + 0.8, ps - side * 6.6, J::Support, { .vx = f.d * speed, .like = kCentre }), sp(cap(px + 10), -side * 4.4, J::Stretch, { .vx = f.d * speed * 0.6 }), sp(px + 5, side * 10.6, J::Wall, { .vx = f.d * speed * 0.6 }) };
  if (Fw.size() > 3) front.push_back(sp(cap(2), 0, J::Stretch2));
  fill(Fw, front);
  fill(D, { sp(maxd(-26.0, px - 4.5), -side * 4.6, J::Partner), sp(maxd(-24.6, px - 6), side * 2.6, J::Net2) });
}

/** Slide each open man a stride or two to where the puck can actually get to him. */
void getOpen(Match& W, int t, const Men& us, const Skater* c) {
  if (!c || W.puck.owner != c) return;
  static const double steps[9][2] = { { 0, 0 }, { 2.4, 0 }, { -2.4, 0 }, { 0, 2.4 }, { 0, -2.4 }, { 1.8, 2.6 }, { -1.8, -2.6 }, { 1.8, -2.6 }, { -1.8, 2.6 } };
  for (Skater* p : us) {
    const JobPtr j = p->job;
    if (!j || p == c) continue;
    switch (j->kind) { case Job::Net: case Job::Net2: case Job::Gap: case Job::GapS: case Job::GapW: case Job::Last: case Job::Tag: continue; default: break; }
    double bx = j->x, bz = j->z, bv = -9;
    for (const auto& o : steps) {
      const Spot at = inside(j->x + o[0], j->z + o[1], 1.0); const double X = at.x * W.dir(t);
      if (W.rules.inZone[t] ? X < BLUE_IN + 0.4 : X > BLUE - 0.35 && j->x * W.dir(t) <= BLUE - 0.35) continue;
      const double L = hyp(at.x - W.puck.x, at.z - W.puck.z); double room = 6;
      for (const Skater* q : W.skaters) if (q->team != t && !q->down) room = mind(room, hyp(q->x - at.x, q->z - at.z));
      const double v = through(W, *c, at.x, at.z, passSpeedFor(L), false, true) + 0.05 * room - 0.045 * hyp(o[0], o[1]) + (p->openAt && hyp(p->openAt->x - at.x, p->openAt->z - at.z) < 1.2 ? 0.10 : 0);
      if (v > bv) { bv = v; bx = at.x; bz = at.z; }
    }
    p->openAt = Spot{ bx, bz };
    auto moved = std::make_shared<Job>(*j); moved->x = bx; moved->z = bz; p->job = moved;
  }
}

// ---- and without it ---------------------------------------------------------------------------
JobPtr onCarrier(const Puck& k, const Skater* c, bool zone) {
  auto j = std::make_shared<Job>();
  j->kind = Job::Press; j->x = c ? c->x : k.x; j->z = c ? c->z : k.z; j->vx = c ? c->vx : 0; j->vz = c ? c->vz : 0; j->urgency = 1; j->press = true; j->watch = true; j->zone = zone;
  return j;
}
/** Killing a penalty: a box that leans towards the puck, and only one man chases. */
void box(const Match& W, const Men& us, const Skater* c, const Placer& sp, double px, double ps) {
  using J = Job;
  const double lean = clampd(ps * 0.30, -2.6, 2.6), deep = clampd((px + 17) * 0.35, -2.4, 2.4);
  Jobs spots;
  if (us.size() >= 4) spots = { sp(-16.6 + deep, 3.7 + lean, J::BoxHL), sp(-16.6 + deep, -3.7 + lean, J::BoxHR), sp(-23.6 + deep * 0.4, 2.7 + lean * 0.8, J::BoxLL, { .like = kPair }), sp(-23.6 + deep * 0.4, -2.7 + lean * 0.8, J::BoxLR, { .like = kPair }) };
  else spots = { sp(-17.0 + deep, lean, J::TriH), sp(-23.4, 2.5 + lean * 0.7, J::TriL, { .like = kPair }), sp(-23.4, -2.5 + lean * 0.7, J::TriR, { .like = kPair }) };
  if (us.size() > 4) spots.push_back(sp(-20, lean, J::BoxM));
  fill(us, spots);
  if (us.empty()) return;
  Men order = us; sortBy(order, [&](const Skater* p) { return reachTime(*p, c ? c->x : W.puck.x, c ? c->z : W.puck.z); });
  const double d = hyp(order[0]->x - W.puck.x, order[0]->z - W.puck.z);
  if (d < 4.6 || (!c && d < 8)) order[0]->job = onCarrier(W.puck, c, true);
}
void defend(Match& W, int t, const Men& us, const Men& foe, Skater* c) {
  using J = Job;
  const TeamView f = teamView(W, t); const Puck& k = W.puck; const double px = f.X(c ? c->x : k.x), ps = f.S(c ? c->z : k.z), side = sgn(orOne(ps)); const int adv = W.rules.advantage(t);
  const Placer sp{ f, 0.6, true };
  const Men D = only(us, defends), Fw = only(us, [](Skater* p) { return !defends(p); });
  const double cvx = c ? f.X(c->vx) : 0; const bool late = W.rules.period >= 3 && W.rules.clock < 240 && W.rules.score[t] < W.rules.score[1 - t];
  const double press = clubs()[static_cast<size_t>(W.club[t])].press + (late ? 0.35 : 0) - (adv < 0 ? 0.5 : 0);
  const auto goalside = [&](const Skater* q, double r) { const double gx = -GOAL, X = f.X(q->x), S = f.S(q->z), l = orOne(hyp(gx - X, S)); return Spot{ X + (gx - X) / l * r, S - S / l * r }; };
  const auto toPuck = [&](const Skater* p) { return hyp(p->x - k.x, p->z - k.z); };
  if (px > 7.2) { // forecheck
    Men order = Fw; sortBy(order, toPuck); const bool waits = press < 0.25 || (px < 13 && press < 0.5);
    for (size_t i = 0; i < order.size(); i++) {
      if (i == 0) order[i]->job = waits ? sp(maxd(9, px - 6), ps * 0.4, J::Contain) : onCarrier(k, c, false);
      else if (i == 1) order[i]->job = press > 0.68 ? sp(px - 2.5, side * 6.5, J::Press2, { .urgency = 0.85 }) : sp(maxd(8.5, px - 8.5), side * 8.4, J::Boards);
      else order[i]->job = sp(maxd(7.5, px - 11), -side * 2.2, J::High);
    }
    const double back = clampd(px - 17, -3, 6.4);
    fill(D, { sp(back, side * 4.6, J::GapS), sp(back - 1.6, -side * 3.4, J::GapW) });
    return;
  }
  if (px > -BLUE - 0.8) { // the neutral zone: keep a gap, pick up the lanes
    const double gap = 3.0 + 0.32 * maxd(0, -cvx); Men order = D;
    if (D.size() < 2) { Men high = Fw; sortBy(high, [&](const Skater* p) { return f.X(p->x); }); for (size_t i = 0; i < high.size() && i < 2 - D.size(); i++) order.push_back(high[i]); }
    fill(order, { sp(maxd(-22, px - gap), ps * 0.80 - side * 0.5, J::Gap, { .vx = f.d * cvx, .urgency = 0.9, .gap = true }), sp(maxd(-23, px - gap - 1.6), -side * 2.6, J::GapW, { .vx = f.d * cvx, .urgency = 0.85, .gap = true }) });
    Men rest = only(Fw, [&](Skater* p) { return !has(order, p); }); sortBy(rest, toPuck);
    Men men = only(foe, [&](Skater* q) { return q != c; }); sortBy(men, [&](const Skater* q) { return f.X(q->x); });
    for (size_t i = 0; i < rest.size(); i++) {
      if (i == 0 && c) { rest[i]->job = onCarrier(k, c, false); continue; }
      if (i == 0 || i > men.size()) { rest[i]->job = sp(px - 4, 0, J::Middle, { .vx = f.d * cvx }); continue; }
      const Skater* q = men[i - 1]; const Spot at = goalside(q, 1.6);
      rest[i]->job = sp(at.x, at.z, J::Back, { .vx = q->vx, .vz = q->vz, .urgency = 1, .mark = q, .key = q->key });
    }
    return;
  }
  if (us.size() < foe.size() || adv < 0) { box(W, us, c, sp, px, ps); return; }
  // our own end: one man on the puck, everyone else between his man and the net
  Men open = us; const auto take = [&](Skater* p) { open.erase(std::find(open.begin(), open.end(), p)); };
  if ((c || !k.held) && !open.empty()) {
    Skater* first = nullptr; double least = 0;
    for (Skater* p : open) {
      const double X = f.X(p->x), S = f.S(p->z), gs = X < px + 0.4 ? 0 : 1.6;
      const double v = reachTime(*p, c ? c->x : k.x, c ? c->z : k.z) * 3 + gs + ((px > -14.5) == defends(p) ? 1.4 : 0) - (p->job && p->job->press ? 1.0 : 0) + std::fabs(S - ps) * 0.02;
      if (!first || v < least) { first = p; least = v; }
    }
    first->job = onCarrier(k, c, true); take(first);
  }
  Men danger = only(foe, [&](Skater* q) { return q != c && !q->down; });
  sortBy(danger, [&](const Skater* q) { return hyp(f.X(q->x) + GOAL, q->z) - (f.X(q->x) < -22 ? 1.5 : 0); });
  for (const Skater* q : danger) {
    if (open.empty()) break;
    const double X = f.X(q->x); const bool low = X < -19.5; Skater* best = nullptr; double least = 0;
    for (Skater* p : open) {
      const double v = hyp(p->x - q->x, p->z - q->z) + (low != defends(p) && p->slot != Slot::C ? 4.5 : 0) + (p->job && p->job->mark == q ? -2.5 : 0);
      if (!best || v < least) { best = p; least = v; }
    }
    const double dist = hyp(X + GOAL, f.S(q->z)); const bool deep = X > -16.5; const Spot at = goalside(q, deep ? clampd(dist * 0.42, 1.5, 6.2) : dist < 3 ? 0.55 : 0.95);
    best->job = sp(maxd(-26.3, at.x), at.z, J::Mark, { .vx = q->vx * (deep ? 0.4 : 0.9), .vz = q->vz * (deep ? 0.4 : 0.9), .urgency = 0.85, .mark = q });
    take(best);
  }
  for (Skater* p : open) p->job = sp(-25.0, side * 0.9, J::Front, { .urgency = 0.8 });
}

// ---- getting there ---------------------------------------------------------------------------
/** Round the net instead of through it. */
Spot aroundNet(const Skater& p, double x, double z) {
  for (const double s : { -1.0, 1.0 }) {
    const double a = (p.x - s * GOAL) * s, b = (x - s * GOAL) * s;
    if (maxd(a, b) < -0.4 || mind(a, b) > NET_D + 0.5) continue;
    for (int i = 1; i < 8; i++) {
      const double q = i / 8.0, e = a + (b - a) * q, w = p.z + (z - p.z) * q;
      if (e > -0.45 && e < NET_D + 0.42 && std::fabs(w) < POST + 0.42) {
        const double sg = std::fabs(p.z) > 0.6 ? sgn(p.z) : sgn(z != 0 ? z : orOne(p.z)); const bool deep = a > NET_D * 0.6;
        if (std::fabs(p.z) > POST + 0.35 && !deep) return { s * (GOAL + (b > a ? NET_D + 0.7 : -0.7)), sg * (POST + 0.75) };
        return { s * (GOAL + (deep ? NET_D + 0.75 : -0.8)), sg * (POST + 0.8) };
      }
    }
  }
  return { x, z };
}

// ---- with the puck -------------------------------------------------------------------------------------
/** What a carrier with his head up looks at: the best option or the worst threat. */
Skater::LookAt pickLook(Match& W, const Skater* p, const TeamView& f) {
  struct Option { double v; Skater::LookAt at; };
  std::vector<Option> opts;
  for (const Skater* q : W.skaters) {
    if (q == p || q->down) continue;
    const double ago = mind(4, lastSaw(*p, *q, W)), d = hyp(q->x - p->x, q->z - p->z);
    if (q->team == p->team) opts.push_back({ ago * 0.7 + 1.5 * sat(1 - d / 25) + (f.X(q->x) > f.X(p->x) ? 0.7 : 0), { q->x + q->vx * 0.3, q->z + q->vz * 0.3, 1.2 } });
    else if (d < 9) opts.push_back({ ago * 0.8 + 2.2 * sat(1 - d / 9), { q->x, q->z, 1.2 } });
  }
  if (f.X(p->x) > 10) opts.push_back({ 1.6 + W.rand.next(), { f.x(GOAL), 0, 0.6 } });
  std::stable_sort(opts.begin(), opts.end(), [](const Option& a, const Option& b) { return b.v < a.v; });
  return opts.empty() ? Skater::LookAt{ f.x(GOAL), 0, 0.5 } : opts[0].at;
}

/** The best way to skate it: straight at the goal unless somebody he knows of is in the way. */
Skater::Plan lane(const Match& W, const Skater* p, const TeamView& f) {
  const double X = f.X(p->x), S = f.S(p->z), sp = maxd(4, hyp(p->vx, p->vz)); Skater::Plan out;
  const bool moving = hyp(p->vx, p->vz) > 1; const double vh = moving ? fatan2(f.S(p->vz), f.X(p->vx)) : 0;
  const double goal = X < 7 ? fatan2(clampd(S, -9, 9) * 0.92 - S, 9) : fatan2(-S * (X > 20 ? 1 : 0.7), maxd(0.5, 24.8 - X));
  for (int i = -7; i <= 7; i++) {
    const double a = goal + i * 0.30, cx = fcos(a), cs = fsin(a);
    double open = 1, u = 0.62 * fcos(i * 0.30) + 0.10;
    for (const Skater* q : W.skaters) {
      if (q == p || q->down || (q->team != p->team && lastSaw(*p, *q, W) > 1.2)) continue;
      const bool mate = q->team == p->team;
      for (const double s : { 0.35, 0.75, 1.2 }) {
        const double px = X + cx * sp * s, ps = S + cs * sp * s, qx = f.X(q->x) + f.X(q->vx) * s * 0.85, qs = f.S(q->z) + f.S(q->vz) * s * 0.85, d = hyp(px - qx, ps - qs);
        const double r = mate ? 1.0 : 2.3 - s * 0.3;
        if (d < r) open = mind(open, d / r * (mate ? 0.9 : 0.8) + (s > 1 ? 0.15 : 0));
      }
    }
    for (const double s : { 0.4, 0.9 }) { const Boards b = boards(f.x(X + cx * sp * s), f.z(S + cs * sp * s)); if (b.d < 0.9) open = mind(open, 0.35 + b.d * 0.3); }
    if (X > 7.9 && X + cx * sp * 0.5 < 8.1) open *= 0.35; // do not leave the zone with it
    u += 0.95 * open + (moving ? 0.22 * fcos(wrap(a - vh)) : 0) + (p->plan && std::fabs(wrap(a - p->plan->a)) < 0.2 ? 0.10 : 0);
    if (u > out.u) { out.u = u; out.a = a; out.free = open; }
  }
  return out;
}
void steerCarrier(Match& W, Skater* p, const TeamView& f, double dt) {
  const Skater::Plan o = p->plan ? *p->plan : Skater::Plan{}; const double X = f.X(p->x); const Pressure foe = pressure(W, *p);
  const double wait = X > 8 && o.free < 0.4 ? 0.55 : 1;
  // hold up at the line until the wingers are back onside
  const bool early = !W.rules.inZone[p->team] && X > 3.5 && X < 7.6 && std::any_of(W.skaters.begin(), W.skaters.end(), [&](const Skater* q) { return q->team == p->team && q != p && f.X(q->x) > BLUE_IN; });
  const double m = wait * (early ? 0.35 : 1);
  p->wish.x = f.x(fcos(o.a)) * m; p->wish.z = f.z(fsin(o.a)) * m;
  if (const Goalie* g = W.goalies[1 - p->team]) {
    const double ex = p->x + p->vx * 0.3 - g->x, ez = p->z + p->vz * 0.3 - g->z, e = hyp(ex, ez);
    if (e < 2.0 && e > 0.01) { const double s = (2.0 - e) * 0.9 / e; p->wish.x += ex * s; p->wish.z += ez * s; const double l = hyp(p->wish.x, p->wish.z); if (l > 1) { p->wish.x /= l; p->wish.z /= l; } }
  }
  if (early) { p->wish.x *= 0.2; p->wish.z = f.z(sgn(f.S(p->z)) * -0.6); }
  p->wish.hustle = o.free > 0.6 && p->legs > 0.12 && !early; p->wish.brake = false;
  // a move on the man in front
  const Skater* q = foe.q; double dk = 0;
  if (q && foe.d < 3.4 && foe.d > 0.9) { const SideFront b = toBody(*p, q->x, q->z); if (b.f > 0.3) dk = (b.s > 0 ? -0.62 : 0.5) * (p->a.hands > 0.55 ? 1 : 0.6) + (p->a.hands > 0.68 ? 0.35 * fsin(W.t * 7) : 0); }
  p->deke = damp(p->deke, dk, 9, dt); p->dekeF = 0;
}

void carry(Match& W, Skater* p, double dt) {
  const int t = p->team; const TeamView f = teamView(W, t); const Puck& k = W.puck; const double w = wit(W, t), X = f.X(p->x), S = f.S(p->z), held = W.t - p->gotAt; const Attributes& a = p->a;
  const Pressure foe = pressure(W, *p); const double fx = fsin(p->h), fz = fcos(p->h);
  p->face.reset(); p->guard.reset();
  if (p->act && p->act->kind == Action::Shot) { // loaded: let it go when it is time
    Action& s = *p->act; const bool slap = s.shot == ShotKind::Slap;
    p->head.up = false;
    if (s.phase == Action::Load && s.shot != ShotKind::OneTimer && W.t >= p->fireAt) { const Chance c = chance(W, t, k.x, k.z); if (!slap) s.aim = c.aim; fireShot(W, p, s.load / (slap ? 0.8 : 0.5)); }
    p->wish.x *= 0.7; p->wish.z *= 0.7; p->wish.hustle = false;
    p->head.at(s.net * GOAL, s.aim.z, 0.7);
    return;
  }
  // his head: up to read the ice, down at the puck when somebody is on him
  p->scan -= dt;
  if (p->scan <= 0) {
    p->scanUp = !p->scanUp; p->scan = p->scanUp ? 0.45 + 0.7 * a.sense * (0.6 + w) : 0.22 + 0.30 * (1 - a.hands) * (1.3 - w);
    if (p->scanUp) { p->scanAt = pickLook(W, p, f); p->scanMan = nullptr; }
  }
  p->head.up = p->scanUp && foe.d < 5;
  if (p->scanUp && p->scanAt) p->head.at(p->scanAt->x, p->scanAt->z, p->scanAt->y);
  else if (p->scanUp && p->scanMan) p->head.at(p->scanMan->x, p->scanMan->z, 1.2); // a man he was already watching
  else p->head.at(k.x + fx * 1.6, k.z + fz * 1.6, 0);
  // protect it from the nearest man
  if (foe.q && foe.d < 2.1) { const SideFront b = toBody(*p, foe.q->x, foe.q->z); p->protect = damp(p->protect, std::fabs(b.s) > 0.25 || b.f < 0.4 ? (b.s > 0 ? -1 : 0.9) * sat((2.1 - foe.d) / 0.9) : 0, 10, dt); }
  else p->protect = damp(p->protect, 0, 8, dt);

  if (W.t < p->thinkAt) { steerCarrier(W, p, f, dt); return; }
  p->thinkAt = W.t + 0.10 + 0.09 * (1 - w);
  const Chance c = chance(W, t, k.x, k.z); const Goalie* g = W.goalies[1 - t]; const bool hot = foe.d < 1.7, inZone = X > BLUE_IN - 0.4, settled = held > (hot ? 0.10 : 0.22) + 0.25 * (1 - w);
  const auto noise = [&] { return 1 + W.rand.norm() * (0.32 - 0.24 * w); };
  const double left = W.rules.clock / W.rules.rate(); const bool sh = W.rules.advantage(t) < 0;
  // shoot
  const double zoneT = W.ai.poss == t ? W.ai.since : 0;
  double uShot = c.v * (0.9 + 0.35 * a.shot + 0.2 * a.acc) * noise() * (hot ? 1.1 : 1) + (inZone && c.dist < 19.5 && c.block < 0.45 ? (c.dist < 13 ? 0.011 : 0.007) + 0.0017 * mind(14, zoneT) : 0);
  if (held < 0.30 && c.v < 0.08) uShot *= 0.35; // settle it first unless it is a tap-in
  if (left < 2.2 && X > 0) uShot += 0.2;
  if (!g && X > (sh ? -20 : 0.4) && c.block < 0.35) uShot += 0.25;
  if (!inZone && g) uShot = -1; // never the length of the ice at a goalie
  if (g && (X > 25.4 || (X > 21 && std::fabs(S) > (26.2 - X) * 2.3))) uShot = mind(uShot, 0.004); // no angle left
  // pass
  Skater* best = nullptr; bool lifted = false; double bu = -1;
  const bool own = X < -BLUE;
  if (settled) for (Skater* q : W.skaters) {
    if (q->team != t || q == p || q->down || q->leaving || q->entering != 0 || q->stagger > 0.1) continue;
    if (lastSaw(*p, *q, W) > 0.35 + 0.8 * a.sense) continue; // never to somebody he has not looked at
    const double qx = f.X(q->x);
    if (X < BLUE_IN && !W.rules.inZone[t] && qx + f.X(q->vx) * 0.3 > BLUE_IN) continue;
    if (inZone && qx < BLUE + 0.3) continue;
    const double v = passSpeedFor(hyp(q->x - k.x, q->z - k.z)); const Lead L = leadFor(W, *q, v);
    const double flat = through(W, *p, L.x, L.z, v, false, false), lift = through(W, *p, L.x, L.z, v, true, false) * 0.82; const bool sau = lift > flat + 0.12;
    const double ok = maxd(flat, lift) * (0.80 + 0.18 * a.pass) * (std::fabs(wrap(fatan2(L.x - p->x, L.z - p->z) - p->h)) > 2.2 ? 0.7 : 1);
    const double LX = f.X(L.x), LS = f.S(L.z);
    if (!W.rules.inZone[t] && LX > BLUE_IN - 0.3) continue; // he would be over the line before the puck
    const double qn = pressure(W, *q).d; const Chance cq = chance(W, t, L.x, L.z, true);
    double u = ok * (worth(LX, LS) + 0.72 * cq.v + 0.0010 * mind(6, qn)) - (1 - ok) * (own ? 0.045 + (LX < -20 && std::fabs(LS) < 6 ? 0.05 : 0) : 0.014) - (X < 0 && LX > 3 && !sh ? (1 - ok) * 0.04 : 0);
    if (p->lastPass == q->key && W.t - p->lastPassT < 2.5) u *= 0.75;
    u *= noise();
    if (u > bu) { bu = u; best = q; lifted = sau; }
  }
  // carry on
  const Skater::Plan open = lane(W, p, f); const double keep = hot ? 0.62 + 0.3 * a.hands : foe.d < 3.5 ? 0.88 : 0.97;
  double uCarry = keep * (worth(X + 4 * open.free * fcos(open.a), S) + (inZone ? 0.62 * c.v : 0.006 * open.free)) - (1 - keep) * (own ? 0.05 : 0.012);
  if (held > 3.2 && hot) uCarry *= 0.6;
  // dump it in, or get it out
  double uDump = -1;
  const bool wall = open.free < 0.35 && foe.d < 4;
  if (X > 0.6 && X < 8.2 && wall && !W.rules.inZone[t]) uDump = 0.0155 * noise();
  if (own && hot && held > 0.35) uDump = (sh ? 0.012 : 0.0015) + 0.004 * sat(held - 0.6);
  if (sh && own && settled && foe.d < 5) uDump = 0.013;
  if (p->shiftOver && X > 0.6 && !inZone && foe.d < 6) uDump = 0.02;
  const double top = maxd(maxd(uShot, bu), maxd(uCarry, uDump));
  p->plan = open;
  if (top == uShot && uShot > 0 && !p->act) {
    const bool slap = (defends(p) || c.dist > 12) && foe.d > 3.6 && c.dist < 21 && W.rand.next() < 0.6;
    const ShotKind kind = slap ? ShotKind::Slap : foe.d < 1.5 || c.dist < 4 ? ShotKind::Snap : ShotKind::Wrist;
    if (startShot(W, p, kind, c.aim)) p->fireAt = W.t + (slap ? 0.46 + W.rand.range(0, 0.2) : kind == ShotKind::Snap ? 0.06 : 0.18 + W.rand.range(0, 0.22));
    return;
  }
  if (top == bu && best && !p->act) {
    if (startPass(W, p, best, lifted)) { p->lastPass = best->key; p->lastPassT = W.t; p->head.at(best->x, best->z, 0.3); p->head.up = false; }
    return;
  }
  if (top == uDump && uDump > 0 && !p->act) {
    const double side = sgn(orOne(S));
    if (X > 0.6) { const double z = f.z(W.rand.next() < 0.65 ? side * 7.5 : -side * 7.5), lift = W.rand.next() < 0.4 ? 2.4 : 0; startPassAt(W, p, f.x(29.2), z, false, 19, lift); }
    else if (sh) startPassAt(W, p, f.x(26), f.z(side * 8), false, 25, 2.2);
    else startPassAt(W, p, f.x(mind(6, X + 22)), f.z(side * 12.2), false, std::sqrt(2 * tune.iceFriction * (9 - X)) + 1.2, 2.4 + W.rand.next()); // chipped out, dying before the far end
    return;
  }
  steerCarrier(W, p, f, dt);
}

// ---- without the puck ------------------------------------------------------------------------------------
/** Eyes and head without the puck: mostly on it, with looks at his man and over the shoulder. */
void glance(Match& W, Skater* p, double dt, double dp) {
  const Puck& k = W.puck; Head& h = p->head;
  p->scan -= dt; h.up = false;
  if (p->scan <= 0) {
    p->scanUp = !p->scanUp;
    p->scan = p->scanUp ? 0.28 + 0.12 * W.rand.next() : 0.7 + 1.6 * (1 - p->a.sense) + 0.6 * W.rand.next();
    if (p->scanUp) {
      const Skater* b = nullptr; double bv = 0;
      for (const Skater* q : W.skaters) if (q != p) { const double d = hyp(q->x - p->x, q->z - p->z), v = mind(3, lastSaw(*p, *q, W)) * (q->team != p->team ? 1.4 : 1) * sat(1.3 - d / 16); if (v > bv) { bv = v; b = q; } }
      p->scanMan = b; p->scanAt.reset();
    }
  }
  const bool over = p->scanUp && !(dp < 3 && !k.owner);
  if (over && p->scanMan) h.at(p->scanMan->x, p->scanMan->z, 1.3);
  else if (over && p->scanAt) h.at(p->scanAt->x, p->scanAt->z, p->scanAt->y);
  else h.at(k.x, k.z, k.y);
}

/** Near the man with the puck: poke, lift, hit or, when he is beaten and careless, hook. */
void contest(Match& W, Skater* p, Skater* c, double w, double dt) {
  const double d = hyp(c->x - p->x, c->z - p->z); const Attributes& a = p->a; const Puck& k = W.puck;
  if (p->act || p->down || d > 4.5) return;
  const double cf = toBody(*p, c->x, c->z).f; const SideFront from = toBody(*c, p->x, p->z); const bool behind = from.f < -0.15 && std::fabs(from.s) < 0.6;
  const auto rate = [&](double r) { return W.rand.next() < r * dt; };
  const double closing = -((c->vx - p->vx) * (c->x - p->x) + (c->vz - p->vz) * (c->z - p->z)) / orOne(d); const Boards b = boards(c->x, c->z);
  const double careful = 0.35 + 0.65 * a.disc, aggr = (0.5 + a.aggr) * (0.7 + 0.5 * w) * (!W.rules.boxes[p->team].empty() ? 0.6 : 1);
  if (d < 2.1 && cf > 0.2 && closing > 1.4) {
    const bool bad = behind && b.d < 2.2, blind = sees(*c, p->x, p->z) == 0;
    if (rate(bad ? 0.35 * aggr * (1.2 - careful) : 3.4 * aggr * (blind ? 1.3 : 1) * (b.d < 2 ? 1.5 : 1))) { startCheck(W, p, c); return; }
  }
  if (d < 6 && p->wantHit < W.t && rate(0.25 * aggr)) p->wantHit = W.t + 1.2;
  const double reach = hyp(k.x - p->x, k.z - p->z);
  if (reach < tune.pokeReach - 0.15 && toBody(*p, k.x, k.z).f > 0.2) {
    const double danger = hyp(k.x - c->x, k.z - c->z) < 0.55 ? 0.5 : 1; // the puck is in his feet: a poke there trips him
    if (rate(1.9 * (0.4 + a.stick) * (0.5 + 0.7 * w) * danger * (std::fabs(c->protect) > 0.5 ? 0.45 : 1))) { startPoke(W, p); return; }
  }
  if (d < 1.55 && fcos(wrap(c->h - p->h)) > 0.2 && rate(1.3 * (0.4 + a.stick) * (0.5 + 0.7 * w))) { startLift(W, p); return; }
  // beaten: the lazy stick
  if (behind && d < 1.5 && hyp(c->vx, c->vz) > 4 && rate(0.16 * (1.25 - careful) * (1.3 - p->legs * 0.5))) {
    c->stagger = maxd(c->stagger, 0.3);
    W.foul(W.rand.next() < 0.45 ? FoulType::Hook : W.rand.next() < 0.6 ? FoulType::Hold : FoulType::Trip, p, c);
  }
}

void work(Match& W, Skater* p, double dt) {
  const JobPtr j = p->job; const Puck& k = W.puck; const int t = p->team; const TeamView f = teamView(W, t); Skater* c = k.owner; Skater* foe = c && c->team != t ? c : nullptr; const double w = wit(W, t);
  p->deke = damp(p->deke, 0, 6, dt); p->dekeF = 0; p->protect = damp(p->protect, 0, 6, dt); p->plan.reset();
  if (!j) { p->wish.x = p->wish.z = 0; p->face.reset(); return; }
  double x = j->x, z = j->z, vx = j->vx, vz = j->vz, urg = j->urgency;
  const double dp = hyp(k.x - p->x, k.z - p->z);
  // a pass on its way to him, or a shot to redirect
  if (!k.owner && !k.held && k.pass && k.pass->to == p && k.free < 2 && !k.shot && W.lastTouch == k.pass->by) {
    if (p->hasMeet) { x = p->meet.x; z = p->meet.z; vx = vz = 0; urg = p->meet.t < 0.35 ? 0.4 : 0.9; }
    const Chance cc = chance(W, t, k.pass->x, k.pass->z); const double bf = toBody(*p, k.x, k.z).f;
    if (f.X(p->x) > 14 && cc.v > 0.035 && !p->act && bf > -0.4 && hyp(k.vx, k.vz) > 7 && p->oneT != k.pass && dp < 9 && pressure(W, *p).d > 1.3) { p->oneT = k.pass; if (W.rand.next() < 0.45 + 0.4 * w) startShot(W, p, ShotKind::OneTimer, cc.aim); }
    if (p->act && p->act->kind == Action::Shot) p->wish.brake = false;
  } else if (j->loose) {
    urg = 1;
    if (dp < 3 && !foe) { x = p->hasMeet ? p->meet.x : k.x; z = p->hasMeet ? p->meet.z : k.z; }
  } else if (j->press && foe) { // close on the carrier from the inside, stick first
    const double lead = clampd(dp / 9, 0, 0.7), gx = f.x(-GOAL), cx = foe->x + foe->vx * lead, cz = foe->z + foe->vz * lead, l = orOne(hyp(gx - cx, cz)), gs = clampd(dp * 0.28, 0.2, 1.7) * (j->zone ? 1.1 : 1);
    x = cx + (gx - cx) / l * gs; z = cz - cz / l * gs; vx = foe->vx * 0.9; vz = foe->vz * 0.9;
    if (j->zone && dp < 2.4) urg = 0.7;
    if (p->checking > 0 || (p->wantHit > W.t && dp < 4)) { x = foe->x + foe->vx * 0.2; z = foe->z + foe->vz * 0.2; urg = 1; }
  }
  goTo(W, p, x, z, vx, vz, urg);
  if (W.ai.poss == t && !W.rules.inZone[t] && !j->loose && j->kind != Job::Tag) { // wait at the line for the puck
    const double X = f.X(p->x), ahead = X + f.X(p->vx) * 0.42;
    if (ahead > BLUE - 0.35 && X > 0) { const double back = X > BLUE - 0.7 ? -0.8 : -0.15; p->wish.x = f.x(back); p->wish.brake = back > -0.5; p->wish.hustle = false; }
  }
  // face the play when he can keep up going backwards
  const double sp = hyp(p->vx, p->vz), toP = fatan2(k.x - p->x, k.z - p->z), need = hyp(p->wish.x, p->wish.z) * tune.topSpeed;
  p->face.reset();
  if (!j->loose && !(p->act && p->act->kind == Action::Shot)) {
    const double away = sp > 1 ? std::fabs(wrap(fatan2(p->vx, p->vz) - toP)) : 0;
    if (j->gap || (j->watch && !j->press)) { if (need < 6.6 || (j->gap && need < 7.4) || away < 1.2) p->face = toP; }
    else if (need < 2.6 || (j->press && dp < 3)) p->face = toP;
    if (j->screen && need < 3) p->face = toP;
  }
  // sticks in lanes
  p->guard.reset();
  if (j->mark && foe) { const SegHit q = segDist(p->x, p->z, k.x, k.z, j->mark->x, j->mark->z); if (q.d < 1.9) p->guard = Spot{ k.x + (j->mark->x - k.x) * q.t, k.z + (j->mark->z - k.z) * q.t }; }
  else if (foe && dp < 4) p->guard = Spot{ k.x, k.z };
  if (foe) contest(W, p, foe, w, dt);
  if (k.shot && k.shot->by->team == t && k.shot->by != p && f.X(p->x) > 22) tipShot(W, p);
  // when somebody winds up, get in front of it
  if (foe && foe->act && foe->act->kind == Action::Shot && foe->act->phase == Action::Load && !p->act && dp > 1.5 && dp < 8 && p->blockT < W.t) {
    const SegHit s = segDist(p->x, p->z, k.x, k.z, f.x(-GOAL), 0); p->blockT = W.t + 0.3;
    if (s.d < 0.8 && s.t > 0.05 && W.rand.next() < (foe->act->shot == ShotKind::Slap ? 0.50 : 0.18) * (0.6 + 0.8 * p->a.aggr) * (W.rules.advantage(t) < 0 ? 1.6 : 1)) startBlock(W, p);
  }
  glance(W, p, dt, dp);
}

} // namespace

/** Seconds this skater needs to get his stick to a spot. */
double reachTime(const Skater& p, double x, double z) {
  const double dx = x - p.x, dz = z - p.z, l = hyp(dx, dz), d = l - 1.2;
  if (d <= 0) return p.down ? 1.2 : 0;
  const double vt = tune.topSpeed * (0.9 + 0.2 * p.a.speed) * 0.95, a = 4.6;
  double v = (p.vx * dx + p.vz * dz) / l, t = p.down ? 1.4 : 0, rest = d;
  if (v < 0) { t += -v / 8; rest += v * v / 16; v = 0; }
  const double run = (vt * vt - v * v) / (2 * a);
  return run >= rest ? t + (std::sqrt(v * v + 2 * a * rest) - v) / a : t + (vt - v) / a + (rest - run) / vt;
}

/** Ten times a second: who will get a loose puck, whose play it is, and everybody's job. */
void readPlay(Match& W) {
  const Puck& k = W.puck; Match::Reading& A = W.ai; Men on[2];
  for (int t = 0; t < 2; t++) on[t] = only(W.skaters, [&](Skater* p) { return p->team == t && !p->leaving && p->entering == 0; });
  const bool loose = !(k.owner || k.held || k.hand);
  A.loose = loose;
  if (loose) A.way = path(k); else A.way.clear();
  for (Skater* p : W.skaters) { p->hasMeet = loose; if (loose) p->meet = meetPuck(*p, A.way); }
  for (int t = 0; t < 2; t++) {
    A.first[t] = nullptr;
    if (loose) for (Skater* p : on[t]) if (!A.first[t] || p->meet.t < A.first[t]->meet.t) A.first[t] = p;
  }
  if (k.owner) A.poss = k.owner->team;
  else if (k.held) A.poss = k.held->team;
  else if (A.first[0] && A.first[1]) {
    const double d = A.first[0]->meet.t - A.first[1]->meet.t;
    if (k.pass && k.free < 1.6 && !k.shot) A.poss = d > 0.35 ? 1 : d < -0.35 ? 0 : k.pass->by->team;
    else if (std::fabs(d) > 0.12) A.poss = d < 0 ? 0 : 1;
  }
  A.since = A.poss == A.was ? A.since + 0.1 : 0; A.was = A.poss;
  for (Skater* p : W.skaters) if (!p->leaving) p->guard.reset();
  for (int t = 0; t < 2; t++) {
    Skater* c = k.owner ? k.owner : A.poss >= 0 ? A.first[A.poss] : nullptr;
    const Men us = only(on[t], [](Skater* p) { return !p->down || p->down->t > p->down->stay; });
    if (A.poss == t) { attack(W, t, us, c && c->team == t ? c : nullptr); getOpen(W, t, us, k.owner && k.owner->team == t ? k.owner : nullptr); }
    else defend(W, t, us, on[1 - t], c && c->team != t ? c : nullptr);
    // a loose puck: the nearest goes for it, and the next one covers for him
    if (loose && A.first[t]) {
      Skater* p = A.first[t]; auto j = std::make_shared<Job>();
      j->kind = Job::Loose; j->x = p->meet.x; j->z = p->meet.z; j->urgency = 1; j->loose = true; p->job = j;
    }
    // coming back over the line on a delayed offside
    if (W.rules.offside && W.rules.offside->team == t) {
      const TeamView f = teamView(W, t);
      for (Skater* p : us) if (f.X(p->x) > BLUE - 0.6) { auto j = std::make_shared<Job>(); j->kind = Job::Tag; j->x = f.x(BLUE - 1.6); j->z = p->z; j->urgency = 1; p->job = j; }
    }
  }
}

void goTo(Match& W, Skater* p, double x0, double z0, double vx, double vz, double urg) {
  const Spot in = inside(x0, z0, 0.55), to = aroundNet(*p, in.x, in.z);
  const double dx = to.x - p->x, dz = to.z - p->z, d = hyp(dx, dz), top = tune.topSpeed;
  double wx = vx + dx * 1.9, wz = vz + dz * 1.9;
  for (const Skater* q : W.skaters) if (q != p && q->team == p->team) { // give team-mates room
    const double ex = p->x - q->x, ez = p->z - q->z, e = hyp(ex, ez);
    if (e < 2.2 && e > 0.01) { const double s = (2.2 - e) * 1.7 / e; wx += ex * s; wz += ez * s; }
  }
  for (const Goalie* g : W.goalies) if (g && !g->pulled) { // and stay off the goalies
    const double ex = p->x + p->vx * 0.22 - g->x, ez = p->z + p->vz * 0.22 - g->z, e = hyp(ex, ez), r = p->team == g->team ? 1.2 : 1.75;
    if (e < r && e > 0.01) { const double s = (r - e) * 7 / e; wx += ex * s; wz += ez * s; }
  }
  const double l = hyp(wx, wz), cap = urg > 0.75 ? top : top * mix(0.55, 0.85, sat(d / 9 + urg * 0.4)), m = mind(1, mind(l, cap) / (top * (urg > 0.75 && d > 3 ? 1 : tune.cruise)));
  p->wish.x = l > 0.01 ? wx / l * m : 0; p->wish.z = l > 0.01 ? wz / l * m : 0;
  p->wish.hustle = urg > 0.75 && (d > 2.5 || hyp(vx, vz) > 5) && p->legs > 0.06;
  p->wish.brake = d < 0.9 && l < 1.6 && hyp(p->vx, p->vz) > 2;
  if (d < 0.35 && hyp(vx, vz) < 0.5) { p->wish.x *= 0.4; p->wish.z *= 0.4; p->wish.brake = true; }
}

Chance chance(Match& W, int t, double x, double z, bool quick) {
  const double d = W.dir(t), gx = GOAL * d, dx = gx - x, dist = hyp(dx, z); const Goalie* g = W.goalies[1 - t]; const bool in = g && !g->pulled;
  Chance c;
  if (dx * d < 0.25) { c.aim = { 0, 0.1 }; c.dist = c.block = 1e9; return c; } // from behind the goal line there is no shot
  const double ang = fatan2(std::fabs(z), dx * d) * 180 / kPi;
  double v = 0.30 * fexp(-dist / 5.6) * (1 - 0.78 * fpow(ang / 90, 1.5));
  double left = 1, right = 1, high = 0.35;
  if (in) { // how far past his shoulders each post is, seen from the puck
    const double r = (g->x - x) * d, q = r > 0.4 ? z + (g->z - z) * (dx * d) / r : g->z, wide = 0.54 * (dx * d) / maxd(0.6, r); const bool low = g->s[spec::P + 1] < 0.58;
    left = maxd(0, q - wide + POST); right = maxd(0, POST - q - wide);
    high = low ? 0.85 : 0.38;
    v *= 0.60 + 1.35 * maxd(left, right) + (low && dist < 7 ? 0.35 : 0) + (g->screen > 0.5 ? 0.35 : 0);
  } else v = maxd(v, 0.82 * fexp(-dist / 60));
  double block = 0;
  for (const Skater* p : W.skaters) if (p->team != t && !p->down) { const SegHit s = segDist(p->x, p->z, x, z, gx, 0); if (s.t > 0.04 && s.t < 0.95 && s.d < 0.75) block += (0.75 - s.d) * 1.1; }
  v *= maxd(0.12, 1 - block);
  if (quick) v *= 1.35;
  const double s = left > right ? -1 : right > left ? 1 : W.rand.next() < 0.5 ? -1 : 1;
  c.aim.z = in ? s * POST * clampd(0.72 + W.rand.range(-0.05, 0.20), 0.6, 0.94) : W.rand.range(-0.5, 0.5);
  c.aim.y = W.rand.next() < high ? W.rand.range(0.72, 1.06) : dist > 11 ? W.rand.range(0.02, 0.35) : W.rand.range(0.02, 0.45);
  c.v = v; c.dist = dist; c.ang = ang; c.block = block;
  return c;
}

/** One skater, one step. */
void think(Match& W, Skater* p, double dt) {
  if (p->down) { p->wish.x = p->wish.z = 0; p->wish.hustle = false; return; }
  if (W.puck.owner == p) carry(W, p, dt); else { p->fireAt = 0; work(W, p, dt); }
}

} // namespace fsh
