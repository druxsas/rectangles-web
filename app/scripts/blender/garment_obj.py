"""
Purchased garments on hangers (3D_Objects/Hoodie_OBJ, TShirt_OBJ) -> GLBs
for the apparel wall.

  blender --background --python scripts/blender/garment_obj.py -- \
      --kind hoodie|tee --src <.obj> --out <kind.glb> [--ratio 0.3]

Each OBJ is one garment on a wooden hanger, in centimetres, split in groups.
This script:

  * welds the cloth groups into one mesh and names the materials the scene
    expects (Front, Back, Body, Cord, HangerWood, HangerMetal). The hoodie
    comes with its panels as groups; the tee is one piece, so its front and
    back are told apart by which way each face looks;
  * squares the garment to the wall (the sources hang turned on their rod),
    scales it so every hanger is the same size, and puts the origin where
    the hook rests on the peg (front toward +Z in glTF);
  * replaces the cloth's atlas UVs (its maps are plain fabric and a knit
    grain) with a planar set on the front and back for the prints: u across
    the garment, v up to the top of the panel, the back mirrored so it
    reads from behind. The box that set spans is printed as PRINT_BOX for
    scripts/build-apparel-textures.mjs;
  * stretches the hanger's UVs over the part of the atlas the wood uses, so
    the wood can take a small crop of the diffuse map (printed as WOOD);
  * decimates the cloth.
"""
import argparse
import math
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

p = argparse.ArgumentParser()
p.add_argument("--kind", choices=["hoodie", "tee"], required=True)
p.add_argument("--src", required=True)
p.add_argument("--out", required=True)
p.add_argument("--ratio", type=float, default=0.3)
p.add_argument("--hanger-width", type=float, default=0.46, help="every hanger is scaled to this width, m")
args = p.parse_args(sys.argv[sys.argv.index("--") + 1 :])

KINDS = {
    # group -> material; anything unnamed is "Body"
    "hoodie": {
        "groups": {"Front_Side": "Front", "Back_Side": "Back", "Ties_low": "Cord", "Hanger_wood": "HangerWood", "Hook": "HangerMetal"},
        "drop": [],
        "panel": "Front_Side",
    },
    "tee": {
        "groups": {"Hanger_Metal_Element": "HangerMetal", "Hanger": "HangerWood", "T_Shirt": "Body"},
        "drop": ["Tag"],
        "panel": None,  # one piece: split by facing
    },
}
K = KINDS[args.kind]

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.wm.obj_import(filepath=args.src, use_split_groups=True)


def group_of(o):
    # Longest name first: "Hanger_Metal_Element" also contains "Hanger".
    return next((g for g in sorted([*K["groups"], *K["drop"]], key=len, reverse=True) if g in o.name), None)


for o in [o for o in bpy.context.scene.objects if o.type == "MESH" and group_of(o) in K["drop"]]:
    bpy.data.objects.remove(o)
parts = [o for o in bpy.context.scene.objects if o.type == "MESH"]

mats = {}
kind_of = {}
for o in parts:
    name = K["groups"].get(group_of(o), "Body")
    kind_of[o.name] = (name, group_of(o))
    mats.setdefault(name, bpy.data.materials.new(name))
    o.data.materials.clear()
    o.data.materials.append(mats[name])
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    o.select_set(False)

# Square to the wall: the wood's long axis becomes x. Origin: where the hook
# rests on the peg, under the top of its arc.
wood_co = [v.co for o in parts if kind_of[o.name][0] == "HangerWood" for v in o.data.vertices]
cx, cy = sum(c.x for c in wood_co) / len(wood_co), sum(c.y for c in wood_co) / len(wood_co)
yaw = math.atan2(sum((c.x - cx) * (c.y - cy) for c in wood_co), sum((c.x - cx) ** 2 for c in wood_co))
hv = [v.co for o in parts if kind_of[o.name][0] == "HangerMetal" for v in o.data.vertices]
top = max(hv, key=lambda c: c.z)
wire = 0.35  # cm, the hook's wire
origin = Vector((top.x, top.y, top.z - wire))
square = Matrix.Rotation(-yaw, 4, "Z") @ Matrix.Translation(-origin)
for o in parts:
    o.data.transform(square)
wx = [v.co.x for o in parts if kind_of[o.name][0] == "HangerWood" for v in o.data.vertices]
scale = args.hanger_width / (max(wx) - min(wx))
for o in parts:
    o.data.transform(Matrix.Scale(scale, 4))
