// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
// A person's hands on one skater. The screen fills User::in every step with what is held down, in
// rink directions; this turns it into the same moves the computer's skaters use.
#include "FshMatch.h"
#include <algorithm>

namespace fsh {

using namespace rink;

std::vector<Threat> threats(const Match& W, const Skater& p) {
  std::vector<Threat> list;
  for (Skater* q : W.skaters) {
    if (q->team == p.team || q->down) continue;
    const double dx = p.x - q->x, dz = p.z - q->z, d = hyp(dx, dz); if (d > tune.threatRange) continue;
    const double closing = ((q->vx - p.vx) * dx + (q->vz - p.vz) * dz) / orOne(d), t = d / maxd(0.8, closing + 1.2);
    list.push_back({ q, t, d, lastSaw(p, *q, W) < 0.6 });
  }
  std::stable_sort(list.begin(), list.end(), [](const Threat& a, const Threat& b) { return a.t < b.t; });
  return list;
}

/** The team-mate the pointer or the stick is asking for. */
Skater* passTarget(const Match& W, const Skater& p, double wx, double wz, const Spot* at) {
  Skater* best = nullptr; double bv = -9; const double a = fatan2(wx, wz);
  for (Skater* q : W.skaters) {
    if (q->team != p.team || q == &p || q->down || q->leaving) continue;
    const double dx = q->x + q->vx * 0.25 - p.x, dz = q->z + q->vz * 0.25 - p.z, d = hyp(dx, dz), off = std::fabs(wrap(fatan2(dx, dz) - a));
    double v = 1.6 - off * 2.1 - maxd(0, d - 10) * 0.018 - (d < 2.5 ? 0.5 : 0);
    if (at) v = 1.5 - hyp(at->x - q->x, at->z - q->z) * 0.16 - off * 0.8;
    if (v > bv) { bv = v; best = q; }
  }
  return bv > (at ? -1.2 : -0.6) ? best : nullptr;
}

namespace {

/** Where a shot goes: the spot on the net under the pointer, or the best corner for the keys. */
std::optional<Aim> shotAim(Match& W, const Skater* p, const Input& i) {
  const double d = W.dir(p->team), gx = d * GOAL; const Puck& k = W.puck;
  if (i.hasNet) return Aim{ clampd(i.netZ, -2.2, 2.2), clampd(i.netY, 0.02, 1.7) };
  const Aim c = chance(W, p->team, k.x, k.z).aim;
  if (!i.hasAim) return Aim{ std::fabs(i.z) > 0.4 ? sgn(i.z) * 0.76 : c.z, i.hustle ? 0.95 : c.y };
  if ((i.aimX - k.x) * d > 0.5) {
    const double z = k.z + (i.aimZ - k.z) * (gx - k.x) / (i.aimX - k.x);
    if (std::fabs(z) < 3.2) return Aim{ clampd(z, -1.5, 1.5), i.hustle ? 0.95 : 0.22 };
    return std::nullopt;
  }
  return c;
}
double guardSide(const Match& W, const Skater* p) { const Pressure n = pressure(W, *p); if (!n.q) return 0.6; return toBody(*p, n.q->x, n.q->z).s > 0 ? -1 : 0.95; }
void clearPuck(Match& W, Skater* p) {
  const TeamView f = teamView(W, p->team); const double X = f.X(p->x), S = f.S(p->z), side = sgn(orOne(S));
  if (X > 0.2) startPassAt(W, p, f.x(29.2), f.z(side * 7.6), false, 19, 0);
  else startPassAt(W, p, f.x(mind(8, X + 24)), f.z(side * 12.2), false, W.rules.advantage(p->team) < 0 ? 24 : std::sqrt(2 * tune.iceFriction * (10 - X)) + 1.5, 2.8);
}
bool isShot(const ActionPtr& a) { return a && a->kind == Action::Shot; }

} // namespace

void control(Match& W, User& u, double dt, bool passive) {
  const Input i = u.in, w = u.was; Skater* p = u.p; const Puck& k = W.puck; const int t = u.team;
  const auto press = [&](bool Input::*n) { return i.*n && !(w.*n); };
  const auto letGo = [&](bool Input::*n) { return !(i.*n) && w.*n; };
  const bool any = i.x != 0 || i.z != 0 || i.shoot || i.pass || i.check || i.look || i.lift || i.drop || i.back;
  u.idle = any || (i.moved && W.phase == Phase::Play && u.idle < 6) ? 0 : u.idle + dt;
  if (p && !u.automatic) {
    if ((W.phase == Phase::Setup || W.phase == Phase::Set || W.phase == Phase::Draw) && (W.drawers[0] == p || W.drawers[1] == p)) {
      if (press(&Input::shoot) || press(&Input::pass) || press(&Input::check) || press(&Input::lift)) { const double way[2] = { i.x, i.z }; W.pressDraw(t, hyp(i.x, i.z) > 0.3 ? way : nullptr); }
    }
    if (press(&Input::change) && W.phase == Phase::Play) { W.changeAsk[t] = W.t + 4; W.say(NewsKind::Tip, "Line change", t); }
    if (press(&Input::pull)) { W.pullAsk[t] = W.pullAsk[t] != 0 ? 0 : 1; W.say(NewsKind::Tip, W.pullAsk[t] != 0 ? "Goalie to the bench when you have the puck" : "Goalie stays in", t); }
  }
  u.mate = nullptr; if (passive || !p) { u.was = i; return; }

  const bool has = k.owner == p; const double l = mind(1, hyp(i.x, i.z));
  p->wish.x = i.x; p->wish.z = i.z; p->wish.hustle = i.hustle && p->legs > 0.03; p->wish.brake = i.back && l < 0.1;
  p->face.reset(); if (i.back && !has) p->face = fatan2(k.x - p->x, k.z - p->z);
  // where the pointer or the keys point
  const bool aims = i.hasNet || i.hasAim; const double tx = i.hasNet ? W.dir(t) * GOAL : i.aimX, tz = i.hasNet ? i.netZ : i.aimZ;
  const double ax = aims ? tx - p->x : l > 0.1 ? i.x : fsin(p->h), az = aims ? tz - p->z : l > 0.1 ? i.z : fcos(p->h), ad = orOne(hyp(ax, az));
  // the puck follows the pointer when it is close, and leans that way when it is not
  if (has && !p->act) {
    const SideFront b = aims ? toBody(*p, tx, tz) : SideFront{ 0.4, 9 }; const double close = sat((4.2 - ad) / 1.6), side = aims ? clampd(b.s / ad, -1, 1) : 0;
    const double want = mix(side * 0.42 - 0.05, clampd(b.s - 0.44, -1.25, 0.60), close), f = close * clampd(b.f - 1.15, -0.45, 0.40);
    u.busy = damp(u.busy, std::fabs(want - p->deke) * 6 * close, 5, dt);
    p->deke = damp(p->deke, want, 13, dt); p->dekeF = damp(p->dekeF, f, 13, dt);
  } else { u.busy = 0; if (!has) p->deke = p->dekeF = 0; }
  // his head: looks where you point; the puck pulls it down when his hands are busy; the look key lifts it
  Head& h = p->head; u.marks = threats(W, *p); const std::vector<Threat>& danger = u.marks; h.up = false;
  if (i.look) {
    h.up = has; u.scan -= dt;
    if (u.scan <= 0 || !u.at) {
      const Skater* q = nullptr; for (const Threat& d : danger) if (!d.seen || d.t < 1) { q = d.q; break; }
      if (!q) { double longest = 0; for (const Skater* s : W.skaters) if (s->team == t && s != p) { const double ago = lastSaw(*p, *s, W); if (!q || ago > longest) { q = s; longest = ago; } } }
      u.at = q; u.scan = 0.34; if (!w.look) u.scan = 0.42;
    }
    const Skater* s = u.at; h.at(s ? s->x : p->x + ax * 6, s ? s->z : p->z + az * 6, 1.3);
  } else {
    u.at = nullptr; u.scan = 0;
    if (has && (u.busy > 1.1 || (aims && ad < 1.9))) h.at(k.x, k.z, 0);
    else if (aims || l > 0.1) h.at(p->x + ax / ad * maxd(3, ad), p->z + az / ad * maxd(3, ad), has ? 0.7 : 0.9);
    else if (has) h.at(p->x + fsin(p->h) * 5, p->z + fcos(p->h) * 5, 0.7);
    else h.at(k.x, k.z, k.y);
  }
  // shoot: tap for a snap shot, hold for a wrist shot, keep holding for a slap shot
  const ActionPtr a = p->act; // what he was doing before this press
  if (press(&Input::shoot)) {
    if (has) {
      if (const std::optional<Aim> s = shotAim(W, p, i)) startShot(W, p, ShotKind::Wrist, *s);
      else startPassAt(W, p, p->x + ax / ad * 40, p->z + az / ad * 40, false, 24, 0.6);
    } else {
      const bool coming = !k.owner && !k.held && hyp(k.vx, k.vz) > 6 && ((p->x - k.x) * k.vx + (p->z - k.z) * k.vz) > 0 && segDist(p->x, p->z, k.x, k.z, k.x + k.vx * 1.6, k.z + k.vz * 1.6).d < 1.9;
      if (coming && toBody(*p, k.x, k.z).f > -1) startShot(W, p, ShotKind::OneTimer, shotAim(W, p, i).value_or(Aim{ 0, 0.3 }));
      else startPoke(W, p);
    }
  }
  const bool oneTimer = isShot(a) && a->shot == ShotKind::OneTimer;
  if (isShot(a) && a->phase == Action::Load && !oneTimer) {
    if (const std::optional<Aim> s = shotAim(W, p, i)) a->aim = *s;
    if (i.shoot && a->shot != ShotKind::Slap && a->load > 0.50 && p->bs > 0) { a->shot = ShotKind::Slap; a->load = 0; a->spot = true; a->turn = 0.55; a->slow = 0.72; }
    if (!i.shoot) { if (a->shot == ShotKind::Wrist && a->load < 0.13) { a->shot = ShotKind::Snap; fireShot(W, p, 1); } else if (a->shot != ShotKind::Slap || a->load > 0.26) fireShot(W, p, a->load / (a->shot == ShotKind::Slap ? 0.7 : 0.45)); }
  }
  if (oneTimer && a->phase == Action::Load) {
    if (const std::optional<Aim> s = shotAim(W, p, i)) a->aim = *s;
    p->face = fatan2(W.dir(t) * GOAL - p->x, a->aim.z - p->z) + 0.35 * p->hand;
    if (letGo(&Input::shoot) && a->load > 0.7) p->act = nullptr;
  }
  // pass: tap along the ice, hold to lift it over a stick; without the puck, switch skater
  const Spot pointed{ i.aimX, i.aimZ };
  const auto target = [&] { return passTarget(W, *p, ax, az, i.hasAim ? &pointed : nullptr); };
  u.mate = has ? target() : nullptr;   // the ring on the ice shows whom a pass would find
  const auto send = [&](bool high) {
    if (Skater* q = target()) startPass(W, p, q, high);
    else startPassAt(W, p, p->x + ax / ad * 14, p->z + az / ad * 14, high);
    u.passing = 0;
  };
  if (press(&Input::pass)) { if (has) u.passing = 0.001; else if (!oneTimer) { if (Skater* q = W.nearest(t, p)) { u.p = q; u.took = W.t; } } }
  else if (u.passing != 0 && has) { u.passing += dt; if (!i.pass) send(false); else if (u.passing > 0.20) send(true); }
  else u.passing = 0;
  // the shoulder, or a body between him and the puck
  if (has) { p->protect = damp(p->protect, i.check ? guardSide(W, p) : 0, 11, dt); if (i.check) p->brace = maxd(p->brace, !danger.empty() && danger[0].seen ? 0.35 : 0.1); }
  else if (press(&Input::check)) {
    Skater* q = nullptr; double bd = 3.4;
    for (Skater* s : W.skaters) if (s->team != t && !s->down) { const double d = hyp(s->x - p->x, s->z - p->z), f = std::fabs(wrap(fatan2(s->x - p->x, s->z - p->z) - p->h)); if (d < bd && (f < 1.3 || d < 1)) { bd = d; q = s; } }
    startCheck(W, p, q);
  }
  if (!has) p->protect = 0;
  if (press(&Input::lift)) { if (has) send(true); else startLift(W, p); }
  if (press(&Input::drop)) { if (has) clearPuck(W, p); else startBlock(W, p); }
  // his stick covers the lane you point at
  p->guard.reset(); if (!has && k.owner && k.owner->team != t && hyp(k.x - p->x, k.z - p->z) < 4.5) p->guard = Spot{ k.x, k.z };
  if (k.shot && k.shot->by->team == t && k.shot->by != p) tipShot(W, p);
  p->shiftOver = p->legs < 0.3; u.was = i;
}

} // namespace fsh
