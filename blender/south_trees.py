"""Evergreen forest, eucalyptus, bamboo and areca palm for the wetter hills, and the tea bush,
hung with the sprays from south_foliage.py in the same way as kasol_trees.py."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from helpers import tris, budget, export
from tree_tools import *

CELLS = dict(broad=[(0, 0), (0, 1)], gum=[(0, 2), (0, 3)], bamboo=[(1, 0), (1, 1)], frond=[(1, 2), (1, 3)], weed=[(3, 3)])


def on(pts, fs, f):
    return np.array([np.interp(f, fs, [p[k] for p in pts]) for k in range(3)])


def broad(seed, H, lod):
    """Chestnut, magnolia or fig: a heavy trunk that forks, and a crown of rounded masses."""
    T = Tree(seed, CELLS)
    r = T.r
    T.crown = (H * 0.28, H)
    fork = H * 0.30
    stem = [UP * -0.5, UP * H * 0.05 + ring(seed) * 0.04, UP * H * 0.17 + ring(seed + 1) * 0.12, UP * fork]
    T.limb(stem, [0.50, 0.33, 0.27, 0.23], 9 if lod == 0 else 5, 0.86)
    heads = 9
    for i in range(heads):
        a = i * 2.4 + seed
        top = i >= 6
        out = (0.75 if i < 8 else 0.1) if top else 1.62 + 0.25 * math.sin(i * 1.7)
        c = ring(a) * out + UP * (H * (0.84 - 0.10 * (i - 6) if top else 0.45 + 0.20 * (i % 3) / 2))
        mid = UP * fork + (c - UP * fork) * 0.5 + UP * 0.5
        T.limb([UP * fork * 0.97, mid, c], [0.12, 0.07, 0.02], 5 if lod == 0 else 3, 0.86, 2)
        R = 1.82 * r.uniform(0.92, 1.1)
        n = 62 if lod == 0 else 11
        for k in range(n):
            # Spread evenly over the mass, few underneath.
            y = 1 - 1.62 * (k + 0.5) / n
            b = k * 2.39996 + i
            s = math.sqrt(max(0, 1 - y * y))
            q = np.array([math.cos(b) * s, y, math.sin(b) * s])
            size = r.uniform(1.0, 1.45) * (1.06 if lod == 0 else 2.2)
            p = c + q * [R, R * 0.92, R] * r.uniform(0.62, 0.9) - q * size * 0.35
            T.bough(p, q + np.array([r.gauss(0, 0.35), r.uniform(-0.45, 0.35), r.gauss(0, 0.35)]), size, 'broad', 1.0, 0.24, 0.2, bend=False, dark=0.50, lift=0.75, roll=0.9)
    return T


def gum(seed, H, lod):
    """Blue gum: a very tall clean bole, pale and streaked, with loose drooping plumes at the top."""
    T = Tree(seed, CELLS)
    r = T.r
    T.crown = (H * 0.4, H)
    fs = (0, 0.05, 0.3, 0.6, 0.85, 0.98)
    bole = [UP * (H * f - (0.5 if f == 0 else 0)) + ring(f * 4 + seed) * 0.30 * f for f in fs]
    pale = (2.5, 2.75, 2.85)
    T.limb(bole, [0.42, 0.30, 0.24, 0.16, 0.08, 0.02], 8 if lod == 0 else 5, pale, 1)
    n = 24 if lod == 0 else 17
    for i in range(n):
        f = 0.40 + 0.57 * i / (n - 1)
        o = on(bole, fs, f)
        a = i * 2.4 + seed + r.uniform(-0.3, 0.3)
        L = (2.9 * math.sin(math.pi * (0.22 + 0.66 * (f - 0.40) / 0.57)) + 0.5) * r.uniform(0.8, 1.2)
        d = ring(a) + UP * r.uniform(0.5, 0.95)
        e = o + d * L * 0.72
        if lod == 0:
            T.limb([o, o + d * L * 0.4, e], [0.06, 0.035, 0.012], 4, pale, 1)
        for k in range(9 if lod == 0 else 5):
            g = 0.35 + 0.65 * (k + r.random()) / (9 if lod == 0 else 5)
            size = r.uniform(1.15, 1.7) * (1 if lod == 0 else 1.45)
            p = o + d * L * 0.72 * g + np.array([r.gauss(0, 0.25), r.gauss(0, 0.2) - size * 0.55, r.gauss(0, 0.25)])
            # The sprays were pictured hanging, so they stand upright here.
            T.bough(p, UP + ring(r.uniform(0, TAU)) * r.uniform(0.0, 0.45), size, 'gum', 1.0, 0.15, 0.0, bend=False, dark=0.68, lift=0.5, roll=1.5)
    return T


def bamboo(seed, H, lod):
    """A clump of giant bamboo, every culm arching out under its own plume."""
    T = Tree(seed, CELLS)
    r = T.r
    T.crown = (H * 0.1, H)
    n = 17 if lod == 0 else 9
    fs = (0, 0.25, 0.5, 0.75, 1)
    for i in range(n):
        a = i * 2.4 + r.uniform(-0.3, 0.3)
        lean = r.uniform(0.3, 1.0) * 1.75
        h = H * r.uniform(0.72, 1.0)
        base = ring(a) * r.uniform(0.1, 0.55)
        pts = [base + UP * (h * (f - 0.10 * f ** 4) - (0.4 if f == 0 else 0)) + ring(a) * lean * f ** 2.4 for f in fs]
        green = (1.35, 1.95, 0.55) if i % 3 else (2.1, 2.0, 0.65)
        T.limb(pts, [0.065, 0.06, 0.05, 0.035, 0.008], 5 if lod == 0 else 3, green, 1)
        m = 13 if lod == 0 else 8
        for k in range(m):
            f = 0.28 + 0.72 * min(1, (k + 0.3 + r.random() * 0.7) / m)
            o = on(pts, fs, f)
            size = r.uniform(0.95, 1.5) * (1 if lod == 0 else 1.35)
            q = ring(a + r.gauss(0, 1.1)) + UP * r.uniform(-0.35, 0.55)
            T.bough(o, q, size, 'bamboo', 1.05, 0.2, 0.42, bend=lod == 0, dark=0.60, lift=0.6, roll=0.8)
    return T


def palm(seed, H, lod):
    """Areca: a slim ringed stem and a mop of arching fronds."""
    T = Tree(seed, CELLS)
    r = T.r
    T.crown = (H * 0.72, H)
    fs = (0, 0.04, 0.5, 1)
    stem = [UP * -0.4, UP * 0.4 + ring(1) * 0.03, UP * H * 0.42 + ring(seed) * 0.22, UP * H * 0.82 + ring(seed) * 0.35]
    T.limb(stem, [0.17, 0.12, 0.10, 0.09], 8 if lod == 0 else 5, (1.9, 1.95, 1.9), 1)
    head = stem[-1]
    T.limb([head - UP * 0.1, head + UP * 0.55, head + UP * 1.0], [0.12, 0.13, 0.05], 7 if lod == 0 else 4, (1.0, 1.75, 0.6), 1)
    n = 15 if lod == 0 else 13
    for i in range(n):
        a = i * 2.4 + r.uniform(-0.2, 0.2)
        up = 1.7 - 2.0 * i / n
        size = r.uniform(2.5, 3.0)
        T.bough(head + UP * (0.95 - 0.35 * i / n), ring(a) + UP * up, size, 'frond', 0.62, 0.5, 0.42, bend=True, dark=0.72, lift=0.8, roll=0.12)
    return T


def tea():
    """One plucked bush: a flat-topped cushion wearing the picture of its own top, with a skirt of loose sprigs."""
    T = Tree(4, CELLS)
    seg = 7
    # Row 3, column 2 of the sheet, kept clear of its soft edge.
    u0, v0 = 2.5 / 4, 0.5 / 4
    prof = [(0.30, 0.02, 0.36), (0.55, 0.36, 0.62), (0.60, 0.60, 0.95), (0.44, 0.76, 1.12)]
    v, t, c, n = [], [], [], []
    for j, (rad, y, s) in enumerate(prof):
        for i in range(seg):
            a = i / seg * TAU
            w = 1 + 0.07 * math.sin(i * 2.1 + j)
            v.append(ring(a) * rad * w + UP * y)
            k = 0.105 * (1 - 0.30 * j)
            t.append((u0 + math.cos(a) * k, v0 + math.sin(a) * k))
            c.append((s, s, s))
            q = ring(a) * (1.0 - 0.27 * j) + UP * (0.25 + 0.3 * j)
            n.append(q / np.linalg.norm(q))
    v.append(UP * 0.80)
    t.append((u0, v0))
    c.append((1.15,) * 3)
    n.append(UP)
    f = [[j * seg + i, j * seg + (i + 1) % seg, (j + 1) * seg + (i + 1) % seg, (j + 1) * seg + i] for j in range(3) for i in range(seg)]
    f += [[3 * seg + i, 3 * seg + (i + 1) % seg, 4 * seg] for i in range(seg)]
    T.add(v, [q[::-1] for q in f], t, c, n)
    for k in range(3):
        s = ring(k * TAU / 6 + 0.3) * 0.66
        T.add([-s, s, s + UP * 1.02, -s + UP * 1.02], [[0, 1, 2, 3]], [(0.008, 0.256), (0.242, 0.256), (0.242, 0.494), (0.008, 0.494)], [(0.55,) * 3] * 2 + [(1.05,) * 3] * 2, [UP] * 4)
    return T


reset()
LEAF = leaf_material('foliage2.webp')
KINDS = [('broad1', broad, 3, 15.0), ('euc1', gum, 2, 25.0), ('bamboo1', bamboo, 5, 11.0), ('palm1', palm, 1, 12.0)]
obs, near = [], []
for row, (name, make, seed, H) in enumerate(KINDS):
    a, b = make(seed, H, 0).build(f'{name}_LOD0', LEAF), make(seed, H, 1).build(f'{name}_LOD1', LEAF)
    c = card(f'{name}_LOD2', row, H * 1.06, LEAF)
    for o, lim in ((a, 3600), (b, 1000), (c, 2)):
        budget(o.name, [o], lim)
    near.append(a)
    obs += [a, b, c]
bush = tea().build('tea', LEAF)
budget('tea', [bush], 60)
obs.append(bush)
if '--no-pictures' not in sys.argv:
    photograph('trees2', obs, near, [k[3] for k in KINDS])
export('south_trees.glb', obs, quant=12, uv=14)
