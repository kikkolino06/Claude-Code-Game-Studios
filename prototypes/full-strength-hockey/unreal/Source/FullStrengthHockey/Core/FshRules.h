// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
#pragma once
// The rulebook. It never moves anyone: the match tells it what happened on the ice (touches, fouls an
// official saw, the puck over a line) and it answers with whistles, face-off spots, goals, penalties
// and the clock. No drawing, no physics, so every rule can be tested alone.
#include "FshRink.h"
#include <functional>
#include <memory>
#include <optional>
#include <string>
#include <vector>

namespace fsh {

struct Skater;

enum class FoulType {
  Trip, Hook, Hold, Slash, Interference, GoalieInterference, Crosscheck, Rough, Board, BoardMajor, Behind,
  Charge, Head, Highstick, HighstickBlood, Delay, PuckOver, Trapezoid, Faceoff, TooMany, NetOff, Cover, Count
};
/** What a foul costs. shot: a penalty shot when it stops a clear breakaway from behind. */
struct FoulInfo { const char* name; int minutes; bool shot, bench; };
const FoulInfo& foulInfo(FoulType type);

enum class TouchKind { Stick, Body, Hand, Kick };
/** One meeting of the puck and a player. */
struct Touch {
  int team = 0, id = -1;
  TouchKind kind = TouchKind::Stick;
  double x = 0, z = 0, y = 0;
  bool goalie = false, control = false, faceoff = false;
  bool high = false, aboveBar = false; // filled in by the rulebook
  double t = 0;
  int serial = 0;                      // which touch this is, to tell two apart
};

/** A penalty: called, waiting for the whistle, and then served in the box. */
struct Penalty {
  int team = 0, id = -1, minutes = 0, victim = -1;
  FoulType type = FoulType::Trip;
  std::string name;
  bool bench = false, goalie = false, shot = false;
  double x = 0, z = 0;
  // once he is in the box
  double left = 0, clock = 0;
  bool counts = false, served = false; // counts: his team is a skater short; served: by a team-mate
  int period = 0;
  Skater* man = nullptr;
};
using PenaltyPtr = std::shared_ptr<Penalty>;

struct FoulCall { int team = 0, id = -1; FoulType type = FoulType::Trip; double x = 0, z = 0; bool breakaway = false, goalie = false; int victim = -1; };
struct InjuryCall { int team = 0, id = -1; double x = 0, z = 0; bool serious = false; };

enum class CallKind { None, Penalty, Offside, Icing };
enum class SignalKind { None, Penalty, Offside, Icing, Highstick, Handpass, Washout };

/** What the officials did, for the match to read. */
struct RuleEvent {
  enum Type { Arm, Wave, Whistle, PenaltyGiven, PenaltyShot, Release, Goal, NoGoal, Period, Shootout, Final } type = Arm;
  int team = -1, id = -1;
  CallKind call = CallKind::None;
  SignalKind signal = SignalKind::None;
  std::string text;                    // the reason, or the name of the penalty
  rink::Spot dot{ 0, 0 };
  Penalty penalty;                     // PenaltyGiven: a copy, as it was given
  bool counts = false, served = false;
  int scorer = -1;
  std::vector<int> assists;
  double side = 0, clock = 0;
  int period = 0, first = 0, winner = 0;
};

/** What the rulebook is shown of the ice at every step of live play. */
struct RuleView {
  struct Man { int team, id; double x, z, back0, back1; }; // back: the x of each skate
  double puckX = 0, puckZ = 0, puckVx = 0;
  bool carried = false; int carrierTeam = -1, carrierId = -1;
  bool race = false; int raceTeam = -1; double raceX = 0;
  bool goalieOut[2] = { false, false };
  std::vector<Man> men;
};

struct RuleOptions { double minutes = 5, overtimeMinutes = 5; bool playoff = false; };

class Rules {
public:
  explicit Rules(const RuleOptions& options);

  /** Scoreboard seconds per real second. */
  double rate() const;
  bool isOvertime() const { return period > 3; }
  /** Which way a team shoots this period: +1 is towards +x. Ends change every period. */
  double dir(int team) const { return (period % 2 ? 1 : -1) * (team == 0 ? 1 : -1); }
  /** Penalties that leave a team a skater short right now (two at most count). */
  std::vector<PenaltyPtr> shortMen(int team) const;
  /** Skaters each team may have on the ice, goalie not counted. */
  int strength(int team) const;
  /** 1 on a power play, -1 short-handed, 0 even. */
  int advantage(int team) const;

  // what the match reports
  void touch(const Touch& e);
  void foul(const FoulCall& e);
  void injured(const InjuryCall& e);
  void recovered(int team, int id);
  void puckOut(double x, double z, bool glass, bool direct);
  void freeze(int team, int id, double x, double z, bool goalie, bool pressed);
  void netMoved(double x, double z, int team, int id, bool deliberate = false);
  bool goalLine(double side, bool interference, bool empty);
  void tooMany(int team, double x, double z);
  void step(double dt, const RuleView& view);

  // what the match asks for
  void drop();
  void settle();
  enum class Next { Period, Overtime, Shootout, Final };
  Next nextPeriod();
  void finish();
  void startShootout(int first = 0);
  void shootoutResult(bool goal);

  int period = 1;
  double clock = 1200;
  int score[2] = { 0, 0 };
  bool live = false, over = false;
  std::vector<PenaltyPtr> boxes[2];    // penalties being served, oldest first
  std::vector<PenaltyPtr> pending;     // called, waiting for the whistle
  std::vector<RuleEvent> out;          // for the match to read and empty
  double time = 0;                     // seconds of live play
  int noChange = -1;                   // the team that iced it may not change lines
  struct ShootoutState { int first = 0, turn = 0; std::vector<bool> shots[2]; bool done = false; };
  std::optional<ShootoutState> shootout;
  struct Offside { int team; double age; double fromX, fromZ; };
  std::optional<Offside> offside;
  struct Icing { int team; double z; bool crossed; };
  std::optional<Icing> icing;
  bool inZone[2] = { false, false };
  std::optional<rink::Spot> dot;       // where the puck drops next
  std::optional<Touch> last;
  RuleOptions options;

private:
  void reset();
  void blowPending();
  void blowInjury();
  double segment(const Penalty& p) const { return p.minutes == 4 && p.left > 120 ? p.left - 120 : p.left; }
  void lines(const RuleView& view, double dt);
  void enter(int team, const RuleView& view);
  void callOffside(double z);
  void watchIcing(const RuleView& view);
  bool reaches(double x, double vx, double d) const;
  void waveIcing();
  rink::Spot dotBack(int team, double x, double z) const;
  RuleEvent& emit(RuleEvent::Type type, int team);
  void whistle(const std::string& why, const rink::Spot* at, int team, SignalKind signal);
  void serve(double s);
  void release(int team, const PenaltyPtr& p);
  void endPeriod();

  std::vector<Touch> chain;            // recent touches by different players, newest first
  std::optional<Touch> lastOf[2];      // each team's own last touch
  std::optional<Touch> handPass, highPuck;
  std::optional<InjuryCall> hurt;
  int waved = 0;                       // the touch whose icing was waved off
  int serials = 0;
  double pressure = 0;
  int otBase = 0;
};

/** Scoreboard text for a number of seconds: tenths in the last minute. */
std::string clockText(double seconds);

} // namespace fsh
