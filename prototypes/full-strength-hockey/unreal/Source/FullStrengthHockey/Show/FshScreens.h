// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
#pragma once
// Words and figures over the picture: the score, the man you play, what was called, who scored, short
// advice the first time something matters; and the menus, for mouse, keys and gamepad alike.
#include "FshArt.h"
#include "FshDraw.h"
#include <set>

namespace fsh {

/** The colours of the screens. */
namespace tone {
inline const Colour INK = Colour::hex(0x0a1119), LINE = Colour::hex(0x2a3b4d), ICE = Colour::hex(0xeef4f7), DIM = Colour::hex(0xa9bac8), HOT = Colour::hex(0xffc531), WHITE{ 1, 1, 1 }, DARK = Colour::hex(0x1b2836), PANEL = Colour::hex(0x0c141d, .95), SOFT = Colour::hex(0x0a1119, .86), BUTTON = Colour::hex(0x22323f);
}

/** What the person chose, kept on this computer. */
struct Settings {
  std::map<std::string, std::string> v;
  Settings();
  bool on(const std::string& k) const { return v.at(k) == "1"; }
  int num(const std::string& k) const;
  double real(const std::string& k) const;
  const std::string& text(const std::string& k) const { return v.at(k); }
  void set(const std::string& k, const std::string& to) { v[k] = to; }
  void set(const std::string& k, int to) { v[k] = std::to_string(to); }
  /** The next or the one before of what can be chosen. */
  void pick(const std::string& k, int d);
  std::string say(const std::string& k) const;
  std::string save() const;
  void load(const std::string& text);
};
extern const char* const kRinks[6];
/** What a club is painted in on the screen, its strong colour and the one beside it. */
struct Tones { Colour main, second; };
Tones tonesOf(const Match& W, int team);
const Club& clubOf(const Match& W, int team);
const Kit& kitOf(const Match& W, int team);
void crestAt(Draw& d, const Club& c, const Kit& k, double x, double y, double size, double alpha = 1);

class Hud {
public:
  bool pad = false;                       // name the buttons of a gamepad in the advice
  void clear();
  void news(const News& n, const Match& W);
  void advice(const std::string& words, double secs);
  /** Teach something once or twice, when it first matters. */
  bool teach(const std::string& id, const std::string& words, int most = 2);
  void replay(bool on, const std::string& text = "");
  void step(const Match& W, double dt);
  struct Look { bool play = true, over = false; };
  void draw(Draw& d, const Match& W, const Look& look);
  bool busy() const { return tipT > 0 || lowT > 0; }
  void dropLower() { lowT = 0; }
  std::map<std::string, int> seen;
private:
  struct Toast { std::string big, under; Colour c; bool strong; double t, age = 0; };
  struct Lower { int team = -1; std::string big, a, b; } low;
  void lower(int team, const std::string& big, const std::string& a, const std::string& b, double secs);
  std::vector<Toast> toasts; double lowT = 0, lowAge = 0, tipT = 0, tipAge = 0; std::string tip, tipId, tag; bool tagOn = false;
};
/** The match in numbers, and its goals. Both return the height they took. */
double drawNumbers(Draw& d, const Match& W, double x, double y, double w);
double drawGoals(Draw& d, const Match& W, double x, double y, double w, double most);

/** Buttons drawn anew every frame; what the pointer is over is chosen, arrows move, Enter fires. */
class Ui {
public:
  explicit Ui(Draw& draw) : d(draw) {}
  Draw& d;
  struct Pointer { double x = -1, y = -1, wheel = 0; bool moved = false, hit = false, down = false; } pointer;
  struct Event { std::string act; int way = 0; double value = 0; };
  std::vector<Event> events;
  std::string page, at;                   // the screen, and what is chosen on it
  bool typing = false;                    // letters go into a box, not to the menu
  void open(const std::string& name) { page = name; at.clear(); known.clear(); scroll = 0; }
  void begin();
  void end();
  /** Something to choose. Returns if it is chosen now. */
  bool spot(const std::string& act, double x, double y, double w, double h, bool pick = false, bool first = false);
  /** Arrow keys and Enter, by name: up, down, left, right, enter. */
  bool key(const std::string& k);
  // pieces of a page, sized in rem
  void button(const std::string& act, const std::string& text, double& x, double y, bool hot = false, bool first = false);
  void line(const std::string& act, const std::string& text, double x, double y, double w = 0, bool first = false);
  void row(const std::string& act, const std::string& name, const std::string& note, const std::string& value, double x, double y, double w);
  double drag(const std::string& act, double x, double y, double w, double h, double value); // a slider, 0..1
  double scroll = 0, scrollMost = 0;
  double top = -1e9, bottom = 1e9;        // what is drawn now scrolls between these
  /** The pointer took hold of this one and has not let go. */
  bool holding(const std::string& act) const { return held == act && pointer.down; }
  bool holdingAny() const { return !held.empty(); }
private:
  struct Spot { std::string act; double x, y, w, h; bool pick, first; double top, bottom; bool under(const Pointer& p) const { return p.x >= x && p.x < x + w && p.y >= y && p.y < y + h && p.y >= top && p.y < bottom; } };
  std::vector<Spot> spots, known; std::string held;
};

struct ScreenInfo { std::string kind = "setup", title, next, engine; const Match* W = nullptr; };
/** Draw the open page: title, setup, settings, how, pause, rest, over. */
void drawScreen(Ui& ui, const Settings& S, const ScreenInfo& o);
/** The band that sweeps across between the match and a replay. k: 0..1. */
void drawWipe(Draw& d, const Match& W, int team, double k);

} // namespace fsh
