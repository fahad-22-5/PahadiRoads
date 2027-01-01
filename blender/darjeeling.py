"""Darjeeling: colonial cottages in tin and timber, a tea factory, a toy-train halt, and the train itself."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from house_tools import *

reset()
Kit.skinned = True
CREAM, GREEN, GREEN2, WHITE = 0xd3c5a4, 0x4d6e5a, 0x44624f, 0xd8d2c2
TIN, TIN2, RED, RED2 = 0x667d72, 0x5c7268, 0x86463a, 0x7a4036
tinny = dict(rough=0.55, skin='none')


def sheets(k, w, d, y, rise, over, cols, lod, end, ridge_z=False, lace=None):
    """Tin roof with a gable at each end and fretwork under the eaves."""
    gable(k, w, d, y, rise, over, cols[0], cols[1], lod=lod, skin='tin', end=end, ridge_z=ridge_z, lace=lace, trim=WOOD2)


def cottage(lod):
    """Hill cottage: a glazed veranda, a dormer with fretwork, a chimney, geraniums."""
    k = Kit(f'cottage_LOD{lod}')
    w, d = 8.6, 5.8
    plinth(k, w + 0.6, d + 1.2, courses=lod == 0)
    k.box((w, 0.7, d), (0, 0.35, 0), STONE, **masonry)
    k.box((w - 0.06, 2.2, d - 0.06), (0, 1.75, 0), CREAM, rough=0.9)
    sheets(k, w, d + 0.5, 2.85, 2.1, 0.55, (RED, RED2), lod, CREAM, lace=WHITE)
    f = d / 2
    # Cross gable over the bay.
    k.m = Matrix.Translation((-2.2, 0, f - 0.5))
    k.box((3.2, 2.85, 2.4), (0, 1.42, 0), CREAM, rough=0.9)
    sheets(k, 3.2, 3.4, 2.85, 1.6, 0.4, (RED, RED2), lod, WHITE, ridge_z=True, lace=GREEN)
    k.m = Matrix.Identity(4)
    if lod == 0:
        k.box((3.3, 0.7, 0.06), (-2.2, 0.35, f + 0.72), STONE, **masonry)
        for i in (-1, 0, 1):
            window(k, (-2.2 + i * 0.98, 1.75, f + 0.73), 0.86, 1.35, GREEN)
        # Half-timbering, painted green.
        for x in (-w / 2 + 0.07, 0.15, 1.9, w / 2 - 0.07):
            k.box((0.13, 2.2, 0.05), (x, 1.75, f), GREEN, **wood)
        k.box((w, 0.13, 0.05), (0, 2.72, f), GREEN, **wood)
        k.box((4.9, 0.13, 0.05), (1.8, 0.75, f), GREEN, **wood)
        door(k, (1.0, 0.05, f + 0.03), 1.0, 2.1, GREEN)
        window(k, (3.0, 1.8, f + 0.03), 1.45, 1.2, GREEN)
        for e in (1, -1):
            for z in (-1.4, 1.2):
                window(k, (e * (w / 2 - 0.02), 1.8, z), 1.1, 1.15, GREEN, y=90 * e)
        # Porch.
        for x in (0.1, 1.9):
            k.box((0.12, 2.2, 0.12), (x, 1.1, f + 1.2), GREEN, **wood)
        k.m = Matrix.Translation((1.0, 0, 0))
        shed(k, 2.4, 1.6, f - 0.02, 2.52, 0.28, 1, (RED, RED2))
        k.m = Matrix.Identity(4)
        k.box((0.75, 2.6, 0.75), (2.6, 4.7, -1.2), 0x8f6a58, **masonry)
        for x in (2.42, 2.78):
            k.lathe([(0.11, 0), (0.12, 0.05), (0.10, 0.12), (0.095, 0.42), (0.12, 0.46), (0.08, 0.46)], (x, 6.06, -1.2), (0, 1, 0), 0x8a5a44, 10, rough=0.9, skin='none')
        k.box((0.95, 0.16, 0.95), (2.6, 6.0, -1.2), STONE2, **stone)
        for i in range(7):
            plant(k, (2.1 + i * 0.3, 0.92, f + 0.2), 0.34, seed=60 + i, pot=False, bloom=[0xa8303e, 0xc56a90, 0xd8d0c0][i % 3])
        k.box((2.2, 0.18, 0.3), (3.0, 0.9, f + 0.18), WOOD, **wood)
        pipe(k, [(w / 2 + 0.06, 2.8, f + 0.1), (w / 2 + 0.06, 0.1, f + 0.1)], 0.045, 0x7a8078)
        for i in range(5):
            plant(k, ((-0.35, 2.2, 2.6, 3.4, 4.1)[i], 0.03, f + 0.45), 0.45, seed=70 + i, bloom=[0xa8303e, 0xc56a90, 0xd8d0c0][i % 3])
        ware(k, 'chair', (0.35, 0.03, f + 0.75), 40, tint=0xd8e8d8)
        ware(k, 'can', (1.75, 0.03, f + 0.4), 20, 0.9)
        ware(k, 'bucket', (3.9, 0.03, f + 0.4), 0, 0.8)
        firewood(k, (w / 2 + 0.25, 0.02, -1.2), 2.2, 0.95, y=90, seed=14, deep=0.36)
    else:
        k.box((2.9, 1.35, 0.05), (-2.2, 1.75, f + 0.73), GREEN, **wood)
        window(k, (3.0, 1.8, f + 0.03), 1.45, 1.2, GREEN, panes=False)
        k.box((1.0, 2.1, 0.05), (1.0, 1.05, f + 0.03), GREEN, **wood)
        k.box((0.75, 2.6, 0.75), (2.6, 4.7, -1.2), 0x9a5a44, rough=0.95)
    return k.build(ao=0.5 if lod == 0 else 0.3, ao_dist=1.4)


def tea_factory(lod):
    """Four floors of withering lofts: endless windows, silver tin, the estate's name along the roof."""
    k = Kit(f'tea_factory_LOD{lod}')
    w, d = 16.0, 8.6
    plinth(k, w + 0.8, d + 1.4, down=3.6, courses=lod == 0)
    k.box((w, 9.0, d), (0, 4.5, 0), WHITE, rough=0.9)
    sheets(k, w, d, 9.0, 2.0, 0.5, (0x8f989a, 0x828c8e), lod, WHITE)
    f = d / 2
    for i in range(4):
        y = 1.45 + i * 2.2
        k.box((w + 0.1, 0.12, d + 0.1), (0, y + 0.98, 0), GREEN, rough=0.8)
        if lod == 0:
            for j in range(9):
                x = -w / 2 + 0.95 + j * 1.76
                if i == 0 and j == 4:
                    continue
                k.box((1.5, 0.07, 0.14), (x, y - 0.72, f + 0.05), 0xb0a898, **concrete)
                for q in (-1, 1):
                    k.box((0.07, 1.36, 0.10), (x + q * 0.645, y, f + 0.05), GREEN, **wood)
                    k.box((1.36, 0.07, 0.10), (x, y + q * 0.645, f + 0.05), GREEN, **wood)
                    k.box((0.03, 1.2, 0.03), (x + q * 0.3, y, f + 0.05), GREEN, **wood)
                k.add([(x - 0.6, y - 0.6, f + 0.02), (x + 0.6, y - 0.6, f + 0.02), (x + 0.6, y + 0.6, f + 0.02), (x - 0.6, y + 0.6, f + 0.02)], [[0, 1, 2, 3]], 0xf2c67a, rough=0.2, glow=True)
                k.box((0.05, 1.2, 0.03), (x, y, f + 0.06), GREEN, **wood)
                k.box((1.2, 0.05, 0.03), (x, y + 0.15, f + 0.06), GREEN, **wood)
            for e in (1, -1):
                for z in (-2.6, 0, 2.6):
                    k.box((0.05, 1.36, 1.5), (e * (w / 2 + 0.01), y, z), GREEN, **wood)
                    x = e * (w / 2 + 0.05)
                    q = [(x, y - 0.6, z + 0.66), (x, y - 0.6, z - 0.66), (x, y + 0.6, z - 0.66), (x, y + 0.6, z + 0.66)]
                    k.add(q, [[0, 1, 2, 3] if e > 0 else [3, 2, 1, 0]], 0xf2c67a, rough=0.2, glow=True)
        else:
            z = f + 0.03
            k.add([(-w / 2 + 0.4, y - 0.6, z), (w / 2 - 0.4, y - 0.6, z), (w / 2 - 0.4, y + 0.6, z), (-w / 2 + 0.4, y + 0.6, z)], [[0, 1, 2, 3]], 0x4a5a50, rough=0.6)
    if lod == 0:
        door(k, (0.03, 0.05, f + 0.03), 1.8, 2.3, GREEN)
        signboard(k, 'kanchan', (0, 11.0, 1.62), 9.4, 0.94)
        for x in (-4, 4):
            k.box((0.1, 1.6, 0.1), (x, 10.5, 1.5), 0x4a4b4e, rough=0.6)
        k.cyl((6.2, 10.6, -2.2), (0, 1, 0), 0.42, 5.6, 0x6c6560, 14, r2=0.34, rough=0.8, skin='none')
        for s in (-1, 1):
            post(k, s * 1.6, f + 1.7, 0, 2.4, 0.06, GREEN)
        shed(k, 3.8, 2.0, f - 0.02, 2.75, 0.3, 1, (0x8f989a, 0x828c8e))
        for s in (-1, 1):
            pipe(k, [(s * (w / 2 - 0.3), 8.9, f + 0.09), (s * (w / 2 - 0.3), 0.1, f + 0.09)], 0.06, 0x8a8f88)
        for i in range(3):
            sack(k, (2.6 + i * 0.95, 0.03, f + 0.45), 5 * i, 1.0, 3 - i)
        ware(k, 'box', (-2.7, 0.03, f + 0.5), 0)
        ware(k, 'box', (-2.7, 0.476, f + 0.5), 10)
        ware(k, 'box', (-4.0, 0.03, f + 0.5), 94)
        ware(k, 'drum', (-5.2, 0.03, f + 0.45), 0)
        ware(k, 'drum', (-5.8, 0.03, f + 0.45), 50)
        ware(k, 'basket', (1.9, 0.03, f + 0.5), 0, 1.9)
        ware(k, 'basket', (1.45, 0.03, f + 0.9), 60, 1.9)
    else:
        k.box((9.4, 1.0, 0.1), (0, 11.0, 1.6), GREEN, rough=0.7)
        k.cyl((6.2, 10.6, -2.2), (0, 1, 0), 0.42, 5.6, 0x7a7672, 6, rough=0.8)
    return k.build(ao=0.4 if lod == 0 else 0.25, ao_dist=1.6)


