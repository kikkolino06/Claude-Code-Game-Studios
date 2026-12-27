# Game Brief: Full Strength Hockey

## In your words
> Have very good graphics if you opt to use the most efficient and the strongest repositories from
> GitHub. I allow you to search these repos also use Blender and Unreal Engine repositories.
> And create head and head movement

> so please do the which I've mentioned earlier, do it and

> i forgot to mention that imitate and use save animations from real nhl goalies, use skeleton
> tracking and also desperation saves from Carey Price and Marc Andre Fleury and let the goalies be
> able to perform save animations when the puck comes forward and use them in the situations as the
> nhl goalies would and be very accurate about it

> do everything as I say and have very good graphics too so basically uh, make the blade marks
> visible have injuries in the game and also about the customization um, please the goalie helmet be
> very customizable such as like creating or adding logos from the team and do not worry about using
> videos to see and use TikTok videos for helping you to be a better developer. Do not forget to use
> Unreal Engine 2 and you do, but the most fresh Unreal Engine. And the players should be extra
> realistic, like in NHL 27. And use NVIDIA audio to face uh, program. Also, uh, test the game a
> couple of times during each step.

"Mentioned earlier" is the voice call before it (speech recognition, not checked by the person): an
ice hockey game with all of the rules in an NHL game, physics like the NHL 15 to NHL 27 games, the
best features from each of those, very realistic, usable on a computer or a laptop.

**Pitch:** A realistic ice hockey match in the browser where every player knows only what their head can see, so keeping your head up decides who makes the play and who gets flattened.

**Genre:** ice hockey simulation *(inferred (strong))*

**Controls:** WASD to skate, mouse to aim and stickhandle, left button to shoot, right button to pass, Space to check; a keyboard-only layout and gamepads too *(guessed)*

**Question:** Is a match more fun when what a player can do depends on where their head is looking? *(guessed)*

**Hooks:** Heads that see. Head and eyes turn to follow the play, and the game uses it: a hit you never saw lands harder, a pass to someone you looked at is truer, a goalie who loses the puck behind a screen is late. *(guessed from "head and head movement")*

**Intent:** (none)

> "move the full game to unreal engine"

> "Dont forget to mention that there should be cutscenes where players go on the ice, having few warmup shots, showing goalie warmups, also an outside video of the stadium surrounded by the city"

## Look and references
- Look: television-broadcast realism in 3D: bright reflective ice with skate marks, real rink markings, boards and glass, a full lit arena, players modelled in Blender with real faces, helmets, visors and gear. Ice white and cool, crowd dark and warm, two saturated team colours, red and blue lines as accents. Signature detail: every head on the ice, the bench and in the crowd follows the puck. Every figure modelled or drawn, no emoji, no plain circles.
- References: the NHL 15 to NHL 27 console games (weight of the skating, loose pucks, goalies who read the shot, broadcast presentation), as the bar for realism, never as a source of names, logos, art or screens.
- View: 3D · Camera: broadcast side view that follows the puck, with end-to-end, shoulder and helmet views to switch to *(guessed)*

## First minute
The title sits over a live match in the arena. Pick a side and press Play: the teams line up at centre ice, the linesman holds the puck, and a line of text says how to win the draw. The puck drops, a short prompt appears as each thing first matters (skate, pass, shoot), and your carrier's head drops to the puck when you stickhandle hard. A defender steps up from the blind side: hold the look key, the head comes up, the threat is marked, and you slip the hit you could not see before.

## Challenge
On the default level the other team forechecks and scores on real chances from the first period; expect a one-goal game. A loss costs the match, never progress. Four difficulty levels change how fast opponents read the play and how true they shoot, never the rules or the physics. *(provisional)*

## Core loop
- Win the puck: face-off, check, poke or loose-puck race.
- Carry or move it: read the ice with your head up, or protect it with your head down.
- Create a look: beat a defender, screen the goalie, one-time a pass.
- Finish, or defend the rush the other way, and change lines before legs go.

## Goal & fail state
- Outscore the other team over three periods; tied games go to overtime, then a shootout. Fewer goals at the end is a loss.

