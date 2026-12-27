// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
#pragma once
// The skeleton. A pose is a flat list of numbers (a Spec: where the hips, chest, ankles, hands and
// knees go), so any two poses blend by plain interpolation. solve() turns a spec into the 19 bone
// frames the models are skinned to. The goalie's pads and gloves meet the puck through these same
// bones: what you see is what makes the save.
#include "FshMath.h"

namespace fsh {

enum Bone {
  kHips, kSpine, kChest, kNeck, kHead, kClavL, kArmL, kForeL, kHandL, kClavR, kArmR, kForeR, kHandR,
  kThighL, kShinL, kFootL, kThighR, kShinR, kFootR, kBones
};
extern const char* const kBoneNames[kBones];

/** Where each part sits in a spec. */
namespace spec {
enum {
  P = 0, HY = 3, HP = 4, HR = 5,   // hips: place, yaw, pitch, roll
  CY = 6, CP = 7, CR = 8,          // chest: yaw, pitch, roll
  AL = 9, FL = 12,                 // left ankle; foot yaw, pitch, flat (1 on its blade, 0 follows the shin)
  AR = 15, FR = 18,
  KL = 21, KR = 24,                // which way each knee points
  HL = 27, HRT = 30,               // left and right wrists
  EL = 33, ER = 36,                // which way each elbow points
  LY = 39, LZ = 42, RY = 45, RZ = 48, // hands: finger direction and back of the hand
  PL = 51, PR = 54,                // which way the front of each shin (a goalie's pad) faces
  ST = 57,                         // a goalie's stick: where the heel wants to be
  N = 60
};
}
using Spec = std::array<double, spec::N>;
inline Vec3 get3(const Spec& s, int i) { return { s[i], s[i + 1], s[i + 2] }; }
inline void set3(Spec& s, int i, const Vec3& v) { s[i] = v.x; s[i + 1] = v.y; s[i + 2] = v.z; }

/** A spec from named parts; angles in degrees. What is left out keeps a plain standing pose. */
struct PoseParts {
  Vec3 hips{ 0, 0.86, 0 }, hipsRot{ 0, 14, 0 }, chestRot{ 0, 26, 0 };
  Vec3 ankL{ 0.15, 0.165, 0 }, ankR{ -0.15, 0.165, 0 }, footL{ 8, 0, 1 }, footR{ -8, 0, 1 };
  Vec3 kneeL{ 0.15, 0, 1 }, kneeR{ -0.15, 0, 1 };
  Vec3 handL{ 0.32, 0.9, 0.3 }, handR{ -0.32, 0.9, 0.3 }, elbowL{ 0.8, -0.5, -0.5 }, elbowR{ -0.8, -0.5, -0.5 };
  Vec3 fingL{ -0.1, -0.3, 0.9 }, backL{ 0.3, 0.9, 0.3 }, fingR{ 0.1, -0.3, 0.9 }, backR{ -0.3, 0.9, 0.3 };
  Vec3 padL{ 0, 0, 1 }, padR{ 0, 0, 1 }, heel{ -0.12, 0, 0.5 };
};
Spec makeSpec(const PoseParts& parts);
/** The other hand's version of a pose. */
Spec mirror(const Spec& s);
void mixSpec(Spec& out, const Spec& a, const Spec& b, double t);

struct Placed { Vec3 o; Frame f; };
struct Bones { std::array<Vec3, kBones> o; std::array<Frame, kBones> f; };
struct HeadLook { double yaw = 0, pitch = 0, roll = 0; };
/** Bones of a spec, in the space of root. look: the head, in the spec's own space. */
Bones solve(const Spec& s, const Placed* root, const HeadLook& look, bool goalie);

// ---- the stick -------------------------------------------------------------------------------------
constexpr double kSkaterLie = 47 * kDeg, kGoalieLie = 58 * kDeg;
constexpr double kStickTop = 1.37, kStickLow = 0.90;
/** The stick's own frame from its heel on the ice and the direction up its shaft. */
Placed stickFrame(const Vec3& heel, const Vec3& up, double lie = kSkaterLie);
/** Both hands on the stick for a blade at b (spec space). hand: +1 shoots left. anchor: where the top
 *  hand would like to be. Writes the wrists and hands into the spec; returns the stick. */
Placed holdStick(Spec& s, const Vec3& b, double hand, const Vec3& anchor, double oneHand, double slide);

// ---- skating ------------------------------------------------------------------------------------------
struct SkateState { double speed = 0, ax = 0, az = 0, phase = 0, drive = 0, back = 0, stop = 0, cross = 0, crouch = 0, twist = 0, hand = 1, pump = 0, pitch = 0; };
/** The spec of a skater from his moving state. */
void skateSpec(const SkateState& v, Spec& s);

// ---- set pieces ----------------------------------------------------------------------------------------
enum class Fall { Belly, Back, Side, Fours };
struct SetPoses { Spec belly, back, side, sideMirrored, kneel, fours, block, sit, cheer, stand; };
const SetPoses& setPoses();
const Spec& fallPose(Fall f);

enum class Signal {
  None, Arm, Offside, Icing, Washout, Goal, Whistle, Trip, Hook, Hold, Slash, Interference, Highstick, Rough, Board,
  Charge, Crosscheck, Delay, Head, TooMany, PenaltyShot, Catch, Drop
};
/** What an official's hands say, blended over his pose by k. */
void signalPose(Spec& s, Signal name, double t, double k);

} // namespace fsh
