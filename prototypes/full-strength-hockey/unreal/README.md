<!-- PROTOTYPE - NOT FOR PRODUCTION
Question: Is a match more fun when what a player can do depends on where their head is looking?
Date: 2026-12-27 -->
# The players, for Unreal Engine

Made for Unreal Engine 5.8, the newest version when this was exported. **Not yet opened in Unreal**: every file was
loaded back into Blender and measured there (`tools/unreal/check.py`); the import script has never run in an editor.

| Folder | What is in it |
|---|---|
| `Characters/` | A skater, a goalie and an official on one skeleton (root, 19 bones, one bone for the stick) |
| `Heads/` | Ten faces on the same skeleton, each with the 52 ARKit face shapes, eyes, teeth and tongue |
| `Animations/` | 27 clips at 60 frames a second, 15 of them goalie saves, recorded from matches played by the game |
| `Speech/` | The game's 39 shouts, each as a sound (`.wav`) and the face Audio2Face made for it (`.csv`, 52 ARKit curves, 30 a second) |
| `Textures/` | All six clubs, home and away: jersey and equipment for a skater and a goalie, masks painted |

## Bring them in

1. Make a project (Games > Blank) in Unreal Engine 5.8.
2. Edit > Plugins: turn on **Python Editor Script Plugin** and restart.
3. Tools > Execute Python Script: choose `import_full_strength.py` in this folder.
4. Look in `/Game/FullStrength`. Open `Characters/SK_Goalie` and play `Animations/A_Goalie_SplitL` on it.

If the script stops, drag the four folders into the Content Browser instead, `Characters/SK_Skater.fbx` first, with
**Import Morph Targets** on. Give the other characters, heads and clips the skeleton that `SK_Skater` made.

To change a player's club, change its two materials, for example to `MI_BBL_Away_SkaterJersey` and `MI_BBL_Away_SkaterGear`.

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

Run the last line again with `heads` and with `clips`. `<models>` is the folder `tools/blender` writes to.
