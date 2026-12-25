"""
Purchased garments on hangers (3D_Objects/Hoodie_OBJ, TShirt_OBJ) -> GLBs
for the apparel wall.

  blender --background --python scripts/blender/garment_obj.py -- \
      --kind hoodie|tee --src <.obj> --out <kind.glb> --ratio 0.5|0.6

(0.5 for the hoodie, 0.6 for the tee.)

The site's tee is made here. Its hoodie no longer is: scripts/blender/hoodie.py
cuts and hangs a heavier one, and takes only the hood and hanger of that source.

Each OBJ is one garment on a wooden hanger, in centimetres, split in groups.
This script:

  * welds the cloth groups into one mesh and names the materials the scene
    expects (Front, Back, Body, Cord, HangerWood, HangerMetal). The hoodie
    comes with its panels as groups; the tee is one piece, so its front and
    back are told apart by which way each face looks;
  * squares the garment to the wall (the sources hang turned on their rod),
    scales it so every hanger is the same size, and puts the origin where
    the hook rests on the peg (front toward +Z in glTF);
  * decimates the cloth;
  * presses the cloth flat where the prints go (PRESS below): the sources
    hang with deep folds, and a print laid over them looks warped from
    every angle but one. Only the depth of the folds is taken out, under
    the print and fading out around it; the rest of the garment keeps its
    drape;
  * replaces the cloth's atlas UVs (its maps are plain fabric and a knit
    grain) with a planar set on the front and back for the prints: u across
    the garment, v up to the top of the panel, the back mirrored so it
    reads from behind. The box that set spans is printed as PRINT_BOX for
    scripts/build-apparel-textures.mjs;
  * stretches the hanger's UVs over the part of the atlas the wood uses, so
    the wood can take a small crop of the diffuse map (printed as WOOD);
"""
import argparse
import math
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.kdtree import KDTree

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

# Where the cloth is pressed flat, per side: half the width (about the hook)
# and how far down from the top of the panel it starts and ends, m. A little
# larger than the largest print (scripts/build-apparel-textures.mjs PRINTS).
PRESS = {
    "tee": {"Front": (0.16, 0.13, 0.50), "Back": (0.17, 0.08, 0.46)},
    "hoodie": {"Front": (0.11, 0.21, 0.32), "Back": (0.14, 0.16, 0.47)},
}[args.kind]
# The pressing fades out over this distance around the area, m.
PRESS_FADE = 0.07
# ... but across the garment it has to be gone before the cloth turns the
# corner to the sides and the sleeves: moved there, it crumples (tee).
PRESS_FADE_ACROSS = {"tee": 0.035, "hoodie": 0.07}[args.kind]
# The hoodie's panels are separate pieces that only meet at their seams. The
# cloth stays put within SEAM_CLEAR of one and fades in over SEAM_FADE: a
# panel pressed at its edge leaves the sleeve behind and the seam gapes.
SEAM_TOUCH = 0.008
SEAM_CLEAR = 0.008
SEAM_FADE = 0.04
# Folds of front and back can touch in the middle; seams are further out, m.
SEAM_FROM = 0.1
PRESS_ROUNDS = 2500
SPREAD_ROUNDS = 60
# The cloth within this distance of the hanger is left as it hangs, m.
HANGER_CLEAR = 0.012
HANGER_FADE = 0.03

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

