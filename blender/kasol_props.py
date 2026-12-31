"""Roadside and riverside props for Kasol. Each under 1,500 triangles."""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from helpers import *
from mathutils import noise

reset()
Kit.skinned = True
WOOD, WOOD2, WOODL = 0x7d4f30, 0x5c3a26, 0xa8733f
FLAGS = [0x2f62a8, 0xf0ece0, 0xc23a2e, 0x3a8a4c, 0xe7b02f]
obs = []


def done(k, lim=1500, **kw):
    o = k.build(**kw)
    budget(o.name, [o], lim)
    obs.append(o)


def rock(name, seed, r, col, moss, sub=2, squash=0.72):
    k = Kit(name)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
    rnd = random.Random(seed)
    planes = [(Vector((rnd.gauss(0, 1), rnd.gauss(0, 0.8), rnd.gauss(0, 1))).normalized(), rnd.uniform(0.62, 0.9)) for _ in range(9)]
    verts, cols = [], []
    for v in bm.verts:
        p = v.co.copy()
        for n, d in planes:
            # Slice flat faces off a sphere: reads as split granite.
            o = p.dot(n) - d
            if o > 0:
                p -= n * o * 0.92
        p *= 1 + 0.10 * noise.noise(p * 2.3 + Vector((seed, 0, 0)))
        up = max(0, v.co.y)
        c = mixc(hexlin(col), hexlin(0xffffff), 0.10 * noise.noise(p * 3))
        cols.append(mixc(c, hexlin(moss), min(0.75, max(0, up * 1.5 - 0.65 + 0.5 * noise.noise(p * 2 + Vector((9, 0, 0)))))))
        verts.append(Vector((p.x * r, p.y * r * squash, p.z * r * 0.86)))
    k.add(verts, [[v.index for v in f.verts] for f in bm.faces], col, cols=cols, rough=0.92, skin='stone')
    bm.free()
    done(k, 400, smooth_angle=24, ao=0.0)


rock('boulder_a', 3, 1.0, 0xa8a096, 0x6d7443)
rock('boulder_b', 8, 1.0, 0x958d86, 0x7c7f4e)
rock('stone_a', 5, 0.5, 0xa39a8e, 0x7c7f4e, sub=1)


def parapet():
    """Whitewashed kerb block with hand-painted black bands."""
    k = Kit('parapet')
    k.box((0.36, 0.78, 1.56), (0, 0.19, 0), 0xefe9da, bevel=0.035, rough=0.9)
    for z in (-0.42, 0.0, 0.42):
        k.box((0.372, 0.6, 0.2), (0, 0.18, z), 0x28262a, rough=0.9)
    done(k, 120, ao=0.35, ao_dist=0.5)


parapet()


def milestone():
    """Yellow-capped kilometre stone; the game paints place names later."""
    k = Kit('milestone')
    def slab(w, h, d, y, col, **kw):
        pts = [(-w, y), (w, y)] + [(math.cos(a) * w, y + h - w + math.sin(a) * w) for a in [math.pi * i / 10 for i in range(11)]]
        ring = lambda z: [(p[0], p[1], z) for p in pts]
        k.loft([ring(d / 2), ring(-d / 2)], col, **kw)
    slab(0.25, 0.86, 0.17, -0.1, 0xf1ecdf, rough=0.85)
    pts = [(math.cos(a), math.sin(a)) for a in [math.pi * i / 10 for i in range(11)]]
    k.loft([[(p[0] * 0.262, 0.51 + p[1] * 0.262, z) for p in pts] for z in (0.1, -0.1)], 0xe9b32c, rough=0.8)
    k.box((0.66, 0.16, 0.36), (0, -0.02, 0), 0xc6beae, bevel=0.03, rough=0.95)
    done(k, 900, ao=0.3, ao_dist=0.4)


milestone()


def fence():
    """Split-rail orchard fence, 4 m, along x."""
    k = Kit('fence')
    rnd = random.Random(5)
    for x in (-2, 0):
        k.box((0.12, 1.5, 0.12), (x, 0.3, 0), WOOD2, z=rnd.uniform(-3, 3), rough=0.95, skin='wood')
    for y in (0.35, 0.72, 0.98):
        k.box((4.1, 0.1, 0.05), (0, y, 0.07), [WOODL, 0x93806a][int(y * 10) % 2], z=rnd.uniform(-0.8, 0.8), rough=0.95, skin='wood')
    done(k, 80, ao=0.2, ao_dist=0.4)


fence()


def woodpile():
    k = Kit('woodpile', 0.8)
    rnd = random.Random(6)
    for row in range(5):
        for i in range(7 - row):
            r = 0.12 * rnd.uniform(0.85, 1.05)
            k.cyl(((i - (6 - row) / 2) * 0.25, 0.12 + row * 0.215, rnd.uniform(-0.05, 0.05)), (0, 0, 1), r, 1.0, [0x6a4a33, 0x7a573b][(i + row) % 2], 6, rough=0.95, skin='bark')
            k.cyl(((i - (6 - row) / 2) * 0.25, 0.12 + row * 0.215, 0.5), (0, 0, 1), r * 0.8, 0.03, 0xc99b62, 6, rough=0.95, skin='wood')
    done(k, 1500, ao=0.4, ao_dist=0.4)


woodpile()


