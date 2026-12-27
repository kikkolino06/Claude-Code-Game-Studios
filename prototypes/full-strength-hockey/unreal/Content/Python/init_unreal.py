# PROTOTYPE - NOT FOR PRODUCTION
# Question: Is a match more fun when what a player can do depends on where their head is looking?
# Date: 2026-12-27
"""Unreal runs this file by itself when the project opens. If something is new, it brings it in: see fsh_import.py."""
import traceback
import unreal

_state = {"tick": None}


def _look(_seconds):
    """Wait until the editor has found its files, then look once."""
    if unreal.AssetRegistryHelpers.get_asset_registry().is_loading_assets():
        return
    unreal.unregister_slate_post_tick_callback(_state["tick"])
    try:
        import fsh_import
        if fsh_import.is_new():
            fsh_import.main()
    except Exception:
        unreal.log_error("Full Strength: bringing everything in stopped here. The message below says where.\n" + traceback.format_exc())


_state["tick"] = unreal.register_slate_post_tick_callback(_look)
