// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
#pragma once
// The rink: a full-size sheet of ice in metres, its lines, nets, boards and face-off spots.
#include "FshMath.h"
#include <functional>

namespace fsh {

namespace rink {
constexpr double HALF_L = 30.48, HALF_W = 12.95, CORNER = 8.53;       // half length, half width, corner radius
constexpr double GOAL = 27.13;                            // goal lines
constexpr double BLUE = 7.62, BLUE_IN = 7.925;            // the blue line's neutral edge and its zone edge
constexpr double POST = 0.915, BAR = 1.22, POST_R = 0.03; // the goal mouth
constexpr double NET_D = 1.12, NET_TOP = 0.56, NET_BACK = 0.78; // depth on the ice, depth at the top, half width at the back
constexpr double CREASE_R = 1.83, CREASE_W = 1.22;
constexpr double CIRCLE = 4.57, DOT_X = 21.03, DOT_Z = 6.71, NEUTRAL_X = 6.10;
constexpr double TRAP_IN = 3.35, TRAP_OUT = 4.27;         // the goalie's trapezoid behind the goal line
constexpr double BOARD = 1.07, GLASS_END = 2.44, GLASS_SIDE = 1.83;
constexpr double PUCK_R = 0.0381, PUCK_H = 0.0127;

struct Spot { double x, z; };
constexpr int kDots = 9;
extern const Spot DOTS[kDots]; // centre ice first

struct Boards { double d, nx, nz; };
/** Room left to the boards at a point (positive inside) and the way back in. */
Boards boards(double x, double z);
/** A point pulled inside the boards by a margin. */
Spot inside(double x, double z, double margin);
/** Glass height above the ice at a board position. */
double glass(double x);
bool inCrease(double x, double z, double side);
/** Is a goalie behind the goal line allowed to touch the puck here? */
bool inTrapezoid(double x, double z);
/** The nearest face-off spot to a point, out of those the filter allows. */
Spot nearestDot(double x, double z, const std::function<bool(const Spot&)>& ok = nullptr);
} // namespace rink

} // namespace fsh
