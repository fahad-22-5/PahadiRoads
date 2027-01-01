"""North Sikkim: painted timber homes on stone, a monastery with tiered yellow roofs, and tall vertical prayer flags."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from house_tools import *

reset()
Kit.skinned = True
GREEN, SKY, CREAM = 0x4f7462, 0x5c8494, 0xd2c6a8
RUST, RUST2, GOLD, MADDER = 0x7a5044, 0x856a5e, 0xb58a3c, 0x74342a


def home_sikkim(lod):
    k = Kit(f'home_sikkim_LOD{lod}')
    w, d = 7.2, 5.6
    plinth(k, w + 0.8, d + 1.8, courses=lod == 0)
    k.box((w, 0.95, d), (0, 0.47, 0), STONE, **masonry)
    k.box((w - 0.1, 1.85, d - 0.1), (0, 1.85, 0), CREAM, rough=0.9)
    k.box((w + 1.7, 0.16, d + 1.9), (0, 2.85, 0.1), WOOD2, **wood)
    k.box((w, 2.3, d), (0, 4.08, 0), GREEN, **wood)
    gable(k, w, d + 1.3, 5.22, 1.5, 0.55, RUST, RUST2, lod=lod, skin='tin', end=GREEN)
    f = d / 2
    if lod == 0:
        planks(k, w, 2.3, (0, 4.08, f), GREEN, pitch=0.26)
        for e in (1, -1):
            planks(k, d, 2.3, (e * w / 2, 4.08, 0), GREEN, y=90 * e, pitch=0.3)
        # Timber frame shows as cream lines on the painted boards.
        for x in (-w / 2 + 0.08, -1.2, 1.2, w / 2 - 0.08):
            k.box((0.14, 2.3, 0.05), (x, 4.08, f + 0.03), CREAM, **wood)
        for y in (3.02, 5.1):
            k.box((w, 0.14, 0.05), (0, y, f + 0.035), CREAM, **wood)
        for x in (-2.4, 0, 2.4):
            window(k, (x, 4.15, f + 0.05), 1.45, 1.2, MAROON)
            k.box((1.8, 0.12, 0.2), (x, 4.94, f + 0.1), 0x7a4a40, **wood)
            printed(k, 'frieze', (x, 4.94, f + 0.204), 1.8, 0.10, part=(0, 0, 0.5, 1))
        window(k, (-2.2, 1.9, f + 0.0), 1.3, 1.15, TEAL)
        window(k, (2.3, 1.9, f + 0.0), 1.3, 1.15, TEAL)
        door(k, (0.2, 0.05, f + 0.03), 1.05, 2.1, MAROON)
        for e in (1, -1):
            window(k, (e * (w / 2 + 0.03), 4.15, 0.2), 1.3, 1.15, MAROON, y=90 * e)
        z = f + 0.95
        railing(k, (-w / 2 - 0.75, 0, z), (w / 2 + 0.75, 0, z), 2.92, MUSTARD, 17)
        for x in (-w / 2 - 0.7, -1.4, 1.4, w / 2 + 0.7):
            post(k, x, z, 0.03, 2.72, 0.07, WOOD)
            post(k, x, z, 2.93, 4.72, 0.06, WOOD)
        # Flower pots: oil tins full of marigolds and geraniums.
        for i in range(9):
            x = -3.3 + i * 0.82
            if abs(x - 0.2) > 0.8:
                plant(k, (x, 0.03, f + 0.72), 0.42, seed=100 + i, bloom=[0xc07a30, 0xa8303e, 0xc56a90][i % 3])
        for i in range(6):
            plant(k, (-3.6 + i * 1.4, 2.93, z - 0.17), 0.34, seed=120 + i, bloom=[0xa8303e, 0xc07a30][i % 2])
        beam(k, (w + 1.6, 0.12, 0.12), (0, 4.76, z), WOOD2)
        flags(k, (-w / 2 - 0.7, 4.7, z + 0.08), (w / 2 + 0.7, 4.7, z + 0.08), 0.14, 24, 0.28)
        signboard(k, 'momo', (-2.2, 2.60, z + 0.10), 1.9, 0.475)
        ware(k, 'gas', (3.3, 0.03, f + 0.3), 0)
        ware(k, 'chair', (-3.0, 0.03, f + 0.45), 20)
        ware(k, 'chair', (1.3, 0.03, f + 0.45), -25, tint=0xd0a090)
        firewood(k, (-w / 2 - 0.25, 0.02, -0.8), 2.6, 1.2, y=-90, seed=44)
        washing(k, (0.3, 4.6, z - 0.2), (3.8, 4.6, z - 0.2), 0.06, 15)
        printed(k, 'calendar', (1.15, 1.6, f - 0.03), 0.26, 0.39)
        pipe(k, [(w / 2 + 0.06, 5.1, f), (w / 2 + 0.06, 0.1, f)], 0.045)
        dish(k, (-2.9, 5.55, f + 0.4), 10)
    else:
        for x in (-2.4, 0, 2.4):
            window(k, (x, 4.15, f + 0.05), 1.45, 1.2, MAROON, panes=False)
        k.box((w + 1.5, 0.7, 0.06), (0, 3.35, f + 0.95), MUSTARD, rough=0.8)
    return k.build(ao=0.5 if lod == 0 else 0.3, ao_dist=1.4)


def monastery(lod):
    """Three receding storeys under broad yellow roofs, every beam painted."""
    k = Kit(f'monastery_LOD{lod}')
    w, d = 11.4, 9.2
    plinth(k, w + 1.6, d + 2.2, down=3.4, courses=lod == 0)
    k.box((w + 1.2, 0.5, d + 1.8), (0, 0.2, 0.2), STONE2, **masonry)
    k.box((w + 1.3, 0.07, d + 1.9), (0, 0.44, 0.2), 0xa29a8c, bevel=0.0 if lod else 0.02, **concrete)
    y = 0.45

    def tier(w, d, y, h, over, rise, wall):
        k.box((w, h, d), (0, y + h / 2, 0), wall, rough=0.92)
        k.box((w + 0.24, 0.34, d + 0.24), (0, y + h - 0.16, 0), MADDER, rough=0.85)
        k.box((w + 0.5, 0.14, d + 0.5), (0, y + h + 0.05, 0), GOLD, rough=0.55)
        if lod == 0:
            n = int(w / 0.62)
            for i in range(n):
                x = -w / 2 + (i + 0.5) * w / n
                for z in (d / 2 + 0.28,):
                    k.box((0.2, 0.17, 0.36), (x, y + h + 0.19, z), [TEAL, 0x9c4234, 0x3f5f88][i % 3], bevel=0.02, **wood)
        # Hipped roof with lifted corners.
        W, D = w / 2 + over, d / 2 + over
        iw, idp = w / 2 * 0.70, d / 2 * 0.70
        y0, y1 = y + h + 0.30, y + h + 0.30 + rise
        lift = 0.30
        a = [(-W, y0 + lift, D), (0, y0, D), (W, y0 + lift, D), (W, y0, 0), (W, y0 + lift, -D), (0, y0, -D), (-W, y0 + lift, -D), (-W, y0, 0)]
        b = [(-iw, y1, idp), (0, y1, idp), (iw, y1, idp), (iw, y1, 0), (iw, y1, -idp), (0, y1, -idp), (-iw, y1, -idp), (-iw, y1, 0)]
        k.add(a + b, [[i, (i + 1) % 8, 8 + (i + 1) % 8, 8 + i] for i in range(8)], 0xa8893e, rough=0.55, skin='tin')
        if lod == 0:
            # Standing seams down every slope, and a painted band under the eave.
            for e, (sx, sz) in enumerate(((0, 1), (0, -1), (1, 0), (-1, 0))):
                L0, L1 = (W, iw) if sz else (D, idp)
                m = round(L0 * 2 / 0.55)
                for i in range(1, m):
                    t = -1 + 2 * i / m
                    up = lift * abs(t)
                    p = (t * L0, y0 + up + 0.02, sz * D) if sz else (sx * W, y0 + up + 0.02, t * L0)
                    q = (t * L1, y1 + 0.02, sz * idp) if sz else (sx * iw, y1 + 0.02, t * L1)
                    k.tube([p, q], 0.022, 0x8f7434, 4, caps=False, rough=0.5, skin='none')
            printed(k, 'frieze', (0, y + h - 0.16, d / 2 + 0.126), w + 0.2, 0.30)
            for e in (1, -1):
                printed(k, 'frieze', (e * (w / 2 + 0.126), y + h - 0.16, 0), d + 0.2, 0.30, y=90 * e, part=(0, 0, 0.8, 1))
        k.add([(p[0], p[1] - 0.14, p[2]) for p in a] + a, [[i, 8 + i, 8 + (i + 1) % 8, (i + 1) % 8] for i in range(8)], MADDER, rough=0.8)
        k.add([(p[0], p[1] - 0.12, p[2]) for p in a], [list(range(8))[::-1]], WOOD2, **wood)
        return y1

    y = tier(w, d, y, 3.6, 1.15, 0.72, CREAM)
    y = tier(w * 0.70, d * 0.70, y - 0.05, 2.5, 1.0, 0.66, MADDER)
    y = tier(w * 0.42, d * 0.42, y - 0.05, 1.7, 0.85, 1.05, CREAM)
    k.box((w * 0.32, 0.12, d * 0.32), (0, y, 0), GOLD, **metal)
    k.lathe([(0, 0), (0.5, 0), (0.34, 0.3), (0.55, 0.62), (0.18, 0.95), (0.26, 1.15), (0.05, 1.5), (0, 1.9)], (0, y, 0), (0, 1, 0), GOLD, 20 if lod == 0 else 6, **metal)
    f = d / 2
    if lod == 0:
        for x in (-2.7, -0.95, 0.95, 2.7):
            k.box((0.28, 3.0, 0.28), (x, 1.95, f + 1.1), MADDER, bevel=0.03, **wood)
            k.box((1.15, 0.24, 0.34), (x, 3.42, f + 1.1), TEAL, bevel=0.05, **wood)
            k.box((0.36, 0.14, 0.36), (x, 0.52, f + 1.1), GOLD, **metal)
        k.box((6.6, 0.3, 0.42), (0, 3.68, f + 1.1), GOLD, **wood)
        printed(k, 'frieze', (0, 3.68, f + 1.316), 6.6, 0.26, part=(0, 0, 1, 1))
        door(k, (0, 0.5, f + 0.03), 2.0, 2.4, MADDER)
        for s in (-1, 1):
            k.ring((s * 0.42, 1.75, f + 0.13), (0, 0, 1), 0.15, 0.03, GOLD, 18, 6, **metal)
        for x in (-4.4, -2.8, 2.8, 4.4):
            window(k, (x, 2.15, f + 0.03), 1.05, 1.5, 0x2a2422)
            k.box((1.6, 0.16, 0.34), (x, 3.08, f + 0.14), MUSTARD, rough=0.8)
        for x in (-2.7, -0.9, 0.9, 2.7):
            window(k, (x, 6.0, d * 0.35 + 0.03), 1.0, 1.2, 0x2a2422)
        window(k, (0, 8.6, d * 0.21 + 0.03), 1.8, 0.85, 0x2a2422)
        for e in (1, -1):
            for z in (-2.6, 0, 2.6):
                window(k, (e * (w / 2 + 0.03), 2.15, z), 1.0, 1.4, 0x3a2f2a, y=90 * e)
        for i, n in enumerate((3.2, 2.4)):
            k.box((8.0 - i, 0.24, 0.5), (0, 0.32 - i * 0.24, f + 1.7 + i * 0.45), STONE, bevel=0.02, **concrete)
        for s in (-1, 1):
            for i in range(5):
                k.cyl((s * (3.5 + i * 0.52), 1.0, f + 1.0), (0, 1, 0), 0.17, 0.55, [GOLD, MADDER][i % 2], 16, **metal)
            k.box((2.8, 0.12, 0.5), (s * 4.55, 0.62, f + 1.0), 0x7a4a40, **wood)
            k.box((2.8, 0.12, 0.5), (s * 4.55, 1.38, f + 1.0), 0x7a4a40, **wood)
            plant(k, (s * 2.1, 0.47, f + 1.0), 0.5, seed=7 + s, bloom=0xc07a30)
        flags(k, (-5.9, 4.4, f + 1.4), (0, 10.6, 0.5), 0.5, 20, 0.32)
        flags(k, (5.9, 4.4, f + 1.4), (0, 10.6, 0.5), 0.5, 20, 0.32)
    else:
        for x in (-3.6, 3.6):
            k.box((2.6, 1.6, 0.05), (x, 2.15, f + 0.03), 0x2a2422, rough=0.7)
        k.box((2.2, 2.5, 0.06), (0, 1.7, f + 0.03), MADDER, rough=0.8)
        k.box((6.0, 1.3, 0.05), (0, 6.0, d * 0.35 + 0.03), 0x2a2422, rough=0.7)
    return k.build(ao=0.5 if lod == 0 else 0.3, ao_dist=1.8)


def darchog(lod):
    """Prayer flags on tall poles, a row of them for the departed: white, then one of each colour."""
    k = Kit(f'darchog_LOD{lod}')
    rnd = random.Random(3)
    n = 9
    for i in range(n):
        x = -3.2 + i * 0.8
        z = rnd.uniform(-0.35, 0.35)
        h = rnd.uniform(6.2, 7.8)
        lean = rnd.uniform(-1.5, 1.5)
        k.m = place((x, -0.6, z), z=lean)
        k.tube([(0, 0, 0), (0, h, 0)], [0.05, 0.025], 0xb39a62, 5 if lod == 0 else 3, caps=False, **wood)
        c = [0xf0ece0, 0x2f62a8, 0xf0ece0, 0xc23a2e, 0x3a8a4c, 0xe7b02f][i % 6]
        rows = 9 if lod == 0 else 3
        wide = 0.55
        v = [(0.03 + s * wide, 1.7 + (h - 1.9) * j / rows, 0.10 * math.sin(j * 1.3 + i) * s) for j in range(rows + 1) for s in (0, 1)]
        k.add(v, [[2 * j, 2 * j + 1, 2 * j + 3, 2 * j + 2] for j in range(rows)], c, rough=0.9, wave=True)
    k.m = Matrix.Identity(4)
    return k.build(ao=0)


finish('sikkim', (home_sikkim, monastery, darchog))
