// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
// Injuries. Heavy hits, blocked shots, high sticks and falls into the boards can hurt a player.
// A hit he saw coming hurts him far less often than one he never saw. He is shaken up (off for a
// few shifts), out for the period, or out for the match. The whistle follows the real rule: play
// goes on until his own team has the puck, unless it looks serious.
#include "FshMatch.h"
#include <algorithm>
#include <cctype>

namespace fsh {

using namespace rink;

namespace {

constexpr double GATE = -12.2, BENCH[2] = { -5.4, 5.4 };
const char* partText(HurtPart p) { return p == HurtPart::Knee || p == HurtPart::Foot ? "Lower-body injury" : p == HurtPart::Cut ? "Cut on the cheek" : "Upper-body injury"; }
const char* howLong(int severity) { return severity == 1 ? "Shaken up" : severity == 2 ? "out for the period" : "will not return"; }
void stand(Skater* p) { p->wish.x = p->wish.z = 0; }
void lookDown(Skater* p) { p->head.at(p->x + fsin(p->h) * 1.1, p->z + fcos(p->h) * 1.1, 0); }

} // namespace

bool fit(const Skater* p) { return !p->boxed && !p->hurt && !p->gone; }

double hurtOdds(const Blow& e) {
  double from = 0, over = 1, top = 1;
  switch (e.cause) {
  case HurtCause::Hit: from = 5.6; over = 6; top = 0.15; break;
  case HurtCause::Boards: from = 7.4; over = 5; top = 0.13; break;
  case HurtCause::Block: from = 22; over = 24; top = 0.05; break;
  case HurtCause::Goalie: from = 5.4; over = 5; top = 0.16; break;
  case HurtCause::Stick: return 1;
  }
  const double x = sat((e.force - from) / over);
  return mind(1, top * fpow(x, 1.3) * (e.cause == HurtCause::Hit ? (e.saw ? 0.5 : 1.7) * (e.wall ? 1.4 : 1) * (e.behind ? 1.4 : 1) : 1));
}
int hurtHow(const Blow& e, double r) {
  if (e.cause == HurtCause::Stick) return 1;
  const bool block = e.cause == HurtCause::Block;
  const double bad = sat((e.force - (block ? 34 : 7.5)) / (block ? 14 : 5)) * 0.35 + (!e.saw ? 0.10 : 0);
  return r < 0.62 - bad ? 1 : r < 0.88 - bad * 0.5 ? 2 : 3;
}

/** Something hit him that might hurt: roll for it. */
bool Match::risk(Person* p, const Blow& e) {
  if (!options.injuries || p->hurt || p->gone || !live || shootLive) return false;
  const double pace = clampd(5 / options.minutes, 0.25, 1.4) * tune.injuryRate, fewer = std::count_if(men[p->team].begin(), men[p->team].end(), [](const auto& q) { return q->hurt || q->gone; }) >= 3 ? 0 : 1;
  if (rand.next() > hurtOdds(e) * (e.cause == HurtCause::Stick ? 1 : pace) * fewer) return false;
  const double r = rand.next(); const bool blind = e.cause == HurtCause::Goalie || !e.saw; HurtPart part;
  if (e.cause == HurtCause::Stick) part = HurtPart::Cut;
  else if (e.cause == HurtCause::Block) part = r < 0.45 ? HurtPart::Foot : r < 0.75 ? HurtPart::Hand : HurtPart::Ribs;
  else if (e.cause == HurtCause::Boards) part = r < 0.6 ? HurtPart::Shoulder : HurtPart::Ribs;
  else part = r < 0.35 && blind ? HurtPart::Head : r < 0.7 ? HurtPart::Shoulder : r < 0.86 ? HurtPart::Ribs : HurtPart::Knee;
  injure(p, hurtHow(e, rand.next()), part, e);
  return true;
}
void Match::injure(Person* who, int sev, HurtPart part, const Blow&) {
  Hurt h; h.severity = sev; h.part = part; h.at = t; h.period = rules.period;
  h.back = sev == 1 ? t + rand.range(40, 85) * tune.injuryTime * clampd(options.minutes / 5, 0.6, 3) : kNever;
  h.side = rand.next() < 0.5 ? -1 : 1;
  who->hurt = h;
  if (!who->goalie) {
    Skater* p = static_cast<Skater*>(who);
    if (part == HurtPart::Cut) p->mark = h.side;
    if (!p->down) {
      const double nx = rand.range(-1, 1), nz = rand.range(-1, 1);
      knock(*this, p, nx, nz, 3, part == HurtPart::Knee || part == HurtPart::Foot ? std::optional<Fall>(Fall::Side) : part == HurtPart::Cut ? std::optional<Fall>(Fall::Fours) : std::nullopt);
    }
    if (p->down) { const double a = rand.range(2.2, 3.4), b = rand.range(5, 6), c = rand.range(6, 7.5); p->down->stay = sev == 1 ? a : sev == 2 ? b : c; p->down->up = 2.1; p->down->hurt = true; }
    for (User& u : users) if (u.p == p) if (Skater* q = nearest(u.team, p)) u.p = q;
  }
  stats[who->team].hurt++;
  effect(FxType::Hurt, who->x, who->z, sev / 3.0).who = who;
  say(NewsKind::Injury, part == HurtPart::Cut ? "Cut by a high stick" : sev == 1 ? "Shaken up" : who->goalie ? "Goalie down" : "Down on the ice", who->team, who);
  rules.injured({ who->team, who->id, who->x, who->z, sev == 3 || who->goalie }); hear();
}
/** The verdict from the bench, once he is off the ice. */
void Match::verdict(Skater* p) {
  if (!p->hurt || p->hurt->off) return;
  Hurt& h = *p->hurt; h.off = true;
  if (h.severity == 1) { if (h.part == HurtPart::Cut) say(NewsKind::Injury, "Cut on the cheek: being stitched", p->team, p); return; }
  if (h.severity == 3) p->gone = true;
  say(NewsKind::Injury, std::string(partText(h.part)) + ": " + howLong(h.severity), p->team, p).out = true;
}
/** Hurt while the play goes on: up slowly, then to the bench, and a teammate over the boards. */
void Match::nurse(Skater* p) {
  stand(p); p->wish.hustle = false; p->face.reset(); p->checking = 0; p->noGrab = 0.4; p->act = nullptr; lookDown(p);
  if (p->down || p->leaving) return;
  if (p->hurt->severity == 1) rules.recovered(p->team, p->id);                      // he can make his own way off
  const bool d = isDefence(p->info->pos); Skater* n = nullptr;
  std::vector<Skater*> list; for (const auto& q : men[p->team]) if (!q->on && fit(q.get())) list.push_back(q.get());
  std::stable_sort(list.begin(), list.end(), [&](const Skater* a, const Skater* b) { const int k = (isDefence(b->info->pos) == d) - (isDefence(a->info->pos) == d); return (k ? k : b->legs - a->legs) < 0; });
  if (!list.empty()) { n = list[0]; n->on = true; }
  Leaving l; l.x = BENCH[p->team] + rand.range(-2, 2); l.next = n; p->leaving = l;
}
/** Play has stopped with somebody hurt: his nearest teammates go to him and see him off. */
bool Match::tend(Skater* p, double) {
  Skater* man = nullptr; for (Skater* q : skaters) if (q->hurt) { man = q; break; }
  if (!man) { look = nullptr; return false; }
  const double x = BENCH[man->team]; const bool off = hyp(man->x - x, man->z - GATE) < 1.0 && !man->down;
  if (p == man) {
    look = p; hold = maxd(hold, mind(9.5, phaseT + 0.5));
    if (p->down) { stand(p); if (phaseT > 2.4) p->down->stay = mind(p->down->stay, p->down->t + 0.1); }
    else { goTo(*this, p, x, GATE + 0.3, 0, 0, 0.75); p->wish.hustle = false; }
    p->face.reset(); lookDown(p);
    if (off) { skaters.erase(std::find(skaters.begin(), skaters.end(), p)); p->on = false; p->leaving.reset(); verdict(p); look = nullptr; hold = mind(hold, phaseT + 1.3); }
    else if (phaseT > 9.2) verdict(p);
    return true;
  }
  std::vector<Skater*> helpers; for (Skater* q : skaters) if (q->team == man->team && q != man) helpers.push_back(q);
  std::stable_sort(helpers.begin(), helpers.end(), [&](const Skater* a, const Skater* b) { return hyp(a->x - man->x, a->z - man->z) < hyp(b->x - man->x, b->z - man->z); });
  const int i = !helpers.empty() && helpers[0] == p ? 0 : helpers.size() > 1 && helpers[1] == p ? 1 : -1;
  if (i < 0) { p->head.at(man->x, man->z, 0.6); stand(p); p->cheer = 0; return true; }
  const double s = i ? -1 : 1, c = fcos(man->h), n = fsin(man->h), wide = man->down ? 1.0 : 0.62; // one at each side of him
  goTo(*this, p, man->x + s * c * wide - n * 0.1, man->z - s * n * wide - c * 0.1, man->vx, man->vz, man->down ? 0.45 : 0.4); p->wish.hustle = false;
  if (hyp(p->x - man->x, p->z - man->z) < 1.5) p->face = man->down ? fatan2(man->x - p->x, man->z - p->z) : man->h;
  p->head.at(man->x, man->z, man->down ? 0.2 : 1.2); p->cheer = 0;
  return true;
}
/** Every so often: who is ready to play again. */
void Match::heal() {
  for (auto& l : men) for (const auto& q : l) {
    Skater* p = q.get(); if (!p->hurt || p->on) continue;
    verdict(p);
    if (!p->gone && (t > p->hurt->back || (p->hurt->severity == 2 && rules.period > p->hurt->period))) { p->hurt.reset(); p->legs = maxd(0.7, p->legs); say(NewsKind::Small, "Back on the bench and ready", p->team, p); }
  }
  for (auto& l : keepers) for (const auto& g : l) if (g->hurt && g->hurt->severity == 1 && !live && phase != Phase::Dead) g->hurt.reset();
}
/** A goalie who cannot go on gives way to the one on the bench. */
void Match::relieve() {
  for (int s = 0; s < 2; s++) {
    Goalie* g = goalies[s]; if (!g || !g->hurt) continue;
    if (g->hurt->severity == 1 || keepers[s][static_cast<size_t>(1 - inGoal[s])]->gone) { g->hurt.reset(); continue; }
    g->gone = true; g->hurt->off = true; inGoal[s] = 1 - inGoal[s]; goalies[s] = keepers[s][static_cast<size_t>(inGoal[s])].get();
    std::string part = partText(g->hurt->part); part[0] = static_cast<char>(std::tolower(static_cast<unsigned char>(part[0])));
    say(NewsKind::Injury, "Goalie change: " + part, s, g).out = true;
  }
}

} // namespace fsh
