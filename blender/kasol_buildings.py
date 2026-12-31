"""Timber cafes, guesthouses and homes of the Parvati valley, plus the hanging
bridge. Buildings face +z (the road); their floor is y = 0 and a stone plinth
runs below it so they can stand on sloping ground."""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from house_tools import *

reset()
Kit.skinned = True

def kathkuni(k, w, d, y0, y1, bands):
    """Himachal walling: courses of dressed stone laced with deodar beams."""
    h = (y1 - y0) / bands
    for i in range(bands):
        y = y0 + h * (i + 0.5)
        k.box((w, h * 0.7, d), (0, y - h * 0.15, 0), [STONE, 0x9b9284][i % 2], **stone)
        k.box((w + 0.09, h * 0.3, d + 0.09), (0, y + h * 0.35, 0), [WOOD, WOOD2][i % 2], **wood)


def cafe_deodar(lod):
    """Two storeys, balcony over the road, slate roof."""
    k = Kit(f'cafe_deodar_LOD{lod}')
    w, d = 8.4, 6.0
    plinth(k, w + 1.0, d + 1.8, courses=lod == 0)
    if lod == 0:
        kathkuni(k, w, d, 0.05, 2.75, 4)
    else:
        k.box((w, 2.7, d), (0, 1.4, 0), 0x877060, **stone)
    k.box((w + 1.2, 0.2, d + 2.4), (0, 2.85, 0.45), WOOD2, **wood)
    k.box((w, 2.35, d), (0, 4.1, 0), WOOD, **wood)
    gable(k, w, d + 1.2, 5.3, 2.1, 0.85, SLATE, SLATE2, rows=4 if lod == 0 else 1)
    if lod == 0:
        for i in range(12):
            k.box((0.05, 2.3, 0.04), (-w / 2 + 0.35 + i * 0.7, 4.1, d / 2 + 0.01), WOOD2, **wood)
        railing(k, (-w / 2 - 0.5, 0, d / 2 + 1.5), (w / 2 + 0.5, 0, d / 2 + 1.5), 2.95, WOODL, 15)
        for x in (-w / 2 - 0.45, -1.5, 1.5, w / 2 + 0.45):
            k.box((0.17, 5.8, 0.17), (x, 2.4, d / 2 + 1.45), WOOD, **wood)
        for x in (-2.7, 0.2, 2.8):
            window(k, (x, 4.2, d / 2 + 0.05), 1.25, 1.25, TEAL)
        window(k, (-2.6, 1.5, d / 2 + 0.06), 1.9, 1.25, TEAL)
        window(k, (2.8, 1.5, d / 2 + 0.06), 1.5, 1.25, TEAL)
        door(k, (0.35, 0.05, d / 2 + 0.06), 1.05, 2.1, TEAL)
        for e in (1, -1):
            window(k, (e * (w / 2 + 0.05), 4.2, 0), 1.2, 1.2, TEAL, y=90 * e, panes=False)
        signboard(k, 'DEODAR CAFE', (0, 2.72, d / 2 + 1.72), 3.7, 0.62, MAROON, 0xf6e3b0, 0.5)
        flags(k, (-w / 2 - 0.4, 5.2, d / 2 + 1.5), (w / 2 + 0.4, 5.2, d / 2 + 1.5), 0.35, 20, 0.3)
        bulbs(k, (-w / 2 - 0.4, 2.7, d / 2 + 1.5), (w / 2 + 0.4, 2.7, d / 2 + 1.5), 0.12, 9)
    else:
        for x in (-2.7, 0.2, 2.8):
            window(k, (x, 4.2, d / 2 + 0.05), 1.25, 1.25, TEAL, panes=False)
        k.box((w + 1, 0.7, 0.08), (0, 3.4, d / 2 + 1.5), WOODL, **wood)
        k.box((3.7, 0.62, 0.06), (0, 2.72, d / 2 + 1.72), MAROON, **wood)
    return k.build(ao=0.55 if lod == 0 else 0.3, ao_dist=1.6)


