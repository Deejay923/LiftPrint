"""Renders the LiftPrint icon (concept E: coarse grid + orange glow) to the app's icon PNGs.

Geometry is in the 108-unit adaptive-icon grid used by the concept SVG, so the whorl
(outer ring radius 32 + stroke) stays inside Android's 66-unit safe circle.
Usage: python make_icon.py <assets-dir> <preview-dir>
"""
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

OUT, PREVIEW = Path(sys.argv[1]), Path(sys.argv[2])
FINAL = 1024
SS = 4  # supersampling
N = FINAL * SS
U = N / 108  # pixels per unit

NAVY = (10, 33, 82)  # #0A2152
ORANGE = (255, 122, 26)  # #FF7A1A
WHITE = (255, 255, 255)

RINGS = [  # radius, dasharray, rotation (deg, clockwise), as in the SVG
    (32, [150, 18, 22, 12], -70),
    (25, [110, 14, 30, 10], 20),
    (18, [80, 12], -140),
    (11, [50, 19], 60),
]
STROKE = 2.6
DOT = 4.5
# Launchers show the middle 72 of 108 units; at full size the whorl would nearly touch the mask.
SCALE = 0.78


def px(v):
    return v * U


def background() -> Image.Image:
    yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
    c = N / 2
    # objectBoundingBox radial gradient, r = 55% of the 108-unit box
    t = np.sqrt((xx - c) ** 2 + (yy - c) ** 2) / (0.36 * N)
    # Orange fading straight into navy passes through grey (they're complementary), so the
    # glow runs orange -> deep ember red -> navy, which stays warm all the way out.
    EMBER = (150, 40, 38)
    stops = [0.0, 0.28, 0.72, 1.0]
    img = np.empty((N, N, 3), np.float32)
    for i in range(3):
        img[..., i] = np.interp(t, stops, [ORANGE[i] * 0.92 + NAVY[i] * 0.08, EMBER[i], NAVY[i], NAVY[i]])
    bg = Image.fromarray(img.clip(0, 255).astype(np.uint8), 'RGB').convert('RGBA')
    # Coarse grid: lines every 18 units, white at 20%, 1.1 units wide.
    grid = Image.new('RGBA', (N, N), (0, 0, 0, 0))
    g = ImageDraw.Draw(grid)
    w = px(1.1)
    for k in range(0, 109, 18):
        p = px(k)
        g.rectangle([p - w / 2, 0, p + w / 2, N], fill=(255, 255, 255, 51))
        g.rectangle([0, p - w / 2, N, p + w / 2], fill=(255, 255, 255, 51))
    return Image.alpha_composite(bg, grid)


def whorl(color, dot_color) -> Image.Image:
    img = Image.new('RGBA', (N, N), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    c = N / 2
    w = px(STROKE)
    for r0, dashes0, rot in RINGS:
        r = r0 * SCALE
        dashes = [x * SCALE for x in dashes0]
        circ = 2 * math.pi * r
        R = px(r)
        box = [c - R - w / 2, c - R - w / 2, c + R + w / 2, c + R + w / 2]
        pos, i = 0.0, 0
        while pos < circ - 1e-6:
            length = dashes[i % len(dashes)]
            if i % 2 == 0:  # a dash
                end = min(pos + length, circ)
                a0 = rot + pos / circ * 360
                a1 = rot + end / circ * 360
                d.arc(box, a0, a1, fill=color, width=round(w))
                for a in (a0, a1):  # round caps
                    x = c + R * math.cos(math.radians(a))
                    y = c + R * math.sin(math.radians(a))
                    d.ellipse([x - w / 2, y - w / 2, x + w / 2, y + w / 2], fill=color)
            pos += length
            i += 1
    D = px(DOT * 0.9)
    d.ellipse([c - D, c - D, c + D, c + D], fill=dot_color)
    return img


def down(img: Image.Image, size=FINAL) -> Image.Image:
    return img.resize((size, size), Image.LANCZOS)


bg = background()
fg = whorl(WHITE + (255,), WHITE + (255,))
mono = whorl(WHITE + (255,), WHITE + (255,))
full = Image.alpha_composite(bg, fg)

down(bg).convert('RGB').save(OUT / 'android-icon-background.png')
down(fg).save(OUT / 'android-icon-foreground.png')
down(mono).save(OUT / 'android-icon-monochrome.png')
down(full).convert('RGB').save(OUT / 'icon.png')
down(full, 48).save(OUT / 'favicon.png')

# Status-bar notification icon: the white whorl cropped tight (the adaptive monochrome keeps a
# safe-zone margin that would look tiny in the status bar). Used by expo-notifications in app.json.
_m = down(mono)
_l, _t, _r, _b = _m.getbbox()
_pad = int((_r - _l) * 0.06)
_m.crop((_l - _pad, _t - _pad, _r + _pad, _b + _pad)).resize((96, 96), Image.LANCZOS).save(OUT / 'notification-icon.png')

# Preview: the icon as Android masks it, at launcher sizes, on black.
PREVIEW.mkdir(parents=True, exist_ok=True)
sheet = Image.new('RGB', (760, 300), (0, 0, 0))
x = 30
for size in (220, 112, 56, 40):
    icon = down(full, size * 3).resize((size, size), Image.LANCZOS)
    # Launchers show the middle 72/108 of the layers, masked to a circle.
    crop = int(size * 3 * 18 / 108)
    vis = down(full, size * 3).crop((crop, crop, size * 3 - crop, size * 3 - crop)).resize((size, size), Image.LANCZOS)
    mask = Image.new('L', (size * 4, size * 4), 0)
    ImageDraw.Draw(mask).ellipse([0, 0, size * 4 - 1, size * 4 - 1], fill=255)
    mask = mask.resize((size, size), Image.LANCZOS)
    sheet.paste(vis, (x, 150 - size // 2), mask)
    x += size + 40
sheet.save(PREVIEW / 'liftprint-icon-preview.png')
print('done')