def table():
    """Chai table with two benches and steel tumblers."""
    k = Kit('table', 0.8)
    k.box((1.5, 0.07, 0.75), (0, 0.74, 0), WOODL, bevel=0.012, rough=0.8, skin='wood')
    for x in (-0.6, 0.6):
        k.box((0.08, 0.74, 0.6), (x, 0.36, 0), WOOD2, rough=0.85, skin='wood')
    for s in (-1, 1):
        k.box((1.5, 0.06, 0.28), (0, 0.44, s * 0.72), 0x2f7f7c, bevel=0.01, rough=0.8)
        for x in (-0.6, 0.6):
            k.box((0.07, 0.44, 0.24), (x, 0.21, s * 0.72), WOOD2, rough=0.85, skin='wood')
    for x, z in ((-0.3, 0.15), (0.25, -0.12), (0.4, 0.16)):
        k.cyl((x, 0.83, z), (0, 1, 0), 0.033, 0.1, 0xb87838, 8, r2=0.04, rough=0.3)
    k.lathe([(0.075, 0), (0.09, 0.05), (0.07, 0.12), (0.03, 0.14), (0, 0.145)], (0, 0.775, 0.02), (0, 1, 0), 0xb8b8b4, 10, rough=0.3, metal=0.8)
    done(k, 500, ao=0.4, ao_dist=0.6)


table()


def prayer_poles():
    """Two poles with five strings of prayer flags, 14 m along x."""
    k = Kit('prayer_flags')
    for x in (-7, 7):
        k.tube([(x, -1, 0), (x, 6.2, 0)], [0.09, 0.05], WOOD, 6, rough=0.9, skin='wood')
        # A tall single-colour darchog beside each pole.
        c = FLAGS[0 if x < 0 else 2]
        n = 6
        v = [(x + 0.08 + w * 0.42, 5.9 - i * 0.62, 0) for i in range(n + 1) for w in (0, 1)]
        k.add(v, [[2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1] for i in range(n)], c, cols=[hexlin(c)] * len(v), rough=0.9, wave=True)
    for z, y0, y1, sag in ((0, 6.0, 5.8, 1.0), (0.06, 5.2, 5.9, 1.3), (-0.06, 5.9, 4.8, 1.2)):
        n = 32
        q = [Vector((-7 + 14 * i / n, y0 + (y1 - y0) * i / n - sag * 4 * (i / n) * (1 - i / n), z)) for i in range(n + 1)]
        for i in range(n):
            a, b = q[i].lerp(q[i + 1], 0.06), q[i].lerp(q[i + 1], 0.94)
            c, dn = FLAGS[i % 5], Vector((0, -0.42, 0))
            k.add([a, b, b + dn, a + dn], [[0, 3, 2, 1]], c, cols=[hexlin(c)] * 4, rough=0.9, wave=True)
        k.add([v for p in q for v in (p + Vector((0, 0.012, 0)), p - Vector((0, 0.012, 0)))], [[2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2] for i in range(n)], 0x3b3230, rough=0.9)
    done(k, 600)


prayer_poles()


def log_drift():
    """Bleached driftwood left by the monsoon."""
    k = Kit('driftwood', 0.9)
    k.tube([(-2.6, 0.2, 0), (-1, 0.26, 0.15), (0.8, 0.3, -0.05), (2.4, 0.5, 0.2)], [0.26, 0.24, 0.19, 0.1], 0xb3a48f, 8, smooth=2, rough=0.95, skin='wood')
    k.tube([(0.6, 0.3, -0.02), (1.2, 0.7, -0.5), (1.5, 1.05, -0.9)], [0.12, 0.08, 0.03], 0xa89984, 6, smooth=2, rough=0.95, skin='wood')
    k.tube([(-1.2, 0.3, 0.1), (-1.5, 0.75, 0.5)], [0.1, 0.04], 0xa89984, 5, rough=0.95, skin='wood')
    done(k, 300, ao=0.3, ao_dist=0.5)


log_drift()


def wall():
    """Dry-stone retaining wall, 4 m along x, dropping 2 m."""
    k = Kit('stone_wall')
    rnd = random.Random(9)
    for row in range(5):
        x = -2.0
        while x < 2.0:
            w = min(rnd.uniform(0.45, 0.85), 2.0 - x)
            if w < 0.2:
                break
            k.box((w * 0.97, 0.47, 0.5), (x + w / 2, 0.25 - row * 0.46, rnd.uniform(-0.03, 0.03)), [0x9b9284, 0x877e72, 0xa8a091, 0x7b746a][rnd.randrange(4)], rough=0.95, skin='stone')
            x += w
    done(k, 500, ao=0.3, ao_dist=0.4, ground=False)


wall()

if '--no-render' not in sys.argv:
    # Contact sheet: one of each, spaced along two rows.
    big = {'prayer_flags', 'stone_wall', 'fence', 'driftwood'}
    x = 0
    for o in [o for o in obs if o.name not in big]:
        w = max(o.dimensions.x, 0.6)
        x += w / 2 + 0.35
        o.location = (x, 0, 0)
        x += w / 2
    preview('kasol_props_small.png', [o for o in obs if o.name not in big], az=0, el=14, size=(1500, 460), lens=70)
    x = 0
    for o in [o for o in obs if o.name in big]:
        x += o.dimensions.x / 2 + 0.7
        o.location = (x, 0, 2.2 if o.name == 'stone_wall' else 0)
        x += o.dimensions.x / 2
    preview('kasol_props_large.png', [o for o in obs if o.name in big], az=0, el=8, size=(1500, 460), lens=70)
    for o in obs:
        o.location = (0, 0, 0)
export('kasol_props.glb', obs, quant=12)
