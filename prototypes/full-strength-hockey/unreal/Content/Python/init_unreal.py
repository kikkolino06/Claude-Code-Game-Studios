# PROTOTYPE - NOT FOR PRODUCTION
# Question: Is a match more fun when what a player can do depends on where their head is looking?
# Date: 2026-12-27
"""Unreal runs this file by itself when the project opens. The first time, it brings everything in and builds the rink.

To build it all again: delete /Game/FullStrength/Maps/Rink in the Content Browser and open the project again,
or run Tools > Execute Python Script > build_rink.py.
"""
import os
import sys
import traceback
import unreal

HOME = os.path.abspath(unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_dir()))
RINK = "/Game/FullStrength/Maps/Rink"
_state = {"tick": None}


def _first_start(_seconds):
    """Wait until the editor has found its files, then build once."""
    if unreal.AssetRegistryHelpers.get_asset_registry().is_loading_assets():
        return
    unreal.unregister_slate_post_tick_callback(_state["tick"])
    if unreal.EditorAssetLibrary.does_asset_exist(RINK):
        return
    if HOME not in sys.path:
        sys.path.append(HOME)
    try:
        import import_full_strength
        import build_rink
        import_full_strength.main()
        build_rink.main()
    except Exception:
        unreal.log_error("Full Strength: the first build stopped here. The message below says where.\n" + traceback.format_exc())


_state["tick"] = unreal.register_slate_post_tick_callback(_first_start)
