"""Leaf, needle and grass cut-outs, modelled needle by needle and photographed onto one sheet.
kasol_trees.py hangs them on branches; the game stands the grass along the road.

The sheet is 4 x 4 cells. Each cell is a picture with its foot at the bottom centre:
  row 0 (top)  deodar bough x2, pine bough x2
  row 1        birch spray x2, shrub spray, fern
  row 2        meadow grass x3, dry grass
  row 3        flowers x2, deodar tip, low weeds
"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from texkit import *
from foliage_tools import bleed

CELL = 512
rng = np.random.default_rng(3)


def pick(cols, n, spread=0.12, weights=None):
    c = np.array([srgb(h) for h in cols])[rng.choice(len(cols), n, p=weights)]
    return c * (1 + rng.normal(0, spread, (n, 1))) * (1 + rng.normal(0, spread * 0.3, (n, 3)))


def tube(a, b, ra, rb, col, bend=0.0, seg=6, n=5):
    """A round twig from a to b, sagging by bend."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    t = np.linspace(0, 1, n)[:, None]
    p = a + (b - a) * t + np.array([0, -1, 0]) * bend * (4 * t * (1 - t))
    d = (b - a) / max(np.linalg.norm(b - a), 1e-6)
    u = np.cross(d, [0, 0, 1])
    u = u / np.linalg.norm(u) if np.linalg.norm(u) > 0.1 else np.array([1.0, 0, 0])
    w = np.cross(d, u)
    ang = np.arange(seg) / seg * TAU
    r = (ra + (rb - ra) * t)[:, None]
    v = p[:, None] + (np.cos(ang)[None, :, None] * u + np.sin(ang)[None, :, None] * w) * r
    q = np.arange(n * seg).reshape(n, seg)
    f = np.stack([q[:-1], np.roll(q, -1, 1)[:-1], np.roll(q, -1, 1)[1:], q[1:]], -1).reshape(-1, 4)
    c = np.tile(srgb(col) if isinstance(col, int) else col, (n * seg, 1)) * (1 + rng.normal(0, 0.1, (n * seg, 1)))
    return v.reshape(-1, 3), f, c


def needles(points, dirs, length, width, spread, cols, weights=None, up=0.0, segs=2):
    """Needles springing from points: each leaves at angle spread from its twig, all the way round."""
    n = len(points)
    dirs = dirs / np.linalg.norm(dirs, axis=1, keepdims=True)
    side = np.cross(dirs, rng.normal(0, 1, (n, 3)))
    side /= np.linalg.norm(side, axis=1, keepdims=True)
    a = rng.normal(spread, spread * 0.25, n)[:, None]
    d = dirs * np.cos(a) + side * np.sin(a) + np.array([0, up, 0])
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    L = (length * rng.uniform(0.7, 1.15, n))[:, None]
    # Flat to the camera, or most would vanish edge-on.
    w = np.cross(d, [0, 0, 1])
    w /= np.maximum(np.linalg.norm(w, axis=1, keepdims=True), 0.2)
    t = np.linspace(0, 1, segs + 1)
    rows = []
    for k in t:
        c = points + d * L * k + np.array([0, -1, 0]) * L * 0.10 * k * k
        hw = width * (1 - 0.75 * k ** 2)
        rows += [c - w * hw, c + w * hw + np.array([0, 0, width * 0.7])]
    v = np.stack(rows, 1)
    m = v.shape[1]
    f = np.array([[2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2] for i in range(segs)])
    f = (f[None] + (np.arange(n) * m)[:, None, None]).reshape(-1, 4)
    c = np.repeat(pick(cols, n, 0.13, weights)[:, None], m, 1) * np.repeat(np.linspace(0.75, 1.2, segs + 1), 2)[None, :, None]
    return v.reshape(-1, 3), f, c.reshape(-1, 3)


def along(a, b, n, bend=0.0):
    t = np.sort(rng.random(n))[:, None]
    a, b = np.asarray(a, float), np.asarray(b, float)
    p = a + (b - a) * t + np.array([0, -1, 0]) * bend * 4 * t * (1 - t)
    d = (b - a) + np.array([0, -1, 0]) * bend * 4 * (1 - 2 * t)
    return p, d, t[:, 0]


