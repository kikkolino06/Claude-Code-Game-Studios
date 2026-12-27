// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
#pragma once
// The arena from outside, at dusk, with its town round it: streets, towers with lit windows, a harbour
// and the bowl of the arena on its square in the home club's colours. Everything is worked out from a
// seed; the surfaces are painted by the material M_City. And the lit frame the players come out of.
#include "FshArt.h"
#include "FshRinkside.h"

namespace fsh {

/** The number of a surface, as M_City knows it. */
enum class CityPart { Sky, Ground, Towers, Hall, Bowl, Ribbon, Roof, Canopy, Posts, Name, Painted };
struct CityPiece { CityPart part = CityPart::Sky; Solid shape; Image map; };

class City {
public:
  /** Metres; the middle of the arena's square is at 0, 0, 0. */
  static constexpr double kLong = 74, kDeep = 58, kBlock = 92, kRoad = 22;
  City(const Club& home, const std::string& arena, double seed);
  std::vector<CityPiece> pieces;
  uint32_t dark = 0, bright = 0;        // the club's two colours, as its arena wears them
  /** What moves in the air: beams over the roof and snow round the camera. */
  void air(Solid& out, double t, const Vec3& eye, const Vec3& look) const;
private:
  void towers(Random& r);
  void arena(const Club& home, const std::string& name);
  void square(Random& r);
  Solid& piece(CityPart part) { pieces.push_back({ part, {}, {} }); return pieces.back().shape; }
  std::vector<Vec3> flakes;
};

/** What stands where the players come out: a lit frame in the club's colours, black cloth behind it. */
struct Gate {
  static constexpr double kX = -15.5, kZ = -12.75; // where the door is
  Solid frame, lamps, cloth, passage, sign; Image name; uint32_t colour = 0;
  explicit Gate(const Club& home);
  /** Cold smoke that rolls out over the ice. */
  void smoke(Solid& out, double t, double k, const Vec3& eye) const;
private:
  struct Puff { double x, z, a, b; }; std::vector<Puff> puffs;
};

} // namespace fsh
