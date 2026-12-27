# PROTOTYPE - NOT FOR PRODUCTION
# Question: Is a match more fun when what a player can do depends on where their head is looking?
# Date: 2026-12-27
"""Bring the players into an Unreal project in one go.

In the Unreal editor: turn on the "Python Editor Script Plugin", then Tools > Execute Python Script > this file.
Everything lands in /Game/FullStrength. Run it again after a new export and it replaces what it made.
"""
import glob
import os
import unreal

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = "/Game/FullStrength"
TOOLS = unreal.AssetToolsHelpers.get_asset_tools()
LIB, MAT = unreal.EditorAssetLibrary, unreal.MaterialEditingLibrary


def bring(files, folder, options=None):
    """Import files into a folder and give back their assets by file name."""
    tasks = []
    for f in files:
        t = unreal.AssetImportTask()
        for k, v in dict(filename=f, destination_path=f"{ROOT}/{folder}", automated=True, replace_existing=True, save=True).items():
            t.set_editor_property(k, v)
        if options:
            t.set_editor_property("options", options)
        tasks.append(t)
    TOOLS.import_asset_tasks(tasks)
    out = {}
    for f in files:
        n = os.path.splitext(os.path.basename(f))[0]
        a = unreal.load_asset(f"{ROOT}/{folder}/{n}")
        if a:
            out[n] = a
        else:
            unreal.log_warning(f"Full Strength: {n} did not import")
    return out


def textures():
    t = bring(sorted(glob.glob(f"{HERE}/Textures/*.jpg")), "Textures")
    for n, a in t.items():
        if n.endswith("_N"):
            a.set_editor_property("compression_settings", unreal.TextureCompressionSettings.TC_NORMALMAP)
            a.set_editor_property("srgb", False)
            a.set_editor_property("flip_green_channel", True)       # drawn the OpenGL way round
        elif n.endswith("_ORM"):
            a.set_editor_property("compression_settings", unreal.TextureCompressionSettings.TC_MASKS)
            a.set_editor_property("srgb", False)
        LIB.save_loaded_asset(a)
    return t


def master(name, maps, t):
    """A master material: a colour picture, and for clothes and equipment a normal and a packed AO, roughness, metal picture."""
    path = f"{ROOT}/Materials/{name}"
    if LIB.does_asset_exist(path):
        LIB.delete_asset(path)
    m = TOOLS.create_asset(name, f"{ROOT}/Materials", unreal.Material, unreal.MaterialFactoryNew())
    m.set_editor_property("two_sided", name == "M_Cloth")
    P = unreal.MaterialProperty
    c = MAT.create_material_expression(m, unreal.MaterialExpressionTextureSampleParameter2D, -500, -300)
    c.set_editor_property("parameter_name", "Color")
    c.set_editor_property("texture", t[maps[0]])
    MAT.connect_material_property(c, "RGB", P.MP_BASE_COLOR)
    if len(maps) > 1:
        n = MAT.create_material_expression(m, unreal.MaterialExpressionTextureSampleParameter2D, -500, 0)
        n.set_editor_property("parameter_name", "Normal")
        n.set_editor_property("texture", t[maps[1]])
        n.set_editor_property("sampler_type", unreal.MaterialSamplerType.SAMPLERTYPE_NORMAL)
        MAT.connect_material_property(n, "RGB", P.MP_NORMAL)
        o = MAT.create_material_expression(m, unreal.MaterialExpressionTextureSampleParameter2D, -500, 300)
        o.set_editor_property("parameter_name", "ORM")
        o.set_editor_property("texture", t[maps[2]])
        o.set_editor_property("sampler_type", unreal.MaterialSamplerType.SAMPLERTYPE_MASKS)
        for pin, to in (("R", P.MP_AMBIENT_OCCLUSION), ("G", P.MP_ROUGHNESS), ("B", P.MP_METALLIC)):
            MAT.connect_material_property(o, pin, to)
    else:
        r = MAT.create_material_expression(m, unreal.MaterialExpressionScalarParameter, -500, 0)
        r.set_editor_property("parameter_name", "Roughness")
        r.set_editor_property("default_value", .48)
        MAT.connect_material_property(r, "", P.MP_ROUGHNESS)
    MAT.set_material_usage(m, unreal.MaterialUsage.MATUSAGE_SKELETAL_MESH)
    MAT.set_material_usage(m, unreal.MaterialUsage.MATUSAGE_MORPH_TARGETS)
    MAT.recompile_material(m)
    LIB.save_loaded_asset(m)
    return m


