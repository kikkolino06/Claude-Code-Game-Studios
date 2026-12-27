<!-- PROTOTYPE - NOT FOR PRODUCTION
Question: Is a match more fun when what a player can do depends on where their head is looking?
Date: 2026-12-27 -->
# Full Strength Hockey, for Unreal Engine

A project for Unreal Engine 5.8, the newest version when this was made. **It has never been opened in Unreal**: this
was made on a machine without it. Every model and clip was loaded back into Blender and measured (`tools/unreal/check.py`);
the scripts ran only against a stand-in for Unreal.

It holds the rink, the players, the saves and the light, not the playable match. The match is `../index.html`.

## Open it

1. Install Unreal Engine 5.8 from the Epic Games Launcher (Unreal Engine > Library).
2. Copy this whole `unreal` folder to your computer.
3. Double-click `FullStrengthHockey.uproject`. Say yes if it asks about plugins.
4. Wait. The first time, it imports everything and builds the level `/Game/FullStrength/Maps/Rink`. It is finished when
   the Output Log says `Rink is saved with its hall, light, players, cameras`.
5. Press Play. You look through an anamorphic lens at ice level. `Camera_Broadcast` is the television view.

If it stops, the red line in the Output Log says where. You can run the steps by hand with
Tools > Execute Python Script: first `import_full_strength.py`, then `build_rink.py`.

| Folder | What is in it |
|---|---|
| `Characters/` | A skater, a goalie and an official on one skeleton (root, 19 bones, one bone for the stick) |
| `Heads/` | Ten faces on the same skeleton, each with the 52 ARKit face shapes, eyes, teeth and tongue |
| `Animations/` | 27 clips at 60 frames a second, 15 of them goalie saves, recorded from matches played by the game |
| `Arena/` | The hall, 6,700 seats, the glass and the ice. The crowd is not in it |
| `Speech/` | The game's 39 shouts, each as a sound (`.wav`) and the face Audio2Face made for it (`.csv`, 52 ARKit curves, 30 a second) |
| `Textures/` | All six clubs, home and away: jersey and equipment for a skater and a goalie, masks painted; ice and boards |

If the import script stops, drag the folders into the Content Browser instead, `Characters/SK_Skater.fbx` first, with
**Import Morph Targets** on. Give the other characters, heads and clips the skeleton that `SK_Skater` made.

To change a player's club, change his materials, for example to `MI_BBL_Away_SkaterJersey` and `MI_BBL_Away_SkaterGear`. A goalie also has `MI_BBL_Away_GoalieStick`.

## Make them talk with Audio2Face

The game's own shouts are already done. Audio2Face-3D v2.3 listened to all 39 on this project's machine, and the sheets
in `Speech/` hold what it answered, in the layout of a Live Link Face recording. Neither the sheets nor the steps below
have been tried in Unreal yet.

For new speech, inside Unreal, you need a PC with an NVIDIA graphics card and NVIDIA's ACE plugin for Unreal.

1. Install the ACE plugin and an Audio2Face-3D model the way NVIDIA's guide says.
2. In the player's Animation Blueprint, add the node **Apply ACE Face Animations** just before the output pose.
3. Send speech to the player with the plugin's Audio2Face function.

The node sends curves with ARKit names. The heads use the same names (`jawOpen`, `mouthSmileLeft` and so on), so the
curves should move the faces directly, without the MetaHuman pose mapping.

## Export again

```bash
node tools/unreal/dump.js work
node tools/unreal/record.js work/clips.json 1 2 3 4 5 6 7 8
python tools/unreal/export_unreal.py work <models> work/clips.json unreal people
```

Run the last line again with `heads` and with `clips`, and copy `work/tex` into `Textures`. `<models>` is the folder
`tools/blender` writes to. The building:

```bash
node tools/unreal/arena.js work
python tools/unreal/export_arena.py work unreal
```
