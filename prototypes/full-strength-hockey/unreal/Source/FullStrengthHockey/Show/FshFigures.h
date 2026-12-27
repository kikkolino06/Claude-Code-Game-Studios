// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
#pragma once
// People who are not on the film of the match: a skater standing in for the cameras, a goalie in one of his
// moves, an official, and those who wait on the bench. And what a face does, as the 52 shapes that
// NVIDIA's Audio2Face and Unreal's Live Link speak.
#include "../Core/FshFilm.h"
#include <map>
#include <string>

namespace fsh {

struct StandIn {
  SkateState skate;                     // speed, lean, stride
  HeadLook look{ 0, 0.08, 0 };
  double eyeYaw = 0, eyePitch = 0, bladeSide = 0.5, bladeForward = 1.05;
  std::array<double, film::FACES> face{ 0, 0, 0.08, 0, 0, 0.2, 0 };
};
/** A skater standing (or striding) at x, z, facing h, holding his stick. */
Figure standIn(const PlayerInfo& info, int team, double x, double z, double h, const StandIn& s = {});
/** A goalie of a match, as he is now. */
Figure goalieFigure(const Goalie& g, double x, double z, double h);
/** The same, put into one of his moves first. */
Figure goalieIn(Goalie& g, double x, double z, double h, Move move, const HeadLook& look = { 0, 0.05, 0 });
Figure officialIn(int i, double x, double z, double h);
/** Everybody who sits: the bench by the boards, the penalized men across the ice. Their heads follow the puck. */
class Seated {
public:
  void draw(std::vector<Figure>& out, Match& W, const std::vector<int>& onIce, double puckX, double puckZ, double t);
private:
  std::map<int, double> yaw;
};

// ---- faces ----------------------------------------------------------------------------------------------------
constexpr int kFaceShapes = 52;
extern const char* const kFaceNames[kFaceShapes];
/** What Audio2Face made of the recordings: 52 numbers a frame for each shout ("hey0"). */
class Speech {
public:
  bool load(const std::vector<uint8_t>& file);
  double seconds(const std::string& id) const;
  /** The face t seconds into a shout; false when there is no such shout or it is over. */
  bool at(const std::string& id, double t, float out[kFaceShapes]) const;
private:
  struct Take { int frames = 0; std::vector<uint8_t> data; }; double rate = 60; std::map<std::string, Take> takes;
};
/** The face of a figure: breath, effort, joy, blinks and eyes; speech, when he shouts, moves his mouth. */
void faceShapes(const Figure& f, const float* speech, float out[kFaceShapes]);

} // namespace fsh
