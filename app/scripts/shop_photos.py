#!/usr/bin/env python3
"""
Product photos the shop has no picture of, made from the ones it has: the same
photograph (floor, light, shadows, grain) with another colour or another print.

Reads and writes /Images/Shop/<product>/main[ N].png; scripts/optimize-shop.mjs
takes them from there. A real photo saved under the same name replaces one.

Usage: python3 scripts/shop_photos.py [trucks|wheels|decks|hoodies|tees|desktop-tee|record|floor ...]
Needs numpy, scipy and opencv-python-headless.
"""
import os
import sys

import cv2
import numpy as np
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import gaussian_filter1d, median_filter

HERE = os.path.dirname(os.path.abspath(__file__))
IMAGES = os.path.join(HERE, "..", "..", "Images")
SHOP = os.path.join(IMAGES, "Shop")
W, H = 1706, 1026
LUMA = np.array([0.0722, 0.7152, 0.2126], np.float32)  # BGR


def read(path, flags=cv2.IMREAD_COLOR):
    im = cv2.imread(path, flags)
    assert im is not None, path
    return im.astype(np.float32) / 255


def lin(x):
    return np.where(x <= 0.04045, x / 12.92, ((x + 0.055) / 1.055) ** 2.4).astype(np.float32)


def srgb(x):
    x = np.clip(x, 0, 1)
    return np.where(x <= 0.0031308, x * 12.92, 1.055 * x ** (1 / 2.4) - 0.055).astype(np.float32)


def colour(hexa):
    return lin(np.array([int(hexa[i : i + 2], 16) / 255 for i in (5, 3, 1)], np.float32))


def save(folder, n, im):
    """`im` in linear light. A trace of noise keeps soft gradients from banding."""
    os.makedirs(os.path.join(SHOP, folder), exist_ok=True)
    noise = np.random.default_rng(7).normal(0, 0.0025, im.shape[:2])[..., None]
    out = np.clip(srgb(im) + noise, 0, 1)
    cv2.imwrite(os.path.join(SHOP, folder, f"main {n}.png" if n != 1 else "main.png"), (out * 255 + 0.5).astype(np.uint8))


def polygon(points, soft=0.7):
    """A filled outline, antialiased, as a 0-1 mask."""
    m = np.zeros((H, W), np.uint8)
    cv2.fillPoly(m, [np.round(np.array(points, np.float64) * 16).astype(np.int32)], 255, cv2.LINE_AA, 4)
    return cv2.GaussianBlur(m.astype(np.float32) / 255, (0, 0), soft)


def ellipse(x, y, a, b, turn=0, soft=0.6):
    m = np.zeros((H, W), np.uint8)
    cv2.ellipse(m, (round(x * 16), round(y * 16)), (round(a * 16), round(b * 16)), turn, 0, 360, 255, -1, cv2.LINE_AA, 4)
    return cv2.GaussianBlur(m.astype(np.float32) / 255, (0, 0), soft)


def mix(a, b, m):
    return a + (b - a) * m[..., None]


def painted(photo, tint, ref, gloss_from, gloss):
    """The lit surface repainted: its light times the paint, and its brightest glints left as they are."""
    light = (photo * LUMA).sum(axis=2)
    body = tint * (light / ref)[..., None]
    glint = np.clip((light - gloss_from) / (1 - gloss_from), 0, 1) ** 1.3 * gloss
    return body * (1 - glint[..., None]) + photo * glint[..., None]


# ---------------------------------------------------------------- trucks
FRONT_BASE = [(476,690),(480,686),(486,684.5),(528,684),(537,682),(541,679),(547,657),(548,650),(544,642),(558,642),(558,672),(563,685),(575,697),(600,702),(640,704),(680,702),(697,695),(704,684),(708,670),(709,642),(721,640),(719,650),(720,665),(727,680),(735,684),(785,684.5),(791,688),(794,693),(813,798),(816,828),(812,837),(803,840.5),(462,840.5),(456,836),(454.5,829),(457,803)]
REAR_BASE = [(1060,493),(1082,493.2),(1113,500.5),(1117,504),(1121,509),(1139,509.5),(1148,504),(1155,502.5),(1159,496),(1158.5,461),(1180,448),(1215,434),(1238,427),(1249,437),(1252,448),(1270,482),(1280,515),(1294,524),(1302,535),(1325,552),(1365,561),(1374,565),(1377,570),(1378,590),(1375,593),(1180,666.5),(1162,668),(1150,666),(960,614.5),(957,610),(960,586),(964,581),(1036.5,558.5),(1044,540),(1056.8,498.5)]
BASE_HOLES = [(506,697,16,6),(495,789,18.5,8.5),(762,696.5,16.5,6),(775,789,18,8.5),(1000,582.5,16,6),(1167.5,625.5,16.5,6.5),(1338,564.5,15,6)]


