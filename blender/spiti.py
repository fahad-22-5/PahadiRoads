"""Spiti: mud-brick houses under flat roofs edged with stacked fuel, a gompa, and chortens.
Buildings face +z (the road); floor at y = 0 with a stone plinth below."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from house_tools import *

reset()
Kit.skinned = True
LIME, LIME2, OCHRE, MADDER, INK = 0xd8cfba, 0xc8bda4, 0x96523a, 0x74342a, 0x2a2624
GOLD = 0xb58a3c
lime = dict(rough=0.93)


def wall(k, w, h, d, at, col, lean=0.93):
    """Rammed earth: thick at the foot, leaning in."""
    k.box((w, h, d), at, col, taper=lean, bevel=0.05, **lime)


def slot(k, at, w, h, y=0, panes=True, frill=True):
    """Tibetan window: black surround wider at the bottom, timber lintel, cloth valance."""
    m = k.m
    k.m = m @ place(at, y=y)
    b, t = w / 2 + 0.22, w / 2 + 0.11
    k.add([(-b, -h / 2 - 0.14, 0.03), (b, -h / 2 - 0.14, 0.03), (t, h / 2 + 0.08, 0.03), (-t, h / 2 + 0.08, 0.03)], [[0, 1, 2, 3]], INK, rough=0.7, skin='none')
    window(k, (0, 0, 0.05), w, h, WOOD2, panes=panes)
    k.box((w + 0.56, 0.12, 0.26), (0, h / 2 + 0.18, 0.1), WOOD, **wood)
    k.box((w + 0.44, 0.09, 0.2), (0, h / 2 + 0.28, 0.08), MADDER, rough=0.8)
    if frill:
        for i, c in enumerate((0xf0ece0, 0x2f62a8, 0xc23a2e, 0xe7b02f)):
            x = -w / 2 + (i + 0.5) * w / 4
            k.add([(x - w / 8, h / 2 + 0.12, 0.24), (x + w / 8, h / 2 + 0.12, 0.24), (x + w / 8, h / 2 - 0.10, 0.25), (x - w / 8, h / 2 - 0.10, 0.25)], [[0, 3, 2, 1]], mixc(hexlin(c), (0.5, 0.47, 0.42), 0.25), rough=0.9, wave=True, skin='cloth')
    k.m = m


def twigs(k, L, y, z):
    """Willow cut in autumn and laid along the edge, butt ends out."""
    s = 1 if z > 0 else -1
    n = round(L / 0.055)
    for i in range(n):
        x = -L / 2 + L * (i + k.rnd.random()) / n
        h = y + k.rnd.uniform(0.02, 0.27)
        r = k.rnd.uniform(0.012, 0.026)
        g = k.rnd.uniform(0.65, 1.25)
        o = abs(z) * 0.97 + 0.20 + k.rnd.uniform(0.0, 0.10)
        q = [(x - r, h - r, o * s), (x + r, h - r, o * s), (x + r, h + r, o * s), (x - r, h + r, o * s)]
        b = [(p[0] + k.rnd.uniform(-0.05, 0.05), p[1], p[2] - 0.22 * s) for p in q]
        k.add(q + b, [[0, 1, 2, 3], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]], tuple(v * g for v in hexlin(0x7d6248)), rough=0.95, skin='bark')


def parapet(k, w, d, y, lod, col=MADDER):
    """Willow twigs and dung cakes drying along the roof's edge."""
    for z in (-d / 2, d / 2):
        k.box((w + 0.24, 0.16, 0.5), (0, y + 0.06, z * 0.985), WOOD2, **wood)
        k.box((w + 0.1, 0.3, 0.42), (0, y + 0.28, z * 0.97), 0x6d5138, rough=0.95, skin='bark')
        if not lod:
            twigs(k, w, y + 0.13, z)
    for x in (-w / 2, w / 2):
        k.box((0.5, 0.16, d), (x * 0.985, y + 0.06, 0), WOOD2, **wood)
        k.box((0.42, 0.3, d - 0.4), (x * 0.97, y + 0.28, 0), 0x6d5138, rough=0.95, skin='bark')
        if not lod:
            m = k.m
            k.m = m @ rot(y=90)
            twigs(k, d - 0.5, y + 0.13, x)
            k.m = m


