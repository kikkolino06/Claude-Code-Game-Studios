# PROTOTYPE - NOT FOR PRODUCTION
# Question: Is a match more fun when what a player can do depends on where their head is looking?
# Date: 2026-12-27
"""Blender (bpy) helpers: numpy meshes in and out, decimation, cloth, baking, preview renders.

The game's y-up z-front axes map to Blender's z-up: (x, y, z) -> (x, -z, y).
"""
import math
import bpy
import mathutils
import numpy as np


def to_b(v):
    v = np.asarray(v, float)
    return np.stack([v[..., 0], -v[..., 2], v[..., 1]], -1)


def from_b(v):
    v = np.asarray(v, float)
    return np.stack([v[..., 0], v[..., 2], -v[..., 1]], -1)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    return bpy.context.scene


def obj(name, v, f, smooth=True, col=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata(to_b(v).tolist(), [], [list(map(int, t)) for t in f])
    me.update()
    if smooth:
        me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    ob = bpy.data.objects.new(name, me)
    (col or bpy.context.scene.collection).objects.link(ob)
    return ob


def arrays(ob, evaluated=True):
    """(vertices, triangles) of an object in game axes, modifiers applied."""
    if evaluated:
        dg = bpy.context.evaluated_depsgraph_get()
        me = ob.evaluated_get(dg).to_mesh()
    else:
        me = ob.data
    me.calc_loop_triangles()
    v = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get("co", v)
    t = np.empty(len(me.loop_triangles) * 3, np.int64)
    me.loop_triangles.foreach_get("vertices", t)
    v = v.reshape(-1, 3) @ np.array(ob.matrix_world)[:3, :3].T + np.array(ob.matrix_world)[:3, 3]
    return from_b(v), t.reshape(-1, 3)


def decimate(v, f, tris):
    """Quadric collapse to about tris triangles."""
    if len(f) <= tris:
        return v, f
    ob = obj("dec", v, f)
    m = ob.modifiers.new("d", "DECIMATE")
    m.ratio = tris / len(f)
    m.use_collapse_triangulate = True
    r = arrays(ob)
    bpy.data.objects.remove(ob)
    return r


def remesh(v, f, voxel):
    ob = obj("rem", v, f)
    m = ob.modifiers.new("r", "REMESH")
    m.mode = "VOXEL"
    m.voxel_size = voxel
    m.use_smooth_shade = True
    r = arrays(ob)
    bpy.data.objects.remove(ob)
    return r


def material(name, color, rough=0.5, metal=0.0, **kw):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    for k, x in kw.items():
        b.inputs[k.replace("_", " ")].default_value = x
    return m


def light(loc, target, energy, size, color=(1, 1, 1)):
    L = bpy.data.lights.new("l", "AREA")
    L.energy, L.size, L.color = energy, size, color
    o = bpy.data.objects.new("l", L)
    o.location = to_b(loc)
    o.rotation_euler = (mathutils.Vector(to_b(target)) - o.location).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.collection.objects.link(o)
    return o


def camera(loc, target, lens=50, ortho=None):
    c = bpy.data.cameras.new("c")
    c.lens = lens
    if ortho:
        c.type = "ORTHO"
        c.ortho_scale = ortho
    o = bpy.data.objects.new("c", c)
    o.location = to_b(loc)
    o.rotation_euler = (mathutils.Vector(to_b(target)) - o.location).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.collection.objects.link(o)
    bpy.context.scene.camera = o
    return o


def world(color, strength=1.0):
    w = bpy.data.worlds.new("w")
    bpy.context.scene.world = w
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (*color, 1)
    w.node_tree.nodes["Background"].inputs[1].default_value = strength


def render(path, w, h, samples=24, transparent=False, view="AgX"):
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    s.cycles.samples = samples
    s.cycles.use_denoising = True
    try:
        s.cycles.denoiser = "OPENIMAGEDENOISE"
    except TypeError:
        s.cycles.use_denoising = False
    s.render.resolution_x, s.render.resolution_y = w, h
    s.render.film_transparent = transparent
    s.view_settings.view_transform = view
    s.render.filepath = path
    bpy.ops.render.render(write_still=True)


def cloth(v, f, colliders, frames=40, pin=None, shrink=-0.06, mass=0.25, stiff=12.0, bend=0.4,
          friction=8.0, dist=0.006, gravity=1.0, selfcol=False):
    """Drape a cloth mesh over colliders: the settled vertices, in the same order."""
    s = bpy.context.scene
    cols = []
    for cv, cf in colliders:
        c = obj("col", cv, cf)
        c.modifiers.new("c", "COLLISION")
        c.collision.thickness_outer = dist
        c.collision.cloth_friction = friction
        cols.append(c)
    ob = obj("cloth", v, f)
    if pin is not None:
        g = ob.vertex_groups.new(name="pin")
        for i in np.nonzero(pin > 0.01)[0]:
            g.add([int(i)], float(pin[i]), "REPLACE")
    m = ob.modifiers.new("cl", "CLOTH")
    st = m.settings
    st.quality = 7
    st.mass = mass
    st.tension_stiffness = st.compression_stiffness = stiff
    st.shear_stiffness = stiff * 0.4
    st.bending_stiffness = bend
    st.tension_damping = st.compression_damping = 8
    st.air_damping = 2.0
    st.shrink_min = shrink
    st.effector_weights.gravity = gravity
    if pin is not None:
        st.vertex_group_mass = "pin"
        st.pin_stiffness = 2.0
    m.collision_settings.collision_quality = 3
    m.collision_settings.distance_min = dist
    m.collision_settings.use_self_collision = selfcol
    m.collision_settings.self_distance_min = 0.004
    m.point_cache.frame_start, m.point_cache.frame_end = 1, frames
    s.frame_start, s.frame_end = 1, frames
    for i in range(1, frames + 1):
        s.frame_set(i)
    out, tri = arrays(ob)
    for o in cols + [ob]:
        bpy.data.objects.remove(o)
    s.frame_set(1)
    return out, tri
