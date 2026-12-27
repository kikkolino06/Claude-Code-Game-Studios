// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
#pragma once
// One match from the opening draw to the last horn: who is on the ice, face-offs, line changes,
// penalties and boxes, goals, penalty shots and the shootout. It joins the ice (FshSim), the players'
// heads (FshAI, FshControl) and the rulebook (FshRules), and tells the screen and the speakers what
// happened through fx (small things) and news (things worth a line).
#include "FshTypes.h"

namespace fsh {

/** The length of one step of the game, in seconds. */
constexpr double kStep = 1.0 / 60;

struct MatchOptions {
  int clubs[2] = { 0, 1 };              // home, away
  double minutes = 5;                   // real minutes a period lasts
  bool playoff = false, shootoutOnly = false, injuries = true;
  double seed = 1;
  int goalies[2] = { 0, 0 };            // which of the two starts
  std::vector<int> users;               // the team of each person playing; empty: watch
};
struct TeamStats { int shots = 0, hits = 0, blocks = 0, takeaways = 0, giveaways = 0, pim = 0, ppg = 0, pp = 0, fow = 0, passes = 0, passOk = 0, looks = 0, blind = 0, hurt = 0; double attack = 0; };
enum class Phase { Setup, Set, Draw, Play, Dead, Goal, Break, Final, One, Shot, After };
struct PathPoint { double x, z, y; };

class Match {
public:
  explicit Match(const MatchOptions& options);
  Match(const Match&) = delete;
  Match& operator=(const Match&) = delete;

  /** One step of the evening; dt is 1/60 of a second. Fill users[i].in first. */
  void step(double dt);
  /** After a break: the next period, overtime or the shootout. */
  void next();

  double dir(int team) const { return rules.dir(team); }
  /** How good the computer is for this team, 0..3. */
  double level(int team) const;
  double aimHelp(const Skater* p) const;
  double goalieEase(const Goalie* g) const;
  Person* find(int team, int id);
  User* userOf(const Skater* p);
  std::vector<Person*> stars();
  struct Seat { const Person* who; double x, y, z, h; bool goalie; };
  /** Who sits where right now: the bench by the boards, the penalized men across the ice. */
  std::vector<Seat> bench();
  News& say(NewsKind kind, const std::string& text, int team = -1, const Person* who = nullptr);
  Fx& effect(FxType type);
  Fx& effect(FxType type, double x, double z, double k);

  // the ice tells the match
  void onTake(Skater* p);
  void onShot(const ShotPtr& shot);
  void onPass(Skater* p, Skater* q, double seen);
  void onBlock(Skater* p, double v);
  void onSave(Goalie* g, Part how, bool poke, const ShotPtr& shot);
  void onFreeze(Goalie* g, bool pressed);
  void onGoalieContact(Goalie* g, Skater* p, double v);
  void onNetOff(double side, Skater* p);
  void onGoalLine(double side);
  void puckOut(bool intoBench);
  struct HitInfo { Skater* p; Skater* by; double hit; bool saw, wall, checked, had; double d; };
  void onHit(const HitInfo& i);
  /** Something illegal: called only if a referee saw it. */
  void foul(FoulType type, Person* by, Person* on);
  void pressDraw(int team, const double* dirXZ);

  // injuries
  bool risk(Person* p, const Blow& e);
  void injure(Person* p, int severity, HurtPart part, const Blow& e);

  Skater* nearest(int team, const Skater* except = nullptr);

