"""Timber cafes, guesthouses and homes of the Parvati valley, plus the hanging
bridge. Buildings face +z (the road); their floor is y = 0 and a stone plinth
runs below it so they can stand on sloping ground."""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from house_tools import *

reset()
Kit.skinned = True

def cafe_deodar(lod):
    """Two storeys, balcony over the road, slate roof."""
    k = Kit(f'cafe_deodar_LOD{lod}')
    w, d = 8.4, 6.0
    f = d / 2
    plinth(k, w + 1.0, d + 1.8, courses=lod == 0)
    kathkuni(k, w, d, 0.05, 2.75, 4, lod)
    k.box((w + 1.2, 0.07, d + 2.4), (0, 2.91, 0.45), WOODL, **wood)
    k.box((w, 2.35, d), (0, 4.1, 0), WOOD, **wood)
    gable(k, w, d + 1.2, 5.3, 2.1, 0.85, SLATE, SLATE2, lod=lod)
    if lod:
        for x in (-2.7, 0.2, 2.8):
            window(k, (x, 4.2, f + 0.05), 1.25, 1.25, TEAL, panes=False)
        window(k, (-2.6, 1.5, f + 0.06), 1.9, 1.25, TEAL, panes=False)
        window(k, (2.8, 1.5, f + 0.06), 1.5, 1.25, TEAL, panes=False)
        door(k, (0.35, 0.05, f + 0.05), 1.05, 2.1, TEAL, lod=1)
        k.box((w + 1, 0.05, 0.06), (0, 3.78, f + 1.5), WOODL, **wood)
        for i in range(15):
            k.box((0.05, 0.75, 0.04), (-4.5 + i * 0.64, 3.4, f + 1.5), WOODL, **wood)
        for x in (-w / 2 - 0.45, -1.5, 1.5, w / 2 + 0.45):
            k.box((0.17, 5.8, 0.17), (x, 2.4, f + 1.45), WOOD, **wood)
        signboard(k, 'deodar', (0, 2.72, f + 1.72), 3.7, 0.62, lod=1)
        return k.build(ao=0.35, ao_dist=1.6)
    # Joists carry the balcony; its floor is boards with the daylight between them.
    for i in range(14):
        beam(k, (0.09, 0.13, 2.6), (-w / 2 - 0.3 + i * 0.69, 2.80, f + 0.35), WOOD2)
    beam(k, (w + 1.3, 0.16, 0.13), (0, 2.77, f + 1.45), WOOD2)
    planks(k, w, 2.34, (0, 4.1, f + 0.005), 0x6a4c36, pitch=0.24)
    for e in (1, -1):
        planks(k, d, 2.34, (e * (w / 2 + 0.005), 4.1, 0), 0x6a4c36, y=90 * e, pitch=0.3)
        window(k, (e * (w / 2 + 0.035), 4.2, 0), 1.2, 1.2, TEAL, y=90 * e)
        window(k, (e * (w / 2 + 0.03), 1.55, 0.6), 0.9, 0.9, TEAL, y=90 * e)
    railing(k, (-w / 2 - 0.5, 0, f + 1.5), (w / 2 + 0.5, 0, f + 1.5), 2.95, WOODL, 30)
    for s in (-1, 1):
        railing(k, (s * (w / 2 + 0.5), 0, f + 1.5), (s * (w / 2 + 0.5), 0, f - 0.1), 2.95, WOODL, 6)
    for x in (-w / 2 - 0.45, -1.5, 1.5, w / 2 + 0.45):
        post(k, x, f + 1.45, -0.5, 2.70, 0.085, WOOD)
        post(k, x, f + 1.45, 2.95, 4.78, 0.075, WOOD)
        k.box((0.34, 0.5, 0.34), (x, -0.42, f + 1.45), 0x9a9388, bevel=0.03, **concrete)
    beam(k, (w + 1.5, 0.12, 0.13), (0, 4.80, f + 1.45), WOOD2)
    for x in (-2.7, 0.2, 2.8):
        window(k, (x, 4.2, f + 0.035), 1.25, 1.25, TEAL, shutters=TEAL if x != 0.2 else None)
    window(k, (-2.6, 1.5, f + 0.05), 1.9, 1.25, TEAL)
    window(k, (2.8, 1.5, f + 0.05), 1.5, 1.25, TEAL)
    door(k, (0.35, 0.05, f + 0.05), 1.05, 2.1, TEAL)
    signboard(k, 'deodar', (0, 2.72, f + 1.72), 3.7, 0.62)
    printed(k, 'menu', (1.32, 1.45, f + 0.10), 0.62, 0.47)
    printed(k, 'wifi', (-1.02, 1.95, f + 0.10), 0.56, 0.25, z=-3)
    flags(k, (-w / 2 - 0.4, 4.72, f + 1.54), (w / 2 + 0.4, 4.72, f + 1.54), 0.14, 24, 0.3)
    bulbs(k, (-w / 2 - 0.4, 2.55, f + 1.5), (w / 2 + 0.4, 2.55, f + 1.5), 0.12, 11)
    ware(k, 'chair', (-3.55, 0.05, f + 0.55), 24)
    ware(k, 'chair', (-2.5, 0.05, f + 0.52), -12)
    ware(k, 'gas', (4.0, 0.05, f + 0.35), 40)
    ware(k, 'gas', (3.6, 0.05, f + 0.30), 200, tint=0xe8e0e0)
    ware(k, 'box', (2.55, 0.05, f + 0.45), 86)
    for i, x in enumerate((-4.3, -1.75, 1.72, 4.25)):
        plant(k, (x, 0.05, f + 0.72), 0.42, seed=i, bloom=[0xa8303e, 0xc56a90, 0xd8d0c0, 0xa8303e][i])
    for i in range(6):
        plant(k, (-3.9 + i * 1.56, 2.95, f + 1.30), 0.34, seed=10 + i, bloom=[0xa8303e, 0xc07a30, None][i % 3])
    firewood(k, (-w / 2 - 0.27, 0.05, -0.6), 2.8, 1.35, y=-90)
    pipe(k, [(w / 2 + 0.07, 5.05, f + 0.1), (w / 2 + 0.07, 0.1, f + 0.1), (w / 2 + 0.10, 0.0, f + 0.3)], 0.045, 0x6f7f7c)
    dish(k, (3.3, 6.15, f - 0.1), 30)
    line(k, (w / 2 + 0.5, 5.0, f + 1.3), (w / 2 + 0.05, 2.5, f - 0.5), -0.05, 0.007)
    washing(k, (-w / 2 - 0.2, 4.75, f + 0.95), (-0.6, 4.75, f + 0.95), 0.06, 5)
    return k.build(ao=0.6, ao_dist=1.5)


