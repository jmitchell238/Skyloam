"""Draws the app icons: a floating stone isle with a blossom tree, in small isometric blocks. Needs Pillow."""
import math, os, sys
from PIL import Image, ImageDraw, ImageFilter
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '..', 'icons')

def rnd(*k):
    h = 2166136261
    for v in k: h = ((h ^ (v & 0xffffffff)) * 16777619) & 0xffffffff
    h ^= h >> 13; h = h * 1274126177 & 0xffffffff
    return ((h ^ (h >> 16)) & 1023) / 1023

def isle():
    b = {}
    for x in range(-7, 8):
        for z in range(-7, 8):
            d = math.hypot(x, z) + rnd(x, z, 3) * 1.3
            if d > 7: continue
            deep = int((7.2 - d) * 1.15 + rnd(x, z, 9) * 1.6)
            for y in range(-deep, 1): b[x, y, z] = 'moss' if y == 0 else 'soil' if y == -1 else 'stone'
    for y in range(1, 6): b[-1, y, -1] = 'wood'
    for x in range(-6, 5):
        for y in range(4, 11):
            for z in range(-6, 5):
                d = math.hypot((x + 1) / 4.4, (y - 7) / 2.7, (z + 1) / 4.4)
                if d + rnd(x, y, z) * .22 < 1: b[x, y, z] = 'bloom'
    b[4, 1, 2] = b[2, 1, 5] = 'lamp'
    return b

COL = {'moss': (150, 178, 62), 'soil': (134, 92, 58), 'stone': (150, 158, 168), 'wood': (112, 74, 52), 'bloom': (244, 136, 160), 'lamp': (255, 205, 96)}

def draw(size, scale=1.0):
    S = size * 3; im = Image.new('RGB', (S, S)); d = ImageDraw.Draw(im)
    for y in range(S):
        t = y / S; a, m, c = (58, 132, 190), (156, 212, 236), (255, 214, 150)
        q = [a[i] + (m[i] - a[i]) * t / .62 for i in range(3)] if t < .62 else [m[i] + (c[i] - m[i]) * (t - .62) / .38 for i in range(3)]
        d.line([(0, y), (S, y)], fill=tuple(int(v) for v in q))
    glow = Image.new('RGB', (S, S)); g = ImageDraw.Draw(glow); g.ellipse([S * .56, S * .04, S * .98, S * .46], fill=(255, 226, 150)); glow = glow.filter(ImageFilter.GaussianBlur(S * .07))
    im = Image.composite(Image.new('RGB', (S, S), (255, 246, 214)), im, glow.convert('L')); d = ImageDraw.Draw(im)
    u = S * .0365 * scale; ox, oy = S * .5, S * .56; B = isle()
    def P(x, y, z): return (ox + (x - z) * u * .866, oy + (x + z) * u * .5 - y * u)
    for (x, y, z), k in sorted(B.items(), key=lambda e: (e[0][0] + e[0][2] + e[0][1], e[0][1])):
        n = .88 + rnd(x, y, z, 5) * .24; dark = 1 - max(0, -y) * .028; c = COL[k]
        def f(s): return tuple(min(255, int(v * s * n * dark)) for v in c)
        if (x, y + 1, z) not in B: d.polygon([P(x, y + 1, z), P(x + 1, y + 1, z), P(x + 1, y + 1, z + 1), P(x, y + 1, z + 1)], fill=f(1.1))
        if (x + 1, y, z) not in B: d.polygon([P(x + 1, y, z), P(x + 1, y + 1, z), P(x + 1, y + 1, z + 1), P(x + 1, y, z + 1)], fill=f(.86))
        if (x, y, z + 1) not in B: d.polygon([P(x, y, z + 1), P(x, y + 1, z + 1), P(x + 1, y + 1, z + 1), P(x + 1, y, z + 1)], fill=f(.62))
    return im.resize((size, size), Image.LANCZOS)

os.makedirs(OUT, exist_ok=True)
big = draw(1024)
for n in (180, 192, 512): big.resize((n, n), Image.LANCZOS).save(os.path.join(OUT, f'icon-{n}.png'), optimize=True)
draw(1024, .78).resize((512, 512), Image.LANCZOS).save(os.path.join(OUT, 'maskable-512.png'), optimize=True)
