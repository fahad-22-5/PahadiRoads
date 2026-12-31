"""Deodar, blue pine, birch and scrub for the Parvati valley, hung with the boughs from foliage.py.

LOD0 and LOD1 are branches made of cut-outs. LOD2 is one flat picture: each tree is photographed from
eight sides (trees.webp, with its normals in trees_n.webp) and the game shows the side you would see.

UVs point into foliage.webp. Bark is marked by u >= 2: u - 2 goes round the trunk, v * 20 is metres up it.
"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from helpers import tris, budget, export
from tree_tools import *

CELLS = dict(deodar=[(0, 0), (0, 1)], tip=[(3, 2)], pine=[(0, 2), (0, 3)], birch=[(1, 0), (1, 1)], shrub=[(1, 2)], weed=[(3, 3)])


def deodar(seed, H, lod):
    """Tall and tiered: long level branches, layered sprays, drooping tips."""
    T = Tree(seed, CELLS)
    r = T.r
    T.crown = (H * 0.1, H)
    lean = [np.array([math.sin(i * 1.3 + seed) * 0.10, H * f - (0.5 if i == 0 else 0), math.cos(i * 1.7) * 0.10]) for i, f in enumerate((0, 0.06, 0.3, 0.55, 0.8, 0.97))]
    T.limb(lean, [0.48, 0.33, 0.26, 0.17, 0.08, 0.02], 9 if lod == 0 else 5)
    tiers = 26 if lod == 0 else 20
    spin = 0.0
    for i in range(tiers):
        f = i / (tiers - 1)
        y = H * (0.10 + 0.85 * f ** 0.94)
        R = ((4.2 * (1 - f) ** 0.78 + 0.62) * (0.70 if i == 0 else 1)) * H / 19 ** 1 * (19 / H) ** 0.5
        n = max(4, round((8 if lod == 0 else 7) - 4 * f))
        spin += 2.4
        for j in range(n):
            if r.random() < 0.06:
                continue
            a = spin + (j + r.uniform(-0.3, 0.3)) / n * TAU
            L = R * r.uniform(0.70, 1.14)
            rise = 0.08 + 0.62 * f ** 1.6 + r.uniform(-0.08, 0.08)
            d = ring(a) + UP * rise
            o = np.array([0, y + r.uniform(-0.25, 0.25), 0])
            if lod:
                T.bough(o + d * L * 0.06, d, L * 1.04, 'deodar', 1.0, 0.42, 0.30, bend=False, dark=0.42, roll=0.6)
                # A second spray hangs across the first, so the branch has body from every side.
                s = (1 if j % 2 else -1) * r.uniform(0.35, 0.75)
                T.bough(o + d * L * 0.10, ring(a + s) + UP * (rise - r.uniform(0.15, 0.6)), L * 0.78, 'deodar', 1.0, 0.36, 0.28, bend=False, dark=0.38, roll=1.0)
                continue
            if L > 1.8 and i < tiers * 0.6 and j % 2 == 0:
                T.limb([o, o + d * L * 0.45, o + d * L * 0.72 - UP * L * 0.05], [0.05, 0.03, 0.012], 3, 0.8, 1)
            big = min(L * 0.62, 2.3)
            tip = o + d * (L - big) - UP * 0.10 * L * ((L - big) / L) ** 2
            T.bough(tip, d - UP * 0.10, big, 'deodar', 1.0, 0.42, 0.30, bend=L > 1.6, dark=0.62, roll=0.42)
            # Side sprays fill the branch back towards the trunk.
            fill = 3 if L > 3.0 else 2 if L > 1.1 else 1
            for k in range(fill):
                g = 0.12 + 0.42 * (k + r.random() * 0.6) / fill
                s = (1 if k % 2 else -1) * r.uniform(0.55, 0.95)
                q = ring(a + s) + UP * (rise - r.uniform(0.05, 0.55))
                T.bough(o + d * L * g, q, min(L * 0.62 + 0.15, 1.9) * r.uniform(0.85, 1.15), 'deodar', 1.0, 0.36, 0.28, bend=False, dark=0.36 + 0.3 * g, roll=0.75)
    # The leader nods; short shoots crowd below it.
    for k in range(9 if lod == 0 else 4):
        h = 0.90 + 0.075 * (k % 5) / 4
        T.bough((0, H * h, 0), ring(k * 2.4) * (0.75 - 0.10 * (k % 5)) + UP, H * 0.052, 'tip', 1.15, 0.2, 0.0, bend=False, roll=0.6)
    return T


def pine(seed, H, lod):
    """Blue pine: long russet stem, open crown, brushes of needles turned up at the ends."""
    T = Tree(seed, CELLS)
    r = T.r
    T.crown = (H * 0.35, H)
    bow = [np.array([math.sin(f * 5 + seed) * 0.28 * f, H * f - (0.5 if f == 0 else 0), math.cos(f * 4) * 0.28 * f]) for f in (0, 0.06, 0.3, 0.55, 0.8, 0.98)]
    T.limb(bow, [0.40, 0.29, 0.24, 0.18, 0.09, 0.03], 8 if lod == 0 else 5, 1.22)
    trunk = lambda y: np.array([np.interp(y, [p[1] for p in bow], [p[k] for p in bow]) for k in range(3)])
    tiers = 15 if lod == 0 else 11
    for i in range(tiers):
        f = i / (tiers - 1)
        y = H * (0.34 + 0.61 * f)
        R = 3.3 * math.sin(math.pi * (0.26 + 0.66 * f)) ** 0.9 + 0.35
        n = (6 if f < 0.7 else 4) if lod == 0 else 5
        for j in range(n):
            if r.random() < 0.12:
                continue
            a = i * 2.1 + (j + r.uniform(-0.35, 0.35)) / n * TAU
            L = R * r.uniform(0.62, 1.12)
            d = ring(a) + UP * r.uniform(0.12, 0.40)
            o = trunk(y + r.uniform(-0.4, 0.4))
            e = o + d * L * 0.62 + UP * 0.08 * L
            if lod:
                T.bough(o + d * L * 0.10, d + UP * 0.12, L * 1.05, 'pine', 1.0, 0.40, 0.02, bend=False, dark=0.45, roll=0.6)
                T.bough(o + d * L * 0.22, ring(a + (0.8 if j % 2 else -0.8)) + UP * r.uniform(0.1, 0.6), L * 0.72, 'pine', 1.05, 0.34, 0.0, bend=False, dark=0.45, roll=0.9)
                continue
            T.limb([o, o + d * L * 0.35, e], [0.055, 0.035, 0.015], 3, 1.1, 1)
            size = min(1.7, L * 0.62) * r.uniform(0.9, 1.1)
            T.bough(e - d * size * 0.25, d + UP * 0.30, size * 1.12, 'pine', 1.05, 0.30, 0.0, bend=False, dark=0.62, roll=0.6)
            for s in (-1, 1):
                q = ring(a + s * r.uniform(0.6, 1.0)) + UP * r.uniform(0.2, 0.6)
                T.bough(o + d * L * r.uniform(0.28, 0.5), q, size * r.uniform(0.8, 1.0), 'pine', 1.05, 0.30, 0.0, bend=False, dark=0.45, roll=0.7)
    for k in range(3):
        T.bough(trunk(H * 0.93), ring(k * 2.1) * 0.4 + UP, 1.5 if lod == 0 else 1.9, 'pine', 1.0, 0.1, 0.0, bend=False)
    return T


def birch(seed, H, lod):
    """Riverside birch: pale leaning stems and a light, airy crown."""
    T = Tree(seed, CELLS)
    r = T.r
    T.crown = (H * 0.25, H)
    masses = []
    for s in range(2 if lod == 0 else 1):
        a = seed + s * 2.6
        lean = ring(a) * (0.3 + 0.55 * s)
        pts = [lean * f * f * 1.4 + UP * (H * (0.92 - 0.14 * s) * f - (0.5 if f == 0 else 0)) + ring(f * 9) * 0.07 for f in (0, 0.2, 0.45, 0.7, 1)]
        T.limb(pts, [0.17, 0.13, 0.10, 0.06, 0.015], 6 if lod == 0 else 4, 2.3, 1)
        for i in range(9 if lod == 0 else 9):
            f = 0.30 + 0.66 * i / 8
            o = np.array([np.interp(f, (0, 0.2, 0.45, 0.7, 1), [p[k] for p in pts]) for k in range(3)])
            d = ring(a + i * 2.4 + r.uniform(-0.3, 0.3)) + UP * r.uniform(0.35, 0.9)
            L = (1.75 * math.sin(math.pi * (0.24 + 0.62 * f)) + 0.2) * r.uniform(0.8, 1.15)
            if lod == 0:
                T.limb([o, o + d * L * 0.5, o + d * L * 0.95 - UP * 0.1], [0.04, 0.025, 0.008], 3, 2.0, 1)
            masses.append((o, d, L))
    for o, d, L in masses:
        # Sprays clothe the branch all the way along; most hang, as birch does.
        n = 15 if lod == 0 else 6
        for k in range(n):
            g = 0.18 + 0.86 * (k + r.random()) / n
            q = np.array([r.gauss(0, 0.8), r.uniform(-1.0, 0.5), r.gauss(0, 0.8)]) + d * 0.5
            size = r.uniform(0.75, 1.2) * (1 if lod == 0 else 1.6)
            p = o + d * L * g + np.array([r.gauss(0, 0.16), r.gauss(0, 0.16), r.gauss(0, 0.16)])
            T.bough(p, q, size, 'birch', 1.05, 0.22, 0.25, bend=False, dark=0.62, lift=0.55, roll=1.2)
    return T


def shrub(seed):
    T = Tree(seed, CELLS)
    r = T.r
    T.crown = (0, 1.3)
    for i in range(20):
        a = i * 2.4
        tilt = 0.15 + 0.95 * (i / 20)
        T.bough(ring(a) * 0.12, ring(a) * tilt + UP * r.uniform(0.8, 1.1), r.uniform(0.85, 1.35), r.choice(['shrub', 'shrub', 'weed']), 1.0, 0.18, 0.08, bend=False, dark=0.45, lift=0.8)
    return T


def tussock():
    """Three crossed cards, one metre square, standing for any plant on the sheet. The game picks the picture."""
    T = Tree(1, CELLS)
    for k in range(3):
        a = k * TAU / 6 + 0.2
        s = ring(a) * 0.5
        o = ring(a + TAU / 4) * (0.10 * (k - 1))
        v = [o - s, o + s, o + s * 1.04 + UP, o - s * 1.04 + UP]
        T.add(v, [[0, 1, 2, 3]], [(0.01, 0.004), (0.99, 0.004), (0.99, 0.99), (0.01, 0.99)], [(0.55,) * 3] * 2 + [(1.1,) * 3] * 2, [UP] * 4)
    return T


reset()
LEAF = leaf_material('foliage.webp')
KINDS = [('deodar1', deodar, 1, 19.0), ('deodar2', deodar, 5, 21.5), ('pine1', pine, 1, 17.0), ('birch1', birch, 1, 11.0)]
obs, near = [], []
for row, (name, make, seed, H) in enumerate(KINDS):
    a, b = make(seed, H, 0).build(f'{name}_LOD0', LEAF), make(seed, H, 1).build(f'{name}_LOD1', LEAF)
    c = card(f'{name}_LOD2', row, H * 1.06, LEAF)
    for o, lim in ((a, 3600), (b, 900), (c, 2)):
        budget(o.name, [o], lim)
    near.append(a)
    obs += [a, b, c]
for o, lim in ((shrub(3).build('shrub', LEAF), 160), (tussock().build('tussock', LEAF), 6)):
    budget(o.name, [o], lim)
    obs.append(o)

if '--no-pictures' not in sys.argv:
    photograph('trees', obs, near, [k[3] for k in KINDS])
export('kasol_trees.glb', obs, quant=12, uv=14)
