"""Everything that shares the road. Each vehicle is under 4,000 triangles and leaves its wheels to the game."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from helpers import *
from life_tools import *

reset()
COAT[:] = [0xd9641e, 0x1f6a6a]
obs = []
SHOW = {}


def done(k, wheels, lim=4000, **kw):
    """wheels: (x, z, radius, width) for each one, only to be drawn in the preview. The game keeps its own table."""
    o = k.build(**{**dict(ao=0.5, ao_dist=0.5), **kw})
    budget(o.name, [o], lim)
    SHOW[o.name] = wheels
    obs.append(o)


# ---- the wheel: radius 1, width 1, stretched to fit each vehicle
k = Kit('wheel', 0.75)
k.lathe([(0.60, -0.42), (0.93, -0.5), (1.0, -0.36), (1.0, 0.36), (0.93, 0.5), (0.60, 0.42)], (0, 0, 0), (1, 0, 0), RUBBER, 20, rough=0.95)
k.lathe([(0.62, -0.40), (0.57, -0.40), (0.50, -0.34), (0.24, -0.38), (0.16, -0.46), (0, -0.46)], (0, 0, 0), (1, 0, 0), 0xc9c5ba, 20, rough=0.5, metal=0.05)
k.lathe([(0.62, 0.40), (0.57, 0.40), (0.50, 0.34), (0.24, 0.38), (0.16, 0.46), (0, 0.46)], (0, 0, 0), (1, 0, 0), 0xc9c5ba, 20, rough=0.5, metal=0.05)
for i in range(6):
    a = i / 6 * TAU
    for s in (-1, 1):
        k.cyl((s * 0.35, math.cos(a) * 0.4, math.sin(a) * 0.4), (1, 0, 0), 0.055, 0.05, 0x26262a, 6, rough=0.9)
done(k, [], 760, ao=0)

# ---- a two-wheeler's: thin tyre, cast spokes
k = Kit('wheel_thin', 0.8)
k.ring((0, 0, 0), (1, 0, 0), 0.86, 0.14, RUBBER, 22, 7, rough=0.95)
k.ring((0, 0, 0), (1, 0, 0), 0.72, 0.045, 0x8d8f92, 22, 5, rough=0.35, metal=0.8)
k.cyl((0, 0, 0), (1, 0, 0), 0.17, 0.34, 0x303236, 10, **chrome)
for i in range(5):
    a = i / 5 * TAU
    k.tube([(0, math.cos(a) * 0.12, math.sin(a) * 0.12), (0, math.cos(a + 0.16) * 0.72, math.sin(a + 0.16) * 0.72)], 0.045, 0x3a3c40, 5, rough=0.45, metal=0.6)
done(k, [], 760, ao=0)


# ---- the truck: a painted temple on wheels
def flower(k, at, r, y, cols, petals=8):
    """Truck-art lotus, flat on a panel that faces the way y turns it."""
    m = place(at, 0, y, 0)
    for ring_, (R, c) in enumerate(zip((1, 0.68, 0.34), cols)):
        v, f = [(0, 0, ring_ * 0.004)], []
        n = petals * 4
        for i in range(n):
            a = i / n * TAU
            w = R * r * (0.78 + 0.22 * abs(math.cos(a * petals / 2)))
            v.append((math.cos(a) * w, math.sin(a) * w, ring_ * 0.004))
        f = [[0, 1 + i, 1 + (i + 1) % n] for i in range(n)]
        k.add(v, f, c, m=m, **matt)


def truck():
    k = Kit('truck')
    Y, R, G, B, P = 0xe9b021, 0xb3231d, 0x1d7a46, 0x1f4f96, 0xd64a78
    # Chassis, tank, mudguards.
    k.box((0.9, 0.24, 6.7), (0, 0.78, 0.05), DARK, **matt)
    for s in (-1, 1):
        k.cyl((s * 0.93, 0.76, 0.35), (0, 0, 1), 0.25, 0.95, 0x2c3b55, 12, **matt)
        k.box((0.5, 0.05, 1.25), (s * 0.92, 1.08, -1.85), DARK, **matt)
        k.box((0.5, 0.55, 0.03), (s * 0.92, 0.62, -2.62), DARK, **matt)
        letters(k, 'JAI', (s * 0.92, 0.64, -2.638), 0.2, Y, y=180)
    # Cab, narrowing to the roof.
    hull(k, [(1.72, 1.08, 0.86, 2.62), (1.8, 1.13, 0.72, 2.7), (3.1, 1.13, 0.66, 2.68), (3.24, 1.1, 0.66, 2.6), (3.4, 1.07, 0.7, 1.66), (3.42, 1.04, 0.74, 1.5)], paint=True, p=7, n=20)
    k.box((1.98, 0.78, 0.03), (0, 2.13, 3.325), GLASS, x=-9.7, **glass)
    k.box((0.05, 0.82, 0.05), (0, 2.13, 3.33), Y, x=-9.7, **gloss)
    side(k, 1.137, [(1.98, 1.72), (2.98, 1.72), (2.82, 2.4), (1.98, 2.4)], GLASS, **glass)
    side(k, 1.139, [(1.9, 0.95), (3.0, 0.95), (3.0, 1.03), (1.9, 1.03)], Y, **gloss)
    side(k, 1.141, [(1.9, 1.06), (3.0, 1.06), (3.0, 1.12), (1.9, 1.12)], R, **gloss)
    for s in (-1, 1):
        flower(k, (s * 1.143, 1.4, 2.42), 0.24, s * 90, (P, 0xfaf0d8, Y))
        # Mirrors and black yak-hair tassels against the evil eye.
        k.tube([(s * 1.1, 2.3, 3.05), (s * 1.38, 2.34, 3.15), (s * 1.38, 1.9, 3.15)], 0.014, STEEL, 5, **chrome)
        k.box((0.18, 0.34, 0.04), (s * 1.38, 2.1, 3.17), DARK, bevel=0.01, **matt)
        k.tube([(s * 0.94, 0.62, 3.5), (s * 0.96, 0.44, 3.5), (s * 0.98, 0.2, 3.5)], [0.02, 0.07, 0.012], 0x0d0c0c, 7, rough=0.95)
        lamp(k, (s * 0.8, 1.02, 3.42), 0.115, HEAD)
        lamp(k, (s * 0.8, 1.27, 3.41), 0.05, AMBER, seg=8, rim=False)
        lamp(k, (s * 0.95, 0.93, -3.53), 0.075, TAIL, axis=(0, 0, -1), seg=8)
        k.box((0.05, 0.05, 0.02), (s * 0.7, 0.92, -3.545), AMBER, rough=0.2)
    k.box((1.24, 0.46, 0.05), (0, 1.2, 3.42), 0x23262a, **matt)
    for i in range(5):
        k.box((1.2, 0.035, 0.02), (0, 1.05 + i * 0.075, 3.455), STEEL, **chrome)
    k.box((2.24, 0.2, 0.12), (0, 0.66, 3.46), Y, bevel=0.02, **gloss)
    for i in range(9):
        k.add([(-1.08 + i * 0.24, 0.57, 3.523), (-0.96 + i * 0.24, 0.57, 3.523), (-0.84 + i * 0.24, 0.75, 3.523), (-0.96 + i * 0.24, 0.75, 3.523)], [[0, 1, 2, 3]], DARK, **gloss)
    # The crown over the windscreen.
    pts = [(-1.12, 2.62), (1.12, 2.62), (1.2, 2.86), (0.8, 2.98), (0.42, 3.03), (0, 3.2), (-0.42, 3.03), (-0.8, 2.98), (-1.2, 2.86)]
    k.loft([[(x, y, 3.14) for x, y in pts], [(x, y, 3.22) for x, y in pts]], R, **gloss)
    k.add([(x * 0.94, 2.655 + (y - 2.62) * 0.86, 3.226) for x, y in pts], [list(range(len(pts)))], Y, **gloss)
    letters(k, 'GOODS CARRIER', (0, 2.79, 3.232), 0.2, R)
    flower(k, (0, 3.0, 3.232), 0.09, 0, (P, 0xfaf0d8, R), 6)
    # The load bed: painted planks between posts, and a tarpaulin roped over the load.
    x0, y0, y1, za, zb = 1.17, 0.98, 2.28, -3.5, 1.6
    k.box((2.3, 0.1, 5.1), (0, 0.95, -0.95), 0x6b4a30, **matt)
    for s in (-1, 1):
        k.box((0.06, y1 - y0, zb - za), (s * x0, (y0 + y1) / 2, (za + zb) / 2), WHITE, paint='accent', **gloss)
        for i in range(6):
            z = za + 0.06 + i * (zb - za - 0.12) / 5
            k.box((0.09, y1 - y0 + 0.08, 0.1), (s * (x0 + 0.012), (y0 + y1) / 2 + 0.04, z), Y, **gloss)
        for i in range(5):
            z = za + 0.56 + i * (zb - za - 0.12) / 5
            X = s * (x0 + 0.032)
            c0, c1 = [(R, G), (B, R), (G, B), (R, B), (B, G)][i]
            fr = lambda a, b, col, o: k.add([(X + s * o, 1.63 + q * b, z + p * a) for p, q in ((-1, -1), (1, -1), (1, 1), (-1, 1))], [[0, 1, 2, 3][::-s]], col, **gloss)
            fr(0.41, 0.5, 0xf6ead0, 0)
            fr(0.36, 0.45, c0, 0.003)
            if i % 2:
                k.add([(X + s * 0.006, 1.63 + q * 0.4, z + p * 0.31) for p, q in ((0, -1), (1, 0), (0, 1), (-1, 0))], [[0, 1, 2, 3][::-s]], Y, **gloss)
            flower(k, (X + s * 0.01, 1.63, z), 0.25 if i % 2 == 0 else 0.19, s * 90, (Y if i % 2 == 0 else c1, 0xfaf0d8, c1 if i % 2 == 0 else P))
    k.box((2.34, y1 - y0, 0.06), (0, (y0 + y1) / 2, zb), WHITE, paint='accent', **gloss)
    # The tailgate, where every truck speaks its mind.
    k.box((2.36, y1 - y0, 0.07), (0, (y0 + y1) / 2, za), Y, **gloss)
    k.box((2.2, 0.36, 0.02), (0, 2.03, za - 0.04), B, **gloss)
    letters(k, 'HORN OK PLEASE', (0, 2.03, za - 0.055), 0.26, 0xfaf0d8, y=180, res=2)
    k.box((2.2, 0.62, 0.02), (0, 1.5, za - 0.04), G, **gloss)
    for x in (-0.78, 0.78):
        flower(k, (x, 1.5, za - 0.055), 0.27, 180, (P, 0xfaf0d8, Y))
    # A lotus for luck in the middle.
    for a in (-60, -30, 0, 30, 60):
        k.add([(math.sin(math.radians(a)) * r + math.cos(math.radians(a)) * w, 1.32 + math.cos(math.radians(a)) * r - math.sin(math.radians(a)) * w, za - 0.056 - (0.002 if a % 60 else 0)) for r, w in ((0, 0), (0.19, 0.055), (0.34, 0), (0.19, -0.055))], [[0, 1, 2, 3]], P if a % 60 else 0xfaf0d8, **gloss)
    letters(k, 'USE DIPPER AT NIGHT', (0, 1.09, za - 0.042), 0.13, R, y=180)
    k.box((2.3, 0.14, 0.1), (0, 0.72, -3.52), DARK, **matt)
    letters(k, 'HP 65 4021', (0, 0.72, -3.578), 0.12, 0xf3efe4, y=180)
    hull(k, [(za + 0.06, 1.0, 1.9, 2.5), (za + 0.4, 1.1, 1.9, 2.78), (-1.9, 1.12, 1.9, 2.72), (-0.6, 1.12, 1.9, 2.86), (0.8, 1.1, 1.9, 2.74), (zb - 0.06, 1.0, 1.9, 2.5)], 0x58624a, n=14, p=3, rough=0.92, metal=0)
    for z in (-2.9, -1.7, -0.5, 0.7):
        k.tube([(-1.16, 2.2, z), (-0.8, 2.74, z), (0, 2.9, z), (0.8, 2.74, z), (1.16, 2.2, z)], 0.014, 0xc9b48a, 4, rough=0.95)
    done(k, [(0.95, 2.45, 0.46, 0.26), (0.92, -1.85, 0.46, 0.46)])


truck()


def bus():
    k = Kit('bus')
    CREAM = 0xf0e8d2
    hull(k, [(-4.35, 1.1, 0.62, 2.9), (-4.25, 1.19, 0.5, 3.0), (3.9, 1.19, 0.5, 3.0), (4.32, 1.16, 0.52, 2.86), (4.48, 1.1, 0.56, 1.75)], CREAM, p=8, n=20)
    side(k, 1.196, [(-4.2, 0.62), (4.1, 0.62), (4.1, 1.2), (-4.2, 1.2)], WHITE, paint=True, **gloss)
    side(k, 1.197, [(-4.2, 1.26), (4.1, 1.26), (4.1, 1.34), (-4.2, 1.34)], WHITE, paint='accent', **gloss)
    side(k, 1.196, [(-4.2, 2.62), (4.1, 2.62), (4.1, 2.86), (-4.2, 2.86)], WHITE, paint=True, **gloss)
    for i in range(8):
        z = -3.95 + i * 0.93
        for s in (-1, 1):
            if s == 1 and i == 7:
                continue
            X = s * 1.199
            k.add([(X, y, z + d) for d, y in ((0, 1.52), (0.82, 1.52), (0.82, 2.46), (0, 2.46))], [[0, 1, 2, 3][::-s]], GLASS, **glass)
            k.box((0.02, 0.03, 0.82), (s * 1.202, 1.86, z + 0.41), STEEL, **chrome)
            if (i * 3 + s) % 4 == 1:
                # Someone leaning on the sill.
                k.ball((s * 1.2, 2.0, z + 0.42), (0.06, 0.13, 0.11), SKIN[i % 3], 7, 5, rough=0.8)
                k.ball((s * 1.2, 1.74, z + 0.42), (0.07, 0.15, 0.2), [0xb03a34, 0x2f6c8c, 0xd9a23c][i % 3], 7, 5, **cloth)
    # The door, on the left at the front, stands open more often than not.
    k.box((0.02, 1.85, 0.72), (1.199, 1.5, 3.42), 0x181a1d, **matt)
    for y in (0.62, 0.92):
        k.box((0.1, 0.04, 0.66), (1.16, y, 3.42), STEEL, **matt)
    k.tube([(1.215, 0.95, 3.0), (1.215, 2.1, 3.0)], 0.017, STEEL, 5, **chrome)
    # Face.
    k.box((2.02, 1.02, 0.03), (0, 2.18, 4.432), GLASS, x=-8.2, **glass)
    k.box((0.05, 1.04, 0.04), (0, 2.18, 4.437), CREAM, x=-8.2, **gloss)
    k.box((1.7, 0.26, 0.04), (0, 2.8, 4.36), 0x15171a, x=-8.2, **matt)
    letters(k, 'GHAT SPECIAL', (0, 2.8, 4.385), 0.19, 0xf0c040, x=-8.2)
    k.box((2.2, 0.34, 0.04), (0, 1.36, 4.475), WHITE, paint=True, **gloss)
    letters(k, 'HILL ROADWAYS', (0, 1.36, 4.5), 0.2, CREAM)
    k.box((1.1, 0.26, 0.03), (0, 0.98, 4.49), 0x222428, **matt)
    k.box((2.36, 0.22, 0.14), (0, 0.62, 4.5), DARK, bevel=0.03, **matt)
    for s in (-1, 1):
        lamp(k, (s * 0.86, 0.98, 4.48), 0.12, HEAD)
        lamp(k, (s * 1.02, 0.95, -4.37), 0.08, TAIL, axis=(0, 0, -1), seg=8)
        k.tube([(s * 1.1, 2.7, 4.35), (s * 1.36, 2.72, 4.62), (s * 1.36, 2.3, 4.62)], 0.016, DARK, 5, **matt)
        k.box((0.2, 0.36, 0.05), (s * 1.36, 2.2, 4.62), DARK, bevel=0.015, **matt)
        letters(k, 'HILL ROADWAYS', (s * 1.2, 0.91, -0.5), 0.26, CREAM, y=s * 90)
        arch(k, 2.75, 0.55, 1.2, 0.52)
        arch(k, -2.35, 0.55, 1.2, 0.52)
    # Back.
    k.box((1.7, 0.72, 0.03), (0, 2.18, -4.36), GLASS, **glass)
    k.box((2.1, 0.4, 0.03), (0, 1.36, -4.36), WHITE, paint=True, **gloss)
    letters(k, 'STOP', (-0.72, 1.36, -4.38), 0.2, CREAM, y=180)
    letters(k, 'SOUND HORN', (0.32, 1.36, -4.38), 0.19, CREAM, y=180)
    for i in range(5):
        k.tube([(0.7, 0.7 + i * 0.5, -4.4), (1.0, 0.7 + i * 0.5, -4.4)], 0.014, STEEL, 5, **chrome)
    for x in (0.7, 1.0):
        k.tube([(x, 0.6, -4.42), (x, 2.95, -4.42), (x, 3.1, -4.2)], 0.016, STEEL, 5, **chrome)
    # Roof rack with half a village's luggage.
    for s in (-1, 1):
        k.tube([(s * 0.95, 3.2, -3.9), (s * 0.95, 3.2, 1.4)], 0.018, STEEL, 5, **chrome)
        for z in (-3.9, -2.1, -0.3, 1.4):
            k.tube([(s * 0.95, 2.95, z), (s * 0.95, 3.2, z)], 0.014, STEEL, 4, **chrome)
    rnd = random.Random(4)
    z = -3.7
    for c in (0x7a3b2a, 0x3c5a6e, 0x8c7a4a, 0x55603c, 0x9a3230, 0x6e5a7a):
        w = rnd.uniform(0.5, 0.95)
        k.ball((rnd.uniform(-0.4, 0.4), 3.16, z + w / 2), (rnd.uniform(0.4, 0.55), rnd.uniform(0.18, 0.3), w / 2), c, 9, 6, rough=0.92)
        z += w * 0.86
    done(k, [(1.14, 2.75, 0.48, 0.26), (1.09, -2.35, 0.48, 0.36)])


bus()


def hatch():
    k = Kit('hatch')
    hull(k, [(-1.74, 0.62, 0.42, 0.86), (-1.7, 0.74, 0.30, 1.0), (-1.2, 0.78, 0.22, 1.0), (0.55, 0.78, 0.20, 0.96), (1.2, 0.77, 0.22, 0.9), (1.62, 0.73, 0.26, 0.76), (1.76, 0.62, 0.32, 0.64)], paint=True, p=4.5, n=20)
    # The cabin: glass all round, with the roof and pillars laid over it.
    cab = [(-1.68, 0.60, 0.9, 1.04), (-1.36, 0.66, 0.88, 1.42), (-0.9, 0.68, 0.88, 1.48), (0.1, 0.68, 0.88, 1.47), (0.92, 0.66, 0.88, 0.98)]
    hull(k, cab, GLASS, p=5, n=20, **glass)
    k.loft([[(x * 0.655, 1.44 + 0.055 * (1 - abs(x) ** 3), z) for x in (-1, -0.8, -0.4, 0, 0.4, 0.8, 1)] + [(x * 0.63, 1.415, z) for x in (0.9, 0, -0.9)] for z in (-1.42, -1.3, -0.4, 0.16, 0.26)], WHITE, paint=True, **gloss)
    for s in (-1, 1):
        for a, b, w in (((0.655, 1.45, 0.2), (0.685, 0.95, 0.88), 0.03), ((0.668, 1.46, -0.42), (0.71, 0.95, -0.42), 0.035), ((0.655, 1.44, -1.3), (0.7, 0.95, -1.62), 0.055)):
            k.tube([(s * p[0], p[1], p[2]) for p in (a, b)], w, WHITE, 5, paint=True, **gloss)
        lamp(k, (s * 0.56, 0.66, 1.66), 0.1, HEAD, axis=(s * 0.25, 0.25, 1))
        k.box((0.09, 0.22, 0.06), (s * 0.66, 0.82, -1.7), TAIL, bevel=0.015, rough=0.2, glow=True)
        k.box((0.09, 0.07, 0.065), (s * 0.66, 0.67, -1.71), AMBER, bevel=0.01, rough=0.2)
        k.box((0.12, 0.1, 0.07), (s * 0.84, 0.99, 0.62), WHITE, bevel=0.02, paint=True, **gloss)
        k.box((0.02, 0.03, 0.13), (s * 0.785, 0.84, -0.2), DARK, **matt)
        k.box((0.02, 0.03, 0.13), (s * 0.785, 0.84, -1.0), DARK, **matt)
        arch(k, 1.08, 0.33, 0.781, 0.22)
        arch(k, -1.12, 0.33, 0.781, 0.22)
        # Heads inside.
        k.ball((s * 0.3, 1.13, 0.0), (0.1, 0.13, 0.1), SKIN[1], 7, 5, rough=0.8)
    side(k, 0.786, [(-1.0, 0.42), (0.7, 0.42), (0.7, 0.47), (-1.0, 0.47)], DARK, **matt)
    k.box((0.62, 0.12, 0.05), (0, 0.6, 1.76), DARK, bevel=0.01, **matt)
    k.box((1.3, 0.16, 0.12), (0, 0.38, 1.72), DARK, bevel=0.03, **matt)
    k.box((1.36, 0.16, 0.12), (0, 0.4, -1.72), DARK, bevel=0.03, **matt)
    for z, y in ((1.79, 0.42), (-1.79, 0.56)):
        k.box((0.46, 0.11, 0.015), (0, y, z), 0xf1efe6, **matt)
        letters(k, 'HP 01 2718', (0, y, z + math.copysign(0.01, z)), 0.075, DARK, y=0 if z > 0 else 180)
    # A suitcase or two on the roof: this family is on holiday.
    k.box((0.9, 0.22, 0.6), (0, 1.62, -0.75), 0x7d3f2a, bevel=0.04, rough=0.85)
    k.box((0.72, 0.18, 0.5), (0.05, 1.6, -0.15), 0x2f4b6b, bevel=0.04, rough=0.85)
    done(k, [(0.74, 1.08, 0.29, 0.17), (0.74, -1.12, 0.29, 0.17)])


hatch()


def jeep():
    """The shared jeep that leaves when it is full, and it is always full."""
    k = Kit('jeep')
    hull(k, [(-2.1, 0.8, 0.5, 1.12), (-2.05, 0.86, 0.42, 1.16), (0.75, 0.86, 0.40, 1.16), (1.75, 0.8, 0.44, 1.08), (1.98, 0.76, 0.5, 1.02)], paint=True, p=9, n=20)
    hull(k, [(-2.05, 0.78, 1.1, 1.86), (-1.98, 0.81, 1.1, 1.9), (0.42, 0.8, 1.1, 1.9), (0.85, 0.77, 1.1, 1.2)], GLASS, p=9, n=20, **glass)
    k.box((1.62, 0.09, 2.62), (0, 1.91, -0.76), WHITE, bevel=0.035, paint=True, **gloss)
    for s in (-1, 1):
        for z, w in ((0.36, 0.09), (-0.55, 0.09), (-1.38, 0.09), (-2.0, 0.12)):
            k.box((0.05, 0.78, w), (s * 0.805, 1.5, z), WHITE, paint=True, x=-26 if z > 0 else 0, **gloss)
        k.box((0.28, 0.07, 1.5), (s * 0.86, 0.9, 1.2), DARK, bevel=0.02, **matt)
        k.box((0.14, 0.05, 2.2), (s * 0.92, 0.42, -0.45), DARK, bevel=0.015, **matt)
        lamp(k, (s * 0.6, 0.86, 1.97), 0.105, HEAD)
        k.box((0.1, 0.3, 0.05), (s * 0.76, 0.86, -2.1), TAIL, bevel=0.015, rough=0.2, glow=True)
        k.tube([(s * 0.82, 1.18, 0.75), (s * 1.0, 1.22, 0.8)], 0.014, DARK, 4, **matt)
        k.box((0.13, 0.2, 0.05), (s * 1.02, 1.28, 0.8), DARK, bevel=0.015, **matt)
        arch(k, 1.25, 0.42, 0.865, 0.42)
        arch(k, -1.25, 0.42, 0.865, 0.42)
        k.ball((s * 0.36, 1.42, 0.05), (0.1, 0.13, 0.1), SKIN[0], 7, 5, rough=0.8)
        k.ball((s * 0.36, 1.42, -0.9), (0.1, 0.13, 0.1), SKIN[2], 7, 5, rough=0.8)
    side(k, 0.868, [(-2.0, 0.98), (0.9, 0.98), (0.9, 1.05), (-2.0, 1.05)], WHITE, paint='accent', **gloss)
    k.box((0.98, 0.3, 0.05), (0, 0.84, 1.98), 0x202226, **matt)
    for i in range(6):
        k.box((0.05, 0.28, 0.03), (-0.4 + i * 0.16, 0.84, 2.0), STEEL, **chrome)
    k.box((1.72, 0.17, 0.16), (0, 0.5, 2.04), DARK, bevel=0.03, **matt)
    k.box((1.7, 0.17, 0.12), (0, 0.5, -2.12), DARK, bevel=0.03, **matt)
    k.box((1.0, 0.17, 0.02), (0, 1.81, 0.45), 0xe9b021, x=-26, **gloss)
    letters(k, 'KAZA TAXI', (0, 1.8, 0.475), 0.13, DARK, x=-26)
    # Spare wheel, rack, bedding rolls and a sack of potatoes.
    k.lathe([(0.12, -0.08), (0.30, -0.1), (0.33, 0), (0.30, 0.1), (0.12, 0.08)], (0, 1.05, -2.24), (0, 0, 1), RUBBER, 14, rough=0.95)
    k.cyl((0, 1.05, -2.25), (0, 0, 1), 0.17, 0.12, 0xb4b0a6, 12, **matt)
    for s in (-1, 1):
        k.tube([(s * 0.72, 2.08, -1.95), (s * 0.72, 2.08, 0.35)], 0.016, STEEL, 5, **chrome)
        for z in (-1.95, -0.8, 0.35):
            k.tube([(s * 0.72, 1.93, z), (s * 0.72, 2.08, z)], 0.013, STEEL, 4, **chrome)
    k.cyl((0, 2.12, -1.65), (1, 0, 0), 0.17, 1.2, 0x9b3530, 10, **cloth)
    k.cyl((0, 2.12, -1.28), (1, 0, 0), 0.17, 1.15, 0x4b6a4a, 10, **cloth)
    k.box((1.1, 0.28, 0.62), (0, 2.1, -0.72), 0x3a5f8a, bevel=0.05, **cloth)
    k.ball((0.2, 2.1, -0.08), (0.42, 0.19, 0.3), 0xb39c6a, 9, 6, **cloth)
    done(k, [(0.8, 1.25, 0.36, 0.22), (0.8, -1.25, 0.36, 0.22)])


jeep()


def scooter():
    k = Kit('scooter', 0.85)
    hull(k, [(-0.86, 0.05, 0.6, 0.78), (-0.74, 0.14, 0.42, 0.82), (-0.45, 0.19, 0.34, 0.8), (-0.12, 0.17, 0.32, 0.74), (0.02, 0.12, 0.3, 0.6)], paint=True, p=2.6, n=14)
    k.box((0.34, 0.06, 0.42), (0, 0.29, 0.2), DARK, bevel=0.02, **matt)
    # Leg shield and front apron.
    k.loft([[(x * w, y, z + 0.05 * (1 - x * x)) for x in (-1, -0.6, 0, 0.6, 1)] + [(x * w * 0.8, y, z - 0.04) for x in (0.8, 0, -0.8)] for y, z, w in ((0.27, 0.42, 0.17), (0.5, 0.47, 0.2), (0.78, 0.42, 0.17), (0.94, 0.36, 0.1))], WHITE, paint=True, **gloss)
    k.ball((0, 0.44, 0.62), (0.075, 0.09, 0.2), WHITE, 10, 6, paint=True, **gloss)
    k.box((0.26, 0.09, 0.62), (0, 0.8, -0.38), 0x26201d, bevel=0.03, **cloth)
    k.tube([(0, 0.9, 0.36), (0, 1.02, 0.33)], 0.05, WHITE, 8, paint=True, **gloss)
    k.tube([(-0.32, 1.06, 0.2), (-0.12, 1.05, 0.31), (0.12, 1.05, 0.31), (0.32, 1.06, 0.2)], 0.016, DARK, 6, **matt)
    lamp(k, (0, 1.02, 0.4), 0.07, HEAD)
    k.box((0.16, 0.06, 0.04), (0, 0.66, -0.87), TAIL, bevel=0.01, rough=0.2, glow=True)
    for s in (-1, 1):
        k.tube([(s * 0.26, 1.06, 0.26), (s * 0.3, 1.2, 0.27)], 0.008, STEEL, 4, **chrome)
        k.ball((s * 0.31, 1.24, 0.27), (0.055, 0.04, 0.015), DARK, 8, 4, **matt)
        k.tube([(s * 0.06, 0.27, 0.64), (s * 0.06, 0.66, 0.5)], 0.018, STEEL, 5, **chrome)
    k.cyl((-0.16, 0.34, -0.6), (0, 0.12, 1), 0.055, 0.4, 0x55565a, 9, **matt)
    seated(k, (0, 0.86, -0.22), (0.32, 1.07, 0.2), (0.13, 0.32, 0.2), lean=0.06, legs=0x35405a, helmet=0x9c2b24)
    # The pillion sits sideways, as grandmothers have always done.
    torso(k, (0, 0.88, -0.58), (0.0, 1.34, -0.56), 0.17, col=0xb8432f, paint=False)
    head(k, (0, 1.53, -0.54), SKIN[0], scarf=0xe0a030, r=0.1)
    limb(k, [(0.02, 0.88, -0.6), (0.3, 0.86, -0.56), (0.34, 0.5, -0.56), (0.33, 0.34, -0.54)], [0.12, 0.12, 0.11, 0.13], 0xb8432f, 9)
    limb(k, [(0.17, 1.28, -0.56), (0.24, 1.08, -0.46), (0.13, 1.0, -0.28)], [0.05, 0.045, 0.035], 0xb8432f)
    k.box((0.16, 0.2, 0.26), (-0.23, 1.0, -0.46), 0xd9b25a, bevel=0.03, **cloth)
    done(k, [(0, 0.64, 0.225, 0.11), (0, -0.62, 0.225, 0.12)])


scooter()


def tourer(name, wave):
    """A traveller on a loaded motorcycle, going the other way. The second one has a hand up."""
    k = Kit(name, 0.85)
    k.box((0.24, 0.32, 0.36), (0, 0.46, 0.05), 0x55585d, bevel=0.03, rough=0.45, metal=0.5)
    k.cyl((0, 0.72, 0.12), (0, 1, 0.25), 0.095, 0.24, 0x3a3c40, 10, rough=0.5, metal=0.5)
    hull(k, [(-0.12, 0.09, 0.86, 1.0), (0.02, 0.14, 0.8, 1.06), (0.26, 0.17, 0.78, 1.12), (0.44, 0.1, 0.84, 1.06)], paint=True, p=2.5, n=14)
    k.box((0.24, 0.1, 0.7), (0, 0.87, -0.4), 0x231d1a, bevel=0.035, **cloth)
    k.tube([(0, 0.95, 0.5), (0, 0.5, 0.0), (0, 0.42, -0.3), (0, 0.8, -0.72)], 0.024, DARK, 6, smooth=2, **matt)
    for s in (-1, 1):
        k.tube([(s * 0.09, 0.32, 0.78), (s * 0.09, 1.04, 0.5)], 0.024, STEEL, 6, **chrome)
        k.tube([(s * 0.09, 0.32, -0.7), (s * 0.08, 0.42, -0.2)], 0.022, DARK, 5, **matt)
        k.tube([(s * 0.12, 0.38, -0.62), (s * 0.13, 0.84, -0.5)], 0.028, 0x9a2a22, 7, **matt)
        k.tube([(s * 0.05, 1.08, 0.5), (s * 0.28, 1.14, 0.42), (s * 0.4, 1.12, 0.3)], 0.014, DARK, 5, smooth=2, **matt)
        k.tube([(s * 0.26, 1.14, 0.42), (s * 0.32, 1.3, 0.42)], 0.007, DARK, 4, **matt)
        k.ball((s * 0.34, 1.33, 0.42), (0.06, 0.045, 0.014), DARK, 8, 4, **matt)
        # Aluminium boxes, dented on every pass.
        k.box((0.2, 0.36, 0.44), (s * 0.31, 0.72, -0.72), 0xa9adb0, bevel=0.025, rough=0.4, metal=0.7)
        k.box((0.05, 0.05, 0.025), (s * 0.12, 0.99, 0.56), AMBER, rough=0.2)
    lamp(k, (0, 0.98, 0.62), 0.09, HEAD)
    k.loft([[(x * 0.15, 1.06, 0.6 + 0.03 * (1 - x * x)) for x in (-1, 0, 1)], [(x * 0.13, 1.34, 0.46 + 0.03 * (1 - x * x)) for x in (-1, 0, 1)]], 0x8ea4a8, caps=False, **glass)
    k.lathe([(0.35, -0.06), (0.37, 0), (0.35, 0.06)], (0, 0.34, 0.78), (1, 0, 0), WHITE, 10, a0=-10, a1=130, paint=True, **gloss)
    k.box((0.12, 0.06, 0.03), (0, 0.84, -0.86), TAIL, bevel=0.01, rough=0.2, glow=True)
    k.tube([(-0.12, 0.4, 0.2), (-0.15, 0.3, -0.1), (-0.17, 0.42, -0.75)], [0.024, 0.026, 0.045], STEEL, 8, smooth=2, **chrome)
    k.cyl((0, 1.03, -0.72), (1, 0, 0), 0.14, 0.62, 0xd0702a, 10, **cloth)
    k.cyl((0, 1.24, -0.72), (1, 0, 0), 0.09, 0.56, 0x3d5a40, 9, **cloth)
    # A little prayer flag on the mirror.
    for i, c in enumerate((0x2f62a8, 0xf0ece0, 0xc23a2e)):
        k.add([(-0.34, 1.28 - i * 0.07, 0.41 - i * 0.05), (-0.34, 1.28 - i * 0.07, 0.35 - i * 0.05), (-0.34, 1.21 - i * 0.07, 0.35 - i * 0.05), (-0.34, 1.21 - i * 0.07, 0.41 - i * 0.05)], [[0, 1, 2, 3]], c, **cloth)
    seated(k, (0, 0.94, -0.18), (0.4, 1.13, 0.3), (0.19, 0.38, -0.02), lean=0.12, legs=0x24272c, wave=wave)
    done(k, [(0, 0.78, 0.335, 0.11), (0, -0.7, 0.325, 0.13)])


tourer('tourer', False)
tourer('tourer_wave', True)

if '--no-pictures' not in sys.argv:
    byname = {o.name: o for o in obs}
    def dress(name, x, z=0.0):
        """Stand a vehicle on its wheels at x for its portrait."""
        out = [byname[name].copy()]
        bpy.context.scene.collection.objects.link(out[0])
        out[0].location = (x, -z, 0)
        for wx, wz, r, w in SHOW[name]:
            for s in ((-1, 1) if wx else (1,)):
                o = byname['wheel_thin' if name in ('scooter', 'tourer', 'tourer_wave') else 'wheel'].copy()
                bpy.context.scene.collection.objects.link(o)
                o.location = (x + s * wx, -(z + wz), r)
                o.scale = (w, r, r)
                out.append(o)
        return out
    a = dress('truck', 0) + dress('bus', 4.2)
    preview('traffic_big.png', a, az=38, el=12, size=(1500, 800), lens=70)
    preview('traffic_back.png', a, az=205, el=12, size=(1500, 800), lens=70)
    b = dress('hatch', 0) + dress('jeep', 2.8)
    preview('traffic_cars.png', b, az=36, el=14, size=(1300, 700), lens=70)
    c = dress('scooter', 0) + dress('tourer', 1.5) + dress('tourer_wave', 3.0)
    preview('traffic_two.png', c, az=40, el=12, size=(1300, 700), lens=70)
    for o in a + b + c:
        bpy.data.objects.remove(o)
export('traffic.glb', obs, quant=13)
