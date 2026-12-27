// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a match more fun when what a player can do depends on where their head is looking?
// Date: 2026-12-27
'use strict';
// The simulation without a screen, for the tests.
globalThis.window = globalThis;
for (const f of ['config', 'js/core', 'js/pose', 'js/rules', 'js/teams', 'js/sim', 'js/moves', 'js/goalie', 'js/ai', 'js/officials', 'js/match', 'js/injuries', 'js/control']) require('../' + f + '.js');
module.exports = globalThis.FSH;