  MatchOptions options;
  int club[2];
  Random rand;
  Rules rules;
  double t = 0; int tick = 0; Phase phase = Phase::Setup; double phaseT = 0; int cut = 0;
  Puck puck;
  Person* lastTouch = nullptr;
  bool live = false, shootLive = false, ready = false, done = false, wait = false, replayed = false;
  int winner = -1;
  Net nets[2];                          // [0] at -x, [1] at +x
  std::vector<Fx> fx;
  std::vector<NewsPtr> news, log;       // news: for the screen to read and empty; log: the whole match, without the tips
  TeamStats stats[2];
  struct Reading { int poss = 0, was = 0; double since = 0; Skater* first[2] = { nullptr, nullptr }; bool loose = false; std::vector<PathPoint> way; } ai;
  std::vector<std::unique_ptr<Skater>> men[2];
  std::vector<std::unique_ptr<Goalie>> keepers[2];
  int inGoal[2];
  Goalie* goalies[2];
  std::vector<std::unique_ptr<Official>> officials;
  std::vector<Skater*> skaters;         // on the ice now
  std::vector<User> users;
  rink::Spot dot{ 0, 0 };
  Skater* drawers[2] = { nullptr, nullptr };
  Official* dropper = nullptr;
  struct GoalNow { Person* who = nullptr; std::vector<Person*> assists; double x = 0, z = 0, screen = 0, side = 0; int team = 0; std::string kind; };
  std::optional<GoalNow> goalNow;
  Skater* shooter = nullptr;
  struct ShotOver { bool goal; double t; bool seen = false; };
  std::optional<ShotOver> shotOver;
  Person* look = nullptr;               // a man the cameras should find
  double hold = 0;
  int lastPeriod = 0;
  double pullAsk[2] = { 0, 0 }, changeAsk[2] = { 0, 0 };

  void place(Skater* p, double x, double z, double h);
  void faceoff(const rink::Spot& at, bool first);
  void sendHome(Goalie* g);

private:
  struct Pick { Skater* p; Slot slot; };
  std::vector<Pick> pick(int team);
  using Spots = std::array<rink::Spot, 6>; // by Slot
  Spots drawSpots(int team, const rink::Spot& at) const;
  void settleDraw();
  void hear();
  void stop();
  void goal(const RuleEvent& e);
  int count(int team) const;
  Slot freeSlot(int team, const Skater* p) const;
  void changes(double dt);
  bool wantsExtra(int team) const;
  void empties();
  void startPenaltyShot(int team, int id);
  void endShot(bool goal);
  void oneOnOne(double dt);
  void aiShooter(Skater* p, double dt);
  void stage(Skater* p, double dt);
  void handPuck(const Official* o);
  void jam();
  RuleView view() const;
  void flow();
  bool tend(Skater* p, double dt);
  void nurse(Skater* p);
  void verdict(Skater* p);
  void heal();
  void relieve();

