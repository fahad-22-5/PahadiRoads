"""Ground, rock, road and timber textures. Each tiles seamlessly."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from texkit import *

N = 1024
want = [a for a in sys.argv[sys.argv.index('--') + 1:]] if '--' in sys.argv else None
rng = np.random.default_rng(5)


def pick(cols, n, spread=0.12, weights=None):
    """Random colours from a short list, each a little different."""
    c = np.array([srgb(h) for h in cols])[rng.choice(len(cols), n, p=weights)]
    return c * (1 + rng.normal(0, spread, (n, 1))) * (1 + rng.normal(0, spread * 0.3, (n, 3)))


def floor(size, amp, beta, seed, lo, hi, mat, res=256, patch=0.5):
    """Bare earth under everything else."""
    h = fnoise(res, beta, seed, 2) * amp
    j, i = np.mgrid[-24:res + 25, -24:res + 25]
    z = h[j % res, i % res]
    t = np.clip(0.5 + patch * fnoise(res, 1.6, seed + 1)[j % res, i % res] * 0.5, 0, 1)
    k = j.shape[0]
    v = np.stack([i * size / res, j * size / res, z], -1).reshape(-1, 3)
    q = np.arange(k * k).reshape(k, k)
    f = np.stack([q[:-1, :-1], q[:-1, 1:], q[1:, 1:], q[1:, :-1]], -1).reshape(-1, 4)
    mesh('floor', v, f, lerp(srgb(lo), srgb(hi), t.reshape(-1)), mat)
    return lambda p: z[24 + (p[:, 1] / size * res).astype(int) % res, 24 + (p[:, 0] / size * res).astype(int) % res]


def where(n, size):
    return np.stack([rng.random(n) * size, rng.random(n) * size, np.zeros(n)], 1)


def grass():
    S = 2.0
    m = matte(grain=0.12, scale=120)
    z = floor(S, 0.012, 2.4, 1, 0x3a2f20, 0x5a4a30, m)
    dens = fnoise(256, 1.8, 77)
    at = lambda p: dens[(p[:, 1] / S * 256).astype(int) % 256, (p[:, 0] / S * 256).astype(int) % 256]
    # Dead thatch lies flat, then living blades stand and lean over it.
    for n, long, cols, tilt, wide, w in (
        (16000, (0.05, 0.13), [0x8a7a4a, 0x9c8a58, 0x6e6038, 0xa8986a], (0.0, 0.25), 0.016, None),
        (34000, (0.05, 0.11), [0x4a6426, 0x5c762e, 0x6d8438, 0x3c5420, 0x86924a], (0.2, 0.9), 0.026, [0.28, 0.28, 0.2, 0.16, 0.08]),
        (13000, (0.07, 0.15), [0x5f7a30, 0x74903c, 0x8c9c4c, 0xa89c5c], (0.35, 1.05), 0.021, [0.4, 0.3, 0.2, 0.1])):
        p = where(n, S)
        d = at(p)
        p = p[rng.random(n) < np.clip(0.72 + 0.3 * d, 0.2, 1)]
        n = len(p)
        p[:, 2] = z(p)
        tv, tf = blade(4, 0.42, wide, 0.6)
        t = np.repeat(np.linspace(0.62, 1.18, 5)[None], 2, 0).reshape(-1, 1)
        mesh('blades', *stamp(tv, tf, p, rng.uniform(*long, n), rng.random(n) * TAU, rng.uniform(*tilt, n), pick(cols, n, 0.16, w), t, S), m)
    # Clover and small broad leaves.
    a = np.linspace(0, TAU, 9)[:-1]
    leaf = np.concatenate([[[0, 0, 0]], np.stack([0.5 + np.cos(a) * 0.5, np.sin(a) * 0.4, 0.12 * np.abs(np.sin(a))], 1)])
    lf = np.array([[0, 1 + i, 1 + (i + 1) % 8] for i in range(8)])
    n = 700
    p = where(n, S)
    p = p[at(p) > 0.3]
    p[:, 2] = z(p) + rng.uniform(0.03, 0.06, len(p))
    c = pick([0x47702c, 0x5a8236, 0x3c6428], len(p))
    sz = rng.uniform(0.012, 0.024, len(p))
    y = rng.random(len(p)) * TAU
    for k in range(3):
        mesh('clover', *stamp(leaf, lf, p, sz, y + k * TAU / 3, np.full(len(p), 0.15), c, None, S), m)
    c, nr, h, ao, _ = shoot((S / 2, S / 2, 0), S, N, reach=0.05)
    surface('grass', c, nr, h, ao ** 0.8, 0x5c6a34)


def forest():
    S = 2.0
    m = matte(grain=0.15, scale=90)
    z = floor(S, 0.022, 2.6, 11, 0x2c2118, 0x4a3827, m)
    # Needles lie in drifts.
    tv, tf = blade(3, 0.12, 0.011)
    for n, cols, up in ((42000, [0x6e4a2a, 0x85592f, 0x55381f, 0x9a6d3e, 0x42301f], 0.004), (26000, [0x9a6d3e, 0xb08350, 0x7a5230, 0x5e4026], 0.012)):
        p = where(n, S)
        p[:, 2] = z(p) + rng.random(n) * up
        mesh('needles', *stamp(tv, tf, p, rng.uniform(0.045, 0.095, n), rng.random(n) * TAU, rng.normal(0, 0.12, n), pick(cols, n, 0.18), None, S), m)
    # Twigs, cones, a few stones, and moss coming through.
    a = np.linspace(0, TAU, 7)[:-1]
    ring = lambda x, r, b: np.stack([np.full(6, x), np.cos(a) * r, np.sin(a) * r + b], 1)
    tw = np.concatenate([ring(0, 0.022, 0), ring(0.4, 0.018, 0.05), ring(1, 0.007, 0.01)])
    tf6 = np.array([[k * 6 + i, k * 6 + (i + 1) % 6, k * 6 + 6 + (i + 1) % 6, k * 6 + 6 + i] for k in range(2) for i in range(6)])
    n = 150
    p = where(n, S)
    p[:, 2] = z(p) + 0.012
    mesh('twigs', *stamp(tw, tf6, p, rng.uniform(0.08, 0.4, n), rng.random(n) * TAU, rng.normal(0, 0.04, n), pick([0x5a4632, 0x7a6248, 0x44342a, 0x8c7a62], n), None, S), m)
    n = 26
    p = where(n, S)
    p[:, 2] = z(p) + 0.016
    for i in range(5):
        pv, pf = pebble(i + 3, 2)
        q = slice(i * 5, i * 5 + 5)
        mesh('stones', *stamp(pv, pf, p[q], rng.uniform(0.012, 0.045, 5), rng.random(5) * TAU, np.zeros(5), pick([0x84796a, 0x9a9082, 0x6c645a], 5), None, S), m)
    d = fnoise(256, 2.4, 40)
    p = where(26000, S)
    p = p[d[(p[:, 1] / S * 256).astype(int) % 256, (p[:, 0] / S * 256).astype(int) % 256] > 1.05]
    n = len(p)
    p[:, 2] = z(p) + 0.004
    mesh('moss', *stamp(*blade(2, 0.5, 0.10), p, rng.uniform(0.010, 0.024, n), rng.random(n) * TAU, rng.uniform(0.3, 1.2, n), pick([0x4c6426, 0x62782e, 0x3c5020], n), None, S), m)
    c, nr, h, ao, _ = shoot((S / 2, S / 2, 0), S, N, reach=0.045)
    surface('forest', c, nr, h, ao, 0x59442e)


def stones(name, S, base, sets, cols, tone, amp=0.012, rough=0.2, squash=0.62, reach=0.04, seed=21):
    m = matte(grain=0.16, scale=70)
    z = floor(S, amp, 2.2, seed, *base, m)
    for count, lo, hi, sink in sets:
        for i in range(6):
            n = count // 6
            u = rng.random(n)
            size = lo * (hi / lo) ** (u ** 2.2)
            p = where(n, S)
            p[:, 2] = z(p) + size * squash * sink
            pv, pf = pebble(seed + i * 3 + count % 7, 3 if hi > 0.03 else 2, rough, squash)
            s3 = np.stack([size, size * rng.uniform(0.62, 1, n), size * rng.uniform(0.7, 1.15, n)], 1)
            mesh(name, *stamp(pv, pf, p, s3, rng.random(n) * TAU, rng.normal(0, 0.16, n), pick(cols, n, 0.14), None, S), m)
    c, nr, h, ao, _ = shoot((S / 2, S / 2, 0), S, N, reach=reach)
    return c, nr, h, ao


def soil():
    c, n, h, ao = stones('soil', 2.0, (0x5e4630, 0x8a6c4c), [(9000, 0.0022, 0.006, 0.3), (2600, 0.005, 0.016, 0.25), (130, 0.015, 0.042, 0.2)],
                         [0x8c7860, 0xa0907a, 0x6e5c48, 0x7e6a52, 0xb0a492, 0x74706a], None, 0.010)
    surface('soil', c, n, h, ao, 0x80674c)


def cobble():
    c, n, h, ao = stones('cobble', 3.0, (0x6a6054, 0x8c8272), [(9000, 0.006, 0.016, 0.3), (2400, 0.016, 0.05, 0.35), (420, 0.05, 0.15, 0.3)],
                         [0xa8a49a, 0x8c8a84, 0xc4c0b6, 0x74726e, 0x9a8a78, 0xb4a48e, 0x5e6062], None, 0.02, 0.13, 0.55, 0.08, 51)
    surface('cobble', c, n, h, ao, 0x9b968b)


def asphalt():
    S = 1.2
    c, n, h, ao = stones('asphalt', S, (0x2c2c2d, 0x3c3b3a), [(30000, 0.0014, 0.0034, 0.05), (15000, 0.003, 0.0066, 0.0)],
                         [0x605f5d, 0x74716c, 0x4e4e4f, 0x868079, 0x5a5650, 0x6c6a69], None, 0.0009, 0.3, 0.5, 0.008, 81)
    surface('asphalt', c, n * np.array([0.8, 0.8, 1]), h, ao, 0x5f5d5a)


def rock():
    """Fractured schist: leaning blocks between joints, thin bedding, lichen."""
    S = 4.0
    # Long gentle warps bend the joints; a little fine noise chips their edges.
    wx = fnoise(N, 4.2, 3, 1, 12) * 0.022 + fnoise(N, 1.8, 5, 20, 200) * 0.0012
    wy = fnoise(N, 4.2, 4, 1, 12) * 0.016 + fnoise(N, 1.8, 6, 20, 200) * 0.0012
    h = fnoise(N, 3.0, 9, 1, 30) * 0.05
    tone = np.zeros((N, N))
    crack = np.zeros((N, N))
    for nx, ny, amp, lean, gap, sd in ((3, 7, 0.12, 0.085, 0.030, 31), (7, 17, 0.055, 0.055, 0.030, 32), (17, 43, 0.020, 0.030, 0.035, 33), (48, 110, 0.006, 0.010, 0.05, 34)):
        f1, g, cid, ox, oy = worley(N, nx, ny, sd, wx, wy)
        r = np.random.default_rng(sd + 100)
        a, b, c = (r.normal(0, 1, nx * ny)[cid] for _ in range(3))
        # Each block is a flat face tipped its own way.
        h += amp * 0.5 * a + lean * (b * ox + 1.3 * c * oy)
        open_ = step(-0.6, 1.2, fnoise(N, 2.4, sd + 200, 1, 20))
        k = (1 - step(0, gap, g)) * open_
        crack = np.maximum(crack, k * (1 if nx < 10 else 0.55 if nx < 20 else 0.2))
        h -= k * amp * 0.35
        tone += a * (0.45 if nx < 20 else 0.2)
    y = np.arange(N) / N
    at = (np.mgrid[0:N, 0:N][0] / N + wy) % 1
    bed = np.interp(at, np.append(y, 1), np.append(b1 := fnoise(N, 1.5, 14, 5, 70)[:, 0], b1[0]))
    h += bed * 0.004 + fnoise(N, 1.7, 15, 16) * 0.0030
    h = blur(h, 0.6)
    n = relief(h, S)
    ao = hollow(h, S, (0.012, 0.05, 0.15), 0.62) * (1 - 0.5 * crack)
    c = lerp(srgb(0x77726c), srgb(0xa39c92), np.clip(0.5 + 0.24 * tone + 0.12 * bed + 0.16 * fnoise(N, 1.4, 16), 0, 1))
    c = lerp(c, srgb(0x8c6e50), 0.55 * step(0.6, 2.0, fnoise(N, 2.2, 17) + 0.5 * crack))
    f1, g, cid, _, _ = worley(N, 34, 34, 41, fnoise(N, 2.2, 21, 6, 90) * 0.004, fnoise(N, 2.2, 22, 6, 90) * 0.004)
    some = np.random.default_rng(6).random(34 * 34)[cid]
    spot = step(0.42, 0.26, f1 + 0.07 * fnoise(N, 1.2, 18)) * (some > 0.80) * step(-0.2, 0.8, fnoise(N, 2.4, 19))
    c = lerp(c, np.where((some > 0.93)[..., None], srgb(0xb8a04c), srgb(0xbcbcae)), spot * 0.65)
    c = lerp(c, srgb(0x3c3a34), 0.55 * crack)
    surface('rock', c, n, h, ao, 0x857f77)


def wood():
    """Weathered timber, grain along x."""
    S = 1.0
    wob = fnoise(N, 3.0, 61, 1, 8) * 0.012
    y = (np.mgrid[0:N, 0:N][0] / N + wob) % 1
    ys = np.append(np.arange(N) / N, 1)
    rings = lambda sd, lo, b: np.interp(y, ys, np.append(r := fnoise(N, b, sd, lo)[:, 0], r[0]))
    g = rings(62, 14, 1.2) * 0.6 + fnoise(N, 1.4, 63, 6, stretch=(1, 0.05)) * 0
    fine = fnoise(N, 0.9, 64, 20, stretch=(22, 1))
    slow = fnoise(N, 2.0, 65, 1, stretch=(9, 1))
    split = step(1.9, 2.6, fnoise(N, 1.5, 66, 2, stretch=(26, 1)))
    h = g * 0.0007 + fine * 0.0005 - split * 0.003
    c = lerp(srgb(0x5e4a3a), srgb(0xb49a7c), np.clip(0.5 + 0.2 * g + 0.13 * fine + 0.18 * slow, 0, 1))
    c = lerp(c, srgb(0x2c211a), split * 0.85)
    surface('wood', c, relief(h, S), h, hollow(h, S, (0.004, 0.02), 1.0), 0x8c7258)


def bark():
    """Furrowed cedar bark, trunk along y."""
    S = 1.0
    wx = fnoise(N, 2.6, 71, 1, 30) * 0.016
    wy = fnoise(N, 2.6, 72, 1, 30) * 0.03
    f1, g, cid, ox, oy = worley(N, 13, 4, 73, wx, wy)
    f1b, gb, cidb, _, _ = worley(N, 34, 15, 74, wx, wy)
    r = np.random.default_rng(75).normal(0, 1, 60)[cid]
    plate = step(0.02, 0.30, g)
    h = plate * 0.020 + r * 0.003 * plate + step(0.02, 0.24, gb) * 0.005 * plate + fnoise(N, 1.6, 76, 8, stretch=(1, 0.3)) * 0.0011
    h = blur(h, 0.8)
    c = lerp(srgb(0x3a2c22), srgb(0x85735f), np.clip(plate * 0.72 + 0.10 * r + 0.10 * fnoise(N, 1.3, 77), 0, 1))
    c = lerp(c, srgb(0x9a9a88), 0.4 * step(0.9, 2.2, fnoise(N, 2.1, 78)) * plate)
    surface('bark', c, relief(h, S), h, hollow(h, S, (0.006, 0.02), 0.8), 0x67574a)


def plaster():
    """Limewash over mud plaster: trowel sweeps, stains and hairline cracks."""
    S = 2.0
    wx, wy = fnoise(N, 2.4, 91, 1, 50) * 0.02, fnoise(N, 2.4, 92, 1, 50) * 0.02
    f1, g, *_ = worley(N, 5, 5, 93, wx, wy)
    some = step(0.2, 1.0, fnoise(N, 2.6, 94))
    line = (1 - step(0.0, 0.012, g)) * some
    h = fnoise(N, 2.5, 95, 2, 90) * 0.0028 + fnoise(N, 1.2, 96, 40) * 0.0004 - line * 0.0025
    c = lerp(srgb(0xb4aa98), srgb(0xe2dccd), np.clip(0.62 + 0.2 * fnoise(N, 2.2, 97) + 0.05 * fnoise(N, 1, 98, 30), 0, 1))
    c = lerp(c, srgb(0x8c7a62), 0.45 * step(1.0, 2.4, fnoise(N, 2.4, 99, stretch=(1, 0.35))) + 0.5 * line)
    surface('plaster', c, relief(h, S), h, hollow(h, S, (0.006, 0.03), 0.8), 0xcfc7b6)


reset()
for f in (grass, forest, soil, rock, cobble, asphalt, wood, bark, plaster):
    if want and f.__name__ not in want:
        continue
    clear()
    f()
