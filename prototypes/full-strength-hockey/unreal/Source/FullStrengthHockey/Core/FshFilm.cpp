// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
#include "FshFilm.h"

namespace fsh {

namespace {

/** Where the top hand holds the shaft, from a finished pose. */
Vec3 gripOf(const Spec& s, double side) {
  const Frame f = frameAlong(get3(s, side > 0 ? spec::LY : spec::RY), get3(s, side > 0 ? spec::LZ : spec::RZ));
  return get3(s, side > 0 ? spec::HL : spec::HRT) + apply(f, { 0, 0.088, -0.036 });
}

/** Pose and stick of a skater, in his own space at size 1. */
Placed poseSkater(const Match& W, Skater* p) {
  Spec& s = p->spec; const SetPoses& P = setPoses(); const double hand = p->hand, size = orOne(p->info->size);
  SkateState v; v.speed = hyp(p->vx, p->vz); v.ax = p->ax; v.az = p->az; v.phase = p->phase; v.drive = p->drive; v.back = p->back; v.stop = p->stop; v.cross = p->cross; v.crouch = p->crouch; v.twist = p->twist; v.hand = hand; v.pump = p->pump; v.pitch = p->pitch;
  const double ache = p->ache = toward(p->ache, p->hurt && !p->down ? 1 : 0, 0.03);
  if (ache > 0) { v.crouch += 0.05 * ache; v.pitch += 0.40 * ache; v.drive *= 1 - 0.65 * ache; v.pump = 0; } // bent over, hardly pushing
  skateSpec(v, s);
  // the blade first, then the hands that hold it there
  const Vec3 b{ p->bs * hand / size, p->by / size, p->bf / size }; const double cy = s[spec::CY], up = sat(p->by / 1.1);
  const Vec3 an = get3(s, spec::P) + apply(rotY(cy * 0.75), { -hand * (0.21 - 0.10 * up) + b.x * 0.10, 0.19 + 0.10 * up, 0.35 + 0.08 * up - 0.05 * p->one });
  const double dx = b.x - an.x, dz = b.z - an.z, dl = orOne(hyp(dx, dz)); const Vec3 heel{ b.x - dx / dl * 0.12, b.y, b.z - dz / dl * 0.12 };
  const bool shot = p->act && p->act->kind == Action::Shot;
  const double low = shot ? -0.16 * (p->act->shot == ShotKind::Slap || p->act->shot == ShotKind::OneTimer ? 1 : 0.6) : p->one > 0.5 ? 0.12 : 0;
  Placed st = holdStick(s, heel, hand, an, ease((p->one - 0.45) / 0.4), low);
  // falls, blocks and arms in the air are blended over the skating
  double w = 0; const double c = ease(p->cheer);
  if (p->down) {
    const Down& q = *p->down; const Spec& pose = q.pose == Fall::Side && q.dir > 0 ? P.sideMirrored : fallPose(q.pose); const Spec up0 = s; const double rise = q.rise;
    if (rise <= 0) {
      mixSpec(s, up0, pose, ease(q.k));
      if (q.hurt) {
        const double g = ease((q.t - q.stay * 0.5) / 1.3);
        if (g > 0 && q.pose != Fall::Fours) { const Spec lying = s; mixSpec(s, lying, P.fours, g); }
        s[spec::CP] += (0.05 + 0.10 * g) + 0.035 * fsin(q.t * 2.6); s[spec::CY] += 0.05 * fsin(q.t * 1.9);
      }
    } else if (rise < 0.38) mixSpec(s, q.hurt ? P.fours : pose, P.fours, ease(rise / 0.38));
    else if (rise < 0.70) mixSpec(s, P.fours, P.kneel, ease((rise - 0.38) / 0.32));
    else mixSpec(s, P.kneel, up0, ease((rise - 0.70) / 0.30));
    w = rise > 0.7 ? 1 - ease((rise - 0.7) / 0.3) : ease(q.k);
  } else if (p->act && p->act->kind == Action::Block) { const Spec up0 = s; w = p->act->way; mixSpec(s, up0, P.block, w); }
  if (c > 0 && !p->down) {
    for (const int i : { spec::HL, spec::HRT, spec::EL, spec::ER, spec::LY, spec::LZ, spec::RY, spec::RZ }) for (int j = 0; j < 3; j++)
      s[i + j] = mix(s[i + j], P.cheer[i + j] + ((i == spec::HL || i == spec::HRT) && j == 1 ? s[spec::P + 1] - 0.93 + 0.05 * fsin(W.t * 9 + p->id) : 0), c);
    s[spec::CP] = mix(s[spec::CP], -0.08, c * 0.8);
  }
  if (w > 0 || c > 0) { // the stick stays in his top hand
    const Vec3 g = gripOf(s, -hand), d0 = heel - g; const double L = kStickTop, run = std::sqrt(maxd(0.04, L * L - g.y * g.y)), hl = orOne(hyp(d0.x, d0.z));
    const Vec3 ice{ g.x + d0.x / hl * run, maxd(0, g.y - L), g.z + d0.z / hl * run };
    Vec3 to = mix(st.o, ice, maxd(w, 0.001)); if (c > 0) to = mix(to, g + Vec3{ -hand * 0.35, L * 0.9, 0.25 }, c);
    const Vec3 u = unit(g - to); st = stickFrame(mad(g, u, -L), u);
  }
  p->limp = w;
  return st;
}

void poseOfficial(const Match& W, Official* o) {
  Spec& s = o->spec;
  SkateState v; v.speed = hyp(o->vx, o->vz); v.ax = o->ax * 0.5; v.az = o->az * 0.5; v.phase = o->phase; v.drive = o->drive * 0.8; v.back = o->back; v.stop = o->stop; v.cross = o->cross; v.twist = 0; v.hand = 1; v.pump = 0.8 * o->drive; v.pitch = -0.12; v.crouch = -0.03;
  const bool drops = W.dropper == o && (W.phase == Phase::Setup || W.phase == Phase::Set || W.phase == Phase::Draw);
  o->dropK = toward(o->dropK, drops ? 1 : 0, 0.05); if (o->dropK > 0) { v.crouch += 0.16 * o->dropK; v.pitch += 0.50 * o->dropK; }
  skateSpec(v, s);
  if (o->dropK > 0) signalPose(s, Signal::Drop, 0, W.phase == Phase::Draw ? 0.5 : o->dropK);
  if (o->sign) signalPose(s, o->sign->name, o->sign->t, o->sign->k);
}

/** Eyes jump to what matters; the head follows as fast as a neck can. */
void gaze(Person* p, double dt) {
  const Head& h = p->head; const double dx = h.tx - p->x, dz = h.tz - p->z, d = maxd(0.5, hyp(dx, dz));
  const double ty = clampd(wrap(fatan2(dx, dz) - h.yaw), -0.62, 0.62), tp = clampd(fatan2(1.55 - h.ty, d) - h.pitch, -0.40, 0.42);
  p->eyeYaw = toward(p->eyeYaw, ty, 14 * dt); p->eyePitch = toward(p->eyePitch, tp, 10 * dt);
}

void makeFace(const Match& W, const Person* p, const Skater* q, float* f) {
  const int id = p->id ? p->id : 1; const double per = 2.9 + (id % 5) * 0.63, at = std::fmod(W.t + id * 1.37, per), b = at < 0.16 ? 1 - std::fabs(at - 0.08) / 0.08 : 0, c = q ? q->cheer : 0;
  const Action* a = q ? q->act.get() : nullptr; const double tired = q ? 1 - q->legs : 0.3, shock = p->shock > W.t ? 1 : 0;
  const auto set = [&](int i, double v) { f[i] = static_cast<float>(v); };
  double lids = maxd(b, q && q->down && q->down->t < 0.3 ? 1 : 0);
  if (p->hurt) { const double k = 0.5 + 0.5 * fsin(W.t * 1.7 + id); lids = maxd(static_cast<float>(lids), 0.45 + 0.5 * k); set(film::BLINK_L, lids); set(film::BLINK_R, lids); set(film::OPEN, 0.22 * k); set(film::SMILE, 0); set(film::GRIT, 0.9); set(film::BROW, 1); set(film::RAISE, 0); return; }
  set(film::BLINK_L, lids); set(film::BLINK_R, lids);
  set(film::OPEN, sat(0.10 + 0.40 * tired * (0.5 + 0.5 * fsin(W.t * 5.2 + id)) + 0.75 * c + 0.5 * shock));
  set(film::SMILE, 0.85 * c); set(film::GRIT, c > 0 ? 0 : sat((a && (a->kind == Action::Shot || a->kind == Action::Check) ? 0.8 : 0) + (q && q->stagger > 0 ? 0.8 : 0)));
  set(film::BROW, c > 0 ? 0 : p->goalie ? 0.35 : 0.25 + (a ? 0.4 : 0)); set(film::RAISE, maxd(0.55 * c, shock));
}

void put(Take::Man& m, const Match& W, Person* p, Skater* q, FigureKind kind, const Placed* st, const Spec& pose, double dt) {
  m.key = p->key; m.kind = kind; m.who = p; const auto set = [&](int i, double v) { m.data[static_cast<size_t>(i)] = static_cast<float>(v); };
  const double limp = p->limp;
  set(film::X, p->x); set(film::Z, p->z); set(film::H, p->h); set(film::LOOK_YAW, wrap(p->head.yaw - p->h) * (1 - 0.6 * limp));
  set(film::LOOK_PITCH, limp > 0 && q && q->down ? mix(p->head.pitch, q->down->pose == Fall::Belly ? 1.0 : q->down->pose == Fall::Back ? -0.9 : 0.2, limp) : p->head.pitch);
  gaze(p, dt); set(film::EYE_YAW, p->eyeYaw); set(film::EYE_PITCH, p->eyePitch);
  if (st) for (int j = 0; j < 3; j++) { set(film::STICK + j, st->o[j]); set(film::STICK + 3 + j, st->f.x[j]); set(film::STICK + 6 + j, st->f.y[j]); set(film::STICK + 9 + j, st->f.z[j]); }
  makeFace(W, p, q, &m.data[film::FACE]); set(film::SIZE, p->goalie ? 1 : orOne(p->info->size)); set(film::NO_STICK, st ? 0 : 1);
  for (int j = 0; j < spec::N; j++) set(film::SPEC + j, pose[static_cast<size_t>(j)]);
}

} // namespace

const Take& Film::shoot(Match& W, double dt) {
  head = count ? (head + 1) % film::kKeep : 0; if (count < film::kKeep) count++;
  Take& f = roll[static_cast<size_t>(head)]; size_t i = 0; f.t = W.t; f.cut = W.cut;
  for (Skater* p : W.skaters) {
    if (i >= film::kMost) break;
    const Placed st = poseSkater(W, p); const Frame turned = rotY(p->h);
    const Placed at{ Vec3{ p->x, 0, p->z } + apply(turned, st.o * orOne(p->info->size)), mul(turned, st.f) };
    put(f.men[i++], W, p, p, FigureKind::Skater, &at, p->spec, dt);
  }
  for (Goalie* g : W.goalies) if (g && i < film::kMost && g->stick) put(f.men[i++], W, g, nullptr, FigureKind::Goalie, &*g->stick, g->hand < 0 ? mirror(g->s) : g->s, dt);
  for (const auto& o : W.officials) if (i < film::kMost) { poseOfficial(W, o.get()); put(f.men[i++], W, o.get(), o.get(), FigureKind::Official, nullptr, o->spec, dt); }
  f.n = static_cast<int>(i);
  const Puck& k = W.puck; const auto F = [](double v) { return static_cast<float>(v); };
  f.puck = { F(k.x), F(k.y), F(k.z), F(k.ang), F(k.y > 0.02 || k.wobble != 0 ? 0.10 + k.wobble : 0), k.held || (k.hand && W.phase != Phase::Draw) ? 1.0f : 0.0f, F(hyp(k.vx, k.vz)) };
  for (int j = 0; j < 2; j++) { const Net& n = W.nets[j]; f.nets[j] = { F(n.off ? n.pushX : 0), F(n.off ? n.pushZ : 0), F(n.a), F(n.shake) }; }
  return f;
}

Figure between(const Take& a, const Take& b, int i, double t) {
  const Take::Man& m = b.men[static_cast<size_t>(i)]; const Take::Man* e = nullptr;
  if (&a != &b && a.cut == b.cut) { if (a.men[static_cast<size_t>(i)].key == m.key && i < a.n) e = &a.men[static_cast<size_t>(i)]; else for (int q = 0; q < a.n; q++) if (a.men[static_cast<size_t>(q)].key == m.key) { e = &a.men[static_cast<size_t>(q)]; break; } }
  const auto at = [&](int k) { const double y = m.data[static_cast<size_t>(k)]; if (!e) return y; const double x = e->data[static_cast<size_t>(k)]; return x + (y - x) * t; };
  const auto angle = [&](int k) { const double y = m.data[static_cast<size_t>(k)]; if (!e) return y; const double x = e->data[static_cast<size_t>(k)]; return x + wrap(y - x) * t; };
  Figure f; f.key = m.key; f.kind = m.kind; f.who = m.who; f.x = at(film::X); f.z = at(film::Z); f.h = angle(film::H); f.size = m.data[film::SIZE]; f.eyeYaw = at(film::EYE_YAW); f.eyePitch = at(film::EYE_PITCH);
  for (int k = 0; k < film::FACES; k++) f.face[static_cast<size_t>(k)] = at(film::FACE + k);
  Spec s; for (int k = 0; k < spec::N; k++) s[static_cast<size_t>(k)] = at(film::SPEC + k);
  const Placed root{ { f.x, 0, f.z }, rotY(f.h) };
  f.bones = solve(s, &root, { angle(film::LOOK_YAW), at(film::LOOK_PITCH), 0 }, f.kind == FigureKind::Goalie);
  f.hasStick = m.data[film::NO_STICK] < 0.5f;
  if (f.hasStick) for (int k = 0; k < 3; k++) { f.stick.o[k] = at(film::STICK + k); f.stick.f.x[k] = at(film::STICK + 3 + k); f.stick.f.y[k] = at(film::STICK + 6 + k); f.stick.f.z[k] = at(film::STICK + 9 + k); }
  return f;
}

Spec benchPose(int i, double t) { Spec s = setPoses().sit; const double q = fsin(t * 0.7 + i * 2.1); s[spec::CP] += 0.06 * q; s[spec::CY] += 0.10 * fsin(t * 0.37 + i); return s; }

} // namespace fsh
