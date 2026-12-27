// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
#include "FshFigures.h"
#include <algorithm>
#include <cstring>

namespace fsh {

namespace {
float most(float a, double b) { return a > static_cast<float>(b) ? a : static_cast<float>(b); }
Placed inWorld(const Placed& local, const Vec3& at, const Frame& turn, double size) { return { at + apply(turn, local.o * size), mul(turn, local.f) }; }
}

Figure standIn(const PlayerInfo& info, int team, double x, double z, double h, const StandIn& v) {
  Spec s{}; SkateState k = v.skate; k.hand = info.hand; skateSpec(k, s); const double hd = info.hand;
  const Vec3 an = Vec3{ s[0], s[1], s[2] } + apply(rotY(s[spec::CY] * 0.75), { -hd * 0.21, 0.19, 0.35 });
  const Placed st = holdStick(s, { v.bladeSide * hd, 0, v.bladeForward }, hd, an, 0, 0), root{ { x, 0, z }, rotY(h) };
  Figure f; f.key = team * 100 + info.number; f.x = x; f.z = z; f.h = h; f.size = info.size > 0 ? info.size : 1; f.eyeYaw = v.eyeYaw; f.eyePitch = v.eyePitch; f.face = v.face;
  f.bones = solve(s, &root, v.look, false); f.hasStick = true; f.stick = inWorld(st, root.o, root.f, f.size); return f;
}
Figure goalieFigure(const Goalie& g, double x, double z, double h) {
  Figure f; f.key = g.key; f.kind = FigureKind::Goalie; f.who = &g; f.x = x; f.z = z; f.h = h; f.face = { 0, 0, 0.06, 0, 0, 0.3, 0 };
  if (g.bones) f.bones = *g.bones; if (g.stick) { f.hasStick = true; f.stick = *g.stick; } return f;
}
Figure goalieIn(Goalie& g, double x, double z, double h, Move move, const HeadLook& look) {
  g.x = x; g.z = z; g.h = h; g.vx = g.vz = 0; g.head.yaw = h + look.yaw; g.head.pitch = look.pitch; g.move = move; g.s = savePose(move); g.v.fill(0); g.bones.reset(); goaliePose(&g, kStep); return goalieFigure(g, x, z, h);
}
Figure officialIn(int i, double x, double z, double h) {
  Spec s{}; SkateState k; k.crouch = -0.03; k.pitch = -0.1; skateSpec(k, s); const Placed root{ { x, 0, z }, rotY(h) };
  Figure f; f.key = 900 + i; f.kind = FigureKind::Official; f.x = x; f.z = z; f.h = h; const PlayerInfo info = officialInfo(i); f.size = info.size > 0 ? info.size : 1; f.face = { 0, 0, 0.05, 0, 0, 0.2, 0 }; f.bones = solve(s, &root, { 0, 0.05, 0 }, false); return f;
}

void Seated::draw(std::vector<Figure>& out, Match& W, const std::vector<int>& onIce, double px, double pz, double t) {
  int k = 0;
  for (const Match::Seat& s : W.bench()) {
    if (!s.who || std::find(onIce.begin(), onIce.end(), s.who->key) != onIce.end()) continue;
    const Spec pose = benchPose(k++, t); const Placed root{ { s.x, s.y, s.z }, rotY(s.h) }; const double want = clampd(wrap(std::atan2(px - s.x, pz - s.z) - s.h), -1.25, 1.25);
    double& now = yaw.try_emplace(s.who->key, want).first->second; now += (want - now) * 0.08;
    Figure f; f.key = s.who->key; f.kind = s.goalie ? FigureKind::Goalie : FigureKind::Skater; f.who = s.who; f.x = s.x; f.z = s.z; f.h = s.h; f.size = s.goalie || !s.who->info || s.who->info->size <= 0 ? 1 : s.who->info->size;
    f.eyeYaw = clampd(want - now, -0.5, 0.5); f.eyePitch = 0.1; f.face = { 0, 0, 0.1, 0, 0, 0.2, 0 }; f.bones = solve(pose, &root, { now, 0.12, 0 }, s.goalie); out.push_back(f);
  }
}

// ---- faces ------------------------------------------------------------------------------------------------------
const char* const kFaceNames[kFaceShapes] = {
  "eyeBlinkLeft", "eyeBlinkRight", "eyeLookDownLeft", "eyeLookDownRight", "eyeLookInLeft", "eyeLookInRight", "eyeLookOutLeft", "eyeLookOutRight", "eyeLookUpLeft", "eyeLookUpRight", "eyeSquintLeft", "eyeSquintRight", "eyeWideLeft", "eyeWideRight",
  "jawForward", "jawLeft", "jawRight", "jawOpen", "mouthClose", "mouthFunnel", "mouthPucker", "mouthLeft", "mouthRight", "mouthSmileLeft", "mouthSmileRight", "mouthFrownLeft", "mouthFrownRight", "mouthDimpleLeft", "mouthDimpleRight", "mouthStretchLeft", "mouthStretchRight",
  "mouthRollLower", "mouthRollUpper", "mouthShrugLower", "mouthShrugUpper", "mouthPressLeft", "mouthPressRight", "mouthLowerDownLeft", "mouthLowerDownRight", "mouthUpperUpLeft", "mouthUpperUpRight", "browDownLeft", "browDownRight", "browInnerUp", "browOuterUpLeft", "browOuterUpRight",
  "cheekPuff", "cheekSquintLeft", "cheekSquintRight", "noseSneerLeft", "noseSneerRight", "tongueOut" };
namespace {
enum { BLINK = 0, DOWN = 2, IN_ = 4, OUT_ = 6, UP = 8, SQUINT = 10, WIDE = 12, JAW = 17, SMILE = 23, STRETCH = 29, PRESS = 35, LOWER = 37, UPPER = 39, BROW_DOWN = 41, BROW_IN = 43, BROW_OUT = 44, CHEEK = 47, SNEER = 49 };
}
void faceShapes(const Figure& f, const float* speech, float out[kFaceShapes]) {
  for (int i = 0; i < kFaceShapes; i++) out[i] = 0;
  const auto two = [&](int i, double v) { out[i] = most(out[i], v); out[i + 1] = most(out[i + 1], v); };
  const auto& e = f.face; double open = e[film::OPEN], smile = e[film::SMILE], grit = e[film::GRIT], brow = e[film::BROW], raise = e[film::RAISE];
  if (speech) { for (int i = 14; i < kFaceShapes; i++) out[i] = speech[i]; open *= 0.3; smile *= 0.5; grit *= 0.4; brow *= 0.5; }
  out[BLINK] = static_cast<float>(e[film::BLINK_L]); out[BLINK + 1] = static_cast<float>(e[film::BLINK_R]);
  out[JAW] = most(out[JAW], open); two(SMILE, smile * (1 - 0.45 * open)); two(CHEEK, smile * 0.6); two(STRETCH, grit * 0.55); two(PRESS, grit * 0.3 * (1 - open)); two(UPPER, grit * 0.35); two(LOWER, grit * 0.35); two(SNEER, grit * 0.45);
  two(BROW_DOWN, brow * 0.8); two(SQUINT, maxd(grit * 0.5, brow * 0.25)); out[BROW_IN] = most(out[BROW_IN], raise); two(BROW_OUT, raise); two(WIDE, raise * 0.7);
  // where the eyes point: yaw to his left is positive, pitch down is positive; the shapes turn them .60, .42 and .50 of a radian
  const double y = f.eyeYaw / 0.60, p = f.eyePitch; out[y > 0 ? OUT_ : IN_] = static_cast<float>(sat(std::fabs(y))); out[(y > 0 ? IN_ : OUT_) + 1] = static_cast<float>(sat(std::fabs(y))); if (p > 0) two(DOWN, sat(p / 0.50)); else two(UP, sat(-p / 0.42));
}

bool Speech::load(const std::vector<uint8_t>& d) { // "FSHF", frames a second, how many; then name length, name, frames, frames x 52 bytes
  takes.clear(); size_t at = 0; const auto u16 = [&]() -> int { if (at + 2 > d.size()) return -1; const int v = d[at] | d[at + 1] << 8; at += 2; return v; };
  if (d.size() < 8 || std::memcmp(d.data(), "FSHF", 4) != 0) return false; at = 4; rate = u16(); const int n = u16(); if (rate <= 0) return false;
  for (int i = 0; i < n; i++) { const int l = u16(); if (l < 0 || at + static_cast<size_t>(l) > d.size()) return false; const std::string id(d.begin() + static_cast<long>(at), d.begin() + static_cast<long>(at) + l); at += static_cast<size_t>(l); const int fr = u16(); const size_t size = static_cast<size_t>(fr < 0 ? 0 : fr) * kFaceShapes; if (fr < 0 || at + size > d.size()) return false; Take& t = takes[id]; t.frames = fr; t.data.assign(d.begin() + static_cast<long>(at), d.begin() + static_cast<long>(at + size)); at += size; }
  return true;
}
double Speech::seconds(const std::string& id) const { const auto t = takes.find(id); return t == takes.end() ? 0 : t->second.frames / rate; }
bool Speech::at(const std::string& id, double t, float out[kFaceShapes]) const {
  const auto f = takes.find(id); if (f == takes.end() || t < 0) return false; const Take& s = f->second; const double x = t * rate; const int i = static_cast<int>(x); if (i >= s.frames) return false; const float k = static_cast<float>(x - i);
  for (int c = 0; c < kFaceShapes; c++) { const float a = s.data[static_cast<size_t>(i * kFaceShapes + c)] / 255.0f, b = i + 1 < s.frames ? s.data[static_cast<size_t>((i + 1) * kFaceShapes + c)] / 255.0f : 0; out[c] = a + (b - a) * k; }
  return true;
}

} // namespace fsh
