"""Places to stop, and the furniture of a hill road. The game letters the boards.

Buildings face +z, towards the road, and stand on a pad whose top is y = 0.
"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from house_tools import *

reset()
Kit.skinned = True
paint = dict(rough=0.75, skin='none')
TINS = (0x8f9698, 0x7f8688, 0x9aa0a0)
obs = []


def done(k, lim, **kw):
    o = k.build(**{**dict(ao=0.55, ao_dist=0.7), **kw})
    budget(o.name, [o], lim)
    obs.append(o)


def stall():
    """Chai, Maggi, biscuits, petrol in old bottles."""
    k = Kit('chai_stall')
    k.box((5.4, 0.5, 4.8), (0, -0.2, 0), STONE, **masonry)
    k.box((5.5, 0.07, 4.9), (0, 0.03, 0), 0xa29a8c, bevel=0.02, **concrete)
    # Three plank walls and a counter.
    planks(k, 4.2, 2.3, (0, 1.2, -1.72), 0x86684c, pitch=0.24)
    k.box((4.2, 2.3, 0.02), (0, 1.2, -1.74), WOOD2, **wood)
    for s in (-1, 1):
        for turn in (90, -90):
            planks(k, 2.3, 2.3, (s * 2.1, 1.2, -0.55), [0x86684c, TEAL][turn == 90 * s], y=turn, pitch=0.22)
        post(k, s * 2.1, 0.72, 0.05, 2.62, 0.06, WOOD2)
        k.tube([(s * 2.35, 0.05, 2.15), (s * 2.33, 1.3, 2.16), (s * 2.36, 2.72, 2.15)], [0.06, 0.055, 0.05], WOOD2, 7, **wood)
    planks(k, 4.0, 0.92, (0, 0.52, 0.74), TEAL, pitch=0.2)
    for x in (-1.45, 0.15):
        printed(k, 'chips' if x > 0 else 'tin', (x, 0.50, 0.785), 0.62 if x < 0 else 1.1, 0.62 if x < 0 else 0.55)
    beam(k, (4.25, 0.055, 0.64), (0, 1.0, 0.62), WOODL)
    shed(k, 5.0, 4.3, 2.35, 2.80, 0.38, -1, TINS, rust=0.8)
    # Stones and a tyre keep the roof on.
    for i, (x, z) in enumerate(((-1.9, -0.9), (-0.4, 0.6), (1.5, -0.4), (0.7, 1.4))):
        k.ball((x, 2.50 + 0.088 * (z + 1.0) + 0.14, z), (0.17, 0.10, 0.13), [STONE, STONE2][i % 2], 8, 6, y=i * 50, **stone)
    ware(k, 'tyre', (-1.2, 2.66, 1.0), 20, 0.95, x=-95)
    # Its name goes up here.
    k.box((3.9, 0.70, 0.05), (0, 2.98, 2.405), 0x6e2a22, **wood)
    for s in (-1, 1):
        beam(k, (4.0, 0.05, 0.07), (0, 2.98 + s * 0.355, 2.41), WOOD2)
        beam(k, (0.06, 0.95, 0.05), (s * 1.6, 2.88, 2.35), WOOD2)
    # The stove, and everything that belongs on a counter.
    k.box((0.62, 0.13, 0.38), (-1.3, 1.095, 0.6), 0x4a4a48, bevel=0.015, **metal)
    for x in (-1.45, -1.15):
        k.ring((x, 1.17, 0.6), (0, 1, 0), 0.085, 0.012, 0x1c1b1a, 12, 5, **metal)
        k.cyl((x, 1.165, 0.6), (0, 1, 0), 0.05, 0.012, 0x5a86c8, 8, rough=0.5, glow=True)
    kettle(k, (-1.45, 1.18, 0.6), 0.13)
    pot(k, (-1.13, 1.18, 0.6), 0.115, 0.12, lid=False, col=0x77726a)
    k.tube([(-1.03, 1.28, 0.6), (-0.82, 1.33, 0.66)], 0.011, 0x2b2522, 5, **metal)
    pot(k, (-0.66, 1.03, 0.56), 0.14, 0.17)
    for i, c in enumerate((0xa8763c, 0xc9a24e, 0x84492a, 0xd2c294)):
        jar(k, (-0.34 + i * 0.16, 1.028, 0.54), c)
    k.box((0.34, 0.015, 0.24), (0.55, 1.035, 0.66), STEEL, **metal)
    for i in range(6):
        glass_chai(k, (0.44 + (i % 3) * 0.10, 1.043, 0.71 - (i // 3) * 0.10))
    packet(k, 'soap', (0.95, 1.12, 0.56), (0.28, 0.18, 0.15), (0.1, 0.01, 0.34, 0.2), y=12)
    # Strips of packets hang from the beam.
    beam(k, (4.3, 0.10, 0.09), (0, 2.46, 0.76), WOOD2)
    strips(k, 0.75, 1.95, 2.42, 0.80, 8, 5, 4)
    strips(k, -1.95, -1.65, 2.42, 0.80, 3, 4, 9)
    shelf_goods(k, (0, 1.10, -1.69), 4.0, rows=(0, 0.40, 0.80))
    shelf_goods(k, (1.0, 0.45, -1.69), 1.9, rows=(0,), seed=8)
    printed(k, 'menu', (-2.145, 1.55, -0.45), 0.8, 0.6, y=-90)
    printed(k, 'calendar', (2.145, 1.6, -0.3), 0.30, 0.45, y=90)
    # Petrol for anyone running low, in water bottles, on an upturned crate.
    ware(k, 'box', (2.5, 0.06, 1.35), 12, 0.72)
    for i in range(4):
        x, z = 2.38 + (i % 2) * 0.22, 1.20 + (i // 2) * 0.28
        k.lathe([(0, 0), (0.042, 0), (0.045, 0.02), (0.041, 0.10), (0.045, 0.18), (0.018, 0.235), (0.018, 0.27), (0, 0.27)], (x, 0.385, z), (0, 1, 0), 0xb4622c, 10, rough=0.15, skin='none')
        k.cyl((x, 0.662, z), (0, 1, 0), 0.019, 0.02, 0x3a62a0, 8, rough=0.5, skin='none')
    ware(k, 'gas', (-2.42, 0.06, 0.25), 30)
    ware(k, 'gas', (-2.45, 0.06, -0.25), 160)
    ware(k, 'can', (2.42, 0.06, 0.62), 15)
    sack(k, (-2.48, 0.06, 1.05), 82, 0.85, 2)
    ware(k, 'bucket', (1.9, 0.06, 1.2), 0, 0.85)
    bench(k, (-1.1, 0.06, 1.65), 0, 1.5)
    bench(k, (0.9, 0.06, 1.75), 4, col=MUSTARD)
    ware(k, 'chair', (2.3, 0.06, 2.0), 200)
    # A bulb under the eave, and another over the shelves.
    k.ball((0, 2.36, 1.3), (0.036, 0.05, 0.036), 0xffd9a0, 8, 6, rough=0.2, glow=True)
    line(k, (0, 2.42, 1.3), (0, 2.66, 1.3), 0, 0.006)
    k.box((1.2, 0.035, 0.05), (0, 2.30, -1.55), 0xffe2b4, rough=0.3, glow=True)
    done(k, 16000)


stall()


def dhaba():
    """Rope cots outside, a tandoor smoking at the side, and a truck driver asleep in between."""
    k = Kit('dhaba')
    k.box((9.6, 0.5, 8.0), (0, -0.2, 0), STONE, **masonry)
    k.box((9.7, 0.07, 8.1), (0, 0.03, 0), 0xa29a8c, bevel=0.02, **concrete)
    CREAM, BLUE = 0xcfc0a0, 0x54828a
    k.box((8.4, 2.9, 0.22), (0, 1.45, -3.4), CREAM, rough=0.9)
    k.box((8.02, 1.0, 0.04), (0, 0.55, -3.28), BLUE, rough=0.9)
    for s in (-1, 1):
        k.box((0.22, 2.9, 3.6), (s * 4.1, 1.45, -1.7), CREAM, rough=0.9)
        k.box((0.25, 1.0, 3.63), (s * 4.1, 0.55, -1.7), BLUE, rough=0.9)
        printed(k, 'mural', (s * 4.225, 1.85, -1.75), 2.7, 0.9, y=90 * s)
    for x in (-4.1, -1.4, 1.4, 4.1):
        k.box((0.26, 2.9, 0.26), (x, 1.45, 0.1), 0x9a5a44, bevel=0.02, rough=0.9)
        post(k, x, 2.9, 0.06, 2.48, 0.045, WOOD2)
    beam(k, (8.6, 0.10, 0.09), (0, 2.50, 2.9), WOOD2)
    k.box((8.8, 0.18, 4.0), (0, 2.98, -1.6), 0xa39b8c, bevel=0.02, **concrete)
    shed(k, 8.9, 3.0, 0.2, 2.90, 0.34, 1, (0x66808a, 0x5c7680, 0x8f9698), rust=0.7)
    # Its name goes up here, in letters a truck can read.
    k.box((6.4, 0.98, 0.05), (0, 3.52, 0.335), 0x7e2420, **wood)
    for s in (-1, 1):
        beam(k, (6.5, 0.06, 0.08), (0, 3.52 + s * 0.5, 0.34), WOOD2)
        beam(k, (0.07, 0.9, 0.07), (s * 2.6, 3.35, 0.27), WOOD2)
        k.tube([(s * 2.6, 3.75, 0.25), (s * 2.6, 3.07, -0.6)], 0.022, 0x4a4844, 5, **metal)
    tank(k, (2.9, 3.07, -2.3), 0.55, 1.0)
    ware(k, 'tyre', (-3.3, 3.20, -1.1), 15, 1.0, x=-90)
    ware(k, 'tyre', (-3.2, 3.36, -1.05), 70, 1.0, x=-90)
    # Counter with steel pots under a row of warm bulbs.
    planks(k, 4.6, 0.95, (-1.4, 0.53, -0.16), 0x9a7a3c, pitch=0.3)
    k.box((4.6, 0.94, 0.46), (-1.4, 0.53, -0.4), 0x8a6a3c, rough=0.9)
    k.box((4.8, 0.05, 0.64), (-1.4, 1.02, -0.38), 0x8a867c, bevel=0.012, **stone)
    for i in range(5):
        pot(k, (-3.3 + i * 0.5, 1.045, -0.42), 0.19 - 0.015 * (i % 3), 0.24 - 0.03 * (i % 2), col=[STEEL, 0x7d776c][i % 2])
    kettle(k, (-0.52, 1.045, -0.38), 0.16)
    for i in range(6):
        glass_chai(k, (-0.10 + (i % 3) * 0.09, 1.045, -0.25 - (i // 3) * 0.1))
    for i in range(7):
        k.cyl((0.5, 1.055 + i * 0.012, -0.38), (0, 1, 0), 0.13, 0.010, STEEL, 12, **metal)
    printed(k, 'kitchen', (-1.4, 1.95, -3.275), 3.6, 1.2)
    beam(k, (3.7, 0.05, 0.2), (-1.4, 1.33, -3.2), WOODL)
    shelf_goods(k, (2.2, 1.15, -3.28), 2.0, rows=(0, 0.42, 0.84), seed=6)
    printed(k, 'menu', (2.75, 1.75, 0.243), 1.0, 0.75)
    k.box((1.04, 0.79, 0.03), (2.75, 1.75, 0.225), WOOD2, **wood)
    printed(k, 'calendar', (4.1, 1.7, 0.235), 0.24, 0.36)
    strips(k, -1.2, 1.2, 2.42, 0.12, 9, 4, 7)
    k.box((4.8, 0.04, 0.07), (0, 2.7, -3.22), 0xffe2b4, rough=0.3, glow=True)
    bulbs(k, (-4.0, 2.38, 2.85), (4.0, 2.38, 2.85), 0.10, 9)
    for x in (-2.7, 0, 2.7):
        k.ball((x, 2.36, 1.5), (0.036, 0.05, 0.036), 0xffd9a0, 8, 6, rough=0.2, glow=True)
        line(k, (x, 2.42, 1.5), (x, 2.7, 1.5), 0, 0.006)
    # Tandoor.
    k.lathe([(0.56, 0), (0.60, 0.28), (0.52, 0.68), (0.36, 0.84), (0.26, 0.85), (0.25, 0.6)], (3.1, 0.06, -0.7), (0, 1, 0), 0x8a6248, 18, rough=0.95, skin='plaster')
    k.cyl((3.1, 0.72, -0.7), (0, 1, 0), 0.24, 0.05, 0xff7a20, 12, rough=0.5, glow=True)
    for i in range(3):
        k.tube([(3.3 + i * 0.05, 0.9, -0.55), (3.45 + i * 0.1, 1.55, -0.3)], 0.007, 0x2b2724, 4, **metal)
    firewood(k, (3.55, 0.06, -2.6), 1.0, 0.8, y=-90, seed=9)

    def cot(x, z, y, blanket=None):
        """A charpai: turned legs, two long rails, and a web of jute rope."""
        m = k.m
        k.m = place((x, 0.06, z), 0, y)
        for a in (-0.42, 0.42):
            k.cyl((a, 0.42, 0), (0, 0, 1), 0.032, 1.9, WOOD, 8, **wood)
            for b in (-0.9, 0.9):
                k.lathe([(0.028, 0), (0.042, 0.10), (0.028, 0.18), (0.046, 0.32), (0.046, 0.50), (0.02, 0.53), (0, 0.53)], (a, 0, b), (0, 1, 0), 0x6e3a2c, 8, **wood)
        for b in (-0.9, 0.9):
            k.cyl((0, 0.42, b), (1, 0, 0), 0.030, 0.86, WOOD, 7, **wood)
        n = 17
        for i in range(n):
            b = -0.78 + 1.56 * i / (n - 1)
            k.tube([(-0.42, 0.435, b), (0, 0.405, b), (0.42, 0.435, b)], 0.016, [0xa8946a, 0x98845c][i % 2], 4, caps=False, rough=0.95, skin='none')
        for i in range(7):
            a = -0.36 + 0.72 * i / 6
            k.tube([(a, 0.43, -0.88), (a, 0.418, 0), (a, 0.43, 0.88)], 0.014, 0xa8946a, 4, caps=False, rough=0.95, skin='none')
        if blanket is not None:
            k.box((0.76, 0.05, 0.9), (0, 0.465, -0.36), 0x7a6a5c, bevel=0.02, rough=0.95, skin='none')
            printed(k, 'cloth', (0, 0.4925, -0.36), 0.74, 0.88, x=-90, part=(blanket, 0, blanket + 0.3, 1))
            k.ball((0, 0.53, -0.68), (0.27, 0.07, 0.15), 0xa89c88, 10, 6, rough=0.95, skin='none')
        k.m = m
    cot(-3.1, 1.75, 80, 0.35)
    cot(-0.7, 2.0, 95)
    cot(2.6, 1.9, 86, 0.05)
    for i in range(4):
        beam(k, (1.3, 0.04, 0.145), (0.95, 0.73, 1.2 + (i - 1.5) * 0.152), 0x84664a)
    for a in (-0.55, 0.55):
        beam(k, (0.06, 0.7, 0.5), (0.95 + a, 0.37, 1.2), WOOD2)
    for x, z in ((0.6, 1.1), (1.2, 1.35)):
        k.cyl((x, 0.758, z), (0, 1, 0), 0.15, 0.012, STEEL, 14, **metal)
        glass_chai(k, (x + 0.22, 0.752, z))
    k.lathe([(0, 0), (0.06, 0), (0.085, 0.08), (0.045, 0.15), (0.05, 0.19), (0, 0.19)], (0.92, 0.752, 1.22), (0, 1, 0), STEEL, 12, **metal)
    ware(k, 'chair', (0.2, 0.06, 1.0), 70)
    ware(k, 'chair', (1.8, 0.06, 0.9), -80, tint=0xa8c0e0)
    ware(k, 'drum', (-4.45, 0.06, 1.0), 0)
    ware(k, 'barrel', (4.4, 0.06, 0.8), 40)
    ware(k, 'gas', (-4.35, 0.06, 0.45), 0)
    sack(k, (-3.4, 0.06, 0.45), 4, 0.9, 3)
    ware(k, 'bucket', (4.35, 0.06, 1.5), 0)
    done(k, 24000)


dhaba()


def temple():
    """A whitewashed wayside shrine with a red flag, a bell and marigolds."""
    k = Kit('temple')
    k.box((4.8, 0.55, 4.8), (0, -0.2, 0), 0xa59c8e, **masonry)
    k.box((4.9, 0.06, 4.9), (0, 0.06, 0), 0xa29a8c, bevel=0.02, **concrete)
    for i in range(3):
        k.box((1.7, 0.16, 0.34), (0, 0.42 - i * 0.16, 1.5 + i * 0.34), 0xb9ae9c, bevel=0.02, **concrete)
    k.box((3.2, 0.5, 3.2), (0, 0.27, -0.2), 0x9c5240, rough=0.9)
    k.box((2.2, 1.9, 2.1), (0, 1.45, -0.5), 0xe0d8c4, rough=0.9)
    for s in (-1, 1):
        k.lathe([(0.15, 0), (0.15, 0.14), (0.10, 0.2), (0.105, 1.45), (0.15, 1.55), (0.15, 1.7)], (s * 1.0, 0.5, 0.95), (0, 1, 0), 0xa8442e, 14, rough=0.9)
        k.box((0.34, 0.12, 0.34), (s * 1.0, 2.25, 0.95), 0xc4923a, bevel=0.02, **paint)
    k.box((2.6, 0.18, 3.1), (0, 2.42, -0.1), 0xb8703a, bevel=0.03, rough=0.9)
    k.box((2.4, 0.12, 2.9), (0, 2.56, -0.1), 0xe0d8c4, bevel=0.02, rough=0.9)
    # The tower: curving ribs that close on a ringed stone and a brass pot.
    def tier(y, r):
        out = []
        for i in range(48):
            a = i / 48 * TAU
            sq = 1 / max(abs(math.cos(a)), abs(math.sin(a))) ** 0.72
            out.append((math.cos(a) * r * sq * (1.0 - 0.05 * (i % 6 in (0, 1)) - 0.02 * (i % 2)), y, -0.5 + math.sin(a) * r * sq * (1.0 - 0.05 * (i % 6 in (0, 1)) - 0.02 * (i % 2))))
        return out[::-1]
    k.loft([tier(2.6 + 2.3 * t, 0.98 * (1 - 0.8 * t ** 1.9)) for t in (0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.78, 0.86, 0.92, 1.0)], 0xe0d8c4, rough=0.9)
    for t in (0.2, 0.5, 0.76):
        r = 0.98 * (1 - 0.8 * t ** 1.9)
        k.loft([tier(2.6 + 2.3 * t + d, r * 1.05) for d in (-0.05, 0.05)], 0xb8643a, rough=0.9)
    k.lathe([(0, 0), (0.24, 0.02), (0.3, 0.1), (0.24, 0.18), (0.08, 0.2), (0.14, 0.32), (0.12, 0.42), (0.04, 0.5), (0, 0.66)], (0, 4.88, -0.5), (0, 1, 0), 0xb08634, 16, **metal)
    k.tube([(0.5, 2.6, -1.3), (0.5, 6.3, -1.3)], 0.03, WOOD2, 5, **wood)
    k.add([(0.52, 6.25, -1.3), (0.52, 5.55, -1.3), (1.6, 5.85, -1.3)], [[0, 1, 2]], 0xb8452a, cols=[hexlin(0xb8452a)] * 3, rough=0.9, wave=True, skin='cloth')
    # The dark doorway, a lamp inside, an idol wrapped in red.
    k.box((1.0, 1.35, 0.06), (0, 1.2, 0.56), 0x2a1a14, rough=0.95, skin='none')
    k.ball((0, 1.02, 0.62), (0.2, 0.3, 0.09), 0xe0602a, 9, 6, **paint)
    k.ball((0, 1.36, 0.62), (0.1, 0.12, 0.08), 0x3a2620, 8, 5, **paint)
    k.ball((0.28, 0.72, 0.68), 0.045, 0xffb050, 6, 4, rough=0.3, glow=True)
    k.ball((-0.28, 0.72, 0.68), 0.045, 0xffb050, 6, 4, rough=0.3, glow=True)
    k.lathe([(0, 0.18), (0.05, 0.16), (0.08, 0.05), (0.12, 0)], (0, 1.92, 0.98), (0, 1, 0), 0xa07a34, 14, **metal)
    k.tube([(0, 2.08, 0.98), (0, 2.36, 0.98)], 0.01, STEEL, 5, **metal)
    for i in range(33):
        t = i / 32
        k.ball((-0.92 + 1.84 * t, 2.22 - 0.42 * math.sin(t * math.pi), 1.1), 0.042, [0xd07a1c, 0xd8a028][(i // 3) % 2], 7, 5, rough=0.95, skin='none')
    printed(k, 'frieze', (0, 2.42, 1.452), 2.6, 0.13, part=(0, 0, 0.62, 1))
    printed(k, 'frieze', (0, 0.42, 1.405), 3.2, 0.12, part=(0, 0, 0.8, 1))
    for s in (-1, 1):
        plant(k, (s * 2.0, 0.09, 1.9), 0.5, 0x4d6b34, 0xd08a28, seed=3 + s)
    ware(k, 'pot', (1.35, 0.09, 1.75), 0, 0.8)
    done(k, 7000)


temple()


def viewpoint():
    """A stone terrace over the drop, with a rail to lean on and a tin umbrella."""
    k = Kit('viewpoint')
    k.box((8.4, 0.6, 6.4), (0, -0.2, 0), 0xa39a8c, **masonry)
    for i in range(6):
        for j in range(4):
            k.box((1.34, 0.035, 1.5), (-3.45 + i * 1.38, 0.11 + 0.004 * ((i * 5 + j * 3) % 4), -2.35 + j * 1.55), [0xa39a8b, 0x978e80, 0xaaa192][(i * 2 + j) % 3], bevel=0.012, **stone)
    # The rail runs round the three sides that look out: -z is the drop.
    def rail(a, b):
        a, b = Vector(a), Vector(b)
        n = max(1, round((b - a).length / 1.35))
        for i in range(n + 1):
            p = a.lerp(b, i / n)
            k.box((0.13, 1.05, 0.13), (p.x, 0.62, p.z), 0xcfc8b6 if i % 2 else 0x9c4a38, bevel=0.02, rough=0.9)
        for y in (0.55, 1.02):
            k.tube([(a.x, y, a.z), (b.x, y, b.z)], 0.032, 0x5a7470, 9, **metal)
    rail((-4.0, 0, -3.0), (4.0, 0, -3.0))
    rail((-4.0, 0, -3.0), (-4.0, 0, 1.4))
    rail((4.0, 0, -3.0), (4.0, 0, 1.4))
    k.cyl((-1.9, 1.5, -0.6), (0, 1, 0), 0.06, 2.8, 0x8a4438, 10, **paint)
    v = [(-1.9, 3.35, -0.6)] + [(-1.9 + math.cos(i / 8 * TAU) * 1.9, 2.62, -0.6 + math.sin(i / 8 * TAU) * 1.9) for i in range(8)]
    k.add(v, [[0, 1 + (i + 1) % 8, 1 + i] for i in range(8)], 0x8f5a4a, rough=0.55, skin='none')
    for i in range(8):
        k.tube([v[0], v[1 + i]], 0.022, 0x6a3c32, 5, **metal)
        k.tube([v[1 + i], v[1 + (i + 1) % 8]], 0.016, 0x6a3c32, 5, **metal)
    k.ring((-1.9, 0.52, -0.6), (0, 1, 0), 0.62, 0.035, WOODL, 22, 6, **wood)
    k.cyl((-1.9, 0.5, -0.6), (0, 1, 0), 0.6, 0.05, WOODL, 22, **wood)
    ware(k, 'bench', (1.6, 0.13, -1.75), 180)
    ware(k, 'bench', (0.2, 0.13, -1.75), 180)
    # Coin binoculars that have not worked since 1986.
    k.cyl((3.0, 0.7, -2.3), (0, 1, 0), 0.045, 1.2, 0x4a6076, 12, **paint)
    k.box((0.3, 0.2, 0.34), (3.0, 1.38, -2.3), 0x4a6076, bevel=0.05, **paint)
    for s in (-1, 1):
        k.cyl((3.0 + s * 0.08, 1.4, -2.52), (0, 0, 1), 0.055, 0.14, 0x17181a, 14, **metal)
    # A line of flags from the umbrella to the rail.
    flags(k, (-1.9, 3.3, -0.6), (4.0, 1.15, -3.0), 0.45, 18, 0.3)
    flags(k, (-1.9, 3.3, -0.6), (-4.0, 1.15, -3.0), 0.30, 11, 0.3)
    done(k, 9000)


viewpoint()


# ---- road furniture. Boards are blank: their faces are lettered in the game, at (0, y, +z).
iron = dict(rough=0.6, skin='none')
k = Kit('sign')
for s in (-1, 1):
    k.tube([(s * 0.62, -0.25, -0.05), (s * 0.62, 2.08, -0.05)], 0.036, 0x6c6e6c, 9, **iron)
    k.box((0.24, 0.16, 0.24), (s * 0.62, -0.02, -0.05), 0x9a9488, bevel=0.03, **concrete)
k.box((1.72, 0.9, 0.022), (0, 1.62, 0), 0x8f9192, bevel=0.004, **iron)
for y in (1.34, 1.90):
    k.box((1.60, 0.05, 0.03), (0, y, -0.025), 0x6c6e6c, **iron)
done(k, 400, ao=0.3)
k = Kit('hairpin')
k.tube([(0, -0.25, -0.05), (0, 1.98, -0.05)], 0.038, 0x6c6e6c, 9, **iron)
k.box((0.26, 0.16, 0.26), (0, -0.02, -0.05), 0x9a9488, bevel=0.03, **concrete)
k.box((1.02, 1.02, 0.022), (0, 1.5, 0), 0x8f9192, bevel=0.004, **iron)
done(k, 300, ao=0.3)
k = Kit('breaker')
# Seven metres of hump, its paint scuffed by every wheel, laid across the road.
n, w, m = 12, 0.9, 56
rnd = random.Random(4)
v, c = [], []
for j in range(n + 1):
    t = (j / n - 0.5) * 2
    for i in range(m + 1):
        x = -3.5 + 7 * i / m
        v.append((x, 0.092 * math.cos(t * math.pi / 2) ** 2 + 0.012 + (rnd.uniform(-0.004, 0.004) if 0 < j < n else 0), t * w))
        worn = 0.5 + 0.3 * rnd.random() + 0.28 * (abs(abs(x) - 1.6) < 0.6)
        c.append(mixc(hexlin(0xb89a48), hexlin(0x4a4844), min(1, worn)) if (i * 14 // (m + 1)) % 2 else mixc(hexlin(0x3c3b39), hexlin(0x565350), rnd.random()))
k.add(v, [[j * (m + 1) + i, (j + 1) * (m + 1) + i, (j + 1) * (m + 1) + i + 1, j * (m + 1) + i + 1] for j in range(n) for i in range(m)], 0, cols=c, rough=0.95, skin='concrete')
done(k, 1500, ao=0, ground=False)

if '--no-pictures' not in sys.argv:
    for name, az, el in (('chai_stall', 28, 12), ('dhaba', 30, 14), ('temple', 30, 10), ('viewpoint', 205, 20)):
        preview(f'wayside_{name}.png', [bpy.data.objects[name]], az=az, el=el, size=(900, 640), lens=60)
export('wayside.glb', obs, quant=13)
