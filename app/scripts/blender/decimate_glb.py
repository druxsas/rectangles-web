"""
Collapse-decimate every mesh in a GLB (robust for foliage and kit-bashed
models where meshoptimizer's conservative simplifier can't collapse
open borders). Vertices at the same place are welded first: a model whose
triangles are all loose (the plants) would lose whole triangles instead of
having them merged, and end up full of holes. Parts with fewer triangles than
--keep-under are left exactly as they come, with their own normals: round, plain
things (the plants' pots) turn into faceted, blotchy ones long before they
weigh anything. Used as a pre-pass for scripts/optimize-models.mjs.

Usage:
  Blender --background --python app/scripts/blender/decimate_glb.py -- \
    --in assets-src/models/plants_hq.glb --out assets-src/models/plants_hq.lod.glb --ratio 0.08 --keep-under 4000
"""

import argparse
import sys

import bmesh
import bpy


def cli():
    argv = sys.argv[sys.argv.index("--") + 1:]
    p = argparse.ArgumentParser()
    p.add_argument("--in", dest="src", required=True)
    p.add_argument("--out", required=True)
    p.add_argument("--ratio", type=float, required=True)
    p.add_argument("--keep-under", type=int, default=0)
    return p.parse_args(argv)


def weld(o):
    """Merge coincident vertices and shade smooth except across sharp edges."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    size = max(max(v.co[i] for v in bm.verts) - min(v.co[i] for v in bm.verts) for i in range(3))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=size * 1e-5)
    bm.to_mesh(o.data)
    bm.free()
    if o.data.has_custom_normals:
        bpy.context.view_layer.objects.active = o
        bpy.ops.mesh.customdata_custom_splitnormals_clear()
    o.data.shade_smooth()
    o.data.set_sharp_from_angle(angle=0.7)


def main():
    a = cli()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=a.src)
    before = after = 0
    for o in [o for o in bpy.context.scene.objects if o.type == "MESH"]:
        tris = sum(len(p.vertices) - 2 for p in o.data.polygons)
        before += tris
        if tris < a.keep_under:
            after += tris
            continue
        weld(o)
        mod = o.modifiers.new("decimate", "DECIMATE")
        mod.decimate_type = "COLLAPSE"
        mod.ratio = a.ratio
        mod.use_collapse_triangulate = True
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.modifier_apply(modifier=mod.name)
        after += sum(len(p.vertices) - 2 for p in o.data.polygons)
    bpy.ops.export_scene.gltf(filepath=a.out, export_format="GLB", export_yup=True, export_apply=True)
    print(f"✓ decimated {before} → {after} tris → {a.out}")


main()