  struct LineNow { int F = 0, D = 0; } line[2];
  std::vector<Skater*> box[2];
  struct PressAt { double at; bool aimed; double x, z; };
  std::optional<PressAt> press[2];
  int jumped[2] = { 0, 0 };
  double setFor = 0, goalScreen = 0, backing = 0;
  int lastPoss = -1;
  Official* caller = nullptr;
  std::optional<RuleEvent> penaltyShotNext;
  rink::Spot penaltyShotDot{ 0, 0 };
  std::optional<int> shootoutNext;
  bool shotHad = false;
  Fx spare;                             // where an effect goes when there are too many
  std::vector<PlayerInfo> officialInfos;
};

/** Can he play right now? */
bool fit(const Skater* p);
/** The chance (0..1) that this blow hurts somebody, before the match length is taken into account. */
double hurtOdds(const Blow& e);
/** How bad: 1 shaken up, 2 out for the period, 3 out for the match. r: 0..1. */
int hurtHow(const Blow& e, double r);

// ---- FshSim: the ice -------------------------------------------------------------------------------------
struct SideFront { double s, f; };
rink::Spot toWorld(const Skater& p, double s, double f);
SideFront toBody(const Person& p, double x, double z);
/** Can this head see that spot? 0 no, 0.5 in the corner of the eye, 1 clearly. */
double sees(const Person& p, double x, double z);
double lastSaw(const Skater& p, const Skater& q, const Match& W);
void touchPuck(Match& W, Person* p, TouchKind kind, bool control = false, bool faceoff = false);
void releasePuck(Match& W, Skater* p, double vx, double vy, double vz, const ShotPtr& shot, double wait);
void knock(Match& W, Skater* p, double nx, double nz, double hit, std::optional<Fall> kind = std::nullopt);
void placeBlade(Skater& p);
void simStep(Match& W, double dt);

// ---- FshMoves: sticks and shoulders ------------------------------------------------------------------------
struct Pressure { double d; Skater* q; };
/** How close the nearest opponent is, and who. */
Pressure pressure(const Match& W, const Skater& p);
bool startShot(Match& W, Skater* p, ShotKind kind, const Aim& aim);
void fireShot(Match& W, Skater* p, double power);
struct Lead { double x, z, t; };
Lead leadFor(const Match& W, const Skater& q, double v);
double passSpeedFor(double d);
bool startPass(Match& W, Skater* p, Skater* to, bool saucer);
bool startPassAt(Match& W, Skater* p, double x, double z, bool saucer, double speed = 0, double lift = 0);
bool startPoke(Match& W, Skater* p);
bool startLift(Match& W, Skater* p);
bool startCheck(Match& W, Skater* p, Skater* on);
bool startBlock(Match& W, Skater* p);
void actStep(Match& W, Skater* p, double dt);
bool tipShot(Match& W, Skater* p);
/** A centre at the dot (FshMatch): the first clean stick on the puck pulls it back. */
void drawStep(Match& W, Skater* p, Action& a, double dt);

// ---- FshGoalie ------------------------------------------------------------------------------------------------
/** The end he guards: +1 or -1. */
inline double guards(const Match& W, const Goalie* g) { return -W.dir(g->team); }
struct SaveAsk { bool down = false, acro = false, close = false; double speed = 0; };
struct SavePick { Move move; bool aim = false; };
/** The move for a shot arriving at (x, y) in t seconds: x > 0 glove side. */
SavePick pickSave(double x, double y, double t, const SaveAsk& o);
struct LastDitch { bool glove = false, down = false, belly = false, high = false, behind = false, acro = false; double speed = 0; };
/** The last-ditch move for a gap on one side. */
Move lastDitch(const LastDitch& e);
bool isDesperate(Move m);
void goalieStep(Match& W, Goalie* g, double dt);
void goaliePose(Goalie* g, double dt);
bool goaliePuck(Match& W, Goalie* g, Puck& k, double frac);
void goalieHolds(Match& W, Goalie* g, double dt);

// ---- FshAI -------------------------------------------------------------------------------------------------------
/** A team's own view of the rink: X grows towards the other net, S is positive on the left. */
struct TeamView {
  double d;
  double X(double x) const { return x * d; }
  double S(double z) const { return -z * d; }
  double x(double X) const { return X * d; }
  double z(double S) const { return -S * d; }
};
inline TeamView teamView(const Match& W, int team) { return { W.dir(team) }; }
double reachTime(const Skater& p, double x, double z);
void readPlay(Match& W);
void goTo(Match& W, Skater* p, double x, double z, double vx, double vz, double urgency);
struct Chance { double v = 0, dist = 0, ang = 0, block = 0; Aim aim; };
/** Chance of scoring from here: distance, angle, how much net the goalie leaves, bodies in the way. */
Chance chance(Match& W, int team, double x, double z, bool quick = false);
void think(Match& W, Skater* p, double dt);

// ---- FshOfficials ------------------------------------------------------------------------------------------------
void showSign(Official* o, Signal name, double secs, CallKind hold = CallKind::None);
void lowerSign(Match& W, CallKind hold);
enum class Who { Anyone, Referee, Linesman };
Official* nearestOfficial(const Match& W, double x, double z, Who kind);
Signal signFor(FoulType type);
Official* sawFoul(Match& W, double x, double z);
void officiate(Match& W, Official* o, double dt);

// ---- FshControl ----------------------------------------------------------------------------------------------------
/** Opponents who could reach him soon, nearest danger first. */
std::vector<Threat> threats(const Match& W, const Skater& p);
Skater* passTarget(const Match& W, const Skater& p, double dx, double dz, const rink::Spot* at);
/** A person's hands on one skater. passive: he is watching or the computer has him. */
void control(Match& W, User& u, double dt, bool passive);

} // namespace fsh