def cafe_river(lod):
    """Low open-fronted cafe with a deck, mural colours and floor cushions."""
    k = Kit(f'cafe_river_LOD{lod}')
    w, d = 7.6, 5.0
    plinth(k, w + 0.6, d + 4.0, courses=lod == 0)
    k.box((w + 0.8, 0.16, d + 4.2), (0, 0.02, 0.0), WOODL, **wood)
    back = -1.2
    k.box((w, 2.6, d - 1.6), (0, 1.4, back - 0.4), PLASTER, rough=0.9)
    k.box((w + 0.04, 0.75, d - 1.56), (0, 0.48, back - 0.4), TEAL, rough=0.85)
    k.m = Matrix.Translation((0, 0, back + 0.9))
    gable(k, w, d + 1.2, 2.75, 1.45, 0.6, 0x9c4a35, 0x853b2b, rows=4 if lod == 0 else 1, thick=0.07)
    k.m = Matrix.Identity(4)
    if lod == 0:
        front = d / 2 + 1.7
        for x in (-w / 2 - 0.1, -w / 6, w / 6, w / 2 + 0.1):
            k.box((0.14, 2.75, 0.14), (x, 1.4, 2.4), WOOD, **wood)
            k.box((0.1, 0.95, 0.1), (x, 0.55, front), WOOD, **wood)
        railing(k, (-w / 2 - 0.1, 0, front), (-0.9, 0, front), 0.1, WOODL, 8)
        railing(k, (0.9, 0, front), (w / 2 + 0.1, 0, front), 0.1, WOODL, 8)
        door(k, (0, 0.1, 0.02), 1.0, 2.0, MUSTARD)
        window(k, (-2.3, 1.6, 0.02), 1.5, 1.1, MAROON)
        window(k, (2.3, 1.6, 0.02), 1.5, 1.1, MAROON)
        for i, (x, z) in enumerate(((-2.5, 2.9), (2.5, 2.9), (-2.5, 1.2), (2.5, 1.2))):
            k.box((0.95, 0.07, 0.75), (x, 0.52, z), WOOD, **wood)
            k.box((0.12, 0.42, 0.12), (x, 0.3, z), WOOD2, **wood)
            for s in (-1, 1):
                k.box((0.5, 0.14, 0.5), (x + s * 0.8, 0.18, z), [MAROON, MUSTARD, TEAL][(i + (s > 0)) % 3], bevel=0.04, rough=0.9)
        signboard(k, 'TROUT & CHAI', (0, 2.98, 3.12), 3.4, 0.56, TEAL, 0xf7e6bb, 0.44, x=-6)
        flags(k, (-w / 2 - 0.1, 2.6, 2.5), (w / 2 + 0.1, 2.6, 2.5), 0.25, 18, 0.28)
        bulbs(k, (-w / 2, 1.9, front), (w / 2, 1.9, front), 0.2, 9)
        for s in (-1, 1):
            k.box((0.07, 1.9, 0.07), (s * (w / 2 + 0.05), 1.0, front), WOOD2, **wood)
    else:
        window(k, (-2.3, 1.6, 0.02), 1.5, 1.1, MAROON, panes=False)
        window(k, (2.3, 1.6, 0.02), 1.5, 1.1, MAROON, panes=False)
        k.box((w, 0.7, 0.06), (0, 0.6, d / 2 + 1.7), WOODL, **wood)
        k.box((3.4, 0.56, 0.06), (0, 2.98, 3.12), TEAL, **wood)
    return k.build(ao=0.5 if lod == 0 else 0.3, ao_dist=1.4)


