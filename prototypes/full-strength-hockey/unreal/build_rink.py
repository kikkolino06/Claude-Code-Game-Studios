# PROTOTYPE - NOT FOR PRODUCTION
# Question: Is a match more fun when what a player can do depends on where their head is looking?
# Date: 2026-12-27
"""Build the rink as an Unreal level: the hall, the ice, the lamps, two teams, a lens. Needs import_full_strength.py first.

Runs by itself the first time the project opens (Content/Python/init_unreal.py). By hand: Tools > Execute Python Script.
A setting this version of Unreal does not know is written to the log and left out; the rest goes on.
"""
import glob
import json
import math
import os
import unreal

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = "/Game/FullStrength"
RINK = f"{ROOT}/Maps/Rink"
TOOLS = unreal.AssetToolsHelpers.get_asset_tools()
LIB, MAT, P = unreal.EditorAssetLibrary, unreal.MaterialEditingLibrary, unreal.MaterialProperty
V, R = unreal.Vector, unreal.Rotator


def put(thing, **values):
    """Set properties one by one; a name that does not exist here costs only itself."""
    for k, v in values.items():
        try:
            thing.set_editor_property(k, v)
        except Exception as e:
            unreal.log_warning(f"Full Strength: {type(thing).__name__}.{k} left as it was ({e})")
    return thing


def bring(files, folder, options=None):
    tasks = [put(unreal.AssetImportTask(), filename=f, destination_path=f"{ROOT}/{folder}", automated=True, replace_existing=True, save=True) for f in files]
    if options:
        for t in tasks:
            t.set_editor_property("options", options)
    TOOLS.import_asset_tasks(tasks)
    names = [os.path.splitext(os.path.basename(f))[0] for f in files]
    return {n: a for n, a in ((n, unreal.load_asset(f"{ROOT}/{folder}/{n}")) for n in names) if a}


# ---------------------------------------------------------------- materials


def fresh(name):
    path = f"{ROOT}/Materials/{name}"
    if LIB.does_asset_exist(path):
        LIB.delete_asset(path)
    return TOOLS.create_asset(name, f"{ROOT}/Materials", unreal.Material, unreal.MaterialFactoryNew())


def number(m, value, prop, y):
    e = MAT.create_material_expression(m, unreal.MaterialExpressionConstant, -400, y)
    e.set_editor_property("r", value)
    MAT.connect_material_property(e, "", prop)


def material(name, look, t):
    """One material of the hall: a colour or a picture, how rough, metal or not; glass; or light of its own."""
    m = fresh(name)
    put(m, two_sided=bool(look["two"]))
    out = P.MP_EMISSIVE_COLOR if look["glow"] else P.MP_BASE_COLOR
    if look["glow"]:
        put(m, shading_model=unreal.MaterialShadingModel.MSM_UNLIT)
    if look["map"] and look["map"] in t:
        e = MAT.create_material_expression(m, unreal.MaterialExpressionTextureSample, -700, -200)
        e.set_editor_property("texture", t[look["map"]])
        pin = "RGB"
    else:
        e = MAT.create_material_expression(m, unreal.MaterialExpressionConstant3Vector, -700, -200)
        e.set_editor_property("constant", unreal.LinearColor(*look["color"], 1))
        pin = ""
    if look["glow"]:                                                        # lamps and screens: how many times brighter than white
        x = MAT.create_material_expression(m, unreal.MaterialExpressionMultiply, -400, -200)
        x.set_editor_property("const_b", 900.0 if max(look["color"]) > 2 else 120.0 if look["map"] else 40.0)
        MAT.connect_material_expressions(e, pin, x, "A")
        MAT.connect_material_property(x, "", out)
    else:
        MAT.connect_material_property(e, pin, out)
        number(m, float(look["rough"]), P.MP_ROUGHNESS, 0)
        number(m, float(look["metal"]), P.MP_METALLIC, 100)
        if look["alpha"] < 1:
            put(m, blend_mode=unreal.BlendMode.BLEND_TRANSLUCENT, translucency_lighting_mode=unreal.TranslucencyLightingMode.TLM_SURFACE_PER_PIXEL_LIGHTING)
            number(m, float(look["alpha"]), P.MP_OPACITY, 200)
    MAT.recompile_material(m)
    LIB.save_loaded_asset(m)
    return m


