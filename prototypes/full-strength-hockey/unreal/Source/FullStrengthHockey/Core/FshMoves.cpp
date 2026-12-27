// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
// What a skater does with the stick and the shoulder: shots, one-timers, passes, pokes, lifts,
// checks and blocks. People and the computer use exactly the same moves with the same limits.
#include "FshMatch.h"

namespace fsh {

using namespace rink;

namespace {

bool hasPuck(const Match& W, const Skater* p) { return W.puck.owner == p; }
bool isFree(const Skater* p) { return !p->down && p->stagger <= 0.12 && p->noAct <= 0; }
bool backhand(const Skater& p, double x, double z) { const double s = toBody(p, x, z).s; return p.bs < 0.02 || (s < -2.2 && p.bs < 0.35); }
ActionPtr newAction(Action::Kind kind) { ActionPtr a = std::make_shared<Action>(); a->kind = kind; return a; }

/** A blade above the shoulders near somebody's face. */
void highStick(Match& W, Skater* p) {
  if (p->hsT > W.t) return;
  for (Skater* q : W.skaters) if (q->team != p->team && !q->down && hyp(q->x - p->bx, q->z - p->bz) < 0.34) {
    p->hsT = W.t + 2;
    if (W.rand.next() < 0.5) {
      q->stagger = maxd(q->stagger, 0.5);
      Blow e; e.cause = HurtCause::Stick; e.force = 1;
      const bool cut = W.live && W.rand.next() < 0.22 && W.risk(q, e);
      W.foul(cut ? FoulType::HighstickBlood : FoulType::Highstick, p, q);
    }
  }
}

void waitForPass(Match& W, Skater* p, Action& a) {
  const Puck& k = W.puck;
  if (hasPuck(W, p)) { const Aim aim = a.aim; p->act.reset(); startShot(W, p, ShotKind::Slap, aim); return; }
  if (k.owner || k.held || a.load < 0.16) return;
  const Spot at = toWorld(*p, 0.70, 0.55);
  const double rx = k.x - at.x, rz = k.z - at.z, vx = k.vx - p->vx, vz = k.vz - p->vz, v2 = vx * vx + vz * vz;
  if (v2 < 16) return;
  const double t = -(rx * vx + rz * vz) / v2, miss = hyp(rx + vx * t, rz + vz * t);
  if (t > 0 && t < 0.135 && miss < 0.55 && k.y < 0.35) { a.phase = Action::Fire; a.t = 0; a.strike = maxd(0.05, t); a.power = 1; a.off = miss; p->noGrab = 0.25; }
}

/** Send the puck at a point with gravity allowed for and some honest error. */
void launch(Match& W, Skater* p, double tx, double ty, double tz, double v, double spread, const ShotPtr& shot) {
  const Puck& k = W.puck; const double dx = tx - k.x, dz = tz - k.z, d = maxd(0.5, hyp(dx, dz));
  const double yaw = fatan2(dx, dz) + W.rand.norm() * spread * kDeg;
  const double t = d / v, up = (ty + 0.5 * kGravity * t * t) / t + W.rand.norm() * spread * kDeg * v * 0.62;
  const double vy = ty < 0.06 && up < v * 0.05 ? 0 : clampd(up, 0, v * 0.6), vh = std::sqrt(maxd(1, v * v - vy * vy));
  releasePuck(W, p, fsin(yaw) * vh, vy, fcos(yaw) * vh, shot, 0.35);
  W.effect(FxType::Shot, k.x, k.z, sat((v - 15) / 28)).shot = shot->kind;
  W.onShot(shot);
}

void strike(Match& W, Skater* p, const Action& a) {
  const Puck& k = W.puck; const Spot at = toWorld(*p, 0.70, 0.55);
  if (a.shot == ShotKind::OneTimer) {
    if ((k.owner && k.owner != p) || k.held || hyp(k.x - at.x, k.z - at.z) > 0.62) { W.effect(FxType::Whiff, at.x, at.z, 0); return; }
  } else if (!hasPuck(W, p)) return;
  const double look = sees(*p, a.net * GOAL, 0); const bool sure = look == 1 && !p->head.down;
  const double pow = a.power;
  double v, spread;
  switch (a.shot) {
    case ShotKind::Slap: v = tune.slapSpeed * (0.82 + 0.18 * pow); spread = 1.55; break;
    case ShotKind::OneTimer: v = tune.slapSpeed * 0.95; spread = 1.45 + a.off * 2.2 + (k.wobble != 0 ? 0.8 : 0); break;
    case ShotKind::Snap: v = tune.snapSpeed; spread = 1.25; break;
    case ShotKind::Backhand: v = tune.backhandSpeed * (0.86 + 0.24 * pow); spread = 1.6; break;
    default: v = tune.wristSpeed * (0.84 + 0.24 * pow); spread = 1.05 - 0.25 * pow; break;
  }
  v *= 0.90 + 0.18 * p->a.shot;
  spread *= tune.shotSpread * (1.55 - 0.95 * p->a.acc) * (sure ? 0.78 : look != 0 ? 1.15 : 1.75) * W.aimHelp(p);
  spread *= 1 + 0.5 * sat(p->stagger * 4) + 0.35 * sat((1.6 - pressure(W, *p).d) / 1.2);
  ShotPtr shot = std::make_shared<ShotInfo>();
  shot->by = p; shot->kind = a.shot; shot->t = W.t; shot->looked = sure; shot->x = k.x; shot->z = k.z; shot->aim = a.aim;
  launch(W, p, a.net * GOAL, clampd(a.aim.y, 0.02, 1.6), a.aim.z, v, spread, shot);
}

void shotStep(Match& W, Skater* p, Action& a, double dt) {
  a.t += dt;
  const bool slap = a.shot == ShotKind::Slap, one = a.shot == ShotKind::OneTimer, back = a.shot == ShotKind::Backhand;
  if (a.phase == Action::Load) {
    a.load += dt;
    if (!one && !hasPuck(W, p)) { p->act.reset(); return; }
    if (slap || one) {
      const double k = ease(a.load / 0.34);
      a.quick = 0.9;
      p->ts = mix(0.7, 0.92, k); p->tf = mix(0.6, -0.72, k); p->ty = mix(0, one ? 0.95 : 1.35, k);
      p->twist = damp(p->twist, 0.95 * p->hand, 8, dt); p->pitch = damp(p->pitch, 0.10, 6, dt); p->crouch = damp(p->crouch, 0.05, 6, dt);
      if (one) waitForPass(W, p, a);
    } else {
      const double q = back ? -1 : 1, k = ease(a.load / 0.22);
      p->ts = mix(0.45, q > 0 ? 0.86 : -0.52, k); p->tf = mix(1.0, 0.30, k); p->ty = 0;
      p->twist = damp(p->twist, 0.62 * p->hand * q, 9, dt); p->crouch = damp(p->crouch, 0.06, 6, dt);
    }
    if (a.load > 2.2) { if (one) p->act.reset(); else fireShot(W, p, 1); }
    return;
  }
  if (a.phase == Action::Fire) {
    const bool hard = slap || one; const double length = hard ? 0.115 : a.shot == ShotKind::Snap ? 0.06 : 0.09;
    a.quick = hard ? 2.3 : 1.7;
    p->ts = hard ? 0.70 : back ? -0.1 : 0.5; p->tf = hard ? 0.62 : 1.05; p->ty = 0;
    p->twist = damp(p->twist, (back ? -0.35 : 0.0) * p->hand, 22, dt);
    if (a.t >= (a.strike >= 0 ? a.strike : length)) { a.phase = Action::Follow; a.t = 0; strike(W, p, a); }
    return;
  }
  const double high = clampd(0.25 + a.aim.y * 0.8 + (slap ? 0.45 : 0), 0.2, 1.7), q = back ? -1 : 1;
  a.quick = 1.4;
  p->ts = -0.15 * q; p->tf = 1.30; p->ty = high * ease(a.t / 0.12) * (1 - ease((a.t - 0.26) / 0.22));
  p->twist = damp(p->twist, -0.55 * p->hand * q, 14, dt); p->crouch = damp(p->crouch, 0, 6, dt);
  if (p->ty > 1.05) highStick(W, p);
  if (a.t > 0.42) p->act.reset();
}

// ---- passes ------------------------------------------------------------------------------------------
void passStep(Match& W, Skater* p, Action& a, double dt) {
  a.t += dt;
  if (!a.done) {
    if (!hasPuck(W, p)) { p->act.reset(); return; }
    p->ts = p->bs > 0 ? 0.62 : -0.42; p->tf = 0.62; p->ty = 0;
    if (a.t < 0.085) return;
    a.done = true; a.t = 0;
    Skater* q = a.to; const Puck& k = W.puck;
    double v = a.speed != 0 ? a.speed : passSpeedFor(q ? hyp(q->x - k.x, q->z - k.z) : hyp(a.x - k.x, a.z - k.z));
    Lead at = q ? leadFor(W, *q, v) : Lead{ a.x, a.z, 0 };
    if (q) { v = a.speed != 0 ? a.speed : passSpeedFor(hyp(at.x - k.x, at.z - k.z)); at = leadFor(W, *q, v); }
    const double seen = q ? ((sees(*p, q->x, q->z) == 1 && !p->head.down) || (lastSaw(*p, *q, W) < 0.35 && p->head.up) ? 1 : lastSaw(*p, *q, W) < 0.8 ? 0.5 : 0) : 1;
    double spread = tune.passSpread * (1.5 - 0.95 * p->a.pass) * (seen == 1 ? tune.lookedPass : seen != 0 ? 1 : tune.blindPass);
    if (backhand(*p, at.x, at.z)) spread *= 1.35;
    const double off = std::fabs(wrap(fatan2(at.x - p->x, at.z - p->z) - p->h));
    if (off > 1.9) spread *= 1.7;
    spread *= 1 + 0.6 * sat((1.5 - pressure(W, *p).d) / 1.1);
    const double yaw = fatan2(at.x - k.x, at.z - k.z) + W.rand.norm() * spread * kDeg, d = hyp(at.x - k.x, at.z - k.z);
    const double vy = a.saucer ? clampd(kGravity * d * 0.36 / v, 0.8, 3.3) : a.lift;
    a.yaw = yaw;
    releasePuck(W, p, fsin(yaw) * v, vy, fcos(yaw) * v, nullptr, 0.42);
    PassPtr pass = std::make_shared<PassInfo>();
    pass->by = p; pass->to = q; pass->t = W.t; pass->x = at.x; pass->z = at.z; pass->looked = seen == 1;
    W.puck.pass = pass;
    W.effect(FxType::Pass, k.x, k.z, sat(v / 28));
    W.onPass(p, q, seen);
    return;
  }
  const double f = wrap((a.yaw != 0 ? a.yaw : p->h) - p->h) * p->hand;
  p->ts = clampd(0.3 + fsin(f) * 0.8, -0.8, 1.1); p->tf = 0.75 + 0.5 * maxd(0, fcos(f)); p->ty = 0.10;
  if (a.t > 0.20) p->act.reset();
}
bool beginPass(Match& W, Skater* p, const ActionPtr& a) {
  if (!hasPuck(W, p) || !isFree(p) || (p->act && p->act->kind != Action::Shot)) return false;
  a->turn = 0.9; a->slow = 0.95;
  p->act = a;
  return true;
}

// ---- defending ------------------------------------------------------------------------------------------
void pokeStep(Match& W, Skater* p, Action& a, double dt) {
  a.t += dt;
  Puck& k = W.puck; const SideFront b = toBody(*p, k.x + k.vx * 0.03, k.z + k.vz * 0.03);
  const double l = orOne(hyp(b.s, b.f)), r = mind(l, tune.pokeReach);
  p->one = 1;
  if (a.t < 0.22 && b.f > -0.6) { p->ts = b.s / l * r; p->tf = b.f / l * r; } else { p->ts = 0.4; p->tf = 1.0; }
  p->ty = 0;
  if (!a.hit && a.t < 0.26 && hyp(p->bx - k.x, p->bz - k.z) < 0.27) {
    a.hit = true;
    Skater* c = k.owner;
    if (!c) { k.vx += fsin(p->h) * 3 + p->bvx * 0.15; k.vz += fcos(p->h) * 3 + p->bvz * 0.15; touchPuck(W, p, TouchKind::Stick); p->noGrab = 0.1; return; }
    if (c->team == p->team) return;
    const bool saw = sees(*c, p->x, p->z) > 0, shield = std::fabs(c->protect) > 0.5;
    const double win = 0.56 + 0.45 * (p->a.stick - c->a.hands) + (saw ? -0.10 : 0.14) - (shield ? 0.26 : 0) - (c->head.up ? -0.06 : 0);
    if (W.rand.next() < win) {
      const double h = fatan2(p->bx - p->x, p->bz - p->z) + W.rand.range(-0.8, 0.8), v = W.rand.range(2.5, 6);
      k.owner = nullptr; k.vx = fsin(h) * v + c->vx * 0.4; k.vz = fcos(h) * v + c->vz * 0.4; c->noGrab = 0.42; p->noGrab = 0.06;
      touchPuck(W, p, TouchKind::Stick); W.effect(FxType::Stick, k.x, k.z, 0.6); W.stats[p->team].takeaways++;
    } else W.effect(FxType::Stick, k.x, k.z, 0.4);
  }
  // a stick that finds skates instead of the puck trips him
  if (!a.hit && !a.fouled) for (Skater* q : W.skaters) {
    if (q->team == p->team || q->down) continue;
    if (hyp(p->bx - q->x, p->bz - q->z) < 0.20 && a.t > 0.05) {
      a.fouled = true;
      if (W.rand.next() < 0.30 + 0.25 * (1 - p->a.stick)) { knock(W, q, fsin(q->h), fcos(q->h), 2.5, Fall::Belly); W.foul(FoulType::Trip, p, q); }
    }
  }
  if (a.t > 0.40) p->act.reset();
}

void liftStep(Match& W, Skater* p, Action& a, double dt) {
  a.t += dt;
  Skater* q = a.on; const SideFront b = toBody(*p, q->bx, q->bz);
  p->ts = clampd(b.s, -1, 1.3); p->tf = clampd(b.f - 0.1, 0.2, 1.7); p->ty = a.t < 0.12 ? 0.05 : 0.30;
  if (!a.hit && a.t > 0.13) {
    a.hit = true;
    if (hyp(p->bx - q->bx, p->bz - q->bz) < 0.55) {
      const bool behind = fcos(wrap(q->h - p->h)) > 0.4 && toBody(*q, p->x, p->z).f < -0.2;
      const double win = 0.60 + 0.4 * (p->a.stick - q->a.hands) - (sees(*q, p->x, p->z) != 0 ? 0.08 : -0.1);
      if (W.rand.next() < win) {
        q->noGrab = 0.55;
        if (hasPuck(W, q)) { W.puck.owner = nullptr; touchPuck(W, p, TouchKind::Stick); W.stats[p->team].takeaways++; }
        W.effect(FxType::Stick, q->bx, q->bz, 0.6);
      } else if (behind && W.rand.next() < 0.30) { q->stagger = maxd(q->stagger, 0.35); W.foul(W.rand.next() < 0.5 ? FoulType::Hook : FoulType::Slash, p, q); }
    }
  }
  if (a.t > 0.34) p->act.reset();
}

void checkStep(Skater* p, Action& a, double dt) {
  a.t += dt;
  p->ts = 0.30; p->tf = 0.95; p->ty = 0.12;
  p->twist = damp(p->twist, 0.55 * p->hand, 14, dt); p->crouch = damp(p->crouch, a.t < 0.3 ? 0.10 : 0, 10, dt); p->pitch = damp(p->pitch, 0.10, 8, dt);
  if (a.t > 0.52) { p->act.reset(); p->crouch = 0; }
}
void blockStep(Skater* p, Action& a, double dt) {
  a.t += dt; a.way = a.t < 0.75 ? ease(a.t / 0.20) : 1 - ease((a.t - 0.75) / 0.55);
  p->ts = -0.2; p->tf = 0.9; p->ty = 0;
  if (a.t > 1.30) p->act.reset();
}

} // namespace

Pressure pressure(const Match& W, const Skater& p) {
  Pressure r{ 99, nullptr };
  for (Skater* o : W.skaters) if (o->team != p.team && !o->down) { const double e = hyp(o->x - p.x, o->z - p.z); if (e < r.d) { r.d = e; r.q = o; } }
  return r;
}

/** Begin a shot. OneTimer waits for the pass. aim: on the goal line of the net his team attacks. */
bool startShot(Match& W, Skater* p, ShotKind kind, const Aim& aim) {
  if (!isFree(p) || (p->act && p->act->kind != Action::Shot)) return false;
  if (kind != ShotKind::OneTimer && !hasPuck(W, p)) return false;
  const double net = W.dir(p->team);
  if (kind == ShotKind::Wrist && backhand(*p, net * GOAL, aim.z)) kind = ShotKind::Backhand;
  ActionPtr a = newAction(Action::Shot);
  a->shot = kind; a->aim = aim; a->net = net;
  a->turn = kind == ShotKind::Slap || kind == ShotKind::OneTimer ? 0.55 : 0.8; a->slow = kind == ShotKind::Slap ? 0.72 : 0.9;
  a->spot = kind == ShotKind::Slap;
  p->act = a;
  return true;
}
/** Let it go: power 0..1 is how long it was loaded. */
void fireShot(Match&, Skater* p, double power) {
  Action* a = p->act.get();
  if (!a || a->kind != Action::Shot || a->phase != Action::Load || a->shot == ShotKind::OneTimer) return;
  a->power = sat(power); a->phase = Action::Fire; a->t = 0;
}

/** Where to send it so it meets a moving team-mate's blade. */
Lead leadFor(const Match& W, const Skater& q, double v) {
  const Puck& k = W.puck;
  double t = 0.3, x = q.x, z = q.z;
  for (int i = 0; i < 4; i++) {
    const Spot b = toWorld(q, 0.45, 1.05); const double ox = b.x - q.x, oz = b.z - q.z;
    x = q.x + q.vx * t * 0.95 + ox; z = q.z + q.vz * t * 0.95 + oz;
    t = hyp(x - k.x, z - k.z) / maxd(4, v - 0.5 * tune.iceFriction * t);
  }
  const Spot in = inside(x, z, 0.35);
  return { in.x, in.z, t };
}
double passSpeedFor(double d) { return clampd((9.5 + d * 0.62) * tune.passSpeed / 17, 8, 27); }
/** Pass to a team-mate. saucer lifts it over sticks. */
bool startPass(Match& W, Skater* p, Skater* to, bool saucer) {
  ActionPtr a = newAction(Action::Pass); a->to = to; a->saucer = saucer;
  return beginPass(W, p, a);
}
/** Pass to a spot, or fire it down the ice or off the glass. */
bool startPassAt(Match& W, Skater* p, double x, double z, bool saucer, double speed, double lift) {
  ActionPtr a = newAction(Action::Pass); a->x = x; a->z = z; a->saucer = saucer; a->speed = speed; a->lift = lift;
  return beginPass(W, p, a);
}

/** One hand on the stick, blade at the puck. */
bool startPoke(Match& W, Skater* p) {
  if (!isFree(p) || p->act || hasPuck(W, p) || p->poke > W.t) return false;
  p->act = newAction(Action::Poke); p->act->quick = 1.55; p->poke = W.t + 0.75;
  return true;
}
/** Lift an opponent's stick off the puck. */
bool startLift(Match& W, Skater* p) {
  if (!isFree(p) || p->act || hasPuck(W, p) || p->poke > W.t) return false;
  Skater* best = nullptr; double bd = 1.55;
  for (Skater* q : W.skaters) if (q->team != p->team && !q->down) { const double d = hyp(q->bx - p->x, q->bz - p->z); if (d < bd) { bd = d; best = q; } }
  if (!best) return false;
  p->act = newAction(Action::Lift); p->act->on = best; p->act->quick = 1.3; p->poke = W.t + 0.9;
  return true;
}
/** Step into a hit. */
bool startCheck(Match& W, Skater* p, Skater* on) {
  if (!isFree(p) || p->act || hasPuck(W, p) || p->checkT > W.t) return false;
  p->checking = 0.5; p->checkT = W.t + 1.15;
  const double h = on ? fatan2(on->x + on->vx * 0.12 - p->x, on->z + on->vz * 0.12 - p->z) : p->h;
  if (std::fabs(wrap(h - p->h)) < 1.1) { p->vx += fsin(h) * 1.0; p->vz += fcos(h) * 1.0; }
  p->act = newAction(Action::Check); p->act->turn = 1.4;
  return true;
}
/** Go down in the lane of a shot. */
bool startBlock(Match& W, Skater* p) {
  if (!isFree(p) || p->act || hasPuck(W, p)) return false;
  p->act = newAction(Action::Block); p->act->turn = 0.15; p->act->slow = 0.4;
  W.effect(FxType::Slide, p->x, p->z, 0.5);
  return true;
}

void actStep(Match& W, Skater* p, double dt) {
  const ActionPtr a = p->act; // he may start something else while this one runs
  if (p->down) { p->act.reset(); return; }
  switch (a->kind) {
    case Action::Shot: shotStep(W, p, *a, dt); break;
    case Action::Pass: passStep(W, p, *a, dt); break;
    case Action::Poke: pokeStep(W, p, *a, dt); break;
    case Action::Lift: liftStep(W, p, *a, dt); break;
    case Action::Check: checkStep(p, *a, dt); break;
    case Action::Block: blockStep(p, *a, dt); break;
    case Action::Draw: drawStep(W, p, *a, dt); break;
  }
  if (!p->act) p->crouch = 0;
}

/** Somebody at the net gets a blade on a shot: a small change of line the goalie has to read again. */
bool tipShot(Match& W, Skater* p) {
  Puck& k = W.puck;
  if (!k.shot || k.owner || p->noGrab > 0 || p->act || p->down || k.y > 1.3) return false;
  const double d = hyp(p->bx - k.x, p->bz - k.z), v = hyp(k.vx, k.vz);
  if (d > 0.42 || v < 12) return false;
  if (W.rand.next() > 0.30 + 0.35 * p->a.hands) { p->noGrab = 0.3; return false; }
  const double h = fatan2(k.vx, k.vz) + W.rand.range(-0.16, 0.16), keep = W.rand.range(0.78, 0.94);
  k.vx = fsin(h) * v * keep; k.vz = fcos(h) * v * keep; k.vy = W.rand.next() < 0.45 ? W.rand.range(0.5, 3.4) : mind(k.vy, 0.3);
  const ShotPtr s = k.shot; touchPuck(W, p, TouchKind::Stick);
  ShotPtr tip = std::make_shared<ShotInfo>();
  tip->by = p; tip->kind = ShotKind::Tip; tip->t = W.t; tip->x = k.x; tip->z = k.z; tip->aim = s->aim; tip->from = s->by;
  k.shot = tip;
  p->noGrab = 0.4; W.effect(FxType::Stick, k.x, k.z, 0.7); W.onShot(tip);
  return true;
}

} // namespace fsh
