# Game Brief: Blue Paint

## In your words
Create a ice hockey goalie game, where your only job is to save, basically a goalie simulator, like the game puck, but for goalies and with full 3d body copied from real life and from NHL 27, also have a exoskeleton, and every part of the gear should be exact

1. View: through the mask and can be switchable to behind the net
2. Controls: yes
3. Feel: yes
4. Exoskeleton: xray
5. Difficulty: it can shoot as many, create game modes, shootout or training
6. Session: it should be variable
7. Your goalie: can catch left or right the player can choose
8. Scope: from start to finish

Go-ahead: use blender and unreal engine repo for everything, u get every access for everything, use everything u can, study every video of saving and all, if u finish, tell me and send a full report of the game and clips from it

After the go-ahead: "This is how the goalie should look like" (with a picture of a goalie in dark gear with gold claw stripes), "and send pictures", "good luck and send me updates", "The gear too, everything should be exact"

After play: make it look more realistic, like NHL 27
After play: Add depth to the catcher and make it close if u catch the puck, and put in divinh

**Pitch:** You're the goalie: read the shooter through your own cage and take the puck away. *(inferred (strong))*

**Genre:** ice hockey goalie simulator

**Controls:** mouse moves glove, blocker and stick; WASD moves you in the crease; Space drops into the butterfly; Q and E dive left and right; V switches view, X shows the skeleton *(V and X guessed)*

**Question:** does stopping a puck through the mask feel tense and fair? *(guessed)*

**Hooks:** you save with your own gear, seen through your own mask *(inferred (strong))*

**Intent:** soft or no failure *(provisional)*

## Look and references
- Look: a realistic arena under bright lights and a goalie with real human proportions in layered, strapped, stitched gear *(inferred (strong))*; the look of their picture: dark slate jersey, black gear with gold and cream claw stripes, cream pinstriped paddle, dark painted mask, a bulky upright build; our own crest in place of league and maker logos; white ice, red posts, shooters in dark red *(guessed)*. Signature: your cage bars frame the view and your slides scratch the ice *(guessed)*. Every figure drawn, never emoji or plain circles.
- References: Puck (physics-driven hockey, here from the crease), NHL 27 (the level of realism). Neither is copied.
- View: 3D · Camera: through the mask, switchable to behind the net.

## First minute
From the menu you pick a mode and your catching hand. You stand in the crease looking through the cage. A slow shot comes to your glove side; you move the mouse and catch it. The next goes to your blocker. A low one makes you drop with Space. Then the shooter skates across, you slide to stay square and rob a quick wrist shot. *(guessed)*

## Challenge
Period 1 has shots you can read. Around shot 8 the top corners get hard, and later periods add faster releases, dekes and rebounds. A goal only lowers your save percentage; you are never pulled. *(provisional)*

## Core loop
- Read the release → move glove, blocker, pads or stick → save, rebound or goal
- A save raises your save percentage; a weak one leaves a rebound you must stop
- Finish the session, then try to beat your score

## Goal & fail state
- Finish with the best save percentage you can; .900 is a good night *(guessed)*. Nobody pulls you.

## Features
- [x] Full 3D goalie with mask and cage, neck guard, chest and arm protector, jersey, pants, catching glove, blocker, stick, leg pads, knee guards, socks and skates, sized from the NHL rulebook
- [x] Views through the mask and from behind the net
- [x] Glove, blocker, stick, crease movement and butterfly that respond at once; catch left or right
- [x] Skeleton X-ray under the gear
- [x] Wrist shots, slap shots and dekes at real puck speeds, with rebounds
- [x] Modes: match (10, 30 or 50 shots), endless, shootout, training
- [x] Scoreboard, results and sounds for pads, glove, post and goal horn
- [x] A deep catching glove that closes on the puck
- [x] Diving saves
- [x] A more realistic look: fabric and leather grain, cloth folds, ice reflections, arena and crowd, graphics setting

## Your systems
- saving · in the slice *(guessed)*
- full 3D body · in the slice *(guessed)*
- exoskeleton · in the slice *(guessed)*
- every part of the gear · in the slice *(guessed)*
- game modes: shootout and training · in the slice *(guessed)*

## Keep

## Avoid
- NHL 27's and Puck's names, art, characters and screens; team logos, gear brands and real players *(guessed)*

## Out of scope
- Teams and seasons: grow it
- A commentator: grow it
- Replays of great saves: change it after play
- Online multiplayer: needs a server: not built yet
- An Unreal Engine version: needs a session on your own computer with Unreal Editor running

## Build order
1. The whole start-to-finish game: goalie and gear from Blender, both views, saving, the four modes and the scoreboard

---
**Kill condition:** saves still feel random after two tuning rounds *(guessed)*

**Who it's for / what they feel:** a hockey fan who wants the nerve of a glove save *(guessed)*

**Games you love / don't:** Puck for its physics, NHL 27 for its realism *(inferred (strong))*
