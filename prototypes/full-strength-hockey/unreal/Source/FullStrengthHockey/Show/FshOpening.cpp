// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
#include "FshOpening.h"
#include <algorithm>

namespace fsh {

namespace {
constexpr double GX = Gate::kX, GZ = Gate::kZ, GOALIE_X = -24.6;
constexpr double kLengths[Opening::Scenes] = { 6.6, 5.2, 7.4, 5.0, 0, 4.2, 6.2 }; // seconds; the shots take as long as their film
constexpr double kFilmSpeed = 0.92;
std::string numbered(const PlayerInfo* p) { return p ? std::to_string(p->number) + " " + p->last : ""; }
}

// ---- ways ------------------------------------------------------------------------------------------------------------
Way::Way(const std::vector<P2>& points, bool closed) : loop(closed) {
  const int n = static_cast<int>(points.size()); const auto from = [&](int i) { return points[static_cast<size_t>(closed ? (i + n) % n : std::clamp(i, 0, n - 1))]; };
  for (int i = 0; i < (closed ? n : n - 1); i++) for (int k = 0; k < 14; k++) {
    const double t = k / 14.0; const P2 a = from(i - 1), b = from(i), c = from(i + 1), e = from(i + 2); const auto q = [t](double a0, double b0, double c0, double d0) { return 0.5 * (2 * b0 + (c0 - a0) * t + (2 * a0 - 5 * b0 + 4 * c0 - d0) * t * t + (3 * b0 - a0 - 3 * c0 + d0) * t * t * t); };
    p.push_back({ q(a.x, b.x, c.x, e.x), q(a.y, b.y, c.y, e.y) });
  }
  d.push_back(0); for (size_t i = 1; i < p.size(); i++) d.push_back(d.back() + hyp(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y)); length = d.back() + (closed ? hyp(p[0].x - p.back().x, p[0].y - p.back().y) : 0);
}
P2 Way::spot(double s) const {
  s = loop ? std::fmod(std::fmod(s, length) + length, length) : clampd(s, 0, length); const auto between_ = [](P2 a, P2 b, double t) { return P2{ mix(a.x, b.x, t), mix(a.y, b.y, t) }; };
  if (loop && s > d.back()) return between_(p.back(), p[0], (s - d.back()) / (length - d.back())); size_t i = static_cast<size_t>(std::upper_bound(d.begin(), d.end(), s) - d.begin()); i = std::clamp<size_t>(i, 1, d.size() - 1); return between_(p[i - 1], p[i], (s - d[i - 1]) / orOne(d[i] - d[i - 1]));
}
Way::At Way::at(double s) const {
  const P2 q = spot(s), a = spot(s - 0.35), b = spot(s + 0.35), a2 = spot(s - 1), b2 = spot(s + 1); return { q.x, q.y, std::atan2(b.x - a.x, b.y - a.y), wrap(std::atan2(b2.x - q.x, b2.y - q.y) - std::atan2(q.x - a2.x, q.y - a2.y)) };
}

// ---- the evening before the game ------------------------------------------------------------------------------------------
Opening::Opening(Show& s, double seed) : show(s), W(*s.match()) {
  const Club& home = clubOf(W, 0); show.city = std::make_unique<City>(home, show.hall.name, seed * 3 + W.club[0]); show.gate = std::make_unique<Gate>(home); show.outside++;
  MatchOptions o; o.clubs[0] = W.club[0]; o.clubs[1] = W.club[1]; o.shootoutOnly = true; o.injuries = false; o.seed = seed + 11; warm = std::make_unique<Match>(o); warm->step(kStep); roll.shoot(*warm, kStep); // a shootout that nobody counts, played ahead a little in every frame of the city
  const auto ring = [](double x, double dir) { std::vector<P2> l; for (int i = 0; i < 8; i++) { const double a = -kPi / 2 + dir * i * kPi / 4; l.push_back({ x + std::cos(a) * 9.4, std::sin(a) * 8.6 }); } return Way(l, true); };
  line = Way({ { GX, GZ - 6 }, { GX, GZ - 2 }, { GX, -9.5 }, { GX + 0.6, -5.5 }, { GX + 3.6, -2.2 }, { GX + 7.8, -2.6 }, { GX + 11, -6.0 }, { GX + 14, -8.4 }, { GX + 20, -8.8 }, { GX + 28, -6 } }, false); rings[0] = ring(-14.5, 1); rings[1] = ring(14.5, -1);
  caption(home.city, show.hall.name);
}
Goalie& Opening::goalie() { return *warm->keepers[0][static_cast<size_t>(warm->inGoal[0])]; }

void Opening::develop(int steps) {
  Match& m = *warm;
  for (int i = 0; i < steps && film.size() < want; i++) {
    m.wait = false; m.step(kStep); roll.shoot(m, kStep); m.fx.clear(); m.news.clear(); if (m.phase == Phase::Final) { want = film.size(); break; }
    if (m.phase == Phase::After && was != Phase::After) over = m.t;
    if (m.phase == Phase::After && over >= 0 && m.t - over > 0.75) {
      over = -1; Reel f; const int cut = roll.now().cut; for (int a = std::min(roll.length() - 1, 165); a >= 0; a--) if (roll.ago(a).cut == cut) f.l.push_back(roll.ago(a));
      if (f.l.size() > 90) { f.side = sgnOr(f.l.back().puck.x, 1); f.shooter = m.shooter; film.push_back(std::move(f)); }
    }
    if (m.phase == Phase::Break && m.phaseT > 0.4) m.next(); was = m.phase;
  }
}

void Opening::caption(const std::string& small, const std::string& large) { small_ = small; big = large; told = large.empty() ? 99 : 0; }

void Opening::step(double dt) {
  if (done) return; at += dt; told += dt; if (now < Shots) develop(now < Out ? 5 : 3);
  double long_ = kLengths[now]; if (now == Shots) for (const Reel& f : film) long_ += static_cast<double>(f.l.size()) / 60 / kFilmSpeed; if (at >= long_) { if (now + 1 >= Scenes) done = true; else go(static_cast<Scene>(now + 1)); }
}
void Opening::go(Scene s) {
  now = s; at = 0; set = false; const Club &home = clubOf(W, 0), &away = clubOf(W, 1); show.picture.fade = s == Door || s == Reflex ? 0.55 : 1;
  switch (s) {
    case Out: show.hall.cheer = 1; show.hall.show = 14; caption("Home of the " + home.name, show.hall.name); show.sound.play("cheer", 1, nullptr, 1, Bus::Crowd, 0.1); break;
    case Lap: show.hall.cheer = 0.25; caption(home.name + " and " + away.name, "Warm-up"); break;
    case Stretch: show.hall.cheer = 0; show.hall.show = 0; for (GoalNet& n : show.goals) n.reset(); caption(home.full(), numbered(goalie().info)); break;
    case Shots: show.hall.show = 0; caption("", ""); if (film.empty()) go(Stretch); break;
    default: caption("", ""); break;
  }
}
void Opening::close() { show.city.reset(); show.gate.reset(); show.outside++; show.hall.show = 0; for (GoalNet& n : show.goals) n.reset(); }

Figure Opening::runner(const Skater& p, const Way& way, double s, double v, bool glide) const {
  const Way::At q = way.at(s); const double bend = clampd(q.bend, -0.5, 0.5), num = p.info->number; double phase = s / (v * 0.92) + num * 0.37; phase -= std::floor(phase);
  StandIn o; o.skate.speed = v; o.skate.ax = v * v * bend * 0.9; o.skate.phase = phase; o.skate.drive = glide ? 0.15 : 0.75; o.skate.cross = std::fabs(bend) > 0.13 ? sgn(bend) * 0.8 : 0; o.skate.crouch = 0.02;
  o.look = { 0.35 * std::sin(num + t * 0.7), 0.02, 0 }; o.face = { 0, 0, 0.10 + 0.08 * std::sin(t * 4 + num), 0.12, 0, 0.2, 0 }; Figure f = standIn(*p.info, p.team, q.x, q.z, q.h, o); f.who = &p; return f;
}
Figure Opening::keeper(Goalie& g, double x, double z, double h, const Spec& to) {
  const double e = 1 - std::exp(-34 * kStep); const int n = static_cast<int>(clampd(std::round((t - (posed < 0 ? t : posed)) / kStep), 1, 90)); posed = t;
  for (int k = 0; k < n; k++) for (size_t i = 0; i < spec::N; i++) { const double w = clampd((to[i] - g.s[i]) * 13, -7.5, 7.5); g.v[i] += (w - g.v[i]) * e; g.s[i] += g.v[i] * kStep; }
  g.x = x; g.z = z; g.h = h; g.vx = g.vz = 0; goaliePose(&g, kStep); return goalieFigure(g, x, z, h);
}
/** Team-mates who wait their turn along the blue line while one man shoots. */
void Opening::others(std::vector<Figure>& out, const Reel& f) const {
  const int team = f.shooter ? f.shooter->team : 0, num = f.shooter && f.shooter->info ? f.shooter->info->number : -1; std::vector<const Skater*> all; for (const auto& p : W.men[team]) if (p->info && p->info->number != num) all.push_back(p.get()); if (all.empty()) return;
  for (int i = 0; i < 6; i++) {
    const double x = f.side * (7.2 + 0.5 * std::sin(i * 2.3)), z = (i < 3 ? -1 : 1) * (4.6 + (i % 3) * 1.9), sway = 0.05 * std::sin(t * 1.3 + i); StandIn o; o.skate.crouch = 0.05 + 0.03 * std::sin(t * 0.9 + i * 2); o.look = { 0.2 * std::sin(i + t * 0.6), 0.05, 0 };
    const Skater& p = *all[static_cast<size_t>(i * 3 + 2) % all.size()]; out.push_back(standIn(*p.info, team, x + sway, z, f.side * kPi / 2 - z * 0.03 * f.side, o)); out.back().who = &p;
  }
}

void Opening::draw(Picture& P, double, double aspect) {
  const double u = kLengths[now] > 0 ? at / kLengths[now] : at, e = ease(u); P.lens = 1; P.bars = true; P.puck.seen = false; for (auto& n : P.nets) n = {};
  const auto look = [&](const Vec3& p, const Vec3& to, double fov) { P.cam.p = p; P.cam.at = to; P.cam.up = { 0, 1, 0 }; P.cam.fov = fov * clampd(1.6 / aspect, 1, 1.7); P.cam.zNear = 0.12; };
  const auto sharp = [&](double metres) { P.focus = metres; P.blur = metres < 6 ? 6.5 : 3.4; };
  if (now == Outside || now == Door) {
    if (now == Outside) { const double a = mix(0.62, 0.12, e), d = mix(560, 330, e); look({ std::sin(a) * d, mix(215, 118, e), std::cos(a) * d }, { mix(30, 0, e), mix(60, 30, e), mix(-60, -6, e) }, 38); }
    else look({ mix(-46, -5, e), mix(24, 4.6, e), mix(196, 118, e) }, { mix(-6, 0, e), mix(17, 14.5, e), 40 }, mix(46, 40, e));
    P.city = true; P.cam.zNear = 0.5; P.dim = 0.84; if (show.city) show.city->air(P.air, t, P.cam.p, P.cam.at); return;
  }
  P.dim = now == Out ? mix(0.62, 0.9, e) : now == Lap ? 0.92 : 1;
  if (now == Out) {
    const double go_ = at * 4.3 + 3.2; Goalie& g = goalie(); const Way::At q = line.at(go_); Spec s = savePose(Move::Tall); const double w = std::sin(at * 7.2);
    s[spec::AL + 2] += w * 0.16; s[spec::AR + 2] -= w * 0.16; s[spec::AL] += maxd(0, -w) * 0.10; s[spec::AR] -= maxd(0, w) * 0.10; s[spec::CP] += 0.12; if (!set) { set = true; g.s = s; g.v.fill(0); }
    g.head.yaw = q.h + 0.2 * std::sin(at); g.head.pitch = 0.02; P.men.push_back(keeper(g, q.x, q.z, q.h, s)); const auto& all = W.men[0];
    for (size_t i = 0; i < std::min<size_t>(16, all.size()); i++) { const double k = static_cast<double>(i), d = go_ - 2.9 - k * 1.72 + 0.22 * std::sin(k * 2.1); if (d > 0.6 && d < line.length - 1) P.men.push_back(runner(*all[(i * 5 + 1) % all.size()], line, d, 4.3)); }
    look({ GX + mix(5.4, 4.2, e), mix(0.55, 1.35, e), mix(-3.4, -5.4, e) }, { GX + mix(0.2, 0.9, e), mix(1.55, 1.15, e), -11.2 }, mix(40, 34, e)); P.focus = mix(8.2, 6.6, e); P.blur = 2.4;
  } else if (now == Lap) {
    for (int c = 0; c < 2; c++) for (int i = 0; i < std::min(11, static_cast<int>(W.men[c].size())); i++) P.men.push_back(runner(*W.men[c][static_cast<size_t>(i)], rings[c], at * 6.4 + i * rings[c].length / 11 + 0.7 * std::sin(i * 1.7) + 6, 6.4, (i + static_cast<int>(at * 0.6)) % 5 == 0));
    look({ mix(-27, -21, e), mix(1.5, 2.6, e), mix(10.6, 11.2, e) }, { mix(-13, -9, e), 1.0, mix(-1, -3, e) }, 46);
  } else if (now == Shots) {
    double a = at * 60 * kFilmSpeed; size_t n = 0; while (n + 1 < film.size() && a >= static_cast<double>(film[n].l.size())) { a -= static_cast<double>(film[n].l.size()); n++; } if (film.empty()) return; const Reel& f = film[n];
    if (reeling != n) { reeling = n; P.fade = maxd(P.fade, 0.6); for (GoalNet& q : show.goals) q.reset(); if (f.shooter) caption(clubOf(W, f.shooter->team).name, numbered(f.shooter->info)); }
    const size_t i = std::min(f.l.size() - 2, static_cast<size_t>(a)); const Take &A = f.l[i], &B = f.l[i + 1]; const double q = sat(a - static_cast<double>(i)), s = f.side; const auto mid = [&](float x, float y) { return static_cast<double>(x) + (static_cast<double>(y) - x) * q; };
    std::vector<int> onIce; for (int k = 0; k < B.n; k++) { P.men.push_back(between(A, B, k, q)); onIce.push_back(P.men.back().key); }
    const Vec3 p{ mid(A.puck.x, B.puck.x), mid(A.puck.y, B.puck.y), mid(A.puck.z, B.puck.z) }; P.puck.seen = B.puck.hidden < 0.5f; P.puck.o = p; P.puck.ang = A.puck.ang + wrap(B.puck.ang - A.puck.ang) * q; P.puck.tilt = mid(A.puck.tilt, B.puck.tilt);
    for (int k = 0; k < 2; k++) P.nets[k] = { B.nets[k].pushX, B.nets[k].pushZ, B.nets[k].a };
    const double z = p.z * 0.6; if (n % 3 == 0) look({ s * 21.5, 1.15, -9.8 + a * 0.004 }, { mix(s * 25.2, p.x, 0.35), 0.75, z }, 34); else if (n % 3 == 1) look({ s * 29.6, 2.3, 1.1 }, { mix(s * 22, p.x, 0.35), 0.6, z }, 48); else look({ p.x - s * 7.5, 2.1, p.z + 2.2 }, { s * 25.6, 0.6, z * 0.5 }, 40);
    others(P.men, f); for (const Figure& m : P.men) onIce.push_back(m.key); seated.draw(P.men, W, onIce, p.x, p.z, t);
  } else {
    Goalie& g = goalie(); const double h = kPi / 2, T = at; double pz = 0; std::optional<Vec3> puck; Spec s;
    if (now == Stretch) {
      const bool right = static_cast<int>(T / 2.1) % 2; const double q = std::sin(T * 3.2) * 0.5 + 0.5; s = savePose(right ? Move::SplitR : Move::SplitL); s[spec::P + 1] -= 0.03 * q; s[spec::CR] += (right ? 1 : -1) * 0.22 * q; s[spec::CP] += 0.18 * q; if (!set) { set = true; g.s = savePose(Move::Butterfly); g.v.fill(0); }
      g.head.yaw = h + 0.35 * std::sin(T * 0.8); g.head.pitch = 0.12; look({ GOALIE_X + mix(4.3, 3.7, e), 0.62, mix(2.3, 1.2, e) }, { GOALIE_X + 0.1, 0.72, 0 }, 36); sharp(4);
    } else {
      // side to side across the crease, then glove, blocker, pad: a puck for each
      enum Do { Stand, Glove, Blocker, Kick, Kneel }; struct Beat { double at; Do what; double z; }; static constexpr Beat beats[] = { { 0.0, Stand, 0 }, { 0.35, Stand, 0.75 }, { 1.15, Stand, -0.75 }, { 2.0, Stand, 0 }, { 2.35, Glove, 0 }, { 3.05, Stand, 0 }, { 3.45, Blocker, 0 }, { 4.10, Stand, 0 }, { 4.45, Kick, 0.05 }, { 5.25, Kneel, 0 }, { 5.65, Stand, 0 } };
      Beat b = beats[0]; for (const Beat& q : beats) if (T >= q.at) b = q; if (!set) { set = true; gz = 0; g.s = savePose(Move::Stance); g.v.fill(0); posed = t; }
      s = savePose(b.what == Kick ? Move::KickL : b.what == Kneel ? Move::Kneel : Move::Stance); gz = toward(gz, b.z, 2.3 * maxd(0, t - posed)); const double d = clampd((b.z - gz) * 3, -1, 1); if (b.what != Kick && b.what != Kneel) { s[d > 0 ? spec::AL : spec::AR] += 0.10 * d; s[d > 0 ? spec::AR : spec::AL] -= 0.22 * d; s[spec::HR] -= 0.10 * d; }
      if (b.what == Glove) { set3(s, spec::HL, { 0.66, 1.16, 0.36 }); s[spec::CR] -= 0.10; } if (b.what == Blocker) { set3(s, spec::HRT, { -0.60, 1.00, 0.40 }); s[spec::CR] += 0.10; } pz = -gz;
      for (const Beat& q : beats) if (q.what == Glove || q.what == Blocker || q.what == Kick) {
        const Vec3 c = q.what == Glove ? Vec3{ 0.45, 1.10, -0.68 } : q.what == Blocker ? Vec3{ 0.52, 0.94, 0.66 } : Vec3{ 0.36, 0.14, -0.95 }; const double k = (T - q.at - 0.13) / 0.30; if (k <= -1.6 || k >= 2.2) continue; const Vec3 from{ GOALIE_X + 13, 0.03, q.what == Blocker ? -2.0 : 1.5 }, hit{ GOALIE_X + c.x, c.y, c.z };
        puck.reset(); if (k >= 0 && k < 1) puck = mix(from, hit, k); else if (k >= 1 && q.what != Glove) puck = hit + Vec3{ (k - 1) * 1.6, q.what == Kick ? 0.02 : -0.4 * (k - 1), (k - 1) * (q.what == Kick ? -3 : 3) }; if (puck) puck->y = maxd(0, puck->y);
      }
      g.head.yaw = h + (puck ? clampd(std::atan2(puck->x - GOALIE_X, puck->z - pz) - h, -0.6, 0.6) : 0); g.head.pitch = puck ? 0.10 : 0.02; look({ GOALIE_X + mix(5.6, 4.8, e), 1.15, mix(-2.4, -0.6, e) }, { GOALIE_X, 0.86, mix(-0.1, 0.05, e) }, 33); sharp(5.4);
    }
    P.men.push_back(keeper(g, GOALIE_X, pz, h, s)); if (puck) { P.puck.seen = true; P.puck.o = *puck; P.puck.ang = t * 20; P.puck.tilt = 0.1; }
  }
  if ((now == Out || now == Lap) && show.gate) { P.gate = 1; show.gate->smoke(P.air, t, 1, P.cam.p); }
}

/** The name of the place or the man, lower left; it slides in and fades. */
void Opening::words(Ui& ui) {
  Draw& d = ui.d; const double r = d.rem; d.text("text", "Any key: to the face-off", d.W * 0.97, d.H * 0.95, 1.05 * r, Colour(1, 1, 1, static_cast<float>(0.75 * sat(t - 0.6))), Align::Right);
  const double k = told / 4.2; if (k >= 1 || big.empty()) return; const double in = ease(k / 0.09), a = in * (1 - sat((k - 0.86) / 0.14)), x = d.W * 0.06 - 1.4 * r * (1 - in), low = d.H * 0.83, h1 = 3.3 * r, h2 = small_.empty() ? 0 : 1.95 * r, y = low - h1 - h2; const float al = static_cast<float>(a);
  const double w1 = fonts.width("bold", big, 2.5 * r) + 2 * r; d.rect(x, y, w1, h1, { 0.957f, 0.965f, 0.973f, al }); d.text("bold", big, x + r, y + h1 / 2, 2.5 * r, Colour::hex(0x0b131c, a));
  if (h2 > 0) { d.rect(x, y + h1, fonts.width("text", small_, 1.25 * r) + 2 * r, h2, Colour::hex(0x0a1119, 0.9 * a)); d.text("text", small_, x + r, y + h1 + h2 / 2, 1.25 * r, Colour::hex(0xe8edf2, a)); }
}

} // namespace fsh
