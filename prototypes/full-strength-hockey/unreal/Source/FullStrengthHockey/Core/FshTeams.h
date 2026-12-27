// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
#pragma once
// Six invented clubs and everybody who plays for them. Names, colours and crests are original.
#include <cstdint>
#include <string>
#include <vector>

namespace fsh {

enum class Slot { LW, C, RW, LD, RD, X, G, Official };
inline bool isDefence(Slot s) { return s == Slot::LD || s == Slot::RD; }

/** What a player is good at, 0..1. Goalies use the last six. */
struct Attributes {
  double speed = 0, accel = 0, edges = 0, hands = 0, shot = 0, acc = 0, pass = 0, stick = 0, strength = 0, balance = 0, stamina = 0, sense = 0, draw = 0, aggr = 0, disc = 0;
  double angle = 0, rebound = 0, agility = 0, reflex = 0, glove = 0, puck = 0;
};

struct PlayerInfo {
  int number = 0;
  std::string first, last, kind;
  Slot pos = Slot::C;
  int hand = 1;                 // +1 shoots (or catches) left
  Attributes a;
  double weight = 0.5, size = 1;
  int face = 0, team = 0;
  char letter = 0;              // C or A on his chest
  bool acrobat = false;         // a goalie who throws himself about; otherwise calm and economical
};
/** "E. Lindgard" */
std::string shortName(const PlayerInfo& p);

/** One set of colours, as 0xRRGGBB. */
struct Kit { uint32_t base, trim, line, pants, stripe, helmet, gloves, gloveTrim, number, edge; };

struct Club {
  std::string key;              // how he is known to what is kept, whatever he is renamed to
  std::string id, city, name, crest;
  double rate, press;           // how strong the roster is; how hard they chase
  Kit home, away;
  PlayerInfo F[4][3];           // lines: left wing, centre, right wing
  PlayerInfo D[3][2];           // pairs: left, right
  PlayerInfo G[2];
  double attack = 0, defence = 0, goal = 0; // ratings for the menu
  std::string full() const { return city + " " + name; }
  std::vector<const PlayerInfo*> all() const;
};
constexpr int kClubs = 6;
/** The clubs, made once from their own fixed seed. */
std::vector<Club>& clubs();
PlayerInfo officialInfo(int i);

} // namespace fsh
