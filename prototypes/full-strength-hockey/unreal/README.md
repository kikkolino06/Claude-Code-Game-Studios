<!-- PROTOTYPE - NOT FOR PRODUCTION
Question: Is a match more fun when what a player can do depends on where their head is looking?
Date: 2026-12-27 -->
# Full Strength Hockey, for Unreal Engine

The whole game as an Unreal project in C++: the match with its rules, players, goalies, injuries and blade marks,
menus, sound, replays, the mask studio and the opening with the city.

**It has not been built or run in Unreal yet.** It was written on a machine without it. What was checked there:

- the hockey plays the same matches as the browser game, step by step (`Tests/same.sh`);
- the Unreal side was compiled against the header files of Unreal 5.9, but never linked;
- the materials went through a shader compiler, and the import ran against a stand-in for the editor.

So expect something to fix the first time. The first red line it shows is what is needed to fix it.

## What you need

- A Windows PC with a graphics card that runs DirectX 12.
- **Unreal Engine 5.9** from the Epic Games Launcher. 5.8 should do as well, but was not checked.
- **Visual Studio 2022 (17.14 or newer) or 2026**, the free Community edition. In its installer, tick
  **Desktop development with C++** and **Game development with C++**. Unreal cannot build a C++ game without it.

## Start it

1. Put this `unreal` folder in a short place outside OneDrive, for example `C:\Games\Hockey`.
2. With Unreal 5.8 only: right-click `FullStrengthHockey.uproject`, **Switch Unreal Engine version**, pick 5.8.
3. Double-click `FullStrengthHockey.uproject`. It says that a module is missing and asks to rebuild it: **Yes**.
   This takes some minutes and shows little while it works.
4. The editor opens and brings in the players, the rink and the materials by itself. Wait for the line
   `Full Strength: ... things are in /Game/FullStrength. Press Play.` in the Output Log (Window > Output Log).
   Unreal then prepares its shaders for a while, the first time only.
5. Press **Play**. For the full screen, choose **New Editor Window** or **Standalone Game** in the menu next to it.

The game explains its keys under **How to play**. In the editor's own Play window, Escape ends the game, so pause with P.

To make a program of it that runs without the editor: **Platforms > Windows > Package Project**. This was not tried.

## If it stops

- *"Could not be compiled"*: right-click the `.uproject`, **Generate Visual Studio project files**, open
  `FullStrengthHockey.sln`, press Ctrl+Shift+B, and take the first line with `error` from the Output window.
- *The rink or the players are missing*: Output Log, the first red line that starts with `Full Strength`. To bring
  everything in again: Tools > Execute Python Script, `Content/Python/fsh_import.py`.

## Your own logos

In the game: **Mask studio and club > Draw a logo > Bring in a picture > Open the folder**. That opens
`Saved/FullStrength/Logos`; pictures you put there (png, jpg, bmp, tga) can go on the mask. What you change is kept in `Saved/FullStrength`.

## What is where

| Folder | What is in it |
|---|---|
| `Source/FullStrengthHockey/Core` | The hockey: rules, skating, puck, players' heads and decisions, goalies, injuries, every pose |
| `Source/FullStrengthHockey/Show` | Menus, cameras, sound, replays, jerseys, masks, the studio, the opening and its city |
| `Source/FullStrengthHockey/Unreal` | The thin part that shows it all in Unreal |
| `Content/Python` | What the editor runs when the project opens: it makes the materials and brings the models in |
| `Content/Data` | Sounds, letters, spectators, Audio2Face's faces for the shouts, maps for jerseys and pads |
| `Characters`, `Heads`, `Arena`, `Textures` | Models and pictures, as they came out of Blender |
| `Animations`, `Speech` | Not used by the game, which moves everybody itself: 27 recorded clips, and the shouts with their face curves, to use in other work |
| `Tests` | Plays the same matches in C++ and in the browser's code and compares them |

`Core` and `Show` are plain C++ that knows nothing of Unreal. Tuning values are in `Core/FshTuning.h`, the same as in
`../config.js`.

## Audio2Face inside Unreal

The faces NVIDIA's Audio2Face-3D made for the game's own shouts are in the game. For new speech, inside Unreal, you need
an NVIDIA graphics card and NVIDIA's ACE plugin for Unreal. The heads have the 52 ARKit shapes it moves (`jawOpen`,
`mouthSmileLeft` and so on).

## Make the models again

```bash
python tools/unreal/export_unreal.py work <models> work/clips.json unreal people
```

Again with `heads` and with `clips`; before it, `node tools/unreal/dump.js work` and
`node tools/unreal/record.js work/clips.json 1 2 3 4 5 6 7 8`. `<models>` is the folder `tools/blender` writes to. The building:

```bash
node tools/unreal/arena.js work
python tools/unreal/export_arena.py work unreal
```

`data.js`, `sounds.js`, `shapes.js`, `faces.py` and `fonts.py` in `tools/unreal` make the rest; each says at its top how.
