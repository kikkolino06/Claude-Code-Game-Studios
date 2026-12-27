// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
// The mask shop: sixteen patterns worked out in the round, with layers of crests, words, shapes and logos on top.
#include "FshArt.h"
#include <algorithm>

namespace fsh {

const char* const kPatternNames[kPatterns] = { "Plain", "Halves", "Fade", "Side panels", "Racing stripes", "Flames", "Waves", "Scales", "Camouflage", "Carbon weave", "Lightning", "Cracked ice", "Claws", "Rays", "Harlequin", "Stars" };

namespace {
double toLight(double v) { return v <= 0.04045 ? v / 12.92 : std::pow((v + 0.055) / 1.055, 2.4); }
double fromLight(double v) { return v <= 0.0031308 ? v * 12.92 : 1.055 * std::pow(v, 1 / 2.4) - 0.055; }
double fract(double x) { return x - std::floor(x); }
double h1(double x, double y) { return fract(std::sin(x * 127.1 + y * 311.7) * 43758.5453); }
double h3(double x, double y, double z) { return fract(std::sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453); }
double n3(const Vec3& p) {
  const double ix = std::floor(p.x), iy = std::floor(p.y), iz = std::floor(p.z), fx = ease(p.x - ix), fy = ease(p.y - iy), fz = ease(p.z - iz);
  const auto h = [&](int a, int b, int c) { return h3(ix + a, iy + b, iz + c); };
  return mix(mix(mix(h(0, 0, 0), h(1, 0, 0), fx), mix(h(0, 1, 0), h(1, 1, 0), fx), fy), mix(mix(h(0, 0, 1), h(1, 0, 1), fx), mix(h(0, 1, 1), h(1, 1, 1), fx), fy), fz);
}
Vec3 plus(const Vec3& p, double k) { return { p.x + k, p.y + k, p.z + k }; }
double fbm(const Vec3& p) { return n3(p) * .53 + n3(plus(p * 2.03, 7)) * .27 + n3(plus(p * 4.1, 3)) * .14 + n3(p * 8.3) * .06; }
double starDist(double x, double y, double r) {
  constexpr double ax = .809016994, ay = -.587785252; x = std::fabs(x); double k = 2 * maxd(ax * x + ay * y, 0); x -= k * ax; y -= k * ay; k = 2 * maxd(-ax * x + ay * y, 0); x -= k * -ax; y -= k * ay; x = std::fabs(x); y -= r;
  const double bx = .45 * -ay, by = .45 * ax - 1, h = clampd((x * bx + y * by) / (bx * bx + by * by), 0, r); return std::hypot(x - bx * h, y - by * h) * (y * bx - x * by < 0 ? -1 : 1);
}
constexpr Vec3 kEgg{ 0.112 / .142, 0.184 / .142, 0.146 / .142 };   // the mask is close to an egg
struct Paints { Vec3 a, b, c; };
Paints paintsOf(const Mask& m) { Vec3 v[3]; for (int i = 0; i < 3; i++) v[i] = { toLight((m.colours[i] >> 16 & 255) / 255.0), toLight((m.colours[i] >> 8 & 255) / 255.0), toLight((m.colours[i] & 255) / 255.0) }; return { v[0], v[1], v[2] }; }

Vec3 pattern(const Mask& m, const Paints& P, const Vec3& d, double fine) {
  const Vec3 p{ d.x * kEgg.x, d.y * kEgg.y, d.z * kEgg.z }, &A = P.a, &B = P.b, &C = P.c; const double qx = std::fabs(p.x), U = m.scale, s = 1 / U, a = std::atan2(qx, p.z), e = std::asin(clampd(d.y, -1, 1)); Vec3 c = A;
  const auto on = [fine](double x, double steep = 1) { const double w = fine * steep; return smooth(-w, w, x); };
  switch (m.pattern) {
  case 1: c = mix(B, A, on(p.x)); c = mix(c, C, on(.035 * U - qx)); break;
  case 2: c = mix(B, A, smooth(-.75, .65, p.y + (fbm(p * 26) - .5) * .5 * U)); break;
  case 3: { const double k = a - .72 - .22 * std::sin(e * 2.4 + .6) + (U - 1) * .3; c = mix(A, B, on(k)); c = mix(c, C, on(.055 - std::fabs(k))); break; }
  case 4: { const double w = .13 * U; c = mix(A, C, on(w * 1.75 - qx)); c = mix(c, A, on(w * 1.38 - qx)); c = mix(c, B, on(w - qx)); c = mix(c, B, on(a < 1.45 ? .06 * U - std::fabs(p.y + .42 - .10 * std::sin(a * 3)) : .06 * U - std::fabs(p.y + .42 - .10 * std::sin(a * 3)))); break; }
  case 5: { const double t = p.y * 5.2 * s + p.z * 1.2, tong = std::fabs(fract(t * .5 + .16 * std::sin(p.z * 7 * s)) - .5) * 2, tip = std::pow(tong, .65), f = tip * .95 - (p.z + .46 + .16 * std::sin(std::floor(t * .5) * 2.7)) + .10 * std::sin(p.z * 13 + p.y * 9); c = mix(A, C, on(f, 3)); c = mix(c, B, on(f - .10, 3)); c = mix(c, mix(B, C, .55), on(f - .42, 3) * .8); break; }
  case 6: for (int i = 0; i < 4; i++) { const double y = .06 - i * .23 * U, w = p.y - y - .085 * U * (std::sin(a * 5.2 * s + i * 1.9) + .35 * std::sin(a * 10.4 * s + i * 3.1)); c = mix(c, i % 2 ? A : B, on(-w)); c = mix(c, C, on(.018 - std::fabs(w))); } break;
  case 7: { double u = a * 3.6 * s; const double v = e * 5.4 * s, row = std::floor(v); u += (row - 2 * std::floor(row / 2)) * .5; const double fx = fract(u) - .5, fy = fract(v), k = .56 - std::hypot(fx, (fy - 1) * .62); const Vec3 mid = mix(A, B, .16 + .72 * h1(std::floor(u), row)), back = mix(A, B, .16 + .72 * h1(std::floor(u + .5), row - 1)); c = mix(mix(back, A, .3), mid * (.70 + .45 * fy), on(k, 3)); c = mix(c, C, on(.026 - std::fabs(k), 3) * .85); break; }
  case 8: { const double n = fbm(plus(p * (4.2 * s), 3)), k = fbm(plus(p * (4.6 * s), 19)); c = mix(A, B, on(n - .50, 2)); c = mix(c, C, on(k - .60, 2)); c = mix(c, A * .35, on(fbm(plus(p * (5 * s), 41)) - .64, 2)); break; }
  case 9: { const double u = a * 22 * s, v = e * 22 * s, iu = std::floor(u), iv = std::floor(v), t = iu + iv, tw = t - 4 * std::floor(t / 4); const bool over = tw <= 1.5; const double k = over ? std::sin(fract(u) * kPi) : std::sin(fract(v) * kPi); c = mix(A, { .02, .02, .02 }, .55) * (.55 + .75 * k * (over ? 1 : .6)); c = mix(c, B, on(.10 - qx)); c = mix(c, C, on(.012 - std::fabs(qx - .13))); break; }
  case 10: { double z = 0, gl = 0; for (int i = 0; i < 4; i++) { const double t = p.y * 3.1 * s + i * .37, zig = (std::fabs(fract(t) - .5) * 2 - .5) * .24 + (std::fabs(fract(t * 2.7 + i) - .5) * 2 - .5) * .10, x = a - .45 - i * .62 - zig, w = .055 * (.45 + .55 * std::fabs(std::sin(t * 2 + i))); z = maxd(z, on(w - std::fabs(x))); gl = maxd(gl, std::exp(-std::fabs(x) * 9)); } c = mix(A, B, gl * .75); c = mix(c, C, z); break; }
  case 11: {
    const Vec3 u = p * (4.4 * s); const double ix = std::floor(u.x), iy = std::floor(u.y), iz = std::floor(u.z); double d1 = 9, d2 = 9;
    for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) { const double X = ix + x, Y = iy + y, Z = iz + z, rx = X + h3(X, Y, Z) - u.x, ry = Y + h3(X + 17, Y + 17, Z + 17) - u.y, rz = Z + h3(X + 31, Y + 31, Z + 31) - u.z, l = rx * rx + ry * ry + rz * rz; if (l < d1) { d2 = d1; d1 = l; } else if (l < d2) d2 = l; }
    const double k = std::sqrt(d2) - std::sqrt(d1); c = mix(A, B, sat(smooth(-.9, .9, p.y) * .8 + (fbm(p * 9) - .5) * .5)); c = mix(c, C, sat(on(.035 - k, 4) + .45 * std::exp(-k * 14))); break; }
  case 12: { double k = -9; for (int i = 0; i < 4; i++) { const double x = a - .62 - i * .24 * U + p.y * .32, length = .62 - std::fabs(i - 1.3) * .13, in = 1 - (p.y - .05) / length * ((p.y - .05) / length), w = in > 0 ? .062 * U * std::sqrt(in) : -.05; k = maxd(k, w - std::fabs(x + .02 * std::sin(p.y * 9 + i))); } c = mix(A, C, on(k)); c = mix(c, B, on(k - .016)); break; }
  case 13: { const double r = std::atan2(qx, p.y + .55), k = std::sin(r * 18 * s); c = mix(A, B, on(k, 12)); c = mix(c, C, on(.10 - std::fabs(k), 12)); c = mix(c, C, on(.20 * U - std::hypot(qx, p.y + .55))); break; }
  case 14: { const double u = (a * 1.9 + e * 1.3) * s * 1.6, v = (a * 1.9 - e * 1.3) * s * 1.6, t = std::floor(u) + std::floor(v); c = fract(t * .5) >= .25 ? B : A; c = mix(c, C, on(maxd(std::fabs(fract(u) - .5), std::fabs(fract(v) - .5)) - .475, 3)); break; }
  case 15: c = mix(A, B, (1 - smooth(-.9, .9, p.y)) * .7); for (int L = 0; L < 2; L++) { const double n = L ? 8 : 4, u = a * n * .8 * s, v = e * n * s, iu = std::floor(u), iv = std::floor(v), r = h1(iu + L * 9, iv + L * 9); if (r > .42) { const double x = fract(u) - .5 - (h1(iu + 3, iv + 3) - .5) * .4, y = fract(v) - .5 - (h1(iu + 7, iv + 7) - .5) * .4; c = mix(c, C, on(-starDist(x, y, .24 * (.6 + .6 * r)), n * .8)); } } break;
  default: break;
  }
  return c;
}
} // namespace