def plain(name, rgb, rough, alpha=None):
    """A material of one colour: teeth, tongue, hair, the visor."""
    path = f"{ROOT}/Materials/{name}"
    if LIB.does_asset_exist(path):
        LIB.delete_asset(path)
    m = TOOLS.create_asset(name, f"{ROOT}/Materials", unreal.Material, unreal.MaterialFactoryNew())
    c = MAT.create_material_expression(m, unreal.MaterialExpressionConstant3Vector, -400, 0)
    c.set_editor_property("constant", unreal.LinearColor(*[(v / 255) ** 2.2 for v in rgb], 1))
    MAT.connect_material_property(c, "", unreal.MaterialProperty.MP_BASE_COLOR)
    r = MAT.create_material_expression(m, unreal.MaterialExpressionConstant, -400, 200)
    r.set_editor_property("r", rough)
    MAT.connect_material_property(r, "", unreal.MaterialProperty.MP_ROUGHNESS)
    if alpha is not None:
        m.set_editor_property("blend_mode", unreal.BlendMode.BLEND_TRANSLUCENT)
        a = MAT.create_material_expression(m, unreal.MaterialExpressionConstant, -400, 400)
        a.set_editor_property("r", alpha)
        MAT.connect_material_property(a, "", unreal.MaterialProperty.MP_OPACITY)
    MAT.set_material_usage(m, unreal.MaterialUsage.MATUSAGE_SKELETAL_MESH)
    MAT.set_material_usage(m, unreal.MaterialUsage.MATUSAGE_MORPH_TARGETS)
    MAT.recompile_material(m)
    LIB.save_loaded_asset(m)
    return m


def instance(name, parent, rough=None, **maps):
    path = f"{ROOT}/Materials/{name}"
    if LIB.does_asset_exist(path):
        LIB.delete_asset(path)
    i = TOOLS.create_asset(name, f"{ROOT}/Materials", unreal.MaterialInstanceConstant, unreal.MaterialInstanceConstantFactoryNew())
    MAT.set_material_instance_parent(i, parent)
    for k, v in maps.items():
        MAT.set_material_instance_texture_parameter_value(i, k, v)
    if rough is not None:
        MAT.set_material_instance_scalar_parameter_value(i, "Roughness", rough)
    LIB.save_loaded_asset(i)
    return i


def fbx(kind, skeleton=None):
    ui = unreal.FbxImportUI()
    for k, v in dict(automated_import_should_detect_type=False, import_materials=False, import_textures=False, import_as_skeletal=True, import_mesh=kind == "mesh", import_animations=kind == "clip",
                     mesh_type_to_import=unreal.FBXImportType.FBXIT_SKELETAL_MESH if kind == "mesh" else unreal.FBXImportType.FBXIT_ANIMATION).items():
        ui.set_editor_property(k, v)
    if skeleton:
        ui.set_editor_property("skeleton", skeleton)
    if kind == "mesh":
        d = ui.get_editor_property("skeletal_mesh_import_data")
        d.set_editor_property("import_morph_targets", True)
        d.set_editor_property("normal_import_method", unreal.FBXNormalImportMethod.FBXNIM_IMPORT_NORMALS)
    else:
        d = ui.get_editor_property("anim_sequence_import_data")
        d.set_editor_property("animation_length", unreal.FBXAnimationLengthImportType.FBXALIT_EXPORTED_TIME)
        d.set_editor_property("use_default_sample_rate", False)
        d.set_editor_property("custom_sample_rate", 60)
    return ui


def dress(mesh, mats):
    """Put materials on a character by the names of its slots."""
    slots = mesh.get_editor_property("materials")
    for s in slots:
        n = str(s.get_editor_property("material_slot_name"))
        if n in mats:
            s.set_editor_property("material_interface", mats[n])
        else:
            unreal.log_warning(f"Full Strength: no material for {n}")
    mesh.set_editor_property("materials", slots)
    LIB.save_loaded_asset(mesh)