def guesthouse(lod):
    """Three pastel floors with verandas, the Kasol backpacker standby."""
    k = Kit(f'guesthouse_LOD{lod}')
    w, d = 8.8, 5.6
    plinth(k, w + 0.5, d + 1.7, courses=lod == 0)
    cols = [0xcfdcc9, 0xe9cfa8, 0xcfdcc9]
    for f in range(3):
        y = f * 2.55
        k.box((w, 2.4, d), (0, y + 1.25, 0), cols[f], rough=0.9)
        k.box((w + 0.3, 0.16, d + 1.6), (0, y + 2.52, 0.65), 0xb9a98d if f < 2 else WOOD2, rough=0.9)
        if lod == 0:
            if f:
                railing(k, (-w / 2 - 0.05, 0, d / 2 + 1.35), (w / 2 + 0.05, 0, d / 2 + 1.35), y + 0.05, MAROON, 13)
            for i, x in enumerate((-3.2, -1.1, 1.1, 3.2)):
                if i % 2 == (f % 2):
                    door(k, (x, y + 0.08, d / 2 + 0.04), 0.9, 1.95, [TEAL, MAROON][f % 2])
                else:
                    window(k, (x, y + 1.4, d / 2 + 0.04), 1.15, 1.1, WOOD)
        else:
            for x in (-3.2, 1.1):
                window(k, (x, y + 1.4, d / 2 + 0.04), 1.15, 1.1, WOOD, panes=False)
    if lod == 0:
        for x in (-w / 2, -w / 6, w / 6, w / 2):
            k.box((0.16, 8.1, 0.16), (x, 3.55, d / 2 + 1.35), WOOD, **wood)
        signboard(k, 'PARVATI VIEW HOMESTAY', (0, 5.28, d / 2 + 1.5), 5.3, 0.5, MUSTARD, 0x4a1d18, 0.38)
        k.cyl((3.0, 9.15, -1.2), (0, 1, 0), 0.55, 1.1, 0x23262a, 10, rough=0.7)
    gable(k, w, d + 1.2, 7.6, 1.35, 0.6, 0x4f7d6a, 0x457060, rows=3 if lod == 0 else 1, thick=0.06)
    return k.build(ao=0.5 if lod == 0 else 0.3, ao_dist=1.5)


def home(lod, tone, name):
    """Kath-kuni farmhouse: stone below for the cattle, timber gallery above."""
    k = Kit(f'{name}_LOD{lod}')
    w, d = 5.6, 5.0
    plinth(k, w + 0.5, d + 0.5, courses=False)
    if lod == 0:
        kathkuni(k, w, d, 0.0, 2.5, 4)
    else:
        k.box((w, 2.5, d), (0, 1.25, 0), 0x857262, **stone)
    k.box((w + 1.5, 0.16, d + 1.5), (0, 2.58, 0), WOOD2, **wood)
    k.box((w + 0.2, 2.0, d + 0.2), (0, 3.65, 0), tone, **wood)
    gable(k, w + 0.6, d + 0.9, 4.65, 2.0, 0.75, SLATE, SLATE2, rows=4 if lod == 0 else 1)
    if lod == 0:
        e = 0.7
        c = [(-w / 2 - e, 0, d / 2 + e), (w / 2 + e, 0, d / 2 + e), (w / 2 + e, 0, -d / 2 - e), (-w / 2 - e, 0, -d / 2 - e)]
        for i in range(4):
            railing(k, c[i], c[(i + 1) % 4], 2.62, WOODL, 8, slats=i != 2, h=0.75)
            k.box((0.13, 2.1, 0.13), (c[i][0], 3.6, c[i][2]), WOOD, **wood)
        window(k, (-1.3, 3.75, d / 2 + 0.12), 0.9, 0.95, MAROON)
        window(k, (1.3, 3.75, d / 2 + 0.12), 0.9, 0.95, MAROON)
        window(k, (w / 2 + 0.12, 3.75, 0), 0.9, 0.95, MAROON, y=90, panes=False)
        window(k, (-w / 2 - 0.12, 3.75, 0), 0.9, 0.95, MAROON, y=-90, panes=False)
        door(k, (0.4, 0.0, d / 2 + 0.05), 1.0, 1.8, TEAL)
        # Maize drying under the eaves.
        for i in range(8):
            k.box((0.16, 0.42, 0.12), (-2.5 + i * 0.3, 4.25, d / 2 + e - 0.05), 0xd99a2b, rough=0.9)
    else:
        window(k, (-1.3, 3.75, d / 2 + 0.12), 0.9, 0.95, MAROON, panes=False)
        window(k, (1.3, 3.75, d / 2 + 0.12), 0.9, 0.95, MAROON, panes=False)
    return k.build(ao=0.55 if lod == 0 else 0.3, ao_dist=1.4)