def deodar_bough(H=1.0, W=0.98, tip=False):
    """Seen from above: a stem with alternating side twigs, all thick with short blue-green needles."""
    G = [0x4a6650, 0x5b7a5c, 0x3b5644, 0x71906c, 0x86a07a]
    parts = [tube((0, 0, 0), (0, H * 0.93, 0), 0.008, 0.002, 0x5c5040)]
    twigs = [((0, 0.02, 0), (0, H * 0.94, 0), 1.0)]
    n = 24 if not tip else 14
    for i in range(n):
        f = (i + 0.5 + rng.uniform(-0.3, 0.3)) / n
        s = 1 if i % 2 else -1
        y = H * (0.03 + 0.86 * f)
        reach = W * 0.5 * (min(1, 0.45 + f * 2.2) * (1 - f) ** 0.62 + 0.05) * rng.uniform(0.82, 1.06)
        a = math.radians(rng.uniform(48, 66) - 14 * f)
        e = (s * math.sin(a) * reach, y + math.cos(a) * reach, rng.uniform(-0.03, 0.03))
        parts.append(tube((0, y, 0), e, 0.0035, 0.0012, 0x5c5040))
        twigs.append(((0, y, 0), e, reach))
        for k in range(int(reach / 0.07)):
            g = (k + 0.8) / (reach / 0.07 + 0.6)
            b = np.array([0, y, 0]) + (np.array(e) - np.array([0, y, 0])) * g
            s2 = 1 if k % 2 else -1
            a2 = a * s + s2 * math.radians(48)
            r2 = 0.105 * (1 - 0.45 * g) * rng.uniform(0.7, 1.2)
            e2 = b + np.array([math.sin(a2) * r2, math.cos(a2) * r2, rng.uniform(-0.02, 0.02)])
            twigs.append((b, e2, r2))
            parts.append(tube(b, e2, 0.0016, 0.0008, 0x5c5444, seg=4, n=2))
    for a, b, r in twigs:
        p, d, t = along(a, b, max(12, int(np.linalg.norm(np.subtract(b, a)) * 980)))
        parts.append(needles(p, d, 0.047, 0.0018, 0.85, G, [0.25, 0.3, 0.2, 0.17, 0.08]))
    return parts


def pine_bough(H=1.0):
    """Blue pine: long soft needles in brushes at the ends of bare twigs."""
    G = [0x4f6d4c, 0x64825a, 0x7f9a6c, 0x3f5a40, 0x93a878]
    parts = [tube((0, 0, 0), (0.02, H * 0.72, 0), 0.013, 0.005, 0x7a5a42)]
    ends = [((0.0, H * 0.45, 0), (0.02, H * 0.80, 0))]
    for i in range(11):
        f = (i + 0.4) / 11
        s = 1 if i % 2 else -1
        y = H * (0.12 + 0.56 * f)
        a = math.radians(rng.uniform(38, 62))
        L = rng.uniform(0.20, 0.32) * (1.05 - 0.45 * f)
        e = (s * math.sin(a) * L, y + math.cos(a) * L, rng.uniform(-0.05, 0.05))
        parts.append(tube((0, y, 0), e, 0.006, 0.003, 0x7a5a42))
        ends.append((np.array([0, y, 0]) + (np.array(e) - np.array([0, y, 0])) * 0.35, e))
    for a, b in ends:
        p, d, t = along(a, b, 330)
        parts.append(needles(p, d, 0.155, 0.0014, 0.62, G, [0.25, 0.3, 0.2, 0.15, 0.1], up=0.05, segs=3))
    return parts


