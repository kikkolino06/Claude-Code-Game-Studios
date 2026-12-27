// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
// Two referees and two linesmen. They skate out of the way, hold up an arm for a waiting call and
// give the signal for it. They have heads too: a foul is only called when a referee saw it.
#include "FshMatch.h"

namespace fsh {

using namespace rink;

/** Show a signal: secs, or held until it is dropped. */
void showSign(Official* o, Signal name, double secs, CallKind hold) {
  if (!o) return;
  Official::Showing s; s.name = name; s.secs = secs; s.hold = hold; s.k = o->sign ? o->sign->k : 0;
  o->sign = s;
}
void lowerSign(Match& W, CallKind hold) { for (const auto& o : W.officials) if (o->sign && o->sign->hold == hold) { o->sign->hold = CallKind::None; o->sign->secs = 0; } }
Official* nearestOfficial(const Match& W, double x, double z, Who kind) {
  Official* best = nullptr; double least = 0;
  for (const auto& o : W.officials) {
    if (kind != Who::Anyone && o->referee != (kind == Who::Referee)) continue;
    const double d = hyp(o->x - x, o->z - z); if (!best || d < least) { best = o.get(); least = d; }
  }
  return best;
}
Signal signFor(FoulType type) {
  switch (type) {
  case FoulType::Trip: return Signal::Trip;
  case FoulType::Hook: return Signal::Hook;
  case FoulType::Hold: return Signal::Hold;
  case FoulType::Slash: return Signal::Slash;
  case FoulType::Interference: case FoulType::GoalieInterference: return Signal::Interference;
  case FoulType::Crosscheck: return Signal::Crosscheck;
  case FoulType::Rough: return Signal::Rough;
  case FoulType::Board: case FoulType::BoardMajor: case FoulType::Behind: return Signal::Board;
  case FoulType::Charge: return Signal::Charge;
  case FoulType::Head: return Signal::Head;
  case FoulType::Highstick: case FoulType::HighstickBlood: return Signal::Highstick;
  case FoulType::TooMany: return Signal::TooMany;
  case FoulType::Cover: return Signal::PenaltyShot;
  default: return Signal::Delay;
  }
}

/** Did a referee see that? Returns the one who did. */
Official* sawFoul(Match& W, double x, double z) {
  for (const auto& o : W.officials) {
    if (!o->referee) continue;
    const double d = hyp(o->x - x, o->z - z), v = sees(*o, x, z);
    if (v == 0 || d > 30) continue;
    double clear = 1;
    for (const Skater* p : W.skaters) if (hyp(p->x - x, p->z - z) > 1.2 && segDist(p->x, p->z, o->x, o->z, x, z).d < 0.35) clear -= 0.45;
    if (W.rand.next() < (v == 1 ? 0.95 : 0.55) * maxd(0.1, clear) * (1 - 0.35 * sat((d - 12) / 18))) return o.get();
  }
  return nullptr;
}

void officiate(Match& W, Official* o, double dt) {
  const Puck& k = W.puck; const int i = o->idx; double x, z, urgency = 0.6;
  if (o->sign) { Official::Showing& s = *o->sign; s.t += dt; const bool on = s.hold != CallKind::None || s.t < s.secs; s.k = toward(s.k, on ? 1 : 0, dt * 4.5); if (!on && s.k <= 0) o->sign.reset(); }
  o->head.at(k.x, k.z, k.y); o->face.reset();
  if (W.dropper == o) { // holding the puck over the dot, back to the far boards
    x = W.dot.x; z = W.dot.z - 1.02;
    const double away = hyp(o->x - x, o->z - z);
    goTo(W, o, x, z, 0, 0, 0.7);
    if (away < 1.4) o->face = 0;
    o->head.at(W.dot.x, W.dot.z + 1.5, 0.6);
    return;
  }
  if (o->referee) {
    const double end = i == 0 ? -1 : 1; const bool deep = k.x * end > 6;
    if (k.z * o->side > 6.5 && std::fabs(k.x - o->x) < 13) o->side = -o->side;      // always across from the puck
    if (deep) { x = end * (GOAL - 0.4 + (std::fabs(k.z) < 4 ? 0.8 : 0)); z = o->side * 9.6; if (k.x * end > 23 && k.z * o->side > 1) x = end * 20.5; }
    else { x = clampd(k.x + end * 9.5, -25, 25); z = o->side * 9.4; }
    urgency = 0.8;
  } else {
    const double line = i == 2 ? -1 : 1; const bool close = std::fabs(k.x - line * 8) < 13;
    x = line * (close ? 8.6 : 4.0); z = (i == 2 ? 1 : -1) * 11.7;
  }
  const double d = hyp(k.x - o->x, k.z - o->z);
  if (d < 3.2 && W.live) { const Boards b = boards(o->x, o->z); x = o->x + (o->x > k.x ? 2.6 : -2.6); z = b.d < 1.6 ? o->z : z; urgency = 1; }
  goTo(W, o, x, z, 0, 0, urgency);
  if (hyp(o->wish.x, o->wish.z) < 0.62) o->face = fatan2(k.x - o->x, k.z - o->z);
}

} // namespace fsh
