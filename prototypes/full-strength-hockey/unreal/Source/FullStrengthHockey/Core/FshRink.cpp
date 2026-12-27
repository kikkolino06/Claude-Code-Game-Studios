// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
#include "FshRink.h"

namespace fsh { namespace rink {

const Spot DOTS[kDots] = {
  { 0, 0 },
  { -NEUTRAL_X, -DOT_Z }, { -DOT_X, -DOT_Z }, { -NEUTRAL_X, DOT_Z }, { -DOT_X, DOT_Z },
  { NEUTRAL_X, -DOT_Z }, { DOT_X, -DOT_Z }, { NEUTRAL_X, DOT_Z }, { DOT_X, DOT_Z },
};

Boards boards(double x, double z) {
  const double ax = std::fabs(x), az = std::fabs(z), qx = ax - (HALF_L - CORNER), qz = az - (HALF_W - CORNER);
  if (qx > 0 && qz > 0) {
    const double h = hyp(qx, qz), l = h != 0 ? h : 1e-6;
    return { CORNER - l, (-qx / l) * sgn(x), (-qz / l) * sgn(z) };
  }
  const double dx = HALF_L - ax, dz = HALF_W - az;
  if (dx < dz) return { dx, -sgn(x), 0 };
  return { dz, 0, -sgn(z) };
}

Spot inside(double x, double z, double margin) {
  for (int i = 0; i < 2; i++) {
    const Boards b = boards(x, z);
    if (b.d < margin) { x += b.nx * (margin - b.d); z += b.nz * (margin - b.d); }
  }
  return { x, z };
}

double glass(double x) { return BOARD + (std::fabs(x) > 18 ? GLASS_END : GLASS_SIDE); }

bool inCrease(double x, double z, double side) {
  const double d = GOAL - side * x;
  return d >= -0.05 && std::fabs(z) <= CREASE_W && hyp(d, z) <= CREASE_R;
}

bool inTrapezoid(double x, double z) {
  const double d = std::fabs(x) - GOAL;
  if (d <= 0) return true;
  return std::fabs(z) <= TRAP_IN + (TRAP_OUT - TRAP_IN) * sat(d / (HALF_L - GOAL));
}

Spot nearestDot(double x, double z, const std::function<bool(const Spot&)>& ok) {
  const Spot* best = &DOTS[0];
  double bd = 1e9;
  for (const Spot& d : DOTS) {
    if (ok && !ok(d)) continue;
    const double q = hyp(d.x - x, d.z - z);
    if (q < bd) { bd = q; best = &d; }
  }
  return *best;
}

} } // namespace fsh::rink