def ice(t):
    """White ice with its paint, a hard clear shine on top."""
    m = fresh("M_Ice")
    e = MAT.create_material_expression(m, unreal.MaterialExpressionTextureSample, -700, -200)
    e.set_editor_property("texture", t["T_Arena_Ice"])
    MAT.connect_material_property(e, "RGB", P.MP_BASE_COLOR)
    number(m, .16, P.MP_ROUGHNESS, 0)
    number(m, .25, P.MP_SPECULAR, 100)
    MAT.recompile_material(m)
    LIB.save_loaded_asset(m)
    return m


# ---------------------------------------------------------------- the hall


def fbx(nanite):
    ui = put(unreal.FbxImportUI(), automated_import_should_detect_type=False, import_materials=False, import_textures=False, import_as_skeletal=False, import_mesh=True, import_animations=False, mesh_type_to_import=unreal.FBXImportType.FBXIT_STATIC_MESH)
    put(ui.get_editor_property("static_mesh_import_data"), combine_meshes=True, build_nanite=nanite, auto_generate_collision=False, generate_lightmap_u_vs=False, normal_import_method=unreal.FBXNormalImportMethod.FBXNIM_IMPORT_NORMALS)
    return ui


def dress(mesh, mats):
    for i, s in enumerate(mesh.get_editor_property("static_materials")):
        n = str(s.get_editor_property("material_slot_name"))
        if n in mats:
            mesh.set_material(i, mats[n])
        else:
            unreal.log_warning(f"Full Strength: no material for {n}")
    LIB.save_loaded_asset(mesh)


def hall(actors):
    A = json.load(open(f"{HERE}/Arena/arena.json"))
    t = bring(sorted(glob.glob(f"{HERE}/Textures/T_Arena_*.jpg")), "Textures")
    mats = {n: material(n, k, t) for n, k in A["materials"].items()}
    mats["M_Ice"] = ice(t)
    meshes = bring([f"{HERE}/Arena/{n}.fbx" for n in ("SM_Hall", "SM_Seats")], "Arena", fbx(True))
    meshes.update(bring([f"{HERE}/Arena/{n}.fbx" for n in ("SM_Glass", "SM_Ice")], "Arena", fbx(False)))
    for n, m in meshes.items():
        dress(m, mats)
        a = actors.spawn_actor_from_object(m, V(0, 0, 0), R(0, 0, 0))
        a.set_actor_label(n)
        a.set_folder_path("Hall")
        if n == "SM_Glass":
            put(a.static_mesh_component, cast_shadow=False)
    return A["lamps"]


