// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
#pragma once
// Where the camera is: from the stands, from behind your team, over your man's shoulder, from inside his
// helmet; close-ups between plays, replay angles, and the title's slow shots. Angles in degrees, up and down.
#include "../Core/FshFilm.h"
#include <string>

namespace fsh {

struct CameraView { const char* id; const char* name; };
extern const CameraView kViews[4];

/** What a camera shows this frame. */
struct Shot { Vec3 p{ 0, 12, 29 }, at, up{ 0, 1, 0 }; double fov = 28, zNear = 0.12; };
/** A person as far as finding a clear line to somebody goes. */
struct Bystander { int key; FigureKind kind; double x, z; };

class Cameras {
public:
  struct Playing {
    double x = 0, z = 0, vx = 0;        // the puck
    const Figure* who = nullptr;        // the person's own skater, as he is drawn
    double dir = 1;                     // the way his team attacks
    bool attack = false;                // his team has the puck
    double pointer[2] = { 0, 0 };       // -1..1, right and down positive
    bool wide = false, dead = false;    // a penalty shot; the whistle has gone
  };
  struct Close { double back = 3, drift = 0, fov = 30, low = 0.16, k = 7, y = 0; bool free = false; const std::vector<Bystander>* men = nullptr; };

  const char* name() const { return kViews[index()].name; }
  void next();
  /** Go to a place at once or glide there: k is how fast, 0 at once. */
  void go(const Vec3& to, const Vec3& look, double lens, double k, double dt);
  /** The way "up" on the stick points on the ice, as an angle. */
  double heading() const { return mode == "side" || shot ? kPi : std::atan2(at.x - p.x, at.z - p.z); }
  void play(const Playing& s, double dt);
  void portrait(const Figure& q, double dt, const Close& o);
  void portrait(const Figure& q, double dt) { portrait(q, dt, Close()); }
  /** Replay angles 0..5 for a goal at side s: over the glass, low by the boards, over the bar, from inside the
   *  net, by the circle, at the goalie's feet. */
  void replay(int n, double s, const Vec3& puck, const Figure* who, double dt);
  /** The title and the breaks: long slow looks round a live arena. */
  void tour(double time, const Vec3& puck, const std::vector<Bystander>& men, double dt);
  /** What was decided, with the shake of a hit or a goal. */
  Shot show(double dt);

  std::string mode = "side";
  Vec3 p{ 0, 12, 29 }, at, up{ 0, 1, 0 };
  double fov = 28, kick = 0, yaw = 0, focus = 0;
  bool cut = true, shot = false;
  int hide = 0;                         // the man whose head the camera is in
private:
  int index() const;
  double fx = 0, fz = 0, t = 0, side = 0, t0 = 0; bool sided = false;
};

} // namespace fsh