def cafe_river(lod):
    """Low open-fronted cafe with a deck, a mural and floor cushions."""
    k = Kit(f'cafe_river_LOD{lod}')
    w, d = 7.6, 5.0
    plinth(k, w + 0.6, d + 4.0, courses=lod == 0)
    back = -1.2
    front = d / 2 + 1.7
    wall = back - 0.4 + (d - 1.6) / 2
    k.box((w, 2.6, d - 1.6), (0, 1.4, back - 0.4), PLASTER, rough=0.9)
    k.box((w + 0.03, 0.75, d - 1.57), (0, 0.48, back - 0.4), 0x4a7c7a, rough=0.85)
    k.m = Matrix.Translation((0, 0, back + 0.9))
    gable(k, w, d + 1.2, 2.75, 1.45, 0.6, 0x8a4a3c, 0x7a4438, lod=lod, skin='tin')
    k.m = Matrix.Identity(4)
    if lod:
        k.box((w + 0.8, 0.16, d + 4.2), (0, 0.02, 0.0), WOODL, **wood)
        window(k, (-2.3, 1.6, wall + 0.02), 1.5, 1.1, MAROON, panes=False)
        window(k, (2.3, 1.6, wall + 0.02), 1.5, 1.1, MAROON, panes=False)
        door(k, (0, 0.1, wall), 1.0, 2.0, MUSTARD, lod=1)
        for s in (-1, 1):
            k.box((w / 2 - 0.9, 0.06, 0.06), (s * (w / 4 + 0.45), 0.95, front), WOODL, **wood)
            k.box((w / 2 - 0.9, 0.06, 0.06), (s * (w / 4 + 0.45), 0.5, front), WOODL, **wood)
        for x in (-w / 2 - 0.1, -w / 6, w / 6, w / 2 + 0.1):
            k.box((0.14, 2.75, 0.14), (x, 1.4, 2.4), WOOD, **wood)
        signboard(k, 'trout', (0, 2.98, 3.12), 3.4, 0.56, x=-6, lod=1)
        return k.build(ao=0.3, ao_dist=1.4)
    # The deck, board by board.
    k.box((w + 0.7, 0.06, d + 4.1), (0, -0.04, 0.0), WOOD2, **wood)
    z0 = wall
    n = 30
    for i in range(n):
        z = z0 + (d / 2 + 2.1 - z0) * (i + 0.5) / n
        beam(k, (w + 0.8 + k.rnd.uniform(-0.06, 0.06), 0.045, (d / 2 + 2.1 - z0) / n - 0.012), (0, 0.075, z), WOODL, lod=1)
    for x in (-w / 2 - 0.1, -w / 6, w / 6, w / 2 + 0.1):
        post(k, x, 2.4, 0.1, 2.78, 0.07, WOOD)
        k.box((0.1, 0.95, 0.1), (x, 0.55, front), WOOD, **wood)
    railing(k, (-w / 2 - 0.1, 0, front), (-0.9, 0, front), 0.1, WOODL, 8)
    railing(k, (0.9, 0, front), (w / 2 + 0.1, 0, front), 0.1, WOODL, 8)
    for s in (-1, 1):
        railing(k, (s * (w / 2 + 0.1), 0, front), (s * (w / 2 + 0.1), 0, 0.4), 0.1, WOODL, 8)
        beam(k, (0.07, 1.95, 0.07), (s * (w / 2 + 0.05), 1.05, front), WOOD2)
    door(k, (0, 0.1, wall + 0.01), 1.0, 2.0, MUSTARD)
    window(k, (-2.5, 1.6, wall + 0.005), 1.3, 1.1, MAROON)
    # A hatch to the kitchen, and the wall somebody painted.
    printed(k, 'kitchen', (1.62, 1.62, wall + 0.012), 1.35, 0.95, part=(0, 0, 0.55, 1))
    for s in (-1, 1):
        beam(k, (0.07, 1.1, 0.10), (1.62 + s * 0.71, 1.62, wall + 0.05), MAROON)
        beam(k, (1.5, 0.07, 0.10), (1.62, 1.62 + s * 0.51, wall + 0.05), MAROON)
    beam(k, (1.7, 0.04, 0.34), (1.62, 1.10, wall + 0.17), WOODL)
    printed(k, 'menu', (2.95, 1.7, wall + 0.02), 0.8, 0.6)
    for e in (1, -1):
        printed(k, 'mural', (e * (w / 2 + 0.012), 1.72, back - 0.4), 3.0, 1.0, y=90 * e)
    for i, (x, z) in enumerate(((-2.5, 2.9), (2.5, 2.9), (-2.5, 1.35), (2.5, 1.35))):
        for j in range(4):
            beam(k, (0.95, 0.04, 0.18), (x, 0.52, z - 0.285 + j * 0.19), 0x7d5c40)
        for a in (-0.38, 0.38):
            for b in (-0.27, 0.27):
                k.box((0.055, 0.40, 0.055), (x + a, 0.3, z + b), WOOD2, **wood)
        for s in (-1, 1):
            c = [0x7a332c, 0xb58a44, 0x3c6c6c][(i + (s > 0)) % 3]
            k.ball((x + s * 0.82, 0.17, z), (0.30, 0.085, 0.30), c, 12, 6, rough=0.95, skin='none')
            printed(k, 'cloth', (x + s * 0.82, 0.259, z), 0.34, 0.34, x=-90, part=(0.1 * i, 0, 0.1 * i + 0.25, 0.66))
        k.cyl((x + 0.15, 0.585, z + 0.1), (0, 1, 0), 0.03, 0.085, 0x9a6a3a, 9, r2=0.036, rough=0.2, skin='none')
        k.cyl((x - 0.22, 0.585, z - 0.12), (0, 1, 0), 0.03, 0.085, 0x9a6a3a, 9, r2=0.036, rough=0.2, skin='none')
    signboard(k, 'trout', (0, 2.98, 3.12), 3.4, 0.56, x=-6)
    flags(k, (-w / 2 - 0.1, 2.6, 2.5), (w / 2 + 0.1, 2.6, 2.5), 0.25, 22, 0.26)
    bulbs(k, (-w / 2, 1.95, front), (w / 2, 1.95, front), 0.2, 11)
    for i, (x, z) in enumerate(((-3.7, 4.0), (3.7, 4.0), (-1.1, 4.0), (1.1, 4.0), (0.85, 0.35), (-0.85, 0.35))):
        plant(k, (x, 0.1, z), 0.42, seed=20 + i, bloom=[0xa8303e, 0xc07a30, 0xc56a90][i % 3])
    ware(k, 'gas', (3.5, 0.1, 0.35), 20)
    ware(k, 'drum', (-3.5, 0.1, 0.45), 20)
    ware(k, 'pot', (1.35, 1.12, wall + 0.17), 0)
    ware(k, 'pan', (1.95, 1.12, wall + 0.18), 40)
    k.cyl((2.9, 4.35, -2.3), (0, 1, 0), 0.07, 1.3, 0x4a4744, 9, rough=0.8, skin='none')
    k.lathe([(0.13, 0), (0.03, 0.10)], (2.9, 5.02, -2.3), (0, 1, 0), 0x4a4744, 9, rough=0.8, skin='none')
    return k.build(ao=0.55, ao_dist=1.3)


