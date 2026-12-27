// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
// The ice: skating on edges, sticks, the puck, nets, boards and hits. It runs on the fixed step and
// knows nothing about drawing. Who wants what comes from FshAI or a person's hands.
#include "FshMatch.h"
#include <algorithm>

namespace fsh {

using namespace rink;

rink::Spot toWorld(const Skater& p, double s, double f) {
  const double n = fsin(p.h), c = fcos(p.h);
  return { p.x + c * s * p.hand + n * f, p.z - n * s * p.hand + c * f };
}
SideFront toBody(const Person& p, double x, double z) {
  const double n = fsin(p.h), c = fcos(p.h), dx = x - p.x, dz = z - p.z;
  return { (c * dx - n * dz) * p.hand, n * dx + c * dz };
}
double sees(const Person& p, double x, double z) {
  const double dx = x - p.x, dz = z - p.z, d = hyp(dx, dz);
  if (d < 0.7) return 1;
  const double a = std::fabs(wrap(fatan2(dx, dz) - p.head.yaw)) / kDeg;
  const double wide = p.head.down ? tune.seeAngle * 0.55 : tune.seeAngle, sharp = tune.focusAngle;
  if (p.head.down && d > 7) return a < sharp * 0.6 ? 0.5 : 0;
  return a < sharp ? 1 : a < wide ? 0.5 : 0;
}
double lastSaw(const Skater& p, const Skater& q, const Match& W) { const double t = p.seen[q.key]; return t >= 0 ? W.t - t : 99; }

namespace {

// ---- skating ---------------------------------------------------------------------------------------
void skate(Match& W, Skater& p, double dt) {
  const Skater::Wish& w = p.wish; const Attributes& a = p.a; const double sp = hyp(p.vx, p.vz); const bool carry = W.puck.owner == &p;
  const double legs = 1 - tune.tiredLoss * (1 - sat(p.legs * 1.6));
  const double fx = fsin(p.h), fz = fcos(p.h);
  const double vdx = sp > 0.25 ? p.vx / sp : fx, vdz = sp > 0.25 ? p.vz / sp : fz;
  const double facing = vdx * fx + vdz * fz; // 1 forwards, -1 backwards
  double top = tune.topSpeed * (0.90 + 0.20 * a.speed) * legs * (w.hustle ? 1 : tune.cruise) * (carry ? tune.carrySpeed : 1) * (p.hurt ? 0.36 : 1);
  top *= facing < -0.2 ? tune.backSpeed : facing < 0.45 ? 0.86 : 1;
  if (p.head.up && carry) top *= 0.97;
  if (p.act && p.act->slow != 0) top *= p.act->slow;
  double wl = hyp(w.x, w.z), ax = 0, az = 0; bool brake = false;
  if (p.stagger > 0) wl *= 0.25;
  if (p.down) { // sliding on the ice
    const double s = maxd(0, sp - 2.1 * dt) / orOne(sp);
    p.vx *= s; p.vz *= s;
  } else {
    const double ux = wl > 0.05 ? w.x / wl : 0, uz = wl > 0.05 ? w.z / wl : 0, m = mind(1, wl);
    const double cosine = ux * vdx + uz * vdz;
    double al = 0, an = 0;
    const double nx = vdz, nz = -vdx; // left of the way he moves
    const bool slowing = wl < 0.05;
    if (slowing) al = w.brake ? -tune.stopDecel : -tune.glide - 0.03 * sp;
    else if (cosine < -0.35 && sp > 2.2) { al = -tune.stopDecel; an = (ux * nx + uz * nz) * 2.5; brake = true; }
    else {
      const double dvx = ux * top * m - p.vx, dvz = uz * top * m - p.vz;
      const double along = dvx * vdx + dvz * vdz, lat = dvx * nx + dvz * nz;
      const double grip = tune.grip * (0.86 + 0.28 * a.edges) * (0.42 + 0.58 * mind(1, sp / 4)) * (facing < -0.2 ? 0.86 : 1);
      an = clampd(lat * 7, -grip, grip);
      const double load = std::fabs(an) / grip;
      const double push = tune.accel * (0.88 + 0.24 * a.accel) * legs * (1 + 0.28 * maxd(0, 1 - sp / 3)) * maxd(0, 1 - fpow(sp / maxd(top, 0.1), 2.2)) * (1 - 0.42 * load);
      al = along > 0 ? mind(along * 5, push) : maxd(along * 3, w.brake ? -tune.stopDecel : -2.6);
      al -= 0.055 * std::fabs(an);
      if (sp < 1.2) { ax = clampd(dvx * 6, -push - 2, push + 2); az = clampd(dvz * 6, -push - 2, push + 2); al = an = 0; }
    }
    if (w.brake && sp > 1.5) brake = true;
    if (p.stagger > 0) { al = mind(al, 0); an *= 0.4; brake = false; }
    ax += vdx * al + nx * an; az += vdz * al + nz * an;
    if (al < 0 && slowing && -al * dt > sp) { ax = -p.vx / dt; az = -p.vz / dt; }
    p.vx += ax * dt; p.vz += az * dt;
    // the body turns to where he looks to go, or to what he has to face
    const double want = p.face ? *p.face : sp > 1.4 && !brake ? fatan2(p.vx + ux * 2.4, p.vz + uz * 2.4) : wl > 0.05 ? fatan2(ux, uz) : p.h;
    const double rate = tune.turnRate * (0.85 + 0.3 * a.edges) * (1 - 0.42 * mind(1, sp / 9)) * (p.stagger > 0 ? 0.3 : 1) * (p.act && p.act->turn >= 0 ? p.act->turn : 1);
    p.h = wrap(turn(p.h, want, rate * dt));
  }
  p.x += p.vx * dt; p.z += p.vz * dt;
  // tired legs
  const double effort = p.down ? 0 : wl > 0.1 ? (w.hustle ? tune.tireHustle : tune.tireCruise) * mind(1, 0.25 + sp / 8) : tune.tireCruise * 0.3;
  p.legs = clampd(p.legs - effort * (1.25 - 0.5 * a.stamina) * dt, 0, 1);
  // what the animation reads
  const double sp2 = hyp(p.vx, p.vz), n = fsin(p.h), c = fcos(p.h), forward = p.vx * n + p.vz * c;
  const double bodyL = ax * c - az * n, bodyF = ax * n + az * c;
  p.ax = damp(p.ax, bodyL, 9, dt); p.az = damp(p.az, bodyF, 8, dt);
  const double working = p.down || p.stagger > 0 || brake ? 0 : wl > 0.1 ? clampd(0.25 + (ax * vdx + az * vdz) * 0.18 + (w.hustle ? 0.30 : 0.05), 0, 1) : 0;
  p.drive = damp(p.drive, working, 6, dt);
  p.back = damp(p.back, sp2 > 0.8 && forward < -0.35 * sp2 ? 1 : 0, 9, dt);
  if (brake && sp2 > 1.6) {
    if (std::fabs(p.stop) < 0.05) p.stopSide = (p.vx * c - p.vz * n) > 0 ? -1 : 1;
    p.stop = toward(p.stop, p.stopSide, dt * 7);
    if (sp2 > 2.6) { Fx& e = W.effect(FxType::Spray, p.x + vdx * 0.25, p.z + vdz * 0.25, mind(1, sp2 / 8)); e.vx = p.vx; e.vz = p.vz; }
  } else p.stop = toward(p.stop, 0, dt * 6);
  const double over = std::fabs(p.ax) > 3.4 && sp2 > 3 && p.back < 0.5 && !brake && wl > 0.1 ? sgn(p.ax) : 0;
  p.cross = damp(p.cross, over, 6, dt);
  p.phase = std::fmod(p.phase + dt * (0.55 + 0.95 * p.drive + 0.35 * std::fabs(p.cross)) * (sp2 > 0.4 ? 1 : 0.2), 1);
  p.pump = damp(p.pump, p.one, 6, dt);
}

// ---- the stick -----------------------------------------------------------------------------------------
void moveBlade(Skater& p, double dt) {
  const bool free = !p.down && !(p.stagger > 0.25); const double quick = p.act && p.act->quick != 0 ? p.act->quick : 1;
  const double w = tune.bladeSpring * (0.85 + 0.3 * p.a.hands) * quick, most = 13 * quick;
  const auto go = [&](double& x, double& v, double to) { v += (w * w * (to - x) - 2 * w * 0.92 * v) * dt; v = clampd(v, -most, most); x += v * dt; };
  go(p.bs, p.vs, free ? p.ts : 0.55); go(p.bf, p.vf, free ? p.tf : 0.9); go(p.by, p.vy, free ? p.ty : 0);
  if (p.by < 0) { p.by = 0; p.vy = 0; }
  const Spot at = toWorld(p, p.bs, p.bf);
  p.bvx = (at.x - p.bx) / dt; p.bvz = (at.z - p.bz) / dt;
  if (hyp(p.bvx, p.bvz) > 40) { p.bvx = p.vx; p.bvz = p.vz; }
  // no reaching through the boards
  const Boards b = boards(at.x, at.z);
  p.bx = b.d < 0.06 ? at.x + b.nx * (0.06 - b.d) : at.x; p.bz = b.d < 0.06 ? at.z + b.nz * (0.06 - b.d) : at.z;
}

/** Where the blade rests: on the puck when he has it, towards it when it is close, else ahead of him. */
void stickhandle(Match& W, Skater& p, double dt) {
  const Puck& k = W.puck;
  p.one = damp(p.one, 0, 5, dt);
  if (p.act) return; // FshMoves drives it
  if (k.owner == &p) {
    p.hold += dt;
    const double sp = hyp(p.vx, p.vz); const bool up = p.head.up; const double busy = up ? 0.35 : 1;
    const double beat = fsin(p.hold * (5.0 + 3.0 * p.a.hands) * (up ? 0.7 : 1)) * 0.17 * busy * (1 - 0.35 * sat((sp - 6) / 4));
    const double shield = p.protect;
    p.ts = mix(0.44 + beat + p.deke, shield > 0 ? 0.92 : -0.42, std::fabs(shield));
    p.tf = mix(1.10 + 0.10 * sat(sp / 9) + p.dekeF - std::fabs(p.deke) * 0.16, 0.55, std::fabs(shield));
    p.ty = 0;
    p.twist = damp(p.twist, (0.22 + p.deke * 0.35 - shield * 0.1) * p.hand, 9, dt);
    p.pitch = damp(p.pitch, up ? -0.06 : 0.05, 6, dt);
    return;
  }
  p.hold = 0;
  const double dx = k.x - p.x, dz = k.z - p.z, d = hyp(dx, dz); const bool loose = !k.owner && !k.held;
  double s = 0.40, f = 1.12, y = 0;
  if (loose && d < tune.reach + 1.4 && k.y < 0.5) { // meet the puck where it is going
    const double q = clampd((d - 0.8) / maxd(6, hyp(k.vx, k.vz)), 0, 0.16);
    const SideFront b = toBody(p, k.x + (k.vx - p.vx * 0.5) * q, k.z + (k.vz - p.vz * 0.5) * q);
    const double l = orOne(hyp(b.s, b.f)), r = mind(l, tune.reach + 0.12);
    if (b.f > -0.35) { s = (b.s / l) * r; f = (b.f / l) * r; }
    if (l > tune.reach) p.one = 1;
  } else if (p.guard) { // a defender's stick in the lane
    const SideFront b = toBody(p, p.guard->x, p.guard->z); const double l = orOne(hyp(b.s, b.f)), r = mind(l, tune.reach);
    if (b.f > 0.1) { s = (b.s / l) * r; f = (b.f / l) * r; }
  } else if (p.drive > 0.6 && p.wish.hustle) { p.one = 1; s = 0.34; f = 1.02; y = 0.10; }
  p.ts = s; p.tf = f; p.ty = y;
  p.twist = damp(p.twist, clampd(0.16 + (s - 0.4) * 0.35, -0.4, 0.6) * p.hand, 7, dt);
  p.pitch = damp(p.pitch, 0, 6, dt);
}

// ---- heads ------------------------------------------------------------------------------------------------
/** Turn the head to its target as fast as a neck allows. */
void lookStep(Skater& p, double dt) {
  Head& h = p.head; const double dx = h.tx - p.x, dz = h.tz - p.z, d = hyp(dx, dz);
  if (d > 0.05) {
    const double body = p.h + p.twist * 0.6, rel = clampd(wrap(fatan2(dx, dz) - body), -1.35, 1.35);
    h.yaw = wrap(turn(h.yaw, body + rel, tune.headTurn * dt));
    const double back = clampd(wrap(h.yaw - body), -1.4, 1.4);
    h.yaw = wrap(body + back);
    const double pit = clampd(fatan2(1.55 - h.ty, maxd(0.6, d)), -0.35, 0.95);
    h.pitch = toward(h.pitch, pit, tune.headTurn * 0.6 * dt);
  }
  h.down = h.pitch > 0.62;
}
/** Ten times a second: whom each head has in view. */
void notice(Match& W, Skater& p) { for (const Skater* q : W.skaters) if (q != &p && sees(p, q->x, q->z) > 0) p.seen[q->key] = W.t; }

// ---- the puck ------------------------------------------------------------------------------------------------
/** Give a skater the puck. */
void take(Match& W, Skater* p) {
  Puck& k = W.puck;
  k.owner = p; k.held = nullptr; k.vy = 0; k.shot.reset(); k.inNet = 0;
  p->hold = 0; p->gotAt = W.t;
  touchPuck(W, p, TouchKind::Stick, true);
  W.effect(FxType::Stick, k.x, k.z, 0.25);
  W.onTake(p);
}

void carried(Match& W, double dt) {
  Puck& k = W.puck; Skater* p = k.owner; const int n = 4; const double h = dt / n;
  const double grip = (p->head.up ? tune.headsUpGrip : 1) * (0.8 + 0.4 * p->a.hands) * (p->stagger > 0 ? 0.35 : 1);
  const double soft = sat(1 - (W.t - p->gotAt) / 0.45); // soft hands: the blade gives as the puck arrives
  const double w = 24 * grip + 8, most = tune.holdForce * grip * (1 + 1.2 * soft);
  const bool aside = p->act && p->act->spot; // winding up: it slides beside him
  const Spot at = aside ? toWorld(*p, 0.70, 0.42) : Spot{ p->bx, p->bz };
  const double tvx = aside ? p->vx : p->bvx, tvz = aside ? p->vz : p->bvz;
  for (int i = 0; i < n; i++) {
    const double ex = at.x - k.x, ez = at.z - k.z;
    double ax = w * w * ex + 1.9 * w * (tvx - k.vx), az = w * w * ez + 1.9 * w * (tvz - k.vz);
    const double a = hyp(ax, az);
    if (a > most) { ax *= most / a; az *= most / a; }
    k.vx += ax * h; k.vz += az * h; k.x += k.vx * h; k.z += k.vz * h;
  }
  k.y = damp(k.y, 0, 20, dt); k.vy = 0;
  const Boards b = boards(k.x, k.z);
  if (b.d < PUCK_R) { k.x += b.nx * (PUCK_R - b.d); k.z += b.nz * (PUCK_R - b.d); }
  if (hyp(at.x - k.x, at.z - k.z) > tune.loseDistance * (1 + 1.4 * soft * (p->stagger > 0 ? 0 : 1))) { k.owner = nullptr; p->noGrab = 0.12; touchPuck(W, p, TouchKind::Stick); }
}

/** The posts, bar and mesh of one net. True once the puck is wholly over the line. */
bool meetNet(Match& W, Puck& k, double px, double s, double h) {
  if (W.nets[s > 0 ? 1 : 0].off) return false;
  const double gx = s * GOAL, r = POST_R + 0.03;
  // posts and bar: round steel
  for (const double pz1 : { -POST, POST }) {
    const double dx = k.x - gx, dz = k.z - pz1, d = hyp(dx, dz);
    if (d < r && k.y < BAR + 0.03 && d > 1e-6) {
      const double nx = dx / d, nz = dz / d, vn = k.vx * nx + k.vz * nz;
      k.x = gx + nx * r; k.z = pz1 + nz * r;
      if (vn < 0) {
        k.vx -= (1 + tune.postBounce) * vn * nx; k.vz -= (1 + tune.postBounce) * vn * nz;
        if (vn < -4) { W.effect(FxType::Post, gx, pz1, sat(-vn / 30)).y = k.y; k.shotPost = W.t; }
      }
    }
  }
  if (std::fabs(k.z) < POST) {
    const double dx = k.x - gx, dy = k.y - BAR, d = hyp(dx, dy);
    if (d < r && d > 1e-6) {
      const double nx = dx / d, ny = dy / d, vn = k.vx * nx + k.vy * ny;
      k.x = gx + nx * r; k.y = BAR + ny * r;
      if (vn < 0) { k.vx -= (1 + tune.postBounce) * vn * nx; k.vy -= (1 + tune.postBounce) * vn * ny; if (vn < -4) W.effect(FxType::Post, gx, k.z, sat(-vn / 30)).y = BAR; }
    }
  }
  // the mesh: sides, back and top give way and swallow the speed
  const double e = (k.x - gx) * s, pe = (px - gx) * s; // depth behind the line
  const double depth = mix(NET_D, NET_TOP, sat(k.y / BAR)), wide = mix(POST, NET_BACK, sat(e / NET_D));
  const int end = s > 0 ? 1 : -1;
  if (k.inNet != end && pe <= 0.02 && e > 0.02 && std::fabs(k.z) < POST - 0.01 && k.y < BAR - 0.01) k.inNet = end; // through the mouth
  if (k.inNet == end) {
    if (e > depth - 0.03) { k.x = gx + s * (depth - 0.03); k.vx = -k.vx * 0.12; k.vz *= 0.35; k.vy *= 0.4; Fx& f = W.effect(FxType::Mesh, k.x, k.z, 1); f.y = k.y; f.side = s; }
    const double w = wide - 0.03;
    if (std::fabs(k.z) > w) { k.z = sgn(k.z) * w; k.vz *= -0.15; k.vx *= 0.5; }
    if (k.y > BAR - 0.04) { k.y = BAR - 0.04; k.vy = -std::fabs(k.vy) * 0.15; }
    const double f = fexp(-2.2 * h); k.vx *= f; k.vz *= f;
    if (e < -0.03) k.inNet = 0;
    return e > PUCK_R + 0.03;
  }
  if (e > 0.03 && e < depth && std::fabs(k.z) < wide && k.y < BAR) { // from outside: off the mesh
    const double outZ = wide - std::fabs(k.z), outX = depth - e;
    if (outZ < outX) { k.z = sgn(orOne(k.z)) * (wide + 0.01); k.vz = -k.vz * 0.18; k.vx *= 0.8; } else { k.x = gx + s * (depth + 0.01); k.vx = -k.vx * 0.18; k.vz *= 0.8; }
    if (k.y > 0.9 && k.vy < 0) k.vy *= -0.1;
  }
  return false;
}

void meetWall(Match& W, Puck& k) {
  const Boards b = boards(k.x, k.z);
  if (b.d >= PUCK_R) return;
  const double top = glass(k.x); const bool bench = k.z < 0 && std::fabs(k.x) < 9.6 && std::fabs(k.x) > 1.2 && b.nz > 0.9;
  if (k.y > top || (bench && k.y > BOARD)) {
    if (b.d < -0.3 && !k.out) { k.out = true; W.puckOut(bench && k.y < top); }
    return;
  }
  const double vn = k.vx * b.nx + k.vz * b.nz, e = k.y < BOARD ? tune.boardBounce : tune.glassBounce;
  k.x += b.nx * (PUCK_R - b.d); k.z += b.nz * (PUCK_R - b.d);
  if (vn >= 0) return;
  const double tx = -b.nz, tz = b.nx, vt = (k.vx * tx + k.vz * tz) * 0.93 + k.spin * 0.006;
  const double lively = maxd(0.05, e / (1 - vn / 28) + W.rand.range(-0.03, 0.03)); // boards swallow a hard shot
  k.vx = tx * vt - b.nx * vn * lively; k.vz = tz * vt - b.nz * vn * lively;
  k.spin *= 0.6;
  if (-vn > 1.2) W.effect(k.y < BOARD ? FxType::Boards : FxType::Glass, k.x, k.z, sat(-vn / 26)).y = k.y;
}

bool bounce(Match& W, Puck& k, Skater* p, double nx, double nz, double e, double push) {
  const double vx = k.vx - p->vx, vz = k.vz - p->vz, vn = vx * nx + vz * nz;
  k.x += nx * push; k.z += nz * push;
  if (vn >= 0) return false;
  k.vx -= (1 + e) * vn * nx; k.vz -= (1 + e) * vn * nz; k.vy *= 0.5;
  const bool blocked = k.shot && -vn > 14;
  touchPuck(W, p, TouchKind::Body);
  W.effect(FxType::Body, k.x, k.z, sat(-vn / 30));
  if (blocked && k.shot->by->team != p->team) { p->stats.blk++; W.stats[p->team].blocks++; if (k.shot) k.shot->blocked = true; W.onBlock(p, -vn); }
  k.shot.reset();
  return true;
}
/** Bodies in the way of a loose puck. */
void obstacles(Match& W, Puck& k) {
  for (Skater* p : W.skaters) {
    if (p->noGrab > 0.18 && W.lastTouch == p) continue;
    const double dx = k.x - p->x, dz = k.z - p->z, d = hyp(dx, dz);
    if (d > 1.1) continue;
    if ((p->down && p->down->k > 0.4) || (p->act && p->act->kind == Action::Block)) { // lying across the ice
      const double L0 = 0.85, ax = fcos(p->h), az = -fsin(p->h);
      const SegHit q = segDist(k.x, k.z, p->x - ax * L0, p->z - az * L0, p->x + ax * L0, p->z + az * L0);
      if (q.d < 0.20 && k.y < 0.42) { bounce(W, k, p, (k.x - (p->x + ax * L0 * (2 * q.t - 1))) / orOne(q.d), (k.z - (p->z + az * L0 * (2 * q.t - 1))) / orOne(q.d), 0.18, 0.21 - q.d); return; }
      continue;
    }
    if (k.y > 1.55) continue;
    if (k.y > 0.85) {
      if (d < 0.27) { bounce(W, k, p, dx / orOne(d), dz / orOne(d), 0.16, 0.28 - d); return; }
      continue;
    }
    for (const double q : { -1.0, 1.0 }) { // two legs with daylight between them
      const double lx = p->x + fcos(p->h) * q * 0.17, lz = p->z - fsin(p->h) * q * 0.17, ex = k.x - lx, ez = k.z - lz, e = hyp(ex, ez);
      if (e < 0.115) { bounce(W, k, p, ex / orOne(e), ez / orOne(e), 0.24, 0.118 - e); return; }
    }
  }
}

/** Any stick that can play a loose puck: pick it up, or get a piece of it. */
void sticks(Match& W, Puck& k) {
  if (k.y > 1.6) return;
  Skater* p = nullptr; double bd = 9;
  for (Skater* q : W.skaters) {
    if (q->noGrab > 0 || q->down || q->stagger > 0.2) continue;
    if (q->act && !q->act->grab) continue;
    const double d = hyp(q->bx - k.x, q->bz - k.z), up = std::fabs(k.y - q->by);
    const bool theirs = k.pass && k.pass->by->team != q->team; // somebody else's pass: he has to react to it
    const double rad = (0.20 + 0.08 * q->a.hands) * (theirs ? (k.free < 0.16 ? 0.45 : 0.75) : 1);
    if (d < rad && up < 0.16 && d < bd) { p = q; bd = d; }
  }
  if (!p) return;
  const double rvx = k.vx - p->bvx * 0.6 - p->vx * 0.4, rvz = k.vz - p->bvz * 0.6 - p->vz * 0.4, rv = hyp(rvx, rvz);
  const bool saw = sees(*p, k.x, k.z) > 0;
  const double limit = tune.catchSpeed * (0.72 + 0.5 * p->a.hands) * (saw ? 1 : 0.5) * (k.y > 0.05 ? 0.8 : 1) * (k.pass && k.pass->by->team != p->team ? 0.55 : 1);
  // two sticks on it: nobody has it yet
  const auto r = std::find_if(W.skaters.begin(), W.skaters.end(), [&](const Skater* q) { return q->team != p->team && !q->down && q->noGrab <= 0 && hyp(q->bx - k.x, q->bz - k.z) < 0.24; });
  Skater* rival = r == W.skaters.end() ? nullptr : *r;
  if (rival && k.free < 0.8 && W.rand.next() < 0.6) {
    Skater* w = W.rand.next() < 0.5 + 0.3 * (p->a.strength - rival->a.strength) ? p : rival;
    const double a = w->h + W.rand.range(-1.2, 1.2), v = W.rand.range(1.5, 4);
    k.vx = k.vx * 0.3 + fsin(a) * v; k.vz = k.vz * 0.3 + fcos(a) * v; w->noGrab = 0.04; rival->noGrab = maxd(rival->noGrab, 0.10);
    touchPuck(W, w, TouchKind::Stick); W.effect(FxType::Stick, k.x, k.z, 0.4);
    return;
  }
  if (rv < limit * 0.62 || (rv < limit && W.rand.next() > (rv / limit - 0.62) * 0.9)) { take(W, p); return; }
  // too hot to hold: it glances off the blade
  const double nx = (k.x - p->bx) / orOne(bd), nz = (k.z - p->bz) / orOne(bd), vn = mind(0, rvx * nx + rvz * nz), sp = hyp(k.vx, k.vz);
  k.vx = (k.vx - 1.25 * vn * nx) * 0.62; k.vz = (k.vz - 1.25 * vn * nz) * 0.62;
  const double a = fatan2(k.vx, k.vz) + W.rand.range(-0.35, 0.35), v = maxd(1, hyp(k.vx, k.vz));
  k.vx = fsin(a) * v; k.vz = fcos(a) * v;
  if (sp > 16) k.vy = maxd(k.vy, W.rand.range(0, 2.4));
  p->noGrab = 0.16;
  touchPuck(W, p, TouchKind::Stick); W.effect(FxType::Stick, k.x, k.z, 0.5);
}

void flight(Match& W, double dt) {
  Puck& k = W.puck; const double sp = hyp(k.vx, k.vy, k.vz); const bool deep = std::fabs(k.x) > 22;
  const int n = static_cast<int>(clampd(std::ceil(sp * dt / (deep ? 0.022 : 0.05)), 4, 40)); const double h = dt / n;
  double goal = 0;
  for (int i = 0; i < n; i++) {
    const double px = k.x;
    if (k.y > 0.0005 || k.vy > 0) {
      k.vy -= kGravity * h; const double dr = 1 - 0.0035 * sp * h * 4; k.vx *= dr; k.vz *= dr;
    } else {
      const double v = hyp(k.vx, k.vz), f = maxd(0, v - tune.iceFriction * h) / orOne(v);
      k.vx *= f; k.vz *= f;
    }
    k.x += k.vx * h; k.y += k.vy * h; k.z += k.vz * h;
    if (k.y < 0) {
      k.y = 0;
      if (k.vy < -0.9) { W.effect(FxType::Ice, k.x, k.z, sat(-k.vy / 8)); k.vy = -k.vy * tune.iceBounce; k.vx *= 0.94; k.vz *= 0.94; k.wobble = 0.35; } else k.vy = 0;
    }
    if (k.out) continue;
    meetWall(W, k);
    if (deep) {
      const double s = sgn(k.x);
      if (meetNet(W, k, px, s, h) && !k.counted) { goal = s; k.counted = true; }
      for (Goalie* g : W.goalies) if (g && goaliePuck(W, g, k, static_cast<double>(i + 1) / n)) break;
      if (k.held) break;
    }
    if (i % 2 == 0) obstacles(W, k);
  }
  k.ang += k.spin * dt; k.spin *= fexp(-0.4 * dt); k.free += dt;
  if (k.wobble != 0) k.wobble = maxd(0, k.wobble - dt * 0.6);
  if (!k.held && !k.out) sticks(W, k);
  if (goal != 0) W.onGoalLine(goal);
}

// ---- bodies meeting ---------------------------------------------------------------------------------------------
/** One player takes a hit: how hard it lands depends on whether he saw it coming. */
void feel(Match& W, Skater* p, Skater* by, double dv, double nx, double nz) {
  if (p->immune > 0) return;
  const bool saw = lastSaw(*p, *by, W) < 0.45 && sees(*p, by->x, by->z) > 0, checked = by->checking > 0;
  const double brace = saw ? (p->checking > 0 || p->brace > 0 ? 0.68 : 0.86) : tune.blindHit;
  const double solid = 1.18 - 0.36 * p->a.balance, spin = std::fabs(p->ax) > 5 ? 1.12 : 1;
  const double hit = dv * brace * solid * spin; const bool had = W.puck.owner == p;
  p->immune = 0.35;
  const Boards b = boards(p->x, p->z); const bool wall = b.d < 1.15 && b.nx * nx + b.nz * nz < -0.35;
  if (hit > tune.staggerHit || (checked && hit > 1.4)) {
    W.effect(FxType::Hit, p->x, p->z, sat(hit / 8)).wall = wall;
    if (checked && by->team != p->team && by->hitCool <= 0) { by->stats.hits++; W.stats[by->team].hits++; by->hitCool = 1; }
  }
  if (hit > tune.downHit) knock(W, p, nx, nz, hit);
  else if (hit > tune.staggerHit) { p->stagger = maxd(p->stagger, 0.25 + 0.16 * (hit - tune.staggerHit)); p->act.reset(); }
  if (had && (p->down || p->stagger > 0.2 || W.rand.next() < hit * 0.16)) {
    W.puck.owner = nullptr; const double a = W.rand.range(-1, 1);
    W.puck.vx = p->vx * 0.7 + nx * 1.5 + a; W.puck.vz = p->vz * 0.7 + nz * 1.5 + a; p->noGrab = 0.4; touchPuck(W, p, TouchKind::Body);
  }
  W.onHit({ p, by, hit, saw, wall, checked, had, b.d });
}

void bump(Match& W, Skater* a, Skater* b) {
  const double dx = b->x - a->x, dz = b->z - a->z, d = hyp(dx, dz);
  const double ra = a->down ? 0.30 : 0.36, rb = b->down ? 0.30 : 0.36;
  if (d >= ra + rb || d < 1e-6) return;
  const double nx = dx / d, nz = dz / d, over = ra + rb - d, ma = a->mass, mb = b->mass, tot = ma + mb;
  a->x -= nx * over * mb / tot; a->z -= nz * over * mb / tot; b->x += nx * over * ma / tot; b->z += nz * over * ma / tot;
  const double vn = (b->vx - a->vx) * nx + (b->vz - a->vz) * nz; // negative: closing
  if (vn >= 0) return;
  if (a->down || b->down) { a->vx += vn * nx * 0.25; a->vz += vn * nz * 0.25; b->vx -= vn * nx * 0.25; b->vz -= vn * nz * 0.25; return; }
  const bool same = a->team == b->team, hitA = !same && a->checking > 0, hitB = !same && b->checking > 0;
  const double close = -vn;
  const double drive = tune.checkDrive * ((hitA ? 0.7 + 0.6 * a->a.strength : 0) + (hitB ? 0.7 + 0.6 * b->a.strength : 0));
  const double j = ((1.12 * close + drive) * ma * mb) / tot, da = j / ma, db = j / mb;
  a->vx -= nx * da * (hitA && !hitB ? 0.6 : 1); a->vz -= nz * da * (hitA && !hitB ? 0.6 : 1);
  b->vx += nx * db * (hitB && !hitA ? 0.6 : 1); b->vz += nz * db * (hitB && !hitA ? 0.6 : 1);
  if (same) { if (close > 3) { a->stagger = maxd(a->stagger, 0.15); b->stagger = maxd(b->stagger, 0.15); } return; }
  if (hitA != hitB || close > 2.4) {
    if (hitA || !hitB) feel(W, b, a, db, nx, nz);
    if (hitB || !hitA) feel(W, a, b, da, -nx, -nz);
  }
}

void edges(Match& W, Skater* p) { // the boards and the nets
  const Boards b = boards(p->x, p->z); const double r = 0.34;
  if (b.d < r && !p->leaving) {
    const double vn = p->vx * b.nx + p->vz * b.nz;
    p->x += b.nx * (r - b.d); p->z += b.nz * (r - b.d);
    if (vn < 0) {
      p->vx -= 1.12 * vn * b.nx; p->vz -= 1.12 * vn * b.nz;
      if (vn < -2.4) {
        W.effect(FxType::BodyBoards, p->x - b.nx * r, p->z - b.nz * r, sat(-vn / 8));
        if (vn < -5.6 && !p->down) {
          p->stagger = maxd(p->stagger, 0.4);
          if (vn < -7.6) { knock(W, p, b.nx, b.nz, -vn); Blow e; e.cause = HurtCause::Boards; e.force = -vn; W.risk(p, e); }
        }
      }
    }
  }
  for (const double s : { -1.0, 1.0 }) {
    Net& n = W.nets[s > 0 ? 1 : 0];
    if (n.off) continue;
    const double ex = (p->x - s * GOAL) * s, ez = std::fabs(p->z), m = 0.27;
    if (ex > -m && ex < NET_D + m && ez < POST + m) {
      struct Way { double d, x, z; };
      std::array<Way, 3> ways = { Way{ ex + m, -1, 0 }, Way{ NET_D + m - ex, 1, 0 }, Way{ POST + m - ez, 0, 1 } };
      std::stable_sort(ways.begin(), ways.end(), [](const Way& q, const Way& w) { return q.d < w.d; });
      const Way& o = ways[0];
      const double nx = o.x * s, nz = o.z * sgn(orOne(p->z)), vn = p->vx * nx + p->vz * nz;
      p->x += nx * o.d; p->z += nz * o.d;
      if (vn < 0) {
        p->vx -= 1.05 * vn * nx; p->vz -= 1.05 * vn * nz;
        if (vn < -6.2 && W.live) { n.off = true; n.pushX = p->vx * 0.1; n.pushZ = p->vz * 0.1; n.a = W.rand.range(-0.3, 0.3); W.effect(FxType::NetOff, s * GOAL, 0, 1); W.onNetOff(s, p); }
      }
    }
  }
}

} // namespace

void placeBlade(Skater& p) { const Spot at = toWorld(p, p.bs, p.bf); p.bx = at.x; p.bz = at.z; p.bvx = p.vx; p.bvz = p.vz; }

void touchPuck(Match& W, Person* p, TouchKind kind, bool isControl, bool faceoff) {
  Puck& k = W.puck;
  k.direct = kind == TouchKind::Stick && !isControl;
  Touch t; t.team = p->team; t.id = p->id; t.kind = kind; t.x = k.x; t.z = k.z; t.y = k.y; t.goalie = p->goalie; t.control = isControl; t.faceoff = faceoff;
  W.rules.touch(t);
  W.lastTouch = p;
}

/** Let it go with a velocity. */
void releasePuck(Match& W, Skater* p, double vx, double vy, double vz, const ShotPtr& shot, double wait) {
  Puck& k = W.puck;
  k.owner = nullptr; k.vx = vx; k.vy = vy; k.vz = vz; k.free = 0;
  if (vy > 0) k.y = maxd(k.y, 0.02);
  k.spin = 28 * p->hand;
  p->noGrab = wait;
  k.shot = shot;
  touchPuck(W, p, TouchKind::Stick);
}

/** Off his feet: he falls the way he was hit, slides, and has to climb up again. */
void knock(Match& W, Skater* p, double nx, double nz, double hit, std::optional<Fall> kind) {
  if (p->down) return;
  const double n = fsin(p->h), c = fcos(p->h), along = nx * n + nz * c, across = nx * c - nz * n;
  Down d;
  d.pose = kind ? *kind : std::fabs(across) > std::fabs(along) * 1.15 ? Fall::Side : along > 0 ? Fall::Belly : Fall::Back;
  d.dir = across >= 0 ? 1 : -1;
  d.stay = 0.55 + 0.16 * mind(6, hit) * (1.2 - 0.5 * p->a.balance) + W.rand.range(0, 0.25);
  d.up = 0.95 - 0.2 * p->a.balance;
  d.twist = W.rand.range(-0.5, 0.5);
  p->down = d;
  p->act.reset(); p->checking = 0; p->stagger = 0;
  if (W.puck.owner == p) { W.puck.owner = nullptr; p->noGrab = 1; touchPuck(W, p, TouchKind::Body); }
  W.effect(FxType::Fall, p->x, p->z, sat(hit / 8));
}

// ---- one step of everything on the ice --------------------------------------------------------------------------------
void simStep(Match& W, double dt) {
  W.t += dt; W.tick++;
  Puck& k = W.puck;
  const std::vector<Skater*> folk = W.skaters;
  for (Skater* p : folk) {
    p->noGrab -= dt; p->noAct -= dt; p->stagger = maxd(0, p->stagger - dt); p->immune -= dt; p->hitCool -= dt;
    p->checking = maxd(0, p->checking - dt); p->brace = maxd(0, p->brace - dt);
    if (p->down) {
      Down& q = *p->down; q.t += dt; q.k = mind(1, q.k + dt * 4.2);
      if (q.t > q.stay) { q.rise += dt / q.up; if (q.rise >= 1) { p->down.reset(); p->immune = 0.5; p->noAct = 0.1; } }
    }
    skate(W, *p, dt);
    if (p->act) actStep(W, p, dt);
    stickhandle(W, *p, dt);
    moveBlade(*p, dt);
    lookStep(*p, dt);
    if ((W.tick + p->id) % 6 == 0) notice(W, *p);
  }
  for (size_t i = 0; i < folk.size(); i++) for (size_t j = i + 1; j < folk.size(); j++) bump(W, folk[i], folk[j]);
  for (Skater* p : folk) edges(W, p);
  for (Goalie* g : W.goalies) if (g) goalieStep(W, g, dt);
  for (const auto& o : W.officials) {
    skate(W, *o, dt); lookStep(*o, dt);
    const Boards b = boards(o->x, o->z);
    if (b.d < 0.3) { o->x += b.nx * (0.3 - b.d); o->z += b.nz * (0.3 - b.d); }
  }
  if (k.owner) carried(W, dt);
  else if (k.held) goalieHolds(W, k.held, dt);
  else if (k.hand) { k.x = k.hand->x; k.y = k.hand->y; k.z = k.hand->z; k.vx = k.vy = k.vz = 0; }
  else flight(W, dt);
  k.still = hyp(k.vx, k.vz) < 0.4 ? k.still + dt : 0;
}

} // namespace fsh
