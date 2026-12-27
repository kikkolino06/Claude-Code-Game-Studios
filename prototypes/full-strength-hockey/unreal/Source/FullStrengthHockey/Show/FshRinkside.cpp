// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
#include "FshRinkside.h"
#include <algorithm>
#include <cstring>

namespace fsh {

int Solid::add(const Vec3& at, const Vec3& n, double u, double v, uint32_t rgb, double a) {
  p.push_back({ static_cast<float>(at.x), static_cast<float>(at.y), static_cast<float>(at.z), static_cast<float>(n.x), static_cast<float>(n.y), static_cast<float>(n.z), static_cast<float>(u), static_cast<float>(v),
    static_cast<uint8_t>(rgb >> 16), static_cast<uint8_t>(rgb >> 8), static_cast<uint8_t>(rgb), static_cast<uint8_t>(clampd(a, 0, 1) * 255 + 0.5) });
  return static_cast<int>(p.size()) - 1;
}

// ---- blade marks ------------------------------------------------------------------------------------------------
Marks::Marks(int width) : W(width), H(((static_cast<int>(width * kZ / kX) + kTile - 1) / kTile) * kTile), cols(W / kTile), rows(H / kTile) {
  for (int l = 0; l < kLevels; l++) levels[static_cast<size_t>(l)].assign(static_cast<size_t>((W >> l) * (H >> l)) * 2, 0);
  dirty.assign(static_cast<size_t>(cols * rows), 1);
}
void Marks::touch(int x0, int y0, int x1, int y1) {
  for (int y = std::max(0, y0 / kTile); y <= std::min(rows - 1, y1 / kTile); y++) for (int x = std::max(0, x0 / kTile); x <= std::min(cols - 1, x1 / kTile); x++) dirty[static_cast<size_t>(y * cols + x)] = 1;
}
void Marks::line(double ax, double az, double bx, double bz, double w, double cutK, double snowK, bool rough) {
  const double px = 2 * kX / W, hw = maxd(w, px * 1.7) / 2 / px, k = mind(1, w / (hw * px * 2) * 1.8), x0 = (ax + kX) / px, y0 = (az + kZ) / 2 / kZ * H, x1 = (bx + kX) / px, y1 = (bz + kZ) / 2 / kZ * H;
  const int L = std::max(0, static_cast<int>(mind(x0, x1) - hw - 1)), R = std::min(W - 1, static_cast<int>(maxd(x0, x1) + hw + 1)), T = std::max(0, static_cast<int>(mind(y0, y1) - hw - 1)), B = std::min(H - 1, static_cast<int>(maxd(y0, y1) + hw + 1));
  if (L > R || T > B) return;
  const double dx = x1 - x0, dy = y1 - y0, l2 = maxd(1e-6, dx * dx + dy * dy); std::vector<uint8_t>& im = levels[0];
  for (int y = T; y <= B; y++) for (int x = L; x <= R; x++) {
    const double u = ((x + 0.5 - x0) * dx + (y + 0.5 - y0) * dy) / l2; if (u < 0 || u > 1) continue;
    const double d = std::fabs((x + 0.5 - x0) * dy - (y + 0.5 - y0) * dx) / std::sqrt(l2) / hw; if (d >= 1) continue; double e = 1 - d;
    if (rough) { noise = noise * 1664525u + 1013904223u; e = smooth(0, 0.7, e) * (0.35 + 0.65 * ((noise >> 16) & 255) / 255.0); } else e = smooth(0, 0.6, e);
    uint8_t* q = &im[static_cast<size_t>(y * W + x) * 2]; q[0] = static_cast<uint8_t>(std::min(255.0, q[0] + cutK * k * e * 255)); q[1] = static_cast<uint8_t>(std::min(255.0, q[1] + snowK * k * e * 255));
  }
  touch(L, T, R, B);
}
void Marks::fresh(double k) {
  std::fill(levels[0].begin(), levels[0].end(), static_cast<uint8_t>(0)); std::fill(dirty.begin(), dirty.end(), static_cast<uint8_t>(1)); last.clear(); Random r(4177);
  for (int i = 0; i < 620 * k; i++) {
    double x = r.range(-29, 29), z = r.range(-12, 12), a = r.range(0, 6.28); const double b0 = r.range(-0.35, 0.35), b = b0 * (r.next() < 0.3 ? 2.2 : 1); const int n = 5 + static_cast<int>(r.next() * 16); const double c = r.range(0.10, 0.42);
    for (int j = 0; j < n; j++) { const double nx = x + std::sin(a) * 0.6, nz = z + std::cos(a) * 0.6; if (rink::boards(nx, nz).d < 0.3) break; line(x, z, nx, nz, 0.012, c * std::sin(kPi * (j + 1) / (n + 1)), 0); x = nx; z = nz; a += b * 0.6; }
  }
  for (const double s : { -1.0, 1.0 }) for (int i = 0; i < 90 * k; i++) { const double x = s * (rink::GOAL - r.range(0.1, 1.9)), z = r.range(-1.6, 1.6), a = r.range(-0.6, 0.6); line(x, z, x + std::sin(a) * 0.3, z + std::cos(a) * 0.5, 0.03, 0.25, 0.10, true); }
  for (const rink::Spot& d : rink::DOTS) for (int i = 0; i < 14 * k; i++) { const double a = r.range(0, 6.28), q = r.range(0.3, 1.2); line(d.x + std::sin(a) * q, d.z + std::cos(a) * q, d.x + std::sin(a + 0.5) * q, d.z + std::cos(a + 0.5) * q, 0.014, 0.4, 0.05); }
}
void Marks::blade(int id, double x, double z, bool on, double side, double k) {
  const auto f = last.find(id); if (!on) { if (f != last.end()) last.erase(f); return; }
  if (f == last.end()) { last[id] = { x, z }; return; }
  rink::Spot& p = f->second; const double d = hyp(x - p.x, z - p.z); if (d > 2) { p = { x, z }; return; } if (d < 0.10) return;
  if (side > 0.25) line(p.x, p.z, x, z, 0.07 + 0.22 * side, 0.26 * k, 0.55 * k * side, true); else line(p.x, p.z, x, z, 0.015, 0.50 * k, 0.03);
  p = { x, z };
}
void Marks::cut(const Film& film, double dt) {
  age += dt; // every five seconds each square loses one step out of 255, a row of squares at a time
  while (age > 5.0 / rows) { age -= 5.0 / rows; const int row = fading++ % rows; uint8_t* q = &levels[0][static_cast<size_t>(row * kTile * W) * 2]; for (size_t i = 0; i < static_cast<size_t>(kTile * W) * 2; i++) q[i] = static_cast<uint8_t>(q[i] - (q[i] > 0)); for (int c = 0; c < cols; c++) dirty[static_cast<size_t>(row * cols + c)] = 1; }
  const Take& f = film.now(); if (film.length() < 2 || film.last().cut != f.cut) { last.clear(); return; }
  for (int i = 0; i < f.n; i++) {
    const Take::Man& m = f.men[static_cast<size_t>(i)]; const auto& d = m.data; const double h = d[film::H], c = std::cos(h), s = std::sin(h); const Person* p = m.who; if (!p) continue;
    const Skater* sk = p->goalie ? nullptr : static_cast<const Skater*>(p); const double sp = hyp(p->vx, p->vz); const bool down = sk && sk->down && sk->down->k > 0.3;
    for (int q = 0; q < 2; q++) {
      const size_t a = static_cast<size_t>(int{ film::SPEC } + int{ q ? spec::AR : spec::AL }); const double y = d[a + 1], bx = d[a], bz = d[a + 2], blow = h + d[static_cast<size_t>(int{ film::SPEC } + int{ q ? spec::FR : spec::FL })];
      const double x = d[film::X] + c * bx + s * bz, z = d[film::Z] - s * bx + c * bz, off = sp > 0.8 ? std::fabs(std::sin(std::atan2(p->vx, p->vz) - blow)) : 0; // a blade across the motion scrapes
      const bool stop = sk && std::fabs(sk->stop) > 0.3; blade(m.key * 2 + q, x, z, !down && y < 0.215, stop ? off : off > 0.75 ? (off - 0.6) * 0.8 : 0, 0.75 + (sk ? 0.35 * std::fabs(sk->cross) + 0.3 * sk->drive : 0));
    }
  }
}
void Marks::shrink(int tx, int ty) {
  for (int l = 1; l < kLevels; l++) {
    const std::vector<uint8_t>& a = levels[static_cast<size_t>(l - 1)]; std::vector<uint8_t>& b = levels[static_cast<size_t>(l)]; const size_t wa = static_cast<size_t>(W >> (l - 1)), wb = static_cast<size_t>(W >> l); const size_t n = static_cast<size_t>(kTile >> l), x0 = static_cast<size_t>(tx) * n, y0 = static_cast<size_t>(ty) * n;
    for (size_t y = y0; y < y0 + n; y++) for (size_t x = x0; x < x0 + n; x++) for (size_t c = 0; c < 2; c++) { const size_t q = (y * 2 * wa + x * 2) * 2 + c; b[(y * wb + x) * 2 + c] = static_cast<uint8_t>((a[q] + a[q + 2] + a[q + wa * 2] + a[q + wa * 2 + 2] + 2) >> 2); }
  }
}
std::vector<Marks::Square> Marks::changed() {
  std::vector<Square> out;
  for (int y = 0; y < rows; y++) for (int x = 0; x < cols; x++) if (dirty[static_cast<size_t>(y * cols + x)]) {
    int e = x; while (e < cols && dirty[static_cast<size_t>(y * cols + e)]) { dirty[static_cast<size_t>(y * cols + e)] = 0; shrink(e, y); e++; }
    for (int l = 0; l < kLevels; l++) out.push_back({ l, (x * kTile) >> l, (y * kTile) >> l, ((e - x) * kTile) >> l, kTile >> l }); x = e;
  }
  return out;
}

// ---- snow, chips, paper ----------------------------------------------------------------------------------------
void Spray::add(const Vec3& p, const Vec3& v, double life, double size, Kind kind, uint32_t rgb) { Bit& b = bits[next]; next = (next + 1) % bits.size(); b.p = p; b.v = v; b.age = 0; b.life = life; b.size = size; b.kind = kind; b.rgb = rgb; }
void Spray::snow(double x, double z, double dx, double dz, double k) {
  const int n = static_cast<int>(std::floor(3 + 12 * k + rand.next() * 0.9 + 0.5));
  for (int i = 0; i < n; i++) {
    const double s = rand.range(0.5, 1) * (1.2 + 5.2 * k), sp = rand.range(-0.45, 0.45), ox = rand.range(-0.08, 0.08), oz = rand.range(-0.08, 0.08), up = rand.range(0.4, 2.7) * (0.4 + 0.8 * k), life = rand.range(0.22, 0.60);
    add({ x + ox, 0.02, z + oz }, { (dx * std::cos(sp) - dz * std::sin(sp)) * s, up, (dz * std::cos(sp) + dx * std::sin(sp)) * s }, life, rand.range(0.05, 0.13) * (0.7 + 0.8 * k), Snow, 0xeff5fa);
  }
}
void Spray::chips(double x, double y, double z, int n, double s, uint32_t rgb) {
  for (int i = 0; i < n; i++) { const double vx = rand.range(-1, 1) * s, vy = rand.range(0.1, 1) * s, vz = rand.range(-1, 1) * s, life = rand.range(0.25, 0.6); add({ x, y, z }, { vx, vy, vz }, life, rand.range(0.008, 0.022), Chip, rgb); }
}
void Spray::confetti(const std::vector<uint32_t>& colours, int n) {
  for (int i = 0; i < n && !colours.empty(); i++) { const double x = rand.range(-22, 22), y = rand.range(9, 17), z = rand.range(-11, 11), vx = rand.range(-0.4, 0.4), vz = rand.range(-0.4, 0.4), life = rand.range(9, 16); add({ x, y, z }, { vx, -0.6, vz }, life, rand.range(0.05, 0.09), Paper, colours[static_cast<size_t>(i) % colours.size()]); }
}
void Spray::update(double dt) {
  live = 0;
  for (Bit& b : bits) {
    if (b.age >= b.life) continue; b.age += dt; live++; const double drag = b.kind == Snow ? 3.2 : b.kind == Chip ? 0.4 : 1.6;
    b.v.x -= b.v.x * drag * dt; b.v.z -= b.v.z * drag * dt; b.v.y += (b.kind == Snow ? -5.5 : b.kind == Chip ? -9.8 : -0.9 - b.v.y * 1.2) * dt;
    b.p.x += b.v.x * dt; b.p.y = maxd(0.01, b.p.y + b.v.y * dt); b.p.z += b.v.z * dt; if (b.p.y <= 0.011 && b.kind != Paper) { b.v.x *= 0.8; b.v.z *= 0.8; b.v.y = 0; }
  }
}
void Spray::draw(Solid& out, const Vec3& eye, const Vec3& look) const {
  const Vec3 f = unit(look - eye), rt = unit(cross(f, { 0, 1, 0 })), u = cross(rt, f);
  for (size_t i = 0; i < bits.size(); i++) {
    const Bit& b = bits[i]; if (b.age >= b.life) continue; const double t = b.age / b.life; double w = b.size * (b.kind == Snow ? 1 + 2.6 * t : 1), h = w; Vec3 ax = rt, ay = u;
    if (b.kind != Paper) { const double vx = dot(b.v, rt), vy = dot(b.v, u), l = hyp(vx, vy); if (l > 0.3) { ax = rt * (vx / l) + u * (vy / l); ay = u * (vx / l) - rt * (vy / l); w *= 1 + mind(l, 9) * 0.10; } }
    else { const double a = b.age * 7 + b.p.x * 9; w *= std::cos(a); h *= std::cos(a * 1.3 + 1); }
    const double k = b.kind == Snow ? 0.34 * (1 - t) * smooth(0, 0.06, t) : 1 - smooth(0.8, 1, t), q = b.kind == Paper ? 0 : 1; if (k < 0.004) continue; const Vec3 n = f * -1.0;
    const int at = out.add(b.p - ax * (w / 2) - ay * (h / 2), n, -q, -q, b.rgb, k); out.add(b.p + ax * (w / 2) - ay * (h / 2), n, q, -q, b.rgb, k); out.add(b.p + ax * (w / 2) + ay * (h / 2), n, q, q, b.rgb, k); out.add(b.p - ax * (w / 2) + ay * (h / 2), n, -q, q, b.rgb, k); out.quad(at, at + 1, at + 2, at + 3);
  }
}

// ---- marks for the person at the controls ------------------------------------------------------------------------
namespace {
const Vec3 kUp{ 0, 1, 0 };
uint32_t shade(uint32_t a, uint32_t b, double t) { const auto c = [&](int s) { return static_cast<uint32_t>(((a >> s) & 255) + (static_cast<double>((b >> s) & 255) - ((a >> s) & 255)) * t + 0.5) << s; }; return c(16) | c(8) | c(0); }
/** A flat ring with soft edges. paint(angle) gives a colour and how strong it is; angle 0 points along +z. */
template <class Paint> void flatRing(Solid& out, double x, double z, double y, double in, double wide, double soft, int parts, Paint paint) {
  const double r[4] = { in - soft, in + soft, wide - soft, wide + soft };
  for (int i = 0; i <= parts; i++) {
    const double a = kTau * i / parts, s = std::sin(a), c = std::cos(a); uint32_t rgb; double k; paint(a, rgb, k);
    for (int j = 0; j < 4; j++) out.add({ x + s * r[j], y, z + c * r[j] }, kUp, 0, 0, rgb, j == 0 || j == 3 ? 0 : k);
    if (i) { const int q = static_cast<int>(out.p.size()) - 8; for (int j = 0; j < 3; j++) out.quad(q + j, q + j + 1, q + j + 5, q + j + 4); }
  }
}
}
void Guides::draw(Solid& out, const Match& W, const std::map<int, const Figure*>& men, const std::vector<uint32_t>& colours, double dt, bool inHelmet) {
  t += dt; const auto find = [&](int key) -> const Figure* { const auto f = men.find(key); return f == men.end() ? nullptr : f->second; };
  const auto spot = [&](const Figure* q, uint32_t rgb, bool dash, double k) {
    if (!q) return; const double size = 0.95; flatRing(out, q->x, q->z, 0.007, 0.72 * size, 0.86 * size, 0.012, dash ? 144 : 48, [&](double a, uint32_t& c, double& s) { c = rgb; s = k * 0.92 * (!dash || std::sin(a * 6 + t * 3) > 0 ? 1 : 0); });
    const int m = out.add({ q->x, 0.007, q->z }, kUp, 0, 0, rgb, 0.16 * k); for (int i = 0; i <= 32; i++) { const double a = kTau * i / 32; const int e = out.add({ q->x + std::sin(a) * 0.8 * size, 0.007, q->z + std::cos(a) * 0.8 * size }, kUp, 0, 0, rgb, 0); if (i) out.tri(m, e - 1, e); }
  };
  for (size_t n = 0; n < W.users.size(); n++) {
    const User& u = W.users[n]; const Skater* p = u.p; const Figure* q = p ? find(p->key) : nullptr; if (!q || u.automatic) continue; const uint32_t col = colours[n]; const double x = q->x, z = q->z;
    const double yaw = std::atan2(q->bones.f[kHead].z.x, q->bones.f[kHead].z.z); double danger = 0; if (W.phase == Phase::Play) for (const Threat& m : u.marks) if (m.t < 1.1 && !m.seen) { danger = sat(1.3 - m.t); break; }
    if (!inHelmet) {
      // the wedge: bright where he sees sharply, faint out to the corner of his eye
      const double sharp = tune.focusAngle * kDeg, wide = mind(3.1, tune.seeAngle * kDeg), far0 = 6.4, strength = tune.sightCone * (u.in.look ? 1.5 : 1); const double rs[] = { 0.75, 1.1, 2.24, 3.3, 4.5, 5.6, far0 }; const uint32_t light = shade(col, 0xffffff, 0.35); constexpr int parts = 60, bands = 7;
      for (int i = 0; i <= parts; i++) {
        const double d = (i * 2.0 / parts - 1) * mind(kPi, wide + 0.06), a = yaw + d, w = 0.55 * (1 - smooth(sharp - 0.05, sharp + 0.05, std::fabs(d))) + 0.45 * (1 - smooth(wide - 0.12, wide + 0.06, std::fabs(d)));
        for (int j = 0; j < bands; j++) { const double r = rs[j], fall = smooth(0.75, 1.1, r) * (1 - smooth(far0 * 0.35, far0, r)); out.add({ x + std::sin(a) * r, 0.006, z + std::cos(a) * r }, kUp, 0, 0, light, w * fall * strength * 0.38); }
        if (i) { const int b = static_cast<int>(out.p.size()) - bands * 2; for (int j = 0; j + 1 < bands; j++) out.quad(b + j, b + j + 1, b + j + bands + 1, b + j + bands); }
      }
      // the ring shows how much his legs have left, and flares when somebody he has not seen comes near; its tip points where he faces
      const double legs = kPi * sat(p->legs), flare = danger * (0.5 + 0.5 * std::sin(t * 18));
      flatRing(out, x, z, 0.008, 0.62, 0.71, 0.012, 96, [&](double a, uint32_t& c, double& s) { c = shade(std::fabs(wrap(a - q->h - kPi)) <= legs ? col : shade(0, col, 0.35), 0xff1f0f, flare); s = 0.95; });
      const auto tip = [&](double a, double r) { return out.add({ x + std::sin(q->h + a) * r, 0.0085, z + std::cos(q->h + a) * r }, kUp, 0, 0, shade(col, 0xff1f0f, flare), 0.95); }; const int e = tip(-0.21, 0.72); tip(0, 0.93); tip(0.21, 0.72); out.tri(e, e + 1, e + 2);
    }
    if (W.phase != Phase::Play) continue; int shown = 0;
    for (const Threat& m : u.marks) { if (++shown > 4) break; if (m.seen && m.t < 2.2) spot(find(m.q->key), 0xff4a33, true, sat((2.4 - m.t) * 0.8)); }
    if (W.puck.owner == p && u.mate) { const bool fresh = lastSaw(*p, *u.mate, W) < 0.8; spot(find(u.mate->key), fresh ? 0xffffff : 0x9aa7b4, !fresh, 0.8); }
  }
}
void puckHalo(Solid& out, const Vec3& b, const Vec3& eye, double fov) {
  const double away = sat((len(eye - Vec3{ b.x, 0, b.z }) - 9) / 14) * sat((60 - fov) / 20 + 0.3); if (away < 0.02) return; const double r = 0.16 + 0.10 * away + b.y * 0.12, k = 0.55 * away / (1 + b.y * 1.5);
  const int m = out.add({ b.x, 0.004, b.z }, kUp, 0, 0, 0x0a1622, k); for (int i = 0; i <= 24; i++) { const double s = std::sin(kTau * i / 24), c = std::cos(kTau * i / 24); out.add({ b.x + s * r * 0.4, 0.004, b.z + c * r * 0.4 }, kUp, 0, 0, 0x0a1622, k * 0.72); const int e = out.add({ b.x + s * r, 0.004, b.z + c * r }, kUp, 0, 0, 0x0a1622, 0); if (i) { out.tri(m, e - 3, e - 1); out.quad(e - 3, e - 2, e, e - 1); } }
}

// ---- nets ------------------------------------------------------------------------------------------------------------
namespace {
constexpr double NW = rink::POST + rink::POST_R, NT = rink::BAR + rink::POST_R, ND = rink::NET_D, NB = rink::NET_BACK, NR = rink::NET_TOP;
/** A pipe through some points; corners are rounded a little. */
void pipe(Solid& out, const std::vector<Vec3>& pts, double r, double side) {
  std::vector<Vec3> way; const size_t n = pts.size();
  for (size_t i = 0; i + 1 < n; i++) { const Vec3 &b = pts[i], &c = pts[i + 1]; const Vec3 a = i ? pts[i - 1] : b, d = i + 2 < n ? pts[i + 2] : c; for (int k = 0; k < 5; k++) { const double t = k / 5.0, t2 = t * t, t3 = t2 * t; const Vec3 m0 = (c - a) * 0.12, m1 = (d - b) * 0.12; way.push_back(b * (2 * t3 - 3 * t2 + 1) + m0 * (t3 - 2 * t2 + t) + c * (3 * t2 - 2 * t3) + m1 * (t3 - t2)); } }
  way.push_back(pts.back()); constexpr int parts = 12;
  for (size_t i = 0; i < way.size(); i++) {
    const Frame f = frameAlong(way[std::min(i + 1, way.size() - 1)] - way[i ? i - 1 : 0], { 0.31, 0.17, 0.93 });
    for (int k = 0; k <= parts; k++) { const double a = kTau * k / parts; Vec3 nrm = f.x * std::cos(a) + f.z * std::sin(a), q = way[i] + nrm * r; q.x *= side; nrm.x *= side; out.add(q, nrm, static_cast<double>(k) / parts, static_cast<double>(i)); }
    if (i) { const int e = static_cast<int>(out.p.size()) - (parts + 1) * 2; for (int k = 0; k < parts; k++) { if (side > 0) out.quad(e + k, e + k + parts + 1, e + k + parts + 2, e + k + 1); else out.quad(e + k, e + k + 1, e + k + parts + 2, e + k + parts + 1); } }
  }
}
void wall(double t, double out[4]) { // across the back: bottom x and z, top x and z
  const double a = t * 3; if (a > 1 && a < 2) { const double e = 1 - 2 * (a - 1); out[0] = ND; out[1] = NB * e; out[2] = NR; out[3] = (NB - 0.03) * e; return; }
  const double b = a <= 1 ? a : 3 - a, s = a <= 1 ? 1 : -1, e = ease(b); out[0] = b * ND; out[1] = s * mix(NW, NB, e); out[2] = b * NR; out[3] = s * mix(NW - 0.04, NB - 0.03, e);
}
}
void GoalNet::frame(Solid& red, Solid& white) const {
  pipe(red, { { 0, 0, -NW }, { 0, 0.5, -NW }, { 0, NT - 0.05, -NW }, { 0, NT, -NW + 0.05 }, { 0, NT, 0 }, { 0, NT, NW - 0.05 }, { 0, NT - 0.05, NW }, { 0, 0.5, NW }, { 0, 0, NW } }, rink::POST_R, side);
  pipe(white, { { 0, 0.03, -NW }, { 0.5, 0.03, -NW + 0.02 }, { ND - 0.12, 0.03, -NB - 0.02 }, { ND, 0.03, -NB + 0.18 }, { ND, 0.03, 0 }, { ND, 0.03, NB - 0.18 }, { ND - 0.12, 0.03, NB + 0.02 }, { 0.5, 0.03, NW - 0.02 }, { 0, 0.03, NW } }, 0.026, side);
  pipe(white, { { 0, NT, -NW + 0.06 }, { NR - 0.10, NT, -NB + 0.08 }, { NR, NT, -NB + 0.25 }, { NR, NT, 0 }, { NR, NT, NB - 0.25 }, { NR - 0.10, NT, NB - 0.08 }, { 0, NT, NW - 0.06 } }, 0.020, side);
  pipe(white, { { ND, 0.03, 0 }, { ND - 0.05, 0.4, 0 }, { NR + 0.12, NT - 0.14, 0 }, { NR, NT, 0 } }, 0.020, side);
  const auto face = [&](Vec3 a, Vec3 b, Vec3 c, Vec3 d) { Vec3 n = unit(cross(b - a, c - a)); for (Vec3* v : { &a, &b, &c, &d, &n }) v->x *= side; const int e = white.add(a, n, 0, 0); white.add(b, n, 1, 0); white.add(c, n, 1, 1); white.add(d, n, 0, 1); if (side > 0) white.quad(e, e + 1, e + 2, e + 3); else white.quad(e, e + 3, e + 2, e + 1); };
  const double x0 = ND - 0.075, x1 = ND - 0.025, y0 = 0.02, y1 = 0.18, z0 = -0.6, z1 = 0.6; // the pad along the foot of the back
  face({ x0, y0, z0 }, { x0, y0, z1 }, { x0, y1, z1 }, { x0, y1, z0 }); face({ x1, y0, z1 }, { x1, y0, z0 }, { x1, y1, z0 }, { x1, y1, z1 }); face({ x0, y1, z0 }, { x0, y1, z1 }, { x1, y1, z1 }, { x1, y1, z0 }); face({ x1, y0, z0 }, { x0, y0, z0 }, { x0, y1, z0 }, { x1, y1, z0 }); face({ x0, y0, z1 }, { x1, y0, z1 }, { x1, y1, z1 }, { x0, y1, z1 });
}
void GoalNet::cords(Solid& out) const {
  const auto put = [&](Vec3 q, double u, double v) { const Vec3 d = q - hit; const double k = amp * std::exp(-dot(d, d) * 9); q.x = (q.x + k) * side; q.y += k * 0.1; out.add(q, { side, 0, 0 }, u, v); };
  const auto sheet = [&](int nu, int nv, double su, double sv, auto at) {
    const int first = static_cast<int>(out.p.size()); for (int j = 0; j <= nv; j++) for (int i = 0; i <= nu; i++) put(at(static_cast<double>(i) / nu, static_cast<double>(j) / nv), static_cast<double>(i) / nu * su, static_cast<double>(j) / nv * sv);
    for (int j = 1; j <= nv; j++) for (int i = 1; i <= nu; i++) { const int k = first + j * (nu + 1) + i; out.quad(k - nu - 2, k - nu - 1, k, k - 1); }
    for (int j = 0; j <= nv; j++) for (int i = 0; i <= nu; i++) { // which way the sheet faces
      const auto g = [&](int a, int b) { const Point& q = out.p[static_cast<size_t>(first + std::clamp(b, 0, nv) * (nu + 1) + std::clamp(a, 0, nu))]; return Vec3{ q.x, q.y, q.z }; }; const Vec3 n = unit(cross(g(i + 1, j) - g(i - 1, j), g(i, j + 1) - g(i, j - 1))); Point& q = out.p[static_cast<size_t>(first + j * (nu + 1) + i)]; q.nx = static_cast<float>(n.x); q.ny = static_cast<float>(n.y); q.nz = static_cast<float>(n.z);
    }
  };
  sheet(48, 10, 4.1 / 0.32, 1.3 / 0.32, [](double a, double b) { double w[4]; wall(a, w); const double e = std::pow(b, 1.15); return Vec3{ mix(w[0], w[2], e), 0.03 + b * (NT - 0.04), mix(w[1], w[3], e) }; });
  sheet(10, 5, 1.8 / 0.32, 0.56 / 0.32, [](double a, double b) { return Vec3{ b * NR, NT - 0.02 * std::sin(b * 3.14), mix(-NW + 0.05, NW - 0.05, a) * (1 - 0.16 * b) }; });
}
void GoalNet::bottle(Solid& body, Solid& cap) const {
  const auto round = [](Solid& out, double r0, double r1, double y0, double y1) {
    constexpr int parts = 14; const double lean = (r0 - r1) / (y1 - y0); for (int i = 0; i <= parts; i++) { const double a = kTau * i / parts, s = std::sin(a), c = std::cos(a); const Vec3 n = unit({ s, lean, c }); out.add({ s * r0, y0, c * r0 }, n, static_cast<double>(i) / parts, 0); const int e = out.add({ s * r1, y1, c * r1 }, n, static_cast<double>(i) / parts, 1); if (i) out.quad(e - 3, e - 1, e, e - 2); }
    const int m = out.add({ 0, y1, 0 }, kUp, 0.5, 0.5); for (int i = 0; i <= parts; i++) { const double a = kTau * i / parts; const int e = out.add({ std::sin(a) * r1, y1, std::cos(a) * r1 }, kUp, 0, 0); if (i) out.tri(m, e - 1, e); }
  };
  round(body, 0.036, 0.036, 0, 0.17); round(cap, 0.037, 0.014, 0.17, 0.22);
}
void GoalNet::strike(double x, double y, double z, double k) { hit = { clampd((x - side * rink::GOAL) * side, 0, 1.1), y, z }; amp = 0; speed = 3.4 * k; if (y > 0.95 && k > 0.6 && std::fabs(z - side * 0.42) < 0.25) pop = 0.9; }
void GoalNet::update(double dt) { speed += (-amp * 320 - speed * 9) * dt; amp += speed * dt; if (pop > 0) pop = maxd(0, pop - dt); }
Placed GoalNet::bottlePlace() const {
  Placed b; b.o = { 0.30 * side, NT + 0.02, side * 0.42 }; if (pop > 0) { const double t = 0.9 - pop; b.o.y = maxd(0.03, rink::BAR + 0.05 + 2.2 * t - 4.9 * t * t); b.o.x = (0.30 + t * 0.9) * side; b.f = rotZ(-t * 9 * side); } return b;
}

} // namespace fsh