def guesthouse(lod):
    """Three pastel floors with verandas, the Kasol backpacker standby."""
    k = Kit(f'guesthouse_LOD{lod}')
    w, d = 8.8, 5.6
    f = d / 2
    plinth(k, w + 0.5, d + 1.7, courses=lod == 0)
    cols = [0xb9c4b2, 0xd3bf9e, 0xb9c4b2]
    for n in range(3):
        y = n * 2.55
        k.box((w, 2.4, d), (0, y + 1.25, 0), cols[n], rough=0.9)
        # The slab, its edge left as the shuttering made it.
        k.box((w + 0.3, 0.16, d + 1.6), (0, y + 2.52, 0.65), 0xa39b8c, bevel=0.0 if lod else 0.015, **concrete)
        k.box((w + 0.04, 0.34, d + 0.04), (0, y + 0.24, 0), [0x6e7f7c, 0x8a5a44, 0x6e7f7c][n], rough=0.9)
        if lod:
            for i, x in enumerate((-3.2, -1.1, 1.1, 3.2)):
                if i % 2 == (n % 2):
                    door(k, (x, y + 0.08, f + 0.03), 0.9, 1.95, [TEAL, MAROON][n % 2], lod=1)
                else:
                    window(k, (x, y + 1.4, f + 0.04), 1.15, 1.1, WOOD, panes=False)
            if n:
                for yy in (0.9, 0.5):
                    k.box((w + 0.1, 0.05, 0.05), (0, y + yy, f + 1.35), MAROON, **wood)
            continue
        if n:
            # Welded rails, painted every third Diwali.
            for s, a, b in ((0, (-w / 2 - 0.05, f + 1.35), (w / 2 + 0.05, f + 1.35)), (1, (-w / 2 - 0.05, f + 1.35), (-w / 2 - 0.05, f + 0.1)), (1, (w / 2 + 0.05, f + 1.35), (w / 2 + 0.05, f + 0.1))):
                A, B = Vector((a[0], y, a[1])), Vector((b[0], y, b[1]))
                for yy in (0.98, 0.16):
                    k.tube([A + Vector((0, yy, 0)), B + Vector((0, yy, 0))], 0.022, 0x6a322c, 6, rough=0.6, skin='none')
                m = round((B - A).length / 0.15)
                for i in range(m + 1):
                    p = A.lerp(B, i / m)
                    k.box((0.014, 0.82, 0.014), (p.x, y + 0.57, p.z), 0x6a322c, rough=0.6, skin='none')
        for i, x in enumerate((-3.2, -1.1, 1.1, 3.2)):
            if i % 2 == (n % 2):
                door(k, (x, y + 0.08, f + 0.01), 0.9, 1.95, [TEAL, MAROON][n % 2])
                k.ball((x + 0.72, y + 2.12, f + 0.08), (0.05, 0.07, 0.05), 0xffdf9a, 7, 5, rough=0.3, glow=True)
            else:
                window(k, (x, y + 1.4, f + 0.01), 1.15, 1.1, 0x6a5440)
        for e in (1, -1):
            for z in (-1.3, 1.2):
                window(k, (e * (w / 2 + 0.01), y + 1.45, z), 0.9, 1.0, 0x6a5440, y=90 * e)
    if lod == 0:
        for x in (-w / 2, -w / 6, w / 6, w / 2):
            k.box((0.23, 7.6, 0.23), (x, 3.72, f + 1.35), 0xc3b9a4, bevel=0.02, rough=0.9)
        signboard(k, 'parvati', (0, 5.28, f + 1.5), 5.3, 0.53)
        printed(k, 'rooms', (w / 2 - 1.35, 2.16, f + 1.48), 1.5, 0.375)
        k.box((1.56, 0.42, 0.03), (w / 2 - 1.35, 2.16, f + 1.46), 0x4a4038, rough=0.8, skin='none')
        tank(k, (3.0, 8.35, -1.2), 0.5, 1.0, legs=False)
        k.box((1.3, 1.2, 1.3), (3.0, 7.75, -1.2), 0xa39b8c, **concrete)
        pipe(k, [(w / 2 + 0.08, 7.5, f - 0.3), (w / 2 + 0.08, 0.1, f - 0.3)], 0.05)
        pipe(k, [(-w / 2 - 0.07, 7.5, -1.9), (-w / 2 - 0.07, 0.1, -1.9)], 0.05)
        pipe(k, [(-w / 2 - 0.07, 3.3, -1.9), (-w / 2 - 0.07, 3.1, -0.3)], 0.025)
        washing(k, (-4.1, 4.45, f + 1.2), (-0.2, 4.45, f + 1.2), 0.08, 3)
        washing(k, (0.4, 7.0, f + 1.2), (4.1, 7.0, f + 1.2), 0.08, 8)
        dish(k, (-3.9, 5.08, f + 1.15), 15)
        ware(k, 'chair', (-2.3, 0.05, f + 0.55), 20)
        ware(k, 'chair', (0.1, 2.6, f + 0.55), -25)
        ware(k, 'chair', (2.1, 0.05, f + 0.5), -14, tint=0xd8e0f0)
        ware(k, 'chair', (2.2, 5.15, f + 0.55), 10)
        ware(k, 'gas', (-4.1, 0.05, f + 0.3), 0)
        ware(k, 'suitcase', (0.25, 0.05, f + 0.34), 8)
        ware(k, 'fusebox', (-w / 2 - 0.25, 0.3, 0.9), -90, 0.7)
        for i in range(8):
            plant(k, (-4.0 + i * 1.16, 0.05 + 2.55 * (i % 2), f + 1.12), 0.40, seed=30 + i, bloom=[0xa8303e, 0xc07a30, 0xc56a90, None][i % 4])
        line(k, (-w / 2, 7.3, f + 1.3), (-w / 2, 4.9, f + 1.3), 0.0, 0.008)
    gable(k, w, d + 1.2, 7.6, 1.35, 0.6, 0x5a7468, 0x4f6a60, lod=lod, skin='tin', end=0xb9c4b2)
    return k.build(ao=0.55 if lod == 0 else 0.3, ao_dist=1.4)