def pole(k, x, z, y, h):
    """Prayer flag on a roof corner."""
    k.cyl((x, y + h / 2, z), (0, 1, 0), 0.035, h, WOODL, 5, **wood)
    for i in range(5):
        c = FLAGS[i]
        k.add([(x, y + h - 0.1 - i * 0.24, z), (x + 0.5, y + h - 0.16 - i * 0.24, z + 0.04), (x + 0.5, y + h - 0.38 - i * 0.24, z + 0.04), (x, y + h - 0.32 - i * 0.24, z)], [[0, 3, 2, 1]], c, rough=0.9, wave=True)


def home_spiti(lod):
    k = Kit(f'home_spiti_LOD{lod}')
    w, d = 7.6, 6.2
    plinth(k, w + 0.7, d + 0.7, courses=lod == 0)
    wall(k, w, 2.75, d, (0, 1.375, 0), LIME)
    k.box((w * 0.94, 0.14, d * 0.94), (0, 2.8, 0), 0xb9a488, **lime)
    wall(k, 4.6, 2.5, d * 0.9, (-1.2, 4.1, -0.1), LIME, 0.94)
    # A band of red ochre keeps bad luck out.
    k.m = Matrix.Translation((-1.2, 0, -0.1))
    k.box((4.4, 0.34, d * 0.9 * 0.955), (0, 5.14, 0), MADDER, rough=0.9)
    parapet(k, 4.45, d * 0.87, 5.35, lod)
    k.m = Matrix.Identity(4)
    if lod == 0:
        k.m = Matrix.Translation((2.45, 0, 0))
        k.box((2.5, 0.28, 0.4), (0, 2.98, d / 2 * 0.90), 0x6d5138, rough=0.95, skin='bark')
        k.box((0.4, 0.28, d * 0.84), (1.05, 2.98, 0), 0x6d5138, rough=0.95, skin='bark')
        k.m = Matrix.Identity(4)
        f = d / 2 * 0.975
        door(k, (0.9, 0.05, f + 0.02), 1.05, 1.95, MADDER)
        k.box((1.7, 0.14, 0.6), (0.9, 2.2, f + 0.2), WOOD, **wood)
        slot(k, (-2.1, 1.55, f), 1.05, 0.95)
        slot(k, (2.75, 1.55, f), 0.8, 0.85)
        slot(k, (-2.4, 4.1, d * 0.45 * 0.985 - 0.12), 1.15, 1.05)
        slot(k, (-0.2, 4.1, d * 0.45 * 0.985 - 0.12), 1.15, 1.05)
        slot(k, (-w / 2 * 0.975, 1.6, 0.2), 0.8, 0.8, y=-90)
        slot(k, (w / 2 * 0.975, 1.6, 0.2), 0.8, 0.8, y=90)
        pole(k, -3.1, -2.4, 5.5, 2.4)
        signboard(k, 'tashi', (0.9, 2.62, f + 0.28), 1.9, 0.475)
        ware(k, 'gas', (1.95, 0.03, f + 0.3), 0)
        ware(k, 'basket', (-0.2, 0.03, f + 0.35), 0, 1.7)
        ware(k, 'can', (-0.75, 0.03, f + 0.3), 20)
        ware(k, 'chair', (-3.1, 0.03, f + 0.45), 15)
        for i in range(3):
            plant(k, ((-1.35, 0.15, 3.3)[i], 0.03, f + 0.35), 0.4, seed=40 + i, bloom=[0xc07a30, 0xa8303e][i % 2])
        tank(k, (2.9, 2.87, 1.9), 0.42, 0.75, legs=False)
        firewood(k, (-w / 2 - 0.3, 0.02, -1.4), 2.2, 0.9, y=-90, seed=21)
        dish(k, (1.5, 2.87, 2.2), 20)
        # Ladder to the upper roof, and a stack of fodder.
        for s in (-0.22, 0.22):
            k.box((0.07, 3.0, 0.07), (1.75 + s, 4.1, -0.9), WOODL, z=0, x=-12, **wood)
        for i in range(7):
            k.box((0.5, 0.05, 0.06), (1.75, 2.95 + i * 0.38, -0.66 - i * 0.081), WOODL, **wood)
        for i in range(5):
            k.ball((2.7 + 0.25 * (i % 2), 3.15 + 0.22 * (i // 2), -1.9 + i * 0.4), (0.5, 0.34, 0.4), 0xa8954f, 8, 5, rough=0.95)
    else:
        for x, y in ((-2.1, 1.55), (2.7, 1.55), (-2.4, 4.1), (-0.2, 4.1)):
            k.box((1.2, 1.2, 0.05), (x, y, d / 2 * (0.965 if y < 3 else 0.86)), INK, rough=0.7)
    return k.build(ao=0.5 if lod == 0 else 0.3, ao_dist=1.5)


def gompa(lod):
    """The monastery: whitewash and madder in stacked blocks, gilded finials along the roof."""
    k = Kit(f'gompa_LOD{lod}')
    w, d = 11.6, 8.8
    plinth(k, w + 1.2, d + 1.4, down=3.4, courses=lod == 0)
    wall(k, w, 3.5, d, (0, 1.75, 0), LIME)
    k.box((w * 0.95, 0.5, d * 0.955), (0, 3.3, 0), MADDER, rough=0.92)
    k.box((w * 0.99, 0.12, d * 0.99), (0, 3.6, 0), WOOD2, **wood)
    wall(k, 7.4, 3.3, d * 0.72, (0, 5.25, -0.9), OCHRE)
    k.m = Matrix.Translation((0, 0, -0.9))
    k.box((7.0, 0.62, d * 0.72 * 0.95), (0, 6.6, 0), 0x5a2a22, rough=0.95, skin='bark')
    k.box((7.5, 0.13, d * 0.74), (0, 6.98, 0), GOLD, **metal)
    wall(k, 3.4, 1.7, 3.0, (0, 7.85, 0), LIME)
    k.box((3.5, 0.14, 3.1), (0, 8.72, 0), GOLD, **metal)
    # Curved gilded roof over the shrine.
    for s in (1, -1):
        k.sheet(lambda u, v, s=s: ((u - 0.5) * 4.4, 8.78 + 1.25 * (1 - v) ** 1.7, s * v * 2.1), 1, 5 if lod == 0 else 2, GOLD, **metal)
    for s in (1, -1):
        k.add([(s * 2.0, 8.78, 1.9), (s * 2.0, 8.78, -1.9), (s * 2.0, 9.95, 0)], [[0, 1, 2] if s > 0 else [0, 2, 1]], MADDER, rough=0.9)
    k.m = Matrix.Identity(4)
    fr = d / 2 * 0.97
    if lod == 0:
        for x in (-2.0, 2.0):
            k.lathe([(0, 0), (0.16, 0), (0.12, 0.22), (0.2, 0.4), (0.07, 0.6), (0.1, 0.75), (0, 1.0)], (x, 9.95, -0.9), (0, 1, 0), GOLD, 14, **metal)
        # Wheel of the law between two deer, above the door.
        k.ring((0, 4.35, fr - 0.1), (0, 0, 1), 0.42, 0.06, GOLD, 24, 7, **metal)
        for i in range(4):
            k.box((0.05, 0.84, 0.05), (0, 4.35, fr - 0.1), GOLD, z=i * 45, **metal)
        for s in (-1, 1):
            k.ball((s * 0.95, 4.02, fr - 0.1), (0.32, 0.2, 0.14), GOLD, 14, 9, **metal)
            k.tube([(s * 0.72, 4.1, fr - 0.1), (s * 0.62, 4.45, fr - 0.1)], [0.09, 0.05], GOLD, 8, **metal)
            k.cyl((s * 3.3, 4.15, fr - 0.2), (0, 1, 0), 0.26, 1.1, GOLD, 16, **metal)
        # Porch: painted pillars, brackets and a white curtain with a knot of eternity.
        for x in (-1.9, -0.65, 0.65, 1.9):
            k.box((0.24, 2.4, 0.24), (x, 1.2, fr + 1.25), MADDER, bevel=0.02, **wood)
            k.box((0.95, 0.2, 0.3), (x, 2.42, fr + 1.25), TEAL, bevel=0.05, **wood)
            k.box((0.34, 0.12, 0.34), (x, 0.12, fr + 1.25), STONE, bevel=0.02, **stone)
        k.box((5.0, 0.26, 0.4), (0, 2.65, fr + 1.25), GOLD, rough=0.6)
        k.box((5.3, 0.16, 1.9), (0, 2.86, fr + 0.7), WOOD2, **wood)
        k.box((5.2, 0.34, 1.8), (0, 3.08, fr + 0.7), 0x5a2a22, rough=0.95, skin='bark')
        k.box((5.2, 0.3, 1.9), (0, -0.05, fr + 0.75), STONE, **masonry)
        printed(k, 'frieze', (0, 2.65, fr + 1.455), 5.0, 0.22, part=(0, 0, 0.75, 1))
        printed(k, 'frieze', (0, 6.98, d * 0.37 + 0.012), 7.4, 0.13)
        k.add([(-1.8, 2.5, fr + 1.42), (1.8, 2.5, fr + 1.42), (1.8, 1.75, fr + 1.45), (-1.8, 1.75, fr + 1.45)], [[0, 3, 2, 1]], 0xc9c2b2, rough=0.9, wave=True, skin='cloth')
        for y0, y1 in ((2.5, 2.42), (1.83, 1.75)):
            k.add([(-1.8, y0, fr + 1.455), (1.8, y0, fr + 1.455), (1.8, y1, fr + 1.46), (-1.8, y1, fr + 1.46)], [[0, 3, 2, 1]], 0x3a5578, rough=0.9, wave=True, skin='cloth')
        for i in range(3):
            for a in range(4):
                for b in (0.0, 0.09):
                    u, w_ = math.cos(a * math.pi / 2), math.sin(a * math.pi / 2)
                    x, y, q = (i - 1) * 1.1, 2.12, 0.17 - b
                    p = [(x + u * q, y + w_ * q), (x - w_ * q, y + u * q)]
                    o = 0.02
                    k.add([(p[0][0], p[0][1], fr + 1.462), (p[1][0], p[1][1], fr + 1.462), (p[1][0] * 1 + (x - p[1][0]) * 0.2, p[1][1] + (y - p[1][1]) * 0.2, fr + 1.462), (p[0][0] + (x - p[0][0]) * 0.2, p[0][1] + (y - p[0][1]) * 0.2, fr + 1.462)], [[0, 1, 2, 3]], 0x3a5578, rough=0.9, wave=True, skin='cloth')
        door(k, (0, 0.1, fr + 0.03), 1.6, 2.2, MADDER)
        for x in (-4.4, -3.2, 3.2, 4.4):
            slot(k, (x, 1.75, fr), 0.7, 1.25)
        for x in (-2.6, -0.9, 0.9, 2.6):
            slot(k, (x, 5.15, d * 0.36 * 0.975 - 0.9), 0.8, 1.15)
        for e in (1, -1):
            for z in (-2.2, 0.4):
                slot(k, (e * w / 2 * 0.973, 1.8, z), 0.75, 1.1, y=90 * e, frill=False)
        # Prayer wheels in a row beside the porch.
        for s in (-1, 1):
            k.box((2.3, 0.12, 0.5), (s * 4.0, 1.0 - 0.55, fr + 0.45), WOOD, **wood)
            for i in range(4):
                k.cyl((s * (3.15 + i * 0.56), 0.82, fr + 0.45), (0, 1, 0), 0.17, 0.5, [GOLD, MADDER][i % 2], 16, **metal)
        for x in (-5.0, 5.0):
            pole(k, x, -3.4, 3.7, 3.6)
        flags(k, (-5.2, 3.9, 3.6), (0, 9.2, 0.8), 0.5, 18, 0.32)
        flags(k, (0, 9.2, 0.8), (5.2, 3.9, 3.6), 0.5, 18, 0.32)
    else:
        for x in (-4.0, 4.0):
            k.box((1.8, 1.5, 0.05), (x, 1.75, fr), INK, rough=0.7)
        k.box((4.6, 2.4, 0.08), (0, 1.3, fr), MADDER, rough=0.8)
        k.box((5.2, 0.4, 1.8), (0, 3.0, fr + 0.7), 0x5a2019, rough=0.9)
        k.box((5.4, 1.3, 0.05), (0, 5.15, d * 0.36 * 0.96 - 0.9), INK, rough=0.7)
    return k.build(ao=0.5 if lod == 0 else 0.3, ao_dist=1.8)


def chorten(lod):
    """Whitewashed stupa on three steps, thirteen gilded rings, and a low mani wall beside it."""
    k = Kit(f'chorten_LOD{lod}')
    seg = 28 if lod == 0 else 10
    for i, (s, h) in enumerate(((3.3, 0.55), (2.8, 0.5), (2.35, 0.42))):
        k.box((s, h, s), (0, sum((0.55, 0.5, 0.42)[:i]) + h / 2 - (0.0 if i else 0.0), 0), [LIME, LIME2][i % 2], bevel=0.05, **lime)
    k.box((3.5, 1.6, 3.5), (0, -0.8, 0), STONE, **masonry)
    k.lathe([(0, 1.45), (0.92, 1.45), (1.0, 1.62), (1.07, 1.82), (1.12, 2.05), (1.13, 2.25), (1.09, 2.45), (0.98, 2.61), (0.82, 2.72), (0.6, 2.78), (0, 2.8)] if lod == 0 else [(0, 1.45), (0.92, 1.45), (1.12, 2.0), (1.08, 2.45), (0.72, 2.75), (0, 2.8)], (0, 0, 0), (0, 1, 0), LIME, seg, **lime)
    k.box((0.85, 0.42, 0.85), (0, 2.98, 0), LIME2, **lime)
    k.box((1.0, 0.08, 1.0), (0, 3.22, 0), MADDER, rough=0.85)
    if lod == 0:
        for i in range(9):
            r = 0.36 - i * 0.027
            k.cyl((0, 3.34 + i * 0.15, 0), (0, 1, 0), r, 0.10, GOLD, 18, **metal)
        k.cyl((0, 4.72, 0), (0, 1, 0), 0.34, 0.05, GOLD, 18, **metal)
        k.ball((0, 4.93, 0), 0.13, GOLD, 14, 9, **metal)
        k.box((0.5, 0.55, 0.05), (0, 2.12, 1.09), INK, rough=0.7)
        flags(k, (0, 4.7, 0), (3.4, 0.6, 2.3), 0.35, 14, 0.27)
        flags(k, (0, 4.7, 0), (-3.4, 0.6, 2.3), 0.35, 14, 0.27)
        # Mani stones: slabs carved and painted, leaning along the wall.
        rnd = random.Random(8)
        k.box((3.8, 1.1, 0.7), (3.2, 0.15, -1.3), STONE, **masonry)
        for i in range(13):
            k.box((rnd.uniform(0.3, 0.5), rnd.uniform(0.3, 0.5), 0.07), (1.5 + i * 0.28, 0.82, -1.3 + 0.18 * (i % 2)), [0x8a8078, 0x6f6a68, 0xa09282][i % 3], x=-14, z=rnd.uniform(-8, 8), **stone)
    else:
        k.cyl((0, 4.0, 0), (0, 1, 0), 0.34, 1.6, GOLD, 6, r2=0.12, **metal)
        k.box((3.8, 1.3, 0.7), (3.2, 0.25, -1.3), STONE, **masonry)
    return k.build(ao=0.45 if lod == 0 else 0.25, ao_dist=1.0)


finish('spiti', (home_spiti, gompa, chorten))