def station(lod):
    """A Himalayan railway halt: long low roof on brackets, benches, a clock, a name board in three scripts' worth of space."""
    k = Kit(f'station_LOD{lod}')
    w, d = 11.4, 4.4
    plinth(k, w + 0.6, d + 2.6, courses=lod == 0)
    k.box((w + 0.6, 0.4, d + 2.6), (0, 0.0, 0), STONE2, **masonry)
    k.box((w + 0.7, 0.07, d + 2.7), (0, 0.18, 0), 0xa29a8c, bevel=0.0 if lod else 0.02, **concrete)
    k.box((w, 2.7, d - 1.0), (0, 1.5, -0.6), CREAM, rough=0.9)
    k.box((w + 0.05, 0.8, d - 0.95), (0, 0.58, -0.6), RED, rough=0.88)
    k.m = Matrix.Translation((0, 0, 0.3))
    sheets(k, w, d + 1.0, 2.95, 1.5, 0.5, (TIN, TIN2), lod, CREAM, lace=WHITE)
    k.m = Matrix.Identity(4)
    f = (d - 1.0) / 2 - 0.6
    if lod == 0:
        for x in (-3.9, -1.3, 1.3, 3.9):
            door(k, (x, 0.2, f + 0.03), 1.0, 2.0, GREEN) if x in (-1.3, 3.9) else window(k, (x, 1.75, f + 0.03), 1.4, 1.15, GREEN)
        for i in range(5):
            x = -5.2 + i * 2.6
            k.box((0.15, 2.8, 0.15), (x, 1.5, 3.0), GREEN, **wood)
            for s in (-1, 1):
                k.box((0.08, 0.75, 0.08), (x + s * 0.25, 2.6, 3.0), GREEN, z=s * -45, **wood)
        # Valance of painted boards.
        for i in range(30):
            k.box((0.3, 0.34 if i % 2 else 0.26, 0.03), (-5.85 + i * 0.403, 2.76, 3.52), [WHITE, GREEN][i % 2], rough=0.8)
        for x in (-2.6, 2.6):
            for i in range(4):
                beam(k, (1.8, 0.035, 0.095), (x, 0.66, 1.75 + i * 0.105), GREEN)
            for i in range(3):
                beam(k, (1.8, 0.10, 0.03), (x, 0.84 + i * 0.13, 1.69 - i * 0.02), GREEN, x=-8)
            for s in (-0.8, 0.8):
                k.box((0.08, 0.5, 0.4), (x + s, 0.42, 1.88), 0x3a3d3f, rough=0.6)
        k.cyl((0, 2.55, 2.2), (0, 0, 1), 0.36, 0.16, 0x23262a, 14, rough=0.5)
        k.cyl((0, 2.55, 2.29), (0, 0, 1), 0.31, 0.03, WHITE, 14, rough=0.6)
        k.box((0.03, 0.22, 0.02), (0, 2.65, 2.32), 0x23262a, rough=0.5)
        k.box((0.18, 0.03, 0.02), (0.07, 2.55, 2.32), 0x23262a, rough=0.5)
        for s in (-1, 1):
            k.box((0.12, 2.3, 0.12), (s * 1.5 + 4.2, 1.1, 3.45), WHITE, rough=0.8)
        signboard(k, 'batasia', (4.2, 1.9, 3.5), 2.9, 0.78)
        printed(k, 'mural', (-w / 2 - 0.012, 1.85, -0.6), 2.4, 0.8, y=-90)
        ware(k, 'suitcase', (-1.5, 0.2, 1.75), 10)
        ware(k, 'suitcase', (-1.35, 0.2, 2.1), -25, 0.85)
        sack(k, (0.2, 0.2, 1.5), 8, 0.9, 2)
        ware(k, 'bucket', (5.3, 0.2, 1.3), 0, 0.85, tint=0xd08070)
        for i in range(6):
            plant(k, (-5.3 + i * 2.1, 0.2, 3.25), 0.45, seed=90 + i, bloom=[0xa8303e, 0xc07a30, 0xc56a90][i % 3])
        bulbs(k, (-5.2, 2.6, 2.9), (5.2, 2.6, 2.9), 0.05, 9)
        strips(k, -5.5, -4.7, 2.3, 1.3, 5, 4, 3)
    else:
        for x in (-3.9, 1.3):
            window(k, (x, 1.75, f + 0.03), 1.4, 1.15, GREEN, panes=False)
        k.box((w + 0.9, 0.34, 0.05), (0, 2.76, 3.52), GREEN, rough=0.8)
        k.box((2.9, 0.78, 0.06), (4.2, 1.9, 3.5), MUSTARD, rough=0.7)
    return k.build(ao=0.45 if lod == 0 else 0.3, ao_dist=1.5)


