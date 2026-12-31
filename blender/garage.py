"""The garage: a roadside mechanic's shed. Seen from the front, so x runs left to
right on screen, y up, and z towards the viewer. The turntable top is y = 0."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from helpers import *

reset()
MAROON, MUSTARD, TEAL, CREAM, INK = 0x7a2320, 0xe0a02c, 0x14595c, 0xf3e4c3, 0x2b1a16
WOOD, DARKWOOD, STEEL, IRON = 0x7d5533, 0x4e3422, 0xa9a8a4, 0x35363a
FLOOR, BACK = -0.09, -2.5
rnd = random.Random(12)


def petal(k, c, R0, R1, w, a, col, y=None, z=None, lift=0.0, tilt=0.0, **kw):
    """Flat pointed petal, on the floor (y given) or on the wall (z given)."""
    ca, sa = math.cos(a), math.sin(a)
    pts = [(R0, 0), (R0 + (R1 - R0) * 0.35, w), (R0 + (R1 - R0) * 0.7, w * 0.8), (R1, 0), (R0 + (R1 - R0) * 0.7, -w * 0.8), (R0 + (R1 - R0) * 0.35, -w)]
    if y is not None:
        v = [(c[0] + r * ca - q * sa, y, c[1] - r * sa - q * ca) for r, q in pts]
    else:
        v = [(c[0] + r * ca - q * sa, c[1] + r * sa + q * ca, z) for r, q in pts]
    k.add(v, [list(range(6))], col, **{'rough': 0.6, **kw})


def disc(k, at, R0, R1, col, seg=48, **kw):
    k.lathe([(R1, 0), (R0, 0)] if R0 > 0 else [(R1, 0), (0, 0)], at, (0, 1, 0), col, seg, **kw)


# ------------------------------------------------------------------ turntable
t = Kit('turntable')
R = 1.4
t.lathe([(R, -0.075), (R, -0.012), (R - 0.012, 0), (R - 0.05, 0)], (0, 0, 0), (0, 1, 0), MAROON, 64, rough=0.5)
disc(t, (0, 0, 0), 1.18, R - 0.05, MAROON, 64, rough=0.55)
disc(t, (0, 0.0006, 0), 1.16, 1.185, MUSTARD, 64, rough=0.5)
disc(t, (0, 0, 0), 0.0, 1.18, TEAL, 64, rough=0.55)
for i in range(32):
    a = i / 32 * TAU
    t.cyl((1.27 * math.cos(a), 0.0, 1.27 * math.sin(a)), (0, 1, 0), 0.032, 0.003, CREAM if i % 2 else MUSTARD, 10, rough=0.5)
for i in range(16):
    petal(t, (0, 0), 0.62, 1.12, 0.10, (i + 0.5) / 16 * TAU, 0x1d7a78, y=0.0012)
for i in range(16):
    petal(t, (0, 0), 0.5, 1.02, 0.088, i / 16 * TAU, CREAM, y=0.0018)
    petal(t, (0, 0), 0.52, 0.92, 0.058, i / 16 * TAU, 0xc2473a, y=0.0024)
for i in range(12):
    petal(t, (0, 0), 0.16, 0.58, 0.09, i / 12 * TAU, MUSTARD, y=0.003)
    petal(t, (0, 0), 0.18, 0.48, 0.052, i / 12 * TAU, MAROON, y=0.0036)
disc(t, (0, 0.004, 0), 0, 0.17, CREAM, 24, rough=0.5)
disc(t, (0, 0.0045, 0), 0, 0.10, MAROON, 24, rough=0.5)
table = t.build(ao=0.0)

# ------------------------------------------------------------------ shed
k = Kit('shed', 0.8)


def stained(fn, nu, nv, base, dark, amount, seed, **kw):
    """Plaster and concrete are never one colour."""
    from mathutils import noise
    v, f, c = [], [], []
    a, b = hexlin(base), hexlin(dark)
    for j in range(nv + 1):
        for i in range(nu + 1):
            p = Vector(fn(i / nu, j / nv))
            n = noise.noise(p * 0.9 + Vector((seed, 0, 0))) * 0.6 + noise.noise(p * 2.7 + Vector((0, seed, 0))) * 0.4
            v.append(p)
            c.append(mixc(a, b, max(0, min(1, amount * (0.5 + n)))))
    w = nu + 1
    for j in range(nv):
        for i in range(nu):
            f.append([j * w + i, j * w + i + 1, (j + 1) * w + i + 1, (j + 1) * w + i])
    k.add(v, f, base, cols=c, **{'rough': 0.92, **kw})


stained(lambda u, v: (-7 + 14 * u, FLOOR, 7 - 9.5 * v), 36, 24, 0x8f867a, 0x4f4842, 0.75, 3, rough=0.7)
stained(lambda u, v: (-7 + 14 * u, FLOOR + 1.14 * v, BACK), 36, 4, 0x84322a, 0x4c1f1b, 0.6, 5)
stained(lambda u, v: (-7 + 14 * u, 1.05 + 3.0 * v, BACK), 36, 10, 0x6fa39a, 0x3f7571, 0.65, 8)
k.box((14, 0.035, 0.02), (0, 1.055, BACK + 0.006), MUSTARD, rough=0.7)
k.box((14, 0.012, 0.02), (0, 0.985, BACK + 0.006), CREAM, rough=0.7)
for s in (-1, 1):
    stained(lambda u, v, s=s: (s * 6.0, FLOOR + 4.2 * v, (BACK + 9.5 * u) if s > 0 else (7 - 9.5 * u)), 16, 8, 0x6fa39a, 0x3f7571, 0.65, 11)
# Tin roof on wooden rafters.
k.sheet(lambda u, v: (-7 + 14 * u, 3.62 + 0.018 * (round(u * 84) % 2) + 0.35 * v, BACK - 0.1 + 6.5 * v), 84, 1, 0x7f8586, rough=0.5, metal=0.5)
for i in range(5):
    k.box((0.11, 0.15, 6.6), (-4.8 + i * 2.4, 3.66, BACK + 3.1), DARKWOOD, x=-3, rough=0.9)

# ---- signboard, hand-painted
# Hung low, so it shows above the bike.
SX, SY, SZ = 0, 0, 0.05
k.m = Matrix.Translation((-0.42, 1.98, BACK)) @ Matrix.Diagonal((0.72, 0.72, 1, 1))
k.box((3.5, 0.66, 0.05), (SX, SY, SZ), MAROON, bevel=0.012, rough=0.55)
k.box((3.34, 0.52, 0.012), (SX, SY, SZ + 0.028), MUSTARD, rough=0.55)
k.box((3.27, 0.45, 0.012), (SX, SY, SZ + 0.031), CREAM, rough=0.55)
for dx, dy, col in ((0.014, -0.014, MUSTARD), (0, 0, MAROON)):
    k.text('PAHADI MOTOR WORKS', (SX + dx, SY + 0.045 + dy, SZ + 0.0385 + (0.002 if col == MAROON else 0)), 0.245, col, res=2, rough=0.55)
k.text('ALL HILLS  ALL WEATHER  HORN OK PLEASE', (SX, SY - 0.145, SZ + 0.0395), 0.088, TEAL, res=2, rough=0.55)
for s in (-1, 1):
    c = (SX + s * 1.5, SY)
    for n, r, w, col, z in ((10, 0.14, 0.034, MUSTARD, 0.039), (10, 0.105, 0.026, 0xc2473a, 0.040), (8, 0.06, 0.016, CREAM, 0.041)):
        for i in range(n):
            petal(k, c, 0.0, r, w, i / n * TAU, col, z=SZ + z)

# ---- marigold toran looped above the sign
for g in range(4):
    x0, x1 = SX - 1.9 + g * 0.95, SX - 1.9 + (g + 1) * 0.95
    for i in range(13):
        u = i / 12
        y = 0.58 - 0.18 * 4 * u * (1 - u)
        k.ball((x0 + (x1 - x0) * u, y, SZ + 0.05), 0.04, [0xe8871a, 0xf0ad22][i % 2], 7, 5, rough=0.95)
    for i in range(6):
        k.ball((x0, 0.54 - i * 0.068, SZ + 0.06), 0.036 - i * 0.002, [0xe8871a, 0xf0ad22][i % 2], 7, 5, rough=0.95)
    k.box((0.07, 0.17, 0.004), ((x0 + x1) / 2, 0.27, SZ + 0.05), 0x3f7a35, taper=1.0, rough=0.8)

k.m = Matrix.Identity(4)

# ---- window with the hills beyond
WX, WY, WW, WH = 1.9, 1.98, 1.36, 0.98
ZB = BACK + 0.012
sky = [0xf2c98a, 0xeab98c, 0xc9a7a0, 0x9aa6b8, 0x7d9cb8]
for i in range(4):
    a, b = hexlin(sky[i]), hexlin(sky[i + 1])
    y0, y1 = WY - WH / 2 + WH * i / 4, WY - WH / 2 + WH * (i + 1) / 4
    k.add([(WX - WW / 2, y0, ZB), (WX + WW / 2, y0, ZB), (WX + WW / 2, y1, ZB), (WX - WW / 2, y1, ZB)], [[0, 1, 2, 3]], sky[i], cols=[a, a, b, b], rough=0.95)


def ridge(x, y, w, col, base, peaks, z, snow=None):
    n = len(peaks)
    v = [(x - w / 2 + w * i / (n - 1), y + p, z) for i, p in enumerate(peaks)]
    v += [(x + w / 2, base, z), (x - w / 2, base, z)]
    k.add(v, [list(range(len(v)))[::-1]], col, rough=0.95)
    if snow:
        for i in range(1, n - 1):
            if peaks[i] > max(peaks[i - 1], peaks[i + 1]):
                px, py = v[i][0], v[i][1]
                l, r = Vector(v[i - 1]).lerp(Vector(v[i]), 0.62), Vector(v[i + 1]).lerp(Vector(v[i]), 0.62)
                m = Vector((px + 0.01, (l.y + r.y) / 2 + 0.03, z))
                k.add([(l.x, l.y, z + 0.002), (m.x, m.y, z + 0.002), (r.x, r.y, z + 0.002), (px, py, z + 0.002)], [[0, 1, 2, 3]], snow, rough=0.9)


b0 = WY - WH / 2
ridge(WX, WY, WW, 0x7f93ad, b0, [0.02, 0.2, 0.08, 0.36, 0.16, 0.27, 0.05], ZB + 0.004, 0xf3ece2)
ridge(WX, WY - 0.12, WW, 0x5f7f86, b0, [0.12, 0.02, 0.16, 0.05, 0.12, 0.2, 0.1], ZB + 0.010)
ridge(WX, WY - 0.28, WW, 0x37604f, b0, [0.02, 0.1, 0.03, 0.08, 0.16, 0.06, 0.13], ZB + 0.016)
for i in range(9):
    x = WX - WW / 2 + 0.09 + i * 0.165 + rnd.uniform(-0.03, 0.03)
    h = rnd.uniform(0.24, 0.42)
    k.add([(x - h * 0.2, b0, ZB + 0.022), (x + h * 0.2, b0, ZB + 0.022), (x, b0 + h, ZB + 0.022)], [[0, 1, 2]], 0x23473a, rough=0.95)
for s in (-1, 1):
    k.box((0.09, WH + 0.2, 0.09), (WX + s * (WW / 2 + 0.03), WY, BACK + 0.04), TEAL, bevel=0.008, rough=0.6)
    # Shutters folded back.
    k.box((0.36, WH + 0.06, 0.035), (WX + s * (WW / 2 + 0.26), WY, BACK + 0.06), TEAL, bevel=0.008, rough=0.6)
    for j in range(6):
        k.box((0.27, 0.1, 0.012), (WX + s * (WW / 2 + 0.26), WY - 0.4 + j * 0.16, BACK + 0.082), 0x1d7a78, x=-16, rough=0.6)
    k.box((WW + 0.15, 0.09, 0.09 if s > 0 else 0.2), (WX, WY + s * (WH / 2 + 0.04), BACK + (0.04 if s > 0 else 0.09)), TEAL, bevel=0.008, rough=0.6)
for x in (-0.5, 0, 0.5):
    k.box((0.022, WH, 0.022), (WX + x * 0.75, WY, BACK + 0.045), IRON, rough=0.5, metal=0.6)
# Lemon and chillies over the opening, against the evil eye.
k.tube([(WX, WY + WH / 2, BACK + 0.12), (WX, WY + WH / 2 - 0.34, BACK + 0.12)], 0.003, INK, 5, rough=0.9)
for i in range(6):
    k.tube([(WX, WY + WH / 2 - 0.12 - i * 0.02, BACK + 0.12), (WX + (-1) ** i * 0.05, WY + WH / 2 - 0.15 - i * 0.02, BACK + 0.13), (WX + (-1) ** i * 0.085, WY + WH / 2 - 0.2 - i * 0.02, BACK + 0.13)], [0.009, 0.009, 0.002], 0x3f8a2f, 5, rough=0.4)
k.ball((WX, WY + WH / 2 - 0.36, BACK + 0.12), 0.036, 0xf0d233, 10, 7, rough=0.45)


# ---- travel posters
def poster(x, y, name, sky2, layers, sun, w=0.62, h=0.88):
    z = BACK + 0.03
    k.box((w, h, 0.02), (x, y, z), CREAM, rough=0.8)
    a, b = hexlin(sky2[0]), hexlin(sky2[1])
    W, H0, H1 = w / 2 - 0.035, y - h / 2 + 0.17, y + h / 2 - 0.035
    k.add([(x - W, H0, z + 0.011), (x + W, H0, z + 0.011), (x + W, H1, z + 0.011), (x - W, H1, z + 0.011)], [[0, 1, 2, 3]], sky2[0], cols=[a, a, b, b], rough=0.8)
    k.lathe([(0.082, 0), (0, 0)], (x + sun[0], y + sun[1], z + 0.013), (0, 0, 1), sun[2], 24, rough=0.8)
    for i, (dy, col, p) in enumerate(layers):
        ridge(x, y + dy, W * 2, col, H0, p, z + 0.015 + i * 0.002)
    # A road winding up through it.
    q = catmull([(x - 0.12, H0, 0), (x + 0.1, H0 + 0.09, 0), (x - 0.05, H0 + 0.17, 0), (x + 0.03, H0 + 0.23, 0)], 5)
    v = []
    for i, p in enumerate(q):
        hw = 0.034 * (1 - i / len(q)) + 0.004
        v += [(p.x - hw, p.y, z + 0.024), (p.x + hw, p.y, z + 0.024)]
    k.add(v, [[2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2] for i in range(len(q) - 1)], 0xf0ddb4, rough=0.8)
    k.text(name, (x, y - h / 2 + 0.085, z + 0.0115), 0.125, MAROON, res=2, rough=0.8)


poster(-4.32, 1.78, 'KASOL', (0xf3c77e, 0x5f97a6), [(0.12, 0x6d8c9c, [0.0, 0.14, 0.05, 0.22, 0.06]), (-0.03, 0x3a6d64, [0.12, 0.03, 0.1, 0.02, 0.13]), (-0.14, 0x1f4a3f, [0.02, 0.09, 0.03, 0.06, 0.01])], (0.12, 0.23, 0xe8862a))
poster(-5.06, 1.78, 'SPITI', (0xf1d9a8, 0xc8553d), [(0.08, 0x9b5a48, [0.05, 0.24, 0.1, 0.16, 0.3]), (-0.03, 0xb98250, [0.02, 0.1, 0.16, 0.04, 0.08]), (-0.14, 0x7d4a30, [0.08, 0.03, 0.07, 0.02, 0.05])], (-0.13, 0.2, 0xf6e7c2))

# ---- tool board
BX, BY = -2.9, 1.78
k.box((1.7, 0.95, 0.03), (BX, BY, BACK + 0.025), WOOD, bevel=0.006, rough=0.85)
k.box((1.6, 0.85, 0.01), (BX, BY, BACK + 0.04), 0xe6d3a8, rough=0.85)
TZ = BACK + 0.062
for i in range(8):
    x, L = BX - 0.68 + i * 0.105, 0.34 - i * 0.026
    y = BY + 0.33 - L / 2
    k.box((0.02, L, 0.008), (x, y, TZ), STEEL, rough=0.3, metal=0.9)
    k.ring((x, y + L / 2, TZ), (0, 0, 1), 0.02 - i * 0.0012, 0.0065, STEEL, 12, 5, rough=0.3, metal=0.9)
    k.ring((x, y - L / 2, TZ), (0, 0, 1), 0.021 - i * 0.0012, 0.007, STEEL, 12, 5, a0=130, a1=410, rough=0.3, metal=0.9)
for i, col in enumerate((0xb3271f, 0x2b5f94, 0xd9a02e, 0x2f6b3c)):
    x = BX + 0.28 + i * 0.1
    k.cyl((x, BY + 0.26, TZ), (0, 1, 0), 0.016, 0.12, col, 8, bevel=0.004, rough=0.4)
    k.cyl((x, BY + 0.11, TZ), (0, 1, 0), 0.0055, 0.2, STEEL, 6, rough=0.3, metal=0.9)
# Hammer, pliers, hacksaw.
k.cyl((BX + 0.72, BY + 0.12, TZ), (0, 1, 0), 0.014, 0.4, WOOD, 8, rough=0.7)
k.box((0.13, 0.045, 0.04), (BX + 0.72, BY + 0.32, TZ), IRON, bevel=0.008, rough=0.4, metal=0.8)
k.tube([(BX - 0.02, BY - 0.12, TZ), (BX + 0.02, BY - 0.08, TZ), (BX + 0.42, BY - 0.08, TZ), (BX + 0.44, BY - 0.24, TZ)], 0.007, 0xb3271f, 6, rough=0.4)
k.box((0.44, 0.02, 0.003), (BX + 0.21, BY - 0.235, TZ), STEEL, rough=0.3, metal=0.9)
k.box((0.05, 0.11, 0.02), (BX - 0.03, BY - 0.19, TZ), WOOD, bevel=0.006, rough=0.7)
for s in (-1, 1):
    k.tube([(BX + 0.62 + s * 0.03, BY - 0.33, TZ), (BX + 0.62 + s * 0.028, BY - 0.2, TZ), (BX + 0.62 - s * 0.012, BY - 0.12, TZ), (BX + 0.62 - s * 0.008, BY - 0.06, TZ)], [0.011, 0.012, 0.011, 0.007], 0x2b5f94, 6, rough=0.5)
# A chain and a spare sprocket.
k.ring((BX - 0.5, BY - 0.2, TZ), (0, 0, 1), 0.1, 0.012, 0x77716a, 28, 5, rough=0.4, metal=0.8)
for i in range(14):
    k.box((0.02, 0.024, 0.008), (BX - 0.5 + 0.117 * math.cos(i / 14 * TAU), BY - 0.2 + 0.117 * math.sin(i / 14 * TAU), TZ), 0x77716a, z=i / 14 * 360, rough=0.4, metal=0.8)
k.ring((BX - 0.27, BY - 0.22, TZ), (0, 0, 1), 0.075, 0.009, IRON, 20, 5, rough=0.4, metal=0.8)

# ---- workbench
TX, TW, TY = -3.1, 2.5, 0.86
k.box((TW, 0.07, 0.62), (TX, TY, BACK + 0.36), WOOD, bevel=0.008, rough=0.85)
for sx in (-1, 1):
    for sz in (0.1, 0.6):
        k.box((0.08, TY - FLOOR, 0.08), (TX + sx * (TW / 2 - 0.1), (TY + FLOOR) / 2 - 0.02, BACK + sz), DARKWOOD, rough=0.9)
k.box((TW - 0.2, 0.04, 0.5), (TX, 0.24, BACK + 0.35), DARKWOOD, rough=0.9)
Y = TY + 0.035
# Vice, oil cans, a radio and the morning's chai.
k.box((0.14, 0.09, 0.2), (TX + 1.0, Y + 0.05, BACK + 0.5), 0x2b5f94, bevel=0.014, rough=0.45, metal=0.3)
k.box((0.17, 0.06, 0.03), (TX + 1.0, Y + 0.12, BACK + 0.46), IRON, bevel=0.005, rough=0.4, metal=0.7)
k.box((0.17, 0.06, 0.03), (TX + 1.0, Y + 0.12, BACK + 0.56), IRON, bevel=0.005, rough=0.4, metal=0.7)
k.cyl((TX + 1.0, Y + 0.075, BACK + 0.68), (0, 0, 1), 0.011, 0.2, STEEL, 8, rough=0.3, metal=0.9)
k.cyl((TX + 1.0, Y + 0.075, BACK + 0.77), (1, 0, 0), 0.007, 0.16, STEEL, 6, rough=0.3, metal=0.9)
for x, col, h in ((-1.05, 0xb3271f, 0.27), (-0.9, 0xd9a02e, 0.23), (-0.76, 0x2f6b3c, 0.25)):
    k.cyl((TX + x, Y + h / 2, BACK + 0.25), (0, 1, 0), 0.058, h, col, 14, bevel=0.006, rough=0.35, metal=0.3)
    k.cyl((TX + x, Y + h * 0.52, BACK + 0.25), (0, 1, 0), 0.0592, h * 0.36, CREAM, 14, rough=0.5)
    k.cyl((TX + x, Y + h + 0.012, BACK + 0.25), (0, 1, 0), 0.02, 0.03, IRON, 8, rough=0.5)
k.box((0.34, 0.2, 0.1), (TX - 0.32, Y + 0.1, BACK + 0.22), 0x8c4a2a, bevel=0.016, rough=0.5)
k.box((0.15, 0.13, 0.01), (TX - 0.4, Y + 0.1, BACK + 0.274), 0xcbb78c, rough=0.9)
k.box((0.13, 0.035, 0.01), (TX - 0.23, Y + 0.14, BACK + 0.274), CREAM, rough=0.4)
for x in (-0.27, -0.19):
    k.cyl((TX + x, Y + 0.075, BACK + 0.278), (0, 0, 1), 0.02, 0.016, MUSTARD, 10, rough=0.4)
k.tube([(TX - 0.17, Y + 0.2, BACK + 0.21), (TX - 0.05, Y + 0.52, BACK + 0.2)], 0.0035, STEEL, 5, rough=0.3, metal=0.9)
for x, z in ((0.25, 0.52), (0.36, 0.45)):
    k.lathe([(0.024, 0.001), (0.022, 0.0), (0.03, 0.082), (0.0285, 0.082), (0.026, 0.062), (0, 0.062)], (TX + x, Y, BACK + z), (0, 1, 0), 0xb9793f, 12, rough=0.2)
k.box((0.42, 0.17, 0.2), (TX + 0.62, Y + 0.085, BACK + 0.24), 0xb3271f, bevel=0.014, rough=0.4, metal=0.3)
k.tube([(TX + 0.48, Y + 0.17, BACK + 0.24), (TX + 0.5, Y + 0.22, BACK + 0.24), (TX + 0.74, Y + 0.22, BACK + 0.24), (TX + 0.76, Y + 0.17, BACK + 0.24)], 0.009, IRON, 6, rough=0.4)
# Under the bench: crates and an engine casing.
k.box((0.5, 0.3, 0.38), (TX - 0.8, 0.42, BACK + 0.35), WOOD, rough=0.9)
for i in range(3):
    k.box((0.52, 0.07, 0.012), (TX - 0.8, 0.32 + i * 0.1, BACK + 0.546), 0x9b7148, rough=0.9)
k.box((0.36, 0.26, 0.3), (TX + 0.1, 0.39, BACK + 0.35), 0x6d6e70, bevel=0.05, rough=0.45, metal=0.6)
k.lathe([(0.12, 0), (0.12, 0.02), (0.08, 0.04), (0, 0.042)], (TX + 0.1, 0.39, BACK + 0.5), (0, 0, 1), STEEL, 18, rough=0.3, metal=0.85)


# ---- tyres
def tyre(at, axis, r=0.32, w=0.1, lean=0):
    k.lathe([(r - 0.075, -w * 0.42), (r - 0.03, -w * 0.5), (r - 0.006, -w * 0.3), (r, 0), (r - 0.006, w * 0.3), (r - 0.03, w * 0.5), (r - 0.075, w * 0.42), (r - 0.06, 0), (r - 0.075, -w * 0.42)], at, axis, 0x1d1d20, 30, rough=0.92)


for i in range(5):
    tyre((0.42 + rnd.uniform(-0.02, 0.02), FLOOR + 0.06 + i * 0.115, BACK + 0.5 + rnd.uniform(-0.02, 0.02)), (0, 1, 0), 0.33)
tyre((-0.33, FLOOR + 0.31, BACK + 0.24), (0.1, 0.32, 1), 0.32)
tyre((3.85, 2.0, BACK + 0.1), (0, 0, 1), 0.3, 0.09)
k.cyl((3.85, 2.24, BACK + 0.08), (0, 0, 1), 0.012, 0.14, IRON, 6, rough=0.5)

# ---- blue drum planted with marigolds
DX, DZ = 1.62, BACK + 0.5
k.lathe([(0, 0), (0.27, 0), (0.275, 0.02), (0.265, 0.03), (0.265, 0.28), (0.278, 0.3), (0.265, 0.32), (0.265, 0.58), (0.275, 0.6), (0.25, 0.6), (0.25, 0.55), (0, 0.55)], (DX, FLOOR, DZ), (0, 1, 0), 0x2b6a9a, 26, rough=0.5, metal=0.25)
for i in range(26):
    a, r = rnd.uniform(0, TAU), 0.24 * math.sqrt(rnd.random())
    x, z, h = DX + r * math.cos(a) * 1.15, DZ + r * math.sin(a) * 1.15, rnd.uniform(0.12, 0.3)
    k.ball((x, FLOOR + 0.55 + h * 0.6, z), (0.06, 0.05, 0.06), 0x2f5b2c, 6, 4, rough=0.95)
    if i % 2:
        k.ball((x, FLOOR + 0.58 + h, z), (0.045, 0.034, 0.045), [0xf0a01e, 0xe5761a][i % 4 // 2], 7, 5, rough=0.9)

# ---- a stool, a jerrycan and a floor jack, off to the side
k.cyl((-3.6, FLOOR + 0.43, -1.35), (0, 1, 0), 0.17, 0.04, MUSTARD, 20, bevel=0.008, rough=0.5)
for i in range(4):
    a = (i + 0.5) / 4 * TAU
    k.tube([(-3.6 + 0.1 * math.cos(a), FLOOR + 0.42, -1.35 + 0.1 * math.sin(a)), (-3.6 + 0.19 * math.cos(a), FLOOR, -1.35 + 0.19 * math.sin(a))], 0.012, IRON, 6, rough=0.5, metal=0.5)
k.ring((-3.6, FLOOR + 0.17, -1.35), (0, 1, 0), 0.15, 0.008, IRON, 20, 5, rough=0.5, metal=0.5)
k.box((0.17, 0.42, 0.33), (2.35, FLOOR + 0.21, BACK + 0.45), 0x4f5a38, y=62, bevel=0.03, rough=0.6, metal=0.2)
k.cyl((2.35, FLOOR + 0.45, BACK + 0.4), (0.3, 1, 0), 0.03, 0.06, IRON, 10, rough=0.5)

# ---- two lamps under tin shades
for x in (-1.5, 1.3):
    z = -0.6
    k.tube([(x, 3.7, z), (x, 2.92, z)], 0.006, INK, 5, rough=0.8)
    k.lathe([(0.02, 0.13), (0.05, 0.12), (0.2, 0.0), (0.205, -0.012), (0.195, -0.006), (0.045, 0.105), (0.0, 0.11)], (x, 2.8, z), (0, 1, 0), 0x1d5f52, 24, rough=0.4, metal=0.3)
    k.ball((x, 2.795, z), 0.042, 0xffe9bd, 12, 8, rough=0.2, glow=True)

shed = k.build(ao=0.55, ao_dist=0.5, ground=False)
budget('garage', [shed, table], 24000)
if '--no-render' not in sys.argv:
    # The viewer's own spot: straight on, slightly above.
    for o, nm in (([shed, table], 'garage.png'),):
        preview(nm, o, az=0, el=6, target=(-0.6, 1.25, -1.0), dist=6.0, lens=34, size=(1400, 800))
export('garage.glb', [shed, table])
