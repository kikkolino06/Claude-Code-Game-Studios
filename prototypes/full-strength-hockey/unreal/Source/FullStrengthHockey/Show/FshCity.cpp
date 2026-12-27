// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
#include "FshCity.h"

namespace fsh {

namespace {
constexpr double HALF_PI = kPi / 2;
double lower(double x) { return std::floor(x); }
/** Half way round and back: a rounded box seen from above. */
P2 rounded(double a) { const auto e = [](double v) { return std::copysign(std::pow(std::fabs(v), 0.74), v); }; return { e(std::cos(a)), e(std::sin(a)) }; }
double linear(uint32_t v) { return std::pow((v & 255) / 255.0, 2.2); }
/** A colour from three linear numbers; what is over 1 goes into the brightness. */
uint32_t packed(const Vec3& c, double& bright) {
  bright = maxd(1, maxd(c.x, maxd(c.y, c.z))); const auto b = [&](double v) { return static_cast<uint32_t>(std::lround(255 * std::pow(sat(v / bright), 1 / 2.2))); }; return b(c.x) << 16 | b(c.y) << 8 | b(c.z);
}
Vec3 light(uint32_t rgb) { return { linear(rgb >> 16), linear(rgb >> 8), linear(rgb) }; }
int point(Solid& s, const Vec3& p, const Vec3& n, double u, double v, const std::array<float, 4>& more, uint32_t rgb = 0xffffff) { s.more.push_back(more); return s.add(p, n, u, v, rgb); }
std::array<float, 4> four(double a = 0, double b = 0, double c = 0, double d = 0) { return { static_cast<float>(a), static_cast<float>(b), static_cast<float>(c), static_cast<float>(d) }; }
/** The faces of a box, without its foot unless asked for. */
void box(Solid& s, const Vec3& mid, const Vec3& half, bool foot, double u, double v, const std::array<float, 4>& more) {
  const Vec3 way[6] = { { 1, 0, 0 }, { -1, 0, 0 }, { 0, 0, 1 }, { 0, 0, -1 }, { 0, 1, 0 }, { 0, -1, 0 } };
  for (int f = 0; f < (foot ? 6 : 5); f++) {
    const Vec3 &n = way[f], up = f < 4 ? Vec3{ 0, 1, 0 } : Vec3{ 0, 0, 1 }, side = cross(up, n); int e[4];
    for (int k = 0; k < 4; k++) { const double a = k == 1 || k == 2 ? 1 : -1, b = k > 1 ? 1 : -1; const Vec3 q = n + side * a + up * b; e[k] = point(s, { mid.x + q.x * half.x, mid.y + q.y * half.y, mid.z + q.z * half.z }, n, u, v, more); }
    s.quad(e[0], e[1], e[2], e[3]);
  }
}
/** A band round the building: profile (metres out from the wall line, height). u runs along it in metres
 *  (split in a whole and a rest, so that the graphics card keeps it exact), v goes 0..1 up the profile. */
void drum(Solid& s, const std::vector<P2>& profile, double total = 0, int parts = 160) {
  std::vector<double> run{ 0 }; std::vector<P2> at; for (int i = 0; i <= parts; i++) { const P2 q = rounded(kTau * i / parts); at.push_back({ q.x * City::kLong, q.y * City::kDeep }); if (i) run.push_back(run.back() + hyp(at.back().x - at[at.size() - 2].x, at.back().y - at[at.size() - 2].y)); }
  const double k = total > 0 ? total / run.back() : 1; const size_t n = profile.size();
  const auto spot = [&](int i, size_t j) { const P2 &q = at[static_cast<size_t>(i)], &o = profile[j]; return Vec3{ q.x * (1 + o.x / City::kLong), o.y, q.y * (1 + o.x / City::kDeep) }; };
  const auto normal = [&](int i, size_t j) { const int a = (i + parts - 1) % parts, b = (i + 1) % parts; const size_t c = j ? j - 1 : 0, d = std::min(j + 1, n - 1); return unit(cross(spot(i % parts, d) - spot(i % parts, c), spot(b, j) - spot(a, j))); };
  for (int i = 0; i < parts; i++) for (size_t j = 0; j + 1 < n; j++) {
    const double base = lower(run[static_cast<size_t>(i)] * k), h = 1.0 / static_cast<double>(n - 1); const auto more = four(base); int e[4];
    for (int c = 0; c < 4; c++) { const int x = i + (c == 1 || c == 2); const size_t y = j + (c > 1); e[c] = point(s, spot(x, y), normal(x, y), run[static_cast<size_t>(x)] * k - base, static_cast<double>(y) * h, more); }
    s.quad(e[0], e[1], e[2], e[3]);
  }
}
/** A tube with straight or slanting sides round the y axis. */
void tube(Solid& s, const Vec3& foot, double r0, double r1, double high, int parts, double flat, const std::function<void(Solid&, const Vec3&, const Vec3&)>& put) {
  const int first = static_cast<int>(s.p.size());
  for (int i = 0; i <= parts; i++) for (int j = 0; j < 2; j++) { const double a = kTau * i / parts, r = j ? r1 : r0; const Vec3 n = unit({ std::sin(a) / 1.0, (r0 - r1) / high, std::cos(a) / flat }); put(s, foot + Vec3{ std::sin(a) * r, j * high, std::cos(a) * r * flat }, n); }
  for (int i = 0; i < parts; i++) { const int e = first + i * 2; s.quad(e, e + 2, e + 3, e + 1); }
  const int top = static_cast<int>(s.p.size()); put(s, foot + Vec3{ 0, high, 0 }, { 0, 1, 0 }); for (int i = 0; i <= parts; i++) { const double a = kTau * i / parts; put(s, foot + Vec3{ std::sin(a) * r1, high, std::cos(a) * r1 * flat }, { 0, 1, 0 }); } for (int i = 0; i < parts; i++) s.tri(top, top + 1 + i, top + 2 + i);
}
void ball(Solid& s, const Vec3& mid, const Vec3& half, int across, int up, const std::function<void(Solid&, const Vec3&, const Vec3&)>& put) {
  const int first = static_cast<int>(s.p.size());
  for (int j = 0; j <= up; j++) for (int i = 0; i <= across; i++) { const double a = kTau * i / across, b = kPi * j / up - HALF_PI; const Vec3 d{ std::sin(a) * std::cos(b), std::sin(b), std::cos(a) * std::cos(b) }; put(s, mid + Vec3{ d.x * half.x, d.y * half.y, d.z * half.z }, unit({ d.x / half.x, d.y / half.y, d.z / half.z })); }
  for (int j = 0; j < up; j++) for (int i = 0; i < across; i++) { const int e = first + j * (across + 1) + i; s.quad(e, e + 1, e + across + 2, e + across + 1); }
}
}

City::City(const Club& home, const std::string& name, double seed) {
  const Kit& k = home.home; const bool up = lum(k.trim) > lum(k.base); dark = up ? k.base : k.trim; bright = up ? k.trim : k.base; if (lum(bright) < 0.12) bright = k.edge;
  Random r(seed);
  { Solid& s = piece(CityPart::Sky); constexpr int A = 48, B = 28; for (int j = 0; j <= B; j++) for (int i = 0; i <= A; i++) { const double a = kTau * i / A, b = kPi * j / B - HALF_PI; const Vec3 d{ std::sin(a) * std::cos(b), std::sin(b), std::cos(a) * std::cos(b) }; point(s, d * 2050, d * -1, 0, 0, four()); } for (int j = 0; j < B; j++) for (int i = 0; i < A; i++) { const int e = j * (A + 1) + i; s.quad(e, e + A + 1, e + A + 2, e + 1); } }
  { Solid& s = piece(CityPart::Ground); constexpr int N = 12; constexpr double W = 2100; for (int j = 0; j <= N; j++) for (int i = 0; i <= N; i++) point(s, { (i * 2.0 / N - 1) * W, 0, (j * 2.0 / N - 1) * W }, { 0, 1, 0 }, 0, 0, four()); for (int j = 0; j < N; j++) for (int i = 0; i < N; i++) { const int e = j * (N + 1) + i; s.quad(e, e + N + 1, e + N + 2, e + 1); } }
  towers(r); arena(home, name); square(r);
  for (int i = 0; i < 1500; i++) { const double x = r.next(), y = r.next(), z = r.next(); flakes.push_back({ x, y, z }); }
}

/** Blocks of buildings. Each knows a number of its own; the material makes walls, windows and lights of it. */
void City::towers(Random& r) {
  Solid& s = piece(CityPart::Towers); constexpr int N = 15; constexpr double S = (kBlock - kRoad) / 2;
  const auto add = [&](double x, double z, double w, double d, double y0, double h, double own) { const double id = own < 0 ? own : std::round(own * 16) / 16; box(s, { x, y0 + h / 2, z }, { w, h / 2, d }, false, id, x * 0.01 - lower(x * 0.01), four(h, y0)); };
  for (int i = -N; i <= N; i++) for (int j = -N; j <= N; j++) {
    if (std::abs(i) <= 1 && std::abs(j) <= 1) continue; const double X = i * kBlock, Z = j * kBlock; if (Z > 5.4 * kBlock || (std::abs(i) <= 1 && j == 2)) continue; // the square with the arena, and the water
    const bool front = std::abs(i) <= 2 && j > 1; const double away = hyp(i, j), a = hyp(i + 3.5, j + 5.5) / 4.2, core = std::exp(-a * a), low = std::exp(-(away / 3) * (away / 3)); // the high towers stand behind the arena
    const int k = r.next() < 0.16 + core * 0.25 ? 1 : r.next() < 0.5 ? 2 : 4; if (r.next() < 0.05 && core < 0.3) continue; // a park here and there
    for (int q = 0; q < k; q++) {
      const double cx = k == 1 ? 0 : (q % 2 ? 1 : -1) * S * 0.52, cz = k == 4 ? (q > 1 ? 1 : -1) * S * 0.52 : 0, w = S * (k == 1 ? r.range(0.55, 0.85) : r.range(0.36, 0.47)), d = S * (k == 4 ? r.range(0.36, 0.47) : r.range(0.55, 0.92)), own = r.next() * 100;
      const double h0 = r.next() * 26, h1 = r.next() * 190, h2 = r.next() < 0.06 ? 70 : 0, h = (14 + h0 + core * (60 + h1) + h2) * (1 - low * 0.45) * (front ? 0.42 : 1), x = X + cx, z = Z + cz;
      if (h > 90 && r.next() < 0.75) {
        const double b = h * r.range(0.45, 0.7), t = r.range(0.62, 0.8); add(x, z, w, d, 0, b, own); add(x, z, w * t, d * t, b, h - b, own + 0.3); if (r.next() < 0.5) add(x, z, w * t * 0.45, d * t * 0.45, h, h * 0.14, own + 0.6);
        const double mast = 24 + r.next() * 20; add(x, z, 0.7, 0.7, h, mast, -1);
      } else add(x, z, w, d, 0, h, own);
      if (h < 90 && r.next() < 0.7) { const double ox = w * r.range(-0.4, 0.4), oz = d * r.range(-0.4, 0.4), a1 = 3 + r.next() * 2, a2 = 2.5 + r.next() * 2; add(x + ox, z + oz, a1, a2, h, 3.2, -2); }
    }
  }
}

void City::arena(const Club& home, const std::string& name) {
  const Kit& k = home.home; const auto upper = [](std::string s) { for (char& c : s) if (c >= 'a' && c <= 'z') c = static_cast<char>(c - 32); return s; };
  drum(piece(CityPart::Hall), { { 0, 0 }, { 1.6, 17 } });        // a hall of glass
  { std::vector<P2> p; for (int i = 0; i <= 12; i++) { const double t = i / 12.0, c = (1 - t) * (1 - t), m = 3 * t * c, n = 3 * t * t * (1 - t), e = t * t * t; p.push_back({ 1.6 * (1 - t) * c + 8.5 * m + 13.2 * n + 5.0 * e, 17 * (1 - t) * c + 21 * m + 33 * n + 37.2 * e }); } drum(piece(CityPart::Bowl), p); } // the bowl leans out over it
  drum(piece(CityPart::Ribbon), { { 9.9, 26.0 }, { 10.4, 30.2 } }, 432); // the club's name runs round it, six times
  {
    Image& m = pieces.back().map; m = Image(2048, 128); Painter p(m); const std::string full = upper(home.full());
    drawCrest(p, home.crest, k, 90, 64, 56); p.text("bold", full, 190, 64, 84, Colour::hex(0xf4f7fa)); drawCrest(p, home.crest, k, 1180, 64, 56); p.text("bold", "GAME NIGHT", 1280, 64, 84, Colour::hex(0xf4f7fa));
  }
  { // the roof: a shallow shell with ribs, the crest lit on top
    Solid& s = piece(CityPart::Roof); constexpr int A = 120, B = 14; const auto at = [](int i, int j) { const P2 q = rounded(kTau * i / A); const double t = 1 - j / static_cast<double>(B); return Vec3{ q.x * (kLong + 5) * t, 37.2 + 9.5 * (1 - t * t), q.y * (kDeep + 5) * t }; };
    for (int i = 0; i <= A; i++) for (int j = 0; j <= B; j++) { const Vec3 q = at(i, j); const Vec3 n = j == B ? Vec3{ 0, 1, 0 } : unit(cross(at(i, j + 1) - q, at((i + 1) % A, j) - at((i + A - 1) % A, j))); point(s, q, n.y < 0 ? n * -1 : n, i * 48.0 / A, j / static_cast<double>(B), four()); }
    for (int i = 0; i < A; i++) for (int j = 0; j < B; j++) { const int e = i * (B + 1) + j; s.quad(e, e + B + 1, e + B + 2, e + 1); }
    pieces.back().map = crestPicture(home.crest, k, 512);
  }
  box(piece(CityPart::Canopy), { 0, 9.2, kDeep + 6.5 }, { 23, 0.65, 6.5 }, true, 0, 0, four()); // the way in
  { Solid& s = piece(CityPart::Posts); for (const double x : { -20.0, -7.0, 7.0, 20.0 }) box(s, { x, 4.3, kDeep + 11.5 }, { 0.35, 4.3, 0.35 }, false, 0, 0, four()); }
  {
    Solid& s = piece(CityPart::Name); const double z = kDeep + 13.1; int e[4]; for (int c = 0; c < 4; c++) { const double u = c == 1 || c == 2, v = c < 2; e[c] = point(s, { (u - 0.5) * 42, 12.6 + (0.5 - v) * 5.2, z }, { 0, 0, 1 }, u, v, four()); } s.quad(e[0], e[1], e[2], e[3]);
    Image& m = pieces.back().map; m = Image(2048, 256); Painter p(m); const double size = 200 * mind(1, 1940 / maxd(1, fonts.width("bold", name, 200))); p.text("bold", name, 1024, 128, size, Colour(1, 1, 1), Align::Centre);
  }
}

/** People on their way to the doors, lamp posts, and bare trees with lights in them. */
void City::square(Random& r) {
  const Vec3 A = light(dark), B = light(bright);
  {
    Solid& s = piece(CityPart::Painted);
    for (int i = 0; i < 520; i++) {
      const double a = r.next() < 0.7 ? HALF_PI + r.norm() * 0.55 : r.next() * kTau, d = 66 + std::pow(r.next(), 1.4) * 58, turned = r.next() * kTau, own = r.next(); const Vec3 at{ std::cos(a) * d * 1.2, 0, std::sin(a) * d };
      const bool walks = hyp(at.x, at.z) > 75; const Vec3 to = unit(Vec3{ -at.x, 0, 70 - at.z }); const double h = walks ? std::atan2(to.x, to.z) : turned, c = std::cos(h), q = std::sin(h), size = 0.92 + 0.16 * own; const auto part = [&](double k) { const double v = own * k; return v - lower(v); };
      const Vec3 coat = own < 0.45 ? (part(17) >= 0.3 ? B : A) * 0.6 : Vec3{ 0.10, 0.10, 0.12 } * (0.5 + part(31)), hat = part(77) >= 0.5 ? Vec3{ 0.10, 0.10, 0.10 } : B, skin{ 0.42, 0.28, 0.20 }, legs{ 0.05, 0.055, 0.075 }, in = unit(Vec3{ -at.x * 0.6, 9, -at.z }); const bool hatted = part(53) >= 0.35;
      const auto put = [&](Solid& o, const Vec3& l, const Vec3& n) {
        const double swing = l.y < 0.8 ? sgnOr(l.x, 1) * (0.8 - l.y) * 0.45 : 0; const Vec3 w{ c * l.x + q * l.z, l.y, -q * l.x + c * l.z }, m{ c * n.x + q * n.z, n.y, -q * n.x + c * n.z }; const double lit = maxd(0, dot(m, in)); double glow = 1;
        const Vec3 k = l.y > 1.53 ? (hatted && l.y > 1.64 ? hat : skin) : l.y < 0.76 ? legs : coat, seen{ k.x * (0.25 + 1.2 * lit), k.y * (0.25 + 1.2 * lit * 0.8), k.z * (0.25 + 1.2 * lit * 0.55) }; const uint32_t rgb = packed(seen, glow);
        point(o, at + w * size, m, glow, 0, walks ? four(to.x, to.z, own, swing) : four(), rgb);
      };
      for (const double e : { -1.0, 1.0 }) { tube(s, { e * 0.09, 0.02, 0 }, 0.065, 0.075, 0.78, 6, 1, put); tube(s, { e * 0.27, 0.80, 0.02 }, 0.05, 0.055, 0.60, 6, 1, put); }
      tube(s, { 0, 0.74, 0 }, 0.24, 0.19, 0.72, 10, 0.68, put); ball(s, { 0, 1.45, 0 }, { 0.195, 0.085, 0.127 }, 10, 5, put); ball(s, { 0, 1.63, 0 }, { 0.115, 0.115, 0.115 }, 10, 8, put);
    }
  }
  Solid& s = piece(CityPart::Painted);
  const auto stem = [&](const Vec3& a, const Vec3& b, double w, const Vec3& c) { double glow = 1; const uint32_t rgb = packed(c, glow); for (const Vec3& side : { Vec3{ w, 0, 0 }, Vec3{ 0, 0, w } }) { const Vec3 n = unit(cross(side, b - a)); const int e = point(s, a - side, n, glow, 0, four(), rgb); point(s, a + side, n, glow, 0, four(), rgb); point(s, b + side, n, glow, 0, four(), rgb); point(s, b - side, n, glow, 0, four(), rgb); s.quad(e, e + 1, e + 2, e + 3); } };
  for (int i = 0; i < 64; i++) {
    const double a = i / 64.0 * kTau, d = 88 + (i % 2) * 14, x = std::cos(a) * d * 1.18, z = std::sin(a) * d; if (std::fabs(x) < 26 && z > 0) continue; // a clear way to the doors
    if (i % 4 == 0) { stem({ x, 0, z }, { x, 7.5, z }, 0.10, { 0.05, 0.05, 0.06 }); stem({ x, 7.4, z }, { x, 7.9, z }, 0.40, { 2.6, 1.9, 1.1 }); continue; }
    stem({ x, 0, z }, { x, 3.4, z }, 0.16, { 0.05, 0.04, 0.04 });
    for (int k = 0; k < 26; k++) { const double b = r.next() * kTau, e = r.range(0.5, 2.3), y = 3 + r.next() * 3.4, from = 2.6 + r.next() * 2; const Vec3 tip{ x + std::cos(b) * e, y + e * 0.5, z + std::sin(b) * e }; stem({ x, from, z }, tip, 0.035, { 0.06, 0.05, 0.05 }); if (k % 2) stem(tip, tip + Vec3{ 0, 0.14, 0 }, 0.07, { 1.9, 1.3, 0.62 }); }
  }
}

void City::air(Solid& out, double t, const Vec3& eye, const Vec3& look) const {
  // four beams that wander over the clouds, each a soft band turned to the camera
  const Vec3 b = light(bright); double glow = 1; const uint32_t beam = packed({ b.x * 0.6 + 0.25, b.y * 0.6 + 0.25, b.z * 0.6 + 0.25 }, glow);
  for (int k = 0; k < 4; k++) {
    const Vec3 foot{ k % 2 ? 58.0 : -58.0, 38, k > 1 ? 40.0 : -40.0 }; const double tz = 0.42 * std::cos(t * 0.27 + k * 2.3), tx = 0.42 * std::sin(t * 0.31 + k * 1.9) - (k > 1 ? -0.12 : 0.12); const Vec3 way = unit(apply(mul(rotX(tx), rotZ(tz)), { 0, 1, 0 })), side = unit(cross(way, eye - foot));
    constexpr int A = 8, B = 10; const int first = static_cast<int>(out.p.size()); const Vec3 n = unit(eye - foot);
    for (int j = 0; j <= B; j++) for (int i = 0; i <= A; i++) { const double y = j / static_cast<double>(B), x = i * 2.0 / A - 1, w = 0.9 + 14.1 * y, a = std::pow(1 - x * x, 1.1) * std::pow(1 - y, 1.7) * 0.16; out.add(foot + way * (260 * y) + side * (w * x), n, 0, 0, beam, a); }
    for (int j = 0; j < B; j++) for (int i = 0; i < A; i++) { const int e = first + j * (A + 1) + i; out.quad(e, e + 1, e + A + 2, e + A + 1); }
  }
  // snow fills a box round the camera; a flake that leaves on one side comes back on the other
  const Vec3 f = unit(look - eye), r = unit(cross(f, { 0, 1, 0 })), u = cross(r, f), box_{ 60, 44, 60 }; const auto wrapped = [](double v, double s) { return v - lower(v / s) * s - s / 2; };
  for (const Vec3& q : flakes) {
    const Vec3 at{ wrapped(q.x * box_.x + std::sin(t * 0.6 + q.y * 40) * 1.6 + t * 2.2 - eye.x, box_.x), wrapped(q.y * box_.y - t * 3.4 - eye.y, box_.y), wrapped(q.z * box_.z + std::sin(t * 0.5 + q.x * 50) * 1.6 - eye.z, box_.z) }; const double d = dot(at, f); if (d < 1.5) continue;
    const double a = sat((d - 1.5) / 4.5) * sat((30 - d) / 12) * 0.6, s = maxd(0.028, d * 0.0011); if (a < 0.02 || eye.y + at.y < 0) continue; const Vec3 c = eye + at;
    const int e = out.add(c - r * s - u * s, f * -1, -1, -1, 0xb9bdc6, a); out.add(c + r * s - u * s, f * -1, 1, -1, 0xb9bdc6, a); out.add(c + r * s + u * s, f * -1, 1, 1, 0xb9bdc6, a); out.add(c - r * s + u * s, f * -1, -1, 1, 0xb9bdc6, a); out.quad(e, e + 1, e + 2, e + 3);
  }
}

Gate::Gate(const Club& home) {
  const Kit& k = home.home; colour = lum(k.trim) > lum(k.base) ? k.trim : k.base; const Vec3 o{ kX, 0, kZ + 0.35 };
  const auto put = [&](Solid& s, double w, double h, double d, double x, double y, double z) { box(s, o + Vec3{ x, y, z }, { w / 2, h / 2, d / 2 }, true, 0, 0, {}); s.more.clear(); };
  const auto sheet = [&](Solid& s, const Vec3& a, const Vec3& across, double high) { const Vec3 n = unit(cross(across, { 0, 1, 0 })), up{ 0, high, 0 }; const int e = s.add(o + a, n, 0, 1); s.add(o + a + across, n, 1, 1); s.add(o + a + across + up, n, 1, 0); s.add(o + a + up, n, 0, 0); s.quad(e, e + 1, e + 2, e + 3); };
  for (const double s : { -1.0, 1.0 }) {
    put(frame, 0.62, 3.5, 0.62, s * 1.95, 1.75, 0.2); put(lamps, 0.10, 3.3, 0.04, s * 1.95, 1.75, 0.53); put(lamps, 0.04, 3.3, 0.10, s * 1.62, 1.75, 0.2); for (int i = 0; i < 6; i++) put(lamps, 0.44, 0.03, 0.03, s * 1.95, 0.4 + i * 0.55, 0.53);
    sheet(cloth, { s * 1.64, 0, 0.2 }, { 0, 0, -2.2 }, 3.4);
  }
  put(frame, 4.52, 0.95, 0.62, 0, 3.9, 0.2); put(lamps, 4.3, 0.06, 0.04, 0, 3.5, 0.53); put(lamps, 4.3, 0.06, 0.04, 0, 4.32, 0.53);
  sheet(passage, { -1.65, 0, -0.42 }, { 3.3, 0, 0 }, 3.5); sheet(sign, { -1.8, 3.5165, 0.525 }, { 3.6, 0, 0 }, 0.787);
  name = Image(1024, 224); name.fill(Colour::hex(0x0b0c10)); Painter p(name); drawCrest(p, home.crest, k, 118, 112, 98); std::string t = home.name; for (char& c : t) if (c >= 'a' && c <= 'z') c = static_cast<char>(c - 32);
  p.text("bold", t, 240, 116, 128 * mind(1, 760 / maxd(1, fonts.width("bold", t, 128))), Colour::hex(0xf4f6f8));
  Random r(41); for (int i = 0; i < 26; i++) { const double a = r.next(), b = r.next(), c = r.next(), d = r.next(); puffs.push_back({ (i % 2 ? 1 : -1) * (0.7 + a * 0.9), -0.5 + b * 0.6, c, d }); }
}

void Gate::smoke(Solid& out, double t, double k, const Vec3& eye) const {
  const Vec3 b = light(colour); double glow = 1; const uint32_t rgb = packed({ mix(0.75, b.x * 1.3, 0.35) * 0.75, mix(0.80, b.y * 1.3, 0.35) * 0.75, mix(0.86, b.z * 1.3, 0.35) * 0.75 }, glow);
  for (const Puff& q : puffs) {
    double a = t * (0.16 + 0.10 * q.b) + q.a; a -= lower(a); const Vec3 c{ kX + q.x * (1 + a * 1.3), 0.15 + a * (1.2 + q.b), kZ + 0.45 + a * 3.4 + q.z }; const double thick = sat(a / 0.12) * std::pow(1 - a, 1.6) * 0.20 * k, r = 0.55 + 1.5 * a; if (thick < 0.004) continue;
    const Vec3 f = unit(c - eye), side = unit(cross(f, { 0, 1, 0 })), up = cross(side, f);
    for (int i = 0; i < 3; i++) { // three lumps that turn round each other make one ragged cloud
      const double w = kTau * i / 3 + q.a * 9 + t * 0.3, s = r * (0.62 + 0.18 * i); const Vec3 m = c + side * (std::cos(w) * r * 0.42) + up * (std::sin(w) * r * 0.34);
      const int e = out.add(m - side * s - up * s, f * -1, -1, -1, rgb, thick); out.add(m + side * s - up * s, f * -1, 1, -1, rgb, thick); out.add(m + side * s + up * s, f * -1, 1, 1, rgb, thick); out.add(m - side * s + up * s, f * -1, -1, 1, rgb, thick); out.quad(e, e + 1, e + 2, e + 3);
    }
  }
}

} // namespace fsh