# ---------------------------------------------------------------- the toy train, two-foot gauge, facing +z
BLUE, BLUE2, BRASS, BLACK, STEEL = 0x2b5f93, 0x234f7c, 0xc79a45, 0x1d1f22, 0x6f7376
G = 0.305


def wheel(k, x, z, r):
    k.cyl((x, r, z), (1, 0, 0), r, 0.09, BLACK, 12, rough=0.5)
    k.ring((x + 0.05 * (1 if x > 0 else -1), r, z), (1, 0, 0), r * 0.86, 0.025, STEEL, 12, 4, rough=0.35)


def loco():
    """A saddle-tank engine in railway blue: two men and a boy, coal on the front, steam everywhere."""
    k = Kit('loco')
    k.box((1.45, 0.16, 4.7), (0, 0.72, 0), BLACK, rough=0.6)
    for s in (-1, 1):
        for z in (0.85, -0.55):
            wheel(k, s * (G + 0.04), z, 0.36)
        k.box((0.06, 0.1, 1.75), (s * (G + 0.22), 0.36, 0.15), STEEL, rough=0.35)
        k.cyl((s * 0.55, 0.52, 1.75), (0, 0, 1), 0.17, 0.62, BLUE2, 9, rough=0.4)
        k.cyl((s * 0.55, 0.52, 2.08), (0, 0, 1), 0.12, 0.08, BRASS, 8, rough=0.35)
        k.box((0.12, 0.12, 4.5), (s * 0.68, 0.86, 0), 0x9c2f2a, rough=0.5)
    for z in (2.36, -2.36):
        k.box((1.5, 0.3, 0.12), (0, 0.66, z), 0x9c2f2a, rough=0.5)
        k.box((0.3, 0.16, 0.2), (0, 0.6, z * 1.06), BLACK, rough=0.5)
    k.cyl((0, 1.32, 0.85), (0, 0, 1), 0.42, 2.3, BLUE, 16, rough=0.35)
    # The tank sits across the boiler like a saddle.
    k.lathe([(0.56, -0.75), (0.56, 0.75)], (0, 1.34, 0.55), (0, 0, 1), BLUE, 14, 170, 370, rough=0.35)
    k.box((1.12, 0.5, 1.5), (0, 1.16, 0.55), BLUE, rough=0.35)
    for z in (-0.18, 1.28):
        k.lathe([(0.575, -0.03), (0.575, 0.03)], (0, 1.34, z), (0, 0, 1), BRASS, 14, 170, 370, rough=0.35)
    k.cyl((0, 1.32, 2.02), (0, 0, 1), 0.44, 0.12, BLACK, 16, rough=0.5)
    k.ring((0, 1.32, 2.09), (0, 0, 1), 0.33, 0.025, BRASS, 14, 4, rough=0.35)
    k.lathe([(0, 0), (0.17, 0), (0.13, 0.1), (0.115, 0.72), (0.18, 0.78), (0.18, 0.86), (0.1, 0.86)], (0, 1.68, 1.72), (0, 1, 0), BLACK, 12, rough=0.55)
    k.lathe([(0, 0), (0.19, 0), (0.19, 0.18), (0.1, 0.34), (0, 0.38)], (0, 1.86, 0.35), (0, 1, 0), BRASS, 12, rough=0.3)
    k.cyl((0.0, 1.98, 0.95), (0, 1, 0), 0.09, 0.22, BRASS, 8, rough=0.3)
    # Headlamp.
    k.cyl((0, 1.92, 2.08), (0, 0, 1), 0.17, 0.26, BLACK, 10, rough=0.5)
    k.cyl((0, 1.92, 2.22), (0, 0, 1), 0.13, 0.03, 0xffe9b0, 10, rough=0.3, glow=True)
    # Cab.
    for s in (-1, 1):
        k.box((0.05, 0.85, 1.35), (s * 0.70, 1.22, -1.0), BLUE, rough=0.35)
        for z in (-1.65, -0.36):
            k.box((0.06, 0.85, 0.07), (s * 0.70, 2.02, z), BLUE, rough=0.35)
        k.box((0.012, 0.3, 0.9), (s * 0.735, 1.25, -1.0), BRASS, rough=0.4)
        k.text('DHR', (s * 0.745, 1.25, -1.0), 0.26, 0x7a1f1c, y=90 * s, rough=0.6)
    k.box((1.4, 1.65, 0.05), (0, 1.62, -0.33), BLUE, rough=0.35)
    k.sheet(lambda u, v: ((u - 0.5) * 1.66, 2.46 + 0.14 * math.sin(math.pi * u), -1.85 + v * 1.7), 6, 1, BLACK, rough=0.6)
    k.box((1.35, 0.55, 0.75), (0, 1.05, -2.0), BLUE2, rough=0.4)
    rnd = random.Random(2)
    for i in range(12):
        k.ball((rnd.uniform(-0.5, 0.5), 1.36, -2.0 + rnd.uniform(-0.26, 0.26)), rnd.uniform(0.09, 0.15), 0x17181a, 6, 4, rough=0.9)
    # Driver, fireman, and the man on the front who sands the rails.
    for i, (x, y, z, c, turn) in enumerate(((0.36, 1.2, -0.8, 0x3f5268, 0), (-0.36, 1.2, -1.2, 0x7a6a52, 20), (0.50, 0.92, 2.12, 0x9a9484, -60))):
        k.m = place((x, y, z), y=turn)
        k.box((0.34, 0.5, 0.2), (0, 0.36, 0), c, taper=1.12, bevel=0.05, rough=0.9)
        for q in (-1, 1):
            k.tube([(q * 0.2, 0.56, 0), (q * 0.24, 0.34, 0.04), (q * 0.14, 0.26, 0.24)], [0.055, 0.045, 0.035], c, 5, caps=False, rough=0.9)
            k.tube([(q * 0.09, 0.14, 0), (q * 0.1, 0.12, 0.26), (q * 0.1, -0.14, 0.3)] if i == 2 else [(q * 0.09, 0.14, 0), (q * 0.09, -0.3, 0)], 0.065, 0x3a3f4a, 5, rough=0.9)
        k.ball((0, 0.77, 0.02), (0.10, 0.125, 0.11), 0x7a4f38, 8, 6, rough=0.7)
        k.ball((0, 0.85, 0.0), (0.11, 0.065, 0.12), [0x9c2f2a, 0x2a2422, 0xd6cbb2][i], 8, 5, rough=0.9)
        k.m = Matrix.Identity(4)
    o = k.build(ao=0.4, ao_dist=0.7)
    budget('loco', [o], 3900)
    return o


