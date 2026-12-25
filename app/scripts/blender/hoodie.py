"""
The apparel wall's hoodie: an oversized fleece hoodie, cut and hung by script.

  blender --background --python scripts/blender/hoodie.py -- \
      --src <Female_Fitted_Hoodie_Hanging_on_Hanger.obj> --out <hoodie.glb> \
      --normal <3D_Objects/Hoodie_OBJ/hoodie-normal.png> [--cloth <cache.blend>]

The purchased hoodie (3D_Objects/Hoodie_OBJ) is a fitted one in thin cloth.
Only its hanger and its hood are kept; the rest is cut here:

  1. a flat pattern (front and back share it, joined along the seams), with
     dropped shoulders and wide sleeves, is hung on the hanger as heavy cloth.
     The sleeves start in the arc they hang in, down from the shoulder and back
     to the waist, so that the fleece gathers on the inside of the arm; cuffs
     and waistband are held in their round;
  2. the pocket, drawstrings, eyelets, tips and labels are laid on the result;
  3. the folds' own shade is baked into the vertex colours;
  4. ribs, seams, stitches and the grain of the fleece go to a normal map in
     the pattern's space (second UV set; scripts/build-apparel-textures.mjs
     turns it into the texture the store loads).

The first UV set is for the prints: flat across the pattern, the back mirrored
so it reads from behind. The box it spans is printed as PRINT_BOX for
scripts/build-apparel-textures.mjs. Metres, origin where the hook rests on the
peg, front toward -y (+z in glTF). `--cloth` keeps the hung cloth between runs.
"""
import argparse
import math
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import barycentric_transform, delaunay_2d_cdt
from mathutils.kdtree import KDTree

p = argparse.ArgumentParser()
p.add_argument("--src", required=True)
p.add_argument("--out", required=True)
p.add_argument("--normal", required=True)
p.add_argument("--cloth")
p.add_argument("--hanger-width", type=float, default=0.46)
args = p.parse_args(sys.argv[sys.argv.index("--") + 1 :])

# --- The cut, m ---------------------------------------------------------------
CELL = 0.0135  # size of the cloth's triangles: smaller makes thinner-looking folds
NECK = 0.095  # half the neck opening
NECK_FRONT, NECK_BACK = 0.052, 0.03  # how deep it dips
HALF = 0.262  # half the body
ARMPIT = -0.50
RIB, HEM = -0.765, -0.835  # top and bottom of the waistband
SLEEVE, CUFF = 0.535, 0.062  # lengths
WRIST = 0.158  # the sleeve, flat, where it meets the cuff
CUFF_IN = 0.012  # the cuff is narrower by this on each side
ARM = math.radians(36)  # the sleeves' angle in the flat pattern
HANG = math.radians(-4)  # ... and at the cuffs once they hang: back toward the waist
SLACK = -0.004  # how much longer the sleeves are than the way to the cuffs: any more and they buckle
POCKET = [(-0.105, -0.565), (0.105, -0.565), (0.148, -0.672), (0.143, -0.750), (-0.143, -0.750), (-0.148, -0.672)]
FRAMES = 90
BEND, PUFF = 100, 0.9  # the fleece's stiffness, and the air that keeps it from lying flat
FOLD = 0.012  # height of the folds begun in the sleeves
# The print's box on the pattern.
BOX = {"x0": -0.2, "x1": 0.2, "top": -0.16, "bottom": -0.72}
# The normal map's box; the pocket and the hood use its empty top corners.
MAP = {"x0": -0.62, "x1": 0.62, "top": -0.14, "bottom": -0.90}
MAP_WIDTH = 2048
POCKET_AT = (0.462, 0.42)  # added to the pocket's pattern coordinates
PLAIN = {"x0": -0.60, "x1": -0.34, "top": -0.15, "bottom": -0.32}

arm = np.array([math.sin(ARM), -math.cos(ARM)])
across = np.array([-math.cos(ARM), -math.sin(ARM)])
np_rng = np.random.default_rng(3)


def smooth(t):
    t = min(max(t, 0.0), 1.0)
    return t * t * (3 - 2 * t)


def kd(points):
    t = KDTree(len(points))
    for i, c in enumerate(points):
        t.insert(c, i)
    t.balance()
    return t


def line(a, b, bulge=0.0, step=CELL, end=False):
    a, b = np.array(a, float), np.array(b, float)
    n = max(2, round(np.linalg.norm(b - a) / step))
    side = np.array([-(b - a)[1], (b - a)[0]]) / np.linalg.norm(b - a)
    return [tuple(a + (b - a) * t + side * bulge * 4 * t * (1 - t)) for t in np.linspace(0, 1, n, endpoint=False)] + ([tuple(b)] if end else [])


def bvh(*objs):
    bm = bmesh.new()
    for o in objs:
        bm.from_mesh(o.data)
    t = BVHTree.FromBMesh(bm)
    bm.free()
    return t


def neckline(x, dip, top):
    return top - dip * (1 - (min(abs(x), NECK) / NECK) ** 2.2)


# Shoulder of the pattern: just over the hanger (heights read off the wood).
def shoulder_line(wood):
    height = lambda x: max(wood.ray_cast(Vector((s * x, 0, 0.2)), Vector((0, 0, -1)))[0].z for s in (1, -1))
    return [(x, height(min(x, 0.222)) + 0.009) for x in np.linspace(NECK, 0.225, 9)]


def seam_lines(tip):
    """Where the pieces are sewn together, on the right half of the pattern."""
    outer = np.array(tip) + arm * SLEEVE
    return {
        "armhole": line(np.array(tip) - 0.004, (HALF, ARMPIT), -0.016, end=True),
        "cuff": line(outer, outer + across * WRIST, end=True),
    }


