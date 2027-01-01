"""Roadside and riverside props for Kasol. Each under 1,500 triangles."""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from house_tools import *
from mathutils import noise

reset()
Kit.skinned = True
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
    slab(0.25, 0.86, 0.17, -0.1, 0xe4ddcb, rough=0.9)
    pts = [(math.cos(a), math.sin(a)) for a in [math.pi * i / 10 for i in range(11)]]
    k.loft([[(p[0] * 0.262, 0.51 + p[1] * 0.262, z) for p in pts] for z in (0.1, -0.1)], 0xd9a02a, rough=0.85)
    k.box((0.66, 0.16, 0.36), (0, -0.02, 0), 0xb0a898, bevel=0.03, **concrete)
    done(k, 900, ao=0.3, ao_dist=0.4)


milestone()


def fence():
    """Split-rail orchard fence, 4 m, along x."""
    k = Kit('fence')
    rnd = random.Random(5)
    for x in (-2, 0):
        k.tube([(x, -0.5, 0), (x + rnd.uniform(-0.03, 0.03), 0.4, 0), (x + rnd.uniform(-0.06, 0.06), 1.12, 0.02)], [0.065, 0.06, 0.05], WOOD2, 6, rough=0.95, skin='wood')
    for y in (0.35, 0.72, 0.98):
        j = rnd.uniform(-0.03, 0.03)
        k.tube([(-2.06, y, 0.07), (-0.9, y + j, 0.075), (0.4, y - j, 0.07), (2.06, y + j * 0.4, 0.07)], [0.045, 0.04, 0.042, 0.034], [WOODL, 0x8c7c68][int(y * 10) % 2], 5, rough=0.95, skin='wood')
    done(k, 200, ao=0.3, ao_dist=0.4)


fence()


def woodpile():
    """Deodar split for the winter, stacked between stakes."""
    k = Kit('woodpile')
    firewood(k, (0, 0, 0), 2.1, 1.0, seed=12, deep=0.62)
    for s in (-1, 1):
        beam(k, (0.07, 1.25, 0.07), (s * 1.10, 0.55, 0.12), WOOD2, z=s * -4)
    # An old sheet on top, held down with stones.
    tin(k, 2.4, 0.42, -1.2, 1.20, 0.12, 1, 0, (0x8f9698, 0x7f8688), rust=0.9)
    tin(k, 2.4, 0.42, -1.2, 1.20, 0.12, -1, 0, (0x8f9698, 0x7f8688), rust=0.9)
    for x, z in ((-0.7, 0.1), (0.2, -0.12), (0.85, 0.08)):
        k.ball((x, 1.25, z), (0.13, 0.07, 0.10), 0x8c857a, 8, 5, y=x * 90, **stone)
    done(k, 3600, ao=0.55, ao_dist=0.5)


woodpile()


def table():
    """Chai table with two benches and steel tumblers."""
    k = Kit('table')
    for i in range(5):
        beam(k, (1.5, 0.045, 0.145), (0, 0.745, (i - 2) * 0.152), 0x84664a)
    for x in (-0.58, 0.58):
        beam(k, (0.07, 0.06, 0.70), (x, 0.69, 0), WOOD2)
        for z in (-0.27, 0.27):
            beam(k, (0.07, 0.72, 0.07), (x, 0.35, z), WOOD2, x=z * 18)
    beam(k, (1.2, 0.06, 0.05), (0, 0.30, 0), WOOD2)
    for s in (-1, 1):
        for i in (-1, 1):
            beam(k, (1.5, 0.04, 0.135), (0, 0.45, s * 0.72 + i * 0.072), TEAL)
        for x in (-0.6, 0.6):
            beam(k, (0.06, 0.43, 0.24), (x, 0.215, s * 0.72), WOOD2)
    steel = dict(rough=0.3, skin='none')
    for x, z in ((-0.3, 0.15), (0.25, -0.12), (0.4, 0.16)):
        k.lathe([(0, 0), (0.027, 0), (0.033, 0.095), (0.030, 0.093), (0.029, 0.075), (0, 0.075)], (x, 0.768, z), (0, 1, 0), 0x9a958a, 10, **steel)
        k.cyl((x, 0.846, z), (0, 1, 0), 0.029, 0.004, 0x8a5a30, 10, **steel)
    k.lathe([(0, 0), (0.085, 0), (0.10, 0.05), (0.078, 0.12), (0.035, 0.145), (0.012, 0.15), (0.014, 0.175), (0, 0.18)], (0, 0.768, 0.02), (0, 1, 0), 0x8f8b82, 14, **steel)
    k.tube([(0.085, 0.82, 0.02), (0.15, 0.87, 0.02), (0.165, 0.90, 0.02)], [0.016, 0.011, 0.009], 0x8f8b82, 6, **steel)
    k.ring((0, 0.895, 0.02), (0, 0, 1), 0.075, 0.005, 0x26221e, 10, 4, a0=0, a1=180, **steel)
    packet(k, 'chips', (-0.52, 0.77 + 0.065, -0.12), (0.12, 0.13, 0.03), (0, 0, 0.125, 0.5), y=25)
    done(k, 2600, ao=0.5, ao_dist=0.5)


table()


def prayer_poles():
    """Two poles with strings of prayer flags, 14 m along x."""
    k = Kit('prayer_flags')
    for x in (-7, 7):
        k.tube([(x, -1, 0), (x + 0.02, 2.6, 0.02), (x, 6.2, 0)], [0.085, 0.07, 0.045], WOOD, 8, rough=0.9, skin='wood')
        # A tall single-colour darchog beside each pole, tied every foot.
        c = mixc(hexlin(FLAGS[0 if x < 0 else 2]), (0.45, 0.42, 0.38), 0.2)
        n = 12
        v = [(x + 0.06 + w * 0.14, 5.9 - i * 0.31, 0.05 * math.sin(i * 1.3 + w)) for i in range(n + 1) for w in range(4)]
        k.add(v, [[4 * i + w, 4 * i + 4 + w, 4 * i + 5 + w, 4 * i + 1 + w] for i in range(n) for w in range(3)], 0, cols=[c] * len(v), rough=0.9, wave=True, skin='none')
    for z, y0, y1, sag in ((0, 6.0, 5.8, 1.0), (0.06, 5.2, 5.9, 1.3), (-0.06, 5.9, 4.8, 1.2)):
        flags(k, (-7, y0, z), (7, y1, z), sag, 36, 0.36)
    done(k, 3400)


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
    k.box((4.0, 2.25, 0.40), (0, -0.66, 0), STONE2, **masonry)
    for row in range(2):
        x = -2.0
        while x < 2.0:
            w = min(rnd.uniform(0.28, 0.62), 2.0 - x)
            if w < 0.12:
                break
            k.box((w * 0.98, 0.24 - row * 0.05, 0.50), (x + w / 2, 0.38 - row * 0.20 + rnd.uniform(-0.02, 0.02), rnd.uniform(-0.03, 0.03)), [0x9b9284, 0x877e72, 0xa8a091, 0x7b746a][rnd.randrange(4)], y=rnd.uniform(-4, 4), z=rnd.uniform(-2, 2), bevel=0.035, **stone)
            x += w
    done(k, 1400, ao=0.4, ao_dist=0.4, ground=False)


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
