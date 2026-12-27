// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
// Every tuning value lives here, each with value, min, max and step. The game reads them live
// through tune.<name> (js/core.js); the tweak panel, an add-on, writes them back here.
window.CONFIG = {
  seed: 1, // every gameplay random call reads rng(), seeded from this (or ?seed= in the address)
  volume: { value: 0.6, min: 0, max: 1, step: 0.05 },

  // ---- the match
  periodMinutes: { value: 5, min: 1, max: 20, step: 1 },            // real minutes; the scoreboard still counts 20:00
  overtimeMinutes: { value: 5, min: 1, max: 20, step: 1 },          // scoreboard minutes
  difficulty: { value: 1, min: 0, max: 3, step: 1 },                // 0 rookie, 1 pro, 2 veteran, 3 legend

  // ---- skating (metres and seconds)
  topSpeed: { value: 9.7, min: 7, max: 12, step: 0.1 },             // flat out, an average skater
  accel: { value: 5.4, min: 3, max: 9, step: 0.1 },                 // first strides
  grip: { value: 9.0, min: 5, max: 14, step: 0.25 },                // sideways hold of the edges in a turn
  stopDecel: { value: 8.2, min: 4, max: 14, step: 0.2 },            // hockey stop
  glide: { value: 0.28, min: 0, max: 1, step: 0.02 },               // speed lost while gliding
  cruise: { value: 0.80, min: 0.5, max: 1, step: 0.02 },            // share of top speed without hustling
  backSpeed: { value: 0.78, min: 0.5, max: 1, step: 0.02 },         // share of top speed going backwards
  carrySpeed: { value: 0.94, min: 0.7, max: 1, step: 0.01 },        // share of top speed with the puck
  turnRate: { value: 6.0, min: 2, max: 12, step: 0.25 },            // body turn standing still, radians a second
  tireHustle: { value: 0.034, min: 0, max: 0.12, step: 0.002 },     // legs spent a second, hustling
  tireCruise: { value: 0.011, min: 0, max: 0.06, step: 0.001 },     // legs spent a second, skating
  restBench: { value: 0.030, min: 0.005, max: 0.2, step: 0.005 },   // legs back a second on the bench
  tiredLoss: { value: 0.20, min: 0, max: 0.5, step: 0.01 },         // speed lost with no legs left

  // ---- the puck
  iceFriction: { value: 0.85, min: 0.1, max: 2, step: 0.05 },       // slowing on the ice, m/s2
  boardBounce: { value: 0.50, min: 0.1, max: 0.9, step: 0.02 },     // speed kept off the boards by a slow puck; a fast one keeps less
  glassBounce: { value: 0.34, min: 0.1, max: 0.9, step: 0.02 },
  postBounce: { value: 0.62, min: 0.1, max: 0.9, step: 0.02 },
  iceBounce: { value: 0.32, min: 0, max: 0.8, step: 0.02 },

  // ---- sticks
  bladeSpring: { value: 21, min: 8, max: 40, step: 1 },             // how fast hands move the blade
  holdForce: { value: 150, min: 40, max: 300, step: 10 },           // the pull a blade can put on the puck, m/s2
  loseDistance: { value: 0.46, min: 0.2, max: 1, step: 0.02 },      // puck further than this from the blade is loose
  catchSpeed: { value: 27, min: 10, max: 45, step: 1 },             // fastest pass an average pair of hands takes
  reach: { value: 1.55, min: 1, max: 2.4, step: 0.05 },             // blade from the body, normal
  pokeReach: { value: 2.15, min: 1.2, max: 3, step: 0.05 },         // one hand on the stick

  // ---- passes and shots (m/s, degrees)
  passSpeed: { value: 17, min: 8, max: 28, step: 0.5 },
  passSpread: { value: 1.6, min: 0, max: 8, step: 0.1 },
  wristSpeed: { value: 30, min: 18, max: 45, step: 0.5 },
  snapSpeed: { value: 32, min: 18, max: 45, step: 0.5 },
  slapSpeed: { value: 41, min: 25, max: 55, step: 0.5 },
  backhandSpeed: { value: 24, min: 12, max: 40, step: 0.5 },
  shotSpread: { value: 1.35, min: 0, max: 6, step: 0.05 },

  // ---- hits
  checkDrive: { value: 2.3, min: 0, max: 5, step: 0.1 },            // speed a shoulder adds
  staggerHit: { value: 2.3, min: 0.5, max: 6, step: 0.1 },          // change of speed that breaks a stride
  downHit: { value: 4.3, min: 1, max: 10, step: 0.1 },              // change of speed that knocks a player down
  blindHit: { value: 1.35, min: 1, max: 2.5, step: 0.05 },          // how much harder a hit lands when it was not seen

  // ---- heads that see
  seeAngle: { value: 100, min: 45, max: 180, step: 5 },             // half the field of view, degrees
  focusAngle: { value: 38, min: 10, max: 90, step: 2 },             // half of the sharp part
  headTurn: { value: 7.5, min: 2, max: 20, step: 0.5 },             // radians a second
  lookedPass: { value: 0.45, min: 0.1, max: 1, step: 0.05 },        // spread of a pass to someone you looked at
  blindPass: { value: 2.4, min: 1, max: 6, step: 0.1 },             // spread of a pass to someone you did not
  headsUpGrip: { value: 0.72, min: 0.2, max: 1, step: 0.02 },       // puck control left while the head is up
  threatRange: { value: 9, min: 2, max: 20, step: 0.5 },            // how far away a hit is marked, metres

  // ---- goalies
  goalieReact: { value: 0.15, min: 0.05, max: 0.4, step: 0.01 },    // seconds to read a shot he can see
  goalieScreen: { value: 0.16, min: 0, max: 0.5, step: 0.01 },      // seconds more behind a full screen
  goalieDrop: { value: 0.23, min: 0.1, max: 0.6, step: 0.01 },      // stance to butterfly
  goaliePush: { value: 5.2, min: 2, max: 10, step: 0.1 },           // T-push speed across the crease
  goalieHands: { value: 9.5, min: 3, max: 15, step: 0.25 },         // glove and blocker speed
  goalieError: { value: 0.045, min: 0, max: 0.3, step: 0.005 },     // metres he misreads a shot by
  goalieDepth: { value: 1.45, min: 0.3, max: 3, step: 0.05 },       // how far out he challenges

  // ---- cameras (metres, degrees)
  camHeight: { value: 12.2, min: 6, max: 20, step: 0.2 },           // broadcast: up in the stands
  camBack: { value: 29, min: 20, max: 42, step: 0.5 },
  camZoom: { value: 25, min: 14, max: 45, step: 0.5 },
  camLag: { value: 2.6, min: 0.5, max: 8, step: 0.1 },              // how fast it follows
  endHeight: { value: 7.6, min: 3, max: 16, step: 0.2 },            // end to end: behind your team
  endBack: { value: 12, min: 6, max: 20, step: 0.5 },
  endZoom: { value: 40, min: 25, max: 65, step: 1 },
  chaseHeight: { value: 2.3, min: 1.4, max: 5, step: 0.1 },         // over the shoulder
  chaseBack: { value: 4.0, min: 2, max: 8, step: 0.1 },
  chaseZoom: { value: 52, min: 35, max: 80, step: 1 },
  helmetZoom: { value: 74, min: 50, max: 100, step: 1 },            // from inside the helmet
  replaySpeed: { value: 0.42, min: 0.1, max: 1, step: 0.02 },

  // ---- the look
  exposure: { value: 1.80, min: 0.4, max: 2.4, step: 0.05 },
  snow: { value: 1, min: 0, max: 2, step: 0.1 },                    // thrown by blades
  cuts: { value: 1, min: 0, max: 2, step: 0.1 },                    // how clearly blade marks show
  haze: { value: 0.3, min: 0, max: 3, step: 0.1 },                    // cold mist and lamp light in the air
  reflections: { value: 1, min: 0, max: 1, step: 1 },               // rays through the last picture, on ice, boards and glass
  lens: { value: 0.45, min: 0, max: 1, step: 0.05 },                // how wide-screen the lens is while you play; replays use all of it
  sightCone: { value: 0.5, min: 0, max: 1, step: 0.05 },            // the wedge that shows where your man is looking

  // ---- injuries
  injuryRate: { value: 1, min: 0, max: 4, step: 0.1 },              // how often a heavy blow hurts somebody
  injuryTime: { value: 1, min: 0.2, max: 3, step: 0.1 },            // how long a man who is shaken up sits out

  // ---- sound
  crowdVolume: { value: 0.8, min: 0, max: 1.5, step: 0.05 },
  iceVolume: { value: 1.0, min: 0, max: 1.5, step: 0.05 },
  musicVolume: { value: 0.55, min: 0, max: 1.5, step: 0.05 },
};
