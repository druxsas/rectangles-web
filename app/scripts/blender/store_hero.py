"""The picture beside the online store's headline, shot as a product photo:
one camera, one set of lamps, and every thing at its real size.

    Blender -b --factory-startup -P scripts/blender/store_hero.py -- SET OUT [--shape wide|near|tall|cartridge|complete] [--width 2800] [--samples 300]

SET is the folder scripts/store-hero.sh fills with the textures; that script
runs everything, from the photos to public/shop/hero*.webp.
The last two shapes are photos of one product each, in the same room (scripts/store-shots.sh).
Metres. x to the right, z up; the wall is y = 0 and the room is toward -y.
"""

import json
import math
import os
import sys

import bpy
from mathutils import Euler, Matrix, Vector

argv = sys.argv[sys.argv.index("--") + 1 :]
SET, OUT = argv[0], argv[1]
SHAPE = argv[argv.index("--shape") + 1] if "--shape" in argv else "mid"
opt = lambda name, default: int(argv[argv.index(name) + 1]) if name in argv else default
APP = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")
ART = os.path.join(APP, "public", "textures")
BOARD = os.path.join(APP, "..", "3D_Objects", "Skateboard_OBJ", "skateboard.obj")

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
rad = math.radians
TURN = 78 - 180  # the complete, from upright: its words climb a little to the right


# ---- Materials ---------------------------------------------------------------------

def image(path, data=False):
    im = bpy.data.images.load(os.path.abspath(path), check_existing=True)
    if data:
        im.colorspace_settings.name = "Non-Color"
    return im


