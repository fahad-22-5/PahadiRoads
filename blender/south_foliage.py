"""The second leaf sheet: forest, bamboo, palm and tea for the wetter hills, made the same way as foliage.py.

  row 0 (top)  broadleaf spray x2, eucalyptus spray x2
  row 1        bamboo spray x2, palm frond x2
  row 2        tea bush from the side, tall jungle grass, big-leaved undergrowth, tree fern
  row 3        marigolds, hydrangeas, tea from above (no gaps), broad weeds
"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import foliage
from foliage import *


def blades(points, dirs, length, width, cols, weights=None, sag=0.25, bend=0.0, segs=4, spread=0.0):
    """Long leaves that start at points and run along dirs, widest a third of the way out."""
    n = len(points)
    d = dirs + rng.normal(0, spread, dirs.shape) * [1, 1, 0.5]
    d = d / np.linalg.norm(d, axis=1, keepdims=True)
    L = (length * rng.uniform(0.72, 1.15, n))[:, None]
    w = np.cross(d, [0, 0, 1])
    w /= np.maximum(np.linalg.norm(w, axis=1, keepdims=True), 0.25)
    side = rng.choice([-1, 1], n)[:, None]
    rows = []
    for k in np.linspace(0, 1, segs + 1):
        c = points + d * L * k + np.array([0, -1, 0]) * L * sag * k * k + w * side * L * bend * k * k
        hw = width * (math.sin(math.pi * min(1, 0.06 + 0.94 * k) ** 0.62) + 0.03)
        rows += [c - w * hw, c + w * hw + np.array([0, 0, width * 0.5])]
    v = np.stack(rows, 1)
    m = v.shape[1]
    f = np.array([[2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2] for i in range(segs)])
    f = (f[None] + (np.arange(n) * m)[:, None, None]).reshape(-1, 4)
    shade = np.repeat(np.linspace(0.78, 1.15, segs + 1), 2) * np.tile([0.9, 1.08], segs + 1)
    c = np.repeat(pick(cols, n, 0.13, weights)[:, None], m, 1) * shade[None, :, None]
    return v.reshape(-1, 3), f, c.reshape(-1, 3)


def broad(cols, size, H=0.97, twigs=17, per=30, wide=0.5):
    """Evergreen forest: overlapping pointed leaves in rosettes at the end of every twig."""
    parts = spray(cols, None, size, H, twigs, per, 0x5b4c3c, wide)
    k = 200
    a = rng.uniform(0, TAU, k)
    r = np.sqrt(rng.random(k))
    p = np.stack([np.cos(a) * r * 0.40, 0.52 + np.sin(a) * r * 0.36, rng.uniform(-0.12, 0.10, k)], 1)
    d = np.stack([np.cos(a) * 0.8 + rng.normal(0, 0.4, k), np.sin(a) * 0.7 + 0.25, rng.normal(0, 0.2, k)], 1)
    parts.append(blades(p, d, size * 1.5, size * 0.26, cols, None, 0.25))
    return parts


def gum():
    """Eucalyptus: sickle leaves hanging straight down from drooping twigs."""
    G = [0x7d8f6a, 0x93a27c, 0x68795a, 0xa9b08c, 0x8b8a5c]
    parts = [tube((0, 0, 0), (0.02, 0.88, 0), 0.008, 0.002, 0x9a7f66)]
    pts = []
    for i in range(15):
        f = (i + 0.5) / 15
        s = 1 if i % 2 else -1
        y = 0.20 + 0.68 * f
        L = 0.46 * math.sin(math.pi * (0.24 + 0.58 * f)) * rng.uniform(0.75, 1.05)
        e = (s * L, y + L * 0.32, rng.uniform(-0.08, 0.08))
        parts.append(tube((0, y, 0), e, 0.0035, 0.001, 0x9a7f66, -0.02, 4, 4))
        p, *_ = along((s * 0.03, y, 0), e, 22, -0.02)
        pts.append(p)
    p = np.concatenate(pts)
    d = np.stack([rng.normal(0, 0.34, len(p)), np.full(len(p), -1.0), rng.normal(0, 0.2, len(p))], 1)
    parts.append(blades(p, d, 0.185, 0.0125, G, [0.3, 0.25, 0.2, 0.15, 0.1], 0.0, 0.16))
    return parts


def bamboo():
    G = [0x7f9a45, 0x94ab54, 0x66823a, 0xb1b565, 0x567034]
    parts = []
    for j in range(5):
        x = (j - 2) * 0.09
        e = (x * 3.4 + rng.normal(0, 0.03), 0.93 - abs(j - 2) * 0.10, rng.uniform(-0.05, 0.05))
        parts.append(tube((x * 0.3, 0, 0), e, 0.005, 0.001, 0x9aa05a, 0.03, 5, 6))
        p, d, t = along((x * 0.3, 0.10, 0), e, 42, 0.03)
        s = rng.choice([-1, 1], len(p))
        q = np.stack([d[:, 0] * 0.6 + s * 0.42, d[:, 1] * 0.45 + 0.02, rng.normal(0, 0.1, len(p))], 1)
        parts.append(blades(p, q, 0.215, 0.0135, G, None, 0.42, 0.04, spread=0.16))
    return parts


def frond(H=0.99):
    """Areca frond: one arching rib, close-set drooping leaflets."""
    G = [0x5f8038, 0x75944a, 0x4c6a2e, 0x8ea357]
    parts = [tube((0, 0, 0), (0, H, 0), 0.011, 0.002, 0x93a058, 0, 6, 8)]
    k = 62
    for s in (-1, 1):
        t = np.linspace(0.10, 0.99, k) + rng.normal(0, 0.003, k)
        reach = 0.47 * np.sin(np.pi * np.clip(0.16 + t * 0.80, 0, 1)) ** 0.75 + 0.03
        p = np.stack([np.zeros(k), t * H, np.zeros(k)], 1)
        d = np.stack([np.full(k, s * 1.0), 0.42 + 0.75 * t ** 2, rng.normal(0, 0.06, k)], 1)
        d /= np.linalg.norm(d, axis=1, keepdims=True)
        for q in range(k):
            parts.append(blades(p[q:q + 1], d[q:q + 1], reach[q], 0.0125, G, None, 0.20, 0.0, 5, 0.04))
    return parts


TEA = [0x53762c, 0x648a36, 0x436224, 0x7da045]
NEW = [0x9cba4c, 0xaec85c, 0x86aa40]


def tea_side():
    """A plucked bush: woody legs, dark skirt, flat top of new shoots."""
    parts = []
    for i in range(16):
        x = rng.uniform(-0.18, 0.18)
        parts.append(tube((x * 0.4, 0, 0), (x * 2.2, rng.uniform(0.3, 0.5), rng.uniform(-0.1, 0.1)), 0.009, 0.004, 0x6d5a48, seg=5))
    n = 1500
    x = rng.uniform(-1, 1, n)
    top = 0.80 - 0.10 * np.abs(x) ** 3 + 0.03 * np.sin(x * 9)
    low = 0.16 + 0.20 * np.abs(x) ** 2
    y = low + (top - low) * rng.random(n) ** 0.8
    p = np.stack([x * 0.46 * (0.80 + 0.2 * np.sin(np.clip((y - 0.1) / 0.75, 0, 1) * np.pi * 0.62)), y - 0.05, rng.uniform(-0.16, 0.12, n)], 1)
    lf = leaves(p, 0.078, TEA, [0.35, 0.3, 0.2, 0.15], 1.25)
    shade = np.repeat(0.55 + 0.55 * np.clip((y - 0.15) / 0.6, 0, 1), 6)
    parts.append((lf[0], lf[1], lf[2] * shade[:, None]))
    m = 260
    x = rng.uniform(-0.44, 0.44, m)
    p = np.stack([x, 0.755 - 0.10 * np.abs(x / 0.46) ** 3 + rng.normal(0, 0.02, m), rng.uniform(-0.1, 0.18, m)], 1)
    d = np.stack([rng.normal(0, 0.45, m), np.ones(m), rng.normal(0, 0.2, m)], 1)
    parts.append(blades(p, d, 0.10, 0.012, NEW, None, 0.05))
    return parts


def tea_top():
    """Looking straight down on the plucking table. Leaves reach past every edge."""
    parts = []
    ground = (np.array([[-0.7, -0.2, -0.3], [0.7, -0.2, -0.3], [0.7, 1.2, -0.3], [-0.7, 1.2, -0.3]]), np.array([[0, 1, 2, 3]]), np.tile(srgb(0x2c3d18), (4, 1)))
    parts.append(ground)
    for z, n, cols, size, k in ((-0.18, 1700, TEA, 0.085, 0.62), (-0.05, 1500, TEA, 0.075, 1.0)):
        p = np.stack([rng.uniform(-0.62, 0.62, n), rng.uniform(-0.12, 1.12, n), z + rng.uniform(0, 0.08, n)], 1)
        v, f, c = leaves(p, size, cols, None, 1.25)
        parts.append((v, f, c * k))
    n = 640
    p = np.stack([rng.uniform(-0.6, 0.6, n), rng.uniform(-0.1, 1.1, n), rng.uniform(0.06, 0.12, n)], 1)
    for turn in (0, 2.2, 4.3):
        a = rng.uniform(0, TAU, n) + turn
        parts.append(blades(p, np.stack([np.cos(a), np.sin(a), np.full(n, 0.15)], 1), 0.05, 0.0085, NEW, None, 0.0))
    return parts


def undergrowth():
    """Taro and wild banana: a few very large leaves."""
    G = [0x4f7a33, 0x639040, 0x3f6529, 0x7da24c]
    parts = []
    for i in range(11):
        a = (i - 5) / 5 * 1.15 + rng.normal(0, 0.08)
        L = rng.uniform(0.55, 0.85) * (1 - 0.18 * abs(a))
        base = np.array([[rng.normal(0, 0.03), 0, i * 0.012]])
        e = base[0] + [math.sin(a) * L * 0.55, math.cos(a) * L * 0.62, 0]
        parts.append(tube(base[0], e, 0.008, 0.005, 0x7d9550, 0.0, 5, 5))
        parts.append(blades(np.array([e]), np.array([[math.sin(a * 1.3), math.cos(a * 1.3) * 0.7 + 0.1, 0.0]]), L * 0.66, 0.085, G, None, 0.35, 0.0, 10))
        parts.append(tube(e, e + np.array([math.sin(a * 1.3), math.cos(a * 1.3) * 0.7, 0.05]) * L * 0.45, 0.003, 0.001, 0xa9bd74, 0.02, 4, 4))
    return parts


def tree_fern():
    foliage.rng = rng
    parts = fern()
    return [(v * [1.04, 1.02, 1], f, c * np.array([0.82, 1.02, 0.86])) for v, f, c in parts]


JUNGLE = [0x5a7c30, 0x6f9340, 0x466526, 0x8ba650]
SHEET2 = [
    [lambda: broad([0x47662c, 0x5b7c38, 0x38532a, 0x71904a], 0.092), lambda: broad([0x4d6b30, 0x668541, 0x3b562b, 0x8a9a50], 0.080, 0.95, 18, 32), gum, gum],
    [bamboo, bamboo, frond, frond],
    [tea_side, lambda: grass(JUNGLE, None, 210, 0.98, 0.42, 0.0095, heads=3), undergrowth, tree_fern],
    [lambda: flowers([0xf09a1c, 0xf6b52c, 0xe8801a], 0xb8641a, 17, 0.62, 0.046), lambda: flowers([0x7f8fd6, 0x9aa6e2, 0xb08fd0], 0xe8e6f0, 34, 0.72, 0.040),
     tea_top, lambda: spray(JUNGLE, None, 0.135, 0.66, 13, 18, 0x6d7a3c, 0.5)],
]
main(SHEET2, 'foliage2')