# Where the panels meet each other and the sleeves (the hood and the pocket
# only lie on them), found before the pieces become one mesh.
seams = []
if panel:
    panels = [o for o in cloth_parts if kind_of[o.name][0] in ("Front", "Back")]
    sewn = [*panels, *(o for o in cloth_parts if "Sleeve" in o.name)]
    for o in panels:
        others = [v.co for q in sewn if q is not o for v in q.data.vertices]
        tree = KDTree(len(others))
        for i, c in enumerate(others):
            tree.insert(c, i)
        tree.balance()
        seams += [v.co.copy() for v in o.data.vertices if abs(v.co.x) > SEAM_FROM and tree.find(v.co)[2] < SEAM_TOUCH]
    print(f"SEAMS {len(seams)} points")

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
    # One piece, and a double one (an outer and an inner shell): the faces
    # that look along the depth axis are dealt out by which layer of cloth
    # they are in, the one hanging in front of the hanger or the one behind;
    # the sides stay plain.
    for name in ("Front", "Back"):
        mats.setdefault(name, bpy.data.materials.new(name))
        cloth.data.materials.append(mats[name])
    fi, bi = cloth.data.materials.find("Front"), cloth.data.materials.find("Back")
    # In the print areas every face counts, however steep the fold it is on:
    # one left out would be a plain streak across the print.
    half = max(a[0] for a in PRESS.values()) + PRESS_FADE
    high = box["top"] - min(a[1] for a in PRESS.values()) + PRESS_FADE
    low = box["top"] - max(a[2] for a in PRESS.values()) - PRESS_FADE

    def in_print(f):
        c = f.calc_center_median()
        return abs(c.x) < half and low < c.z < high

    flat = [f for f in bm.faces if abs(f.normal.y) > 0.3 or in_print(f)]
    depth = np.array([f.calc_center_median().y for f in flat])
    between = (np.percentile(depth, 10) + np.percentile(depth, 90)) / 2
    for f, d in zip(flat, depth):
        f.material_index = fi if d < between else bi
bm.to_mesh(cloth.data)
bm.free()

# Thinned out before the print is laid out: decimating afterwards would drag
# the print's UVs about with every collapsed edge.
if args.ratio < 1:
    mod = cloth.modifiers.new("Decimate", "DECIMATE")
    mod.ratio = args.ratio
    bpy.context.view_layer.objects.active = cloth
    bpy.ops.object.modifier_apply(modifier=mod.name)

bm = bmesh.new()
bm.from_mesh(cloth.data)
bm.normal_update()
fi, bi = cloth.data.materials.find("Front"), cloth.data.materials.find("Back")

# Press the print areas flat: relax the depth (y) of each vertex toward the
# average of its neighbours, by how far inside the area it is, until the
# folds are gone.
bm.verts.ensure_lookup_table()
n = len(bm.verts)
co = np.array([v.co[:] for v in bm.verts])
weight = np.zeros(n)
side = np.zeros(n, dtype=int)
for f in bm.faces:
    area = PRESS.get("Front" if f.material_index == fi else "Back" if f.material_index == bi else "")
    if not area:
        continue
    for v in f.verts:
        side[v.index] = 1 if f.material_index == fi else 2
    half, z0, z1 = area
    for v in f.verts:
        dx = max(abs(v.co.x) - half, 0)
        dz = max(v.co.z - (box["top"] - z0), (box["top"] - z1) - v.co.z, 0)
        t = min(math.hypot(dx / PRESS_FADE_ACROSS, dz / PRESS_FADE), 1)
        weight[v.index] = max(weight[v.index], 1 - t * t * (3 - 2 * t))
inside = weight > 0
# Not where the cloth lies on the hanger: flattened there, the wood would
# come through the shoulders.
wood_tree = KDTree(len(hanger.data.vertices))
for i, v in enumerate(hanger.data.vertices):
    wood_tree.insert(v.co, i)
wood_tree.balance()
for v in bm.verts:
    if weight[v.index] > 0:
        t = min(max((wood_tree.find(v.co)[2] - HANGER_CLEAR) / HANGER_FADE, 0), 1)
        weight[v.index] *= t * t * (3 - 2 * t)
if seams:
    seam_tree = KDTree(len(seams))
    for i, c in enumerate(seams):
        seam_tree.insert(c, i)
    seam_tree.balance()
    for v in bm.verts:
        if weight[v.index] > 0:
            t = min(max((seam_tree.find(v.co)[2] - SEAM_CLEAR) / SEAM_FADE, 0), 1)
            weight[v.index] *= t * t * (3 - 2 * t)
