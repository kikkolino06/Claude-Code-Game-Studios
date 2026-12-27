// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
#pragma once
// From what a player is doing to how he looks doing it: pose, grip, head, eyes and face. Every step
// is written into a take (plain numbers), so the picture can be drawn between two steps and the last
// nine seconds can be played back from any camera.
#include "FshMatch.h"

namespace fsh {

/** Where each thing sits in a person's numbers. */
namespace film {
enum { X = 0, Z = 1, H = 2, LOOK_YAW = 3, LOOK_PITCH = 4, EYE_YAW = 5, EYE_PITCH = 6, STICK = 7, FACE = 19, SIZE = 26, NO_STICK = 27, SPEC = 28, N = SPEC + spec::N };
/** blinks, breath, effort and joy, each 0..1 */
enum { BLINK_L, BLINK_R, OPEN, SMILE, GRIT, BROW, RAISE, FACES };
constexpr int kMost = 20, kKeep = 60 * 9;
}
enum class FigureKind { Skater, Goalie, Official };

/** One step on film. */
struct Take {
  struct Man { int key = 0; FigureKind kind = FigureKind::Skater; const Person* who = nullptr; std::array<float, film::N> data{}; };
  int n = 0, cut = 0; double t = 0;
  std::array<Man, film::kMost> men;
  struct { float x, y, z, ang, tilt, hidden, speed; } puck{};
  struct { float pushX, pushZ, a, shake; } nets[2]{};
};

/** One person ready to draw. */
struct Figure {
  int key = 0; FigureKind kind = FigureKind::Skater; const Person* who = nullptr;
  double x = 0, z = 0, h = 0, size = 1, eyeYaw = 0, eyePitch = 0;
  std::array<double, film::FACES> face{};
  Bones bones;                          // in the world, at size 1 about his own feet
  bool hasStick = false; Placed stick;
};

/** The film of the match: the newest take, the one before, and the last nine seconds. */
class Film {
public:
  Film() : roll(static_cast<size_t>(film::kKeep)) {}
  const Take& shoot(Match& W, double dt);
  const Take& now() const { return roll[static_cast<size_t>(head)]; }
  const Take& last() const { return count > 1 ? ago(1) : now(); }
  /** back: how many takes ago. */
  const Take& ago(int back) const { return roll[static_cast<size_t>((head - (back < count ? back : count - 1) + film::kKeep) % film::kKeep)]; }
  int length() const { return count; }
private:
  std::vector<Take> roll; int head = 0, count = 0;
};

/** Man i of take b, a share t of the way from take a: bones, stick, head and face. */
Figure between(const Take& a, const Take& b, int i, double t);
/** Poses for the bench: sitting, watching the puck, some leaning on the boards. */
Spec benchPose(int i, double t);

} // namespace fsh