def leaves(points, size, cols, weights=None, long=1.0, tilt=0.6):
    """Small pointed leaves facing roughly the camera."""
    n = len(points)
    a = np.array([0, 0.25, 0.6, 1, 0.6, 0.25]) - 0
    w = np.array([0, 0.30, 0.27, 0, -0.27, -0.30]) / long
    t = np.stack([w, a, 0.10 * np.abs(w)], 1)
    ang = rng.normal(0, 1.1, n) + np.where(points[:, 0] > 0, -0.9, 0.9)
    s = size * rng.uniform(0.65, 1.2, n)
    tip, roll = rng.normal(0, tilt, n), rng.normal(0, tilt, n)
    p = t[None] * s[:, None, None]
    p = np.stack([p[..., 0] * np.cos(roll)[:, None], p[..., 1] * np.cos(tip)[:, None], p[..., 1] * np.sin(tip)[:, None] + p[..., 0] * np.sin(roll)[:, None] + p[..., 2]], -1)
    c, q = np.cos(ang)[:, None], np.sin(ang)[:, None]
    p = np.stack([p[..., 0] * c - p[..., 1] * q, p[..., 0] * q + p[..., 1] * c, p[..., 2]], -1) + points[:, None]
    f = (np.array([[0, 1, 2, 3], [0, 3, 4, 5]])[None] + (np.arange(n) * 6)[:, None, None]).reshape(-1, 4)
    col = np.repeat(pick(cols, n, 0.15, weights)[:, None], 6, 1) * np.array([0.85, 0.95, 1.05, 1.1, 1.0, 0.9])[None, :, None]
    return p.reshape(-1, 3), f, col.reshape(-1, 3)


def spray(cols, weights, size, H=0.98, twigs=15, per=30, wood=0x6d5c4c, wide=0.48):
    """A leafy shoot: birch, willow or scrub."""
    parts = [tube((0, 0, 0), (0.03, H * 0.8, 0), 0.008, 0.002, wood)]
    pts = []
    for i in range(twigs):
        f = (i + 0.5) / twigs
        s = 1 if i % 2 else -1
        y = H * (0.10 + 0.70 * f)
        L = wide * (math.sin(math.pi * (0.22 + 0.62 * f))) * rng.uniform(0.75, 1.05)
        a = math.radians(rng.uniform(30, 68))
        e = (s * math.sin(a) * L, min(H * 0.95, y + math.cos(a) * L), rng.uniform(-0.1, 0.1))
        parts.append(tube((0, y, 0), e, 0.003, 0.001, wood, 0.012, 4, 4))
        p, *_ = along((s * 0.02, y, 0), e, per, 0.012)
        pts.append(p + rng.normal(0, 0.026, (per, 3)))
    p, *_ = along((0, H * 0.3, 0), (0.03, H * 0.86, 0), per)
    pts.append(p + rng.normal(0, 0.03, (per, 3)))
    parts.append(leaves(np.concatenate(pts), size, cols, weights))
    return parts


def fern():
    G = [0x56732f, 0x6d8a3c, 0x466427, 0x8a9a4c]
    parts = []
    for i in range(9):
        a = (i - 4) / 4 * 1.05 + rng.normal(0, 0.06)
        L = rng.uniform(0.72, 0.95) * (1 - 0.22 * abs(a))
        k = 30
        t = np.linspace(0.02, 1, k)
        x = np.sin(a) * L * t * (1 + 0.25 * t)
        y = np.cos(a) * L * (t - 0.30 * abs(a) * t * t)
        z = np.full(k, i * 0.006)
        for u in range(k - 1):
            parts.append(tube((x[u], y[u], z[u]), (x[u + 1], y[u + 1], z[u + 1]), 0.003, 0.003, 0x6d7a3c, seg=4, n=2))
        d = np.stack([np.gradient(x), np.gradient(y), np.zeros(k)], 1)
        d /= np.linalg.norm(d, axis=1, keepdims=True)
        for s in (-1, 1):
            q = np.stack([d[:, 1] * s, -d[:, 0] * s, np.zeros(k)], 1) * 0.92 + d * 0.38
            r = 0.13 * np.sin(np.pi * np.clip(t * 0.9 + 0.12, 0, 1)) ** 0.8 + 0.008
            base = np.stack([x, y, z], 1)
            n = np.stack([-q[:, 1], q[:, 0], np.zeros(k)], 1)
            v = np.stack([base, base + q * (r * 0.45)[:, None] + n * 0.011, base + q * r[:, None], base + q * (r * 0.45)[:, None] - n * 0.011], 1).reshape(-1, 3)
            f = np.arange(k * 4).reshape(k, 4)
            parts.append((v, f, np.repeat(pick(G, k, 0.1), 4, 0)))
    return parts


