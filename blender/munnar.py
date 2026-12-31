"""Munnar: long low houses under sweeping red-tile roofs."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from house_tools import *

reset()
Kit.skinned = True
TILE, TILE2, WASH, LATERITE = 0xa4513a, 0x8f4432, 0xeee6d2, 0xa8603f


def hip(k, w, d, y, rise, cols, lod, inset=0.55):
    """Hipped roof in overlapping courses of clay tile."""
    n = 6 if lod == 0 else 1
    W, D = w / 2, d / 2
    iw = W - D * inset * 1.5
    for i in range(n):
        a, b = i / n, (i + 1) / n
        lap = 0.07 if lod == 0 else 0
        def edge(t, up=0.0):
            x, z = W + (iw - W) * t, D * (1 - t)
            h = y + rise * t ** 0.92 + up
            return [(-x, h, z), (x, h, z), (x, h, -z), (-x, h, -z)]
        lo, hi = edge(a, lap), edge(min(1, b * 1.0), lap * 0.4)
        k.add(lo + hi, [[j, (j + 1) % 4, 4 + (j + 1) % 4, 4 + j] for j in range(4)], cols[i % 2], rough=0.85, skin='slate')
        if lod == 0:
            k.add([(p[0], p[1] - 0.09, p[2]) for p in lo] + lo, [[j, (j + 1) % 4, 4 + (j + 1) % 4, 4 + j] for j in range(4)], cols[1], rough=0.85)
    e = [(-W, y, D), (W, y, D), (W, y, -D), (-W, y, -D)]
    k.add(e, [[3, 2, 1, 0]], WOOD2, **wood)
    k.box((iw * 2 + 0.3, 0.18, 0.3), (0, y + rise + 0.03, 0), cols[1], bevel=0.04, rough=0.85)
    if lod == 0:
        for sx in (-1, 1):
            for sz in (-1, 1):
                k.tube([(sx * W, y + 0.12, sz * D), (sx * iw, y + rise + 0.06, 0)], 0.1, cols[1], 5, caps=False, rough=0.85)


def home_kerala(lod):
    k = Kit(f'home_kerala_LOD{lod}')
    w, d = 8.4, 5.6
    plinth(k, w + 0.9, d + 1.9, courses=lod == 0)
    k.box((w + 0.9, 0.5, d + 1.9), (0, 0.1, 0.15), LATERITE, rough=0.95, skin='stone')
    k.box((w, 2.45, d), (0, 1.55, 0), WASH, rough=0.9)
    k.box((w + 0.03, 0.55, d + 0.03), (0, 0.62, 0), 0x2f6f73, rough=0.88)
    k.m = Matrix.Translation((0, 0, 0.25))
    hip(k, w + 1.9, d + 2.7, 2.72, 2.5, (TILE, TILE2), lod)
    k.m = Matrix.Identity(4)
    f = d / 2
    if lod == 0:
        # A gable-let at the front, slatted for air.
        k.m = Matrix.Translation((0, 3.55, f + 0.1))
        k.add([(-1.25, 0, 0.75), (1.25, 0, 0.75), (0, 1.25, 0.75)], [[0, 1, 2]], WOOD, **wood)
        for i in range(5):
            k.box((2.1 - i * 0.4, 0.05, 0.06), (0, 0.14 + i * 0.2, 0.79), WOODL, **wood)
        for s in (1, -1):
            k.add([(s * 1.6, -0.28, 1.05), (0, 1.48, 1.05), (0, 1.48, -1.3), (s * 1.6, -0.28, -0.4)], [[0, 1, 2, 3] if s > 0 else [3, 2, 1, 0]], TILE, rough=0.85, skin='slate')
        k.m = Matrix.Identity(4)
        z = f + 0.95
        for x in (-4.1, -2.0, 2.0, 4.1):
            k.lathe([(0.2, 0), (0.2, 0.25), (0.12, 0.35), (0.10, 1.9), (0.17, 2.05), (0.17, 2.3)], (x, 0.35, z), (0, 1, 0), WASH, 8, rough=0.85)
        k.box((2.0, 0.5, 0.28), (-3.05, 0.6, z), WASH, rough=0.9)
        k.box((2.0, 0.5, 0.28), (3.05, 0.6, z), WASH, rough=0.9)
        k.box((2.05, 0.07, 0.36), (-3.05, 0.88, z), MAROON, rough=0.7)
        k.box((2.05, 0.07, 0.36), (3.05, 0.88, z), MAROON, rough=0.7)
        door(k, (0, 0.35, f + 0.03), 1.2, 2.05, WOOD)
        for x in (-2.7, 2.7):
            window(k, (x, 1.75, f + 0.03), 1.35, 1.15, WOOD)
            k.box((1.75, 0.09, 0.14), (x, 2.45, f + 0.08), WOOD2, **wood)
        for e in (1, -1):
            for zz in (-1.3, 1.1):
                window(k, (e * w / 2, 1.75, zz), 1.1, 1.05, WOOD, y=90 * e, panes=False)
        for i in range(3):
            k.box((1.9, 0.16, 0.36), (0, 0.24 - i * 0.18, f + 1.35 + i * 0.32), LATERITE, rough=0.95, skin='stone')
        # A brass lamp on the step, and tulsi in its painted planter.
        k.lathe([(0.12, 0), (0.05, 0.1), (0.03, 0.5), (0.11, 0.56), (0, 0.58)], (0.8, 0.35, z), (0, 1, 0), 0xc79a45, 8, rough=0.35)
        k.box((0.6, 0.8, 0.6), (-3.4, 0.4, f + 2.0), 0xd9694a, bevel=0.05, rough=0.85)
        k.ball((-3.4, 1.02, f + 2.0), (0.32, 0.32, 0.32), 0x4f7a33, 7, 5, rough=0.95)
        for i in range(5):
            k.ball((-3.9 + i * 0.42 + (4.4 if i > 2 else 0), 0.62, f + 1.4), (0.22, 0.24, 0.2), [0x4f7a33, 0x5f8a3b][i % 2], 6, 4, rough=0.95)
    else:
        for x in (-2.7, 2.7):
            window(k, (x, 1.75, f + 0.03), 1.35, 1.15, WOOD, panes=False)
        k.box((1.3, 2.05, 0.05), (0, 1.35, f + 0.03), WOOD, **wood)
        for x in (-4.1, 4.1):
            k.box((0.22, 2.3, 0.22), (x, 1.5, f + 0.95), WASH, rough=0.85)
    return k.build(ao=0.5 if lod == 0 else 0.3, ao_dist=1.4)


finish('munnar', (home_kerala,))
