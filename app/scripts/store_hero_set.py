"""The textures of the hero's set (scripts/store-hero.sh), into the folder given.

Everything comes from the shop's own art: the photos in ../Images/Shop, the
sleeves and deck graphics in public/textures. Only the concrete is somebody
else's (Poly Haven, CC0).
"""
import json
import os
import sys

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

OUT = sys.argv[1]
APP = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
PUBLIC = os.path.join(APP, "public")


def save(name, image):
    cv2.imwrite(os.path.join(OUT, name), np.clip(image, 0, 255).astype(np.uint8))


def shop(folder):
    return cv2.imread(os.path.join(APP, "..", "Images", "Shop", folder, "main.png"))


def straight(image, corners, w, h):
    """What a photo shows between four corners, seen from the front."""
    m = cv2.getPerspectiveTransform(np.float32(corners), np.float32([[0, 0], [w, 0], [w, h], [0, h]]))
    return cv2.warpPerspective(image, m, (w, h), flags=cv2.INTER_CUBIC)


def prints():
    save("poster.png", straight(shop("10-night-shift-poster"), [(516, 52), (1188, 54), (1202, 967), (501, 965)], 1400, 1960) * 1.12)
    tape = shop("11-night-shift-cassette")
    save("tape-front.png", straight(tape, [(545, 131), (1237, 178), (1235, 839), (545, 903)], 800, 872) * 1.25)
    save("tape-spine.png", straight(tape, [(483, 142), (543, 131), (543, 903), (485, 888)], 156, 872) * 1.25)
    for name, art in (("01", "sessions-01"), ("02", "sessions-02"), ("back-01", "sessions-01-back"), ("back-02", "sessions-02-back")):
        save(f"sleeve-{name}.png", cv2.imread(f"{PUBLIC}/textures/music/{art}.webp"))
    for name in ("02-classic-outline", "09-editorial-type"):
        a = cv2.imread(f"{PUBLIC}/textures/decks/{name}.webp")
        # The art's own worn ground goes on into the nose and tail, instead of a flat colour.
        up, down = a[266:386].copy(), a[-376:-266].copy()
        a[:266] = np.vstack([up[::-1], up, up[::-1]])[-266:]
        a[-266:] = np.vstack([down[::-1], down, down[::-1]])[:266]
        save(f"deck-{name}.png", a)


def cartridge():
    """Its label, traced from the small photo there is and drawn sharp."""
    c = cv2.imread(f"{APP}/scripts/blender/night-shift-label-source.jpg")[47:147, 106:248].astype(np.float32)
    u = cv2.GaussianBlur(cv2.resize(c, None, fx=12, fy=12, interpolation=cv2.INTER_CUBIC), (0, 0), 5)
    light = u.min(2)
    blue = np.clip((u[..., 0] - u[..., 2] - 70) / 6 + 0.5, 0, 1)[..., None]
    pale = np.clip((light - 118) / 7 + 0.5, 0, 1)[..., None]
    city = (np.arange(len(u))[:, None] > len(u) * 0.66) & (cv2.GaussianBlur(light, (0, 0), 14) < 176)
    out = np.float32([26, 24, 23]) * (1 - pale) + np.where(city[..., None], np.float32([150, 154, 158]), np.float32([214, 226, 232])) * pale
    save("cart-label.png", out * (1 - blue) + np.float32([250, 93, 22]) * blue)