def home(lod, tone, name):
    """Kath-kuni farmhouse: stone below for the cattle, timber gallery above."""
    k = Kit(f'{name}_LOD{lod}')
    w, d = 5.6, 5.0
    f = d / 2
    plinth(k, w + 0.5, d + 0.5, courses=lod == 0)
    kathkuni(k, w, d, 0.0, 2.5, 4, lod)
    k.box((w + 1.5, 0.06, d + 1.5), (0, 2.63, 0), 0x7d5f45, **wood)
    k.box((w + 0.2, 2.0, d + 0.2), (0, 3.65, 0), tone, **wood)
    gable(k, w + 0.6, d + 0.9, 4.65, 2.0, 0.75, SLATE, SLATE2, lod=lod)
    e = 0.7
    if lod:
        for s in (-1, 1):
            window(k, (s * 1.3, 3.75, f + 0.12), 0.9, 0.95, MAROON, panes=False)
            window(k, (s * (w / 2 + 0.12), 3.75, 0), 0.9, 0.95, MAROON, y=90 * s, panes=False)
            k.box((0.05, 0.06, d + 1.4), (s * (w / 2 + e), 3.36, 0), WOODL, **wood)
            k.box((0.05, 0.06, d + 1.4), (s * (w / 2 + e), 2.9, 0), WOODL, **wood)
        k.box((w + 1.4, 0.06, 0.05), (0, 3.36, f + e), WOODL, **wood)
        k.box((w + 1.4, 0.06, 0.05), (0, 2.9, f + e), WOODL, **wood)
        door(k, (0.4, 0.0, f + 0.05), 1.0, 1.8, TEAL, lod=1)
        for s in (-1, 1):
            k.box((0.13, 2.1, 0.13), (s * (w / 2 + e), 3.6, f + e), WOOD, **wood)
        return k.build(ao=0.35, ao_dist=1.4)
    for i in range(10):
        beam(k, (0.10, 0.13, d + 1.56), (-w / 2 - 0.6 + i * (w + 1.2) / 9, 2.535, 0), WOOD2)
    planks(k, w + 0.2, 2.0, (0, 3.65, f + 0.10), tone, pitch=0.2)
    for s in (-1, 1):
        planks(k, d + 0.2, 2.0, (s * (w / 2 + 0.10), 3.65, 0), tone, y=90 * s, pitch=0.25)
    c = [(-w / 2 - e, 0, f + e), (w / 2 + e, 0, f + e), (w / 2 + e, 0, -f - e), (-w / 2 - e, 0, -f - e)]
    for i in range(4):
        railing(k, c[i], c[(i + 1) % 4], 2.66, WOODL, 8, slats=i != 2, h=0.75)
        post(k, c[i][0], c[i][2], 2.66, 4.44, 0.065, WOOD)
    for x in (-1.0, 1.0):
        post(k, x, f + e, 2.66, 4.44, 0.055, WOOD)
    for s in (-1, 1):
        beam(k, (w + 1.7, 0.11, 0.11), (0, 4.45, s * (f + e)), WOOD2)
    window(k, (-1.3, 3.75, f + 0.13), 0.9, 0.95, MAROON, shutters=MAROON)
    window(k, (1.3, 3.75, f + 0.13), 0.9, 0.95, MAROON, shutters=MAROON)
    window(k, (w / 2 + 0.13, 3.75, 0), 0.9, 0.95, MAROON, y=90)
    window(k, (-w / 2 - 0.13, 3.75, 0), 0.9, 0.95, MAROON, y=-90)
    door(k, (0.4, 0.0, f + 0.05), 1.0, 1.8, 0x5c7a72)
    # Maize drying under the eaves, cob by cob.
    for i in range(7):
        x = -2.55 + i * 0.27
        for j in range(5):
            a = j / 5 * TAU + i
            k.ball((x + math.cos(a) * 0.05, 4.18 + 0.03 * (j % 2), f + e - 0.05 + math.sin(a) * 0.05), (0.024, 0.11, 0.024), [0xb9812c, 0xa86f24, 0xc79a4a][(i + j) % 3], 6, 4, z=math.cos(a) * 14, x=-math.sin(a) * 14, rough=0.8, skin='none')
        k.box((0.05, 0.10, 0.05), (x, 4.32, f + e - 0.05), 0xb5a67c, rough=0.9, skin='none')
    firewood(k, (-1.75, 0.05, f + 0.25), 1.9, 1.15, seed=5, deep=0.36)
    ware(k, 'basket', (1.45, 0.05, f + 0.16), 20, 1.5)
    ware(k, 'bucket', (-0.45, 0.05, f + 0.18), 70, 0.85)
    ware(k, 'pot', (2.1, 0.05, f + 0.14), 10)
    washing(k, (1.1, 4.34, f + e - 0.14), (3.3, 4.34, f + e - 0.14), 0.05, 4)
    for i in range(5):
        plant(k, (-3.1 + i * 1.5, 2.66, f + e - 0.2), 0.32, seed=50 + i, bloom=[0xa8303e, 0xc07a30][i % 2])
    ware(k, 'basket', (-2.2, 2.66, f + 0.42), 0, 1.6)
    # Hay under the roof, and a ladder up to it.
    for s in (-0.18, 0.18):
        beam(k, (0.045, 3.0, 0.045), (w / 2 + 0.52, 1.35, 1.3 + s), WOODL, z=13)
    for i in range(8):
        k.cyl((w / 2 + 0.84 - i * 0.083, 0.22 + i * 0.35, 1.3), (0, 0, 1), 0.017, 0.38, WOODL, 6, **wood)
    return k.build(ao=0.6, ao_dist=1.3)


