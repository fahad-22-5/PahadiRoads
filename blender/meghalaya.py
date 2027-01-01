"""Khasi hills: houses on stone footings with boat-shaped roofs, and a bridge grown from the roots of living figs."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from house_tools import *

reset()
Kit.skinned = True
PINK, MINT, WHITE, BLUE = 0xbf9484, 0x94ab9c, 0xd2ccbb, 0x5f7f92
RUST, RUST2 = 0x8a5c4c, 0x94796a
MAT = 0xb39b66
tinny = dict(rough=0.6, skin='tin')


def home_khasi(lod):
    """Stone below, woven bamboo above, and a roof like an upturned boat."""
    k = Kit(f'home_khasi_LOD{lod}')
    w, d = 7.0, 5.4
    plinth(k, w + 1.0, d + 1.6, courses=lod == 0)
    k.box((w + 0.8, 0.42, d + 1.4), (0, 0.1, 0.1), STONE2, **masonry)
    k.box((w, 0.9, d), (0, 0.75, 0), STONE, **masonry)
    k.box((w - 0.08, 1.75, d - 0.08), (0, 2.05, 0), PINK, rough=0.9)
    # The roof: ridge along x, its ends rounded down like a hull.
    W, D, y0, H = w / 2 + 0.75, d / 2 + 0.85, 2.72, 2.15
    nu, nv = (40, 9) if lod == 0 else (6, 2)

    def hull(u, v, s):
        t = (u - 0.5) * 2
        end = max(0.0, abs(t) - 0.62) / 0.38
        squeeze = math.sqrt(max(0, 1 - end * end * 0.93))
        z = s * v * D * squeeze
        h = H * (1 - v ** 1.18) * (1 - 0.55 * end ** 2.2) + 0.09 * math.cos(t * 3)
        return (t * W, y0 + h, z)
    for s in (1, -1):
        verts, faces = [], []
        for j in range(nv + 1):
            for i in range(nu + 1):
                verts.append(hull(i / nu, j / nv, s))
        for j in range(nv):
            for i in range(nu):
                a = j * (nu + 1) + i
                q = [a, a + nu + 1, a + nu + 2, a + 1]
                faces.append(q if s > 0 else q[::-1])
        old = [k.rnd.random() for _ in range(nu + 2)]
        cols = [tuple(c * (0.8 + 0.35 * old[i // 2]) for c in mixc(hexlin(RUST), hexlin(0x8c8e8c), 0.35 * (old[(i // 2) * 7 % len(old)] > 0.72))) for j in range(nv + 1) for i in range(nu + 1)]
        k.add(verts, faces, RUST, cols=cols, **tinny)
        k.add([(p[0] * 0.99, p[1] - 0.09, p[2] * 0.99) for p in verts], [q[::-1] for q in faces], WOOD2, **wood)
    f = d / 2
    if lod == 0:
        for x in (-w / 2 + 0.06, -1.15, 1.15, w / 2 - 0.06):
            k.box((0.13, 1.75, 0.06), (x, 2.05, f), WHITE, rough=0.8)
        k.box((w, 0.12, 0.06), (0, 1.24, f), WHITE, rough=0.8)
        # Split-bamboo matting between the posts.
        for x in (-2.3, 2.3):
            k.box((2.1, 0.6, 0.02), (x, 1.55, f - 0.01), 0x6a5838, **wood)
            for a in range(12):
                for b in range(4):
                    g = k.rnd.uniform(0.75, 1.15)
                    k.box((0.16, 0.13, 0.012), (x - 0.96 + a * 0.175, 1.33 + b * 0.147, f + 0.012), tuple(v * g for v in hexlin(0xa8935f)), z=90 * ((a + b) % 2), **wood)
            window(k, (x, 2.2, f + 0.03), 1.15, 0.95, BLUE)
        door(k, (0, 0.32, f + 0.03), 1.05, 1.95, BLUE)
        for i in range(3):
            k.box((1.8 - i * 0.05, 0.16, 0.36), (0, 0.24 - i * 0.18, f + 0.95 + i * 0.32), STONE, **stone)
        for e in (1, -1):
            window(k, (e * (w / 2 - 0.04), 2.05, 0), 1.15, 1.0, BLUE, y=90 * e)
        for x in (-2.7, -1.3, 1.3, 2.7):
            k.box((0.13, 2.3, 0.13), (x, 1.4, f + 0.62), WOOD, **wood)
        railing(k, (-2.7, 0, f + 0.62), (-1.3, 0, f + 0.62), 0.32, WHITE, 8, h=0.75)
        railing(k, (1.3, 0, f + 0.62), (2.7, 0, f + 0.62), 0.32, WHITE, 8, h=0.75)
        # Cane baskets carried by a strap across the forehead, stacked by the step.
        for x, y in ((-2.9, 0.6), (-2.4, 0.6), (-2.65, 1.02)):
            k.lathe([(0.10, -0.25), (0.24, 0.22), (0.22, 0.2), (0, -0.2)], (x, y, f + 0.3), (0, 1, 0), MAT, 16, rough=0.9, skin='wood')
        for i in range(5):
            plant(k, (1.5 + i * 0.36, 0.31, f + 0.36), 0.42, seed=80 + i, bloom=[0xd8d0c0, 0xa86a98, 0xc07a30][i % 3])
        ware(k, 'barrel', (3.3, 0.31, f + 0.9), 20)
        signboard(k, 'khasi', (0, 2.36, f + 0.72), 1.9, 0.475)
        ware(k, 'stool', (-1.0, 0.31, f + 0.4), 30, 1.5)
        ware(k, 'bucket', (-3.3, 0.31, f + 0.55), 0, 0.8)
        ware(k, 'can', (1.0, 0.31, f + 0.35), -20)
        firewood(k, (w / 2 + 0.25, 0.3, -0.9), 2.4, 1.0, y=90, seed=33, deep=0.4)
        beam(k, (6.0, 0.10, 0.10), (0, 2.58, f + 0.62), WOOD2)
        washing(k, (-3.4, 2.5, f + 0.75), (-1.2, 2.5, f + 0.75), 0.05, 12)
    else:
        for x in (-2.3, 2.3):
            window(k, (x, 2.2, f + 0.03), 1.15, 0.95, BLUE, panes=False)
        k.box((1.1, 1.95, 0.05), (0, 1.3, f + 0.03), BLUE, **wood)
    return k.build(ao=0.5 if lod == 0 else 0.3, ao_dist=1.4)


def root_bridge(lod):
    """Two storm-grown figs (the game plants leafy crowns over them) whose roots were coaxed across the river, along x, 62 m, deck ends at y = 0."""
    k = Kit(f'root_bridge_LOD{lod}', 0.8 if lod == 0 else 0.6)
    rnd = random.Random(11)
    half = 31.0
    BARK, BARK2 = 0x6d5a48, 0x7d6a54
    bark = dict(rough=0.95, skin='bark')
    deck = lambda x: 1.5 * (1 - (x / half) ** 2)
    n = 44 if lod == 0 else 5
    xs = [-half - 1 + (2 * half + 2) * i / n for i in range(n + 1)]
    strands = [(z, 0.0, 0.17) for z in (-0.62, -0.22, 0.2, 0.6)] + [(z, h, 0.11) for z in (-1.0, 1.0) for h in (1.0, 0.5)] if lod == 0 else [(-0.5, 0, 0.3), (0.5, 0, 0.3), (-1.0, 0.95, 0.14), (1.0, 0.95, 0.14)]
    for j, (z, h, r) in enumerate(strands):
        w = lambda x, a, b: math.sin(x * a + j * b) + 0.5 * math.sin(x * a * 2.3 + j * b * 1.7)
        pts = [(x, deck(x) + h * (1 + 0.9 * (abs(x) / half) ** 6) + 0.11 * w(x, 0.7, 2.0), z + 0.12 * w(x, 0.9, 1.0)) for x in xs]
        k.tube(pts, [r * (1 + 0.7 * (abs(x) / half) ** 3) * rnd.uniform(0.85, 1.15) for x in xs], [BARK, BARK2][j % 2], 4 if lod == 0 and j < 4 else 3, caps=False, **bark)
    if lod == 0:
        # Younger roots wound round the old ones, splitting and joining as they go.
        for j in range(16):
            z, h, r = strands[j % len(strands)]
            a, b = sorted((rnd.uniform(-half, half), rnd.uniform(-half, half)))
            b = max(b, a + 12)
            m = int((b - a) / 0.9)
            tw, ph = rnd.uniform(0.7, 1.5) * rnd.choice((-1, 1)), rnd.random() * 6
            pts = []
            for i in range(m + 1):
                x = min(half + 1, a + (b - a) * i / m)
                q = x * tw + ph
                pts.append((x, deck(x) + h * (1 + 0.9 * (abs(x) / half) ** 6) + 0.11 * math.sin(x * 0.7 + (j % len(strands)) * 2) + (r + 0.05) * math.sin(q), z + 0.12 * math.sin(x * 0.9 + j % len(strands)) + (r + 0.05) * math.cos(q)))
            k.tube(pts, [rnd.uniform(0.03, 0.06) for _ in pts], BARK2 if j % 2 else 0x5f4e3e, 3, caps=False, **bark)
        # Flat stones trodden into the roots.
        for i in range(30):
            x = -half + 2 * half * (i + 0.5) / 30
            k.box((1.7, 0.10, 0.95), (x, deck(x) + 0.17, 0), [STONE, STONE2][i % 2], y=rnd.uniform(-8, 8), z=math.degrees(-3.0 * x / half ** 2), **stone)
        # Rootlets lace the rails to the deck, and hang below it.
        for i in range(32):
            x = -half + 2 * half * (i + 0.5) / 32
            for z in (-1.0, 1.0):
                x2 = x + rnd.uniform(-1.1, 1.1)
                k.tube([(x, deck(x), z * 0.75), (x2, deck(x2) + 1.0, z)], rnd.uniform(0.025, 0.05), BARK2, 3, caps=False, **bark)
        for i in range(10):
            x = rnd.uniform(-half, half)
            k.tube([(x, deck(x) - 0.1, rnd.uniform(-0.7, 0.7)), (x + rnd.uniform(-0.3, 0.3), deck(x) - rnd.uniform(0.7, 2.3), rnd.uniform(-0.8, 0.8))], [0.03, 0.008], BARK2, 3, caps=False, **bark)
    for s in (-1, 1):
        for i in range(7 if lod == 0 else 3):
            a = i * 0.7 + s
            r0 = rnd.uniform(1.3, 2.4)
            base = (s * (half + 2.6) + math.cos(a) * r0, -2.4, math.sin(a) * r0 * 1.15)
            k.tube([base, (s * (half + 2.4) + math.cos(a) * r0 * 0.42, 1.6, math.sin(a) * r0 * 0.46), (s * (half + 2.2) + math.cos(a + 0.5) * 0.45, 5.6, math.sin(a + 0.5) * 0.5), (s * (half + 1.6) + math.cos(a * 2) * 1.7, 10.4, math.sin(a * 2) * 1.8)],
                   [0.42, 0.34, 0.33, 0.10], [BARK, BARK2][i % 2], 5 if lod == 0 else 3, caps=False, **bark)
        k.box((3.6, 3.4, 2.8), (s * (half + 1.9), -1.75, 0), STONE, **stone)
    return k.build(ao=0.35 if lod == 0 else 0, ao_dist=1.0, ground=False)


finish('meghalaya', (home_khasi, root_bridge))