print(f"YAW {math.degrees(yaw):.1f} deg  SCALE {scale:.5f}")


def join(objs, name):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    obj.name = obj.data.name = name
    return obj


panel = next((o for o in parts if K["panel"] and kind_of[o.name][1] == K["panel"]), None)
cloth_parts = [o for o in parts if not kind_of[o.name][0].startswith("Hanger")]
hanger_parts = [o for o in parts if kind_of[o.name][0].startswith("Hanger")]
box_src = panel or cloth_parts[0]
bx = [v.co.x for v in box_src.data.vertices]
bz = [v.co.z for v in box_src.data.vertices]
box = {"x0": min(bx), "x1": max(bx), "top": max(bz), "bottom": min(bz)}

cloth = join(cloth_parts, args.kind.capitalize())
hanger = join(hanger_parts, "Hanger")

# Hanger UVs: the wood's part of the atlas, stretched to the whole square.
uv = hanger.data.uv_layers.active.data
wood = hanger.data.materials.find("HangerWood")
loops = [l for poly in hanger.data.polygons if poly.material_index == wood for l in poly.loop_indices]
u0, u1 = min(uv[l].uv.x for l in loops), max(uv[l].uv.x for l in loops)
v0, v1 = min(uv[l].uv.y for l in loops), max(uv[l].uv.y for l in loops)
for l in range(len(uv)):
    uv[l].uv = ((uv[l].uv.x - u0) / (u1 - u0), (uv[l].uv.y - v0) / (v1 - v0))
# Image rows run down from the top, Blender's v up from the bottom.
print(f"WOOD left {u0:.4f} right {u1:.4f} top {1 - v1:.4f} bottom {1 - v0:.4f}  (fractions of the atlas)")

bm = bmesh.new()
bm.from_mesh(cloth.data)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
bm.normal_update()
if panel is None:
    # One piece: faces looking out of the front take "Front", out of the
    # back "Back"; the sides stay plain.
    for name in ("Front", "Back"):
        mats.setdefault(name, bpy.data.materials.new(name))
        cloth.data.materials.append(mats[name])
    fi, bi = cloth.data.materials.find("Front"), cloth.data.materials.find("Back")
    for f in bm.faces:
        if abs(f.normal.y) > 0.3:
            f.material_index = fi if f.normal.y < 0 else bi
fi, bi = cloth.data.materials.find("Front"), cloth.data.materials.find("Back")
prints = bm.loops.layers.uv.new("Print")
for f in bm.faces:
    for loop in f.loops:
        c = loop.vert.co
        u = (c.x - box["x0"]) / (box["x1"] - box["x0"])
        v = (c.z - box["bottom"]) / (box["top"] - box["bottom"])
        if f.material_index == bi:
            u = 1 - u  # read from behind
        loop[prints].uv = (u, v) if f.material_index in (fi, bi) else (0.5, 0.004)
for layer in [l for l in bm.loops.layers.uv.values() if l != prints]:
    bm.loops.layers.uv.remove(layer)
bm.to_mesh(cloth.data)
bm.free()

if args.ratio < 1:
    mod = cloth.modifiers.new("Decimate", "DECIMATE")
    mod.ratio = args.ratio
    bpy.context.view_layer.objects.active = cloth
    bpy.ops.object.modifier_apply(modifier=mod.name)

for o in (cloth, hanger):
    for poly in o.data.polygons:
        poly.use_smooth = True
    o.data.calc_loop_triangles()
    lo = [min(v.co[i] for v in o.data.vertices) for i in range(3)]
    hi = [max(v.co[i] for v in o.data.vertices) for i in range(3)]
    print(f"{o.name}: {len(o.data.loop_triangles)} tris  x {lo[0]:.3f}..{hi[0]:.3f}  depth (- is front) {lo[1]:.3f}..{hi[1]:.3f}  z {lo[2]:.3f}..{hi[2]:.3f}")
print("PRINT_BOX x0 {x0:.4f} x1 {x1:.4f} top {top:.4f} bottom {bottom:.4f}  (m, from the hook)".format(**box))

bpy.ops.object.select_all(action="DESELECT")
cloth.select_set(True)
hanger.select_set(True)
bpy.ops.export_scene.gltf(filepath=args.out, export_format="GLB", use_selection=True, export_yup=True, export_apply=True, export_materials="EXPORT")