ei = np.array([e.verts[0].index for e in bm.edges])
ej = np.array([e.verts[1].index for e in bm.edges])
count = np.maximum(np.bincount(ei, minlength=n) + np.bincount(ej, minlength=n), 1)
y = co[:, 1].copy()
for _ in range(PRESS_ROUNDS):
    mean = (np.bincount(ei, weights=y[ej], minlength=n) + np.bincount(ej, weights=y[ei], minlength=n)) / count
    y += weight * 0.6 * (mean - y)
# A fold that hung over itself is still doubled up once its depth is gone, and
# shows as a dark nick: spread the cloth evenly in its plane too. Only well
# inside the area: pulled down from the shoulders, it would bare the hanger.
well = np.clip(weight * 2 - 1, 0, 1)
flat = co[:, [0, 2]].copy()
for _ in range(SPREAD_ROUNDS):
    for k in (0, 1):
        mean = (np.bincount(ei, weights=flat[ej, k], minlength=n) + np.bincount(ej, weights=flat[ei, k], minlength=n)) / count
        flat[:, k] += well * 0.6 * (mean - flat[:, k])
# Relaxed all the way, front and back would meet in the middle. Each side is
# set back as a flat plateau, fading out with the weight, at the depth its
# outermost folds hung at: nothing from the other side can poke through it.
for which, outer in ((1, 10), (2, 90)):
    w = weight * (side == which)
    if w.sum() > 0:
        hung = np.percentile(co[w > 0.5, 1], outer)
        print(f"SIDE {which}: plateau at {hung:.4f} (relaxed to {np.average(y, weights=w):.4f}), {int((w > 0).sum())} verts")
        y += w * (hung - np.average(y, weights=w))
moved = y - co[:, 1]
print(f"PRESS {int((weight > 0).sum())} verts, up to {abs(moved).max() * 100:.1f} cm")
# Loose pieces lying on the cloth (the hoodie's drawstrings) go with it.
cloth_tree = KDTree(n)
for v in bm.verts:
    if weight[v.index] > 0:
        cloth_tree.insert(v.co, v.index)
cloth_tree.balance()
ci = cloth.data.materials.find("Cord")
riders = {v for f in bm.faces if f.material_index == ci for v in f.verts} if ci >= 0 else set()
ride = {}
for v in riders:
    _, index, dist = cloth_tree.find(v.co)
    ride[v] = moved[index] if dist < 0.04 else 0.0
for v in bm.verts:
    v.co.y += ride[v] if v in ride else moved[v.index]
    v.co.x, v.co.z = flat[v.index]
bm.normal_update()

# Only the cloth of the print areas, seen from outside, takes the print:
# laid straight through the garment it would also land on whatever else
# hangs in line with it (a sleeve, the inner shell).
BLANK = (0.5, 0.004)
bm.faces.ensure_lookup_table()
printed = {
    f.index
    for f in bm.faces
    if f.material_index in (fi, bi)
    # (the hoodie's panels are a single shell: both of its faces are the print's)
    and (panel is not None or (f.normal.y < 0) == (f.material_index == fi))
    and all(inside[v.index] for v in f.verts)
}
prints = bm.loops.layers.uv.new("Print")
for f in bm.faces:
    for loop in f.loops:
        c = loop.vert.co
        u = (c.x - box["x0"]) / (box["x1"] - box["x0"])
        v = (c.z - box["bottom"]) / (box["top"] - box["bottom"])
        if f.material_index == bi:
            u = 1 - u  # read from behind
        loop[prints].uv = (u, v) if f.index in printed else BLANK
for layer in [l for l in bm.loops.layers.uv.values() if l != prints]:
    bm.loops.layers.uv.remove(layer)
bm.to_mesh(cloth.data)
bm.free()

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