def light(actors, lamps):
    """A bank of four lamps becomes one light the size of the bank: about 1700 lux on the ice, as for television."""
    for k in range(0, len(lamps), 4):
        b = lamps[k:k + 4]
        x, y, z = (sum(q[i] for q in b) / len(b) for i in range(3))
        a = actors.spawn_actor_from_class(unreal.RectLight, V(x * 100, z * 100, y * 100 - 12), R(0, -90, 0))      # game x, y up, z  ->  Unreal X, Z up, Y; looking straight down
        a.set_actor_label(f"Lamps_{k // 4:02d}")
        a.set_folder_path("Light")
        c = a.get_component_by_class(unreal.RectLightComponent)
        put(c, mobility=unreal.ComponentMobility.MOVABLE, intensity_units=unreal.LightUnits.LUMENS, intensity=150000.0, source_width=135.0, source_height=430.0, barn_door_angle=62.0, barn_door_length=30.0,
            attenuation_radius=6000.0, use_temperature=True, temperature=5600.0, cast_shadows=k // 4 % 2 == 0, volumetric_scattering_intensity=.6)
    a = actors.spawn_actor_from_class(unreal.SkyLight, V(0, 0, 1500), R(0, 0, 0))                                    # what the roof and stands give back, before Lumen has settled
    put(a.get_component_by_class(unreal.SkyLightComponent), mobility=unreal.ComponentMobility.MOVABLE, real_time_capture=False, intensity=.6)
    a = actors.spawn_actor_from_class(unreal.ExponentialHeightFog, V(0, 0, 0), R(0, 0, 0))
    put(a.get_component_by_class(unreal.ExponentialHeightFogComponent), fog_density=.004, fog_height_falloff=.05, enable_volumetric_fog=True, volumetric_fog_scattering_distribution=.55, volumetric_fog_extinction_scale=.5)


# ---------------------------------------------------------------- the players


def person(actors, name, body, clip, x, z, heading, club=None, face=None, late=0.0):
    """Someone on the ice, x and z in metres as in the game, playing a clip over and over; his head plays the same one."""
    at, turn = V(x * 100, z * 100, 0), R(0, 0, -math.degrees(heading))                                               # roll, pitch, yaw
    a = actors.spawn_actor_from_object(body, at, turn)
    a.set_actor_label(name)
    a.set_folder_path("Players")
    parts = [a]
    if face:
        h = actors.spawn_actor_from_object(face, at, turn)
        h.set_actor_label(f"{name}_Head")
        h.set_folder_path("Players")
        h.attach_to_actor(a, "", unreal.AttachmentRule.KEEP_WORLD, unreal.AttachmentRule.KEEP_WORLD, unreal.AttachmentRule.KEEP_WORLD, False)
        parts.append(h)
    for q in parts:
        c = q.skeletal_mesh_component
        put(c, animation_mode=unreal.AnimationMode.ANIMATION_SINGLE_NODE)
        c.override_animation_data(clip, True, True, late, 1.0)
    if club:
        c, kind = a.skeletal_mesh_component, "Goalie" if "Goalie" in body.get_name() else "Skater"
        for i, n in enumerate(c.get_material_slot_names()):
            for part, slot in (("Jersey", f"M_{kind}_Jersey"), ("Gear", f"M_{kind}_Gear"), ("Stick", "M_Stick_Goalie")):
                if str(n) == slot:
                    m = unreal.load_asset(f"{ROOT}/Materials/MI_{club}_{kind}{part}")
                    if m:
                        c.set_material(i, m)
    return a


def teams(actors):
    get = lambda f, n: unreal.load_asset(f"{ROOT}/{f}/{n}")
    skater, goalie, official = (get("Characters", f"SK_{k}") for k in ("Skater", "Goalie", "Official"))
    head = lambda i: get("Heads", f"SK_Head_{i % 10:02d}")
    clip = lambda n: get("Animations", f"A_{n}")
    E = math.pi / 2                                                                                                  # facing the far goal
    person(actors, "Goalie_Home", goalie, clip("Goalie_SplitL"), -26.4, 0, E, "PVB_Home", head(0))
    person(actors, "Goalie_Away", goalie, clip("Goalie_Butterfly"), 26.4, 0, -E, "KFF_Away", head(1))
    home = [("CarryPuck", 4, 1.5, E), ("Stride", 1, -7, E), ("Stride", 0, 8, E), ("HockeyStop", -9, -4, E), ("Stride", -11, 5, E)]
    away = [("Backward", 9, 2.2, -E), ("Backward", 10, -5, -E), ("Stride", 2, 4.5, E), ("BodyCheck", 6, -8.5, E), ("Stride", -2, -2, E)]
    for side, club, rows in (("Home", "PVB_Home", home), ("Away", "KFF_Away", away)):
        for i, (c, x, z, h) in enumerate(rows):
            person(actors, f"{side}_{i + 1}", skater, clip(f"Skater_{c}"), x, z, h, club, head(i * 2 + (side == "Away")), i * .17)
    for i, (x, z) in enumerate(((8.2, 11.6), (-7.4, -11.4))):
        person(actors, f"Official_{i + 1}", official, clip("Skater_Stride"), x, z, E, None, head(6 + i), .4 * i)


def cameras(actors):
    """An anamorphic lens at ice level behind the puck carrier, and the television place high at the side."""
    out = []
    for name, at, look, mm, f, focus in (("Camera_Ice", (11.5, 1.05, 5.4), (3.6, .95, 1.2), 40.0, 2.0, 9.0), ("Camera_Broadcast", (0, 13.5, 27.0), (0, 0, -1.5), 35.0, 5.6, 30.0)):
        a, b = V(at[0] * 100, at[2] * 100, at[1] * 100), V(look[0] * 100, look[2] * 100, look[1] * 100)
        c = actors.spawn_actor_from_class(unreal.CineCameraActor, a, unreal.MathLibrary.find_look_at_rotation(a, b))
        c.set_actor_label(name)
        c.set_folder_path("Cameras")
        k = c.get_cine_camera_component()
        put(k, current_focal_length=mm, current_aperture=f)
        lens = k.get_editor_property("lens_settings")
        put(lens, squeeze_factor=2.0, min_f_stop=1.4)
        put(k, lens_settings=lens)
        s = k.get_editor_property("focus_settings")
        put(s, focus_method=unreal.CameraFocusMethod.MANUAL, manual_focus_distance=focus * 100)
        put(k, focus_settings=s)
        out.append(c)
    put(out[0], auto_activate_for_player=unreal.AutoReceiveInput.PLAYER0)                                            # Play shows this view
    v = actors.spawn_actor_from_class(unreal.PostProcessVolume, V(0, 0, 0), R(0, 0, 0))
    put(v, unbound=True)
    s = v.get_editor_property("settings")
    look = dict(auto_exposure_method=unreal.AutoExposureMethod.AEM_HISTOGRAM, auto_exposure_min_brightness=6.0, auto_exposure_max_brightness=12.0, auto_exposure_bias=.8, bloom_intensity=.55, vignette_intensity=.35, lens_flare_intensity=.25,
                film_grain_intensity=.08, lumen_reflection_quality=2.0, lumen_final_gather_quality=2.0)
    put(s, **look)
    put(s, **{f"override_{k}": True for k in look})
    put(v, settings=s)
    return out


def main():
    levels, actors = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem), unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    if LIB.does_asset_exist(RINK):
        levels.load_level(RINK)
        actors.destroy_actors([a for a in actors.get_all_level_actors() if not isinstance(a, unreal.WorldSettings)])
    else:
        levels.new_level(RINK)
    done, failed = [], []
    world, flag = unreal.SystemLibrary, "Interchange.FeatureFlags.Import.FBX"                                            # this script speaks to the classic FBX importer
    was = world.get_console_variable_bool_value(flag)
    world.execute_console_command(None, f"{flag} 0")
    lamps = json.load(open(f"{HERE}/Arena/arena.json"))["lamps"]
    for name, step in (("hall", lambda: hall(actors)), ("light", lambda: light(actors, lamps)), ("players", lambda: teams(actors)), ("cameras", lambda: cameras(actors))):
        try:
            step()
            done.append(name)
        except Exception as e:                                                                                       # half a rink is better than none: say what is missing
            failed.append(name)
            unreal.log_error(f"Full Strength: the {name} could not be built: {e}")
    world.execute_console_command(None, f"{flag} {int(was)}")
    levels.save_current_level()
    unreal.log(f"Full Strength: {RINK} is saved with its {', '.join(done)}" + (f"; missing: {', '.join(failed)}" if failed else ""))


if __name__ == "__main__":
    main()