def home_brown(lod):
    return home(lod, 0x6e5038, 'home_brown')


def home_blue(lod):
    return home(lod, 0x4f7484, 'home_blue')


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
            k.box((0.5, H + 4.4, 0.42), (s * half, H / 2 - 1.9, z), 0xaaa294, bevel=0.03 if lod == 0 else 0, **concrete)
            if lod == 0:
                k.box((0.64, 0.22, 0.56), (s * half, H + 0.35, z), 0x9a9183, bevel=0.03, **concrete)
            # Backstays to a buried anchor.
            k.tube([(s * half, H + 0.2, z), (s * (half + 8.5), -0.4, z * 1.5)], 0.045, 0x4a4b4e, 3, caps=False, rough=0.5, metal=0.6, skin='none')
        k.box((0.42, 0.5, 1.5), (s * half, H - 0.3, 0), 0x4a7672, skin='none', rough=0.8)
        k.box((0.4, 0.3, 1.5), (s * half, 3.0, 0), 0x4a7672, skin='none', rough=0.8)
        k.box((4.0, 3.6, 2.6), (s * (half + 1.7), -1.86, 0), STONE, **masonry)
    xs = [-half + SPAN * i / n for i in range(n + 1)]
    for i in range(n):
        a, b = xs[i], xs[i + 1]
        L = b - a
        ang = math.degrees(math.atan2(deck(b) - deck(a), L))
        if lod:
            k.box((L, 0.09, 1.3), ((a + b) / 2, (deck(a) + deck(b)) / 2, 0), WOODL, z=ang, **wood)
            continue
        # Planks across, no two alike, on two runs of channel iron.
        for s in (-0.5, 0.5):
            k.box((L, 0.07, 0.06), ((a + b) / 2, (deck(a) + deck(b)) / 2 - 0.07, s), 0x4a4b4e, z=ang, rough=0.6, skin='none')
        m = 11
        for j in range(m):
            x = a + L * (j + 0.5) / m
            beam(k, (L / m - 0.02, 0.05, 1.3 + k.rnd.uniform(-0.06, 0.06)), (x, deck(x), k.rnd.uniform(-0.02, 0.02)), 0x8a7054, lod=1, z=ang)
    for z in (-0.78, 0.78):
        k.tube([(x, deck(x) + cable(x), z) for x in xs], 0.055, 0x4a4b4e, 4 if lod == 0 else 3, caps=False, rough=0.5, metal=0.6, skin='none')
        if lod == 0:
            k.tube([(x, deck(x) + 0.95, z) for x in xs], 0.022, 0x4a4b4e, 3, caps=False, rough=0.5, metal=0.6, skin='none')
            for x in xs[1:-1]:
                k.tube([(x, deck(x), z), (x, deck(x) + cable(x), z)], 0.018, 0x4a4b4e, 3, caps=False, rough=0.5, metal=0.6, skin='none')
            for i in range(1, n - 1):
                a, b = xs[i], xs[i + 1]
                if i % 4 != 3:
                    flags(k, (a, deck(a) + 0.95, z), (b, deck(b) + 0.95, z), 0.05, 6, 0.36)
    return k.build(ao=0.3 if lod == 0 else 0, ao_dist=1.2, ground=False)


finish('kasol_buildings', (cafe_deodar, cafe_river, guesthouse, bridge, home_brown, home_blue))