## Features
- [x] Five a side plus goalies, three periods, line changes on the fly, 3-on-3 overtime, shootout
- [x] The full rulebook: face-offs at nine dots, delayed offside with tag-up, hybrid icing, minors, double minors, majors, delayed calls, power plays, penalty shots, goalie rules, disallowed goals, too many men, puck out of play
- [x] Skating with edges, momentum, crossovers, hockey stops and tired legs
- [x] A puck with real bounces, spin and friction; sticks that catch, lift, tip, poke and break up passes; hits that knock players down
- [x] Heads that see: head and eye movement on every player, blind-side hits, looked-at passes, screened goalies, a heads-up button
- [x] Goalies who pick the save a pro would for the situation: angles, butterfly, butterfly slide, glove, blocker, post seal, poke check, rebounds, cover and puck play
- [x] Desperation saves: split kick, diving glove, reach-back paddle, two-pad stack, sprawl; two goalie styles, one calm and economical, one acrobatic
- [x] Teammates and opponents who play positions: breakouts, forecheck, zone coverage, power play
- [x] Players, faces and equipment modelled in Blender, six original teams
- [x] Injuries: hard hits, blocked shots and high sticks can hurt a player; he is shaken up and misses shifts, or is out for the period or the match, with help off the ice and his place taken
- [x] A goalie mask studio: paint styles, colours, cage, back plate, the club's crest or any club's, words and numbers, your own drawing or a picture from your computer, placed, sized and turned on the mask; pads, gloves and club colours too; saved on the computer
- [x] A lit arena with reflective ice, blade marks you can see being cut and that stay until the ice is cleaned at the break, crowd, scoreboard and goal lamps
- [x] Voices that move faces: players shout for the puck and celebrate, and the sound drives their jaws, lips and brows
- [x] Broadcast cameras, goal replays, scoreboard, stats, three stars, arena sound
- [x] Opening cutscene before a match: the arena from outside with the city around it, both clubs skating out through the gate, warm-up shots, the goalies warming up; any key skips it
- [x] Players and goalies built, dressed and lit like the two game pictures the person sent, without their logos, brands or real faces
- [x] Goalie mask, pads, blocker and catching glove modelled after the pictures the person sent, with two pad designs and two cages, no maker's marks
- [x] Physically based materials and textures, an anamorphic lens, screen-space reflections, procedural geometry and light in the air
- [ ] The full game in Unreal Engine 5.9 (`unreal/`), in C++: match, menus, sound, replays, mask studio and opening are written, and checked as far as a machine without Unreal can; not yet built or run there
- [x] One player against the computer, two players head to head on one computer, or watch; quality levels for laptops

## Your systems
- all of the rules · in the slice
- physics like the NHL 15 to 27 games · in the slice
- head and head movement · in the slice
- goalie save animations used as real goalies use them, with desperation saves · in the slice
- visible blade marks · in the slice
- injuries · in the slice
- the full game in Unreal Engine · in the slice
- customization, the goalie helmet above all · in the slice
- NVIDIA's Audio2Face on the shouting faces · in the slice
- best features from each game · in the slice *(guessed: the general hockey ones, never their branded modes)*

## Keep
-

## Avoid
- NHL and EA names, logos, teams, real players' names and faces, music, screens and branded features

## Out of scope
- skeleton tracking from video of the named goalies: no footage here, so the moves are built by hand on the goalie's skeleton from published technique
- a season, a career or trades: grow it
- a play-by-play commentator with a recorded voice: grow it
- online play: needs a server
- NVIDIA's Audio2Face plugin inside Unreal: it needs an NVIDIA graphics card. The Audio2Face network itself did run, on the processor, and moves every shouting face in the game
- learning from TikTok videos: the site shows no videos without signing in, and video cannot be watched from here

## Build order
1. One full match: skate, pass, shoot, hit, goalies, rules, clock, win or lose
2. Heads that see, wired into hits, passes, goalies and officials
3. Arena, ice, faces, replays and sound
4. Overtime, shootout, two players, quality levels

---
**Kill condition:** if carrying the puck with your head up never feels like a choice after two tuning rounds. *(guessed)*

**Who it's for / what they feel:** hockey fans on a laptop who want a real game in ten minutes. *(guessed)*

**Games you love / don't:** Love NHL 15 to NHL 27 (physics, realism, the best features of each).