def truck_prints(photo):
    """The prints of the trucks as they are now (src/scenes/store/truck.ts): the bare
    rectangle on the slope, the framed mark between the bolts of the side."""
    old = [np.float32([(569, 759), (703, 759), (703, 797), (569, 797)]), np.float32([(1181, 575), (1282, 540), (1296, 573), (1193, 609)])]
    marks = np.zeros((H, W), np.uint8)
    for quad in old:
        cv2.fillPoly(marks, [np.int32(quad)], 1)
    dark = cv2.GaussianBlur(srgb(photo), (0, 0), 0.6).max(axis=2) < 0.36
    hole = cv2.dilate((dark & (marks > 0)).astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))) > 0
    clean = bridge(photo, hole)
    # The cast metal's grain, from bare metal beside it, in snips laid at random.
    rng = np.random.default_rng(3)
    ratio = (photo / cv2.GaussianBlur(photo, (0, 0), 5)).mean(axis=2) - 1
    size, bare = 24, ratio[708:754, 592:690]
    window = np.outer(np.hanning(size), np.hanning(size)).astype(np.float32)
    grain, power = np.zeros((H, W), np.float32), np.full((H, W), 1e-4, np.float32)
    ys, xs = np.nonzero(hole)
    for y in range(ys.min() - size, ys.max() + 1, size // 4):
        for x in range(xs.min() - size, xs.max() + 1, size // 4):
            a, b = rng.integers(0, bare.shape[0] - size), rng.integers(0, bare.shape[1] - size)
            grain[y : y + size, x : x + size] += bare[a : a + size, b : b + size] * window
            power[y : y + size, x : x + size] += window**2
    soft = cv2.GaussianBlur(hole.astype(np.float32), (0, 0), 0.9)
    out = mix(photo, clean * (1 + grain / np.sqrt(power))[..., None], soft)

    rectangle = np.zeros((136, 510), np.float32)
    cv2.rectangle(rectangle, (7, 7), (502, 128), 1.0, 14)
    framed = read(os.path.join(HERE, "..", "public", "logo", "framed-black.png"), cv2.IMREAD_UNCHANGED)[..., 3]
    # Its ends are the bolts' line; it stands away from the middle, as on the plate.
    middle, along, outward = np.float32([1251, 594]), np.float32([171, -61]) * (0.032 / 0.053), np.float32([167, 43]) / 0.041
    up = outward * 0.032 * framed.shape[0] / framed.shape[1]
    side = [middle + along / 2 + up / 2, middle - along / 2 + up / 2, middle - along / 2 - up / 2, middle + along / 2 - up / 2]
    ink = colour("#17191b") * 0.6
    for art, quad in [(rectangle, [(570, 760), (702, 760), (702, 796), (570, 796)]), (framed, side)]:
        h, w = art.shape
        k = min(1.0, 3 * float(np.linalg.norm(np.subtract(quad[1], quad[0]))) / w)
        art = cv2.resize(art, None, fx=k, fy=k, interpolation=cv2.INTER_AREA)
        h, w = art.shape
        m = cv2.getPerspectiveTransform(np.float32([(0, 0), (w, 0), (w, h), (0, h)]), np.float32(quad))
        big = np.diag([3.0, 3.0, 1.0]) @ m
        a = cv2.resize(cv2.warpPerspective(art, big, (W * 3, H * 3)), (W, H), interpolation=cv2.INTER_AREA)
        light = (out * LUMA).sum(axis=2, keepdims=True) / 0.38
        out = out * (1 - a[..., None] * 0.95) + ink * light * a[..., None] * 0.95
    return out


def trucks():
    photo = truck_prints(lin(read(os.path.join(SHOP, "03-raw-silver-trucks", "main.png"))))
    save("03-raw-silver-trucks", "retouched", photo)
    m = np.maximum(polygon(FRONT_BASE), polygon(REAR_BASE))
    for x, y, a, b in BASE_HOLES:
        # Painted up to the hole itself: its rim is part of the plate.
        m = m * (1 - ellipse(x, y, a - 2.6, b - 1.9))
    for n, tint in [(2, "#2fae48"), (3, "#dc2019"), (4, "#3f74e0"), (5, "#dba53a")]:
        save("03-raw-silver-trucks", n, mix(photo, painted(photo, colour(tint), 0.38, 0.5, 0.75), m))


# ---------------------------------------------------------------- wheels
def wheels():
    path = os.path.join(SHOP, "02-ivory-wheels-53mm", "main.png")
    raw = read(path)
    photo = lin(raw)
    # The four wheels, sure inside and sure outside; the edge between is found in the photo.
    hint = np.full((H, W), cv2.GC_BGD, np.uint8)
    for grow, value in [(20, cv2.GC_PR_FGD), (-9, cv2.GC_FGD)]:
        for x in (618, 1069):
            cv2.ellipse(hint, (x, 345), (222 + grow, 221 + grow), 0, 0, 360, value, -1)
        for x, a in ((603, 229), (1067, 229)):
            cv2.ellipse(hint, (x, 640), (a + grow, 108 + grow), 0, 0, 360, value, -1)
            cv2.rectangle(hint, (x - a - grow, 640), (x + a + grow, 770), value, -1)
            cv2.ellipse(hint, (x, 770), (a + grow, 117 + grow), 0, 0, 360, value, -1)
    for x in (625, 1066):
        cv2.ellipse(hint, (x, 355), (72, 70), 0, 0, 360, cv2.GC_PR_BGD, -1)
        cv2.ellipse(hint, (x, 352), (56, 54), 0, 0, 360, cv2.GC_BGD, -1)
    # Ivory against a dark floor, the prints on it closed over.
    light = cv2.GaussianBlur(raw, (0, 0), 0.8).max(axis=2)
    # The floor is darker on the right, and so is the shaded side of the wheels there.
    sure = np.where(np.arange(W) > 860, 0.27, 0.42)[None, :]
    hint[(hint == cv2.GC_PR_FGD) & (light > sure)] = cv2.GC_FGD
    hint[(hint == cv2.GC_PR_FGD) & (light < 0.16)] = cv2.GC_BGD
    hint[(hint == cv2.GC_PR_BGD) & (light > 0.4)] = cv2.GC_FGD
    cv2.setRNGSeed(1)
    cv2.grabCut((raw * 255).astype(np.uint8), hint, None, np.zeros((1, 65)), np.zeros((1, 65)), 5, cv2.GC_INIT_WITH_MASK)
    m = ((hint == cv2.GC_FGD) | (hint == cv2.GC_PR_FGD)).astype(np.uint8)
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
    m = np.clip((cv2.GaussianBlur(m.astype(np.float32), (0, 0), 1.6) - 0.42) * 2.2 + 0.5, 0, 1)
    # The blue rule under "53 MM" stays blue.
    blue = cv2.GaussianBlur(np.clip((raw[..., 0] - raw[..., 2] - 0.12) * 6, 0, 1), (0, 0), 0.6)
    m = m * (1 - blue)
    for n, tint in [(2, "#2fae48"), (3, "#dc2019"), (4, "#3465d2"), (5, "#dba53a")]:
        t = colour(tint)
        out = painted(photo, t, 0.74, 0.66, 0.5)
        save("02-ivory-wheels-53mm", n, mix(photo, out, m))


# ---------------------------------------------------------------- decks
ARTS = ["11-sticker-composition", "13-natural-maple", "09-editorial-type", "01-classic-ivory", "03-inverted-paper", "04-offset-label", "05-repeat-type", "06-nested-frames", "07-split-field", "08-blue-label", "10-archive-stripes", "12-halftone-concrete"]
"""In the order of the store's finishes (stores/deckViewer.ts DECK_MODELS), after the stock one."""
TURNED = ["03-inverted-paper", "04-offset-label", "05-repeat-type", "09-editorial-type", "11-sticker-composition"]
"""Drawn to read from the other end: lying as in the photo, their words would be upside down."""
# The truck holes in the photo, and where they are on a deck: inches from its middle, along and across.
BOLTS = [(532, 602), (573, 666), (449, 637), (492, 703), (1242, 282), (1286, 337), (1311, 252), (1354, 304)]
WHEELBASE, LONG, ACROSS = 14.25, 2.125, 1.625
LENGTH, WIDTH = 33.0, 8.25


# The printed face, inside its wooden rim: read off the photo at the ends, straight between them.
FACE = [(420,521),(370,537.5),(330,552.5),(290,573),(251,601),(220,639),(200,675),(189,705),(185.5,732),(186.5,760),(194,791),(211,824),(227,845),(247.5,864),(287.5,884),(320,889.5),(360,889),(410,880),(450,865),(490,847.5),(530,831),(570,817),(650,785.5),(1229,509),(1300,472.5),(1340,452.5),(1380,430),(1420,404),(1460,384),(1500,364),(1525,345),(1545,325),(1557.5,300),(1562.5,280),(1562,260),(1556,232.5),(1540,204),(1500,163),(1460,141),(1420,130),(1380,126.8),(1340,129),(1300,138),(1260,152.5),(1220,172.5),(1180,194),(1140,214),(1100,232)]


def deck_face(raw):
    """FACE, moved onto the rim it runs along: the wood is the first bright thing going out."""
    grey = cv2.GaussianBlur(raw, (0, 0), 0.6)[..., 1]
    pts = np.array(FACE + FACE[:1], np.float64)
    gap = np.r_[0, np.cumsum(np.hypot(*np.diff(pts, axis=0).T))]
    along = np.arange(0, gap[-1], 3)
    line = np.stack([np.interp(along, gap, pts[:, k]) for k in (0, 1)], 1)
    line = gaussian_filter1d(line, 2, axis=0, mode="wrap")
    way = np.roll(line, -1, 0) - np.roll(line, 1, 0)
    out = np.stack([-way[:, 1], way[:, 0]], 1) / np.hypot(*way.T)[:, None]
    if ((line + out * 40 - [870, 510]) ** 2).sum() < ((line - [870, 510]) ** 2).sum():
        out = -out
    straight = ((line[:, 0] > 430) & (line[:, 0] < 1090) & (line[:, 1] < 525)) | ((line[:, 0] > 655) & (line[:, 0] < 1225) & (line[:, 1] > 505))
    steps = np.arange(-16, 16.1, 0.5)
    move = np.zeros(len(line))
    for i, (p, n) in enumerate(zip(line, out)):
        if not straight[i]:
            continue
        ray = (p + steps[:, None] * n).astype(np.float32)
        v = cv2.remap(grey, ray[None, :, 0], ray[None, :, 1], cv2.INTER_LINEAR)[0]
        # The outermost climb to the rim: scratches lie further in.
        top = np.argmax(v)
        k = top
        while k > 0 and v[k] > v[top] * 0.62:
            k -= 1
        move[i] = steps[k]
    move = gaussian_filter1d(median_filter(move, 41, mode="wrap"), 6, mode="wrap")
    return line + out * move[:, None]


def deck_art(name):
    if name == "13-natural-maple":
        art = read(os.path.join(HERE, "..", "public", "textures", "decks", name + ".webp"))
        return lin(cv2.resize(art, (1024, 4096), interpolation=cv2.INTER_CUBIC))
    art = read(os.path.join(IMAGES, "Skate_Arts", name + ".png"))
    if name in ("08-blue-label", "10-archive-stripes"):
        # Its tag reads across the deck, standing: scripts/optimize-skate-arts.mjs turnTag.
        ys, xs = np.nonzero(art[..., 0] - art[..., 2] > 0.43)
        box = np.s_[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1]
        art[box] = art[box][::-1, ::-1].copy()
    if name in TURNED:
        art = art[::-1, ::-1]
    art = cv2.resize(art, (1024, 3072), interpolation=cv2.INTER_CUBIC)
    # Longer than it was drawn, as on the 3D deck: the ends go on in their own paper, mirrored.
    return lin(np.clip(cv2.copyMakeBorder(art, 512, 512, 0, 0, cv2.BORDER_REFLECT_101), 0, 1))


def decks():
    raw = read(os.path.join(SHOP, "01-black-frame-deck", "main.png"))
    photo = lin(raw)
    face = polygon(deck_face(raw), 0.6)
    grey = photo[..., 1]

    # Inches on the deck to pixels in the photo, from the eight truck holes.
    half = WHEELBASE / 2
    spots = [(x, y) for end in (-1, 1) for x in ((-half, -half - LONG) if end < 0 else (half, half + LONG)) for y in (-ACROSS / 2, ACROSS / 2)]
    to_photo, _ = cv2.findHomography(np.array(spots, np.float32), np.array(BOLTS, np.float32))

    # What is printed or scratched on the black, left out to read the light on it.
    printed = ((cv2.GaussianBlur(raw, (0, 0), 1)[..., 1] > 0.42) | (raw[..., 0] - raw[..., 2] > 0.2)).astype(np.uint8)
    printed = cv2.morphologyEx(printed, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    white = (cv2.erode(printed, np.ones((7, 7), np.uint8)) > 0) & (face > 0.99) & (raw[..., 0] - raw[..., 2] < 0.1) & (raw[..., 1] > 0.6)
    ys, xs = np.nonzero(white)
    base = lambda x, y: np.stack([np.ones_like(x), x, y, x * x, x * y, y * y], -1)
    u, v = xs / W - 0.5, ys / H - 0.5
    fit = np.linalg.lstsq(base(u, v), photo[ys, xs], rcond=None)[0]
    gy, gx = np.mgrid[0:H, 0:W]
    light = np.einsum("hwk,kc->hwc", base(gx / W - 0.5, gy / H - 0.5), fit).astype(np.float32) / 0.8
    light = np.clip(light, 0.3, 1.2)

    printed = cv2.dilate(printed, np.ones((9, 9), np.uint8))
    for x, y in BOLTS + [(533, 687), (440, 728), (1276, 268), (1343, 241), (1387, 294)]:
        cv2.circle(printed, (x, y), 12, 1, -1)
    inside = cv2.erode((face > 0.99).astype(np.uint8), np.ones((5, 5), np.uint8))
    calm = np.stack([cv2.medianBlur((np.clip(raw[..., c], 0, 1) * 255).astype(np.uint8), 5) for c in range(3)], -1).astype(np.float32) / 255
    calm = lin(calm)
    keep = (inside * (1 - printed)).astype(np.float32)
    keep *= (grey < cv2.blur(calm[..., 1], (9, 9)) * 1.5 + 0.004)
    # Read close where there is black to read, from further off under the print.
    sheen, have = np.zeros_like(photo), np.zeros((H, W), np.float32)
    for sigma in (7, 16, 40, 90):
        w = cv2.GaussianBlur(keep, (0, 0), sigma)
        s = cv2.GaussianBlur(calm * keep[..., None], (0, 0), sigma) / np.maximum(w, 1e-4)[..., None]
        take = np.clip(w / 0.35, 0, 1) * (1 - have)
        sheen += s * take[..., None]
        have += take
    sheen = cv2.GaussianBlur(sheen / np.maximum(have, 1e-3)[..., None], (0, 0), 5)
    sheen = np.maximum(sheen - 0.006, 0)
    wear = np.clip(photo - sheen - 0.02, 0, 1) * (1 - cv2.GaussianBlur(printed.astype(np.float32), (0, 0), 2))[..., None]

    # The tail and the nose turn away from the lamp, where the deck bends past its trucks.
    to_inches = np.linalg.inv(to_photo)
    along = (to_inches[0, 0] * gx + to_inches[0, 1] * gy + to_inches[0, 2]) / (to_inches[2, 0] * gx + to_inches[2, 1] * gy + to_inches[2, 2])
    step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
    bend = (1 - 0.24 * step(9.6, 12.4, along) - 0.13 * step(10.8, 13.5, -along) + 0.07 * step(9.2, 10.4, -along) * step(-12, -10.8, along))[..., None].astype(np.float32)
    # The stock graphic has a blue tab that runs onto the rim: wood there too.
    tab = np.clip((raw[..., 0] - raw[..., 2]) * 8, 0, 1) * (gx < 300) * (gy > 780) * (1 - face)
    tab = cv2.dilate(tab.astype(np.float32), np.ones((3, 3), np.uint8))
    photo = mix(photo, photo[..., 1:2] * np.array([0.62, 1.0, 1.45], np.float32) * 1.1, tab)

    holes = np.zeros((H, W), np.float32)
    for x, y in BOLTS:
        holes = np.maximum(holes, ellipse(x + 0.5, y, 8.6, 7.4, 0, 0.8))
    grain = np.random.default_rng(3).normal(0, 1, (H, W)).astype(np.float32)
    grain = cv2.GaussianBlur(grain, (0, 0), 0.7)[..., None]

    for i, name in enumerate(ARTS):
        art = deck_art(name)
        ah, aw = art.shape[:2]
        # The art's top is the left end of the photo, and reads from there.
        to_deck = np.array([[0, LENGTH / ah, -LENGTH / 2], [-WIDTH / aw, 0, WIDTH / 2], [0, 0, 1]])
        flat = warp(art, to_photo @ to_deck)
        lit = flat * 0.92 * light * bend * (1 + grain * 0.02)
        dark = np.clip(1 - flat[..., 1:2] * 2.2, 0, 1)
        out = lit + sheen * (0.55 + 0.45 * dark) + wear * dark * 0.7
        out = mix(out, photo, holes)
        save("01-black-frame-deck", i + 2, mix(photo, out, face))


def warp(art, m, over=3):
    """Drawn `over` times larger and brought down, so that fine lines stay clean."""
    big = np.diag([over, over, 1.0]) @ m
    out = cv2.warpPerspective(art, big, (W * over, H * over), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    return cv2.resize(out, (W, H), interpolation=cv2.INTER_AREA)


# ---------------------------------------------------------------- garments
LINES = [("arcade", "games", 17), ("vinyl", "music", 19), ("street", "skate", 21)]
"""Name, folder of its prints, number of its tee in /Images/Shop (the hoodie is the next one)."""


TEES = LINES + [("desktop", "Desktop-Culture", 23)]
"""The Desktop Culture hoodie has photos of its own (13)."""


def stroke(points, width):
    m = np.zeros((H, W), np.uint8)
    cv2.polylines(m, [np.round(np.array(points, np.float64) * 16).astype(np.int32)], False, 255, width, cv2.LINE_AA, 4)
    return m > 100


def area(points):
    return polygon(points, 0.3) > 0.4


def curve(points, n=200):
    """A smooth line through the points."""
    pts = np.array(points, np.float64)
    t = np.r_[0, np.cumsum(np.hypot(*np.diff(pts, axis=0).T))]
    return PchipInterpolator(t, pts)(np.linspace(0, t[-1], n))


def bridge(im, hole):
    """The surface carried across a hole from its edges, smooth."""
    known = (~hole).astype(np.float32)
    levels = [(im * known[..., None], known)]
    while min(levels[-1][1].shape) > 4:
        a, k = levels[-1]
        k2 = cv2.pyrDown(k)
        levels.append((cv2.pyrDown(a), k2))
    a, k = levels[-1]
    full = a / np.maximum(k, 1e-4)[..., None]
    for a, k in levels[-2::-1]:
        up = cv2.pyrUp(full, dstsize=(k.shape[1], k.shape[0]))
        k1 = np.clip(k, 0, 1)[..., None]
        full = np.where(k1 > 1e-3, a / np.maximum(k1, 1e-3), 0) * k1 + up * (1 - k1)
    ys, xs = np.nonzero(hole)
    y0, y1, x0, x1 = max(ys.min() - 3, 1), min(ys.max() + 4, H - 1), max(xs.min() - 3, 1), min(xs.max() + 4, W - 1)
    f, m = full[y0:y1, x0:x1].copy(), hole[y0:y1, x0:x1][..., None]
    fixed = im[y0:y1, x0:x1]
    for _ in range(400):
        f = np.where(m, cv2.blur(f, (3, 3), borderType=cv2.BORDER_REPLICATE), fixed)
    out = im.copy()
    out[y0:y1, x0:x1] = f
    return out


def weave(im, x, y, w, h):
    """The cloth itself, taken where it lies flat and repeated over the whole picture."""
    patch = im[y : y + h, x : x + w]
    ratio = patch / cv2.GaussianBlur(patch, (0, 0), 5)
    ratio = np.clip(ratio.mean(axis=2), 0.7, 1.4)
    row = np.hstack([ratio, ratio[:, ::-1]])
    tile = np.vstack([row, row[::-1]])
    return np.tile(tile, (H // tile.shape[0] + 1, W // tile.shape[1] + 1))[:H, :W, None]


def mend(im, hole, cloth):
    soft = cv2.GaussianBlur(cv2.dilate(hole.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(np.float32), (0, 0), 1.2)
    return mix(im, bridge(im, hole) * cloth, soft)


def printed_on(im, shade, path, cx, top, width, black):
    """Ink on cloth: it takes the folds' light, and lets a little of the weave through."""
    art = read(path, cv2.IMREAD_UNCHANGED)
    # Brought down whole before it is placed, so that the fine lines of the drawing do not break up.
    pre = lin(art[..., :3]) * art[..., 3:]
    pre = np.dstack([pre, art[..., 3]])
    k = width / art.shape[1]
    small = cv2.resize(pre, None, fx=k, fy=k, interpolation=cv2.INTER_AREA)
    place = np.float32([[1, 0, cx - width / 2], [0, 1, top]])
    flat = cv2.warpAffine(small, place, (W, H), flags=cv2.INTER_CUBIC, borderValue=0)
    # The cloth's folds push the drawing about a little.
    soft = cv2.GaussianBlur(shade[..., 0], (0, 0), 16)
    dy, dx = np.gradient(soft)
    gy, gx = np.mgrid[0:H, 0:W].astype(np.float32)
    flat = cv2.remap(flat, (gx + np.clip(dx * 150, -1.6, 1.6)).astype(np.float32), (gy + np.clip(dy * 150, -1.6, 1.6)).astype(np.float32), cv2.INTER_CUBIC)
    a = np.clip(flat[..., 3:] * 1.05, 0, 1) * 0.99
    ink = np.clip(flat[..., :3], 0, 1) * (0.86 if black else 0.8)
    return im * (1 - a) + ink * shade


HOOD = [(656,188),(660,178),(665,165),(672,140),(680,122),(690,103),(704,88),(712,72),(722,62),(740,49),(760,40),(780,33),(800,28.5),(825,26),(850,25),(875,26),(900,29),(920,34),(940,41),(958,49),(975,62),(985,74),(997,89),(1010,102),(1020,122),(1028,145),(1033,165),(1037,180),(1039,188)]
HOOD_FALL = [(1039,188),(1036,199),(1024,211),(1004,222),(960,238),(905,248),(850,251),(795,248),(740,238),(694,222),(672,211),(660,199),(656,188)]


def hoodie_front(im, cloth):
    return mend(im, area([(752, 362), (953, 362), (953, 450), (752, 450)]), cloth)


def hoodie_back(im, cloth, tone, contrast):
    """The same hoodie turned over: no pocket, no strings, and the hood seen from outside."""
    hole = area([(752, 362), (953, 362), (953, 450), (752, 450)])
    # Strings, with their shadow.
    hole |= stroke(curve([(809, 232), (805, 255), (784, 285), (750, 325), (727, 370), (718, 420), (717, 484)]), 26)
    hole |= stroke(curve([(897, 232), (900, 262), (920, 290), (950, 325), (972, 372), (985, 420), (988, 482)]), 26)
    # The pocket: its hems and stitching. The folds inside it stay.
    hole |= stroke([(686, 632), (1022, 632)], 24)
    hole |= area([(676, 628), (722, 624), (650, 842), (634, 846), (618, 806)])
    hole |= area([(1030, 626), (984, 624), (1054, 842), (1068, 840), (1086, 806)])
    hole |= area([(618, 800), (652, 806), (664, 872), (640, 876)])
    hole |= area([(1088, 800), (1052, 808), (1036, 878), (1062, 884)])
    # The neck seam, and the shadow the hood threw on the chest.
    hole |= area([(668, 206), (850, 190), (1028, 206), (1026, 226), (1004, 252), (960, 278), (900, 294), (840, 296), (780, 292), (730, 270), (694, 240)])
    hole |= area([(742, 276), (958, 276), (972, 345), (850, 330), (728, 345)])
    im = mend(im, hole, cloth)
    # The tag is on the front: the hem's ribbing goes on in its place.
    shift = cv2.warpAffine(im, np.float32([[1, 0, 47], [0, 1, 3.4]]), (W, H), flags=cv2.INTER_CUBIC)
    im = mix(im, shift, polygon([(1009, 934), (1055, 938), (1052, 976), (1008, 972)], 1.4))

    fall = curve(HOOD_FALL)
    gy, gx = np.mgrid[0:H, 0:W].astype(np.float32)
    # What the hood throws on the back under it.
    shape = polygon(HOOD + [tuple(p) for p in fall], 0.8)
    under = cv2.GaussianBlur(cv2.warpAffine(shape, np.float32([[1, 0, 3], [0, 1, 12]]), (W, H)), (0, 0), 11)
    near = cv2.GaussianBlur(cv2.warpAffine(shape, np.float32([[1, 0, 1], [0, 1, 3]]), (W, H)), (0, 0), 3)
    body = polygon([(560, 296), (672, 210), (1024, 210), (1150, 296), (1150, 420), (560, 420)], 1.5)
    im = im * (1 - np.clip(under * 0.20 + near * 0.20, 0, 0.4) * body)[..., None]

    lip = np.full((H, W), 255, np.uint8)
    cv2.polylines(lip, [np.round(fall[12:-12] * 16).astype(np.int32)], False, 0, 1, cv2.LINE_8, 4)
    e = cv2.distanceTransform(lip, cv2.DIST_L2, 5)
    im = im * (1 + (0.05 * np.exp(-(((e - 5) / 2.5) ** 2)) - 0.13 * np.exp(-(((e - 9.5) / 1.0) ** 2)) + 0.05 * np.exp(-(((e - 12) / 1.5) ** 2))) * body)[..., None]

    # The hood: cloth over a round form, with real folds borrowed from the front of the garment.
    d = cv2.distanceTransform((shape > 0.5).astype(np.uint8), cv2.DIST_L2, 5)
    dome = 1 - np.exp(-d / 20)
    lift = cv2.GaussianBlur(np.sqrt(np.clip(d, 0, 90) / 90), (0, 0), 7)
    ny, nx = np.gradient(lift)
    form = 0.80 + 0.17 * dome - np.clip(nx * 2.6 + ny * 4.2, -0.16, 0.12) * 1.0
    folds = cv2.GaussianBlur(tone, (0, 0), 3)
    src = np.float32([[640, 650], [1064, 650], [640, 872]])
    dst = np.float32([[640, 285], [1056, 285], [640, 40]])
    folds = cv2.warpAffine(folds, cv2.getAffineTransform(src, dst), (W, H), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)
    folds = folds / cv2.GaussianBlur(folds, (0, 0), 60)
    form = form * (1 + (folds - 1) * 0.75)
    # Middle seam, stitched on both sides.
    mid = 850 + 2.5 * np.sin((gy - 25) / 70)
    for at, width, depth in [(0, 1.3, -0.26), (-1.9, 1.1, 0.07), (2.1, 1.1, 0.06), (0, 9, -0.05)]:
        form = form + depth * np.exp(-(((gx - mid - at) / width) ** 2))
    for at in (-7.5, 7.5):
        dash = 0.5 + 0.5 * np.sign(np.sin(gy * 1.45))
        form = form - 0.13 * dash * np.exp(-(((gx - mid - at) / 0.8) ** 2))
    # Gathered where it is sewn to the neck: short pleats that die out going up, deeper at the sides.
    rng = np.random.default_rng(11)
    pleats = gaussian_filter1d(rng.normal(0, 1, W), 7) + 0.6 * gaussian_filter1d(rng.normal(0, 1, W), 14)
    pleats = pleats / np.abs(pleats).max()
    lean = (gx + (gx - 850) * np.clip(e, 0, 140) / 420).clip(0, W - 1).astype(int)
    form = form + 0.17 * pleats[lean] * np.exp(-e / 34) * np.clip(np.abs(gx - mid) / 60, 0.25, 1)
    # Each side falls in one long fold from the crown to the shoulder.
    for side in (-1, 1):
        x = 850 + side * (112 + 0.0034 * (gy - 70) ** 2 * 0.9)
        run = np.clip((gy - 70) / 60, 0, 1) * np.clip((245 - gy) / 50, 0, 1)
        off = (gx - x) * side
        form = form + run * (-0.11 * np.exp(-((off / 13) ** 2)) + 0.07 * np.exp(-(((off - 22) / 13) ** 2)))
    form = form - 0.34 * np.exp(-((e / 1.6) ** 2)) - 0.10 * np.exp(-(e / 8))
    plain = np.median(im[480:600, 700:1000].reshape(-1, 3), axis=0)
    form = form * 0.97 / np.median(form[120:200, 760:940])
    hood = plain * (np.clip(form, 0.05, 1.3) ** contrast)[..., None] * cloth
    # The rim of the photo stays: it is what meets the floor.
    rim = np.clip((d - 1.2) / 2.2, 0, 1)
    top = np.clip((235 - gy) / 20, 0, 1)
    return mix(im, hood, shape * (1 - (1 - rim) * top))


def garment_mask(raw, level):
    m = (cv2.GaussianBlur(raw, (0, 0), 0.8).max(axis=2) > level).astype(np.uint8)
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (13, 13)))
    n, tags, stats, _ = cv2.connectedComponentsWithStats(m)
    m = (tags == 1 + np.argmax(stats[1:, cv2.CC_STAT_AREA])).astype(np.uint8)
    edges, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    full = np.zeros((H, W), np.uint8)
    cv2.drawContours(full, edges, -1, 1, -1)
    # Its steps, smoothed into the line of the cloth.
    return np.clip((cv2.GaussianBlur(full.astype(np.float32), (0, 0), 2.6) - 0.5) * 2.6 + 0.5, 0, 1)


OFF_WHITE = np.array([0.80, 0.90, 0.945], np.float32)  # BGR, linear: the hoodie was shot in pure white


def hoodies():
    folder = os.path.join(SHOP, "13-desktop-culture-hoodie")
    raw = {c: read(os.path.join(folder, f)) for c, f in (("black", "main.png"), ("white", "main 2.png"))}
    mask = garment_mask(raw["white"], 0.42)
    white, black = lin(raw["white"]), lin(raw["black"])
    white = mix(white, white * OFF_WHITE, mask)
    tone = white[..., 1] / np.median(white[480:600, 700:1000, 1])
    base = {}
    for name, im, contrast in (("white", white, 1.0), ("black", black, 1.25)):
        cloth = weave(im, 745, 500, 215, 100)
        base[name, "front"] = hoodie_front(im, cloth)
        base[name, "back"] = hoodie_back(im, cloth, im[..., 1] / np.median(im[480:600, 700:1000, 1]), contrast)
    for line, prints, number in LINES:
        for n, (name, side) in enumerate([("white", "front"), ("white", "back"), ("black", "front"), ("black", "back")], 1):
            im = base[name, side]
            light = base["white", side]
            shade = np.clip(light / np.median(light[480:600, 700:1000].reshape(-1, 3), axis=0), 0.2, 1.15)
            art = os.path.join(IMAGES, "Apparel", prints, f"hoodie-{side}{'-black' if name == 'black' else ''}.png")
            place = (851, 366, 212) if side == "front" else (851, 330, 366)
            save(f"{number + 1}-{line}-culture-hoodie", n, printed_on(im, shade, art, *place, name == "black"))


def bare_floor(folder):
    """The floor of the hoodie's photo, cleared: its light across, and its concrete."""
    shot = lin(read(os.path.join(folder, "main.png")))
    worn = cv2.dilate((garment_mask(read(os.path.join(folder, "main 2.png")), 0.42) > 0.1).astype(np.uint8), np.ones((71, 71), np.uint8)) > 0
    clean = cv2.GaussianBlur(bridge(cv2.GaussianBlur(shot, (0, 0), 6), worn), (0, 0), 25)
    patch = shot[60:960, 1420:1700]
    grit = np.clip((patch / cv2.GaussianBlur(patch, (0, 0), 30)).mean(axis=2), 0.4, 2)
    grit = np.hstack([grit, grit[:, ::-1]] * 4)[:, :W]
    grit = np.vstack([grit, grit[::-1]])[:H, :, None]
    own = cv2.GaussianBlur(worn.astype(np.float32), (0, 0), 20)[..., None]
    return shot * (1 - own) + clean * grit * own


def carried(im, hole, cloth_mask):
    """
    A hole filled with the cloth around it, folded in over its edges: from the
    left, from the right and from below. Creases run on across the edge, and
    it is the same photograph: as sharp, and in the same light.
    """
    gy, gx = np.mgrid[0:H, 0:W].astype(np.float32)
    rows, cols = hole.any(axis=1), hole.any(axis=0)
    left = np.where(rows, hole.argmax(axis=1), 0).astype(np.float32)
    right = np.where(rows, W - 1 - hole[:, ::-1].argmax(axis=1), W - 1).astype(np.float32)
    low = np.where(cols, H - 1 - hole[::-1].argmax(axis=0), 0).astype(np.float32)
    left[rows], right[rows], low[cols] = (gaussian_filter1d(v, 6, mode="nearest") for v in (left[rows], right[rows], low[cols]))
    sure = (cv2.erode((cloth_mask > 0.97).astype(np.uint8), np.ones((9, 9), np.uint8)) * (1 - hole)).astype(np.float32)
    total, weight = np.zeros_like(im), np.zeros((H, W), np.float32)
    for x, y, far in [
        (2 * left[:, None] - gx, gy, gx - left[:, None]),
        (2 * right[:, None] - gx, gy, right[:, None] - gx),
        (gx, 2 * low[None, :] - gy, low[None, :] - gy),
    ]:
        x, y = np.broadcast_to(x, (H, W)).astype(np.float32), np.broadcast_to(y, (H, W)).astype(np.float32)
        w = cv2.GaussianBlur(cv2.remap(sure, x, y, cv2.INTER_LINEAR), (0, 0), 4) ** 2 / (np.maximum(far, 0) + 10) ** 3
        # The nearest edge wins, over a seam wide enough not to show.
        total += cv2.remap(im, x, y, cv2.INTER_CUBIC) * w[..., None]
        weight += w
    got = total / np.maximum(weight, 1e-12)[..., None]
    return np.where((weight > 1e-9)[..., None], got, bridge(im, hole))


def tees(only=None):
    small = read(os.path.join(SHOP, "23-desktop-culture-tee", "mockup.jpg"))
    raw = np.clip(cv2.resize(small, (W, H), interpolation=cv2.INTER_LANCZOS4), 0, 1)
    mask = garment_mask(raw, 0.40)
    photo = lin(raw)
    hoodie = lin(read(os.path.join(SHOP, "13-desktop-culture-hoodie", "main 2.png")))
    cloth = weave(hoodie, 745, 500, 215, 100)
    cloth = 1 + (cloth - 1) * 1.6
    # Twice the size it was: the cloth's own grain and the floor's go back in.
    photo = mix(photo, photo * cloth, mask * 0.7)
    gy, gx = np.mgrid[0:H, 0:W].astype(np.float32)
    ground = bare_floor(os.path.join(SHOP, "13-desktop-culture-hoodie"))
    fall = lambda x, y, blur: cv2.GaussianBlur(cv2.warpAffine(mask, np.float32([[1, 0, x], [0, 1, y]]), (W, H), borderMode=cv2.BORDER_REPLICATE), (0, 0), blur)
    ground = ground * (1 - np.clip(fall(12, 16, 16) * 0.55 + fall(3, 5, 4) * 0.35, 0, 0.86))[..., None]
    photo = mix(ground, photo, np.clip((mask - 0.25) / 0.75, 0, 1))

    # The old print: only its ink, so that the folds between stay.
    zone = area([(640, 252), (1130, 252), (1130, 776), (640, 776)])
    ink = (cv2.GaussianBlur(raw, (0, 0), 0.8)[..., 1] < 0.72) & zone
    ink = cv2.dilate(ink.astype(np.uint8), np.ones((13, 13), np.uint8)) > 0
    front = mend(photo, ink, cloth)
    # What was under it is too smooth: the chest's own cloth goes over it, from
    # where it lies flat, in snips laid at random so that nothing repeats.
    flat = (front / cv2.GaussianBlur(front, (0, 0), 12)).mean(axis=2)[190:252, 660:1090] - 1
    size = 56
    window = np.outer(np.hanning(size), np.hanning(size)).astype(np.float32)
    crease, power = np.zeros((H, W), np.float32), np.full((H, W), 1e-4, np.float32)
    rng = np.random.default_rng(5)
    for y in range(230, 800, size // 4):
        for x in range(600, 1170, size // 4):
            a, b = rng.integers(0, flat.shape[0] - size), rng.integers(0, flat.shape[1] - size)
            crease[y : y + size, x : x + size] += flat[a : a + size, b : b + size] * window
            power[y : y + size, x : x + size] += window**2
    crease = 1 + (crease / np.sqrt(power))[..., None]
    over = cv2.GaussianBlur(cv2.dilate(ink.astype(np.uint8), np.ones((5, 5), np.uint8)).astype(np.float32), (0, 0), 5)
    front = mix(front, cv2.GaussianBlur(front, (0, 0), 5) * crease, over)

    # From behind: the collar's ring runs high across the back, and nothing opens under it.
    neck = [(738, 31), (742, 60), (752, 92), (775, 130), (815, 164), (885, 186), (950, 172), (995, 140), (1024, 98), (1034, 60), (1036, 31), (1012, 26), (991, 20)]
    top = curve([(991, 20), (975, 30), (950, 40), (915, 47), (880, 50), (845, 48), (815, 42), (792, 32), (774, 22)])
    inside = polygon(neck + [tuple(p) for p in top], 0.8)
    hole = cv2.erode((inside > 0.6).astype(np.uint8), np.ones((3, 3), np.uint8)) > 0
    hole = (cv2.dilate(hole.astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (61, 61))) > 0) & (gy > 20)
    filled = carried(front, hole, mask)
    back = mix(front, filled, cv2.GaussianBlur(hole.astype(np.float32), (0, 0), 2) * np.clip((mask - 0.25) / 0.75, 0, 1))
    seam = curve([(738, 32), (752, 50), (780, 68), (830, 82), (885, 86), (940, 82), (990, 68), (1020, 50), (1036, 32)])
    line = np.full((H, W), 255, np.uint8)
    cv2.polylines(line, [np.round(seam * 16).astype(np.int32)], False, 0, 1, cv2.LINE_8, 4)
    e = cv2.distanceTransform(line, cv2.DIST_L2, 5)
    ring = polygon([tuple(p) for p in seam] + [(1012, 26)] + [tuple(p) for p in top] + [(750, 28)], 0.8) * (mask > 0.5)
    under = 1 - ring
    rib = 1 + 0.035 * np.sin(gx * 1.5) * ring
    t = np.full((H, W), 255, np.uint8)
    cv2.polylines(t, [np.round(top * 16).astype(np.int32)], False, 0, 1, cv2.LINE_8, 4)
    rim = cv2.distanceTransform(t, cv2.DIST_L2, 5)
    form = rib * (1 - 0.30 * np.exp(-((e / 1.3) ** 2)) - 0.13 * np.exp(-(e / 7)) * under + 0.05 * np.exp(-(((e - 4) / 2.5) ** 2)) * ring
                  - 0.10 * np.exp(-(((e - 9) / 1.1) ** 2)) * under - 0.16 * np.exp(-(rim / 3.5)) * ring)
    close = cv2.GaussianBlur((e < 26).astype(np.float32), (0, 0), 3) * cv2.GaussianBlur(polygon(neck + [tuple(p) for p in top], 3), (0, 0), 2)
    back = back * (1 + (form - 1) * np.maximum(close, ring))[..., None]

    label = polygon([(856, 91), (912, 91), (913, 139), (900, 143), (857, 141)], 0.8)
    for line_name, prints, number in TEES:
        if only and line_name != only:
            continue
        for n, (name, side) in enumerate([("white", "front"), ("white", "back"), ("black", "front"), ("black", "back")], 1):
            light = front if side == "front" else back
            plain = np.median(light[200:250, 700:1050].reshape(-1, 3), axis=0)
            shade = np.clip(light / plain, 0.12, 1.2)
            im = light
            if name == "black":
                s = shade.mean(axis=2)
                # At the edge, the cloth just inside it: past it there is only floor.
                sure = (mask > 0.97).astype(np.float32)
                near = cv2.GaussianBlur(s * sure, (0, 0), 3) / np.maximum(cv2.GaussianBlur(sure, (0, 0), 3), 1e-3)
                s = np.where(sure > 0, s, near)[..., None]
                dyed = (0.0025 + 0.0145 * s**2.9) * np.array([1.0, 0.98, 1.0], np.float32)
                # A hair wider than the white one, whose edge would show around the black.
                im = mix(light, dyed.astype(np.float32), cv2.GaussianBlur(cv2.dilate(mask, np.ones((5, 5), np.uint8)), (0, 0), 0.7))
                if side == "front":
                    im = mix(im, light * 0.6, label)
            art = os.path.join(IMAGES, "Apparel", prints, f"tee-{side}{'-black' if name == 'black' else ''}.png")
            place = (884, 256, 480) if side == "front" else (884, 210, 520)
            save(f"{number}-{line_name}-culture-tee", n, printed_on(im, shade, art, *place, name == "black"))


# ---------------------------------------------------------------- records
def record():
    """Sessions Vol. 01: the photo of Vol. 02 with its own sleeve and label (scripts/music-art.js)."""
    raw = read(os.path.join(SHOP, "05-sessions-vol-02", "main.png"))
    photo = lin(raw)
    music = os.path.join(HERE, "..", "public", "textures", "music")
    gy, gx = np.mgrid[0:H, 0:W].astype(np.float32)

    def paper_light(where):
        """The lamp's light across the bare paper, and the paper's own grain where there is some to read."""
        ys, xs = np.nonzero(where)
        terms = lambda x, y: np.stack([np.ones_like(x), x, y, x * y, x * x, y * y], -1)
        fit = np.linalg.lstsq(terms(xs / W, ys / H), photo[ys, xs], rcond=None)[0]
        return np.einsum("hwk,kc->hwc", terms(gx / W, gy / H), fit).astype(np.float32)

    def laid(name, quad):
        art = lin(read(os.path.join(music, name + ".webp")))
        h, w = art.shape[:2]
        return warp(art, cv2.getPerspectiveTransform(np.float32([(0, 0), (w, 0), (w, h), (0, h)]), np.float32(quad)))

    rng = np.random.default_rng(9)
    grain = cv2.GaussianBlur(rng.normal(0, 1, (H, W)).astype(np.float32), (0, 0), 0.8)[..., None]
    bright = cv2.erode((cv2.GaussianBlur(raw, (0, 0), 1)[..., 1] > 0.66).astype(np.uint8), np.ones((9, 9), np.uint8)) > 0
    out = photo
    sleeve = [(323, 126), (1061, 126), (1061, 894), (323, 894)]
    # The board's worn rim is the photo's, but where the old print ran onto it.
    rim = cv2.GaussianBlur(polygon([(329, 132), (1056, 132), (1056, 889), (329, 889)], 0.5), (0, 0), 1.6)
    rim = np.maximum(rim, polygon([(900, 126.5), (1060.5, 126.5), (1060.5, 893), (362, 893), (362, 870), (900, 870)], 0.8))
    disc = ellipse(1130, 517, 115, 128.5) * (gx > 1064.5)
    for name, quad, mask, where in [
        ("sessions-01", sleeve, rim, bright & (gx > 335) & (gx < 780) & (gy > 135) & (gy < 700)),
        ("label-01", [(1130 - 130, 517 - 130), (1130 + 130, 517 - 130), (1130 + 130, 517 + 130), (1130 - 130, 517 + 130)], disc, bright & (gx > 1068) & (disc > 0.99)),
    ]:
        art = laid(name, quad)
        paper = np.percentile(art[mask > 0.99], 90, axis=0)
        light = paper_light(where)
        ink = art / paper
        # Black ink on card still gives a little light back.
        lit = light * np.clip(ink, 0, 1.05) + 0.006 * (1 - np.clip(ink, 0, 1))
        out = mix(out, lit * (1 + grain * 0.022), mask)
    save("24-sessions-vol-01", 1, out)


def floor():
    """The same ground with nothing on it, under the setups of components/store/SetupPicture."""
    folder = os.path.join(SHOP, "13-desktop-culture-hoodie")
    plate = bare_floor(folder)
    small = cv2.resize(plate[: round(W * 658 / 1200)], (1200, 658), interpolation=cv2.INTER_AREA)
    cv2.imwrite(os.path.join(HERE, "..", "public", "shop", "setup", "backdrop.jpg"), (srgb(small) * 255 + 0.5).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 84])


MAKE = {"trucks": trucks, "wheels": wheels, "decks": decks, "hoodies": hoodies, "tees": tees, "desktop-tee": lambda: tees("desktop"), "record": record, "floor": floor}
if __name__ == "__main__":
    for name in sys.argv[1:] or MAKE:
        MAKE[name]()
        print(name, "ok")
