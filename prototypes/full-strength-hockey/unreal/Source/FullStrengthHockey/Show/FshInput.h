// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
#pragma once
// Keyboard, mouse and gamepads, turned into what a skater wants to do. Keys go by where they are on the
// keyboard ("KeyW", "Space", "ArrowUp"), so any layout works; the mouse buttons count as keys ("Mouse0" left,
// "Mouse2" right). Gamepad buttons: 0 A, 1 B, 2 X, 3 Y, 4 LB, 5 RB, 6 LT, 7 RT, 8 Back, 9 Start, 10 and 11 the
// sticks pressed, 12 to 15 the cross up, down, left, right.
#include "../Core/FshMatch.h"
#include <map>
#include <set>
#include <string>

namespace fsh {

struct KeyMap { const char* name; std::vector<const char*> keys; };
/** The keys of one person, of the left half and of the right half of a shared keyboard. */
extern const std::vector<KeyMap> kKeysOne, kKeysLeft, kKeysRight;

struct Ray { Vec3 o, d; };
struct Gamepad { double lx = 0, ly = 0, rx = 0, ry = 0; bool button[16] = {}; }; // sticks: right and up are positive

class Controls {
public:
  // from the window
  void press(const std::string& code);
  void release(const std::string& code) { down.erase(code); }
  void letGo() { down.clear(); }
  /** The pointer, in pixels of the window. */
  void point(double x, double y);
  void pad(int i, const Gamepad& state);
  void padsLeft(int count) { pads.resize(static_cast<size_t>(count)); }

  bool is(const std::string& code) const { return down.count(code) || hit.count(code); }
  bool any(const std::vector<const char*>& list) const { for (const char* c : list) if (is(c)) return true; return false; }
  bool wasHit(const char* code) const { return hit.count(code) > 0; }
  /** Call after each step of the game. */
  void after(double dt) { hit.clear(); padHit.clear(); moved = false; idle += dt; }

  struct Hands { const std::vector<KeyMap>* map = &kKeysOne; int pad = -1; bool mouse = false; const Ray* ray = nullptr; double heading = kPi, dir = 1; };
  /** Fill one person's wishes. */
  void fill(User& u, const Hands& o) const;
  /** The pointer from -1 to 1: right and down are positive. */
  void pointer(double W, double H, double out[2]) const;

  std::set<std::string> down, hit;
  std::set<int> padHit;
  std::vector<Gamepad> pads;
  std::string device = "mouse";         // mouse, keys or pad: what he used last
  double x = 0, y = 0, idle = 9; bool moved = false, on = false;
};

} // namespace fsh