def grass(cols, weights, n, tall, lean=0.34, wide=0.0062, heads=0, foot=0.40):
    """A tuft from the side."""
    parts = []
    segs = 7
    x0 = rng.normal(0, foot * 0.45, n).clip(-foot, foot)
    L = tall * rng.uniform(0.45, 1.0, n) * (1 - 0.35 * (np.abs(x0) / foot) ** 2)
    a = rng.normal(0, lean, n) + x0 * 0.5
    curl = rng.normal(0, 0.55, n) + np.sign(a) * 0.35
    z = rng.uniform(-0.12, 0.12, n)
    rows = []
    x, y = x0.copy(), np.full(n, -0.02)
    ang = a * 0.35
    for k in range(segs + 1):
        t = k / segs
        w = wide * (1 - t ** 1.8) * rng.uniform(0.9, 1.1, n) + 0.0004
        nx, ny = np.cos(ang), -np.sin(ang)
        rows += [np.stack([x - nx * w, y - ny * w, z], 1), np.stack([x + nx * w, y + ny * w, z + w * 0.8], 1)]
        x = x + np.sin(ang) * L / segs
        y = y + np.cos(ang) * L / segs
        ang = ang + (a * 0.65 + curl) / segs
    v = np.stack(rows, 1)
    m = v.shape[1]
    f = (np.array([[2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2] for i in range(segs)])[None] + (np.arange(n) * m)[:, None, None]).reshape(-1, 4)
    c = np.repeat(pick(cols, n, 0.15, weights)[:, None], m, 1) * np.repeat(np.linspace(0.42, 1.18, segs + 1), 2)[None, :, None]
    parts.append((v.reshape(-1, 3), f, c.reshape(-1, 3)))
    for i in range(heads):
        X = rng.uniform(-foot, foot) * 0.8
        h = tall * rng.uniform(0.85, 1.1)
        t = X + rng.normal(0, 0.12)
        parts.append(tube((X, 0, 0), (t, h, 0.05), 0.0016, 0.001, 0xb09a62, seg=4))
        p, d, _ = along((t * 0.86 + X * 0.14, h * 0.86, 0.05), (t, h, 0.05), 40)
        parts.append(needles(p, d, 0.022, 0.0018, 0.5, [0xc4ae78, 0xa8905c, 0xd0be8c]))
    return parts


def flowers(petals, eye, n, tall, r):
    G = [0x4f6c2e, 0x678238, 0x7d9248]
    parts = grass(G, None, 130, tall * 0.72, 0.5, 0.0055)
    p = np.stack([rng.uniform(-0.32, 0.32, 260), rng.uniform(0.02, tall * 0.5, 260), rng.uniform(-0.1, 0.1, 260)], 1)
    parts.append(leaves(p, 0.075, G))
    for i in range(n):
        x = rng.uniform(-0.36, 0.36)
        c = np.array([x + rng.normal(0, 0.03), tall * rng.uniform(0.55, 1.0), 0.13 + i * 0.002])
        parts.append(tube((x * 0.8, 0, 0.05), c, 0.0022, 0.0014, 0x5e7434, seg=4))
        k = 7
        ang = np.arange(k) / k * TAU + rng.random() * 3
        sq = rng.uniform(0.45, 1)
        out = np.stack([np.cos(ang), np.sin(ang) * sq, np.full(k, 0.2)], 1) * r * rng.uniform(0.8, 1.15)
        nn = np.stack([-np.sin(ang), np.cos(ang) * sq, np.zeros(k)], 1) * r * 0.40
        v = np.stack([np.tile(c, (k, 1)), c + out * 0.6 + nn, c + out, c + out * 0.6 - nn], 1).reshape(-1, 3)
        parts.append((v, np.arange(k * 4).reshape(k, 4), np.repeat(pick(petals, 1, 0.06), k * 4, 0) * np.tile([0.75, 1, 1.12, 0.95], k)[:, None]))
        e = np.arange(8) / 8 * TAU
        v = np.concatenate([[c + [0, 0, 0.012]], c + np.stack([np.cos(e), np.sin(e) * sq, np.full(8, 0.55)], 1) * r * 0.24])
        f = np.array([[0, 1 + q, 1 + (q + 1) % 8, 1 + (q + 1) % 8] for q in range(8)])
        parts.append((v, f[:, [0, 1, 2, 2]], np.tile(srgb(eye), (9, 1))))
    return parts


