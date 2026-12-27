// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
#include "FshCameras.h"
#include <algorithm>

namespace fsh {

const CameraView kViews[4] = { { "side", "Broadcast" }, { "end", "End to end" }, { "chase", "Over the shoulder" }, { "eyes", "Helmet" } };

int Cameras::index() const { for (int i = 0; i < 4; i++) if (mode == kViews[i].id) return i; return 0; }
void Cameras::next() { mode = kViews[(index() + 1) % 4].id; cut = true; }

void Cameras::go(const Vec3& to, const Vec3& look, double lens, double k, double dt) {
  if (cut || k <= 0) { p = to; at = look; fov = lens; }
  else { const double q = 1 - std::exp(-k * dt); p = mix(p, to, q); at = mix(at, look, q); fov += (lens - fov) * q; }
  cut = false;
}

Shot Cameras::show(double dt) {
  t += dt; kick = maxd(0, kick - dt * 2.2); const double k = kick * kick * 0.10;
  Shot s; s.p = p + Vec3{ std::sin(t * 71) * k, std::sin(t * 83 + 1) * k, 0 }; s.at = at; s.up = up; s.fov = fov; s.zNear = hide ? 0.34 : 0.12; return s;
}

void Cameras::play(const Playing& s, double dt) {
  hide = 0; focus = 0; up = { 0, 1, 0 }; const double px = s.x, pz = s.z; const Figure* who = s.who;
  std::string m = mode; if (s.wide || ((m == "chase" || m == "eyes") && !who)) m = "end";
  shot = m == "side"; const double close = maxd(0, pz - 4) / 9;
  if (m == "side") {
    const double tx = clampd(px + clampd(s.vx * 0.38, -4.5, 4.5), -21, 21); fx = cut ? tx : damp(fx, tx, tune.camLag, dt); fz = cut ? pz : damp(fz, pz, 1.6, dt);
    go({ fx * 0.66, tune.camHeight, tune.camBack }, { fx, 0, -1.1 + clampd(fz * 0.20, -1.4, 1.2) + 0.5 * close }, tune.camZoom * (s.dead ? 0.94 : 1), 0, dt); return;
  }
  if (m == "end") {
    const double d = s.dir != 0 ? s.dir : 1, X = s.wide && who ? mind(px * d, who->x * d + 1) : px * d, tx = clampd(X + 1.5, -20, 22);
    fx = cut ? tx : damp(fx, tx, tune.camLag * 0.9, dt); fz = cut ? pz : damp(fz, pz, 2.2, dt);
    const double back = maxd(-37, fx - tune.endBack), lift = tune.endHeight + maxd(0, -29 - back) * 0.35;
    go({ d * back, lift, fz * 0.60 }, { d * (fx + 4.5), 0, fz * 0.86 }, tune.endZoom, 0, dt); return;
  }
  const double goalA = std::atan2(s.dir * rink::GOAL - who->x, -who->z), puckA = std::atan2(px - who->x, pz - who->z), dp = hyp(px - who->x, pz - who->z), dg = hyp(s.dir * rink::GOAL - who->x, who->z);
  const double want = s.attack || dp < 2 ? (dg > 3 ? goalA : yaw) : puckA;
  yaw = cut ? want : yaw + wrap(want - yaw) * (1 - std::exp(-(m == "eyes" ? 2.6 : 2.0) * dt));
  if (m == "chase") {
    const double sx = std::sin(yaw), cz = std::cos(yaw); const rink::Spot i = rink::inside(who->x - sx * tune.chaseBack + cz * 0.55, who->z - cz * tune.chaseBack - sx * 0.55, 0.35);
    const double sq = 1 - sat(hyp(i.x - who->x, i.z - who->z) / tune.chaseBack);
    go({ i.x, tune.chaseHeight + sq * 1.4, i.z }, { who->x + sx * 5, 0.75, who->z + cz * 5 }, tune.chaseZoom, 14, dt); return;
  }
  const Vec3& h = who->bones.o[kHead]; const Frame& f = who->bones.f[kHead];
  const double a = who->h + clampd(wrap(yaw - s.pointer[0] * 0.95 - who->h), -1.95, 1.95), pt = -0.10 - s.pointer[1] * 0.42; hide = who->key;
  const Vec3 eye = h + f.y * 0.06 + f.z * 0.13; go(eye, eye + Vec3{ std::sin(a) * std::cos(pt), std::sin(pt), std::cos(a) * std::cos(pt) }, tune.helmetZoom, 0, dt);
}

void Cameras::portrait(const Figure& q, double dt, const Close& o) {
  if (cut || !sided) { // a side nobody stands in, and where the boards leave room
    double best = 0.5, bv = -99;
    for (const double s : { 0.45, -0.45, 0.9, -0.9, 0.1, 1.4, -1.4, 2.0, -2.0 }) {
      const double a = q.h + s, cx = q.x + std::sin(a) * o.back, cz = q.z + std::cos(a) * o.back; double v = 2.2 - std::fabs(s) * 0.25;
      const rink::Spot i = rink::inside(cx, cz, 0.3); v -= maxd(0, o.back - hyp(i.x - q.x, i.z - q.z)) * 1.6;
      if (o.men) for (const Bystander& m : *o.men) if (m.key != q.key) v = mind(v, segDist(m.x, m.z, cx, cz, q.x + std::sin(a) * 0.4, q.z + std::cos(a) * 0.4).d * 1.3 - std::fabs(s) * 0.1);
      if (v > bv) { bv = v; best = s; }
    }
    side = best; t0 = t; sided = true;
  }
  shot = true; up = { 0, 1, 0 }; hide = 0; const double a = q.h + side + o.drift * (t - t0); const Vec3& h = q.bones.o[kHead];
  rink::Spot c{ q.x + std::sin(a) * o.back, q.z + std::cos(a) * o.back }; if (!o.free) c = rink::inside(c.x, c.z, 0.3);
  go({ c.x, o.y > 0 ? o.y : h.y + 0.05, c.z }, { h.x, h.y - o.low, h.z }, o.fov * clampd(o.back / maxd(0.8, hyp(c.x - q.x, c.z - q.z)), 1, 1.9), o.k, dt); focus = len(p - h);
}

void Cameras::replay(int n, double s, const Vec3& b, const Figure* who, double dt) {
  shot = true; hide = 0; up = { 0, 1, 0 }; const double z0 = who ? who->z : 0, sz = sgnOr(z0, 1), away = who ? hyp(b.x - who->x, b.z - who->z) : 0, w = mind(0.5, 1.3 / orOne(away));
  const Vec3 mid = who ? Vec3{ who->x + (b.x - who->x) * w, 0.7, who->z + (b.z - who->z) * w } : Vec3{ b.x, 0.5, b.z };
  switch (n % 6) {
    case 0: go({ s * 13, 5.8, -sz * 15.2 }, { mix(b.x, s * 25.5, 0.45), 0.5, b.z * 0.6 }, 36, 6, dt); break;
    case 1: go({ s * 22.5, 1.1, sz * 10.8 * (std::fabs(z0) > 7 ? -1 : 1) }, { mix(b.x, s * 25, 0.3), 0.75, b.z * 0.8 }, 30, 5, dt); break;
    case 2: go({ s * 26.2, 6.2, 0.4 * sz }, { mix(b.x, s * 25.4, 0.55), 0, b.z * 0.7 }, 46, 5, dt); break;
    case 3: go({ s * 28.05, 0.62, -0.30 * sz }, { mix(b.x, s * 22, 0.2), 0.75, b.z }, 62, 6, dt); break;
    case 4: go({ s * 18, 1.5, z0 * 0.5 + sz * 5.5 }, mid, 28, 5, dt); break;
    default: go({ mid.x - s * 6.4, 0.95, mid.z - sz * 2.4 }, { mid.x, 0.62, mid.z }, 30, 4, dt); break;
  }
  const Vec3 sharp = n == 4 || n == 5 ? mid : b; focus = n == 0 || n == 2 ? 0 : len(p - sharp);
}

void Cameras::tour(double time, const Vec3& puck, const std::vector<Bystander>& men, double dt) {
  shot = true; focus = 0; hide = 0; up = { 0, 1, 0 }; const int n = static_cast<int>(std::floor(time / 11)) % 5; const double part = std::fmod(time, 11), q = part / 11; if (part < dt * 1.5) cut = true;
  std::vector<Bystander> g, s; for (const Bystander& m : men) (m.kind == FigureKind::Goalie ? g : m.kind == FigureKind::Skater ? s : g).push_back(m);
  g.erase(std::remove_if(g.begin(), g.end(), [](const Bystander& m) { return m.kind != FigureKind::Goalie; }), g.end());
  const auto k = [&](double v) { return cut ? 0 : v; };
  if (n == 0) go({ mix(-24.0, -8.0, q), 9.5 - q * 2, 23 }, { puck.x * 0.5, 0.5, -2 }, 40, k(2), dt);
  else if (n == 1 && !s.empty()) {
    const Bystander w = *std::min_element(s.begin(), s.end(), [&](const Bystander& a, const Bystander& b) { return hyp(a.x - puck.x, a.z - puck.z) < hyp(b.x - puck.x, b.z - puck.z); });
    const rink::Spot c = rink::inside(w.x + 3.6, w.z + 3.4, 0.4); go({ c.x, 1.15, c.z }, { w.x, 1.1, w.z }, 36, k(3.2), dt); focus = 5;
  } else if (n == 2 && !g.empty()) {
    const Bystander w = g[static_cast<size_t>(std::floor(time / 55)) % g.size()]; const double d = sgn(w.x); go({ w.x - d * (3.2 - q), 1.0 + q * 0.3, w.z + 2.4 - q * 3 }, { w.x, 1.0, w.z }, 38, k(4), dt); focus = 3.4;
  } else if (n == 3) go({ mix(2.0, 9.0, q), 1.75, -10.4 }, { mix(4.4, 8.4, q), 1.05, -14 }, 40, k(3), dt);
  else go({ 30.5 - q * 3, 5.5 + q * 2.2, mix(-6.0, 6.0, q) }, { mix(8.0, puck.x, 0.3), 0, puck.z * 0.4 }, 48, k(2), dt);
}

} // namespace fsh
