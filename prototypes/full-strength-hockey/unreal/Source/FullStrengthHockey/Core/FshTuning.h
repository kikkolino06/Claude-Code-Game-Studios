// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
#pragma once
// Every number that shapes how the game plays, with the range it may be moved in. The same names and
// values as config.js of the browser game. The game reads them live, so a change counts at once.
//   X(name, value, least, most, step, what it does)

#define FSH_TUNING(X) \
  /* general */ \
  X(volume, 0.6, 0.0, 1.0, 0.05, "") \
  /* the match */ \
  X(periodMinutes, 5.0, 1.0, 20.0, 1.0, "real minutes; the scoreboard still counts 20:00") \
  X(overtimeMinutes, 5.0, 1.0, 20.0, 1.0, "scoreboard minutes") \
  X(difficulty, 1.0, 0.0, 3.0, 1.0, "0 rookie, 1 pro, 2 veteran, 3 legend") \
  /* skating (metres and seconds) */ \
  X(topSpeed, 9.7, 7.0, 12.0, 0.1, "flat out, an average skater") \
  X(accel, 5.4, 3.0, 9.0, 0.1, "first strides") \
  X(grip, 9.0, 5.0, 14.0, 0.25, "sideways hold of the edges in a turn") \
  X(stopDecel, 8.2, 4.0, 14.0, 0.2, "hockey stop") \
  X(glide, 0.28, 0.0, 1.0, 0.02, "speed lost while gliding") \
  X(cruise, 0.80, 0.5, 1.0, 0.02, "share of top speed without hustling") \
  X(backSpeed, 0.78, 0.5, 1.0, 0.02, "share of top speed going backwards") \
  X(carrySpeed, 0.94, 0.7, 1.0, 0.01, "share of top speed with the puck") \
  X(turnRate, 6.0, 2.0, 12.0, 0.25, "body turn standing still, radians a second") \
  X(tireHustle, 0.034, 0.0, 0.12, 0.002, "legs spent a second, hustling") \
  X(tireCruise, 0.011, 0.0, 0.06, 0.001, "legs spent a second, skating") \
  X(restBench, 0.030, 0.005, 0.2, 0.005, "legs back a second on the bench") \
  X(tiredLoss, 0.20, 0.0, 0.5, 0.01, "speed lost with no legs left") \
  /* the puck */ \
  X(iceFriction, 0.85, 0.1, 2.0, 0.05, "slowing on the ice, m/s2") \
  X(boardBounce, 0.50, 0.1, 0.9, 0.02, "speed kept off the boards by a slow puck; a fast one keeps less") \
  X(glassBounce, 0.34, 0.1, 0.9, 0.02, "") \
  X(postBounce, 0.62, 0.1, 0.9, 0.02, "") \
  X(iceBounce, 0.32, 0.0, 0.8, 0.02, "") \
  /* sticks */ \
  X(bladeSpring, 21.0, 8.0, 40.0, 1.0, "how fast hands move the blade") \
  X(holdForce, 150.0, 40.0, 300.0, 10.0, "the pull a blade can put on the puck, m/s2") \
  X(loseDistance, 0.46, 0.2, 1.0, 0.02, "puck further than this from the blade is loose") \
  X(catchSpeed, 27.0, 10.0, 45.0, 1.0, "fastest pass an average pair of hands takes") \
  X(reach, 1.55, 1.0, 2.4, 0.05, "blade from the body, normal") \
  X(pokeReach, 2.15, 1.2, 3.0, 0.05, "one hand on the stick") \
  /* passes and shots (m/s, degrees) */ \
  X(passSpeed, 17.0, 8.0, 28.0, 0.5, "") \
  X(passSpread, 1.6, 0.0, 8.0, 0.1, "") \
  X(wristSpeed, 30.0, 18.0, 45.0, 0.5, "") \
  X(snapSpeed, 32.0, 18.0, 45.0, 0.5, "") \
  X(slapSpeed, 41.0, 25.0, 55.0, 0.5, "") \
  X(backhandSpeed, 24.0, 12.0, 40.0, 0.5, "") \
  X(shotSpread, 1.35, 0.0, 6.0, 0.05, "") \
  /* hits */ \
  X(checkDrive, 2.3, 0.0, 5.0, 0.1, "speed a shoulder adds") \
  X(staggerHit, 2.3, 0.5, 6.0, 0.1, "change of speed that breaks a stride") \
  X(downHit, 4.3, 1.0, 10.0, 0.1, "change of speed that knocks a player down") \
  X(blindHit, 1.35, 1.0, 2.5, 0.05, "how much harder a hit lands when it was not seen") \
  /* heads that see */ \
  X(seeAngle, 100.0, 45.0, 180.0, 5.0, "half the field of view, degrees") \
  X(focusAngle, 38.0, 10.0, 90.0, 2.0, "half of the sharp part") \
  X(headTurn, 7.5, 2.0, 20.0, 0.5, "radians a second") \
  X(lookedPass, 0.45, 0.1, 1.0, 0.05, "spread of a pass to someone you looked at") \
  X(blindPass, 2.4, 1.0, 6.0, 0.1, "spread of a pass to someone you did not") \
  X(headsUpGrip, 0.72, 0.2, 1.0, 0.02, "puck control left while the head is up") \
  X(threatRange, 9.0, 2.0, 20.0, 0.5, "how far away a hit is marked, metres") \
  /* goalies */ \
  X(goalieReact, 0.15, 0.05, 0.4, 0.01, "seconds to read a shot he can see") \
  X(goalieScreen, 0.16, 0.0, 0.5, 0.01, "seconds more behind a full screen") \
  X(goalieDrop, 0.23, 0.1, 0.6, 0.01, "stance to butterfly") \
  X(goaliePush, 5.2, 2.0, 10.0, 0.1, "T-push speed across the crease") \
  X(goalieHands, 9.5, 3.0, 15.0, 0.25, "glove and blocker speed") \
  X(goalieError, 0.045, 0.0, 0.3, 0.005, "metres he misreads a shot by") \
  X(goalieDepth, 1.45, 0.3, 3.0, 0.05, "how far out he challenges") \
  /* cameras (metres, degrees) */ \
  X(camHeight, 12.2, 6.0, 20.0, 0.2, "broadcast: up in the stands") \
  X(camBack, 29.0, 20.0, 42.0, 0.5, "") \
  X(camZoom, 25.0, 14.0, 45.0, 0.5, "") \
  X(camLag, 2.6, 0.5, 8.0, 0.1, "how fast it follows") \
  X(endHeight, 7.6, 3.0, 16.0, 0.2, "end to end: behind your team") \
  X(endBack, 12.0, 6.0, 20.0, 0.5, "") \
  X(endZoom, 40.0, 25.0, 65.0, 1.0, "") \
  X(chaseHeight, 2.3, 1.4, 5.0, 0.1, "over the shoulder") \
  X(chaseBack, 4.0, 2.0, 8.0, 0.1, "") \
  X(chaseZoom, 52.0, 35.0, 80.0, 1.0, "") \
  X(helmetZoom, 74.0, 50.0, 100.0, 1.0, "from inside the helmet") \
  X(replaySpeed, 0.42, 0.1, 1.0, 0.02, "") \
  /* the look */ \
  X(exposure, 1.80, 0.4, 2.4, 0.05, "") \
  X(snow, 1.0, 0.0, 2.0, 0.1, "thrown by blades") \
  X(cuts, 1.0, 0.0, 2.0, 0.1, "how clearly blade marks show") \
  X(haze, 0.3, 0.0, 3.0, 0.1, "cold mist and lamp light in the air") \
  X(reflections, 1.0, 0.0, 1.0, 1.0, "rays through the last picture, on ice, boards and glass") \
  X(lens, 0.45, 0.0, 1.0, 0.05, "how wide-screen the lens is while you play; replays use all of it") \
  X(sightCone, 0.5, 0.0, 1.0, 0.05, "the wedge that shows where your man is looking") \
  /* injuries */ \
  X(injuryRate, 1.0, 0.0, 4.0, 0.1, "how often a heavy blow hurts somebody") \
  X(injuryTime, 1.0, 0.2, 3.0, 0.1, "how long a man who is shaken up sits out") \
  /* sound */ \
  X(crowdVolume, 0.8, 0.0, 1.5, 0.05, "") \
  X(iceVolume, 1.0, 0.0, 1.5, 0.05, "") \
  X(musicVolume, 0.55, 0.0, 1.5, 0.05, "")


namespace fsh {

struct Tuning {
#define FSH_FIELD(name, value, least, most, step, about) double name = value;
  FSH_TUNING(FSH_FIELD)
#undef FSH_FIELD
};

/** The live values. */
extern Tuning tune;

struct TuningEntry { const char* name; double Tuning::* field; double value, least, most, step; const char* about; };
extern const TuningEntry kTuningList[];
extern const int kTuningCount;
/** Change one by name, kept inside its range. False when there is no such name. */
bool setTuning(const char* name, double value);

} // namespace fsh