Colour patternAt(const Mask& m, const Vec3& d, double fine) { const Vec3 c = pattern(m, paintsOf(m), d, fine); return { static_cast<float>(fromLight(sat(c.x))), static_cast<float>(fromLight(sat(c.y))), static_cast<float>(fromLight(sat(c.z))) }; }

LayerArt layerArt(const Layer& l, int club, int px) {
  LayerArt out; const Colour fill = Colour::hex(l.colour), edge = Colour::hex(l.edge);
  if (l.kind == Layer::Text) {
    out.wide = 2; out.image = Image(px * 2, px); Painter p(out.image); std::string s = l.what.empty() ? " " : l.what; { size_t i = 0; int n = 0; while (i < s.size() && n < 24) { nextCode(s, i); n++; } s.resize(i); }
    const double W = px * 2; const bool number = s.find_first_not_of("0123456789") == std::string::npos;
    if (l.font == "block" && number) { drawDigits(p, s, W / 2, px / 2.0, mind(px * 0.78, W * 0.86 / (static_cast<double>(s.size()) * 0.68)), fill, edge, l.outlined ? 9 : 0); return out; }
    const std::string font = l.font == "block" ? "heavy" : l.font; double h = px * 0.62; const double w0 = maxd(1, fonts.width(font, s, h)), k = mind(1.25, W * 0.86 / w0); h *= k; const double total = w0 * k, line = l.outlined ? h * 0.08 : 0;
    if (std::fabs(l.bend) < 0.02) { p.text(font, s, W / 2, px / 2.0, h, fill, Align::Centre, 0, line, edge); return out; }
    const double R = total / (l.bend * 2.6); for (int pass = line > 0 ? 0 : 1; pass < 2; pass++) { double x = -total / 2; size_t i = 0; while (i < s.size()) { const size_t from = i; nextCode(s, i); const std::string one = s.substr(from, i - from); const double cw = fonts.width(font, one, h), t = (x + cw / 2) / R; p.now = Affine::move(W / 2 + std::sin(t) * R, px / 2.0 + (1 - std::cos(t)) * R - l.bend * px * 0.18) * Affine::turn(t); if (pass) p.text(font, one, 0, 0, h, fill, Align::Centre); else p.text(font, one, 0, 0, h, edge, Align::Centre, 0, line, edge); x += cw; } }
    return out;
  }
  out.image = Image(px, px); Painter p(out.image);
  if (l.kind == Layer::Crest) { const Club* t = &clubs()[static_cast<size_t>(club)]; for (const Club& q : clubs()) if (q.key == l.what) t = &q; drawCrest(p, t->crest, t->home, px / 2.0, px / 2.0, px * 0.46); }
  else if (l.kind == Layer::Shape) { const MaskShape* q = &maskShapes()[0]; for (const MaskShape& o : maskShapes()) if (l.what == o.key) q = &o; p.now = Affine::move(px * 0.06, px * 0.06) * Affine::scale(px * 0.88 / 200, px * 0.88 / 200); const Path d = Path::parse(q->path); if (l.outlined) p.stroke(d, 14, edge); p.fill(d, fill, true); }
  else if (const Image* m = wardrobe.logo(l.what); m && !m->empty()) { const double k = 0.96 * px / std::max(m->w, m->h); p.image(*m, (px - m->w * k) / 2, (px - m->h * k) / 2, m->w * k, m->h * k); }
  return out;
}

