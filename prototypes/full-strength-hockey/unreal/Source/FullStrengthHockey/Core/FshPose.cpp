// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
#include "FshPose.h"

namespace fsh {

using namespace spec;

const char* const kBoneNames[kBones] = { "hips", "spine", "chest", "neck", "head", "clavL", "armL", "foreL", "handL", "clavR", "armR", "foreR", "handR", "thighL", "shinL", "footL", "thighR", "shinR", "footR" };

namespace {
// how long the bones are, in metres
constexpr double kThigh = 0.44, kShin = 0.43, kUpper = 0.30, kFore = 0.27, kHipX = 0.10, kSpineLen = 0.13, kChestLen = 0.17, kNeckLen = 0.215, kHeadLen = 0.10, kShoulderX = 0.195, kShoulderY = 0.138;
constexpr double kRestTurn = 0.782; // how the modelled hands already lie to their forearms

struct Limb { Vec3 mid, end; };
/** Two bones from a to t: the middle joint, bent towards the pole. */
Limb limb(const Vec3& a, const Vec3& t, double l1, double l2, const Vec3& pole) {
  Vec3 d = t - a; double l = len(d);
  const double most = (l1 + l2) * 0.998, least = std::fabs(l1 - l2) + 0.02;
  d = l > 1e-6 ? d * (1 / l) : Vec3{ 0, -1, 0 };
  l = clampd(l, least, most);
  const double c = (l1 * l1 + l * l - l2 * l2) / (2 * l1 * l), h = l1 * std::sqrt(maxd(0, 1 - c * c));
  Vec3 p = mad(pole, d, -dot(pole, d));
  if (len(p) < 1e-4) p = mad(Vec3{ 0, 0, 1 }, d, -d.z);
  p = unit(p);
  return { mad(a, d, l1 * c) + p * h, mad(a, d, l) };
}

/** A forearm turns with its hand, about its own length: it takes the larger half of the turn, the wrist the rest. */
Frame pronate(const Frame& f, const Frame& h, double q) {
  const Vec3 y = f.y, z = f.z, x = cross(y, z), hy = h.y; const double c = dot(hy, y);
  if (c < -0.94) return f;
  const Vec3 k = cross(hy, y), hz = h.z; const double d = dot(k, hz) / (1 + c);
  const Vec3 kz = cross(k, hz), n = (hz * c + kz) + k * d; // the hand swung straight on to the forearm
  const double a = 0.56 * wrap(fatan2(dot(n, x), dot(n, z)) + q * kRestTurn) * sat((c + 0.94) / 0.5);
  return frameAlong(y, z * fcos(a) + x * fsin(a));
}

struct HandParts { double q; int clav, arm, fore, hand, wrist, elbow, fingers, back; };
const HandParts kHandParts[2] = { { 1, kClavL, kArmL, kForeL, kHandL, HL, EL, LY, LZ }, { -1, kClavR, kArmR, kForeR, kHandR, HRT, ER, RY, RZ } };
struct LegParts { double q; int thigh, shin, foot, ankle, flat, knee, pad; };
const LegParts kLegParts[2] = { { 1, kThighL, kShinL, kFootL, AL, FL, KL, PL }, { -1, kThighR, kShinR, kFootR, AR, FR, KR, PR } };
} // namespace

// ---- specs -------------------------------------------------------------------------------------------
Spec makeSpec(const PoseParts& o) {
  Spec s{};
  const auto put = [&s](int i, const Vec3& v, double k = 1) { s[i] = v.x * k; s[i + 1] = v.y * k; s[i + 2] = v.z * k; };
  put(P, o.hips); put(HY, o.hipsRot, kDeg); put(CY, o.chestRot, kDeg); put(AL, o.ankL); put(AR, o.ankR);
  s[FL] = o.footL.x * kDeg; s[FL + 1] = o.footL.y * kDeg; s[FL + 2] = o.footL.z;
  s[FR] = o.footR.x * kDeg; s[FR + 1] = o.footR.y * kDeg; s[FR + 2] = o.footR.z;
  put(KL, o.kneeL); put(KR, o.kneeR); put(HL, o.handL); put(HRT, o.handR); put(EL, o.elbowL); put(ER, o.elbowR);
  put(LY, o.fingL); put(LZ, o.backL); put(RY, o.fingR); put(RZ, o.backR); put(PL, o.padL); put(PR, o.padR); put(ST, o.heel);
  return s;
}

Spec mirror(const Spec& s) {
  static const int pairs[7][2] = { { AL, AR }, { KL, KR }, { HL, HRT }, { EL, ER }, { LY, RY }, { LZ, RZ }, { PL, PR } };
  Spec m = s;
  m[P] = -s[P]; m[ST] = -s[ST];
  for (const int i : { HY, HR, CY, CR }) m[i] = -s[i];
  for (const auto& w : pairs) for (int j = 0; j < 3; j++) { const double q = j ? 1 : -1; m[w[0] + j] = q * s[w[1] + j]; m[w[1] + j] = q * s[w[0] + j]; }
  m[FL] = -s[FR]; m[FR] = -s[FL]; m[FL + 1] = s[FR + 1]; m[FR + 1] = s[FL + 1]; m[FL + 2] = s[FR + 2]; m[FR + 2] = s[FL + 2];
  return m;
}
void mixSpec(Spec& out, const Spec& a, const Spec& b, double t) { for (int i = 0; i < N; i++) out[i] = a[i] + (b[i] - a[i]) * t; }

// ---- from a spec to bones ------------------------------------------------------------------------------
Bones solve(const Spec& s, const Placed* root, const HeadLook& look, bool goalie) {
  Bones b; auto& o = b.o; auto& f = b.f;
  const Frame hf = mul(rotY(s[HY]), mul(rotX(s[HP]), rotZ(s[HR])));
  const Frame cf = mul(rotY(s[CY]), mul(rotX(s[CP]), rotZ(s[CR])));
  const Frame sf = mul(rotY((s[HY] + s[CY]) / 2), mul(rotX((s[HP] + s[CP]) / 2), rotZ((s[HR] + s[CR]) / 2)));
  o[kHips] = get3(s, P); f[kHips] = hf;
  o[kSpine] = o[kHips] + apply(hf, { 0, kSpineLen, 0 }); f[kSpine] = sf;
  o[kChest] = o[kSpine] + apply(sf, { 0, kChestLen, 0 }); f[kChest] = cf;
  o[kNeck] = o[kChest] + apply(cf, { 0, kNeckLen, 0 });
  // the neck shares the turn between the chest and the head
  const double ny = mix(s[CY], s[CY] + wrap(look.yaw - s[CY]), 0.45), np = mix(s[CP], look.pitch, 0.5);
  f[kNeck] = mul(rotY(ny), mul(rotX(np), rotZ(s[CR] * 0.5)));
  o[kHead] = o[kNeck] + apply(f[kNeck], { 0, kHeadLen, 0 });
  f[kHead] = mul(rotY(look.yaw), mul(rotX(look.pitch), rotZ(look.roll)));
  for (const HandParts& h : kHandParts) {
    Vec3 sh = o[kChest] + apply(cf, { h.q * kShoulderX, kShoulderY, 0 });
    const Vec3 w = get3(s, h.wrist), reach = w - sh; const double l = len(reach), over = l - 0.50;
    if (over > 0) sh = mad(sh, reach, mind(0.085, over * 0.55) / l); // the shoulder goes with a long reach
    o[h.clav] = o[kChest] + apply(cf, { h.q * 0.03, 0.135, 0.03 });
    f[h.clav] = frameAlong(sh - o[h.clav], cf.z);
    const Limb a = limb(sh, w, kUpper, kFore, get3(s, h.elbow));
    const Vec3 ua = unit(a.mid - sh), fa = unit(a.end - a.mid); const double d = dot(fa, ua);
    const bool straight = std::fabs(d) > 0.999;
    o[h.arm] = sh; f[h.arm] = frameAlong(ua, straight ? cf.z : mad(fa, ua, -d));
    o[h.fore] = a.mid; f[h.fore] = frameAlong(fa, straight ? cf.z : mad(ua * -1, fa, d));
    o[h.hand] = a.end; f[h.hand] = frameAlong(get3(s, h.fingers), get3(s, h.back));
    f[h.fore] = pronate(f[h.fore], f[h.hand], h.q);
  }
  for (const LegParts& g : kLegParts) {
    const Vec3 hp = o[kHips] + apply(hf, { g.q * kHipX, -0.03, 0 }), pole = get3(s, g.knee);
    const Limb a = limb(hp, get3(s, g.ankle), kThigh, kShin, pole);
    o[g.thigh] = hp; f[g.thigh] = frameAlong(a.mid - hp, pole);
    const Vec3 sd = unit(a.end - a.mid);
    o[g.shin] = a.mid; f[g.shin] = frameAlong(sd, goalie ? get3(s, g.pad) : pole);
    o[g.foot] = a.end;
    const double flat = s[g.flat + 2]; const Frame ff = mul(rotY(s[g.flat]), rotX(s[g.flat + 1]));
    if (flat > 0.98) f[g.foot] = ff;
    else { // off its blade the foot follows the shin
      const Vec3 up = unit(mix(sd * -1, ff.y, flat)), toe = mix(goalie ? get3(s, g.pad) : f[g.shin].z, ff.z, flat);
      f[g.foot] = frameAlong(up, toe);
    }
  }
  if (root) for (int i = 0; i < kBones; i++) { o[i] = root->o + apply(root->f, o[i]); f[i] = mul(root->f, f[i]); }
  return b;
}

// ---- the stick -------------------------------------------------------------------------------------------
Placed stickFrame(const Vec3& heel, const Vec3& u, double lie) {
  const double hx = -u.x, hz = -u.z, hl = hyp(hx, hz);
  const Vec3 h = hl > 1e-4 ? Vec3{ hx / hl, 0, hz / hl } : Vec3{ 0, 0, 1 };
  const double e = fatan2(u.y, hl), d = e - lie, c = fcos(d), n = fsin(d);
  return { { heel.x, heel.y + maxd(0, n) * 0.26, heel.z }, { { h.x * c, -n, h.z * c }, { h.x * n, c, h.z * n }, { -h.z, 0, h.x } } };
}

namespace {
struct Grip { Vec3 w, y, z; };
/** A hand round the shaft at g. side: +1 left hand. d: down the shaft. y0: roughly where the fingers close from. */
Grip gripHand(const Vec3& g, const Vec3& d, double side, Vec3 y) {
  const Vec3 x = side > 0 ? d : d * -1;
  y = mad(y, x, -dot(y, x));
  if (len(y) < 0.02) y = cross(x, { 0, 1, 0 });
  y = unit(y);
  const Vec3 z = cross(x, y);
  return { g - apply(Frame{ x, y, z }, { 0, 0.088, -0.036 }), y, z };
}
} // namespace

Placed holdStick(Spec& s, const Vec3& b, double hand, const Vec3& anchor, double oneHand, double slide) {
  const double len0 = kStickTop, ax = anchor.x, az = anchor.z;
  double y = anchor.y, dh = hyp(ax - b.x, az - b.z), k = 1;
  const double dy0 = y - b.y, want = std::sqrt(maxd(0, len0 * len0 - dy0 * dy0));
  // keep the shaft's length: raise or lower the hand first, then slide it towards the blade
  if (dh > 1e-4) {
    const double yy = b.y + std::sqrt(maxd(0.05, len0 * len0 - dh * dh)), ny = clampd(yy, y - 0.16, y + 0.20);
    const double h2 = std::sqrt(maxd(0.01, len0 * len0 - (ny - b.y) * (ny - b.y)));
    y = ny; k = h2 / dh;
  } else { dh = 1e-4; k = want / dh; }
  const Vec3 t{ b.x + (ax - b.x) * k, y, b.z + (az - b.z) * k };
  const Vec3 u = unit(t - b), d = u * -1, chest{ s[P], s[P + 1] + 0.42, s[P + 2] + 0.12 };
  const double top = -hand;
  const Grip tw = gripHand(t, d, top, t - (chest + Vec3{ top * 0.26, 0.02, -0.05 }));
  const auto put = [&s](double side, const Grip& g) { set3(s, side > 0 ? HL : HRT, g.w); set3(s, side > 0 ? LY : RY, g.y); set3(s, side > 0 ? LZ : RZ, g.z); };
  put(top, tw);
  set3(s, top > 0 ? EL : ER, { top * 0.75, -0.25, -0.75 });
  if (oneHand < 1) {
    const Grip lw = gripHand(mad(b, u, kStickLow + slide), d, hand, { -hand * 0.30, -1, -0.10 }); // the lower hand's fingers close from below
    const int iw = hand > 0 ? HL : HRT, iy = hand > 0 ? LY : RY, iz = hand > 0 ? LZ : RZ;
    if (oneHand > 0) {
      set3(s, iw, mix(lw.w, get3(s, iw), oneHand)); set3(s, iy, mix(lw.y, get3(s, iy), oneHand)); set3(s, iz, mix(lw.z, get3(s, iz), oneHand));
    } else put(hand, lw);
    set3(s, hand > 0 ? EL : ER, { hand * 0.8, -0.65, -0.2 });
  }
  return stickFrame(b, u);
}

// ---- skating ------------------------------------------------------------------------------------------------
namespace {
struct Stride { double x, z, y, yaw; };
/** One leg of the forward stride at phase p (0..1): out and back on the edge, then recover under the body. */
Stride stride(double p, double amp) {
  p -= std::floor(p);
  if (p < 0.55) {
    const double k = p / 0.55, e = k * k * (3 - 2 * k);
    return { 0.075 + amp * 0.42 * fpow(e, 1.4), amp * (0.17 - 0.66 * e), 0, 0.07 + amp * 0.72 * e };
  }
  const double k = (p - 0.55) / 0.45, e = k * k * (3 - 2 * k);
  return { 0.075 + amp * 0.42 * (1 - e), amp * (-0.49 + 0.66 * e), amp * 0.105 * fsin(kPi * mind(1, k * 1.05)), 0.07 + amp * 0.72 * (1 - e) * (1 - e) };
}
} // namespace

void skateSpec(const SkateState& v, Spec& s) {
  const double amp = v.drive * (1 - v.back) * (1 - std::fabs(v.stop)), sp = sat(v.speed / 9);
  const double lx = clampd(v.ax / 9.81, -0.85, 0.85), lz = clampd(v.az / 9.81, -0.6, 0.45);
  const double crouch = 0.05 + 0.06 * v.drive + 0.05 * std::fabs(v.stop) + 0.06 * v.back + 0.10 * mind(1, std::fabs(lx)) + v.crouch;
  const double H = 0.94 - crouch, w = fsin(v.phase * kTau), w2 = fsin(v.phase * kTau * 2);
  // hips over the feet, leaning into the turn and against the stop
  const double ul = 1 / hyp(lx, 1, lz), sway = -0.055 * amp * w;
  const Vec3 up{ lx * ul, ul, lz * ul }, base{ -lx * 0.34, 0, -lz * 0.30 };
  s[P] = base.x + up.x * H + sway * 0.9;
  s[P + 1] = up.y * H + 0.012 * amp * w2;
  s[P + 2] = base.z + up.z * H - 0.10 - 0.05 * v.drive + (v.back != 0 ? -0.05 : 0);
  const double roll = -fatan(lx), pit = fatan(lz);
  s[HY] = -0.11 * amp * w + v.stop * 0.95 + v.twist * 0.35;
  s[HP] = (16 + 15 * v.drive * (1 - v.back) - 3 * v.back) * kDeg + pit * 0.6;
  s[HR] = roll * 0.9 + 0.07 * amp * w;
  s[CY] = 0.10 * amp * w + v.twist + v.stop * 0.30;
  s[CP] = (27 + 20 * v.drive * (1 - v.back) - 6 * v.back + 5 * sp) * kDeg + pit * 0.5 + v.pitch;
  s[CR] = roll * 0.72 - 0.05 * amp * w;
  struct Leg { double q; int ankle, foot, knee; double ph; };
  const Leg legs[2] = { { 1, AL, FL, KL, v.phase }, { -1, AR, FR, KR, v.phase + 0.5 } };
  for (const Leg& g : legs) {
    const double q = g.q, ph = g.ph; const Stride r = stride(ph, amp);
    double x = q * r.x, z = r.z, y = r.y, yaw = q * r.yaw, pitch = 0;
    const double glide = (1 - amp) * (1 - std::fabs(v.stop));
    x += q * 0.075 * glide; z += q * 0.055 * glide * orOne(v.hand);
    if (v.back > 0.02) { // C-cuts: out and round, blades never leave the ice
      const double a = ph * kTau, d = v.drive * v.back;
      x += q * d * (0.13 + 0.16 * fsin(a)); z += d * 0.17 * fcos(a); yaw += -q * d * 0.45 * fcos(a) * -1;
    }
    const double c = v.cross; // crossovers: the outside foot steps over the inside one
    if (std::fabs(c) > 0.05) {
      const bool out = sgn(c) == -q; const double k = 0.5 - 0.5 * fcos(ph * kTau), m = std::fabs(c);
      if (out) { x = mix(x, -q * 0.20, k * m); z = mix(z, 0.20, k * m); y = maxd(y, 0.10 * m * fsin(kPi * sat(k * 1.1)) * (1 - k * 0.6)); }
      else { x = mix(x, -q * 0.24, k * m); z = mix(z, -0.18, k * m); }
      yaw = mix(yaw, c * 0.20, m);
    }
    const double st = std::fabs(v.stop);
    if (st > 0.01) { // a hockey stop: blades across the motion, one ahead of the other
      const double t = sgn(v.stop);
      x = mix(x, q * 0.13 + (q == t ? 0.02 : 0), st); z = mix(z, q == t ? -0.02 : 0.24, st); y *= 1 - st;
      yaw = mix(yaw, t * 1.32, st);
    }
    x += base.x; z += base.z + 0.02;
    const double tilt = roll * 0.75;
    set3(s, g.ankle, { x + fsin(-tilt) * 0.165, y + 0.165 * fcos(tilt), z });
    if (amp > 0.2 && y > 0.02) pitch = 0.35 * amp;
    s[g.foot] = yaw; s[g.foot + 1] = pitch; s[g.foot + 2] = 1;
    set3(s, g.knee, { q * 0.22 + fsin(yaw) * 0.55 + lx * 0.2, 0.05, 1 });
  }
  // free arms: they pump with the stride
  struct Arm { double q; int wrist, elbow, fingers, back; double way; };
  const Arm arms[2] = { { 1, HL, EL, LY, LZ, -1 }, { -1, HRT, ER, RY, RZ, 1 } };
  for (const Arm& r : arms) {
    const double q = r.q, a = w * r.way * v.pump * amp;
    const Vec3 p{ q * (0.33 + 0.05 * v.pump) - 0.06 * a * q, 0.20 + 0.10 * std::fabs(a), 0.20 + 0.30 * a };
    set3(s, r.wrist, Vec3{ s[P], s[P + 1], s[P + 2] } + apply(rotY(s[CY] * 0.6), p));
    set3(s, r.elbow, { q * 0.55, -0.35, -0.8 });
    set3(s, r.fingers, { -q * 0.15, -0.15 + 0.4 * a, 0.95 }); set3(s, r.back, { q * 0.85, 0.45, 0.1 });
  }
  set3(s, PL, { 0, 0, 1 }); set3(s, PR, { 0, 0, 1 });
}

// ---- set pieces for skaters and officials ------------------------------------------------------------------
const SetPoses& setPoses() {
  static const SetPoses poses = [] {
    SetPoses p;
    p.belly = makeSpec({ .hips = { 0, 0.17, -0.12 }, .hipsRot = { 0, 86, 4 }, .chestRot = { 6, 74, 0 }, .ankL = { 0.26, 0.11, -0.92 }, .ankR = { -0.20, 0.10, -0.95 }, .footL = { 0, 60, 0 }, .footR = { 0, 60, 0 }, .kneeL = { 0.4, -1, 0.2 }, .kneeR = { -0.4, -1, 0.2 }, .handL = { 0.36, 0.08, 0.62 }, .handR = { -0.34, 0.08, 0.72 }, .elbowL = { 1, 0.3, -0.2 }, .elbowR = { -1, 0.3, -0.2 }, .fingL = { 0.1, 0, 1 }, .backL = { 0, 1, 0 }, .fingR = { -0.1, 0, 1 }, .backR = { 0, 1, 0 } });
    p.back = makeSpec({ .hips = { 0, 0.16, 0.05 }, .hipsRot = { 0, -78, -6 }, .chestRot = { -8, -66, 5 }, .ankL = { 0.24, 0.34, 0.78 }, .ankR = { -0.22, 0.12, 0.88 }, .footL = { 10, -30, 0 }, .footR = { -10, -40, 0 }, .kneeL = { 0.3, 1, 0.2 }, .kneeR = { -0.3, 1, 0.1 }, .handL = { 0.55, 0.14, -0.25 }, .handR = { -0.52, 0.12, -0.30 }, .elbowL = { 0.6, -0.6, -0.3 }, .elbowR = { -0.6, -0.6, -0.3 }, .fingL = { 0.7, 0.2, 0 }, .backL = { 0, -0.4, -1 }, .fingR = { -0.7, 0.2, 0 }, .backR = { 0, -0.4, -1 } });
    p.side = makeSpec({ .hips = { 0.02, 0.19, 0 }, .hipsRot = { 0, 20, 82 }, .chestRot = { 0, 22, 70 }, .ankL = { 0.78, 0.26, 0.20 }, .ankR = { 0.80, 0.10, -0.18 }, .footL = { 40, 0, 0 }, .footR = { 30, 0, 0 }, .kneeL = { 0, 0.2, 1 }, .kneeR = { 0, 0, 1 }, .handL = { -0.30, 0.34, 0.34 }, .handR = { -0.72, 0.08, 0.20 }, .elbowL = { 0, 1, -0.3 }, .elbowR = { 0, 0.2, -1 }, .fingL = { -0.8, -0.2, 0.5 }, .backL = { 0, 0.9, 0.4 }, .fingR = { -1, 0, 0.2 }, .backR = { 0, 1, 0 } });
    p.kneel = makeSpec({ .hips = { 0, 0.56, -0.05 }, .hipsRot = { 0, 22, 0 }, .chestRot = { 0, 40, 0 }, .ankL = { 0.15, 0.165, 0.32 }, .ankR = { -0.14, 0.12, -0.42 }, .footL = { 5, 0, 1 }, .footR = { 0, 65, 0.2 }, .kneeL = { 0.2, 0.4, 1 }, .kneeR = { -0.1, -0.5, 1 }, .handL = { 0.24, 0.62, 0.44 }, .handR = { -0.28, 0.40, 0.44 }, .fingL = { 0, -0.8, 0.5 }, .backL = { 0.3, 0.5, 0.8 }, .fingR = { 0, -0.8, 0.5 }, .backR = { -0.3, 0.5, 0.8 } });
    p.fours = makeSpec({ .hips = { 0, 0.50, -0.16 }, .hipsRot = { 0, 66, 0 }, .chestRot = { 0, 78, 0 }, .ankL = { 0.17, 0.11, -0.55 }, .ankR = { -0.15, 0.11, -0.50 }, .footL = { 0, 60, 0 }, .footR = { 0, 60, 0 }, .kneeL = { 0.1, -1, 0.6 }, .kneeR = { -0.1, -1, 0.6 }, .handL = { 0.24, 0.09, 0.46 }, .handR = { -0.24, 0.09, 0.50 }, .elbowL = { 1, 0.2, -0.6 }, .elbowR = { -1, 0.2, -0.6 }, .fingL = { 0, 0, 1 }, .backL = { 0, 1, 0 }, .fingR = { 0, 0, 1 }, .backR = { 0, 1, 0 } });
    p.block = makeSpec({ .hips = { 0.10, 0.20, 0 }, .hipsRot = { 0, 14, 76 }, .chestRot = { 0, 14, 58 }, .ankL = { 0.86, 0.14, 0.16 }, .ankR = { 0.90, 0.10, -0.06 }, .footL = { 50, 0, 0 }, .footR = { 50, 0, 0 }, .kneeL = { 0, 0.3, 1 }, .kneeR = { 0, 0, 1 }, .handL = { -0.10, 0.62, 0.32 }, .handR = { -0.66, 0.10, 0.24 }, .elbowL = { 0.2, 1, -0.3 }, .elbowR = { 0, 0.2, -1 }, .fingL = { -0.2, 0.8, 0.5 }, .backL = { 0, -0.3, -0.9 }, .fingR = { -1, 0, 0.1 }, .backR = { 0, 1, 0 } });
    p.sit = makeSpec({ .hips = { 0, 0.60, -0.06 }, .hipsRot = { 0, 8, 0 }, .chestRot = { 0, 20, 0 }, .ankL = { 0.17, 0.165, 0.42 }, .ankR = { -0.17, 0.165, 0.42 }, .footL = { 10, 0, 1 }, .footR = { -10, 0, 1 }, .kneeL = { 0.2, 1, 0.5 }, .kneeR = { -0.2, 1, 0.5 }, .handL = { 0.14, 0.84, 0.44 }, .handR = { -0.16, 0.78, 0.42 }, .elbowL = { 0.9, -0.4, -0.2 }, .elbowR = { -0.9, -0.4, -0.2 }, .fingL = { -0.8, 0, 0.6 }, .backL = { 0.4, 0.7, 0.5 }, .fingR = { 0.8, 0, 0.6 }, .backR = { -0.4, 0.7, 0.5 } });
    p.cheer = makeSpec({ .hips = { 0, 0.93, 0 }, .hipsRot = { 0, -2, 0 }, .chestRot = { 0, -10, 0 }, .handL = { 0.36, 1.98, 0.10 }, .handR = { -0.40, 1.96, 0.05 }, .elbowL = { 1, 0, -0.2 }, .elbowR = { -1, 0, -0.2 }, .fingL = { 0.1, 1, 0 }, .backL = { 0, 0, -1 }, .fingR = { -0.1, 1, 0 }, .backR = { 0, 0, -1 } });
    p.stand = makeSpec({ .hips = { 0, 0.98, -0.01 }, .hipsRot = { 0, 3, 0 }, .chestRot = { 0, 6, 0 }, .ankL = { 0.14, 0.165, 0 }, .ankR = { -0.14, 0.165, 0 }, .handL = { 0.30, 0.84, 0.14 }, .handR = { -0.30, 0.84, 0.14 }, .elbowL = { 0.6, -0.3, -0.8 }, .elbowR = { -0.6, -0.3, -0.8 }, .fingL = { 0, -1, 0.2 }, .backL = { 1, 0, 0.2 }, .fingR = { 0, -1, 0.2 }, .backR = { -1, 0, 0.2 } });
    p.sideMirrored = mirror(p.side);
    return p;
  }();
  return poses;
}
const Spec& fallPose(Fall f) {
  const SetPoses& p = setPoses();
  return f == Fall::Belly ? p.belly : f == Fall::Back ? p.back : f == Fall::Side ? p.side : p.fours;
}

namespace {
/** Wrists above the hips and finger directions; a side that is left out keeps doing what it did. */
struct Sign { bool left = false, right = false; Vec3 l{}, r{}, fl{}, fr{}; };
Sign bothHands(const Vec3& l, const Vec3& r, const Vec3& fl, const Vec3& fr) { return { true, true, l, r, fl, fr }; }
Sign rightHand(const Vec3& r, const Vec3& fr) { Sign s; s.right = true; s.r = r; s.fr = fr; return s; }
Sign leftHand(const Vec3& l, const Vec3& fl) { Sign s; s.left = true; s.l = l; s.fl = fl; return s; }

Sign signOf(Signal name, double t) {
  switch (name) {
    case Signal::Arm: return rightHand({ -0.26, 1.06, 0.06 }, { 0, 1, 0 });                 // a delayed call
    case Signal::Offside: return rightHand({ -0.34, 0.62, 0.52 }, { -0.1, 0.35, 1 });       // pointing along the line
    case Signal::Icing: return bothHands({ -0.10, 0.42, 0.30 }, { 0.10, 0.46, 0.32 }, { -1, 0.2, 0 }, { 1, 0.2, 0 }); // arms folded
    case Signal::Washout: { const double a = mind(1, t * 3.2); return bothHands({ 0.16 + 0.50 * a, 0.50, 0.28 - 0.16 * a }, { -0.16 - 0.50 * a, 0.50, 0.28 - 0.16 * a }, { 1, 0, 0.1 }, { -1, 0, 0.1 }); }
    case Signal::Goal: return rightHand({ -0.10, 0.36, 0.56 }, { 0, -0.35, 1 });            // pointing at the net
    case Signal::Whistle: return rightHand({ -0.05, 0.66, 0.24 }, { 0.3, 0.9, 0.1 });
    case Signal::Trip: return leftHand({ 0.18, -0.24 + 0.10 * fsin(t * 9), 0.28 }, { -0.3, -0.7, 0.5 });
    case Signal::Hook: { const double a = 0.10 * fsin(t * 9); return bothHands({ 0.14, 0.24, 0.36 + a }, { -0.14, 0.24, 0.36 + a }, { 0, 0.2, 1 }, { 0, 0.2, 1 }); }
    case Signal::Hold: return bothHands({ 0.02, 0.44, 0.34 }, { -0.05, 0.36, 0.32 }, { -0.6, 0.6, 0.4 }, { 0.9, 0.1, 0.2 });
    case Signal::Slash: return bothHands({ 0.02, 0.30, 0.38 }, { -0.05, 0.34 + 0.12 * std::fabs(fsin(t * 8)), 0.34 }, { -0.4, 0, 1 }, { 0.9, 0, 0.3 });
    case Signal::Interference: return bothHands({ -0.10, 0.52, 0.28 }, { 0.10, 0.52, 0.30 }, { -0.5, 0.8, 0 }, { 0.5, 0.8, 0 });
    case Signal::Highstick: return bothHands({ 0.02, 0.78, 0.24 }, { -0.03, 0.66, 0.26 }, { -0.3, 0.9, 0.2 }, { 0.3, 0.9, 0.2 });
    case Signal::Rough: return rightHand({ -0.30 - 0.20 * std::fabs(fsin(t * 5)), 0.46, 0.30 }, { -1, 0, 0.2 });
    case Signal::Board: return bothHands({ 0.06, 0.40, 0.34 }, { -0.06 - 0.12 * std::fabs(fsin(t * 7)), 0.40, 0.32 }, { -0.6, 0.6, 0.4 }, { 1, 0, 0 });
    case Signal::Charge: return bothHands({ 0.05, 0.42 + 0.07 * fsin(t * 9), 0.34 + 0.07 * fcos(t * 9) }, { -0.05, 0.42 - 0.07 * fsin(t * 9), 0.34 - 0.07 * fcos(t * 9) }, { -1, 0, 0.2 }, { 1, 0, 0.2 });
    case Signal::Crosscheck: { const double a = 0.12 * std::fabs(fsin(t * 6)); return bothHands({ 0.14, 0.42, 0.28 + a }, { -0.14, 0.42, 0.28 + a }, { -0.1, 0.2, 1 }, { 0.1, 0.2, 1 }); }
    case Signal::Delay: return rightHand({ -0.30, 0.40, 0.42 }, { -0.2, 0.1, 1 });
    case Signal::Head: return rightHand({ -0.16, 0.74, 0.14 }, { 0.5, 0.6, -0.2 });
    case Signal::TooMany: return bothHands({ 0.05, 0.50, 0.40 }, { -0.05, 0.50, 0.40 }, { 0, 1, 0.2 }, { 0, 1, 0.2 });
    case Signal::PenaltyShot: return bothHands({ 0.05, 0.98, 0.10 }, { -0.05, 1.0, 0.10 }, { -0.5, 0.8, 0 }, { 0.5, 0.8, 0 });
    case Signal::Catch: return bothHands({ 0.16, 0.34, 0.44 }, { -0.16, 0.34, 0.44 }, { 0, 0.5, 0.8 }, { 0, 0.5, 0.8 });
    case Signal::Drop: return bothHands({ 0.20, 0.20, 0.12 }, { -0.02, 0.02, 0.62 }, { 0, -0.6, 0.7 }, { 0, -0.8, 0.5 });
    case Signal::None: break;
  }
  return {};
}
} // namespace

void signalPose(Spec& s, Signal name, double t, double k) {
  if (name == Signal::None || k <= 0) return;
  const Sign g = signOf(name, t); const Vec3 h = get3(s, P); const Frame y = rotY(s[CY] * 0.5); const double e = ease(k);
  const auto blend = [&s, e](int i, const Vec3& to) { set3(s, i, mix(get3(s, i), to, e)); };
  if (g.left) { blend(HL, h + apply(y, g.l)); blend(LY, g.fl); blend(LZ, { 0.4, 0.2, -0.9 }); blend(EL, { 0.9, -0.4, -0.1 }); }
  if (g.right) { blend(HRT, h + apply(y, g.r)); blend(RY, g.fr); blend(RZ, { -0.4, 0.2, -0.9 }); blend(ER, { -0.9, -0.4, -0.1 }); }
}

} // namespace fsh
