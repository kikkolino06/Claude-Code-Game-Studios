# PROTOTYPE - NOT FOR PRODUCTION
# Question: Is a match more fun when what a player can do depends on where their head is looking?
# Date: 2026-12-27
"""Texel helpers shared by the builders."""
import bpy
import numpy as np
from scipy import ndimage
import bl


def raster(uv, size, depth=None):
    """Per texel: triangle index (or -1) and barycentric weights. With a depth per corner the
    larger one wins where triangles share a texel."""
    tri = -np.ones((size, size), np.int32)
    zb = np.full((size, size), -1e9, np.float32)
    bary = np.zeros((size, size, 3), np.float32)
    P = uv * size - .5
    lo, hi = np.floor(P.min(1)).astype(int), np.ceil(P.max(1)).astype(int)
    for t in range(len(uv)):
        x0, y0 = np.maximum(lo[t], 0)
        x1, y1 = np.minimum(hi[t], size - 1)
        if x1 < x0 or y1 < y0:
            continue
        a, b, c = P[t]
        den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(den) < 1e-9:
            continue
        X, Y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
        w0 = ((b[1] - c[1]) * (X - c[0]) + (c[0] - b[0]) * (Y - c[1])) / den
        w1 = ((c[1] - a[1]) * (X - c[0]) + (a[0] - c[0]) * (Y - c[1])) / den
        w2 = 1 - w0 - w1
        m = (w0 >= -.02) & (w1 >= -.02) & (w2 >= -.02)
        if depth is not None:
            z = w0 * depth[t, 0] + w1 * depth[t, 1] + w2 * depth[t, 2]
            m &= z > zb[Y, X]
            zb[Y[m], X[m]] = z[m]
        tri[Y[m], X[m]] = t
        bary[Y[m], X[m]] = np.stack([w0[m], w1[m], w2[m]], -1)
    return tri, bary


def pad(img, mask):
    """Fill empty texels from the nearest filled one."""
    i = ndimage.distance_transform_edt(~mask, return_distances=False, return_indices=True)
    return img[i[0], i[1]]


def bake_ao(v, f, uv, size, samples):
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    s.cycles.samples = samples
    s.cycles.use_denoising = False
    ob = bl.obj("ao", v, f)
    lay = ob.data.uv_layers.new(name="uv")
    lay.data.foreach_set("uv", uv.reshape(-1))
    img = bpy.data.images.new("ao", size, size, alpha=True)
    img.colorspace_settings.name = "Non-Color"
    m = bpy.data.materials.new("ao")
    m.use_nodes = True
    nd = m.node_tree.nodes.new("ShaderNodeTexImage")
    nd.image = img
    m.node_tree.nodes.active = nd
    ob.data.materials.append(m)
    if bpy.context.scene.world is None:
        bl.world((1, 1, 1))
    bpy.context.scene.world.light_settings.distance = .06
    s.render.bake.use_selected_to_active = False
    s.render.bake.margin = 4
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.bake(type="AO")
    a = np.array(img.pixels[:], np.float32).reshape(size, size, 4)[:, :, 0]
    bpy.data.images.remove(img)
    bpy.data.objects.remove(ob)
    return a