def cartridge_close():
    """The same label for its own photo: the words set again, the moon and the city on their grid, as they were drawn."""
    k = 30  # px per 1/1000 of a metre
    w, h = int(81.2 * k), int(58.2 * k)
    small = cv2.imread(f"{APP}/scripts/blender/night-shift-label-source.jpg")[47:151, 104:250].astype(np.float32)
    im = Image.new("RGB", (w, h), (24, 25, 27))
    d = ImageDraw.Draw(im)
    pale, city, blue = (233, 228, 214), (156, 153, 148), (20, 74, 236)
    # The city: how high each column stands in the small photo, on a grid of its own pixels.
    cols, rows = 73, 52
    grid = cv2.resize(small, (cols, rows), interpolation=cv2.INTER_AREA)
    lit = grid.min(2) > 84
    cw, ch = w / cols, h / rows
    cell = lambda x, y, c: d.rectangle([round(x * cw), round(y * ch), round((x + 1) * cw) - 1, round((y + 1) * ch) - 1], fill=c)
    moon = (cols * 0.758, rows * 0.632, 7.4)
    for y in range(rows):
        for x in range(cols):
            if (x + 0.5 - moon[0]) ** 2 + ((y + 0.5 - moon[1]) * ch / cw) ** 2 < moon[2] ** 2:
                cell(x, y, pale)
    base = int(rows * 0.945)
    for x in range(2, cols - 1):
        near = abs(x + 0.5 - moon[0]) < 8.5
        # Under the moon the city is what is darker than it.
        col = lit[int(rows * 0.60) : base, x] if not near else (grid[int(rows * 0.60) : base, x].min(1) > 84) & (grid[int(rows * 0.60) : base, x].min(1) < 178)
        up = int(rows * 0.60) + int(np.argmax(col)) if col.any() else base - 2
        if near:
            # Low roofs there, and one tower that cuts into it.
            across = x - int(moon[0])
            up = int(rows * 0.80) - (4 if across in (1, 2) else 6 if across == 3 else 1 if across in (-5, -4, 6) else 0)
        for y in range(min(up, base - 2), base):
            cell(x, y, city)
    d.rectangle([w * 0.742, h * 0.108, w * 0.957, h * 0.2], fill=blue)
    im = im.filter(ImageFilter.GaussianBlur(0.8))
    face = ImageFont.truetype(f"{PUBLIC}/fonts/Anton-Regular.ttf", int(h * 0.285))
    for line, top in (("NIGHT", 0.07), ("SHIFT", 0.335)):
        word = Image.new("L", (int(w * 0.7), int(h * 0.42)), 0)
        ImageDraw.Draw(word).text((int(h * 0.09), 0), line, font=face, fill=255, stroke_width=3, stroke_fill=255)
        box = word.getbbox()
        lean = 0.17
        word = word.transform(word.size, Image.AFFINE, (1, lean, -lean * box[3], 0, 1, 0), Image.BICUBIC)
        box = word.getbbox()
        im.paste(Image.new("RGB", word.size, pale), (int(w * 0.067) - box[0], int(h * top) - box[1]), word)
    a = np.asarray(im)[..., ::-1].astype(np.float32)
    # Ink on paper that has been handled: specks and a little unevenness.
    rng = np.random.default_rng(4)
    soft = cv2.GaussianBlur(rng.normal(0, 1, (h, w)).astype(np.float32), (0, 0), 40)
    fine = cv2.GaussianBlur(rng.normal(0, 1, (h, w)).astype(np.float32), (0, 0), 1.6)
    a = a * (1 + soft / soft.std() * 0.025 + fine / fine.std() * 0.035)[..., None]
    alpha = Image.new("L", (w, h), 0)
    ImageDraw.Draw(alpha).rounded_rectangle([0, 0, w - 1, h - 1], int(2.2 * k), fill=255)
    save("cart-label-close.png", np.dstack([a, np.asarray(alpha)]))