SPAN = 62.0


def bridge(lod):
    """Hanging footbridge along x, 62 m between towers, deck ends at y = 0."""
    k = Kit(f'bridge_LOD{lod}')
    H = 6.0
    half = SPAN / 2
    deck = lambda x: 0.9 * (1 - (x / half) ** 2)
    cable = lambda x: 1.75 + (H - 1.9) * (x / half) ** 2
    n = 20 if lod == 0 else 8
    for s in (-1, 1):
        for z in (-0.95, 0.95):
            k.box((0.5, H + 4.4, 0.42), (s * half, H / 2 - 1.9, z), 0xb9b0a0, **stone)
            if lod == 0:
                k.box((0.64, 0.22, 0.56), (s * half, H + 0.35, z), 0x9a9183, rough=0.9)
            # Backstays to a buried anchor.
            k.tube([(s * half, H + 0.2, z), (s * (half + 8.5), -0.4, z * 1.5)], 0.045, 0x4a4b4e, 3, caps=False, rough=0.5, metal=0.6)
        k.box((0.42, 0.5, 1.5), (s * half, H - 0.3, 0), 0x2f7f7c, rough=0.8)
        k.box((0.4, 0.3, 1.5), (s * half, 3.0, 0), 0x2f7f7c, rough=0.8)
        k.box((4.0, 3.6, 2.6), (s * (half + 1.7), -1.86, 0), STONE, **stone)
    xs = [-half + SPAN * i / n for i in range(n + 1)]
    for i in range(n):
        a, b = xs[i], xs[i + 1]
        L = b - a
        ang = math.degrees(math.atan2(deck(b) - deck(a), L))
        k.box((L, 0.09, 1.3), ((a + b) / 2, (deck(a) + deck(b)) / 2, 0), [WOODL, 0x93663b][i % 2], z=ang, **wood)
    for z in (-0.78, 0.78):
        k.tube([(x, deck(x) + cable(x), z) for x in xs], 0.055, 0x4a4b4e, 4 if lod == 0 else 3, caps=False, rough=0.5, metal=0.6)
        if lod == 0:
            k.tube([(x, deck(x) + 0.95, z) for x in xs], 0.022, 0x4a4b4e, 3, caps=False, rough=0.5, metal=0.6)
            for x in xs[1:-1]:
                k.tube([(x, deck(x), z), (x, deck(x) + cable(x), z)], 0.018, 0x4a4b4e, 3, caps=False, rough=0.5, metal=0.6)
            m = 34
            for j in range(m):
                x0, x1 = -half + 1 + (SPAN - 2) * j / m, -half + 1 + (SPAN - 2) * (j + 0.86) / m
                y0, y1 = deck(x0) + 0.95, deck(x1) + 0.95
                c = FLAGS[j % 5]
                k.add([(x0, y0, z), (x1, y1, z), (x1, y1 - 0.62, z), (x0, y0 - 0.62, z)], [[0, 3, 2, 1]], c, rough=0.9, wave=True, cols=[hexlin(c)] * 4)
    return k.build(ao=0.3 if lod == 0 else 0, ao_dist=1.2, ground=False)


sets = {}
for fn in (cafe_deodar, cafe_river, guesthouse, bridge):
    pair = [fn(0), fn(1)]
    sets[pair[0].name[:-5]] = pair
sets['home_brown'] = [home(0, 0x7a5236, 'home_brown'), home(1, 0x7a5236, 'home_brown')]
sets['home_blue'] = [home(0, 0x4c7f93, 'home_blue'), home(1, 0x4c7f93, 'home_blue')]
for name, pair in sets.items():
    budget(name + ' LOD0', pair[:1], 3000)
    budget(name + ' LOD1', pair[1:], 420)
only = [a for a in sys.argv if a.startswith('--view=')]
if '--no-render' not in sys.argv:
    for name, pair in sets.items():
        preview(f'{name}.png', pair[:1], az=28, el=9, size=(860, 600), lens=45)
export('kasol_buildings.glb', [o for p in sets.values() for o in p], quant=13)