def hexa(h):
    c = [int(h[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c) + (1,)


class Mat:
    def __init__(self, name, color="#808080", rough=0.6, metal=0.0, coat=0.0, **more):
        self.m = bpy.data.materials.new(name)
        self.m.use_nodes = True
        self.t = self.m.node_tree
        self.b = next(n for n in self.t.nodes if n.type == "BSDF_PRINCIPLED")
        self.b.inputs["Base Color"].default_value = hexa(color)
        self.b.inputs["Roughness"].default_value = rough
        self.b.inputs["Metallic"].default_value = metal
        self.b.inputs["Coat Weight"].default_value = coat
        for k, v in more.items():
            self.b.inputs[k.replace("_", " ")].default_value = v

    def node(self, kind, **set_):
        n = self.t.nodes.new(kind)
        for k, v in set_.items():
            setattr(n, k, v)
        return n

    def link(self, a, b):
        self.t.links.new(a, b)

    def picture(self, path, data=False, scale=None, coords="UV"):
        n = self.node("ShaderNodeTexImage", image=image(path, data), interpolation="Cubic", extension="REPEAT")
        if scale or coords != "UV":
            c = self.node("ShaderNodeTexCoord")
            s = self.node("ShaderNodeMapping")
            s.inputs["Scale"].default_value = scale or (1, 1, 1)
            self.link(c.outputs[coords], s.inputs["Vector"])
            self.link(s.outputs[0], n.inputs["Vector"])
        return n

    def bump(self, source, strength, distance):
        n = self.node("ShaderNodeBump")
        n.inputs["Strength"].default_value = strength
        n.inputs["Distance"].default_value = distance
        self.link(source, n.inputs["Height"])
        self.link(n.outputs[0], self.b.inputs["Normal"])
        return n

    def noise(self, scale, detail=6, coords="Object", stretch=(1, 1, 1)):
        c = self.node("ShaderNodeTexCoord")
        s = self.node("ShaderNodeMapping")
        s.inputs["Scale"].default_value = stretch
        n = self.node("ShaderNodeTexNoise")
        n.inputs["Scale"].default_value = scale
        n.inputs["Detail"].default_value = detail
        self.link(c.outputs[coords], s.inputs["Vector"])
        self.link(s.outputs[0], n.inputs["Vector"])
        return n.outputs[0]


def printed(name, path, rough=0.62, paper=0.05, **more):
    """Something printed: its art, and the grain of what it is printed on."""
    m = Mat(name, rough=rough, **more)
    m.link(m.picture(path).outputs[0], m.b.inputs["Base Color"])
    m.bump(m.noise(900, 3), paper, 0.0002)
    return m.m


def concrete(name, size, dark, contrast, relief=1.0, warm=0.22):
    m = Mat(name, rough=0.85, Specular_IOR_Level=0.35)
    k = (1 / size,) * 3
    d = m.picture(os.path.join(SET, "concrete_floor_02-Diffuse.jpg"), scale=k)
    hs = m.node("ShaderNodeHueSaturation")
    hs.inputs["Saturation"].default_value = warm
    hs.inputs["Value"].default_value = dark
    g = m.node("ShaderNodeGamma")
    g.inputs[1].default_value = contrast
    m.link(d.outputs[0], g.inputs[0])
    m.link(g.outputs[0], hs.inputs["Color"])
    # Old stains, broader than the photo's own grain.
    stain = m.node("ShaderNodeMapRange")
    stain.inputs[1].default_value, stain.inputs[2].default_value = 0.36, 0.66
    stain.inputs[3].default_value, stain.inputs[4].default_value = 0.62, 1.3
    m.link(m.noise(3.4, 9), stain.inputs[0])
    mul = m.node("ShaderNodeVectorMath", operation="SCALE")
    m.link(hs.outputs[0], mul.inputs[0])
    m.link(stain.outputs[0], mul.inputs["Scale"])
    m.link(mul.outputs[0], m.b.inputs["Base Color"])
    n = m.node("ShaderNodeNormalMap")
    n.inputs[0].default_value = relief
    m.link(m.picture(os.path.join(SET, "concrete_floor_02-nor_gl.jpg"), True, scale=k).outputs[0], n.inputs[1])
    m.link(n.outputs[0], m.b.inputs["Normal"])
    m.link(m.picture(os.path.join(SET, "concrete_floor_02-Rough.jpg"), True, scale=k).outputs[0], m.b.inputs["Roughness"])
    return m.m


# ---- Shapes ------------------------------------------------------------------------

def add(name, verts, faces, mat, uvs=None, parent=None, smooth=False):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    if uvs:
        layer = me.uv_layers.new(name="UVMap")
        for i, uv in enumerate(uvs):
            layer.data[i].uv = uv
    me.materials.append(mat)
    if smooth:
        me.shade_smooth()
    me.update()
    o = bpy.data.objects.new(name, me)
    scene.collection.objects.link(o)
    o.parent = parent
    return o


def group(name, at=(0, 0, 0), turn=(0, 0, 0), parent=None):
    o = bpy.data.objects.new(name, None)
    scene.collection.objects.link(o)
    o.location, o.rotation_euler, o.parent = at, Euler([rad(a) for a in turn]), parent
    return o


def sheet(name, w, h, mat, at=(0, 0, 0), turn=(90, 0, 0), parent=None):
    """A flat picture, upright and facing the camera unless turned."""
    o = add(name, [(-w / 2, -h / 2, 0), (w / 2, -h / 2, 0), (w / 2, h / 2, 0), (-w / 2, h / 2, 0)], [(0, 1, 2, 3)], mat, [(0, 0), (1, 0), (1, 1), (0, 1)], parent)
    o.location, o.rotation_euler = at, Euler([rad(a) for a in turn])
    return o


def box(name, size, mat, at=(0, 0, 0), turn=(0, 0, 0), round_=0.0008, parent=None, steps=3):
    x, y, z = (s / 2 for s in size)
    v = [(-x, -y, -z), (x, -y, -z), (x, y, -z), (-x, y, -z), (-x, -y, z), (x, -y, z), (x, y, z), (-x, y, z)]
    o = add(name, v, [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], mat, None, parent)
    o.location, o.rotation_euler = at, Euler([rad(a) for a in turn])
    if round_:
        b = o.modifiers.new("round", "BEVEL")
        b.width, b.segments, b.limit_method = round_, steps, "NONE"
        o.data.shade_smooth()
        o.modifiers.new("even", "WEIGHTED_NORMAL")
    return o


def rod(name, r, h, mat, at=(0, 0, 0), turn=(0, 0, 0), parent=None, sides=48, round_=0.0):
    ring = [(r * math.cos(2 * math.pi * i / sides), r * math.sin(2 * math.pi * i / sides)) for i in range(sides)]
    v = [(x, y, -h / 2) for x, y in ring] + [(x, y, h / 2) for x, y in ring]
    f = [tuple(range(sides - 1, -1, -1)), tuple(range(sides, sides * 2))] + [(i, (i + 1) % sides, sides + (i + 1) % sides, sides + i) for i in range(sides)]
    o = add(name, v, f, mat, None, parent)
    o.location, o.rotation_euler = at, Euler([rad(a) for a in turn])
    if round_:
        b = o.modifiers.new("round", "BEVEL")
        b.width, b.segments, b.limit_method, b.angle_limit = round_, 3, "ANGLE", rad(50)
    o.data.shade_smooth()
    o.modifiers.new("even", "WEIGHTED_NORMAL")
    return o


# ---- The things --------------------------------------------------------------------

def deck(at, lean, roll, name, whole=False):
    """8.25 x 32 in, from the shop's own model: only the board, or `whole`, with its trucks and wheels."""
    bpy.ops.wm.obj_import(filepath=BOARD, forward_axis="Y", up_axis="Z")
    o = bpy.context.object
    me = o.data
    names = [m.name.split(".")[0] for m in me.materials]  # a second board gets ".001"
    keep = list(range(len(names))) if whole else [names.index(n) for n in ("Grip", "Deck_Bottom", "Deck_Side")]
    import bmesh

    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index not in keep], context="FACES")
    uv = bm.loops.layers.uv.active
    for f in bm.faces:
        f.smooth = True
        if f.material_index == names.index("Deck_Bottom"):
            for l in f.loops:  # the art, flat over the bottom: the nose is its top
                l[uv].uv = (0.5 + l.vert.co.x / 0.2032, 0.5 + l.vert.co.z / 0.8128)
    bm.to_mesh(me)
    bm.free()
    art = Mat("deck art", rough=0.58 if whole else 0.5, coat=0.03 if whole else 0.12, Coat_Roughness=0.3, Specular_IOR_Level=0.32 if whole else 0.5)
    art.link(art.picture(os.path.join(SET, f"deck-{name}.png")).outputs[0], art.b.inputs["Base Color"])
    art.bump(art.noise(60, 8, stretch=(1, 1, 0.06)), 0.018, 0.0004)
    ply = Mat("plies", rough=0.6)
    wave = ply.node("ShaderNodeTexCoord")
    sep = ply.node("ShaderNodeSeparateXYZ")
    ply.link(wave.outputs["Object"], sep.inputs[0])
    grain = ply.noise(120, 6, stretch=(1, 1, 0.08))
    ramp = ply.node("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color, ramp.color_ramp.elements[1].color = hexa("#a9793f"), hexa("#e0bd86")
    ply.link(grain, ramp.inputs[0])
    ply.link(ramp.outputs[0], ply.b.inputs["Base Color"])
    for n, m in (("Deck_Bottom", art.m), ("Deck_Side", ply.m), ("Grip", Mat("grip", "#0c0c0d", 0.95).m)):
        me.materials[names.index(n)] = m
    if whole:
        for n, m in WHOLE.items():
            me.materials[names.index(n)] = m
    # In the file: length along z, bottom toward -y. That is how it leans.
    o.matrix_world = Matrix.Translation(at) @ Matrix.Rotation(rad(roll), 4, "Y") @ Matrix.Rotation(rad(-lean), 4, "X") @ Matrix.Translation((0, 0, 0.4069))
    # Touching the ground and the wall, not through them.
    seen = [o.matrix_world @ v.co for v in me.vertices]
    o.matrix_world = Matrix.Translation((0, -0.001 - max(v.y for v in seen), -min(v.z for v in seen))) @ o.matrix_world
    for sx in () if whole else (-0.0215, 0.0215):
        for z in (-0.2347, -0.1788, 0.1788, 0.2347):
            r = rod("hole", 0.0026, 0.012, HOLE, (sx, 0.0125, z), (90, 0, 0), o, 20)
            r.location.y = 0.0135
    return o


def sleeve(volume, at, turn, parent=None):
    g = group(f"sleeve {volume}", at, turn, parent)
    face = printed(f"sleeve {volume}", os.path.join(SET, f"sleeve-{volume}.png"), 0.5, 0.08, coat=0.12, Coat_Roughness=0.35)
    box("board", (0.315, 0.0032, 0.315), CARD, (0, 0, 0.1575), round_=0.0007, parent=g)
    sheet("cover", 0.3142, 0.3142, face, (0, -0.00166, 0.1575), parent=g)
    return g


def record(at, turn, parent=None):
    """A 12-inch record facing the camera, its middle at `at`."""
    g = group("record", at, turn, parent)
    m = Mat("vinyl", "#0a0a0b", 0.24, Specular_IOR_Level=0.6, Anisotropic=0.75)
    tan = m.node("ShaderNodeTangent", direction_type="RADIAL", axis="Z")
    m.link(tan.outputs[0], m.b.inputs["Tangent"])
    c = m.node("ShaderNodeTexCoord")
    ln = m.node("ShaderNodeVectorMath", operation="LENGTH")
    m.link(c.outputs["Object"], ln.inputs[0])
    ramp = m.node("ShaderNodeMapRange")  # the gaps between songs
    n = m.node("ShaderNodeTexNoise", noise_dimensions="1D")
    n.inputs["Scale"].default_value = 420
    m.link(ln.outputs["Value"], n.inputs["W"])
    m.link(n.outputs[0], ramp.inputs[0])
    ramp.inputs[3].default_value, ramp.inputs[4].default_value = 0.2, 0.36
    m.link(ramp.outputs[0], m.b.inputs["Roughness"])
    m.bump(n.outputs[0], 0.12, 0.0003)
    rod("vinyl", 0.151, 0.0019, m.m, (0, 0, 0), (90, 0, 0), g, 256, 0.0006)
    label = printed("label", os.path.join(ART, "music", "label-02.webp"), 0.6, 0.05)
    k = 96
    ring = [(0.05 * math.cos(2 * math.pi * i / k), 0.05 * math.sin(2 * math.pi * i / k), 0) for i in range(k)]
    o = add("label", ring, [tuple(range(k))], label, [(0.5 + x * 10, 0.5 + y * 10) for x, y, _ in ring], g)
    o.location, o.rotation_euler = (0, -0.0011, 0), (rad(90), 0, 0)
    rod("hole", 0.0036, 0.0004, HOLE, (0, -0.0012, 0), (90, 0, 0), g, 32)
    return g


def crate(at, yaw):
    """The shop's record crate, 46 x 36 x 27 cm, with records in it."""
    W, D, H, FOOT, RAIL, POST = 0.46, 0.36, 0.27, 0.012, 0.032, 0.02
    g = group("crate", at, (0, 0, yaw))
    steel = Mat("brushed steel", "#8a8886", 0.36, 0.85)
    steel.bump(steel.noise(260, 4, stretch=(0.04, 1, 1)), 0.1, 0.0004)
    bolt = Mat("bolt", "#8a8a8a", 0.3, 1.0).m
    mid = FOOT + H / 2

    def panel(name):
        m = Mat(name, "#787674", 0.4, 0.82)
        m.bump(m.noise(260, 4, stretch=(0.04, 1, 1)), 0.08, 0.0004)
        m.link(m.picture(os.path.join(SET, name + ".png"), True).outputs[0], m.b.inputs["Alpha"])
        return m.m

    front, side = panel("perf-front"), panel("perf-side")
    for s in (-1, 1):
        for deep in (0, 0.0007, 0.0014):  # sheet steel, with a thickness in its holes
            sheet("panel", W - POST * 2, H - RAIL * 2, front, (0, s * (D / 2 - 0.004 - deep), mid), parent=g)
            sheet("panel", D - POST * 2, H - RAIL * 2, side, (s * (W / 2 - 0.004 - deep), 0, mid), (90, 0, 90), g)
        for t in (-1, 1):
            box("post", (POST, POST, H), steel.m, (s * (W - POST) / 2, t * (D - POST) / 2, mid), round_=0.0014, parent=g)
            rod("foot", 0.013, FOOT, RUBBER, (s * (W / 2 - 0.03), t * (D / 2 - 0.03), FOOT / 2), parent=g)
        for z in (FOOT + RAIL / 2, FOOT + H - RAIL / 2):
            box("rail", (W - POST * 2, 0.006, RAIL), steel.m, (0, s * (D - 0.006) / 2, z), round_=0.0011, parent=g)
            box("rail", (0.006, D - POST * 2, RAIL), steel.m, (s * (W - 0.006) / 2, 0, z), round_=0.0011, parent=g)
            rod("bolt", 0.0044, 0.004, bolt, (s * (W - POST) / 2, -D / 2 - 0.001, z), (90, 0, 0), g, 24, 0.001)
            for t in (-1, 1):
                rod("bolt", 0.0044, 0.004, bolt, (s * (W / 2 + 0.001), t * (D - POST) / 2, z), (0, 90, 0), g, 24, 0.001)
    box("floor", (W - 0.01, D - 0.01, 0.004), steel.m, (0, 0, FOOT + 0.004), parent=g)
    box("plate", (0.15, 0.004, 0.052), Mat("ivory plate", "#e2dccd", 0.4).m, (0, -D / 2 - 0.002, mid - 0.005), round_=0.0012, parent=g)
    sheet("mark", 0.128, 0.128 * LOGO, logo("framed-black"), (0, -D / 2 - 0.0042, mid - 0.005), parent=g)
    for s in (-1, 1):
        for t in (-1, 1):
            rod("rivet", 0.0028, 0.003, bolt, (s * 0.0695, -D / 2 - 0.0042, mid - 0.005 + t * 0.0205), (90, 0, 0), g, 20, 0.0008)
    box("tab", (0.012, 0.002, 0.022), Mat("cobalt", "#165dfa", 0.6).m, (W / 2 - POST - 0.012, -D / 2 - 0.0012, FOOT + RAIL + 0.012), round_=0.0004, parent=g)
    # Records, front to back, leaning on each other.
    # The first ones tipped forward, as when somebody is looking through them.
    order = ["01", "back-02", "01", "02", "01", "02", "01", "back-01", "02", "01", "02", "back-02", "01", "02"]
    for i, v in enumerate(order):
        x = 0.02 * math.sin(i * 2.4) - 0.008
        up = FOOT + 0.007 + max(0, math.sin(i * 3.1)) * 0.004
        if i < 3:
            y, lean = -D / 2 + 0.062 + i * 0.008, 13.5 - i * 1.2
        else:
            y, lean = -D / 2 + 0.118 + (i - 3) * 0.0135, -8 - (0 if 4 <= i <= 8 else 1.2 * math.sin(i * 1.7))
        if i == 7:
            up += 0.055
        sleeve(v, (x, y, up), (lean, 0.5 * math.sin(i * 5.3), 0.8 * math.sin(i * 3.7)), g)
        if i == 5:
            record((x + 0.012, y + 0.0045 + 0.0302, up + 0.215), (lean, 0, 0), g)
    return g


def truck(at, yaw):
    """One of the shop's own trucks (scenes/store/truck.ts), standing on its plate."""
    g = group("truck", at, (0, 0, yaw))
    for part in json.load(open(os.path.join(SET, "truck.json"))):
        p, n = part["pos"], part["nor"]
        v = [(p[i], -p[i + 2], p[i + 1]) for i in range(0, len(p), 3)]
        o = add(part["n"], v, [(i, i + 1, i + 2) for i in range(0, len(v), 3)], TRUCK[part["n"]], [tuple(part["uv"][i : i + 2]) for i in range(0, len(part["uv"]), 2)] if part["uv"] else None, g, True)
        o.data.normals_split_custom_set([(n[i], -n[i + 2], n[i + 1]) for i in range(0, len(n), 3)])
        if part["n"] == "Truck_Print":
            o.visible_shadow = False
    return g


def keyboard(at, yaw, tilt):
    """The Beige Box keycaps on their board: 36.5 x 13.9 cm."""
    U = 0.01905
    g = group("keyboard", at, (tilt, 0, yaw))
    w, d = 18.25 * U + 0.018, 6.25 * U + 0.02
    case = Mat("case", "#1d1b1a", 0.5)
    case.bump(case.noise(1500, 2), 0.12, 0.0002)
    box("case", (w, d, 0.022), case.m, (0, 0, 0.011), round_=0.003, parent=g, steps=5)
    sheet("mark", 0.046, 0.046 * LOGO, logo("framed-white"), (w / 2 - 0.034, -d / 2 - 0.0002, 0.0112), parent=g)
    caps = []
    for k, tone in enumerate(("#e4dccb", "#a9a8a2", "#1b3fd0")):
        m = Mat(f"cap {k}", tone, 0.46)
        l = m.picture(os.path.join(SET, "legends.png"), True)
        mix = m.node("ShaderNodeMix", data_type="RGBA")
        mix.inputs[6].default_value, mix.inputs[7].default_value = hexa(tone), hexa("#161616")
        m.link(l.outputs[0], mix.inputs[0])
        m.link(mix.outputs[2], m.b.inputs["Base Color"])
        m.bump(m.noise(2600, 2), 0.1, 0.0001)
        caps.append(m.m)
    for x, y, span, tone in json.load(open(os.path.join(SET, "keys.json"))):
        row = round(y)
        n, b, t = 9, (span * U - 0.0009) / 2, (span * U - 0.0062) / 2
        db, dt, h = (U - 0.0009) / 2, (U - 0.0066) / 2, 0.0092 + (0.0012 if row == 0 else 0.0004 * abs(row - 3))
        verts, faces, uvs = [], [], []
        cx, cy = (x + span / 2 - 9.125) * U, (3.125 - y - 0.5) * U

        def loop(hx, hy, r, z, back=0.0):
            for sx, sy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
                for i in range(n):
                    a = rad(a0 + 90 * i / (n - 1))
                    verts.append((sx * (hx - r) + r * math.cos(a), sy * (hy - r) + r * math.sin(a) + back, z))

        loop(b, db, 0.0012, 0)
        loop(b - 0.0003, db - 0.0003, 0.0014, 0.0016, 0.0001)
        loop(t + 0.0008, dt + 0.0008, 0.0026, h - 0.0011, 0.0008)
        loop(t + 0.0003, dt + 0.0003, 0.0026, h - 0.0003, 0.0009)
        loop(t - 0.0004, dt - 0.0004, 0.0024, h, 0.0009)
        for q in range(1, 7):  # the dish
            s = 1 - q / 6.5
            loop((t - 0.0004) * s, (dt - 0.0004) * s, 0.0024 * s, h - 0.0009 * (1 - s * s), 0.0009)
        c = n * 4
        rings = len(verts) // c
        for j in range(rings - 1):
            faces += [(j * c + i, j * c + (i + 1) % c, (j + 1) * c + (i + 1) % c, (j + 1) * c + i) for i in range(c)]
        faces.append(tuple((rings - 1) * c + i for i in range(c)))
        for f in faces:
            uvs += [(0.5 + (cx + verts[i][0]) / (18.25 * U), 0.5 + (cy + verts[i][1]) / (6.25 * U)) for i in f]
        o = add("cap", verts, faces, caps[tone], uvs, g, True)
        o.location = (cx, cy, 0.0225)
    return g


def cartridge(at, turn, close=False):
    """12.9 x 8.8 x 2 cm."""
    g = group("cartridge", at, turn)
    p = Mat("grey plastic", "#7d7a77" if close else "#8d8c8b", 0.52 if close else 0.5)
    # Up close, the fine leather of moulded plastic shows.
    p.bump(p.noise(1500, 4) if close else p.noise(1900, 2), 0.42 if close else 0.16, 0.0003 if close else 0.0002)
    box("body", (0.094, 0.02, 0.088), p.m, (0, 0, 0.044), round_=0.0022, parent=g, steps=4)
    for s in (-1, 1):
        for i in range(5):
            box("wing", (0.0185, 0.0165, 0.0158), p.m, (s * 0.0555, 0.0008, 0.0082 + i * 0.0165), round_=0.0009, parent=g)
        box("core", (0.018, 0.0145, 0.08), p.m, (s * 0.0545, 0.0008, 0.0415), round_=0.0004, parent=g)
        rod("screw", 0.0021, 0.0006, HOLE, (s * 0.0572, -0.0076, 0.0062), (90, 0, 0), g, 24)
        if close:
            # Down in its hole: the head, with the six notches only the maker's key fits.
            rod("head", 0.00155, 0.0006, WORN, (s * 0.0572, -0.0078, 0.0062), (90, 0, 0), g, 32, 0.0002)
            rod("socket", 0.00075, 0.0002, HOLE, (s * 0.0572, -0.00816, 0.0062), (90, 0, 0), g, 24)
            for i in range(6):
                a = math.pi * i / 3
                rod("notch", 0.0003, 0.0002, HOLE, (s * 0.0572 + 0.0008 * math.cos(a), -0.00816, 0.0062 + 0.0008 * math.sin(a)), (90, 0, 0), g, 12)
    box("bed", (0.0826, 0.0008, 0.0596), Mat("edge", "#4e4d4c", 0.5).m, (0, -0.01002, 0.0525), round_=0.0003, parent=g)
    if close:
        # Its own photo: the lip around the face, and the label with its corners.
        for x, z, w, h in ((0, 0.0868, 0.094, 0.0018), (-0.0461, 0.044, 0.0018, 0.084), (0.0461, 0.044, 0.0018, 0.084)):
            box("lip", (w, 0.0012, h), p.m, (x, -0.0101, z), round_=0.0005, parent=g)
        face = Mat("label close", rough=0.42, coat=0.2)
        art = face.picture(os.path.join(SET, "cart-label-close.png"))
        face.link(art.outputs[0], face.b.inputs["Base Color"])
        face.link(art.outputs["Alpha"], face.b.inputs["Alpha"])
        face.bump(face.noise(900, 3), 0.05, 0.0002)
        sheet("label", 0.0812, 0.0582, face.m, (0, -0.0106, 0.0525), parent=g)
        return g
    sheet("label", 0.0812, 0.0582, printed("label cart", os.path.join(SET, "cart-label.png"), 0.42, 0.04, coat=0.2), (0, -0.0106, 0.0525), parent=g)
    return g


def tape(at, turn):
    """The Night Shift cassette in its case, as in its photo: 10 x 10.9 x 1.95 cm."""
    g = group("tape", at, turn)
    w, h, d = 0.1, 0.109, 0.0195
    clear = Mat("clear", "#ffffff", 0.03, Transmission_Weight=1.0, IOR=1.46).m
    inside = Mat("inside", "#16161a", 0.5).m
    box("card", (w - 0.003, d - 0.0045, h - 0.003), inside, (0, 0, h / 2), round_=0.0004, parent=g)
    front = printed("tape front", os.path.join(SET, "tape-front.png"), 0.35, 0, coat=1.0, Coat_Roughness=0.03)
    spine = printed("tape spine", os.path.join(SET, "tape-spine.png"), 0.35, 0, coat=1.0, Coat_Roughness=0.03)
    sheet("front", w, h, front, (0, -d / 2 + 0.0004, h / 2), parent=g)
    sheet("spine", d, h, spine, (-w / 2 + 0.0004, 0, h / 2), (90, 0, -90), g)
    for z in (0.0008, h - 0.0008):
        box("edge", (w + 0.0006, d + 0.0006, 0.0016), clear, (0, 0, z), round_=0.0004, parent=g)
    for s in (-1, 1):
        box("edge", (0.0012, d + 0.0006, h), clear, (s * (w / 2 - 0.0002), 0, h / 2), round_=0.0004, parent=g)
    return g


LOGO = 0.0


def logo(name):
    global LOGO
    im = image(os.path.join(APP, "public", "logo", name + ".png"))
    m = Mat(name, "#17191b" if "black" in name else "#e9e4d6", 0.55)
    t = m.picture(os.path.join(APP, "public", "logo", name + ".png"))
    m.link(t.outputs["Alpha"], m.b.inputs["Alpha"])
    return m.m


_l = image(os.path.join(APP, "public", "logo", "framed-black.png"))
LOGO = _l.size[1] / _l.size[0]
HOLE = Mat("hole", "#020202", 1.0, Specular_IOR_Level=0).m
RUBBER = Mat("rubber", "#0b0b0c", 0.7).m
CARD = Mat("card", "#cfc7b6", 0.85).m
CAST = Mat("cast aluminium", "#c4c3c0", 0.34, 1.0)
CAST.bump(CAST.noise(420, 5), 0.10, 0.0006)
INK = Mat("ink", "#17191b", 0.6)
INK.link(INK.picture(os.path.join(SET, "ink.png")).outputs["Alpha"], INK.b.inputs["Alpha"])
TRUCK = {"Truck_Cast": CAST.m, "Truck_Rubber": Mat("bushing", "#131314", 0.45).m, "Truck_Steel": Mat("black steel", "#2a2a2c", 0.3, 1.0).m, "Truck_Print": INK.m}


WORN = Mat("worn steel", "#8a8781", 0.36, 1.0).m
URETHANE = Mat("urethane", "#e9dfc6", 0.42, Subsurface_Weight=0.25, Subsurface_Scale=0.004)
URETHANE.b.inputs["Subsurface Radius"].default_value = (1.0, 0.75, 0.45)
URETHANE.bump(URETHANE.noise(700, 4), 0.05, 0.0003)
STEEL = Mat("steel", "#b9b8b5", 0.28, 1.0).m
WHOLE = {"Trucks": CAST.m, "bolts": STEEL, "Bearings1": STEEL, "Bearings2": Mat("shield", "#1b1b1d", 0.4).m, "Wheels": URETHANE.m}


def complete():
    """The whole board on its long edge, leaning back on the wall, as in the shop's picture of it."""
    o = deck((0, 0, 0), 0, 0, "complete", True)
    o.matrix_world = Matrix.Rotation(rad(-16), 4, "X") @ Matrix.Rotation(rad(TURN), 4, "Y")
    bpy.context.view_layer.update()
    seen = [o.matrix_world @ v.co for v in o.data.vertices]
    middle = (max(v.x for v in seen) + min(v.x for v in seen)) / 2
    o.matrix_world = Matrix.Translation((-middle, -0.001 - max(v.y for v in seen), -min(v.z for v in seen))) @ o.matrix_world


# ---- The set -----------------------------------------------------------------------

def room(fine=1.0):
    """`fine`: how much closer the concrete's grain is, for a camera that comes closer."""
    s = 6.0
    wall = add("wall", [(-s / 2, 0, -0.02), (s / 2, 0, -0.02), (s / 2, 0, 3), (-s / 2, 0, 3)], [(0, 1, 2, 3)], concrete("wall", 2.6 / fine, 0.15, 0.68, 0.5), [(0.4, 0.3), (0.4 + s, 0.3), (0.4 + s, 3.3), (0.4, 3.3)])
    floor = add("floor", [(-s / 2, -4, 0), (s / 2, -4, 0), (s / 2, 0.02, 0), (-s / 2, 0.02, 0)], [(0, 1, 2, 3)], concrete("ground", 1.5 / fine, 0.34, 1.15, 0.8), [(0, 0), (s, 0), (s, 4), (0, 4)])
    return wall, floor


def lamp(name, at, to, size, watts, color):
    l = bpy.data.lights.new(name, "AREA")
    l.shape, l.size, l.size_y, l.energy, l.color = "RECTANGLE", size[0], size[1], watts, color
    o = bpy.data.objects.new(name, l)
    scene.collection.objects.link(o)
    o.location = at
    o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
    return o


ALONE = SHAPE in ("cartridge", "complete")
if SHAPE == "cartridge":
    room(3.4)
    cartridge((0, -0.075, 0.0002), (-4, 0, 0), True)
elif SHAPE == "complete":
    room(1.5)
    complete()
else:
    room()
    # The same things at the same sizes for each shape of picture: only how far
    # apart they stand changes, and the narrow ones do without the second deck.
    k = {"wide": 1.2, "mid": 1.0, "near": 1.14, "tall": 1.0}[SHAPE]
    AT = {"deck": -0.765, "deck 2": -0.532, "sleeve": -0.31, "poster": 0.15, "crate": 0.53, "keyboard": 0.01, "truck": -0.585, "truck 2": -0.395}
    if SHAPE in ("near", "tall"):
        AT = {"deck": -0.505, "sleeve": -0.27, "poster": 0.03, "crate": 0.335, "keyboard": -0.112, "truck": -0.475, "truck 2": -0.365}
    AT = {name: x * k for name, x in AT.items()}
    if SHAPE == "wide":
        AT["crate"] += 0.035
    deck((AT["deck"], -0.175, 0), 12.5, 1.8, "02-classic-outline")
    if "deck 2" in AT:
        deck((AT["deck 2"], -0.15, 0), 11.5, 1.2, "09-editorial-type")
    sheet("poster", 0.5, 0.7, printed("poster", os.path.join(SET, "poster.png"), 0.6, 0.06), (AT["poster"], -0.0016, 0.437), (90, 0.5, 0))
    sleeve("02", (AT["sleeve"], -0.215, 0.001), (-10, 0, 3))
    record((AT["sleeve"] + 0.125, -0.176, 0.153), (-10, 0, 3))
    crate((AT["crate"], -0.262, 0), -11)
    keyboard((AT["keyboard"], -0.41 if SHAPE == "tall" else -0.365, 0.0095), 5, 8)
    truck((AT["truck"], -0.36, 0), 14)
    truck((AT["truck 2"], -0.285 if SHAPE == "tall" else -0.33, 0), -24)
    cartridge((AT["crate"] - 0.195, -0.462, 0.0005), (-13, 0, -9))
    tape((AT["crate"] - 0.062, -0.485, 0.0005), (-11, 0, 9))

if SHAPE == "cartridge":
    # The same room closer: the lamps come in with the camera, the main one further to the side.
    lamp("key", (-0.62, -0.42, 0.50), (0.0, -0.08, 0.05), (0.30, 0.24), 12, (1.0, 0.95, 0.89))
    lamp("fill", (0.6, -0.7, 0.25), (0.0, -0.08, 0.05), (0.5, 0.4), 2.7, (0.86, 0.92, 1.0))
    lamp("top", (0.1, -0.2, 0.62), (0.0, -0.08, 0.05), (0.5, 0.14), 3.6, (1.0, 0.97, 0.93))
else:
    lamp("key", (-1.7, -1.75, 1.75), (0.0, -0.1, 0.25), (1.0, 0.8), 118, (1.0, 0.955, 0.9))
    lamp("fill", (2.0, -2.2, 0.9), (0.2, -0.2, 0.25), (1.6, 1.4), 24, (0.86, 0.92, 1.0))
    lamp("top", (0.4, -0.75, 2.1), (0.3, -0.2, 0.1), (1.8, 0.5), 22, (1.0, 0.97, 0.93))
    lamp("glint", (0.95, -1.9, 1.75), (-0.1, -0.17, 0.15), (0.16, 1.3), 60, (0.95, 0.97, 1.0))
world = bpy.data.worlds.new("dim")
scene.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = (0.012, 0.012, 0.013, 1)

cam = bpy.data.cameras.new("camera")
eye = bpy.data.objects.new("camera", cam)
scene.collection.objects.link(eye)
scene.camera = eye
RATIO = {"wide": 2.38, "mid": 1840 / 940, "near": 1.75, "tall": 1.42}.get(SHAPE, 1706 / 1026)
TALL = 1.05  # metres of wall from top to bottom: room to crop a little
SPAN = TALL * RATIO
AWAY, HIGH, MIDDLE = 2.6, 0.56, 0.346
if ALONE:
    TALL, AWAY, HIGH, MIDDLE = {"cartridge": (0.134, 0.62, 0.066, 0.0475), "complete": (0.56, 2.2, 0.32, 0.165)}[SHAPE]
    SPAN = TALL * RATIO
eye.location = (0, -AWAY, HIGH)
eye.rotation_euler = (rad(90), 0, 0)  # level, so that uprights stay upright; the lens is shifted down instead
cam.sensor_width = 36
cam.lens = 36 * AWAY / SPAN
cam.shift_y = (MIDDLE - HIGH) / SPAN
cam.dof.use_dof = True
cam.dof.focus_distance = AWAY - {"cartridge": 0.087, "complete": 0.09}.get(SHAPE, 0.28)
cam.dof.aperture_fstop = 16

r = scene.render
r.engine = "CYCLES"
r.resolution_x = opt("--width", 2800)
r.resolution_y = round(r.resolution_x / RATIO)
r.image_settings.file_format = "PNG"
r.image_settings.color_depth = "16"
r.filepath = os.path.abspath(OUT)
c = scene.cycles
c.samples = opt("--samples", 300)
c.use_adaptive_sampling = True
c.adaptive_threshold = 0.012
c.use_denoising = True
c.denoiser = "OPENIMAGEDENOISE"
c.max_bounces = 10
c.transparent_max_bounces = 24
c.sample_clamp_indirect = 6
prefs = bpy.context.preferences.addons["cycles"].preferences
prefs.compute_device_type = "METAL"
prefs.get_devices()
for d in prefs.devices:
    d.use = d.type == "METAL"
c.device = "GPU"
scene.view_settings.view_transform = "Khronos PBR Neutral"
scene.view_settings.exposure = 0.0
bpy.ops.render.render(write_still=True)
