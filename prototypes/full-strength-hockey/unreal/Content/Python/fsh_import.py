# PROTOTYPE - NOT FOR PRODUCTION
# Question: Is a match more fun when what a player can do depends on where their head is looking?
# Date: 2026-12-27
"""Brings the models and pictures of the game into Unreal, makes its materials and an empty level to play in.

init_unreal.py runs this the first time the project opens, and again after the files here have changed.
By hand: Tools > Execute Python Script > Content/Python/fsh_import.py.
"""
import glob
import json
import os
import unreal
import fsh_materials
from fsh_materials import LIB, ROOT, one_of

HOME = os.path.abspath(unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_dir()))
STAMP = os.path.join(HOME, "Saved", "FullStrength", "imported.txt")
RINK = f"{ROOT}/Maps/Rink"


def files(folder, pattern="*"):
    return sorted(f for f in glob.glob(os.path.join(glob.escape(HOME), folder, pattern)) if not f.endswith(".json"))


def stamp():
    """Changes when anything this script brings in has changed."""
    all_files = [f for d in ("Textures", "Arena", "Characters", "Heads") for f in files(d)] + files("Content/Python", "fsh_*.py")
    return ";".join(f"{os.path.basename(f)} {os.path.getsize(f)}" for f in all_files)


def is_new():
    """Is there something to bring in?"""
    if not LIB.does_asset_exist(RINK) or not os.path.exists(STAMP):
        return True
    with open(STAMP) as f:
        return f.read() != stamp()


def put(thing, **values):
    for k, v in values.items():
        thing.set_editor_property(k, v)
    return thing


def bring(paths, folder, options=None):
    """Import files into a folder and give back their assets by file name."""
    tasks = [put(unreal.AssetImportTask(), filename=f, destination_path=f"{ROOT}/{folder}", automated=True, replace_existing=True, save=True) for f in paths]
    if options:
        for t in tasks:
            t.set_editor_property("options", options)
    unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks(tasks)
    out = {}
    for f in paths:
        n = os.path.splitext(os.path.basename(f))[0]
        a = unreal.load_asset(f"{ROOT}/{folder}/{n}")
        if a:
            out[n] = a
        else:
            unreal.log_error(f"Full Strength: {n} did not import")
    return out


def pictures():
    """Colours stay colours; bumps, roughness and maps are numbers."""
    kind = unreal.TextureCompressionSettings
    done = bring(files("Textures"), "Textures")
    for n, a in done.items():
        if n.endswith("_N"):
            put(a, compression_settings=one_of(kind, "TC_NORMALMAP"), srgb=False, flip_green_channel=True)      # drawn the OpenGL way round
        elif n.endswith("_ORM"):
            put(a, compression_settings=one_of(kind, "TC_MASKS"), srgb=False)
        elif n in ("T_Zero", "T_Ice_Grain", "T_Crowd_Mask"):
            put(a, compression_settings=one_of(kind, "TC_DEFAULT"), srgb=False)
        else:
            put(a, compression_settings=one_of(kind, "TC_DEFAULT"), srgb=True)
        if n in ("T_Crowd_Body", "T_Crowd_Head"):
            put(a, do_scale_mips_for_alpha_coverage=True, alpha_coverage_thresholds=unreal.Vector4(0, 0, 0, .5))  # people far away do not melt
        LIB.save_loaded_asset(a)
    return done


def still(nanite):
    """How to import things that do not bend."""
    ui = put(unreal.FbxImportUI(), automated_import_should_detect_type=False, import_materials=False, import_textures=False, import_as_skeletal=False, import_mesh=True, import_animations=False,
             mesh_type_to_import=one_of(unreal.FBXImportType, "FBXIT_STATIC_MESH"))
    put(ui.get_editor_property("static_mesh_import_data"), combine_meshes=True, build_nanite=nanite, auto_generate_collision=False, generate_lightmap_u_vs=False,
        normal_import_method=one_of(unreal.FBXNormalImportMethod, "FBXNIM_IMPORT_NORMALS"))
    return ui


def bending(skeleton=None):
    """How to import people and heads."""
    ui = put(unreal.FbxImportUI(), automated_import_should_detect_type=False, import_materials=False, import_textures=False, import_as_skeletal=True, import_mesh=True, import_animations=False,
             create_physics_asset=False, mesh_type_to_import=one_of(unreal.FBXImportType, "FBXIT_SKELETAL_MESH"))
    if skeleton:
        ui.set_editor_property("skeleton", skeleton)
    put(ui.get_editor_property("skeletal_mesh_import_data"), import_morph_targets=True, normal_import_method=one_of(unreal.FBXNormalImportMethod, "FBXNIM_IMPORT_NORMALS"))
    return ui


def rink():
    """An empty level: the game puts everything in it when it starts."""
    levels = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
    if LIB.does_asset_exist(RINK):
        levels.load_level(RINK)
    else:
        levels.new_level(RINK)
    levels.save_current_level()


def main():
    flag = "Interchange.FeatureFlags.Import.FBX"             # this script speaks to the classic FBX importer
    console = unreal.SystemLibrary
    was = console.get_console_variable_bool_value(flag)
    console.execute_console_command(None, f"{flag} 0")
    try:
        with unreal.ScopedSlowTask(7, "Full Strength Hockey: bringing everything in. This happens once and takes some minutes.") as work:
            work.make_dialog(False)
            work.enter_progress_frame(1, "Pictures")
            count = len(pictures())
            work.enter_progress_frame(1, "Materials")
            with open(os.path.join(HOME, "Arena", "crowd.json")) as f:
                fsh_materials.build([pose[1] for who in json.load(f) for pose in who])
            work.enter_progress_frame(2, "The building")
            count += len(bring(files("Arena", "SM_Hall.fbx") + files("Arena", "SM_Seats.fbx"), "Arena", still(True)))
            count += len(bring([f for n in ("Glass", "Ice", "Fan") for f in files("Arena", f"SM_{n}.fbx")] , "Arena", still(False)))
            fan = unreal.load_asset(f"{ROOT}/Arena/SM_Fan")
            if fan:                                          # the material turns people to the camera: give them room, or they vanish at the edge of the picture
                put(fan, positive_bounds_extension=unreal.Vector(70, 70, 10), negative_bounds_extension=unreal.Vector(70, 70, 10))
                LIB.save_loaded_asset(fan)
            work.enter_progress_frame(1, "Sticks")
            count += len(bring(files("Characters", "SM_*.fbx"), "Characters", still(False)))
            work.enter_progress_frame(1, "Players")
            first = bring(files("Characters", "SK_Skater.fbx"), "Characters", bending())
            skeleton = first["SK_Skater"].get_editor_property("skeleton")
            count += 1 + len(bring([f for n in ("Goalie", "Official") for f in files("Characters", f"SK_{n}.fbx")], "Characters", bending(skeleton)))
            count += len(bring(files("Heads", "*.fbx"), "Heads", bending(skeleton)))
            work.enter_progress_frame(1, "The rink")
            rink()
        os.makedirs(os.path.dirname(STAMP), exist_ok=True)
        with open(STAMP, "w") as f:
            f.write(stamp())
        unreal.log(f"Full Strength: {count} things are in {ROOT}. Press Play.")
    finally:
        console.execute_console_command(None, f"{flag} {int(was)}")


if __name__ == "__main__":
    main()
