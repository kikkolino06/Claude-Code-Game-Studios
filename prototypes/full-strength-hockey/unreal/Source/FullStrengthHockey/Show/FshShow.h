// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
#pragma once
// The evening from the title to the last horn: menus, the match, what the building and the players'
// mouths do about it, replays, and the picture. Each frame it says what to show; the engine shows it.
#include "FshCameras.h"
#include "FshCity.h"
#include "FshInput.h"
#include "FshRinkside.h"
#include "FshScreens.h"
#include "FshSound.h"
#include <memory>

namespace fsh {

/** All there is to see this frame. */
struct Picture {
  Shot cam;
  double focus = 0, blur = 0;           // metres to what is sharp, 0: everything is; how soft the rest
  double lens = 0, fade = 0, dim = 1;   // how wide-screen the lens is; how black the picture; how far the lamps are up
  bool bars = false;                    // cinema bars above and below
  std::vector<Figure> men; int hidden = 0; // hidden: the man whose head the camera is in
  struct { bool seen = false; Vec3 o; double ang = 0, tilt = 0; } puck;
  struct { double x = 0, z = 0, a = 0; } nets[2]; // [0] at -x, [1] at +x
  Solid flat, air;                      // marks lying on the ice; snow and paper in the air
  bool city = false;                    // outside, over the town
  double gate = 0;                      // the lit frame at the players' door: how bright
};
/** What the building does. */
struct Hall {
  double hum = 0.4, cheer = 0, groan = 0; // how the crowd feels, 0..1
  double show = 0, lamp[2] = { 0, 0 };  // seconds the coloured lights still beat; the goal lamps, [0] at -x
  BigMessage message;                   // on the scoreboard
  std::string name;                     // of the arena
};

/** Somebody who tries things on in the mask studio. The engine dresses only `cast` and repaints what changed. */
struct Fitting {
  bool on = false; std::vector<int> cast; int goalie = -1; // keys of people
  int paint = 0, gear = 0; Image art;   // counters go up when `art`, the mask's picture, or his gear is new
};

/** A filmed or acted scene that takes the picture over: the opening, the mask studio. */
class Act {
public:
  virtual ~Act() = default;
  virtual void step(double dt) = 0;
  virtual void draw(Picture& out, double dt, double aspect) = 0;
  /** Words and buttons over it. */
  virtual void words(Ui&) {}
  /** A button of its own page. True when it was one. */
  virtual bool act(const Ui::Event&) { return false; }
  virtual void type(const std::string&) {}
  /** The person goes back before it is over. */
  virtual void close() {}
  bool done = false; double t = 0;
};

class Show {
public:
  Show();
  ~Show();
  // from the engine, once
  std::function<std::string(const std::string&)> fetch;                    // what was kept under a name, or nothing
  std::function<void(const std::string&, const std::string&)> keep;
  std::function<std::vector<std::string>()> pictures;                       // names of the pictures in the person's logo folder
  std::function<bool(const std::string&, Image&)> open;                     // read one of them
  std::function<void()> browse;                                             // show that folder
  /** Read letters, sounds and what the person kept, and open the doors. False when the data is not there. */
  bool start();
  std::string trouble;                  // why not

  // from the engine, every frame: fill `controls`, then
  void frame(double dt, double width, double height);
  Controls controls; double wheel = 0;  // wheel: down is positive
  void type(const std::string& letters) { typed += letters; }

  // for the engine
  Picture picture; Draw draw; Hall hall; Marks marks; Mixer mixer; Sound sound; GoalNet goals[2] = { GoalNet(-1), GoalNet(1) };
  Settings settings; Fitting fitting; std::string scene = "title";
  int staged = 0;                       // goes up when a new match has to be dressed
  std::unique_ptr<City> city; std::unique_ptr<Gate> gate; int outside = 0; // only while the opening runs; outside goes up when they change
  bool wantsFull = false, wantsOut = false; // set by a button; the engine clears them
  std::string level = "High";           // how fine the picture is, for the settings page
  Match* match() const { return W.get(); }
  bool typing() const { return ui.typing; }
  /** The 52 face shapes of somebody in the picture. */
  void face(const Figure& f, float out[kFaceShapes]) { float s[kFaceShapes]; faceShapes(f, sound.mouth(f.key, s) ? s : nullptr, out); }
  /** What the scoreboard shows changed: paint it again. */
  bool boardChanged();
  bool paused() const { return scene == "pause"; }
  double now() const { return t; }

  // for tests and for the screens
  void begin(const std::string& kind, bool demo = false);
  /** Other people to look at, without a match: for the studio. */
  void lineUp(const MatchOptions& o);
  void saveSettings() { if (keep) keep("settings", settings.save()); }
  Act* acting() const { return stagePlay.get(); }
  void act(const Ui::Event& e);
  void step(double dt);
  std::string replaying() const { return replay ? replay->who_ : ""; }
  bool inReplay() const { return replay.has_value(); }

private:
  struct Clipping { double at, to, speed; int angle; };                    // angle -1: a big hit
  struct Replay { double t = 0; size_t k = 0; double side = 1; int who = -1, on = -1; std::vector<Clipping> shots; std::string who_; };
  struct Big { bool hit; double t; std::string text; int who, on; double x; };
  void go(const std::string& name);
  void openPage(const std::string& name, const std::string& title = "", const std::string& next = "");
  void leave();
  void dropPuck();
  void start(const std::string& kind, bool begun);
  void evening(const std::string& kind);
  void pause();
  void resume();
  void playStep(double dt);
  void tick(double dt);
  void listen(double dt);
  void chat(double dt);
  void advise();
  void swipe(std::function<void()> then);
  Clipping clip(double ago, double from, double to, double speed, int angle) const;
  void goalReplay();
  void shotReplay();
  void bigReplay(const Big& b);
  void endReplay();
  void compose(double alpha, double dt, double aspect);
  void overlay(double dt);
  const Figure* find(int key) const { const auto f = figures.find(key); return f == figures.end() ? nullptr : f->second; }
  uint32_t ringColour(size_t i) const;
  Ray pointerRay(double w, double h) const;

  std::unique_ptr<Match> W; Film film; Cameras cams; Spray spray; Guides guides; Seated seated; Hud hud; Ui ui;
  std::unique_ptr<Act> stagePlay;       // the opening or the studio, while it runs
  std::vector<std::pair<std::string, std::string>> back; ScreenInfo info;
  std::string kind = "watch"; double t = 0, acc = 0, over = 0, boardAt = 0, seedAt = 1, wipeAge = 9; int wipeTeam = 0;
  std::optional<Replay> replay; struct Wipe { double t; std::function<void()> then; }; std::optional<Wipe> wipe; std::optional<Big> big;
  struct Talk { Random r{ 1 }; double next = 2, warn = 0; struct Cheer { double t; int team, n; }; std::optional<Cheer> cheer; } talk;
  int wasCut = -1, wasPeriod = 1, wasClose = -1; std::map<int, const Figure*> figures; std::string boardWas, typed; bool quiet = false;
};

} // namespace fsh
