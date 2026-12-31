"""Places to stop, and the furniture of a hill road. The game letters the boards.

Buildings face +z, towards the road, and stand on a pad whose top is y = 0.
"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from helpers import *

reset()
Kit.skinned = True
WOOD, WOOD2, WOODL = 0x7d4f30, 0x5c3a26, 0xa8733f
TIN, STEEL, BRICK = 0x8a9396, 0xb9bcbd, 0x9a5a42
FLAGS = [0x2f62a8, 0xf0ece0, 0xc23a2e, 0x3a8a4c, 0xe7b02f]
wood = dict(rough=0.88, skin='wood')
stone = dict(rough=0.95, skin='stone')
paint = dict(rough=0.7)
obs = []


def done(k, lim, **kw):
    o = k.build(**{**dict(ao=0.45, ao_dist=0.7), **kw})
    budget(o.name, [o], lim)
    obs.append(o)


def tin_roof(k, w, d, y0, y1, z0, col=TIN, at=0.0):
    """Corrugated sheets sloping from y0 at the back to y1 at the front."""
    n = max(8, int(w / 0.22))
    v, f = [], []
    for i in range(n * 2 + 1):
        x = -w / 2 + w * i / (n * 2)
        b = 0.03 if i % 2 else 0
        v += [(at + x, y0 + b, z0), (at + x, y1 + b, z0 + d)]
    for i in range(n * 2):
        f.append([2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2])
    cols = [mixc(hexlin(col), hexlin(0x7a4a34), 0.55 * ((i * 7) % 5 == 0) + 0.12 * (i % 3)) for i in range(n * 2 + 1) for _ in (0, 1)]
    k.add(v, f, col, cols=cols, rough=0.55)


def kettle(k, at, r=0.13):
    x, y, z = at
    k.lathe([(0, 0), (r * 0.85, 0), (r, r * 0.4), (r * 0.8, r * 1.1), (r * 0.3, r * 1.35), (0, r * 1.5)], at, (0, 1, 0), 0xa8a59c, 10, rough=0.35, metal=0.6)
    k.tube([(x + r * 0.8, y + r * 0.5, z), (x + r * 1.7, y + r * 1.3, z)], [r * 0.2, r * 0.1], 0xa8a59c, 5, rough=0.35)
    k.ring((x, y + r * 1.35, z), (0, 0, 1), r * 0.75, r * 0.07, 0x2b2522, 8, 4, a0=0, a1=180, rough=0.7)


def jar(k, at, col):
    x, y, z = at
    k.cyl((x, y + 0.1, z), (0, 1, 0), 0.07, 0.2, col, 8, rough=0.12)
    k.cyl((x, y + 0.215, z), (0, 1, 0), 0.075, 0.035, 0xc23a2e, 8, rough=0.5)


def bench(k, at, y=0, L=1.4, col=0x2f7f7c):
    m = k.m
    k.m = m @ place(at, 0, y)
    k.box((L, 0.05, 0.28), (0, 0.44, 0), col, bevel=0.01, **paint)
    for s in (-1, 1):
        k.box((0.06, 0.43, 0.24), (s * L * 0.4, 0.21, 0), WOOD2, **wood)
    k.m = m


def stall():
    """Chai, Maggi, biscuits, petrol in old bottles."""
    k = Kit('chai_stall', 0.8)
    k.box((5.4, 0.5, 4.8), (0, -0.2, 0), 0x9b9284, **stone)
    # Three plank walls and a counter.
    for i in range(12):
        x = -1.93 + i * 0.35
        k.box((0.34, 2.25, 0.05), (x, 1.17, -1.7), [WOODL, WOOD, 0x8b6a4c][i % 3], **wood)
    for s in (-1, 1):
        for i in range(6):
            k.box((0.05, 2.3, 0.36), (s * 2.1, 1.18, -1.5 + i * 0.38), [WOOD, 0x8b6a4c][i % 2], **wood)
        k.box((0.12, 2.75, 0.12), (s * 2.1, 1.4, 0.72), WOOD2, **wood)
        k.box((0.1, 2.6, 0.1), (s * 2.35, 1.32, 2.15), WOOD2, **wood)
    k.box((4.0, 0.92, 0.1), (0, 0.5, 0.75), 0x1f6f78, **paint)
    for i in range(5):
        k.box((0.62, 0.62, 0.03), (-1.56 + i * 0.78, 0.5, 0.81), 0xe9b32c if i % 2 else 0xc33b2c, **paint)
    k.box((4.2, 0.07, 0.62), (0, 0.98, 0.62), WOODL, bevel=0.012, **wood)
    tin_roof(k, 5.0, 4.3, 2.4, 2.78, -1.95)
    # Its name goes up here.
    k.box((3.9, 0.66, 0.06), (0, 2.98, 2.42), 0x8c2a20, **paint)
    # The stove, and everything that belongs on a counter.
    k.box((0.5, 0.14, 0.36), (-1.3, 1.08, 0.6), 0x32363a, rough=0.5)
    kettle(k, (-1.3, 1.15, 0.6), 0.15)
    k.cyl((-0.78, 1.1, 0.6), (0, 1, 0), 0.13, 0.17, 0xa8a59c, 10, rough=0.35, metal=0.6)
    for i, c in enumerate((0xb98142, 0xd9b25a, 0x8d4f2c, 0xe5d6a8)):
        jar(k, (-0.3 + i * 0.22, 1.015, 0.56), c)
    for i in range(6):
        k.cyl((0.72 + (i % 3) * 0.11, 1.06, 0.72 - (i // 3) * 0.12), (0, 1, 0), 0.032, 0.09, 0xb87838, 7, r2=0.04, rough=0.2)
    # Strips of noodle packets hang from the beam.
    k.box((4.2, 0.09, 0.09), (0, 2.42, 0.76), WOOD2, **wood)
    for i in range(5):
        for j in range(4):
            k.box((0.15, 0.17, 0.045), (1.0 + i * 0.21, 2.26 - j * 0.185, 0.78), 0xeebf22 if (i + j) % 4 else 0xd4452c, y=8 * ((i + j) % 3 - 1), rough=0.35)
    for j in range(3):
        k.box((3.7, 0.04, 0.3), (0, 1.2 + j * 0.42, -1.5), WOODL, **wood)
        for i in range(9):
            c = [0xc33b2c, 0x2f62a8, 0xe9b32c, 0x3a8a4c, 0xf0ece0][(i * 2 + j) % 5]
            k.box((0.2, 0.24, 0.16), (-1.6 + i * 0.4, 1.34 + j * 0.42, -1.5), c, rough=0.5)
    # Petrol for anyone running low, in water bottles, on an upturned crate.
    k.box((0.5, 0.42, 0.4), (2.55, 0.26, 1.35), WOOD, y=12, **wood)
    for i in range(4):
        k.cyl((2.4 + (i % 2) * 0.24, 0.6, 1.26 + (i // 2) * 0.17), (0, 1, 0), 0.05, 0.26, 0xd9582a, 8, r2=0.035, rough=0.12)
    k.lathe([(0, 0), (0.17, 0), (0.18, 0.06), (0.18, 0.5), (0.1, 0.58), (0.09, 0.66), (0, 0.66)], (-2.45, 0.04, 0.2), (0, 1, 0), 0xb23327, 10, rough=0.5)
    bench(k, (-1.1, 0.04, 1.65))
    bench(k, (0.9, 0.04, 1.7), 4, col=0xc9862a)
    # A bulb under the eave.
    k.ball((0, 2.36, 1.3), 0.055, 0xffd9a0, 7, 5, rough=0.2, glow=True)
    k.tube([(0, 2.42, 1.3), (0, 2.66, 1.3)], 0.008, 0x1b1c1f, 4, rough=0.9)
    k.box((3.4, 0.05, 0.08), (0, 1.9, -1.62), 0xffd9a0, rough=0.3, glow=True)
    done(k, 2900)


stall()


def dhaba():
    """Rope cots outside, a tandoor smoking at the side, and a truck driver asleep in between."""
    k = Kit('dhaba', 0.8)
    k.box((9.6, 0.5, 8.0), (0, -0.2, 0), 0x9b9284, **stone)
    CREAM = 0xe9dcc0
    k.box((8.4, 2.9, 0.22), (0, 1.45, -3.4), CREAM, rough=0.9)
    for s in (-1, 1):
        k.box((0.22, 2.9, 3.6), (s * 4.1, 1.45, -1.7), CREAM, rough=0.9)
        k.box((0.24, 0.9, 3.62), (s * 4.1, 0.45, -1.7), 0x2b7a78, **paint)
    for x in (-4.1, -1.4, 1.4, 4.1):
        k.box((0.26, 2.9, 0.26), (x, 1.45, 0.1), 0xc2562e, **paint)
        k.box((0.1, 2.5, 0.1), (x, 1.25, 2.9), WOOD2, **wood)
    k.box((8.8, 0.18, 4.0), (0, 2.98, -1.6), 0xb9ab92, rough=0.92)
    tin_roof(k, 8.9, 3.0, 2.86, 2.52, 0.2, 0x4f7a8a)
    k.box((6.4, 0.95, 0.08), (0, 3.52, 0.34), 0xb3231d, **paint)
    for s in (-1, 1):
        k.box((0.08, 0.6, 0.08), (s * 2.6, 3.2, 0.26), WOOD2, **wood)
    # Counter with steel pots under a row of warm bulbs.
    k.box((4.6, 0.95, 0.5), (-1.4, 0.5, -0.4), 0xc9862a, **paint)
    k.box((4.8, 0.06, 0.62), (-1.4, 1.0, -0.4), 0xb9b4a8, rough=0.4)
    for i in range(5):
        k.lathe([(0, 0), (0.16, 0), (0.2, 0.1), (0.19, 0.26), (0.21, 0.28), (0.05, 0.32), (0, 0.33)], (-3.2 + i * 0.52, 1.03, -0.4), (0, 1, 0), 0xb0aca0, 10, rough=0.3)
    kettle(k, (-0.4, 1.03, -0.4), 0.16)
    k.box((6.8, 0.05, 0.1), (0, 2.6, -3.2), 0xffd9a0, rough=0.3, glow=True)
    for x in (-2.7, 0, 2.7):
        k.ball((x, 2.36, 1.5), 0.06, 0xffd9a0, 7, 5, rough=0.2, glow=True)
        k.tube([(x, 2.42, 1.5), (x, 2.7, 1.5)], 0.008, 0x1b1c1f, 4, rough=0.9)
    # Tandoor.
    k.lathe([(0.52, 0), (0.55, 0.3), (0.46, 0.72), (0.3, 0.84), (0.24, 0.84), (0.24, 0.6)], (3.1, 0.04, -0.7), (0, 1, 0), 0xa8623e, 14, rough=0.95, skin='plaster')
    k.cyl((3.1, 0.72, -0.7), (0, 1, 0), 0.24, 0.05, 0xff7a20, 10, rough=0.5, glow=True)
    def cot(x, z, y, blanket=None):
        m = k.m
        k.m = place((x, 0.04, z), 0, y)
        for a in (-0.42, 0.42):
            k.cyl((a, 0.42, 0), (0, 0, 1), 0.035, 1.9, WOOD, 6, **wood)
            for b in (-0.88, 0.88):
                k.cyl((a, 0.24, b), (0, 1, 0), 0.042, 0.5, WOOD2, 6, **wood)
        for b in (-0.9, 0.9):
            k.cyl((0, 0.42, b), (1, 0, 0), 0.035, 0.86, WOOD, 6, **wood)
        for i in range(8):
            k.box((0.82, 0.012, 0.1), (0, 0.425 - 0.02 * math.sin((i + 0.5) / 8 * math.pi), -0.77 + i * 0.22), [0xdccba0, 0xc7a868][i % 2], rough=0.95)
        if blanket:
            k.box((0.72, 0.09, 0.7), (0, 0.47, -0.42), blanket, bevel=0.03, rough=0.95)
        k.m = m
    cot(-3.1, 1.75, 80)
    cot(-0.7, 2.0, 95, 0x9a3230)
    cot(2.6, 1.9, 86, 0x3c5a6e)
    k.box((1.3, 0.05, 0.62), (0.95, 0.72, 1.2), 0x2f7f7c, bevel=0.01, **paint)
    for a in (-0.55, 0.55):
        k.box((0.06, 0.7, 0.5), (0.95 + a, 0.37, 1.2), WOOD2, **wood)
    done(k, 3000)


dhaba()


def temple():
    """A whitewashed wayside shrine with a red flag, a bell and marigolds."""
    k = Kit('temple', 0.85)
    k.box((4.8, 0.55, 4.8), (0, -0.2, 0), 0xa59c8e, **stone)
    for i in range(3):
        k.box((1.7, 0.16, 0.34), (0, 0.42 - i * 0.16, 1.5 + i * 0.34), 0xc9beab, **stone)
    k.box((3.2, 0.5, 3.2), (0, 0.27, -0.2), 0xb3543a, rough=0.9)
    k.box((2.2, 1.9, 2.1), (0, 1.45, -0.5), 0xf3ecdc, rough=0.9)
    for s in (-1, 1):
        k.box((0.24, 1.75, 0.24), (s * 1.0, 1.36, 0.95), 0xc8452c, bevel=0.03, **paint)
        k.box((0.32, 0.12, 0.32), (s * 1.0, 2.2, 0.95), 0xe9b32c, **paint)
    k.box((2.6, 0.18, 3.1), (0, 2.42, -0.1), 0xe58a2c, bevel=0.03, **paint)
    k.box((2.4, 0.12, 2.9), (0, 2.56, -0.1), 0xf3ecdc, **paint)
    # The tower: curving ribs that close on a ringed stone and a brass pot.
    def tier(y, r):
        out = []
        for i in range(24):
            a = i / 24 * TAU
            sq = 1 / max(abs(math.cos(a)), abs(math.sin(a))) ** 0.72
            out.append((math.cos(a) * r * sq * (1.0 if i % 3 else 0.93), y, -0.5 + math.sin(a) * r * sq * (1.0 if i % 3 else 0.93)))
        return out[::-1]
    k.loft([tier(2.6 + 2.3 * t, 0.98 * (1 - 0.8 * t ** 1.9)) for t in (0, 0.2, 0.4, 0.6, 0.78, 0.92, 1.0)], 0xf3ecdc, rough=0.9)
    for t in (0.2, 0.5, 0.76):
        r = 0.98 * (1 - 0.8 * t ** 1.9)
        k.loft([tier(2.6 + 2.3 * t + d, r * 1.05) for d in (-0.05, 0.05)], 0xe07a2a, **paint)
    k.lathe([(0, 0), (0.24, 0.02), (0.3, 0.1), (0.24, 0.18), (0.08, 0.2), (0.14, 0.32), (0.12, 0.42), (0.04, 0.5), (0, 0.66)], (0, 4.88, -0.5), (0, 1, 0), 0xd9a52c, 12, rough=0.3)
    k.tube([(0.5, 2.6, -1.3), (0.5, 6.3, -1.3)], 0.03, WOOD2, 5, **wood)
    k.add([(0.52, 6.25, -1.3), (0.52, 5.55, -1.3), (1.6, 5.85, -1.3)], [[0, 1, 2]], 0xe04a1c, cols=[hexlin(0xe04a1c)] * 3, rough=0.9, wave=True)
    # The dark doorway, a lamp inside, an idol wrapped in red.
    k.box((1.0, 1.35, 0.06), (0, 1.2, 0.56), 0x2a1a14, rough=0.95, skin='none')
    k.ball((0, 1.02, 0.62), (0.2, 0.3, 0.09), 0xe0602a, 9, 6, **paint)
    k.ball((0, 1.36, 0.62), (0.1, 0.12, 0.08), 0x3a2620, 8, 5, **paint)
    k.ball((0.28, 0.72, 0.68), 0.045, 0xffb050, 6, 4, rough=0.3, glow=True)
    k.ball((-0.28, 0.72, 0.68), 0.045, 0xffb050, 6, 4, rough=0.3, glow=True)
    k.lathe([(0, 0.18), (0.05, 0.16), (0.08, 0.05), (0.12, 0)], (0, 1.92, 0.98), (0, 1, 0), 0xc9932c, 10, rough=0.25)
    k.tube([(0, 2.08, 0.98), (0, 2.36, 0.98)], 0.01, STEEL, 4, rough=0.4)
    for i in range(17):
        t = i / 16
        k.ball((-0.92 + 1.84 * t, 2.22 - 0.42 * math.sin(t * math.pi), 1.1), 0.052, [0xf08c1a, 0xf2b424][i % 2], 5, 4, rough=0.95)
    done(k, 2600)


temple()


def viewpoint():
    """A stone terrace over the drop, with a rail to lean on and a tin umbrella."""
    k = Kit('viewpoint', 0.85)
    k.box((8.4, 0.6, 6.4), (0, -0.2, 0), 0xa39a8c, **stone)
    for i in range(6):
        for j in range(4):
            k.box((1.34, 0.03, 1.5), (-3.45 + i * 1.38, 0.11, -2.35 + j * 1.55), [0xb5ac9c, 0xa99f8f, 0xbdb4a4][(i * 2 + j) % 3], **stone)
    # The rail runs round the three sides that look out: -z is the drop.
    def rail(a, b):
        a, b = Vector(a), Vector(b)
        n = max(1, round((b - a).length / 1.35))
        for i in range(n + 1):
            p = a.lerp(b, i / n)
            k.box((0.13, 1.05, 0.13), (p.x, 0.62, p.z), 0xf0e9d8 if i % 2 else 0xc8452c, bevel=0.015, **paint)
        for y in (0.55, 1.02):
            k.tube([(a.x, y, a.z), (b.x, y, b.z)], 0.035, 0x2f7f7c, 6, rough=0.5)
    rail((-4.0, 0, -3.0), (4.0, 0, -3.0))
    rail((-4.0, 0, -3.0), (-4.0, 0, 1.4))
    rail((4.0, 0, -3.0), (4.0, 0, 1.4))
    k.cyl((-1.9, 1.5, -0.6), (0, 1, 0), 0.075, 2.8, 0xc8452c, 8, **paint)
    v = [(-1.9, 3.35, -0.6)] + [(-1.9 + math.cos(i / 8 * TAU) * 1.9, 2.62, -0.6 + math.sin(i / 8 * TAU) * 1.9) for i in range(8)]
    k.add(v, [[0, 1 + (i + 1) % 8, 1 + i] for i in range(8)], 0xc8452c, cols=[hexlin(0xe9b32c)] + [hexlin(0xc8452c)] * 8, rough=0.55)
    k.ring((-1.9, 0.52, -0.6), (0, 1, 0), 0.62, 0.05, WOODL, 14, 5, **wood)
    k.cyl((-1.9, 0.5, -0.6), (0, 1, 0), 0.6, 0.06, WOODL, 14, **wood)
    bench(k, (1.6, 0.1, -1.7), 0, 1.7, 0x3a8a4c)
    # Coin binoculars that have not worked since 1986.
    k.cyl((3.0, 0.7, -2.3), (0, 1, 0), 0.05, 1.2, 0x2b4f7a, 8, **paint)
    k.box((0.3, 0.2, 0.34), (3.0, 1.38, -2.3), 0x2b4f7a, bevel=0.04, **paint)
    for s in (-1, 1):
        k.cyl((3.0 + s * 0.08, 1.4, -2.52), (0, 0, 1), 0.055, 0.14, 0x17181a, 8, rough=0.3)
    # A line of flags from the umbrella to the rail.
    a, b = Vector((-1.9, 3.2, -0.6)), Vector((4.0, 1.2, -3.0))
    for i in range(14):
        p, q = a.lerp(b, i / 14), a.lerp(b, (i + 0.85) / 14)
        for w in (p, q):
            w.y -= 0.5 * math.sin((w.x + 1.9) / 5.9 * math.pi)
        k.add([p, q, q - Vector((0, 0.3, 0)), p - Vector((0, 0.3, 0))], [[0, 3, 2, 1]], FLAGS[i % 5], cols=[hexlin(FLAGS[i % 5])] * 4, rough=0.9, wave=True)
    done(k, 2200)


viewpoint()


# ---- road furniture. Boards are blank: their faces are lettered in the game, at (0, y, +z).
k = Kit('sign')
for s in (-1, 1):
    k.box((0.08, 2.3, 0.08), (s * 0.62, 0.95, -0.05), 0x3a3d40, **paint)
k.box((1.72, 0.9, 0.04), (0, 1.62, 0), 0xd9a71e, bevel=0.01, **paint)
done(k, 160, ao=0.2)
k = Kit('hairpin')
k.box((0.09, 2.0, 0.09), (0, 0.8, -0.05), 0x3a3d40, **paint)
k.box((1.02, 1.02, 0.04), (0, 1.5, 0), 0xe9e4d6, bevel=0.01, **paint)
done(k, 120, ao=0.2)
k = Kit('breaker')
# Seven metres of hump, painted in bands, laid across the road.
n, w = 10, 0.9
for i in range(14):
    x0, x1 = -3.5 + i * 0.5, -3.0 + i * 0.5
    ring = [((j / n - 0.5) * 2 * w, 0.092 * math.cos((j / n - 0.5) * math.pi) ** 2 + 0.012) for j in range(n + 1)]
    k.add([(x, y, z) for z, y in ring for x in (x0, x1)], [[2 * j, 2 * j + 2, 2 * j + 3, 2 * j + 1] for j in range(n)], 0xe6c23a if i % 2 else 0x2a2a2c, rough=0.9, skin='none')
done(k, 300, ao=0, ground=False)

if '--no-pictures' not in sys.argv:
    for name, az, el in (('chai_stall', 28, 12), ('dhaba', 30, 14), ('temple', 30, 10), ('viewpoint', 205, 20)):
        preview(f'wayside_{name}.png', [bpy.data.objects[name]], az=az, el=el, size=(900, 640), lens=60)
export('wayside.glb', obs, quant=13)