def complete():
    """Classic Ivory with its label between the trucks, as in the shop's picture of the complete."""
    a = cv2.imread(os.path.join(APP, "..", "Images", "Skate_Arts", "01-classic-ivory.png")).astype(np.float32)
    h, w = a.shape[:2]
    big = cv2.resize(a, (1448, round(h * 1448 / w)), interpolation=cv2.INTER_CUBIC)
    bh = big.shape[0]
    y0, y1, x0, x1 = int(bh * 0.133), int(bh * 0.838), int(1448 * 0.252), int(1448 * 0.745)
    label = big[y0:y1, x0:x1]
    # The worn black around it, over the whole deck: its scratches, in snips
    # laid at random and turned about, so that nothing repeats or mirrors.
    H = 1448 * 4
    rng = np.random.default_rng(12)
    black = np.median(big[:, : int(1448 * 0.2)].reshape(-1, 3), axis=0)
    places = [(0, int(bh * 0.12), 0, 1448), (int(bh * 0.88), bh, 0, 1448), (0, bh, 0, int(1448 * 0.235)), (0, bh, int(1448 * 0.765), 1448)]
    worn = np.zeros((H, 1448, 3), np.float32)
    for _ in range(420):
        r0, r1, c0, c1 = places[rng.integers(4)]
        n = int(rng.integers(140, min(r1 - r0, c1 - c0, 340)))
        y, x = rng.integers(r0, r1 - n + 1), rng.integers(c0, c1 - n + 1)
        snip = np.rot90(np.clip(big[y : y + n, x : x + n] - black - 6, 0, None), rng.integers(4))
        yy, xx = np.mgrid[-1:1:n * 1j, -1:1:n * 1j]
        snip = snip * np.clip((1 - np.hypot(yy, xx)) * 3, 0, 1)[..., None]
        y, x = rng.integers(-n // 2, H - n // 2), rng.integers(-n // 2, 1448 - n // 2)
        t, l = max(-y, 0), max(-x, 0)
        cut = snip[t : H - y, l : 1448 - x]
        spot = worn[y + t : y + t + cut.shape[0], x + l : x + l + cut.shape[1]]
        np.maximum(spot, cut, out=spot)
    tall = black + worn * 0.8
    long = int(H * 0.318 / 0.8128)
    label = cv2.resize(label, (round(long * label.shape[1] / label.shape[0]), long), interpolation=cv2.INTER_AREA)
    top, left = (H - long) // 2, (1448 - label.shape[1]) // 2
    tall[top : top + long, left : left + label.shape[1]] = label
    save("deck-complete.png", tall)


def crate():
    """The perforated panels, metres to pixels: white is steel, black a hole."""
    k, pitch, r = 5000, 0.0135, 0.0036
    for name, w, h, slot in (("front", 0.42, 0.206, False), ("side", 0.32, 0.206, True)):
        im = Image.new("L", (int(w * k), int(h * k)), 255)
        d = ImageDraw.Draw(im)
        nx, ny = int((w - pitch) / pitch), int((h - pitch) / pitch)
        x0, y0 = (w - (nx - 1) * pitch) / 2, (h - (ny - 1) * pitch) / 2
        sx, sw, sy, sh = w / 2 - 0.065, 0.13, 0.03, 0.034
        for i in range(nx):
            for j in range(ny):
                x, y = x0 + i * pitch, y0 + j * pitch
                if not (slot and sx - pitch < x < sx + sw + pitch and y < sy + sh + pitch):
                    d.ellipse([(x - r) * k, (y - r) * k, (x + r) * k, (y + r) * k], fill=0)
        if slot:
            d.rounded_rectangle([sx * k, sy * k, (sx + sw) * k, (sy + sh) * k], sh * k / 2, fill=0)
        im.save(os.path.join(OUT, f"perf-{name}.png"))


# The keys, row by row: where the row is, then (legend, width, colour) or a gap. Colours: 0 beige, 1 grey, 2 cobalt.
one = lambda keys, tone=0: [(k, 1, tone) for k in keys]
ROWS = [
    (0, [("ESC", 1, 2), 1, *one(["F1", "F2", "F3", "F4"]), 0.5, *one(["F5", "F6", "F7", "F8"], 1), 0.5, *one(["F9", "F10", "F11", "F12"]), 0.25, *one(["PRTSC", "SCRLK", "PAUSE"], 1)]),
    (1.25, [*one("`1234567890-="), ("BACKSPACE", 2, 1), 0.25, *one(["INS", "HOME", "PGUP"], 1)]),
    (2.25, [("TAB", 1.5, 1), *one("QWE"), ("R", 1, 2), *one("TYUIOP[]"), ("\\", 1.5, 0), 0.25, *one(["DEL", "END", "PGDN"], 1)]),
    (3.25, [("CAPS LOCK", 1.75, 1), *one("ASDFGHJKL;'"), ("ENTER", 2.25, 1)]),
    (4.25, [("SHIFT", 2.25, 1), *one("ZXCVBNM,./"), ("SHIFT", 2.75, 1), 1.25, ("up", 1, 1)]),
    (5.25, [("CTRL", 1.25, 1), ("WIN", 1.25, 1), ("ALT", 1.25, 1), ("", 6.25, 0), *[(k, 1.25, 1) for k in ("ALT", "WIN", "MENU", "CTRL")], 0.25, *one(["left", "down", "right"], 1)]),
]
TURN = {"up": 0, "right": 90, "down": 180, "left": 270}


def keys():
    im = Image.new("L", (1825, 625), 0)
    d = ImageDraw.Draw(im)
    out = []
    for y, row in ROWS:
        x = 0
        for key in row:
            if not isinstance(key, tuple):
                x += key
                continue
            text, w, tone = key
            out.append((x, y, w, tone))
            cx, cy = (x + w / 2) * 100, (y + 0.44) * 100
            if text in TURN:
                c, s = np.cos(np.radians(TURN[text])), np.sin(np.radians(TURN[text]))
                d.polygon([(cx + c * a - s * b, cy + s * a + c * b) for a, b in ((0, -12), (12, 10), (-12, 10))], fill=255)
            elif text:
                size = 34 if len(text) == 1 else 21 if len(text) < 4 else 17 if w < 1.2 else 20
                d.text((cx, cy), text, font=ImageFont.truetype("/System/Library/Fonts/Supplemental/Arial Bold.ttf", size), fill=255, anchor="mm")
            if text == "R":
                d.rectangle([cx - 21, cy - 21, cx + 21, cy + 21], outline=255, width=4)
            x += w
    im.save(os.path.join(OUT, "legends.png"))
    json.dump(out, open(os.path.join(OUT, "keys.json"), "w"))


prints()
cartridge()
cartridge_close()
complete()
crate()
keys()
