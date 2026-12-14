"""Draws the figure JSON from render-figures.mts as a contact sheet PNG (start | middle | end).

Usage: python scripts/render_figures.py figs.json sheet.png [slug ...]
Only for checking poses by eye; the app draws them with react-native-svg.
"""
import json
import re
import sys

from PIL import Image, ImageDraw, ImageFont

import os
CELL_W, CELL_H, S = int(os.environ.get("CELL_W", 240)), int(os.environ.get("CELL_H", 200)), 2.0
INK, FAR, LOAD, SCENE, CABLE = (10, 33, 82), (140, 150, 170), (255, 122, 26), (190, 182, 170), (120, 120, 120)
TOK = re.compile(r"([MLa])\s*([-\d.]+),([-\d.]+)(?:\s+0 1,0\s+([-\d.]+),0)?")


def shapes(d):
    """Splits a path into polylines and circles (our circles are 'M x,y a r,r 0 1,0 2r,0 a ...')."""
    lines, circles, cur = [], [], None
    toks = TOK.findall(d)
    i = 0
    while i < len(toks):
        cmd, x, y, dx = toks[i]
        x, y = float(x), float(y)
        if cmd == 'M':
            if i + 1 < len(toks) and toks[i + 1][0] == 'a':
                r = float(toks[i + 1][1])
                circles.append((x + r, y, r))
                i += 3
                cur = None
                continue
            cur = [(x, y)]
            lines.append(cur)
        elif cmd == 'L' and cur is not None:
            cur.append((x, y))
        i += 1
    return lines, circles


def main():
    data = json.load(open(sys.argv[1]))
    slugs = sys.argv[3:] or list(data)
    img = Image.new('RGB', (CELL_W * 3, CELL_H * len(slugs)), (251, 249, 246))
    dr = ImageDraw.Draw(img)
    for row, slug in enumerate(slugs):
        f = data[slug]
        bx, by, bw, bh = f['bounds']
        k = min(CELL_W / bw, (CELL_H - 16) / bh)
        for col, fr in enumerate(f['frames']):
            ox, oy = col * CELL_W, row * CELL_H + 16

            def P(p):
                return (ox + (p[0] - bx) * k, oy + (p[1] - by) * k)

            def stroke(d, color, w):
                lines, circles = shapes(d)
                for pts in lines:
                    q = [P(p) for p in pts]
                    dr.line(q, fill=color, width=max(1, int(w * k)), joint='curve')
                    for p in q:
                        r = w * k / 2
                        dr.ellipse([p[0] - r, p[1] - r, p[0] + r, p[1] + r], fill=color)
                for cx, cy, r in circles:
                    c = P((cx, cy))
                    dr.ellipse([c[0] - r * k, c[1] - r * k, c[0] + r * k, c[1] + r * k], fill=color)

            if f['ground']:
                dr.line([P((bx, 96.5)), P((bx + bw, 96.5))], fill=SCENE, width=int(2 * k))
            stroke(f['scenery']['stroke'], SCENE, 3.5)
            stroke(f['scenery']['fill'], SCENE, 0)
            # boxes: 'M x,y h w v h h -w Z'
            for m in re.finditer(r"M([-\d.]+),([-\d.]+) h([-\d.]+) v([-\d.]+)", f['scenery']['fill']):
                x, y, w, h = map(float, m.groups())
                dr.rectangle([P((x, y)), P((x + w, y + h))], fill=SCENE)
            stroke(fr['far'], FAR, 5)
            stroke(fr['propFill'], LOAD, 0)
            for m in re.finditer(r"M([-\d.]+),([-\d.]+) h([-\d.]+) v([-\d.]+)", fr['propFill']):
                x, y, w, h = map(float, m.groups())
                dr.rectangle([P((x, y)), P((x + w, y + h))], fill=LOAD)
            stroke(fr['cable'], CABLE, 1.2)
            stroke(fr['near'], INK, 6)
            stroke(fr['head'], INK, 0)
            stroke(fr['propStroke'], LOAD, 3)
            dr.text((ox + 4, oy - 14), f"{slug}  {['start', 'mid', 'end'][col]}", fill=(0, 0, 0))
        dr.line([(0, row * CELL_H), (CELL_W * 3, row * CELL_H)], fill=(200, 200, 200))
    img.save(sys.argv[2])


main()