def main():
    world = unreal.SystemLibrary
    flag = "Interchange.FeatureFlags.Import.FBX"             # this script speaks to the classic FBX importer
    was = world.get_console_variable_bool_value(flag)
    world.execute_console_command(None, f"{flag} 0")
    try:
        t = textures()
        cloth = master("M_Cloth", ["T_KFF_Home_SkaterJersey", "T_Skater_Jersey_N", "T_Skater_Jersey_ORM"], t)
        gear = master("M_Gear", ["T_KFF_Home_SkaterGear", "T_Skater_Gear_N", "T_Skater_Gear_ORM"], t)
        skin = master("M_Skin", ["T_Face_00"], t)
        mats = {"M_Teeth": plain("M_Teeth", (214, 206, 190), .28), "M_Tongue": plain("M_Tongue", (142, 59, 58), .45), "M_Visor": plain("M_Visor", (40, 48, 52), .04, .16)}
        hair = [(62, 42, 28), (158, 112, 62), (38, 28, 22), (26, 20, 18), (16, 13, 12), (20, 17, 17), (112, 98, 86), (120, 74, 40), (22, 18, 16), (84, 58, 36)]
        for f in range(10):
            mats[f"M_Face_{f:02d}"] = instance(f"MI_Face_{f:02d}", skin, .48, Color=t[f"T_Face_{f:02d}"])
            mats[f"M_Eye_{f:02d}"] = instance(f"MI_Eye_{f:02d}", skin, .06, Color=t[f"T_Eye_{f:02d}"])
            mats[f"M_Hair_{f:02d}"] = plain(f"M_Hair_{f:02d}", hair[f], .55)
        mats["M_Stick_Skater"] = instance("MI_Stick_Skater", skin, .42, Color=t["T_Stick_Skater"])
        for n in t:                                          # every club, home and away: change a player's club by changing his materials
            for k in ("Skater", "Goalie"):
                for part, base in (("Jersey", cloth), ("Gear", gear)):
                    if n.startswith("T_") and n.endswith(k + part) and n.count("_") == 3:
                        mats[n] = instance("MI" + n[1:], base, Color=t[n], Normal=t[f"T_{k}_{part}_N"], ORM=t[f"T_{k}_{part}_ORM"])
            if n.endswith("_GoalieStick"):
                mats[n] = instance("MI" + n[1:], skin, .42, Color=t[n])
        mats["M_Stick_Goalie"] = mats["T_PVB_Home_GoalieStick"]
        mats["M_Official_Jersey"] = instance("MI_Official_Jersey", cloth, Color=t["T_Official_Jersey"], Normal=t["T_Official_Jersey_N"], ORM=t["T_Official_Jersey_ORM"])
        mats["M_Official_Gear"] = instance("MI_Official_Gear", gear, Color=t["T_Official_Gear"], Normal=t["T_Official_Gear_N"], ORM=t["T_Official_Gear_ORM"])
        for k, club in (("Skater", "KFF_Home"), ("Goalie", "PVB_Home")):
            for part in ("Jersey", "Gear"):
                mats[f"M_{k}_{part}"] = mats[f"T_{club}_{k}{part}"]
        first = bring([f"{HERE}/Characters/SK_Skater.fbx"], "Characters", fbx("mesh"))
        skeleton = first["SK_Skater"].get_editor_property("skeleton")
        people = dict(first, **bring([f"{HERE}/Characters/SK_{k}.fbx" for k in ("Goalie", "Official")], "Characters", fbx("mesh", skeleton)))
        people.update(bring(sorted(glob.glob(f"{HERE}/Heads/*.fbx")), "Heads", fbx("mesh", skeleton)))
        for m in people.values():
            dress(m, mats)
        clips = bring(sorted(glob.glob(f"{HERE}/Animations/*.fbx")), "Animations", fbx("clip", skeleton))
        for a in clips.values():
            a.set_editor_property("enable_root_motion", True)
            LIB.save_loaded_asset(a)
        unreal.log(f"Full Strength: {len(people)} people and heads, {len(clips)} clips, {len(t)} pictures are in {ROOT}")
    finally:
        world.execute_console_command(None, f"{flag} {int(was)}")


if __name__ == "__main__":
    main()
