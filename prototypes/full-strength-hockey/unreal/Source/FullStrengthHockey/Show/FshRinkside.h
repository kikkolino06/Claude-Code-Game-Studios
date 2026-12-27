// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
#pragma once
// Everything on the ice that changes shape while you play: what the blades leave behind, the snow and
// chips they throw, paper from the roof, the marks that help the person at the controls, and the two nets.
// Shapes are triangles in metres in the world's own axes (x along the rink, y up, z across), front face
// anticlockwise.
#include "../Core/FshFilm.h"
#include <array>
#include <cstdint>
#include <map>
#include <string>
#include <vector>

namespace fsh {

struct Point { float x, y, z, nx, ny, nz, u, v; uint8_t r, g, b, a; };
struct Solid {
  std::vector<Point> p; std::vector<int> i;
  std::vector<std::array<float, 4>> more; // four numbers beside each point, for surfaces that ask for them; or none at all
  void clear() { p.clear(); i.clear(); more.clear(); }
  int add(const Vec3& at, const Vec3& n, double u, double v, uint32_t rgb = 0xffffff, double a = 1);
  void tri(int a, int b, int c) { i.push_back(a); i.push_back(b); i.push_back(c); }
  void quad(int a, int b, int c, int d) { tri(a, b, c); tri(a, c, d); }
};

// ---- blade marks ------------------------------------------------------------------------------------------
/** A picture of the ice: red is how deep it is cut, green how much snow lies on it. It keeps smaller copies
 *  of itself, so that thin lines stay calm far away, and knows which squares have changed. */
class Marks {
public:
  static constexpr double kX = 31, kZ = 13.4;       // half of what the picture covers, metres
  static constexpr int kTile = 64, kLevels = 6;
  explicit Marks(int width = 4096);
  int width(int level = 0) const { return W >> level; }
  int height(int level = 0) const { return H >> level; }
  const std::vector<uint8_t>& pixels(int level) const { return levels[static_cast<size_t>(level)]; } // two bytes a pixel
  /** Clean ice with the marks of a warm-up on it; k: how many. */
  void fresh(double k = 1);
  /** After each step of the game: blades cut, stops scrape, and very slowly it all fades. */
  void cut(const Film& film, double dt);
  void line(double ax, double az, double bx, double bz, double w, double cutK, double snowK, bool rough = false);
  struct Square { int level, x, y, w, h; };
  /** The squares that changed since the last call, at every size. */
  std::vector<Square> changed();
private:
  void blade(int id, double x, double z, bool on, double side, double k);
  void touch(int x0, int y0, int x1, int y1);
  void shrink(int tx, int ty);
  int W, H, cols, rows, fading = 0; double age = 0; unsigned noise = 1;
  std::array<std::vector<uint8_t>, kLevels> levels; std::vector<uint8_t> dirty;
  std::map<int, rink::Spot> last;
};

// ---- snow, chips, paper --------------------------------------------------------------------------------------
class Spray {
public:
  explicit Spray(size_t most = 1400) : bits(most), rand(8) {}
  void clear() { for (Bit& b : bits) b.age = b.life = 0; }
  /** Snow off a blade: from (x,z), thrown towards (dx,dz), k strength 0..1. */
  void snow(double x, double z, double dx, double dz, double k);
  /** Hard little pieces where something struck. */
  void chips(double x, double y, double z, int n, double speed, uint32_t rgb = 0xe6f2ff);
  /** Paper from the roof in the winner's colours. */
  void confetti(const std::vector<uint32_t>& colours, int n);
  void update(double dt);
  /** Little squares turned to the camera. In u and v a flake runs from -1 to 1 and is round; paper has 0. */
  void draw(Solid& out, const Vec3& eye, const Vec3& look) const;
  int living() const { return live; }
private:
  enum Kind { Snow, Chip, Paper };
  struct Bit { Vec3 p, v; double age = 0, life = 0, size = 0; Kind kind = Snow; uint32_t rgb = 0; };
  void add(const Vec3& p, const Vec3& v, double life, double size, Kind kind, uint32_t rgb);
  std::vector<Bit> bits; size_t next = 0; int live = 0; Random rand;
};

// ---- marks for the person at the controls ----------------------------------------------------------------------
/** The ring under his man with the wedge he looks into, a dashed ring on the men he has seen coming, and one
 *  under the team-mate his pass would find. Flat on the ice. */
class Guides {
public:
  void draw(Solid& out, const Match& W, const std::map<int, const Figure*>& men, const std::vector<uint32_t>& colours, double dt, bool inHelmet);
private:
  double t = 0;
};
/** The dark spot on the ice under the puck, so that the eye finds it from the stands. */
void puckHalo(Solid& out, const Vec3& puck, const Vec3& eye, double fov);

// ---- nets ----------------------------------------------------------------------------------------------------------
/** One goal: a frame that never bends, and cords that do. side: +1 at the +x end. */
class GoalNet {
public:
  explicit GoalNet(double end) : side(end) {}
  /** The parts, about the middle of the goal line: red pipe, white pipe, and the cords. */
  void frame(Solid& red, Solid& white) const;
  void cords(Solid& out) const;
  void bottle(Solid& body, Solid& cap) const;
  void strike(double x, double y, double z, double k);
  void update(double dt);
  void reset() { pop = 0; amp = speed = 0; }
  bool moving() const { return std::fabs(amp) > 0.002 || std::fabs(speed) > 0.02; }
  /** Where the bottle on the roof is, and how far it has turned. */
  Placed bottlePlace() const;
  double side;
private:
  Vec3 hit; double amp = 0, speed = 0, pop = 0;
};

} // namespace fsh
