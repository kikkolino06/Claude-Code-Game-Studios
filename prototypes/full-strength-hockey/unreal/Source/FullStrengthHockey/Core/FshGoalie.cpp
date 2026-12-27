// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
// Goalies. He follows the puck with his head, holds his angle, reads a shot after a human delay,
// and picks the save a pro would for that spot, distance and time. Every move below is a pose of
// the skeleton in FshPose, reached no faster than a goalie's legs and hands go; the puck then
// meets his real pads, glove, blocker, stick and body where they are at that moment.
// All thinking is done as if he caught with his left hand: x > 0 is always the glove side.
#include "FshMatch.h"

namespace fsh {

using namespace rink;
using namespace spec;

namespace {

// ---- the moves ------------------------------------------------------------------------------
struct SavePoses {
  Spec list[static_cast<int>(Move::Count)];
  SavePoses() {
    PoseParts feet;
    feet.fingL = { 0.45, 0.65, 0.35 }; feet.backL = { -0.15, 0.25, -1 }; feet.fingR = { -0.42, -0.82, 0.30 }; feet.backR = { 0, 0.10, 1 };
    // legs of the butterfly: knees together on the ice, shins flared, pads square to the shooter
    PoseParts knees = feet;
    knees.ankL = { 0.585, 0.13, 0.14 }; knees.ankR = { -0.585, 0.13, 0.14 }; knees.footL = { 0, 0, 0 }; knees.footR = { 0, 0, 0 };
    knees.kneeL = { -0.606, -0.497, 0.619 }; knees.kneeR = { 0.606, -0.497, 0.619 }; knees.padL = { 0.12, 0, 1 }; knees.padR = { -0.12, 0, 1 };
    const auto add = [this](Move m, PoseParts p, void (*change)(PoseParts&)) { change(p); list[static_cast<int>(m)] = makeSpec(p); };
    add(Move::Stance, feet, [](PoseParts& p) { p.hips = { 0, 0.74, -0.16 }; p.hipsRot = { 0, 34, 0 }; p.chestRot = { 0, 44, 0 }; p.ankL = { 0.37, 0.165, 0.02 }; p.ankR = { -0.37, 0.165, 0.02 }; p.footL = { 16, 0, 1 }; p.footR = { -16, 0, 1 }; p.kneeL = { -0.28, 0, 1 }; p.kneeR = { 0.28, 0, 1 }; p.handL = { 0.47, 0.70, 0.30 }; p.handR = { -0.43, 0.66, 0.30 }; p.heel = { -0.10, 0, 0.50 }; p.padL = { 0.12, 0, 1 }; p.padR = { -0.12, 0, 1 }; });
    add(Move::Tall, feet, [](PoseParts& p) { p.hips = { 0, 0.965, -0.05 }; p.hipsRot = { 0, 8, 0 }; p.chestRot = { 0, 13, 0 }; p.ankL = { 0.215, 0.165, 0 }; p.ankR = { -0.215, 0.165, 0 }; p.footL = { 10, 0, 1 }; p.footR = { -10, 0, 1 }; p.kneeL = { 0, 0, 1 }; p.kneeR = { 0, 0, 1 }; p.handL = { 0.40, 0.84, 0.17 }; p.handR = { -0.36, 0.88, 0.22 }; p.heel = { 0.02, 0, 0.50 }; p.padL = { 0.12, 0, 1 }; p.padR = { -0.12, 0, 1 }; });
    add(Move::Portrait, feet, [](PoseParts& p) { p.hips = { 0, 0.965, -0.05 }; p.hipsRot = { 0, 5, 0 }; p.chestRot = { 0, 7, 0 }; p.ankL = { 0.215, 0.165, 0 }; p.ankR = { -0.215, 0.165, 0 }; p.footL = { 10, 0, 1 }; p.footR = { -10, 0, 1 }; p.kneeL = { 0, 0, 1 }; p.kneeR = { 0, 0, 1 }; p.handL = { 0.42, 0.86, 0.14 }; p.handR = { -0.45, 1.06, 0.27 }; p.heel = { 0.05, 0.54, 0.44 }; p.padL = { 0.12, 0, 1 }; p.padR = { -0.12, 0, 1 }; }); // for a picture: the stick across his body
    add(Move::Relaxed, feet, [](PoseParts& p) { p.hips = { 0, 0.94, -0.04 }; p.hipsRot = { 0, 6, 0 }; p.chestRot = { 0, 12, 0 }; p.ankL = { 0.22, 0.165, 0 }; p.ankR = { -0.22, 0.165, 0 }; p.handL = { 0.36, 0.78, 0.22 }; p.handR = { -0.38, 0.82, 0.24 }; p.heel = { -0.30, 0, 0.46 }; p.fingL = { 0.2, -0.8, 0.4 }; p.backL = { 0.9, 0.2, 0.2 }; });
    add(Move::Butterfly, knees, [](PoseParts& p) { p.hips = { 0, 0.47, -0.02 }; p.hipsRot = { 0, 12, 0 }; p.chestRot = { 0, 20, 0 }; p.handL = { 0.47, 0.52, 0.30 }; p.handR = { -0.45, 0.50, 0.32 }; p.heel = { -0.10, 0, 0.46 }; });
    add(Move::Tight, knees, [](PoseParts& p) { p.hips = { 0, 0.48, 0.0 }; p.hipsRot = { 0, 8, 0 }; p.chestRot = { 0, 12, 0 }; p.handL = { 0.39, 0.46, 0.27 }; p.handR = { -0.38, 0.44, 0.28 }; p.heel = { -0.10, 0, 0.44 }; });
    add(Move::FiveHole, knees, [](PoseParts& p) { p.hips = { 0, 0.45, 0.02 }; p.hipsRot = { 0, 14, 0 }; p.chestRot = { 0, 30, 0 }; p.ankL = { 0.56, 0.13, 0.12 }; p.ankR = { -0.56, 0.13, 0.12 }; p.handL = { 0.34, 0.44, 0.36 }; p.handR = { -0.38, 0.50, 0.34 }; p.heel = { -0.19, 0, 0.44 }; });
    add(Move::Smother, knees, [](PoseParts& p) { p.hips = { 0, 0.46, 0.04 }; p.hipsRot = { 0, 16, 0 }; p.chestRot = { 0, 36, 0 }; p.handL = { 0.20, 0.46, 0.38 }; p.handR = { -0.24, 0.50, 0.36 }; p.heel = { -0.16, 0, 0.50 }; p.fingL = { -0.6, 0.2, 0.5 }; p.backL = { 0.3, -0.2, 1 }; });
    add(Move::Chest, feet, [](PoseParts& p) { p.hips = { 0, 0.80, -0.10 }; p.hipsRot = { 0, 18, 0 }; p.chestRot = { 0, 22, 0 }; p.ankL = { 0.34, 0.165, 0 }; p.ankR = { -0.34, 0.165, 0 }; p.footL = { 12, 0, 1 }; p.footR = { -12, 0, 1 }; p.kneeL = { -0.2, 0, 1 }; p.kneeR = { 0.2, 0, 1 }; p.handL = { 0.24, 0.86, 0.34 }; p.handR = { -0.30, 0.84, 0.32 }; p.heel = { -0.16, 0, 0.5 }; p.fingL = { -0.4, 0.7, 0.4 }; p.backL = { 0.3, -0.2, -1 }; });
    add(Move::KickL, knees, [](PoseParts& p) { p.hips = { 0.10, 0.44, -0.02 }; p.hipsRot = { 0, 14, -6 }; p.chestRot = { 0, 24, -10 }; p.ankL = { 0.93, 0.13, 0.13 }; p.kneeL = { -0.2, -0.3, 1 }; p.ankR = { -0.42, 0.13, 0.06 }; p.padL = { 0.22, 0.05, 1 }; p.handL = { 0.62, 0.44, 0.32 }; p.handR = { -0.34, 0.50, 0.34 }; p.heel = { -0.02, 0, 0.46 }; });
    add(Move::KickR, knees, [](PoseParts& p) { p.hips = { -0.10, 0.44, -0.02 }; p.hipsRot = { 0, 14, 6 }; p.chestRot = { 0, 24, 10 }; p.ankR = { -0.93, 0.13, 0.13 }; p.kneeR = { 0.2, -0.3, 1 }; p.ankL = { 0.42, 0.13, 0.06 }; p.padR = { -0.22, 0.05, 1 }; p.handL = { 0.36, 0.52, 0.34 }; p.handR = { -0.62, 0.42, 0.34 }; p.heel = { -0.40, 0, 0.44 }; });
    add(Move::PostL, knees, [](PoseParts& p) { p.hips = { 0.10, 0.50, -0.04 }; p.hipsRot = { 0, 8, -10 }; p.chestRot = { 4, 14, -14 }; p.ankL = { 0.60, 0.13, 0.12 }; p.ankR = { -0.44, 0.165, -0.12 }; p.footR = { -30, 0, 1 }; p.kneeR = { -0.25, 0.3, 1 }; p.padR = { -0.3, 0, 1 }; p.handL = { 0.36, 0.60, 0.24 }; p.handR = { -0.20, 0.52, 0.36 }; p.heel = { -0.02, 0, 0.42 }; });
    add(Move::PostR, knees, [](PoseParts& p) { p.hips = { -0.10, 0.50, -0.04 }; p.hipsRot = { 0, 8, 10 }; p.chestRot = { -4, 14, 14 }; p.ankR = { -0.60, 0.13, 0.12 }; p.ankL = { 0.44, 0.165, -0.12 }; p.footL = { 30, 0, 1 }; p.kneeL = { 0.25, 0.3, 1 }; p.padL = { 0.3, 0, 1 }; p.handL = { 0.24, 0.50, 0.36 }; p.handR = { -0.38, 0.58, 0.26 }; p.heel = { -0.24, 0, 0.40 }; });
    add(Move::Paddle, knees, [](PoseParts& p) { p.hips = { 0, 0.42, 0.02 }; p.hipsRot = { 0, 20, 4 }; p.chestRot = { 0, 44, 6 }; p.handL = { 0.34, 0.36, 0.38 }; p.handR = { -0.60, 0.13, 0.36 }; p.fingR = { -0.6, -0.1, 0.7 }; p.backR = { 0, 0.75, 0.65 }; p.heel = { 0.10, 0, 0.44 }; });
    add(Move::Poke, feet, [](PoseParts& p) { p.hips = { -0.06, 0.56, 0.06 }; p.hipsRot = { 0, 34, 4 }; p.chestRot = { 0, 58, 10 }; p.ankL = { 0.42, 0.165, -0.26 }; p.ankR = { -0.34, 0.12, 0.10 }; p.footL = { 30, 0, 1 }; p.footR = { 0, 0, 0 }; p.kneeL = { 0.1, 0.1, 1 }; p.kneeR = { 0.2, -0.6, 0.8 }; p.handL = { 0.40, 0.46, 0.30 }; p.handR = { -0.24, 0.40, 0.72 }; p.fingR = { 0, -0.3, 1 }; p.backR = { -0.3, 0.9, 0.3 }; p.heel = { -0.24, 0, 1.96 }; });
    add(Move::Cover, knees, [](PoseParts& p) { p.hips = { 0.04, 0.40, 0.08 }; p.hipsRot = { 0, 34, -4 }; p.chestRot = { 6, 66, -6 }; p.ankL = { 0.50, 0.13, 0.02 }; p.ankR = { -0.50, 0.13, 0.02 }; p.handL = { 0.16, 0.06, 0.62 }; p.handR = { -0.36, 0.30, 0.46 }; p.fingL = { 0, -0.3, 1 }; p.backL = { 0, 1, 0.3 }; p.heel = { -0.08, 0, 0.62 }; });
    add(Move::SplitL, knees, [](PoseParts& p) { p.hips = { 0.30, 0.31, 0.0 }; p.hipsRot = { 0, 16, -14 }; p.chestRot = { 0, 26, -26 }; p.ankL = { 1.12, 0.12, 0.12 }; p.kneeL = { 0, -0.1, 1 }; p.ankR = { -0.34, 0.12, -0.26 }; p.kneeR = { -0.3, -0.7, 0.6 }; p.padL = { 0.18, 0.12, 1 }; p.padR = { -0.3, -0.2, 1 }; p.handL = { 0.98, 0.42, 0.32 }; p.handR = { -0.16, 0.36, 0.40 }; p.heel = { 0.16, 0, 0.52 }; });
    add(Move::SplitR, knees, [](PoseParts& p) { p.hips = { -0.30, 0.31, 0.0 }; p.hipsRot = { 0, 16, 14 }; p.chestRot = { 0, 26, 26 }; p.ankR = { -1.12, 0.12, 0.12 }; p.kneeR = { 0, -0.1, 1 }; p.ankL = { 0.34, 0.12, -0.26 }; p.kneeL = { 0.3, -0.7, 0.6 }; p.padR = { -0.18, 0.12, 1 }; p.padL = { 0.3, -0.2, 1 }; p.handL = { 0.14, 0.44, 0.42 }; p.handR = { -0.98, 0.34, 0.34 }; p.heel = { -0.62, 0, 0.44 }; });
    add(Move::DiveL, feet, [](PoseParts& p) { p.hips = { 0.42, 0.34, 0.02 }; p.hipsRot = { -6, 14, -58 }; p.chestRot = { 0, 14, -66 }; p.ankL = { 0.06, 0.12, 0.16 }; p.ankR = { -0.42, 0.165, -0.06 }; p.footL = { 30, 0, 0 }; p.footR = { -20, 20, 0.6 }; p.kneeL = { 0.2, 0, 1 }; p.kneeR = { 0, 0.3, 1 }; p.handL = { 1.36, 0.40, 0.28 }; p.handR = { 0.28, 0.34, 0.46 }; p.elbowL = { 0, 0.8, -0.3 }; p.heel = { 0.62, 0, 0.72 }; p.padL = { 0, 0, 1 }; p.padR = { -0.1, 0.1, 1 }; });
    add(Move::DiveR, feet, [](PoseParts& p) { p.hips = { -0.42, 0.34, 0.02 }; p.hipsRot = { 6, 14, 58 }; p.chestRot = { 0, 14, 66 }; p.ankR = { -0.06, 0.12, 0.16 }; p.ankL = { 0.42, 0.165, -0.06 }; p.footR = { -30, 0, 0 }; p.footL = { 20, 20, 0.6 }; p.kneeR = { -0.2, 0, 1 }; p.kneeL = { 0, 0.3, 1 }; p.handR = { -1.30, 0.36, 0.30 }; p.handL = { -0.26, 0.40, 0.44 }; p.elbowR = { 0, 0.8, -0.3 }; p.heel = { -1.80, 0, 0.30 }; p.padL = { 0.1, 0.1, 1 }; p.padR = { 0, 0, 1 }; });
    add(Move::StackL, feet, [](PoseParts& p) { p.hips = { 0.12, 0.22, 0 }; p.hipsRot = { 0, 4, 82 }; p.chestRot = { 0, 10, 56 }; p.ankL = { 0.98, 0.40, 0.08 }; p.ankR = { 0.99, 0.13, 0.10 }; p.footL = { 0, 0, 0 }; p.footR = { 0, 0, 0 }; p.kneeL = { 0, 0.3, 1 }; p.kneeR = { 0, 0.1, 1 }; p.padL = { 0, 0.05, 1 }; p.padR = { 0, 0, 1 }; p.handL = { 0.22, 0.66, 0.28 }; p.handR = { -0.72, 0.13, 0.30 }; p.elbowR = { -0.2, -0.3, -1 }; p.fingL = { 0.6, 0.6, 0.2 }; p.fingR = { -1, -0.1, 0.2 }; p.backR = { 0, 0.5, 0.8 }; p.heel = { -0.10, 0, 0.52 }; });
    add(Move::StackR, feet, [](PoseParts& p) { p.hips = { -0.12, 0.22, 0 }; p.hipsRot = { 0, 4, -82 }; p.chestRot = { 0, 10, -56 }; p.ankR = { -0.98, 0.40, 0.08 }; p.ankL = { -0.99, 0.13, 0.10 }; p.footL = { 0, 0, 0 }; p.footR = { 0, 0, 0 }; p.kneeR = { 0, 0.3, 1 }; p.kneeL = { 0, 0.1, 1 }; p.padR = { 0, 0.05, 1 }; p.padL = { 0, 0, 1 }; p.handR = { -0.20, 0.64, 0.30 }; p.handL = { 0.74, 0.14, 0.28 }; p.elbowL = { 0.2, -0.3, -1 }; p.fingL = { 1, 0.2, 0.2 }; p.backL = { 0, 0.3, -1 }; p.heel = { -0.62, 0, 0.60 }; });
    add(Move::ReachR, feet, [](PoseParts& p) { p.hips = { 0.14, 0.24, -0.04 }; p.hipsRot = { 18, 46, 14 }; p.chestRot = { -28, 60, 20 }; p.ankL = { 0.66, 0.12, -0.34 }; p.ankR = { -0.30, 0.12, -0.66 }; p.footL = { 0, 40, 0 }; p.footR = { 0, 50, 0 }; p.kneeL = { 0.3, -1, 0.4 }; p.kneeR = { -0.2, -1, 0.3 }; p.padL = { 0.6, 0.2, 1 }; p.padR = { -0.3, -0.6, 0.6 }; p.handL = { 0.36, 0.12, 0.52 }; p.handR = { -0.86, 0.13, 0.26 }; p.fingR = { -1, -0.05, 0.1 }; p.backR = { 0, 0.6, 0.8 }; p.heel = { -1.52, 0, 0.20 }; });
    add(Move::ReachL, feet, [](PoseParts& p) { p.hips = { -0.14, 0.24, -0.04 }; p.hipsRot = { -18, 46, -14 }; p.chestRot = { 28, 60, -20 }; p.ankR = { -0.66, 0.12, -0.34 }; p.ankL = { 0.30, 0.12, -0.66 }; p.footL = { 0, 50, 0 }; p.footR = { 0, 40, 0 }; p.kneeL = { 0.2, -1, 0.3 }; p.kneeR = { -0.3, -1, 0.4 }; p.padL = { 0.3, -0.6, 0.6 }; p.padR = { -0.6, 0.2, 1 }; p.handL = { 0.98, 0.14, 0.26 }; p.fingL = { 1, 0.1, 0.1 }; p.backL = { 0, 0.3, -1 }; p.handR = { -0.34, 0.20, 0.50 }; p.heel = { 0.24, 0, 0.62 }; });
    add(Move::Sprawl, feet, [](PoseParts& p) { p.hips = { 0, 0.18, -0.20 }; p.hipsRot = { 0, 78, 0 }; p.chestRot = { 0, 62, 0 }; p.ankL = { 0.36, 0.50, -0.70 }; p.ankR = { -0.36, 0.50, -0.70 }; p.footL = { 0, 0, 0 }; p.footR = { 0, 0, 0 }; p.kneeL = { 0.2, -1, 0.2 }; p.kneeR = { -0.2, -1, 0.2 }; p.padL = { 0.2, -0.3, 1 }; p.padR = { -0.2, -0.3, 1 }; p.handL = { 0.62, 0.12, 0.42 }; p.fingL = { 0.8, 0.1, 0.5 }; p.backL = { 0, 0.6, -0.8 }; p.handR = { -0.58, 0.14, 0.44 }; p.heel = { -0.10, 0, 0.68 }; });
    add(Move::Kneel, feet, [](PoseParts& p) { p.hips = { 0, 0.58, -0.06 }; p.hipsRot = { 0, 24, 0 }; p.chestRot = { 0, 32, 0 }; p.ankL = { 0.34, 0.165, 0.16 }; p.ankR = { -0.38, 0.13, -0.10 }; p.footL = { 14, 0, 1 }; p.footR = { 0, 0, 0 }; p.kneeL = { -0.1, 0.4, 1 }; p.kneeR = { 0.4, -0.5, 0.7 }; p.handL = { 0.44, 0.58, 0.32 }; p.handR = { -0.42, 0.52, 0.34 }; p.heel = { -0.12, 0, 0.50 }; });
    add(Move::Play, feet, [](PoseParts& p) { p.hips = { 0, 0.84, -0.10 }; p.hipsRot = { 0, 22, 0 }; p.chestRot = { -10, 36, 0 }; p.ankL = { 0.24, 0.165, 0.04 }; p.ankR = { -0.24, 0.165, -0.04 }; p.handL = { -0.02, 0.56, 0.50 }; p.fingL = { -0.7, -0.4, 0.4 }; p.backL = { 0.3, 0.3, 0.9 }; p.handR = { -0.40, 0.92, 0.18 }; p.fingR = { 0.3, -0.5, 0.7 }; p.backR = { -0.6, 0.6, 0.3 }; p.heel = { 0.10, 0, 0.86 }; });
    list[static_cast<int>(Move::Slide)] = list[static_cast<int>(Move::Butterfly)];
    list[static_cast<int>(Move::Glove)] = list[static_cast<int>(Move::Blocker)] = list[static_cast<int>(Move::Stance)];
  }
};

/** 0: on his feet, 1: on his knees, 2: he threw himself there. */
int downness(Move m) {
  switch (m) {
    case Move::Butterfly: case Move::Tight: case Move::FiveHole: case Move::Smother: case Move::KickL: case Move::KickR:
    case Move::PostL: case Move::PostR: case Move::Paddle: case Move::Cover: case Move::Poke: return 1;
    case Move::SplitL: case Move::SplitR: case Move::DiveL: case Move::DiveR: case Move::StackL: case Move::StackR:
    case Move::ReachR: case Move::ReachL: case Move::Sprawl: return 2;
    default: return 0;
  }
}
Move sided(bool gloveSide, Move l, Move r) { return gloveSide ? l : r; }

/** How fast each part of him moves: hips, trunk, feet, hands (m/s or rad/s). */
Spec rates(const Goalie& g) {
  Spec r{};
  const double q = 0.90 + 0.22 * g.a.agility, drop = 0.44 / tune.goalieDrop, hand = tune.goalieHands * (0.88 + 0.26 * g.a.glove);
  const auto set = [&r](int i, int n, double v) { for (int j = 0; j < n; j++) r[i + j] = v; };
  set(P, 3, 3.0 * q); r[P + 1] = drop * q; set(HY, 3, 8); set(CY, 3, 9);
  set(AL, 3, 5.2 * q); set(AR, 3, 5.2 * q); set(FL, 3, 12); set(FR, 3, 12); set(KL, 6, 14);
  set(HL, 3, hand); set(HRT, 3, hand); set(EL, 6, 16); set(LY, 12, 20); set(PL, 6, 16); set(ST, 3, hand * 1.1);
  return r;
}

// ---- what he sees -----------------------------------------------------------------------------------
/** How much of his view of the puck is blocked by bodies: 0 clear, 1 and up a full screen. */
double screened(const Match& W, const Goalie* g, const Puck& k) {
  double s = 0;
  const double dx = k.x - g->x, dz = k.z - g->z, d = hyp(dx, dz);
  if (d < 1.5) return 0;
  for (const Skater* p : W.skaters) {
    if (k.owner == p || p->down) continue;
    const double t = ((p->x - g->x) * dx + (p->z - g->z) * dz) / (d * d);
    if (t < 0.06 || t > 0.94) continue;
    const double off = std::fabs((p->x - g->x) * dz - (p->z - g->z) * dx) / d - g->look * 0.18;
    s += sat(1 - maxd(0, off) / 0.42) * (1.1 - 0.5 * t);
  }
  return s;
}
void watch(const Match& W, Goalie* g, double dt) {
  const Puck& k = W.puck; Goalie::Eye& e = g->eye;
  g->screen = damp(g->screen, screened(W, g, k), 14, dt);
  const bool seen = g->screen < 0.8 && sees(*g, k.x, k.z) > 0;
  if (seen || k.held == g) { e.x = k.x; e.z = k.z; e.y = k.y; e.vx = k.vx; e.vz = k.vz; e.t = W.t; }
  else { e.x += e.vx * dt * 0.8; e.z += e.vz * dt * 0.8; const Spot b = inside(e.x, e.z, 0.1); e.x = b.x; e.z = b.z; }
  g->look = damp(g->look, g->screen > 0.35 ? 1 : 0, 3, dt); // he leans to find it round a body
  g->head.tx = e.x; g->head.tz = e.z; g->head.ty = e.y;
}

struct Cross { double x, y, t; };
/** Where the puck will cross the plane just in front of him, in his own axes. */
std::optional<Cross> meet(const Goalie& g, const Puck& k) {
  const double plane = 0.30; const SideFront l = toBody(g, k.x, k.z); const double n = fsin(g.h), c = fcos(g.h);
  const double vx = (c * k.vx - n * k.vz) * g.hand, vz = n * k.vx + c * k.vz;
  if (vz > -2) return std::nullopt;
  const double t = (plane - l.f) / vz;
  if (t < -0.02) return std::nullopt;
  double y = k.y + k.vy * t - 4.905 * t * t;
  if (y < 0) y = 0.01;
  return Cross{ l.s + vx * t, y, maxd(0, t) };
}
struct Heading { bool on; double z, y, t; };
/** Is that puck going in, or near enough to worry about? */
Heading onNet(const Match& W, const Goalie* g, const Puck& k) {
  const double s = guards(W, g), t = (s * GOAL - k.x) / (k.vx != 0 ? k.vx : 1e-6);
  if (t < 0 || t > 3) return { false, 0, 0, 9 };
  const double z = k.z + k.vz * t, y = maxd(0, k.y + k.vy * t - 4.905 * t * t);
  return { std::fabs(z) < POST + 0.16 && y < BAR + 0.14, z, y, t };
}

// ---- moving -----------------------------------------------------------------------------------------------
void steer(Goalie* g, double x, double z, double v, double dt) {
  const double dx = x - g->x, dz = z - g->z, d = hyp(dx, dz), t = mind(v, d * 7), ux = d > 1e-4 ? dx / d : 0, uz = d > 1e-4 ? dz / d : 0;
  const double ax = ux * t - g->vx, az = uz * t - g->vz, a = hyp(ax, az), m = 17 * dt;
  g->vx += a > m ? ax / a * m : ax; g->vz += a > m ? az / a * m : az;
}
void lunge(Goalie* g, double off, double v) { const double q = sgn(off) * v * g->hand; g->vx = fcos(g->h) * q; g->vz = -fsin(g->h) * q; }
void home(Goalie* g, double gx, double s, double d) { steer(g, gx - s * d, 0, 1.6, 1.0 / 60); g->h = wrap(turn(g->h, fatan2(-s, 0), 0.05)); }

/** Put the glove's pocket or the blocker's board where the puck will be. */
void reach(Spec& T, double x, double y) {
  const Vec3 sh{ T[P] + (x > 0 ? 0.2 : -0.2), T[P + 1] + 0.44, T[P + 2] + 0.16 };
  if (x > 0) {
    const Vec3 at{ x, maxd(0.10, y), 0.40 }, out = unit({ x - sh.x, (at.y - sh.y) * 1.1 + 0.15, 0.25 });
    const Frame f = frameAlong(out, { -0.12, 0.15, -1 }); const Vec3 w = at - apply(f, { 0.03, 0.118, -0.06 });
    set3(T, HL, w); set3(T, LY, out); set3(T, LZ, f.z);
    set3(T, EL, { 0.5, -0.7, -0.4 });
  } else {
    const Vec3 at{ x, maxd(0.16, y), 0.40 }; const double tilt = clampd((at.y - 0.7) * 0.9, -0.5, 0.8);
    const Vec3 fing = unit({ -0.55, -0.80 + tilt * 0.3, 0.12 }), back = unit({ -0.42, -0.12, 1 }); // steer it to the corner
    const Frame f = frameAlong(fing, back); const Vec3 w = at - apply(f, { 0, 0.015, 0.075 });
    set3(T, HRT, w); set3(T, RY, fing); set3(T, RZ, back);
    set3(T, ER, { -0.5, -0.6, -0.4 });
    T[ST] = x + 0.30; T[ST + 1] = maxd(0, y - 0.52); T[ST + 2] = 0.48;
  }
}

/** Go for a save. at: where the hand goes, if a hand makes it. */
void commit(Match& W, Goalie* g, Move name, const Aim* at, double stay) {
  g->state = Goalie::Save; g->move = name; g->t = 0;
  if (at) g->aim = *at; else g->aim.reset();
  g->until = W.t + stay;
  g->callName = at && (name == Move::Stance || name == Move::Butterfly || name == Move::KickL || name == Move::KickR) ? (at->z > 0 ? Move::Glove : Move::Blocker) : name;
  if (downness(name) == 2) { g->until = W.t + 0.85; g->big = true; W.effect(FxType::Slide, g->x, g->z, 0.8); } else g->big = false;
}

/** Push across: on his feet a T-push, on his knees a butterfly slide. */
void push(Match& W, Goalie* g, double lx, Move pose) {
  // hard enough to arrive, and no harder: on his knees the ice slows him, on his feet he stops himself
  const bool knees = pose == Move::Butterfly;
  const double T = knees ? 0.45 : 0.32, v = clampd((std::fabs(lx) + (knees ? 0.20 : 0)) / T, 1.0, tune.goaliePush * 0.9) * sgn(lx) * g->hand;
  g->vx = fcos(g->h) * v; g->vz = -fsin(g->h) * v;
  g->state = Goalie::Slid; g->move = pose; g->t = 0; g->slideX = sgn(lx); g->until = W.t + T; g->aim.reset(); g->callName = Move::Slide; g->pushT = W.t;
  Fx& e = W.effect(FxType::Spray, g->x, g->z, 0.5); e.vx = -g->vx; e.vz = -g->vz;
}

void readShot(Match& W, Goalie* g) {
  const Puck& k = W.puck;
  if (!onNet(W, g, k).on) { Goalie::Read r; r.wide = true; g->read = r; return; }
  const std::optional<Cross> m = meet(*g, k);
  if (!m) return;
  const double err = tune.goalieError * (1.35 - 0.7 * g->a.angle) * (1 + 1.2 * mind(1, g->screen)) * W.goalieEase(g);
  const double atX = m->x + W.rand.norm() * err, atY = maxd(0, m->y + W.rand.norm() * err * 0.8);
  const bool low = g->s[P + 1] < 0.60; const double dist = hyp(k.x - g->x, k.z - g->z);
  SaveAsk ask; ask.down = low; ask.acro = g->info->acrobat; ask.speed = hyp(g->vx, g->vz); ask.close = dist < 2.9 && m->t < 0.12;
  const SavePick c = pickSave(atX, atY, m->t, ask);
  Goalie::Read r; r.has = true; r.x = atX; r.y = atY; r.t = m->t; g->read = r;
  if (c.move == Move::Slide) { push(W, g, atX, Move::Butterfly); return; }
  const Aim at{ atX, atY };
  commit(W, g, c.move, c.aim ? &at : nullptr, 0.45 + m->t);
  // a small shift of the whole body towards it
  const double sh = clampd(atX * 1.6, -1.2, 1.2) * (downness(c.move) == 2 ? 1.7 : 1), cs = fcos(g->h), sn = fsin(g->h);
  g->vx += cs * sh * g->hand; g->vz -= sn * sh * g->hand;
}

// ---- beaten, but not done ------------------------------------------------------------------------------------
/** A pass across the slot, a rebound to the open side, a deke round him: can he still get there on his
 *  feet? If not, he throws himself at the open part of the net at the moment the puck will leave. */
bool beaten(Match& W, Goalie* g, const Puck& k, double s, double gx, int opp) {
  if ((g->state == Goalie::Save && downness(g->move) == 2) || g->bigT > W.t || (g->x - gx) * s > 0.05) return false;
  enum Why { FromPass, Walk, Deke, Trickle, Rebound };
  struct Ask { double x, z, t; Why why; };
  const Skater* c = k.owner; const PassPtr& ps = k.pass; const double sp = hyp(k.vx, k.vz), slow = tune.goalieReact * (1.20 - 0.40 * g->a.reflex);
  std::optional<Ask> q;
  if (ps && !c && ps->by->team == opp && W.t - ps->t > slow) {
    const double d = hyp(ps->x - k.x, ps->z - k.z);
    if ((gx - ps->x) * s > 0.4 && hyp(gx - ps->x, ps->z) < 6 && std::fabs(ps->z) < 4.2) q = Ask{ ps->x, ps->z, d / maxd(4, sp), FromPass };
  } else if (c && c->team == opp && hyp(gx - k.x, k.z) < 3.4) {
    const double a = c->act && c->act->kind == Action::Shot ? c->act->phase == Action::Fire ? 0.03 : 0.16 : 0.34;
    q = Ask{ k.x + k.vx * a * 0.6, k.z + k.vz * a * 0.6, a, std::fabs(c->deke) > 0.3 || W.shootLive ? Deke : Walk };
  } else if (!c && !k.held && !k.shot && sp < 9) {
    double f = 9;
    for (const Skater* p : W.skaters) if (p->team == opp && !p->down) f = mind(f, hyp(p->bx - k.x, p->bz - k.z));
    const double d = hyp(gx - k.x, k.z); const Heading n = onNet(W, g, k);
    if (n.on && n.t < 0.7 && (k.x - g->x) * s > -0.2) q = Ask{ k.x, k.z, n.t * 0.6, Trickle };
    else if (d < 3.4 && f < 0.9) q = Ask{ k.x, k.z, 0.10 + f / 7, Rebound };
  }
  if (!q || (gx - q->x) * s < 0.06) return false;
  // the open part of the net: where the lines to the two posts pass him
  const bool low = g->s[P + 1] < 0.60; const double cover = low ? 0.78 : 0.62, dx = gx - q->x, u = sat((g->x - q->x) / (dx != 0 ? dx : 1e-6));
  double gap = 0, at = 0, mid = 0;
  const bool past = (q->x - g->x) * s > 0;
  for (const double post : { -1.0, 1.0 }) {
    const double z = past ? q->z : mix(q->z, post * (POST - 0.10), u), l = z - g->z, o = std::fabs(l) - cover;
    mid += l / 2;
    if (o > gap) { gap = o; at = l; }
  }
  if (gap < 0.22) return false;
  const double way = -fsin(g->h) * g->hand, lx = at * way, go = (std::fabs(mid) > gap ? mid : sgn(at) * (gap + 0.05)) * way, d = hyp(gx - q->x, q->z), time = q->t + d / 26;
  const double legs = maxd(0, time - 0.10) * tune.goaliePush * 0.66; // ground he covers with a proper push
  const bool carried = q->why == Walk || q->why == Deke;
  if (gap < legs * 0.8) {
    if (g->pushT < W.t - 0.45 && g->state != Goalie::Slid) { if (carried) return false; push(W, g, go, low || time < 0.42 ? Move::Butterfly : Move::Stance); return true; }
    return false;
  }
  // a pass can still go anywhere: he only throws himself when it is there and somebody is about to shoot
  bool sure = q->why != FromPass;
  if (!sure && q->t < 0.10) for (const Skater* p : W.skaters) if (p->team == opp && (p->act || p->one > 0.3) && hyp(p->bx - q->x, p->bz - q->z) < 1.2) sure = true;
  if (!sure || gap < 0.34 || time > 0.36 + (g->info->acrobat ? 0.06 : 0)) {
    if (!carried && g->pushT < W.t - 0.45) { push(W, g, go, low || time < 0.42 ? Move::Butterfly : Move::Stance); return true; }
    return false;
  }
  const bool high = k.y > 0.4 || (low && d < 3 && W.rand.next() < 0.45);
  LastDitch e; e.glove = lx > 0; e.down = low; e.belly = g->s[P + 1] < 0.36; e.speed = hyp(g->vx, g->vz); e.high = high; e.behind = past; e.acro = g->info->acrobat;
  const Move move = lastDitch(e);
  const Aim aimAt{ clampd(lx, -1.3, 1.3), high ? 0.75 : 0.14 };
  commit(W, g, move, move == Move::DiveL || move == Move::DiveR ? &aimAt : nullptr, 0.85);
  g->bigT = W.t + 2.2;
  lunge(g, lx, clampd((gap + 0.12) / (time + 0.10), 1.4, 3.3 + 1.2 * (g->a.agility != 0 ? g->a.agility : 0.5)));
  return true;
}

void pokePuck(Match& W, Goalie* g, Puck& k) {
  if (!g->stick || g->t < 0.08) return;
  const Vec3 b = g->stick->o + g->stick->f.x * 0.2; const double d = hyp(b.x - k.x, b.z - k.z);
  if (d < 0.38 && (!k.owner || W.rand.next() < 0.62 + 0.3 * g->a.agility)) {
    Skater* c = k.owner; const double a = fatan2(k.x - g->x, k.z - g->z) + W.rand.range(-0.9, 0.9);
    k.owner = nullptr; k.vx = fsin(a) * 6; k.vz = fcos(a) * 6;
    if (c) c->noGrab = 0.45;
    touchPuck(W, g, TouchKind::Stick); W.effect(FxType::Stick, k.x, k.z, 0.7); g->poked = true; W.onSave(g, Part::Stick, true, nullptr);
  } else if (d < 0.38) g->poked = true;
}

// ---- playing the puck behind the net -------------------------------------------------------------------------
bool wantsToPlay(const Match& W, const Goalie* g, const Puck& k, double gx, double s, double foe) {
  if (k.owner || k.held || W.shootLive || (k.x - gx) * s > 3.2 || std::fabs(k.x) < 18 || (k.vx * s < 1 && (k.x - gx) * s < 0)) return false;
  if (W.lastTouch && W.lastTouch->team == g->team && W.lastTouch->goalie) return false;
  // will it round the back of the net slowly enough, inside the trapezoid, with nobody on it?
  const double v = hyp(k.vx, k.vz), stop = v * v / (2 * tune.iceFriction);
  const bool back = (k.x - gx) * s > -9 && v < 15 && v > 2 && std::fabs(k.z) < 6;
  if (!back || foe < 7.5 || stop < (gx - k.x) * s) return false;
  const Heading n = onNet(W, g, k);
  return !n.on && n.t < 3 && std::fabs(n.z) < 3.0 && std::fabs(n.z) > 1.15;
}
void playPuck(Match& W, Goalie* g, Puck& k, double gx, double s, double foe, double dt) {
  if (g->state != Goalie::Playing) { g->state = Goalie::Playing; g->t = 0; g->playZ = sgn(orOne(k.z)); }
  g->move = Move::Play;
  const double sg = g->playZ; const Spot stop{ gx + s * 0.62, sg * 1.75 }; const bool out = std::fabs(g->z) > 1.25 || (g->x - gx) * s > -0.05;
  if (g->t > 3.2 || foe < 3.2 || k.owner || (g->done && g->t > 0.4)) { // back to the crease the way he came
    if (std::fabs(g->z) < 0.8 && (gx - g->x) * s > 0.1) { g->state = Goalie::Set; g->done = false; return; }
    if ((g->x - gx) * s > -0.2) steer(g, gx - s * 0.5, sg * 1.35, 5, dt); else steer(g, gx - s * 0.6, 0, 5, dt);
    g->h = wrap(turn(g->h, fatan2(k.x - g->x, k.z - g->z), 6 * dt));
    return;
  }
  if (!out) steer(g, gx - s * 0.12, sg * 1.42, 4.4, dt); else steer(g, stop.x, stop.z, 4, dt);
  g->h = wrap(turn(g->h, fatan2(k.x - g->x, k.z - g->z), 7 * dt));
  if (hyp(k.x - g->x, k.z - g->z) < 1.15 && inTrapezoid(k.x, k.z) && !g->done) { // stop it and leave it for the defence
    touchPuck(W, g, TouchKind::Stick); k.vx *= 0.12; k.vz *= 0.12; k.vy = 0; g->done = true; g->t = 0; W.effect(FxType::Stick, k.x, k.z, 0.4);
  }
}

/** Square to the puck, far enough out to cut the angle, deeper as the play closes in. */
Spot standAt(const Match& W, const Goalie* g, double gx, double s) {
  const Goalie::Eye& e = g->eye; const Puck& k = W.puck;
  double tx = e.x, tz = e.z;
  if (k.pass && !k.owner && W.t - k.pass->t < 0.6 && k.pass->by->team != g->team && W.t - k.pass->t > tune.goalieReact) { tx = mix(tx, k.pass->x, 0.7); tz = mix(tz, k.pass->z, 0.7); } // read the pass
  const double dx = tx - gx, dz = tz, d = orOne(hyp(dx, dz));
  const Skater* c = k.owner; const double rush = c && c->team != g->team ? clampd(-(c->vx * dx + c->vz * dz) / d, 0, 9) : 0;
  double depth = tune.goalieDepth * (0.85 + 0.3 * g->a.angle) * smooth(1.2, 8, d) + 0.30;
  if (d > 13) depth *= 0.86;
  depth = mind(depth, d * 0.34) - 0.035 * rush * (d < 9 ? 1 : 0);
  depth = maxd(0.38, depth);
  const double ang = std::fabs(dz) / d;
  depth *= 1 - 0.55 * smooth(0.72, 0.98, ang);
  double x = gx + dx / d * depth; const double z = dz / d * depth * 1.0;
  if ((gx - x) * s < 0.30) x = gx - s * 0.30;
  return { x, clampd(z, -0.95, 0.95) };
}

// ---- the brain ----------------------------------------------------------------------------------------------
void brain(Match& W, Goalie* g, double dt) {
  Puck& k = W.puck; const double s = guards(W, g); const Goalie::Eye& e = g->eye; const int opp = 1 - g->team;
  g->t += dt;
  const double gx = s * GOAL, dist = hyp(k.x - gx, k.z); const bool low = g->s[P + 1] < 0.60;
  if (!W.live && !W.shootLive) { g->state = Goalie::Idle; g->shot.reset(); g->read.reset(); }
  if (g->state == Goalie::Idle) {
    if (W.live || W.shootLive) g->state = Goalie::Set;
    else { g->move = W.ready ? Move::Tall : k.held == g && g->t < 1.4 ? Move::Cover : low && g->t < 0.7 ? Move::Kneel : Move::Relaxed; home(g, gx, s, 0.9); return; }
  }
  if (g->pulled) { // off to the bench for an extra skater
    g->state = Goalie::Out; g->move = Move::Tall;
    const double bz = -12.2, dx = g->benchX - g->x, dz = bz - g->z;
    const Spot to = std::fabs(g->x) > GOAL - 1.2 ? Spot{ sgn(g->x) * (GOAL - 2.4), g->z } : Spot{ g->benchX, bz };
    steer(g, to.x, to.z, 7.2, dt);
    if (hyp(g->vx, g->vz) > 0.8) g->h = wrap(turn(g->h, fatan2(g->vx, g->vz), 6 * dt));
    g->leaving = hyp(dx, dz) < 3;
    return;
  }
  if (k.held == g) { g->move = Move::Cover; g->state = Goalie::Covering; return; }

  // a shot, a tip or a bounce he has to read: the clock starts when it leaves the stick
  if (k.shot && k.shot != g->shot && k.shot->by->team == opp) {
    g->shot = k.shot; g->read.reset();
    const bool tip = k.shot->kind == ShotKind::Tip, ready = sees(*g, k.x, k.z) == 1;
    double react = tune.goalieReact * (1.20 - 0.40 * g->a.reflex) * (tip ? 0.85 : 1) + tune.goalieScreen * mind(1, g->screen) + (ready ? 0 : 0.08);
    if (g->warn > W.t) react *= 0.60; // he saw the wind-up
    g->readAt = W.t + react;
  }
  if (!k.shot && k.owner) g->shot.reset();
  if (g->shot && !g->read && W.t >= g->readAt && !k.owner && !k.held) readShot(W, g);

  if ((W.live || W.shootLive) && beaten(W, g, k, s, gx, opp)) return;
  // the wind-up of a shooter: get set, and in close go down with the release
  const Skater* c = k.owner;
  if (c && c->team == opp && c->act && c->act->kind == Action::Shot) {
    const double d = hyp(c->x - g->x, c->z - g->z);
    g->warn = W.t + 0.35;
    // no time to react from here: down with the release, body as big as it gets, hands still free
    if (c->act->phase == Action::Fire && d < 6.2 && (g->state == Goalie::Set || g->state == Goalie::Slid || g->state == Goalie::After || (g->state == Goalie::Post && d < 3.5))) { commit(W, g, d < 2.2 ? Move::Tight : Move::Butterfly, nullptr, 0.6); g->read.reset(); }
  }
  if (g->state == Goalie::Save || g->state == Goalie::Slid) {
    // the puck changed its mind, or he guessed: look again while there is time
    if (g->state == Goalie::Save && g->read && g->read->has && !k.owner && k.shot == g->shot && g->t < 0.5) {
      const std::optional<Cross> m = meet(*g, k);
      if (m && m->t > 0.03 && g->aim) { g->aim->z = damp(g->aim->z, m->x, 9 * g->a.reflex + 3, dt); g->aim->y = damp(g->aim->y, m->y, 9 * g->a.reflex + 3, dt); }
    }
    if (W.t < g->until && !(k.owner && k.owner->team == g->team && g->t > 0.3)) return;
    g->state = Goalie::After; g->t = 0;
  }

  const bool loose = !k.owner && !k.held; const double close = hyp(k.x - g->x, k.z - g->z), sp = hyp(k.vx, k.vz);
  double foe = 99;
  for (const Skater* p : W.skaters) if (p->team == opp) foe = mind(foe, hyp(p->x - k.x, p->z - k.z));
  // a loose puck he can reach: smother it when somebody is coming
  if (loose && close < 1.35 && sp < 7 && k.y < 0.5 && (k.x - gx) * s < 0.05 && foe < 4.5) { g->state = Goalie::Covering; g->move = Move::Cover; g->t = 0; steer(g, k.x, k.z, 2.2, dt); return; }
  if (g->state == Goalie::Covering && !(loose && close < 1.6)) g->state = Goalie::After;

  // a carrier walking in alone within stick range: take the puck off him
  if (c && c->team == opp && !low && close < 2.25 && close > 1.2 && g->pokeT < W.t && sees(*g, k.x, k.z) == 1 && std::fabs(c->deke) + std::fabs(c->bs - 0.4) > 0.25 && W.rand.next() < 0.035 * (g->info->acrobat ? 1.3 : 0.8)) {
    g->state = Goalie::Poking; g->move = Move::Poke; g->t = 0; g->pokeT = W.t + 3; g->callName = Move::Poke; return;
  }
  if (g->state == Goalie::Poking) {
    if (g->t < 0.34) { g->move = Move::Poke; if (!g->poked && close < 2.3) pokePuck(W, g, k); return; }
    g->poked = false; g->state = Goalie::After; g->t = 0;
  }

  // down and beaten to one side by a quick pass or a rebound: get across however he can
  const bool behind = (k.x - gx) * s > -0.35; const double wide = std::fabs(k.z); const SideFront pl = toBody(*g, e.x, e.z);
  const bool threat = !behind && dist < 7 && (c ? c->team == opp : loose && foe < 1.6);
  const Spot want = standAt(W, g, gx, s); const double off = (want.x - g->x) * fcos(g->h) * g->hand - (want.z - g->z) * fsin(g->h) * g->hand;
  if (threat && std::fabs(off) > 0.55 && dist < 5.5 && g->pushT < W.t - 0.42) {
    const bool hurry = (c && c->act && c->act->kind == Action::Shot && c->act->phase == Action::Fire) || (dist < 2.6 && std::fabs(off) > 0.9);
    if (hurry && low) {
      SaveAsk ask; ask.down = true; ask.acro = g->info->acrobat; ask.speed = hyp(g->vx, g->vz);
      commit(W, g, pickSave(sgn(off) * 1.3, 0.1, 0.1, ask).move, nullptr, 0.7); lunge(g, off, 2.6);
      return;
    }
    if (hurry || low) { push(W, g, off, Move::Butterfly); return; }
  }
  // low and wide: seal the post
  if (dist < 7.5 && (behind || (std::fabs(k.x - gx) < 2.1 && wide > 1.7)) && !(loose && sp > 14)) {
    const double sg = sgn(orOne(e.z)); const bool gloveSide = sg * s * -g->hand > 0; // which of his sides is that post
    const bool tight = wide < 5.5 && std::fabs(k.x - gx) < 3.2 && c;
    g->state = Goalie::Post; g->move = tight ? sided(gloveSide, Move::PostL, Move::PostR) : Move::Stance;
    if (behind && wide < 1.2 && c && c->team == opp) g->move = Move::Stance;
    const double px = gx - s * 0.24, pz = sg * (tight ? 0.52 : 0.40), h = fatan2(-s * 0.9, sg * (behind ? 0.95 : 0.8));
    steer(g, px, pz, tight ? 3.2 : 2.6, dt);
    g->h = wrap(turn(g->h, h, 6 * dt));
    return;
  }
  // coming out of the net to play a dump-in
  if (g->state == Goalie::Playing || wantsToPlay(W, g, k, gx, s, foe)) { playPuck(W, g, k, gx, s, foe, dt); return; }
  // up again, or stay down while the scramble lasts
  if (low && g->state != Goalie::Set) {
    const bool scramble = dist < 4.5 && (loose || (c && c->team == opp));
    g->move = scramble && g->t < 1.6 ? Move::Butterfly : Move::Kneel;
    if (g->move == Move::Kneel && g->s[P + 1] > 0.54) g->state = Goalie::Set;
    if (scramble && std::fabs(off) > 0.22 && g->pushT < W.t - 0.5) push(W, g, off, Move::Butterfly);
    g->h = wrap(turn(g->h, fatan2(e.x - g->x, e.z - g->z), 4 * dt));
    return;
  }
  g->state = Goalie::Set;
  g->move = dist > 17 ? Move::Tall : Move::Stance;
  if (threat && loose && dist < 2.6 && std::fabs(pl.s) < 1 && pl.f < 1.4) g->move = Move::Paddle;
  steer(g, want.x, want.z, hyp(want.x - g->x, want.z - g->z) > 0.42 ? tune.goaliePush : 2.0, dt);
  const double face = fatan2(e.x - g->x, e.z - g->z), mid = fatan2(-s, 0);
  g->h = wrap(turn(g->h, mid + clampd(wrap(face - mid), -1.35, 1.35), 5.5 * dt));
}

// ---- moving the body ---------------------------------------------------------------------------------------------
void turnHead(Goalie* g, double dt) {
  Head& h = g->head; const double dx = h.tx - g->x, dz = h.tz - g->z, d = hyp(dx, dz);
  const double rel = clampd(wrap(fatan2(dx, dz) - g->h), -1.75, 1.75);
  h.yaw = wrap(turn(h.yaw, g->h + rel, tune.headTurn * 1.2 * dt));
  h.pitch = toward(h.pitch, clampd(fatan2(1.2 - h.ty, maxd(0.5, d)), -0.3, 0.8), 6 * dt);
}
void roundTheNet(Goalie* g, double gx, double s) { // he goes round his own net, not through it
  const double ex = (g->x - gx) * s, ez = std::fabs(g->z);
  if (ex > -0.2 && ex < NET_D + 0.25 && ez < POST + 0.25) { if (POST + 0.25 - ez < ex + 0.2) g->z = sgn(orOne(g->z)) * (POST + 0.25); else g->x = gx - s * 0.2; }
}
/** Skaters and the goalie. */
void contact(Match& W, Goalie* g) {
  for (Skater* p : W.skaters) {
    const double dx = p->x - g->x, dz = p->z - g->z, d = hyp(dx, dz), r = 0.68;
    if (d > r || d < 1e-5) continue;
    const double nx = dx / d, nz = dz / d, vn = (p->vx - g->vx) * nx + (p->vz - g->vz) * nz;
    p->x += nx * (r - d); p->z += nz * (r - d);
    if (vn < 0) {
      p->vx -= vn * nx * 1.05; p->vz -= vn * nz * 1.05;
      if (vn < -1.6) {
        g->x += nx * vn * 0.012; g->z += nz * vn * 0.012;
        if (p->team != g->team) { g->bumped = W.t; W.onGoalieContact(g, p, -vn); }
        if (vn < -5 && !p->down) knock(W, p, nx, nz, -vn);
      }
    }
  }
}

/** The puck in his glove or under his body. */
bool secure(Match& W, Goalie* g, Puck& k, bool inGlove, const ShotPtr& shot, double sp) {
  k.held = g; k.owner = nullptr; k.vx = k.vy = k.vz = 0; k.shot.reset();
  g->heldByGlove = inGlove; g->held = 0; g->state = Goalie::Covering; g->keep = inGlove ? 0.45 : 0.15;
  W.effect(inGlove ? FxType::Glove : FxType::Pad, k.x, k.z, sat(sp / 34)).y = k.y;
  touchPuck(W, g, TouchKind::Body, true);
  if (shot) W.onSave(g, inGlove ? Part::Glove : Part::Body, false, shot);
  return true;
}
double liveliness(Part p) {
  switch (p) {
    case Part::Pad: return 0.19; case Part::Blocker: return 0.30; case Part::Body: return 0.05; case Part::Arm: return 0.08;
    case Part::Leg: return 0.08; case Part::Mask: return 0.22; case Part::Stick: return 0.20; case Part::Glove: return 0.12;
  }
  return 0.1;
}

} // namespace

const Spec& savePose(Move m) { static const SavePoses poses; return poses.list[static_cast<int>(m)]; }
const char* saveName(Move m) {
  static const char* const names[static_cast<int>(Move::Count)] = {
    "Standing save", "Save", "Save", "Save", "Butterfly",
    "Blocking butterfly", "Five-hole seal", "Chest smother", "Chest save", "Pad kick, glove side",
    "Pad kick, stick side", "Post seal, glove side", "Post seal, stick side", "Paddle down", "Poke check",
    "Cover", "Split save, glove side", "Split save, stick side", "Diving glove", "Diving blocker",
    "Two-pad stack, glove side", "Two-pad stack, stick side", "Reach-back paddle", "Reach-back glove", "Sprawl",
    "Recovery", "Playing the puck", "Butterfly slide", "Glove save", "Blocker save"
  };
  return names[static_cast<int>(m)];
}
bool isDesperate(Move m) { return downness(m) == 2; }

// ---- choosing the save ---------------------------------------------------------------------------------
SavePick pickSave(double x, double y, double t, const SaveAsk& o) {
  const double ax = std::fabs(x); const bool gl = x > 0;
  const double reachable = o.down ? 0.72 : 1.0; const bool wild = o.acro;
  if (ax > (y > 0.45 ? 1.12 : reachable)) { // out of reach of an ordinary save
    if (t > 0.42 && ax < 1.9) return { Move::Slide };
    if (y > 0.42) return { sided(gl, Move::DiveL, Move::DiveR), true }; // full stretch with the hand
    if (o.down) {
      if (wild) { if (o.speed > 1) return { sided(gl, Move::StackL, Move::StackR) }; return { sided(gl, Move::DiveL, Move::DiveR), true }; }
      return { sided(gl, Move::SplitL, Move::ReachR) };
    }
    if (wild && ax > 1.12) return { sided(gl, Move::StackL, Move::StackR) };
    return { sided(gl, Move::SplitL, Move::SplitR) };
  }
  if (o.close && !(o.down && ax > 0.6)) { // no time to react: fill the net
    if (ax < 0.62) return { Move::Tight };
    if (y > 0.35) return { Move::Butterfly, true };
    return { sided(gl, Move::KickL, Move::KickR) };
  }
  if (y < 0.30) { // along the ice
    if (ax < 0.20) return { Move::FiveHole };
    if (ax < 0.60) return { Move::Butterfly };
    return { sided(gl, Move::KickL, Move::KickR) };
  }
  if (y < 0.74) { // knee to waist
    if (ax < 0.24) return { Move::Smother };
    return { Move::Butterfly, true };
  }
  if (ax < 0.22) return { o.down ? Move::Tight : Move::Chest };
  return { o.down ? Move::Butterfly : ax > 0.72 ? sided(gl, Move::KickL, Move::KickR) : Move::Stance, true }; // glove or blocker
}
Move lastDitch(const LastDitch& e) {
  if (e.behind) return sided(e.glove, Move::DiveL, Move::ReachR);                                             // back over the line with the glove or the paddle
  if (e.belly) return e.high ? sided(e.glove, Move::DiveL, Move::DiveR) : Move::Sprawl;                       // no time to get up: bodies and arms in the way
  if (e.down) return e.high || e.acro ? sided(e.glove, Move::DiveL, Move::DiveR) : sided(e.glove, Move::SplitL, Move::ReachR);
  if (e.acro && e.speed > 1.5) return sided(e.glove, Move::StackL, Move::StackR);                             // moving across on his feet: two pads, feet first
  return e.high ? sided(e.glove, Move::DiveL, Move::DiveR) : sided(e.glove, Move::SplitL, Move::SplitR);      // one long push and the toe to the post
}

void goalieStep(Match& W, Goalie* g, double dt) {
  watch(W, g, dt);
  brain(W, g, dt);
  turnHead(g, dt);
  Spec& T = g->want; const bool low = g->s[P + 1] < 0.60;
  T = savePose(g->move);
  if (g->aim) reach(T, g->aim->z, g->aim->y);
  const double c = fcos(g->h), n = fsin(g->h), vl = (c * g->vx - n * g->vz) * g->hand, vf = n * g->vx + c * g->vz, sp = hyp(g->vx, g->vz);
  if (g->state == Goalie::Covering && g->move == Move::Cover) {
    const Puck& k = W.puck; const SideFront b = toBody(*g, k.x, k.z);
    if (k.held != g) {
      const double l = mind(1.05, hyp(b.s, b.f)) / orOne(hyp(b.s, b.f));
      set3(T, HL, { b.s * l, 0.07, maxd(0.15, b.f * l) - 0.08 }); T[CY] += clampd(b.s * 0.6, -0.6, 0.6);
    }
  }
  if ((g->move == Move::Stance || g->move == Move::Tall) && !low) { // shuffles and T-pushes show in his feet
    const double q = clampd(vl / 3, -1, 1), a = std::fabs(q);
    g->phase = std::fmod(g->phase + dt * (1.2 + sp * 0.9), 1);
    const double w = fsin(g->phase * kTau) * sat(sp / 1.4) * (1 - a * 0.7);
    const int lead = q > 0 ? AL : AR, trail = q > 0 ? AR : AL, lf = q > 0 ? FL : FR; const double way = sgn(orOne(q));
    T[lead] += way * 0.06 * a; T[trail] -= way * 0.20 * a; T[lf] += way * 0.95 * a; T[HR] -= q * 0.10; T[P] += q * 0.05;
    T[AL + 2] += w * 0.07; T[AR + 2] -= w * 0.07; T[AL] += w * 0.03; T[AR] += w * 0.03;
    const double track = clampd(g->eye.y * 0.25, 0, 0.2); T[HL + 1] += track; T[HRT + 1] += track * 0.7;
    T[P] += g->look * 0.10 * fsin(W.t * 1.7); T[CR] += g->look * 0.16 * fsin(W.t * 1.7);
    if (g->warn > W.t) { T[P + 1] -= 0.05; T[CP] += 0.05; }
    if (sp > 3.4 && vf > 2) T[CP] += 0.15;
  }
  if (g->state == Goalie::Slid) { // the push leg trails, then snaps shut
    const int trail = g->slideX > 0 ? AR : AL; const double k = 1 - ease(g->t / 0.32);
    T[trail] += -g->slideX * 0.16 * k; T[trail + 1] += 0.05 * k; T[trail + 2] -= 0.22 * k; T[HR] += -g->slideX * 0.10; T[CR] += -g->slideX * 0.06;
  }
  // chase the pose: a push of acceleration, then a ceiling on speed
  const Spec r = rates(*g); const double eager = 1 - fexp(-34 * dt);
  for (int i = 0; i < N; i++) {
    const double want = clampd((T[i] - g->s[i]) * 21, -r[i], r[i]);
    g->v[i] += (want - g->v[i]) * eager;
    g->s[i] += g->v[i] * dt;
  }
  // sliding: pads glide, blades bite
  const double flat = g->s[P + 1] < 0.60 ? 2.4 : g->state == Goalie::Save ? 5 : 0, fr = flat != 0 ? maxd(0, sp - flat * dt) / orOne(sp) : 1;
  g->vx *= fr; g->vz *= fr;
  if (g->state == Goalie::Idle && low) { g->vx *= 0.95; g->vz *= 0.95; }
  g->x += g->vx * dt; g->z += g->vz * dt;
  const double s = guards(W, g), gx = s * GOAL;
  if (!g->pulled && g->state != Goalie::Playing) { // he knows where his posts are
    if ((gx - g->x) * s < 0.16 && std::fabs(g->z) < POST + 0.35) { g->x = gx - s * 0.16; g->vx *= 0.3; }
    if (std::fabs(g->z) > 0.95 && g->z * g->vz > 0) g->vz *= fexp(-9 * dt);
    if ((gx - g->x) * s > 1.9 && g->vx * s < 0) g->vx *= fexp(-9 * dt);
    g->z = clampd(g->z, -1.9, 1.9);
  }
  if (g->pulled) { const Boards b = boards(g->x, g->z); if (b.d < 0.3 && !g->leaving) { g->x += b.nx * (0.3 - b.d); g->z += b.nz * (0.3 - b.d); } }
  else if (g->state == Goalie::Playing) roundTheNet(g, gx, s);
  contact(W, g);
  goaliePose(g, dt);
}

/** Bones, the stick, and the shapes the puck can hit, at this instant. */
void goaliePose(Goalie* g, double dt) {
  const bool right = g->hand < 0; const Spec sp = right ? mirror(g->s) : g->s;
  const Placed root{ { g->x, 0, g->z }, rotY(g->h) };
  g->prev = g->bones; g->prevStick = g->stick;
  g->bones = solve(sp, &root, { wrap(g->head.yaw - g->h), g->head.pitch - 0.05, 0 }, true);
  if (!g->prev) g->prev = g->bones;
  const Bones& b = *g->bones; const Bones& p = *g->prev;
  const int hb = right ? kHandL : kHandR, hg = right ? kHandR : kHandL;
  // the stick hangs from the blocker hand and lies on the ice where he wants it
  const Vec3 G = b.o[hb] + apply(b.f[hb], { 0, 0.088, -0.036 });
  g->hold = toward(g->hold, g->move == Move::Poke ? 1.22 : g->move == Move::Play ? 1.12 : g->move == Move::DiveR ? 1.0 : 0.70, 5 * dt);
  const Vec3 want = root.o + apply(root.f, get3(sp, ST));
  const double hx = want.x - G.x, hz = want.z - G.z, l0 = hyp(hx, hz), hl = l0 != 0 ? l0 : 1e-4;
  const double drop = clampd(G.y - want.y, 0, g->hold * 0.985), run = std::sqrt(g->hold * g->hold - drop * drop);
  const Vec3 heel{ G.x + hx / hl * run, G.y - drop, G.z + hz / hl * run };
  g->stick = stickFrame(heel, unit(G - heel), kGoalieLie);
  if (!g->prevStick) g->prevStick = g->stick;
  std::vector<Shape>& c = g->shapes; c.clear();
  const double q = right ? -1 : 1;
  const auto now = [&b](int i, const Vec3& v) { return b.o[i] + apply(b.f[i], v); };
  const auto then = [&p](int i, const Vec3& v) { return p.o[i] + apply(p.f[i], v); };
  const auto box = [&](Part part, int i, const Vec3& middle, const Vec3& half) { Shape s; s.box = true; s.part = part; s.o = now(i, middle); s.o0 = then(i, middle); s.f = b.f[i]; s.half = half; c.push_back(s); };
  const auto capsule = [&](Part part, int i, int j, double r) { Shape s; s.part = part; s.a = b.o[i]; s.b = b.o[j]; s.a0 = p.o[i]; s.b0 = p.o[j]; s.r = r; c.push_back(s); };
  box(Part::Pad, kShinL, { 0, 0.153, 0.095 }, { 0.142, 0.379, 0.052 }); box(Part::Pad, kShinR, { 0, 0.153, 0.095 }, { 0.142, 0.379, 0.052 });
  box(Part::Glove, hg, { 0.018 * q, 0.112, -0.03 }, { 0.145, 0.178, 0.065 }); box(Part::Blocker, hb, { 0, 0.015, 0.064 }, { 0.104, 0.195, 0.022 });
  box(Part::Body, kChest, { 0, 0.09, 0.02 }, { 0.245, 0.20, 0.17 }); box(Part::Body, kSpine, { 0, 0.03, 0.02 }, { 0.215, 0.17, 0.16 });
  capsule(Part::Arm, kArmL, kForeL, 0.092); capsule(Part::Arm, kArmR, kForeR, 0.092); capsule(Part::Arm, kForeL, kHandL, 0.070); capsule(Part::Arm, kForeR, kHandR, 0.070);
  capsule(Part::Leg, kThighL, kShinL, 0.118); capsule(Part::Leg, kThighR, kShinR, 0.118);
  { const Vec3 middle{ 0, 0.045, 0.03 }; Shape s; s.part = Part::Mask; s.a = s.b = now(kHead, middle); s.a0 = s.b0 = then(kHead, middle); s.r = 0.158; c.push_back(s); }
  const Placed& st = *g->stick; const Placed& s0 = *g->prevStick;
  const Vec3 u{ -fcos(kGoalieLie), fsin(kGoalieLie), 0 }, w{ fsin(kGoalieLie), fcos(kGoalieLie), 0 };
  const auto stick = [&](const Vec3& at, const Frame& f, const Vec3& half) { Shape s; s.box = true; s.part = Part::Stick; s.o = st.o + apply(st.f, at); s.o0 = s0.o + apply(s0.f, at); s.f = f; s.half = half; c.push_back(s); };
  stick(u * 0.36, mul(st.f, Frame{ w, u, cross(w, u) }), { 0.047, 0.31, 0.014 });  // the paddle
  stick({ 0.185, 0.047, 0.005 }, st.f, { 0.19, 0.048, 0.013 });                    // the blade
}

// ---- puck against goalie --------------------------------------------------------------------------------------------
bool goaliePuck(Match& W, Goalie* g, Puck& k, double frac) {
  constexpr double PR = 0.030;
  if (k.held || hyp(k.x - g->x, k.z - g->z) > 2.1 || k.y > 2) return false;
  const Vec3 at{ k.x, k.y + 0.013, k.z };
  for (const Shape& c : g->shapes) {
    Vec3 n, cv, lp; double depth;
    if (c.box) {
      const Vec3 o = mix(c.o0, c.o, frac), l = applyInverse(c.f, at - o);
      const Vec3 q{ clampd(l.x, -c.half.x, c.half.x), clampd(l.y, -c.half.y, c.half.y), clampd(l.z, -c.half.z, c.half.z) }, e = l - q; const double d = len(e);
      if (d > PR) continue;
      if (d > 1e-6) { n = apply(c.f, e * (1 / d)); depth = PR - d; }
      else { // inside: out through the face it came at
        const Vec3 v = applyInverse(c.f, { k.vx, k.vy, k.vz }); int bi = 2; double bt = 1e9;
        for (int i = 0; i < 3; i++) { const double s = -sgn(orOne(v[i])), t = (c.half[i] - l[i] * s) / (std::fabs(v[i]) + 1e-3); if (t < bt) { bt = t; bi = i; } }
        const double s = -sgn(orOne(v[bi])); Vec3 a; a[bi] = s; n = apply(c.f, a); depth = c.half[bi] - l[bi] * s + PR;
      }
      lp = l; cv = (c.o - c.o0) * 60;
    } else {
      const Vec3 a = mix(c.a0, c.a, frac), b = mix(c.b0, c.b, frac), ab = b - a; const double L2 = dot(ab, ab), t = L2 > 1e-9 ? sat(dot(at - a, ab) / L2) : 0;
      const Vec3 e = at - mad(a, ab, t); const double d = len(e);
      if (d > c.r + PR || d < 1e-6) continue;
      n = e * (1 / d); depth = c.r + PR - d; cv = (c.a - c.a0) * 60;
    }
    const Vec3 v{ k.vx - cv.x, k.vy - cv.y, k.vz - cv.z }; const double vn = dot(v, n), sp = len(v);
    k.x += n.x * depth; k.y = maxd(0, k.y + n.y * depth); k.z += n.z * depth;
    if (vn >= 0) return false;
    const bool live = W.live || W.shootLive; const ShotPtr shot = k.shot;
    if (c.part == Part::Glove && lp.z < 0.035 && sp > 3 && live) { // into the pocket?
      const double q = g->hand < 0 ? -1 : 1, off = hyp((lp.x - 0.03 * q) / 0.13, (lp.y - 0.118) / 0.16);
      if (off < 1.12 && W.rand.next() < 0.985 - 0.34 * off * off + 0.10 * (g->a.glove - 0.5) - (sp > 40 ? 0.06 : 0)) return secure(W, g, k, true, shot, sp);
    }
    const bool soft = (c.part == Part::Body || c.part == Part::Arm || c.part == Part::Leg) && sp > 5 && live;
    const double e = liveliness(c.part) * (c.part == Part::Pad ? 1.25 - 0.55 * g->a.rebound : 1);
    const double spin = W.rand.range(-0.06, 0.06);
    k.vx -= (1 + e) * vn * n.x; k.vy -= (1 + e) * vn * n.y; k.vz -= (1 + e) * vn * n.z;
    const double tv = 0.80; k.vx *= tv; k.vy *= tv; k.vz *= tv;
    const double ca = fcos(spin), sa = fsin(spin), rx = k.vx * ca - k.vz * sa, rz = k.vx * sa + k.vz * ca; k.vx = rx; k.vz = rz;
    if (vn < -1.5) {
      W.effect(c.part == Part::Stick ? FxType::Stick : c.part == Part::Mask ? FxType::Mask : FxType::Pad, k.x, k.z, sat(-vn / 32)).y = k.y;
      touchPuck(W, g, c.part == Part::Stick || c.part == Part::Blocker ? TouchKind::Stick : TouchKind::Body);
      if (shot) { W.onSave(g, c.part, false, shot); k.shot.reset(); }
      g->readAt = W.t + 0.12;
      if (soft && W.rand.next() < 0.30 + 0.55 * g->a.rebound) return secure(W, g, k, false, nullptr, sp);
    }
    return true;
  }
  return false;
}

/** The puck is his: covered, until the whistle or until he gives it to a defender. */
void goalieHolds(Match& W, Goalie* g, double dt) {
  Puck& k = W.puck; const Bones& b = *g->bones; const int hg = g->hand < 0 ? kHandR : kHandL; const double q = g->hand < 0 ? -1 : 1;
  g->held += dt;
  const Vec3 at = g->heldByGlove || g->held > 0.35 ? b.o[hg] + apply(b.f[hg], { 0.03 * q, 0.13, -0.055 }) : b.o[kChest] + apply(b.f[kChest], { 0, -0.02, 0.20 });
  k.x = damp(k.x, at.x, 30, dt); k.y = maxd(0, damp(k.y, at.y, 30, dt)); k.z = damp(k.z, at.z, 30, dt);
  if (!W.live && !W.shootLive) return;
  double foe = 99, md = 9; const Skater* mate = nullptr;
  for (const Skater* p : W.skaters) { const double d = hyp(p->x - g->x, p->z - g->z); if (p->team != g->team) foe = mind(foe, d); else if (d < md) { md = d; mate = p; } }
  if (W.shootLive) { if (g->held > 0.25) W.onFreeze(g, true); return; }
  if (g->held > 0.55 || (foe < 1.8 && g->held > 0.25)) {
    if (foe > 6.5 && mate && g->a.puck > 0.35 && g->held < 0.9) { // nobody near: keep it moving
      k.held = nullptr; const double a = fatan2(mate->x - g->x, mate->z - g->z);
      k.x = g->x + fsin(a) * 0.7; k.z = g->z + fcos(a) * 0.7; k.y = 0.02; k.vx = fsin(a) * 5; k.vz = fcos(a) * 5;
      g->state = Goalie::After; g->t = 0; touchPuck(W, g, TouchKind::Stick);
    } else W.onFreeze(g, foe < 4);
  }
}

} // namespace fsh