MaskJob maskJob(const Mask& m, int club) {
  MaskJob j; j.mask = m; constexpr double D = kPi / 180;
  for (const Layer& l : m.layers) {
    if (l.hidden) continue; const LayerArt art = layerArt(l, club); const double h = l.size * D * (l.kind == Layer::Text ? 1.35 : 1);
    for (const double s : { 1.0, -1.0 }) { if (s < 0 && !(l.both && std::fabs(l.a) > 4 && std::fabs(l.a) < 176)) break; j.puts.push_back({ art, l.a * D * s, l.e * D, l.turn * D * s, (l.flip ? -1 : 1) * (l.kind == Layer::Text ? 1 : s), h * l.wide, h / art.wide, l.alpha }); }
  }
  return j;
}
void maskRows(Image& out, const MaskJob& job, int from, int to, bool quick) {
  struct At { Vec3 c, r, u; double lr, lu, s, q; }; std::vector<At> at;
  for (const MaskJob::Put& q : job.puts) { At o; const double sa = std::sin(q.a), ca = std::cos(q.a), se = std::sin(q.e), ce = std::cos(q.e); o.c = { sa * ce, se, ca * ce }; o.r = { ca, 0, -sa }; o.u = { -sa * se, ce, -ca * se }; const auto egg = [](const Vec3& v) { return std::sqrt(v.x * kEgg.x * v.x * kEgg.x + v.y * kEgg.y * v.y * kEgg.y + v.z * kEgg.z * v.z * kEgg.z); }; o.lr = egg(o.r); o.lu = egg(o.u); o.s = std::sin(q.turn); o.q = std::cos(q.turn); at.push_back(o); }
  const Paints P = paintsOf(job.mask); const double fine = kPi / out.h * 0.5; const int many = quick ? 1 : 4;
  for (int y = from; y < to; y++) for (int x = 0; x < out.w; x++) {
    Vec3 sum;
    for (int k = 0; k < many; k++) {
      const double a = ((x + (quick ? .5 : k & 1 ? .75 : .25)) / out.w - .5) * kTau, e = (.5 - (y + (quick ? .5 : k & 2 ? .75 : .25)) / out.h) * kPi; const Vec3 d{ std::sin(a) * std::cos(e), std::sin(e), std::cos(a) * std::cos(e) }; Vec3 c = pattern(job.mask, P, d, fine);
      for (size_t i = 0; i < at.size(); i++) {
        const At& o = at[i]; const MaskJob::Put& q = job.puts[i]; const double t = clampd(dot(d, o.c), -1, 1); if (t < -.5) continue; double lx = dot(d, o.r), ly = dot(d, o.u); const double n = std::hypot(lx, ly), g = n > 1e-5 ? std::acos(t) / n : 1; lx *= g * o.lr; ly *= g * o.lu;
        const double rx = (o.q * lx + o.s * ly) / q.w * q.mirror, ry = (-o.s * lx + o.q * ly) / q.h; if (std::fabs(rx) > 1 || std::fabs(ry) > 1) continue;
        const Colour p = q.art.image.sample(rx * .5 + .5, .5 - ry * .5); const double v = p.a * q.alpha; if (v > 0) c = mix(c, { toLight(p.r), toLight(p.g), toLight(p.b) }, v);
      }
      sum = sum + c;
    }
    uint8_t* o = out.at(x, y); const double v[3] = { sum.x / many, sum.y / many, sum.z / many }; for (int i = 0; i < 3; i++) o[i] = static_cast<uint8_t>(sat(fromLight(sat(v[i]))) * 255 + .5); o[3] = 255;
  }
}

} // namespace fsh