def coach():
    """Blue and cream toy-train coach, ten little windows."""
    k = Kit('coach', 0.8)
    L, w = 6.4, 1.9
    k.box((w - 0.25, 0.14, L), (0, 0.62, 0), BLACK, rough=0.6)
    for z in (2.1, -2.1):
        for s in (-1, 1):
            for q in (-0.42, 0.42):
                wheel(k, s * (G + 0.04), z + q, 0.24)
        k.box((0.9, 0.12, 1.3), (0, 0.42, z), BLACK, rough=0.6)
    k.box((w, 0.78, L), (0, 1.08, 0), BLUE, rough=0.4)
    k.box((w + 0.02, 0.09, L + 0.02), (0, 1.50, 0), 0xe7d9b4, rough=0.5)
    k.box((w - 0.08, 0.82, L - 0.08), (0, 1.90, 0), 0x2a2a2c, rough=0.5)
    k.box((w, 0.26, L), (0, 2.38, 0), 0xe7d9b4, rough=0.45)
    n = 6
    for s in (-1, 1):
        for i in range(n + 1):
            k.box((0.06, 0.8, 0.14 if 0 < i < n else 0.3), (s * (w / 2 - 0.03), 1.9, -L / 2 + 0.12 + (L - 0.24) * i / n), 0xe7d9b4, rough=0.45)
        for i in range(n):
            z = -L / 2 + 0.12 + (L - 0.24) * (i + 0.5) / n
            x = s * (w / 2 - 0.03)
            q = [(x, 1.52, z + 0.43 * s), (x, 1.52, z - 0.43 * s), (x, 2.24, z - 0.43 * s), (x, 2.24, z + 0.43 * s)]
            k.add(q, [[0, 1, 2, 3]], 0xf2c67a, rough=0.2, glow=True)
            if i in (1, 4) or (i == 2 and s > 0):
                # Somebody at the window, elbow out.
                k.ball((s * (w / 2 - 0.02), 1.80, z), (0.10, 0.13, 0.11), 0x7a4f38, 7, 5, rough=0.7)
                k.ball((s * (w / 2 - 0.02), 1.58, z), (0.09, 0.14, 0.2), [0xc23a2e, 0xe7b02f, 0x3a8a4c][(i + (s > 0)) % 3], 7, 5, rough=0.9)
        k.box((0.012, 0.13, 3.0), (s * (w / 2 + 0.005), 1.12, 0), 0xe7d9b4, rough=0.5)
        k.text('HILL QUEEN', (s * (w / 2 + 0.016), 1.12, 0), 0.17, 0x7a1f1c, y=90 * s, rough=0.6)
    k.sheet(lambda u, v: ((u - 0.5) * (w + 0.2), 2.50 + 0.2 * math.sin(math.pi * u), (v - 0.5) * (L + 0.3)), 7, 1, 0x8f9699, rough=0.6)
    for e in (1, -1):
        k.add([(0, 0, 0)] + [((u / 7 - 0.5) * (w + 0.1), 2.50 + 0.18 * math.sin(math.pi * u / 7), 0) for u in range(8)], [[1, i + 1, i + 2] for i in range(1, 7)], 0xe7d9b4, m=Matrix.Translation((0, 0, e * L / 2)), rough=0.5)
        k.box((0.3, 0.16, 0.4), (0, 0.6, e * (L / 2 + 0.15)), BLACK, rough=0.6)
    o = k.build(ao=0.35, ao_dist=0.7)
    budget('coach', [o], 3900)
    return o


finish('darjeeling', (cottage, tea_factory, station), (loco(), coach()))