BIRCH = [0x7c8f3c, 0x92a14a, 0x667c32, 0xb4aa50, 0xc9b358]
MEADOW = [0x56702c, 0x6c853a, 0x84984a, 0x48602a, 0xa29a58]
DRY = [0xb09c62, 0x9c8a54, 0xc4b27c, 0x86854a]
SHEET = [
    [lambda: deodar_bough(0.99, 0.98), lambda: deodar_bough(0.97, 0.9), pine_bough, pine_bough],
    [lambda: spray(BIRCH, [0.3, 0.3, 0.18, 0.14, 0.08], 0.062), lambda: spray(BIRCH, [0.25, 0.25, 0.15, 0.2, 0.15], 0.058),
     lambda: spray([0x55702f, 0x6b843a, 0x435a28, 0x889448], None, 0.075, 0.95, 17, 26), fern],
    [lambda: grass(MEADOW, [0.3, 0.3, 0.2, 0.1, 0.1], 260, 0.74), lambda: grass(MEADOW, [0.22, 0.28, 0.24, 0.1, 0.16], 230, 0.9, 0.4, heads=5),
     lambda: grass(MEADOW, [0.35, 0.3, 0.15, 0.15, 0.05], 300, 0.55, 0.5), lambda: grass(DRY, None, 210, 0.92, 0.36, 0.0045, heads=12)],
    [lambda: flowers([0xc95a8c, 0xb0508e, 0xd884a8], 0xe4c050, 15, 0.86, 0.052), lambda: flowers([0xe9e2d2, 0xf2ecdc, 0xdcd4e4], 0xdca42c, 19, 0.74, 0.044),
     lambda: deodar_bough(0.98, 0.62, True), lambda: spray([0x5d7632, 0x74893e, 0x4b6229], None, 0.12, 0.62, 12, 16, 0x6d7a3c, 0.5)],
]


def main(SHEET=SHEET, name='foliage'):
    reset()
    colour = np.zeros((CELL * 4, CELL * 4, 4))
    seen = np.zeros((CELL * 4, CELL * 4, 3))
    for r, row in enumerate(SHEET):
        for c, make in enumerate(row):
            clear()
            m = matte()
            mesh('leafage', *join(*make()), m)
            col, n, h, ao, a = shoot((0, 0.5, 0), 1.0, CELL, reach=0.09, samples=(32, 8, 48), clear=True)
            # A clear margin stops neighbours bleeding in at a distance.
            edge = np.minimum(np.arange(CELL), np.arange(CELL)[::-1])
            keep = step(3, 9, edge)
            a = a * keep[None, :] * step(3, 9, np.arange(CELL)[::-1])[:, None]
            col = bleed(col * (0.35 + 0.65 * ao)[..., None], a)
            y, x = (3 - r) * CELL, c * CELL
            colour[y:y + CELL, x:x + CELL] = np.concatenate([encode(col), a[..., None]], -1)
            k = (0.5 + 0.7 * np.clip(n[..., 2:], 0, 1)) * col * 1.6
            seen[y:y + CELL, x:x + CELL] = encode(k * a[..., None] + srgb(0x9fb4c4) * (1 - a[..., None]))
            print(f'KIT cell {r}{c}: covers {a.mean() * 100:.0f}%')
    save(f'{name}.webp', colour, 84)
    save(f'{name}.png', seen, folder=os.path.join(ROOT, 'blender', 'previews', 'surfaces'))


if __name__ == '__main__':
    main()