def hang():
    """Steps 1: the cloth, hung. Leaves Fleece, Hood, Hanger in the scene."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.wm.obj_import(filepath=args.src, use_split_groups=True)
    sc = bpy.context.scene
    part = {o.name: o for o in sc.objects if o.type == "MESH"}
    for o in part.values():
        o.data.transform(o.matrix_world)
        o.matrix_world = Matrix()
    wood = [v.co for v in part["Hanger_wood"].data.vertices]
    cx, cy = sum(c.x for c in wood) / len(wood), sum(c.y for c in wood) / len(wood)
    yaw = math.atan2(sum((c.x - cx) * (c.y - cy) for c in wood), sum((c.x - cx) ** 2 for c in wood))
    hook = max((v.co for v in part["Hook"].data.vertices), key=lambda c: c.z)
    square = Matrix.Rotation(-yaw, 4, "Z") @ Matrix.Translation(-(hook - Vector((0, 0, 0.35))))
    xs = [(square @ c).x for c in wood]
    square = Matrix.Scale(args.hanger_width / (max(xs) - min(xs)), 4) @ square
    for o in part.values():
        o.data.transform(square)

    wood_tree = bvh(part["Hanger_wood"])
    shoulder = shoulder_line(wood_tree)
    top = shoulder[0][1]
    tip = np.array([HALF, shoulder[-1][1] - 0.022])
    sc["tip"], sc["top"] = [float(c) for c in tip], float(top)
    outer, inner = tip + arm * SLEEVE, tip + arm * SLEEVE + across * WRIST
    outer2, inner2 = outer + across * CUFF_IN + arm * CUFF, inner - across * CUFF_IN + arm * CUFF
    pit, waist, hem = (HALF, ARMPIT), (HALF - 0.004, RIB), (HALF - 0.016, HEM)

    # Outline, clockwise from the neck. s: sewn to the back, o: an opening.
    right = [(q, "s") for q in shoulder[:-1] + line(shoulder[-1], tip) + line(tip, outer, 0.02) + line(outer, outer2) + [tuple(outer2)]]
    right += [(q, "o") for q in line(outer2, inner2)[1:]]
    right += [(q, "s") for q in line(inner2, inner) + line(inner, pit, 0.008) + line(pit, waist) + line(waist, hem) + [hem]]
    outline = right + [(q, "o") for q in line(hem, (-hem[0], HEM))[1:]] + [((-q[0], q[1]), t) for q, t in reversed(right)]
    outline += [((x, neckline(x, NECK_BACK, top)), "o") for x in np.linspace(-NECK, NECK, 17)[1:-1]]
    ring = [tuple(q) for q, _ in outline]
    n = len(ring)
    pts = [Vector(q) for q in ring]
    edges = [(i, (i + 1) % n) for i in range(n)]

    def draw(points, closed=False):
        first = len(pts)
        pts.extend(Vector(q) for q in points)
        edges.extend((first + i, first + i + 1) for i in range(len(points) - 1))
        if closed:
            edges.append((first + len(points) - 1, first))

    for s in (1, -1):
        for seam in seam_lines(tip).values():
            draw([(s * x, z) for x, z in seam[1:-1]])
    draw(line((-waist[0], RIB), (waist[0], RIB))[1:])
    draw([(x, neckline(x, NECK_FRONT, top)) for x in np.linspace(-NECK, NECK, 17)[1:-1]])
    draw(sum((line(POCKET[i], POCKET[(i + 1) % 6]) for i in range(6)), []), closed=True)

    def inside(x, z):
        hit, j = False, n - 1
        for i in range(n):
            (ax, az), (bx, bz) = ring[i], ring[j]
            if (az > z) != (bz > z) and x < (bx - ax) * (z - az) / (bz - az) + ax:
                hit = not hit
            j = i
        return hit

    near = kd([(q[0], q[1], 0) for q in pts])
    for row, z in enumerate(np.arange(-0.95, -0.1, CELL * 0.87)):
        for x in np.arange(-0.7, 0.7, CELL) + (CELL / 2 if row % 2 else 0):
            q = np.array([x, z]) + np_rng.normal(size=2) * CELL * 0.07
            if inside(*q) and near.find((*q, 0))[2] > CELL * 0.6:
                pts.append(Vector(q))
    flat, _, tris, origin, _, _ = delaunay_2d_cdt(pts, edges, [], 1, 1e-6)
    flat = np.array([tuple(v) for v in flat])
    sewn = {i for i, o in enumerate(origin) if any(k < n and outline[k][1] == "s" for k in o)}
    tris = [t for t in tris if len(t) == 3 and inside(*flat[list(t)].mean(0))]
    to_seam = kd([(*flat[i], 0) for i in sewn])

    verts, pattern, side, index = [], [], [], ({}, {})
    for s in (0, 1):
        for i, q in enumerate(flat):
            if s and i in sewn:
                index[1][i] = index[0][i]
                continue
            index[s][i] = len(verts)
            verts.append([q[0], (-1, 1)[s] * min(to_seam.find((*q, 0))[2] * 0.6, 0.038), q[1]])
            pattern.append(q)
            side.append(s)
    faces, of_side = [], []
    for t in tris:
        c = flat[list(t)].mean(0)
        if not (abs(c[0]) < NECK and c[1] > neckline(c[0], NECK_FRONT, top)):
            faces.append([index[0][i] for i in t])
            of_side.append(0)
        faces.append([index[1][i] for i in reversed(t)])
        of_side.append(1)
    verts, pattern = np.array(verts), np.array(pattern)

    # The neck is held where the purchased garment's was, so that its hood fits.
    held = np.zeros(len(verts))
    panel = [bvh(part["Front_Side"]), bvh(part["Back_Side"])]
    for i, (x, z) in enumerate(pattern):
        edge = neckline(x, (NECK_FRONT, NECK_BACK)[side[i]], top)
        t = smooth((z - edge + 0.045) / 0.035) * smooth((NECK + 0.03 - abs(x)) / 0.03)
        if t <= 0 or z < -0.27:
            continue
        toward = (-1, 1)[side[i]]
        hit = panel[side[i]].ray_cast(Vector((x, toward * 0.3, z)), Vector((0, -toward, 0)))[0]
        if hit:
            verts[i][1] += (hit.y - verts[i][1]) * t
            held[i] = t

    me = bpy.data.meshes.new("Fleece")
    me.from_pydata(verts.tolist(), [], faces)
    cloth = bpy.data.objects.new("Fleece", me)
    sc.collection.objects.link(cloth)
    bpy.context.view_layer.objects.active = cloth
    # The pattern goes along as a UV map, so every later step can read it.
    layer = me.uv_layers.new(name="Pattern").data
    for loop in me.loops:
        layer[loop.index].uv = pattern[loop.vertex_index]
    me.attributes.new("side", "INT", "FACE").data.foreach_set("value", of_side)

    # The sleeves start where they hang, in one arc from the shoulder down and
    # back to the waist. The arc is shorter inside than outside, so the fleece
    # gathers on the inside of the arm, as it does in a real sleeve; moved there
    # by the cuffs alone, it breaks at the elbow instead.
    x_abs = np.abs(pattern[:, 0])
    along = (np.stack([x_abs, pattern[:, 1]], 1) - tip) @ arm
    inward = (np.stack([x_abs, pattern[:, 1]], 1) - tip) @ across
    steps = np.linspace(0, SLEEVE + CUFF, 200)
    angle = HANG + (ARM - HANG) * np.clip(1 - steps / SLEEVE, 0, 1) ** 1.15
    pace = np.where(steps < SLEEVE, 1 - SLACK / SLEEVE, 1) * (steps[1] - steps[0])
    arc_x = np.concatenate([[0], np.cumsum(np.sin(angle) * pace)[:-1]]) + tip[0]
    arc_z = np.concatenate([[0], np.cumsum(-np.cos(angle) * pace)[:-1]]) + tip[1]

    def sleeve(i):
        """Where a point of the sleeve lies once the two layers are opened into a round
        tube: along the arm, across it, and in depth. Same girth as the flat pattern."""
        t, w = along[i], inward[i]
        q = min(max(t / SLEEVE, 0), 1)
        c = min(max((t - SLEEVE) / CUFF, 0), 1)
        pit_t, pit_w = (np.array(pit) - tip) @ arm, (np.array(pit) - tip) @ across
        r = min(max((t - pit_t) / (SLEEVE - pit_t), 0), 1)
        lo = -0.08 * q * (1 - q) + CUFF_IN * c
        hi = pit_w + (WRIST - pit_w) * r + 0.032 * r * (1 - r) - CUFF_IN * c
        size = hi - lo
        turn = math.pi * min(max((w - lo) / size, 0), 1)
        drawn = 0.84 if t > SLEEVE - 1e-4 else 1  # the ribs draw the cuff in: the fleece is gathered onto it
        return t, (lo + hi) / 2 - 0.385 * size * drawn * math.cos(turn), (-1, 1)[side[i]] * 0.245 * size * drawn * math.sin(turn), turn

    cloth.shape_key_add(name="Flat")
    key, rest = cloth.shape_key_add(name="Hung"), cloth.shape_key_add(name="Rest")
    for i in np.where(x_abs > HALF)[0]:
        k = smooth((x_abs[i] - HALF) / 0.11)
        t, w, depth, turn = sleeve(i)
        flat_at, sign = np.array([x_abs[i], pattern[i][1]]), math.copysign(1, pattern[i][0])
        # At rest the arm is straight, but round: a flat one would keep a sharp fold down its whole length.
        q = flat_at * (1 - k) + (tip + arm * t + across * w) * k
        rest.data[i].co = (sign * q[0], verts[i][1] * (1 - k) + depth * k, q[1])
        cuff = along[i] > SLEEVE - 1e-4
        # Soft slanting folds are begun on the inside of the arm, where cloth is to
        # spare. Those of the back fall between those of the front.
        if not cuff:
            depth += FOLD * math.sin(turn) * smooth(turn / math.pi) * smooth((SLEEVE - t) / 0.05) * (-1, 1)[side[i]] * math.sin((t - w * 0.55) * 2 * math.pi / 0.115 + (0.6 if sign > 0 else 2.2) + 2.6 * side[i])
        t = max(t, 0)
        bend = np.interp(t, steps, angle)
        q = np.array([np.interp(t, steps, arc_x) - w * math.cos(bend), np.interp(t, steps, arc_z) - w * math.sin(bend)])
        q = flat_at * (1 - k) + q * k
        key.data[i].co = (sign * q[0], 0.006 * k + verts[i][1] * (1 - k) + depth * k, q[1])
        if cuff:
            held[i] = 1
    # The waistband keeps its round, a little higher than the body is long, so
    # that the fleece rests on it.
    for i in np.where((pattern[:, 1] < RIB + 0.002) & (x_abs < HALF))[0]:
        x, z = pattern[i]
        down = (RIB - z) / (RIB - HEM)
        half = HALF - 0.026 - 0.010 * down
        x = x / (HALF - 0.004 - 0.012 * down) * half
        depth = (0.040 - 0.006 * down) * math.sqrt(max(1 - (x / half) ** 2, 0))
        key.data[i].co = (x, 0.012 + (-1, 1)[side[i]] * depth, z + 0.016 - 0.008 * (1 - (x / half) ** 2))
        held[i] = 1
    # The shoulders lie on the hanger from the start and stay there: left to
    # slide, the cloth can slip past the thin wood and bare it.
    rests = [(x, z) for x, z in shoulder if x < 0.215]
    for i in range(len(verts)):
        if NECK - 0.001 <= x_abs[i] < 0.215 and pattern[i][1] > np.interp(x_abs[i], *zip(*rests)) - 0.004:
            held[i] = 1
    key.value = 1

    pins, ribs = cloth.vertex_groups.new(name="Pins"), cloth.vertex_groups.new(name="Ribs")
    for i in range(len(verts)):
        if held[i] > 0:
            pins.add([i], float(held[i]), "REPLACE")
        ribs.add([i], float(pattern[i][1] < RIB + 0.002 and x_abs[i] < HALF), "REPLACE")

    rail = part["Hanger_wood"]
    bpy.context.view_layer.objects.active = rail
    rail.modifiers.new("Collision", "COLLISION")
    rail.collision.thickness_outer = 0.003
    rail.collision.cloth_friction = 20
    bpy.context.view_layer.objects.active = cloth
    sim = cloth.modifiers.new("Cloth", "CLOTH")
    s = sim.settings
    s.quality, s.mass, s.air_damping = 10, 0.35, 3
    s.tension_stiffness = s.compression_stiffness = 20
    s.shear_stiffness = 12
    s.tension_damping = s.compression_damping = 10
    s.bending_model, s.bending_stiffness, s.bending_damping = "ANGULAR", BEND, 2
    s.vertex_group_mass, s.pin_stiffness = "Pins", 10
    s.vertex_group_shrink, s.shrink_min, s.shrink_max = "Ribs", 0, 0.17
    s.rest_shape_key = cloth.data.shape_keys.key_blocks["Rest"]
    s.use_pressure, s.uniform_pressure_force = True, PUFF
    c = sim.collision_settings
    c.use_self_collision, c.self_distance_min, c.distance_min, c.collision_quality = True, 0.005, 0.004, 4
    sim.point_cache.frame_end = sc.frame_end = FRAMES
    for f in range(1, FRAMES + 1):
        sc.frame_set(f)
    hung = bpy.data.meshes.new_from_object(cloth.evaluated_get(bpy.context.evaluated_depsgraph_get()), preserve_all_data_layers=True, depsgraph=bpy.context.evaluated_depsgraph_get())
    # The cloth tugs at what is held: the ribs go back to their even round.
    ribbed = [i for i in range(len(verts)) if along[i] > SLEEVE - 1e-4 and x_abs[i] > HALF or pattern[i][1] < RIB + 0.002 and x_abs[i] < HALF]
    for i in ribbed:
        hung.vertices[i].co = key.data[i].co
    rail.modifiers.clear()
    bpy.data.objects.remove(cloth)
    sc.collection.objects.link(bpy.data.objects.new("Fleece", hung))
    keep = {"Hanger_wood": "Wood", "Hook": "Hook", "Left_Hood": "HoodL", "Right_Hood": "HoodR"}
    for name, o in part.items():
        if name in keep:
            o.name = keep[name]
        else:
            bpy.data.objects.remove(o)


if args.cloth and os.path.exists(args.cloth):
    bpy.ops.wm.open_mainfile(filepath=args.cloth)
else:
    hang()
    if args.cloth:
        bpy.ops.wm.save_as_mainfile(filepath=args.cloth)

# --- 2. Dressing it -------------------------------------------------------------
sc = bpy.context.scene
obj = {o.name: o for o in sc.objects if o.type == "MESH"}
fleece, wood = obj["Fleece"], obj["Wood"]
top, tip = sc["top"], np.array(sc["tip"])
wood_tree, hood_tree = bvh(wood), bvh(obj["HoodL"], obj["HoodR"])


def apply(o, kind, **settings):
    m = o.modifiers.new(kind, kind)
    for k, v in settings.items():
        setattr(m, k, v)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier=m.name)


def off_the_wood(me, gap):
    for v in me.vertices:
        at, normal, _, d = wood_tree.find_nearest(v.co)
        inside = (v.co - at).dot(normal) < 0
        if inside or d < gap:
            v.co = at + (normal if inside or d < 1e-6 else (v.co - at).normalized()) * gap


def ease(me, rounds):
    """Smooths the cloth's relief only: each point moves along its normal, never
    along the cloth, or the prints and seams laid on the pattern would wobble.
    Over the hanger it stays as it hung: thinned there, the wood would come through.
    Where front and back meet the edge is too sharp for a normal to mean anything (it
    comes out scalloped), and no print is near: there the points move freely."""
    n = len(me.vertices)
    a, b = np.array([e.vertices[:] for e in me.edges]).T
    count = np.maximum(np.bincount(a, minlength=n) + np.bincount(b, minlength=n), 1)
    co, normal = np.empty(n * 3), np.empty(n * 3)
    free = np.array([[0.6 * smooth((wood_tree.find_nearest(v.co)[3] - 0.018) / 0.035)] for v in me.vertices])
    sides = [set() for _ in range(n)]
    for f in me.polygons:
        for i in f.vertices:
            sides[i].add(me.attributes["side"].data[f.index].value)
    meet = kd([v.co for v in me.vertices if len(sides[v.index]) == 2])
    for loop, at in zip(me.loops, me.uv_layers["Pattern"].data):
        x, z = abs(at.uv.x), at.uv.y
        if (z < RIB + 0.003 and x < HALF) or (np.array([x, z]) - tip) @ arm > SLEEVE - 0.003:
            free[loop.vertex_index] = 0  # the ribs are even already
    edge = np.array([[1 - smooth((meet.find(v.co)[2] - 0.006) / 0.02)] for v in me.vertices])
    for _ in range(rounds):
        me.vertices.foreach_get("co", co)
        me.vertices.foreach_get("normal", normal)
        at, up = co.reshape(-1, 3), normal.reshape(-1, 3)
        mean = np.stack([(np.bincount(a, at[b, k], n) + np.bincount(b, at[a, k], n)) / count for k in range(3)], 1)
        me.vertices.foreach_set("co", (at + free * (edge * (mean - at) + (1 - edge) * up * ((mean - at) * up).sum(1, keepdims=True))).ravel())
        me.update()


def unpucker(me, reach=0.05):
    """The simulated cloth puckers where front and back meet, but no seam runs along the
    shoulders or the outside of a real sleeve, and the one down the side lies flat: these
    lines are drawn again as even curves, and the cloth beside them goes along."""
    n = len(me.vertices)
    side_of = me.attributes["side"].data
    seen = [set() for _ in range(n)]
    for f in me.polygons:
        for i in f.vertices:
            seen[i].add(side_of[f.index].value)
    flat = np.zeros((n, 2))
    for loop, at in zip(me.loops, me.uv_layers["Pattern"].data):
        flat[loop.vertex_index] = at.uv
    co = np.array([v.co[:] for v in me.vertices])
    t, w = (np.stack([np.abs(flat[:, 0]), flat[:, 1]], 1) - tip) @ arm, (np.stack([np.abs(flat[:, 0]), flat[:, 1]], 1) - tip) @ across
    for s in (1, -1):
        for outer in (True, False):
            met = [i for i in range(n) if len(seen[i]) == 2 and flat[i][0] * s > NECK]
            if outer:
                line = sorted((i for i in met if w[i] < 0.05 and t[i] < SLEEVE + 0.02), key=lambda i: s * flat[i][0])
            else:  # down the side of the body
                line = sorted((i for i in met if s * flat[i][0] < HALF + 0.002 and RIB - 0.002 < flat[i][1] < ARMPIT + 0.001), key=lambda i: -flat[i][1])
            step = np.linalg.norm(np.diff(flat[line], axis=0), axis=1)
            run = np.concatenate([[0], np.cumsum(step)])
            moved = []
            for r0, i in zip(run, line):
                g = np.exp(-0.5 * ((run - r0) / 0.085) ** 2)[:, None]
                rows = np.stack([np.ones_like(run), run - r0, (run - r0) ** 2], 1)
                moved.append(np.linalg.lstsq(rows * g, co[line] * g, rcond=None)[0][0] - co[i])
            moved = np.array(moved) * np.array([[smooth(r0 / 0.03) * smooth((run[-1] - 0.02 - r0) / 0.03)] for r0 in run])
            tree = kd([(*flat[i], 0) for i in line])
            for i in range(n):
                if flat[i][0] * s > NECK:
                    near = tree.find_n((*flat[i], 0), 4)
                    if near[0][2] < reach:
                        pull = np.array([1 / (d + 0.003) for _, _, d in near])[:, None]
                        me.vertices[i].co += Vector((moved[[k for _, k, _ in near]] * pull).sum(0) / pull.sum() * (1 - smooth(near[0][2] / reach)))
    me.update()


def under_the_hood(me):
    """Where the hood crosses the shoulders the cloth lies close on the hanger: any higher, it comes through."""
    for v in me.vertices:
        if v.co.z < -0.22 or abs(v.co.x) < 0.06:
            continue
        at, normal, _, d = wood_tree.find_nearest(v.co)
        w = (1 - smooth((hood_tree.find_nearest(v.co)[3] - 0.006) / 0.012)) * (1 - smooth((d - 0.02) / 0.015))
        if w > 0 and d > 0.0015:
            v.co = v.co.lerp(at + (v.co - at) * (0.0015 / d), w)


def round_shoulders(me, rounds):
    """Thick cloth lies over the hanger without creasing: smoothed there in every
    direction (no print reaches it), and lifted off the wood again each time."""
    beside = [[] for _ in me.vertices]
    for e in me.edges:
        a, b = e.vertices
        beside[a].append(b)
        beside[b].append(a)
    near = {}
    for v in me.vertices:
        x = abs(v.co.x)
        w = (1 - smooth((wood_tree.find_nearest(v.co)[3] - 0.03) / 0.03)) * smooth((x - NECK - 0.005) / 0.025)
        if w > 0:
            near[v.index] = w
    for _ in range(rounds):
        to = {i: sum((me.vertices[k].co for k in beside[i]), Vector()) / len(beside[i]) for i in near}
        for i, c in to.items():
            me.vertices[i].co = me.vertices[i].co.lerp(c, 0.6 * near[i])
        off_the_wood(me, 0.0055)


bm = bmesh.new()
bm.from_mesh(fleece.data)
bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")  # the neck's cut-out
bm.to_mesh(fleece.data)
bm.free()
unpucker(fleece.data)
ease(fleece.data, 4)
off_the_wood(fleece.data, 0.006)
apply(fleece, "SUBSURF", subdivision_type="SIMPLE", levels=1)
ease(fleece.data, 8)
unpucker(fleece.data)
round_shoulders(fleece.data, 14)
under_the_hood(fleece.data)

mats = {n: bpy.data.materials.new(n) for n in ("Front", "Back", "Body", "Cord", "Trim", "Label", "NeckLabel", "HangerWood", "HangerMetal")}


def to_map(x, z):
    return (x - MAP["x0"]) / (MAP["x1"] - MAP["x0"]), (z - MAP["bottom"]) / (MAP["top"] - MAP["bottom"])


def finish(bm, name, slots):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for s in slots:
        me.materials.append(mats[s])
    o = bpy.data.objects.new(name, me)
    sc.collection.objects.link(o)
    return o


# The fleece and its pocket.
bm = bmesh.new()
bm.from_mesh(fleece.data)
bm.normal_update()
pat, side = bm.loops.layers.uv["Pattern"], bm.faces.layers.int["side"]
uv, uv2 = bm.loops.layers.uv.new("Print"), bm.loops.layers.uv.new("Detail")


def in_pocket(x, z):
    hit, j = False, 5
    for i in range(6):
        (ax, az), (bx, bz) = POCKET[i], POCKET[j]
        if (az > z) != (bz > z) and x < (bx - ax) * (z - az) / (bz - az) + ax:
            hit = not hit
        j = i
    return hit




def settled(radius=0.022):
    """Where each point of the print areas lies on the print: its pattern
    coordinates, evened out over the cloth around it. Cloth stretches a little
    here and there as it hangs, and straight lines of a print would show it."""
    out = {}
    for s in (0, 1):
        at = {}
        for f in bm.faces:
            if f[side] == s:
                for l in f.loops:
                    q = l[pat].uv
                    if BOX["x0"] - 0.02 < q.x < BOX["x1"] + 0.02 and BOX["bottom"] - 0.02 < q.y < BOX["top"] + 0.02:
                        at[l.vert] = q.copy()
        points = list(at)
        tree = kd([v.co for v in points])
        for v in points:
            t = v.normal.orthogonal().normalized()
            b = v.normal.cross(t)
            rows, want, w = [], [], []
            for co, i, d in tree.find_range(v.co, radius):
                q = at[points[i]]
                if (q - at[v]).length < radius * 1.6:
                    rows.append((1, (co - v.co).dot(t), (co - v.co).dot(b)))
                    want.append(q)
                    w.append(math.exp(-((d / radius * 1.6) ** 2)))
            if len(rows) > 8:
                w = np.array(w)[:, None]
                fit = np.linalg.lstsq(np.array(rows) * w, np.array(want) * w, rcond=None)[0][0]
                out[v, s] = Vector(fit)
    return out


on_print = settled()
pocket = []
for f in bm.faces:
    q = [l[pat].uv for l in f.loops]
    x, z = sum(c.x for c in q) / len(q), sum(c.y for c in q) / len(q)
    if f[side] == 0 and in_pocket(x, z):
        pocket.append(f)
    # Beyond the prints' box the cloth is plain; both take the same colour.
    boxed = all(BOX["x0"] < c.x < BOX["x1"] and BOX["bottom"] < c.y < BOX["top"] for c in q)
    f.material_index = f[side] if boxed else 2
    for l in f.loops:
        x, z = on_print.get((l.vert, f[side]), l[pat].uv)
        u = (x - BOX["x0"]) / (BOX["x1"] - BOX["x0"])
        l[uv].uv = (1 - u if f[side] else u, (z - BOX["bottom"]) / (BOX["top"] - BOX["bottom"]))
        l[uv2].uv = to_map(*l[pat].uv)

# The openings are turned in, like a folded hem: seen from the edge the cloth is thick.
rim = [e for e in bm.edges if e.is_boundary]
edges = [v.co.copy() for v in {v for e in rim for v in e.verts}]
normal, inward = {}, {}
for e in rim:
    f = e.link_faces[0]
    a, b = e.verts
    into = f.normal.cross(b.co - a.co).normalized()
    if into.dot(f.calc_center_median() - a.co) < 0:
        into.negate()
    for v in e.verts:
        normal[v] = v.normal.copy()
        inward[v] = inward.get(v, Vector()) + into
for depth, lift in ((0.0035, 0.0), (0.0015, 0.008)):
    tree, olds = kd([v.co for v in normal]), list(normal)
    new = bmesh.ops.extrude_edge_only(bm, edges=rim)["geom"]
    rim = [g for g in new if isinstance(g, bmesh.types.BMEdge) and g.is_boundary]
    moved_n, moved_i = {}, {}
    for v in [g for g in new if isinstance(g, bmesh.types.BMVert)]:
        o = olds[tree.find(v.co)[1]]
        moved_n[v], moved_i[v] = normal[o], inward[o]
        v.co += inward[o].normalized() * lift - normal[o] * depth
    normal, inward = moved_n, moved_i
bm.normal_update()

dup = bmesh.ops.duplicate(bm, geom=pocket)["geom"]
patch = [g for g in dup if isinstance(g, bmesh.types.BMFace)]
patch_verts = {v for f in patch for v in f.verts}
rim = [e for e in {e for f in patch for e in f.edges} if len(e.link_faces) == 1]
# Its edge is sewn straight: the little kinks of the cloth under it are taken out.
beside = {}
for e in rim:
    a, b = e.verts
    beside.setdefault(a, []).append(b)
    beside.setdefault(b, []).append(a)
for _ in range(12):
    ease = {}
    for v, (a, b) in beside.items():
        if (a.co - v.co).normalized().dot((b.co - v.co).normalized()) < -0.75:  # not the corners
            ease[v] = v.co.lerp((a.co + b.co) / 2, 0.5)
    for v, c in ease.items():
        v.co = c
edge_tree = kd([v.co.copy() for e in rim for v in e.verts])
edges += [v.co.copy() for e in rim for v in e.verts]
rest = {v: v.normal.copy() for v in patch_verts}
for v in patch_verts:
    # Fuller in the middle than along the stitched edge.
    v.co += rest[v] * (0.0035 + 0.007 * smooth(edge_tree.find(v.co)[2] / 0.05))
for f in patch:
    f.material_index = 2
    for l in f.loops:
        l[uv2].uv = to_map(l[pat].uv.x + POCKET_AT[0], l[pat].uv.y + POCKET_AT[1])
new = bmesh.ops.extrude_edge_only(bm, edges=rim)["geom"]
tree = kd([v.co for v in rest])
olds = list(rest)
for v in [g for g in new if isinstance(g, bmesh.types.BMVert)]:
    v.co -= rest[olds[tree.find(v.co)[1]]] * 0.006
bm.loops.layers.uv.remove(bm.loops.layers.uv["Pattern"])
bmesh.ops.triangulate(bm, faces=bm.faces)
body = finish(bm, "Hoodie", ["Front", "Back", "Body"])
bpy.data.objects.remove(fleece)

# The hood, in plain fleece.
bm = bmesh.new()
for n in ("HoodL", "HoodR"):
    bm.from_mesh(obj[n].data)
    bpy.data.objects.remove(obj[n])
for l in list(bm.loops.layers.uv.values()):
    bm.loops.layers.uv.remove(l)
# The holes its own drawstrings came out of: pinched shut.
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
holes = {v for e in bm.edges if e.is_boundary for v in e.verts}
for _ in range(2):
    holes |= {e.other_vert(v) for v in holes for e in v.link_edges}
for _ in range(40):
    for v, c in {v: sum((e.other_vert(v).co for e in v.link_edges), Vector()) / len(v.link_edges) for v in holes}.items():
        v.co = c
uv, uv2 = bm.loops.layers.uv.new("Print"), bm.loops.layers.uv.new("Detail")
for f in bm.faces:
    f.material_index = 0
    for l in f.loops:
        x, y, z = l.vert.co
        l[uv].uv = (0.5, 0.004)
        l[uv2].uv = to_map(PLAIN["x0"] + 0.13 + x, PLAIN["bottom"] + 0.02 + (z + 0.35) * 0.55 + (y + 0.03) * 0.2)
hood = finish(bm, "Hood", ["Body"])
apply(hood, "SMOOTH", factor=0.5, iterations=2)
cloth_tree = bvh(body, hood)


def on_cloth(x, z, lift):
    hit, normal, _, _ = cloth_tree.ray_cast(Vector((x, -0.4, z)), Vector((0, 1, 0)))
    return (hit + Vector((0, -lift, 0)), normal if normal.y < 0 else -normal) if hit else (None, None)


def tube(bm, path, radii, sides=10):
    rings = []
    for i, c in enumerate(path):
        t = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        a = t.cross(Vector((0, 1, 0))).normalized()
        b = t.cross(a)
        rings.append([bm.verts.new(c + (a * math.cos(k * 2 * math.pi / sides) + b * math.sin(k * 2 * math.pi / sides)) * radii[i]) for k in range(sides)])
    for a, b in zip(rings, rings[1:]):
        for k in range(sides):
            bm.faces.new((a[k], a[(k + 1) % sides], b[(k + 1) % sides], b[k]))
    for r, flip in ((rings[0], False), (rings[-1], True)):
        bm.faces.new(r[::-1] if flip else r)


# Drawstrings out of metal eyelets, bowed out around the chest print, with metal tips.
cords, trim = bmesh.new(), bmesh.new()
for s in (1, -1):
    ctrl = [(0.036, -0.196), (0.054, -0.225), (0.087, -0.275), (0.109, -0.335), (0.114, -0.400)]
    ctrl = [Vector((s * x, z)) for x, z in ctrl]
    path = []
    for i in range(len(ctrl) - 1):
        a, b, c, d = ctrl[max(i - 1, 0)], ctrl[i], ctrl[i + 1], ctrl[min(i + 2, len(ctrl) - 1)]
        for t in np.linspace(0, 1, 12, endpoint=i == len(ctrl) - 2):
            t = float(t)
            path.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t**3))
    laid = [on_cloth(q.x, q.y, 0.0034)[0] for q in path]
    ys = np.array([q.y for q in laid])
    for _ in range(6):  # a cord does not follow every dip of the cloth
        ys[1:-1] = np.minimum(ys[1:-1], (ys[:-2] + ys[2:]) / 2)
    laid = [Vector((q.x, y, q.z)) for q, y in zip(laid, ys)]
    eye, normal = on_cloth(ctrl[0].x, ctrl[0].y, 0.0005)
    normal = (normal + Vector((0, -2, 0))).normalized()  # not tipped over by a crease of the hood
    laid = [eye + Vector((0, 0.004, 0.002))] + laid[1:]
    tube(cords, laid, [0.0031] * len(laid))
    end = (laid[-1] - laid[-2]).normalized()
    tube(trim, [laid[-1] - end * 0.004, laid[-1] - end * 0.0035, laid[-1] + end * 0.019, laid[-1] + end * 0.02], [0.0033, 0.0039, 0.0039, 0.0033])
    # Eyelet: a ring lying on the hood.
    spin = normal.to_track_quat("Z", "Y").to_matrix()
    ring = [[trim.verts.new(eye + spin @ Vector(((0.0062 + 0.0017 * math.cos(b)) * math.cos(a), (0.0062 + 0.0017 * math.cos(b)) * math.sin(a), 0.0017 * math.sin(b)))) for b in np.linspace(0, 2 * math.pi, 7)[:-1]] for a in np.linspace(0, 2 * math.pi, 21)[:-1]]
    for i in range(20):
        for k in range(6):
            trim.faces.new((ring[i][k], ring[(i + 1) % 20][k], ring[(i + 1) % 20][(k + 1) % 6], ring[i][(k + 1) % 6]))


def label(name, x0, x1, z0, z1, lift, nx, nz, flat=False):
    """A woven label laid on the cloth, its image across the whole of it."""
    bm = bmesh.new()
    layer = bm.loops.layers.uv.new("Print")
    grid = [[None] * (nz + 1) for _ in range(nx + 1)]
    for i in range(nx + 1):
        for k in range(nz + 1):
            at = on_cloth(x0 + (x1 - x0) * i / nx, z0 + (z1 - z0) * k / nz, lift)[0]
            grid[i][k] = at
    ys = [q.y for r in grid for q in r if q]
    mid = sorted(ys)[len(ys) // 2]
    if flat:  # stiff enough to bridge the cloth behind it
        mid = min(q.y for q in grid[nx // 2][1:] if q) - 0.0035  # (the lowest row can already be the front)
        grid = [[Vector((q.x, mid, q.z)) if q else None for q in r] for r in grid]
    vs = [[bm.verts.new(q if q and abs(q.y - mid) < 0.012 else Vector((x0 + (x1 - x0) * i / nx, mid, z0 + (z1 - z0) * k / nz))) for k, q in enumerate(r)] for i, r in enumerate(grid)]
    for i in range(nx):
        for k in range(nz):
            f = bm.faces.new((vs[i][k], vs[i + 1][k], vs[i + 1][k + 1], vs[i][k + 1]))
            for l, (a, b) in zip(f.loops, ((i, k), (i + 1, k), (i + 1, k + 1), (i, k + 1))):
                l[layer].uv = (a / nx, b / nz)
    # The label's own thickness.
    rim = [e for e in bm.edges if e.is_boundary]
    for v in [g for g in bmesh.ops.extrude_edge_only(bm, edges=rim)["geom"] if isinstance(g, bmesh.types.BMVert)]:
        v.co.y += lift + 0.001
    return finish(bm, name, [name])


# On the waistband's lower edge, toward the wearer's left side, and at the back of the neck.
hem_at = min((v.co.z for v in body.data.vertices if 0.135 < v.co.x < 0.177 and v.co.y < 0), default=HEM)
tag = label("Label", 0.139, 0.173, hem_at + 0.004, hem_at + 0.032, 0.0016, 6, 6)
nape = neckline(0, NECK_BACK, top)
neck_tag = label("NeckLabel", -0.024, 0.024, nape - 0.017, nape - 0.003, 0.0014, 6, 2, flat=True)

for o in (body, hood):
    o.data.calc_loop_triangles()
    full = o.data.copy()
    keep = {}
    if o is body:  # whole along the hems and the pocket: long triangles there smear the shade
        tree = kd(edges)
        free = o.vertex_groups.new(name="Free")
        free.add([v.index for v in o.data.vertices if tree.find(v.co)[2] > 0.014], 1, "REPLACE")
        keep["vertex_group"] = "Free"
    apply(o, "DECIMATE", **keep, ratio=min(1, {"Hoodie": 38000, "Hood": 7000}[o.name] / len(o.data.loop_triangles)))
    if o is body:
        # The hems and the pocket's edge are folds: rounded off, their dark side would run up the ribs.
        bm = bmesh.new()
        bm.from_mesh(o.data)
        tree = kd(edges)
        for e in bm.edges:
            if len(e.link_faces) == 2 and e.calc_face_angle() > math.radians(50) and all(tree.find(v.co)[2] < 0.004 for v in e.verts):
                e.smooth = False
        bm.to_mesh(o.data)
        bm.free()
        # Thinning the mesh drags the print about: it is read again off the full one.
        for m in (0, 1):
            tris = [f for f in full.polygons if f.material_index == m]
            tree = BVHTree.FromPolygons([v.co for v in full.vertices], [f.vertices[:] for f in tris])
            was, now = full.uv_layers["Print"].data, o.data.uv_layers["Print"].data
            for f in o.data.polygons:
                if f.material_index != m:
                    continue
                for i in f.loop_indices:
                    at, _, k, _ = tree.find_nearest(o.data.vertices[o.data.loops[i].vertex_index].co)
                    a, b, c = (full.vertices[j].co for j in tris[k].vertices)
                    ua, ub, uc = (was[j].uv.to_3d() for j in tris[k].loop_indices)
                    now[i].uv = barycentric_transform(at, a, b, c, ua, ub, uc).to_2d()
        # Plain cloth needs no place on it; kept close, it leaves the print its precision.
        for f in o.data.polygons:
            if f.material_index == 2:
                for i in f.loop_indices:
                    o.data.uv_layers["Print"].data[i].uv = (0.5, 0.004)
bm = bmesh.new()
bm.from_mesh(wood.data)
layer = bm.loops.layers.uv.active
loops = [l for f in bm.faces for l in f.loops]
lo = [min(l[layer].uv[i] for l in loops) for i in (0, 1)]
hi = [max(l[layer].uv[i] for l in loops) for i in (0, 1)]
for l in loops:
    l[layer].uv = [(l[layer].uv[i] - lo[i]) / (hi[i] - lo[i]) for i in (0, 1)]
# Slimmer where the cloth covers it, so that no speck of it comes through.
bm.normal_update()
for v, n in [(v, v.normal.copy()) for v in bm.verts]:
    v.co -= n * 0.0025 * smooth((abs(v.co.x) - 0.12) / 0.03)
bpy.data.objects.remove(wood)
wood = finish(bm, "Hanger", ["HangerWood"])
bm = bmesh.new()
bm.from_mesh(obj["Hook"].data)
bpy.data.objects.remove(obj["Hook"])
hook = finish(bm, "Hook", ["HangerMetal"])
cords, trim = finish(cords, "Cords", ["Cord"]), finish(trim, "Trim", ["Trim"])

# --- 3. The folds' shade ---------------------------------------------------------
everything = bvh(body, hood, cords, tag)
golden = math.pi * (3 - math.sqrt(5))
RAYS = 72
dome = [Vector((math.cos(i * golden) * math.sqrt((i + 0.5) / RAYS), math.sin(i * golden) * math.sqrt((i + 0.5) / RAYS), math.sqrt(1 - (i + 0.5) / RAYS))) for i in range(RAYS)]
REACH = 0.11
for o in (body, hood, cords, tag):
    me = o.data
    shade = []
    for v in me.vertices:
        turn = v.normal.to_track_quat("Z", "Y")
        from_ = v.co + v.normal * 0.0016
        lit = 0.0
        for r in dome:
            d = everything.ray_cast(from_, turn @ r, REACH)[3]
            lit += 1 if d is None else min(d / REACH, 1) ** 0.7
        shade.append(lit / RAYS)
    near = [[] for _ in shade]
    for e in me.edges:
        a, b = e.vertices
        near[a].append(b)
        near[b].append(a)
    for _ in range(2):
        shade = [(s + sum(shade[k] for k in n) / len(n)) / 2 if n else s for s, n in zip(shade, near)]
    layer = me.color_attributes.new("Shade", "BYTE_COLOR", "CORNER")
    me.color_attributes.active_color = layer
    for l in me.loops:
        # From full light in the open to well under a third at the bottom of a fold.
        s = 0.2 + 0.8 * smooth((shade[l.vertex_index] - 0.12) / 0.78)
        layer.data[l.index].color = (s, s, s, 1)

total = 0
for o in (body, hood, cords, trim, tag, neck_tag, wood, hook):
    for f in o.data.polygons:
        f.use_smooth = True
    o.data.calc_loop_triangles()
    total += len(o.data.loop_triangles)
    print(f"{o.name}: {len(o.data.loop_triangles)} tris")
xs, ys, zs = zip(*(v.co for o in (body, hood) for v in o.data.vertices))
print(f"TOTAL {total} tris  x {min(xs):.3f}..{max(xs):.3f}  y {min(ys):.3f}..{max(ys):.3f}  z {min(zs):.3f}..{max(zs):.3f}")
print("PRINT_BOX x0 {x0} x1 {x1} top {top} bottom {bottom}  (m, on the pattern)".format(**BOX))
bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(filepath=args.out, export_format="GLB", use_selection=True, export_yup=True, export_apply=True, export_materials="EXPORT", export_vertex_color="ACTIVE", export_all_vertex_colors=False)

# --- 4. Ribs, seams and grain ------------------------------------------------------
W = MAP_WIDTH
px = W / (MAP["x1"] - MAP["x0"])
Hh = round((MAP["top"] - MAP["bottom"]) * px)
gx = MAP["x0"] + (np.arange(W) + 0.5) / px
gz = MAP["bottom"] + (np.arange(Hh) + 0.5) / px
X, Z = np.meshgrid(gx, gz)


def blur(a, r):
    k = np.exp(-0.5 * (np.arange(-3 * r, 3 * r + 1) / r) ** 2)
    k /= k.sum()
    a = np.apply_along_axis(lambda v: np.convolve(v, k, "same"), 0, a)
    return np.apply_along_axis(lambda v: np.convolve(v, k, "same"), 1, a)


grain = np_rng.normal(size=X.shape)
fine, soft = blur(grain, 1), blur(grain, 5)
height = fine / fine.std() * 0.035e-3 + soft / soft.std() * 0.05e-3
# Ribs: rounded ridges, down the waistband and along the cuffs.
ridge = lambda t: np.abs(np.sin(np.pi * t)) ** 0.7
PITCH = 0.0048
band = (Z < RIB) & (np.abs(X) < HALF)
height = np.where(band, height * 0.4 + ridge(X / PITCH) * 0.75e-3, height)
start = tip + arm * SLEEVE
along = (np.abs(X) - start[0]) * arm[0] + (Z - start[1]) * arm[1]
cross = (np.abs(X) - start[0]) * across[0] + (Z - start[1]) * across[1]
cuffs = (along > 0) & (np.abs(X) > 0.3) & (Z < -0.5)
height = np.where(cuffs, height * 0.4 + ridge(cross / PITCH) * 0.75e-3, height)


def sew(points, rows, seam=True):
    """A seam along a line: a groove, and rows of stitches at these distances from it."""
    pts = np.array(points)
    walked = 0.0
    for a, b in zip(pts, pts[1:]):
        size = np.linalg.norm(b - a)
        if size < 1e-6:
            continue
        t, n = (b - a) / size, np.array([-(b - a)[1], (b - a)[0]]) / size
        lo, hi = np.minimum(a, b) - 0.012, np.maximum(a, b) + 0.012
        i0, i1 = np.searchsorted(gx, (lo[0], hi[0]))
        k0, k1 = np.searchsorted(gz, (lo[1], hi[1]))
        x, z = X[k0:k1, i0:i1] - a[0], Z[k0:k1, i0:i1] - a[1]
        u, v = x * t[0] + z * t[1], x * n[0] + z * n[1]
        on = (u >= 0) & (u < size)
        add = np.zeros_like(u)
        if seam:
            add -= np.exp(-((v / 0.0011) ** 2)) * 1.0e-3
        for r in rows:
            row = np.exp(-(((v - r) / 0.0007) ** 2))
            stitch = np.clip(np.sin(2 * np.pi * (u + walked) / 0.0034) * 2 + 0.8, 0, 1)
            # The thread pulls the fleece down and lies on top of it.
            add += -np.exp(-(((v - r) / 0.0016) ** 2)) * 0.35e-3 + row * stitch * 0.6e-3
        height[k0:k1, i0:i1] += np.where(on, add, 0)
        walked += size


for s in (1, -1):
    lines = seam_lines(tip)
    flip = lambda L: [(s * x, z) for x, z in L]
    sew(flip(lines["armhole"]), (-0.0045 * s, 0.0045 * s))
    sew(flip(lines["cuff"]), (0.004 * -s, 0.0075 * -s))
sew([(-HALF, RIB), (HALF, RIB)], (0.004, 0.0075))
P = [(x + POCKET_AT[0], z + POCKET_AT[1]) for x, z in POCKET]
sew(P + P[:1], (-0.004, -0.009), seam=False)
dz, dx = np.gradient(height, 1 / px)
STRENGTH = 1.0
nrm = np.stack([-dx * STRENGTH, -dz * STRENGTH, np.ones_like(dx)], -1)
nrm /= np.linalg.norm(nrm, axis=-1, keepdims=True)
img = bpy.data.images.new("normal", W, Hh, alpha=False)
img.colorspace_settings.name = "Non-Color"
rgba = np.ones((Hh, W, 4), "f")
rgba[..., :3] = nrm * 0.5 + 0.5
img.pixels.foreach_set(rgba.ravel())
img.filepath_raw, img.file_format = args.normal, "PNG"
img.save()
print(f"NORMAL {W} x {Hh}")
