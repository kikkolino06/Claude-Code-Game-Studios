// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
#pragma once
// Everybody and everything on the ice, as plain data.
#include "FshPose.h"
#include "FshRules.h"
#include "FshTeams.h"
#include "FshTuning.h"
#include <memory>
#include <optional>
#include <string>
#include <vector>

namespace fsh {

struct Skater;
struct Goalie;
struct Person;
class Match;

/** A head: where it points, and what it wants to look at. */
struct Head {
  double yaw = 0, pitch = 0.2, tx = 0, tz = 0, ty = 1;
  bool up = false, down = false;    // up: reading the ice instead of the puck; down: eyes on his feet
  void at(double x, double z, double y) { tx = x; tz = z; ty = y; }
};
struct Stats {
  int g = 0, a = 0, sog = 0, hits = 0, pim = 0, blk = 0, fow = 0, fol = 0, pm = 0;
  int shots = 0, saves = 0, ga = 0, big = 0; // goalies
  double toi = 0;
};

enum class HurtCause { Hit, Boards, Block, Stick, Goalie };
enum class HurtPart { Head, Shoulder, Ribs, Hand, Knee, Foot, Cut };
/** A blow that might hurt. */
struct Blow { HurtCause cause = HurtCause::Hit; double force = 0; bool saw = true, wall = false, behind = false; };
struct Hurt { int severity = 1; HurtPart part = HurtPart::Head; double at = 0, back = 0; int period = 0, side = 1; bool off = false; };

// ---- what a skater is doing with his stick or shoulder ---------------------------------------------------
enum class ShotKind { Wrist, Snap, Slap, OneTimer, Backhand, Tip };
struct Aim { double z = 0, y = 0.3; };  // on the goal line
struct Action {
  enum Kind { Shot, Pass, Poke, Lift, Check, Block, Draw } kind = Shot;
  double t = 0;
  double turn = -1;                     // how fast he may turn while he does it; below 0: as always
  double slow = 0, quick = 0;           // share of top speed; how much faster his hands go; 0: as always
  bool grab = false;                    // may he still pick up a loose puck
  // shots
  enum Phase { Load, Fire, Follow } phase = Load;
  ShotKind shot = ShotKind::Wrist;
  double load = 0, power = 0.4, net = 1, strike = -1, off = 0;
  Aim aim;
  bool spot = false;                    // the puck slides beside him for the wind-up
  // passes: to a man, or to a place
  Skater* to = nullptr;
  double x = 0, z = 0, speed = 0, lift = 0, yaw = 0;
  bool saucer = false, done = false;
  // sticks, bodies, face-offs
  Skater* on = nullptr;
  bool hit = false, fouled = false, aimed = false;
  double way = 0;                       // block: how far down he is; draw: where he pulls it
};
using ActionPtr = std::shared_ptr<Action>;

/** A shot in the air, and where it was meant to go. */
struct ShotInfo { Skater* by = nullptr; ShotKind kind = ShotKind::Wrist; double t = 0, x = 0, z = 0; bool looked = false, saved = false, blocked = false; Aim aim; Skater* from = nullptr; };
using ShotPtr = std::shared_ptr<ShotInfo>;
struct PassInfo { Skater* by = nullptr; Skater* to = nullptr; double t = 0, x = 0, z = 0; bool looked = false; };
using PassPtr = std::shared_ptr<PassInfo>;

/** Off his feet. */
struct Down { double t = 0, k = 0, stay = 0, up = 1, twist = 0, rise = 0; Fall pose = Fall::Belly; int dir = 1; bool hurt = false; };
/** On his way to the bench. */
struct Leaving { double x = 0; Skater* next = nullptr; Skater* on = nullptr; bool early = false; };
/** What the computer's bench asks of a skater: a place to be, how to get there and why. */
struct Job {
  enum Kind { None, Top, HalfL, HalfR, Bumper, Net, Low, SlotMan, Support, PointS, PointW, High, Cover, Lane0, Lane1, Lane2, LaneX, Trail, Last, Wall, Swing, Stretch, Stretch2, Partner, Net2,
    Press, Press2, Contain, Boards, GapS, GapW, Gap, Middle, Back, Mark, Front, BoxHL, BoxHR, BoxLL, BoxLR, TriH, TriL, TriR, BoxM, Loose, Tag } kind = None;
  double x = 0, z = 0, vx = 0, vz = 0, urgency = 0.5;
  bool screen = false, watch = false, press = false, zone = false, gap = false, loose = false;
  const Skater* mark = nullptr;
  int key = 0;                          // Back: whom he follows
  unsigned like = 0;                    // which positions it suits, as bits; 0: any
};
using JobPtr = std::shared_ptr<const Job>;
struct Meeting { double t = 0, x = 0, z = 0; };

/** Anybody on skates. */
struct Person {
  const PlayerInfo* info = nullptr;
  Attributes a;
  int team = 0, id = 0, key = 0, hand = 1;
  bool goalie = false, gone = false;    // gone: out for the match
  double mass = 90;
  double x = 0, z = 0, vx = 0, vz = 0, h = 0;
  Head head;
  Stats stats;
  std::optional<Hurt> hurt;
  double phase = 0, twist = 0;
  int seat = -1;
  double eyeYaw = 0, eyePitch = 0, shock = 0, limp = 0; // for the picture only
  virtual ~Person() = default;
};

struct Skater : Person {
  // what he wants to do
  struct Wish { double x = 0, z = 0; bool hustle = false, brake = false; } wish;
  std::optional<double> face;           // a heading he has to keep
  // what he can do
  double legs = 1, shift = 0, stagger = 0, noGrab = 0, noAct = 0, immune = 0, checking = 0, brace = 0, hitCool = 0;
  double ax = 0, az = 0;
  // the blade: side, forward and height in body axes, then in the world; and where he wants it
  double bs = 0.5, bf = 1.05, by = 0, vs = 0, vf = 0, vy = 0, bx = 0, bz = 0, bvx = 0, bvz = 0;
  double ts = 0.5, tf = 1.05, ty = 0;
  double deke = 0, dekeF = 0, protect = 0, one = 0, hold = 0, gotAt = -9, lostAt = -9;
  std::optional<rink::Spot> guard;      // a lane his stick should cover
  ActionPtr act;
  std::optional<Down> down;
  double poke = 0, checkT = 0, hsT = 0, blockT = 0, wantHit = 0, hitAt = -9, fireAt = kNever;
  // the animation reads these
  double drive = 0, back = 0, stop = 0, stopSide = 1, cross = 0, pump = 0, crouch = 0, pitch = 0, cheer = 0, ache = 0;
  // who he is tonight
  Slot slot = Slot::C;
  bool on = false, boxed = false, shiftOver = false, shotDone = false;
  PenaltyPtr boxedFor;
  std::optional<Leaving> leaving;
  double entering = 0;
  struct Post { double x, z, h; };
  std::optional<Post> post;
  int mark = 0;                         // a cut on one cheek
  std::array<double, 200> seen;         // when he last saw each player, by key; below 0: never
  // the computer's thoughts
  JobPtr job;
  Meeting meet; bool hasMeet = false;
  std::optional<rink::Spot> openAt;
  double scan = 0, thinkAt = 0, lastPassT = 0; int lastPass = -1;
  bool scanUp = false;
  struct LookAt { double x, z, y; };
  std::optional<LookAt> scanAt; const Skater* scanMan = nullptr;
  struct Plan { double a = 0, free = 1, u = -9; };
  std::optional<Plan> plan;
  PassPtr oneT;
  struct ShotPlan { double side, at; bool shoot; };
  std::optional<ShotPlan> solo;         // his idea for a penalty shot
  Spec spec{};                          // his pose, made for the picture
  Skater() { seen.fill(-1); }
};

struct Official : Skater {
  bool referee = true; int idx = 0; double side = 1, dropK = 0;
  struct Showing { Signal name = Signal::None; double t = 0, secs = 1.6, k = 0; CallKind hold = CallKind::None; };
  std::optional<Showing> sign;
};

// ---- goalies ---------------------------------------------------------------------------------------------
enum class Move {
  Stance, Tall, Portrait, Relaxed, Butterfly, Tight, FiveHole, Smother, Chest, KickL, KickR, PostL, PostR, Paddle, Poke, Cover,
  SplitL, SplitR, DiveL, DiveR, StackL, StackR, ReachR, ReachL, Sprawl, Kneel, Play,
  Slide, Glove, Blocker, Count          // these three are names of saves, not poses
};
/** How a move is called on screen. */
const char* saveName(Move m);
const Spec& savePose(Move m);

enum class Part { Pad, Glove, Blocker, Body, Arm, Leg, Mask, Stick };
/** One shape of the goalie the puck can meet: a box, or a capsule between a and b. */
struct Shape { bool box = false; Part part = Part::Pad; Vec3 o, o0; Frame f; Vec3 half; Vec3 a, b, a0, b0; double r = 0; };

struct Goalie : Person {
  enum State { Idle, Set, Save, Slid, After, Covering, Poking, Post, Playing, Out } state = Set;
  Move move = Move::Stance, callName = Move::Stance;
  Spec s{}, v{}, want{};                // his pose now, its speed, and the one he goes for
  double t = 0, until = 0, readAt = 0, warn = 0, screen = 0, slideX = 0, hold = 0.70, held = 0, keep = 0, look = 0;
  struct Read { bool wide = false, has = false; double x = 0, y = 0, t = 0; };
  std::optional<Read> read;
  std::optional<Aim> aim;               // z: across his body, glove side positive; y: height
  ShotPtr shot;
  struct Eye { double x = 0, z = 0, y = 0, vx = 0, vz = 0, t = -9; } eye;
  std::optional<Bones> bones, prev;
  std::optional<Placed> stick, prevStick;
  std::vector<Shape> shapes;
  double bumped = -9, bumpV = 0, bigT = 0, pushT = 0, pokeT = 0, benchX = 0, playZ = 1;
  bool big = false, pulled = false, leaving = false, poked = false, done = false, heldByGlove = false;
};

struct Puck {
  double x = 0, y = 0, z = 0, vx = 0, vy = 0, vz = 0, spin = 0, ang = 0, free = 0, still = 0, wobble = 0, shotPost = 0;
  Skater* owner = nullptr;
  Goalie* held = nullptr;
  int inNet = 0;
  bool out = false, counted = false, direct = false;
  ShotPtr shot;
  PassPtr pass;
  std::optional<Vec3> hand;             // in an official's hand
};
struct Net { bool off = false; double pushX = 0, pushZ = 0, a = 0, shake = 0; };

// ---- people at the controls --------------------------------------------------------------------------------
/** What one person holds down during a step, in rink directions. */
struct Input {
  double x = 0, z = 0;
  bool hustle = false, back = false, shoot = false, pass = false, check = false, lift = false, drop = false, look = false, change = false, pull = false;
  bool moved = false;                   // the pointer moved
  bool hasAim = false; double aimX = 0, aimZ = 0; // the spot on the ice under the pointer
  bool hasNet = false; double netZ = 0, netY = 0; // the spot on the goal under the pointer
};
struct Threat { Skater* q; double t, d; bool seen; };
struct User {
  int team = 0;
  Skater* p = nullptr;                  // the skater he has now
  Input in, was;
  double idle = 0, took = 0, busy = 0, scan = 0, passing = 0;
  bool automatic = false;
  const Skater* at = nullptr;           // whom his lifted head looks at
  const Skater* mate = nullptr;         // the team-mate a pass would find now
  Skater* next = nullptr;
  std::vector<Threat> marks;
};

// ---- what the picture and the speakers hear about --------------------------------------------------------------
enum class FxType {
  Whiff, Shot, Pass, Stick, Slide, Spray, Boards, Glass, Post, Mesh, Ice, Body, Pad, Mask, Glove, Hit, Fall, BodyBoards, NetOff,
  Lamp, Whistle, Horn, Drop, Save, Goal, Out, Hurt
};
struct Fx {
  FxType type = FxType::Stick;
  double x = 0, y = 0, z = 0, k = 0, vx = 0, vz = 0, side = 0;
  bool placed = false, wall = false;    // placed: it happened somewhere on the ice
  int team = -1;
  ShotKind shot = ShotKind::Wrist;
  const Person* who = nullptr;
};
enum class NewsKind { Tip, Head, Small, Save, Injury, Wait, Call, Penalty, Goal, Period, Final };
struct News {
  NewsKind kind = NewsKind::Small;
  std::string text, how, name;
  double t = 0, clock = 0;
  int team = -1, period = 0, minutes = 0;
  const Person* who = nullptr; const Person* on = nullptr;
  std::vector<const Person*> assists;
  bool big = false, bench = false, out = false;
};
using NewsPtr = std::shared_ptr<News>;

} // namespace fsh
