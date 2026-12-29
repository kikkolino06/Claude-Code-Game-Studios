// PROTOTYPE - NOT FOR PRODUCTION
// Question: Does stopping a puck through the mask feel tense and fair?
// Date: 2026-12-29
// Every tuning value lives here, each with value, min, max and step. The game reads them live
// through tune.<name> (index.html); the tweak panel, an add-on, writes them back here.
window.CONFIG = {
  seed: 1, // every gameplay random call reads rng(), seeded from this (or ?seed= in the address)
  volume: { value: 0.6, min: 0, max: 1, step: 0.05 },

  // goalie
  gloveSpeed: { value: 7.5, min: 3, max: 14, step: 0.5 },          // m/s, how fast the catching hand travels
  blockerSpeed: { value: 6.5, min: 3, max: 14, step: 0.5 },        // m/s
  shuffleSpeed: { value: 1.8, min: 1, max: 3, step: 0.1 },         // m/s, WASD
  tpushSpeed: { value: 3.2, min: 2, max: 5, step: 0.1 },           // m/s, Shift + WASD
  slideSpeed: { value: 2.7, min: 1.5, max: 4, step: 0.1 },         // m/s, butterfly slide
  butterflyDown: { value: 0.12, min: 0.06, max: 0.3, step: 0.01 }, // s to drop
  butterflyUp: { value: 0.24, min: 0.1, max: 0.5, step: 0.01 },    // s to get up
  diveSpeed: { value: 2.0, min: 1.0, max: 5, step: 0.1 },          // m/s, the launch
  diveTime: { value: 1.2, min: 0.9, max: 1.8, step: 0.05 },        // s from launch to back on your skates
  aimReach: { value: 1.05, min: 0.8, max: 1.4, step: 0.05 },       // m, how far the mouse edge reaches sideways

  // shooters: shot speeds at "NHL speed", in miles per hour
  wristMph: { value: 80, min: 50, max: 100, step: 1 },
  snapMph: { value: 74, min: 50, max: 95, step: 1 },
  slapMph: { value: 93, min: 60, max: 108, step: 1 },
  backhandMph: { value: 58, min: 40, max: 80, step: 1 },
  wristWindup: { value: 0.62, min: 0.25, max: 1.2, step: 0.01 },   // s, the tell before release
  snapWindup: { value: 0.36, min: 0.2, max: 0.8, step: 0.01 },
  slapWindup: { value: 0.95, min: 0.5, max: 1.5, step: 0.01 },
  backhandWindup: { value: 0.55, min: 0.25, max: 1.2, step: 0.01 },
  rookieScale: { value: 0.52, min: 0.35, max: 0.8, step: 0.01 },   // shot speed at Rookie
  proScale: { value: 0.72, min: 0.55, max: 0.95, step: 0.01 },     // shot speed at Pro
  reboundChance: { value: 0.45, min: 0, max: 1, step: 0.05 },      // a loose rebound gets crashed

  // view
  maskFov: { value: 80, min: 65, max: 100, step: 1 },              // degrees, through-the-mask view
};
