// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
#pragma once
// Shared maths and the seeded random stream. Nothing in Core/ knows about Unreal: it is plain C++20,
// so it can be compiled and tested anywhere (see Tests/ next to the project).
// World axes, in metres: x along the rink, y up, z across. A heading h faces (sin h, cos h) in
// (x, z); a player's left is (cos h, -sin h).
#include <array>
#include <cmath>
#include <cstdint>
#include <vector>

namespace fsh {

constexpr double kPi = 3.141592653589793;
constexpr double kTau = kPi * 2;
constexpr double kDeg = kPi / 180;
constexpr double kGravity = 9.81;
constexpr double kNever = 1e300; // a time that never comes

// ---- functions that two languages may round differently ------------------------------------------
// The check against the browser game (Tests/) rounds these to 24 bits on both sides, so that a whole
// match can be compared bit for bit. The game itself uses them at full precision.
#ifdef FSH_PARITY
inline double exact(double v) { return static_cast<double>(static_cast<float>(v)); }
#else
inline double exact(double v) { return v; }
#endif
inline double fsin(double a) { return exact(std::sin(a)); }
inline double fcos(double a) { return exact(std::cos(a)); }
inline double fatan(double a) { return exact(std::atan(a)); }
inline double fatan2(double y, double x) { return exact(std::atan2(y, x)); }
inline double fexp(double a) { return exact(std::exp(a)); }
inline double fpow(double a, double b) { return exact(std::pow(a, b)); }
inline double hyp(double x, double y) { return exact(std::sqrt(x * x + y * y)); }
inline double hyp(double x, double y, double z) { return exact(std::sqrt(x * x + y * y + z * z)); }

// ---- numbers -------------------------------------------------------------------------------------
inline double clampd(double x, double a, double b) { return x < a ? a : x > b ? b : x; }
inline double sat(double x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
inline double mix(double a, double b, double t) { return a + (b - a) * t; }
inline double smooth(double a, double b, double x) { const double t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); }
inline double ease(double t) { t = sat(t); return t * t * (3 - 2 * t); }
inline double sgn(double x) { return x > 0 ? 1 : x < 0 ? -1 : x; }
/** Like sgn, but never 0: the second value stands in for it. */
inline double sgnOr(double x, double other) { return x > 0 ? 1 : x < 0 ? -1 : other; }
inline double orOne(double x) { return x != 0 ? x : 1; }
inline double maxd(double a, double b) { return a > b ? a : b; }
inline double mind(double a, double b) { return a < b ? a : b; }
/** The angle brought into -pi..pi. */
inline double wrap(double a) { a = std::fmod(a + kPi, kTau); return a < 0 ? a + kPi : a - kPi; }
inline double turn(double a, double b, double most) { return a + clampd(wrap(b - a), -most, most); }
inline double toward(double a, double b, double most) { return std::fabs(b - a) <= most ? b : a + sgn(b - a) * most; }
/** Exponential approach that gives the same result at any step length. */
inline double damp(double a, double b, double rate, double dt) { return b + (a - b) * fexp(-rate * dt); }

struct SegHit { double d, t; };
/** Distance from a point to a segment on the ice, and how far along it lies (0..1). */
inline SegHit segDist(double px, double pz, double ax, double az, double bx, double bz) {
  const double dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz;
  const double t = l > 1e-9 ? sat(((px - ax) * dx + (pz - az) * dz) / l) : 0;
  return { hyp(px - ax - dx * t, pz - az - dz * t), t };
}

// ---- small vectors ---------------------------------------------------------------------------------
struct Vec3 {
  double x = 0, y = 0, z = 0;
  double& operator[](int i) { return i == 0 ? x : i == 1 ? y : z; }
  double operator[](int i) const { return i == 0 ? x : i == 1 ? y : z; }
};
inline Vec3 operator+(const Vec3& a, const Vec3& b) { return { a.x + b.x, a.y + b.y, a.z + b.z }; }
inline Vec3 operator-(const Vec3& a, const Vec3& b) { return { a.x - b.x, a.y - b.y, a.z - b.z }; }
inline Vec3 operator*(const Vec3& a, double s) { return { a.x * s, a.y * s, a.z * s }; }
inline Vec3 mad(const Vec3& a, const Vec3& b, double s) { return { a.x + b.x * s, a.y + b.y * s, a.z + b.z * s }; }
inline double dot(const Vec3& a, const Vec3& b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
inline Vec3 cross(const Vec3& a, const Vec3& b) { return { a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x }; }
inline double len(const Vec3& a) { return hyp(a.x, a.y, a.z); }
inline Vec3 unit(const Vec3& a) { const double l = orOne(len(a)); return { a.x / l, a.y / l, a.z / l }; }
inline Vec3 mix(const Vec3& a, const Vec3& b, double t) { return { a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t }; }

/** A 3x3 frame: its three axes, each a unit vector. */
struct Frame { Vec3 x{ 1, 0, 0 }, y{ 0, 1, 0 }, z{ 0, 0, 1 }; };
inline Vec3 apply(const Frame& f, const Vec3& v) {
  return { f.x.x * v.x + f.y.x * v.y + f.z.x * v.z, f.x.y * v.x + f.y.y * v.y + f.z.y * v.z, f.x.z * v.x + f.y.z * v.y + f.z.z * v.z };
}
inline Vec3 applyInverse(const Frame& f, const Vec3& v) { return { dot(f.x, v), dot(f.y, v), dot(f.z, v) }; }
inline Frame mul(const Frame& a, const Frame& b) { return { apply(a, b.x), apply(a, b.y), apply(a, b.z) }; }
inline Frame rotX(double a) { const double c = fcos(a), s = fsin(a); return { { 1, 0, 0 }, { 0, c, s }, { 0, -s, c } }; }
inline Frame rotY(double a) { const double c = fcos(a), s = fsin(a); return { { c, 0, -s }, { 0, 1, 0 }, { s, 0, c } }; }
inline Frame rotZ(double a) { const double c = fcos(a), s = fsin(a); return { { c, s, 0 }, { -s, c, 0 }, { 0, 0, 1 } }; }
/** The frame whose Y runs along y and whose Z leans to hint: how every limb is built. */
inline Frame frameAlong(Vec3 y, const Vec3& hint) {
  y = unit(y);
  Vec3 x = cross(y, hint);
  if (len(x) < 1e-5) x = cross(y, std::fabs(y.y) < 0.9 ? Vec3{ 0, 1, 0 } : Vec3{ 1, 0, 0 });
  x = unit(x);
  return { x, y, cross(x, y) };
}

// ---- the seeded stream: every gameplay random call reads one of these ---------------------------------
class Random {
public:
  explicit Random(double seed = 1) : state(static_cast<uint32_t>(static_cast<int64_t>(seed))) {}
  /** 0..1 (mulberry32, the same numbers as the browser game). */
  double next() {
    state += 0x6D2B79F5u;
    uint32_t t = (state ^ (state >> 15)) * (state | 1u);
    t ^= t + (t ^ (t >> 7)) * (t | 61u);
    return static_cast<double>(t ^ (t >> 14)) / 4294967296.0;
  }
  double range(double a, double b) { return a + (b - a) * next(); }
  /** Near-normal, bounded. */
  double norm() { double u = 0; for (int i = 0; i < 6; i++) u += next(); return (u - 3) * 1.4142; }
  int index(size_t n) { return static_cast<int>(std::floor(next() * static_cast<double>(n))); }
private:
  uint32_t state;
};

} // namespace fsh
