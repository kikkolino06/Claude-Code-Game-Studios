// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
#pragma once
// Before the first face-off: the arena from outside with its city, the home side coming out of the gate,
// both clubs circling, a few warm-up shots (played by the real rules of the puck and the real goalie, a
// moment earlier, and shown as film), and the goalie getting loose. Any key goes to the game.
#include "FshShow.h"

namespace fsh {

/** A way over the ice through some points, skated at even speed. */
class Way {
public:
  struct At { double x, z, h, bend; };  // place, heading, and how it bends there
  Way() = default;
  Way(const std::vector<P2>& points, bool closed);
  At at(double metres) const;
  double length = 0;
private:
  P2 spot(double s) const;
  std::vector<P2> p; std::vector<double> d; bool loop = false;
};

class Opening : public Act {
public:
  Opening(Show& show, double seed);
  void step(double dt) override;
  void draw(Picture& out, double dt, double aspect) override;
  void words(Ui& ui) override;
  void close() override;
  enum Scene { Outside, Door, Out, Lap, Shots, Stretch, Reflex, Scenes };
  Scene scene() const { return now; }
  void go(Scene s);                     // for tests: jump to a scene
  size_t filmed() const { return film.size(); }
private:
  struct Reel { std::vector<Take> l; double side = 1; const Skater* shooter = nullptr; };
  void develop(int steps);
  void caption(const std::string& small, const std::string& large);
  Figure runner(const Skater& p, const Way& way, double s, double v, bool glide = false) const;
  /** The goalie's joints chase a pose the way they do in a match. */
  Figure keeper(Goalie& g, double x, double z, double h, const Spec& want);
  void others(std::vector<Figure>& out, const Reel& f) const;
  Goalie& goalie();
  Show& show; Match& W; std::unique_ptr<Match> warm; Film roll; std::vector<Reel> film;
  Scene now = Outside; double at = 0, over = -1, posed = -1, gz = 0; Phase was = Phase::Setup; size_t want = 3, reeling = 99; bool set = false;
  Way line, rings[2]; Seated seated; std::string big, small_; double told = 99;
};

} // namespace fsh
