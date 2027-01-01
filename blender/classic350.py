"""Royal Enfield Classic 350: round headlight in a painted casquette, teardrop
tank with knee pads, split saddle, deep mudguards, peashooter exhaust."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bikekit import *

reset()
# Looked at from a hand's breadth in the garage, so it gets the full treatment.
Kit.hero = 1.19
COAT[:] = [0x7a1a1f, 0xc9a14a]
PAINT = WHITE
LEATHER = 0x4b2e20
AXF, AXR = (0, 0.331, 0.74), (0, 0.325, -0.65)
PIVOT = (0, 0.98, 0.43)

# ------------------------------------------------------------------ body
b = Kit('body', 0.44)

# Teardrop tank as a surface we can also lay pads, badges and stripes onto.
SEC = [(-0.105, 0.030, 0.862, 0.822), (-0.07, 0.066, 0.893, 0.80), (0.0, 0.098, 0.940, 0.782), (0.08, 0.124, 0.976, 0.772), (0.17, 0.139, 0.996, 0.768),
       (0.26, 0.140, 0.998, 0.772), (0.34, 0.126, 0.984, 0.786), (0.40, 0.096, 0.956, 0.808), (0.435, 0.045, 0.918, 0.845)]
SMOOTH = catmull([(s[1], s[2], s[3]) for s in SEC], 4)
SMZ = catmull([(s[0], 0, 0) for s in SEC], 4)


def tank(t, phi, off=0.0):
    f = max(0, min(1, t)) * (len(SMOOTH) - 1)
    i = min(int(f), len(SMOOTH) - 2)
    a = SMOOTH[i].lerp(SMOOTH[i + 1], f - i)
    z = SMZ[i].lerp(SMZ[i + 1], f - i).x
    cy, hh = (a.y + a.z) / 2, (a.y - a.z) / 2
    c, s = math.cos(phi), math.sin(phi)
    n = 2.35
    x = math.copysign(abs(c) ** (2 / n), c) * (a.x + off)
    y = math.copysign(abs(s) ** (2 / n), s) * (hh + off)
    if s < 0:
        x *= 1 - 0.12 * -s
    return Vector((x, cy + y, z))


rings = [[tank(i / 44, -s / 56 * TAU) for s in range(56)] for i in range(45)]
b.loft(rings, PAINT, **gloss)
for side in (1, -1):
    def patch(tc, pc, rt, rp, off, col, seg=40, rows=5, **kw):
        verts, faces = [], []
        def p(r, a):
            q = tank(tc + rt * r * math.cos(a), pc + rp * r * math.sin(a), off)
            return Vector((q.x * side, q.y, q.z))
        verts.append(p(0, 0))
        for r in range(1, rows + 1):
            for s in range(seg):
                verts.append(p(r / rows, s / seg * TAU))
        for s in range(seg):
            t = (s + 1) % seg
            faces.append([0, 1 + s, 1 + t])
            for r in range(rows - 1):
                o = 1 + r * seg
                faces.append([o + s, o + seg + s, o + seg + t, o + t])
        b.add(verts, [f if side < 0 else f[::-1] for f in faces], col, **kw)
    patch(0.40, -0.12, 0.19, 0.42, 0.0035, RUBBER, rough=0.85)
    # Winged roundel in plain gold rather than a maker's logo.
    patch(0.73, 0.12, 0.075, 0.2, 0.003, WHITE, seg=40, rows=4, **trim)
    patch(0.73, 0.12, 0.05, 0.13, 0.0042, 0xb8b8b8, seg=40, rows=3, **gloss)
    def line(u, w):
        t = 0.10 + 0.80 * u
        q = tank(t, 0.60 + 0.16 * math.sin(u * math.pi) + 0.022 * w, 0.0012)
        return (q.x * side, q.y, q.z)
    b.sheet(line, 60, 2, WHITE, **trim)
# Filler cap: a stepped chrome disc on a rubber ring, with a keyhole under its flap.
b.lathe([(0.0375, -0.004), (0.0375, 0.0015), (0.034, 0.003)], (0, 0.9985, 0.23), (0, 1, -0.03), RUBBER, 30, rough=0.9)
b.lathe([(0.0335, 0.0), (0.0335, 0.0075), (0.0322, 0.0092), (0.0285, 0.0098), (0.0275, 0.0112), (0.012, 0.0132), (0, 0.0135)], (0, 0.9985, 0.23), (0, 1, -0.03), CHROME, 40, **chrome)
b.box((0.009, 0.003, 0.017), (0, 1.013, 0.226), 0x9a9a98, rough=0.3, metal=0.9)
# The two halves of the tank are welded along a flange underneath.
for s in (-1, 1):
    b.tube([tuple(v * (s if i == 0 else 1) for i, v in enumerate(tank(t, -0.62, 0.001))) for t in [0.05 + 0.9 * i / 24 for i in range(25)]], 0.0028, PAINT, 5, **gloss)
b.tube([(0.055, 0.80, 0.02), (0.075, 0.755, -0.01), (0.06, 0.70, 0.03)], 0.005, 0x26262a, 6, smooth=5, rough=0.6)

# Rear mudguard, lamp housing, number plate, grab rail.
fender(b, AXR, 0.378, 0.08, 22, 200, 0.062, 16)
lp = arc(AXR, 0.40, 152)
b.lathe([(0, -0.05), (0.03, -0.05), (0.046, -0.02), (0.05, 0.012), (0.044, 0.016)], lp, (0, 0.28, -1), CHROME, 18, **chrome)
b.box((0.19, 0.115, 0.006), (0, 0.475, -1.055), 0xe9e4d4, x=14, bevel=0.002, rough=0.6)
b.box((0.2, 0.125, 0.004), (0, 0.475, -1.05), BLACK, x=14, rough=0.6)
for s in (-0.07, 0.07):
    bolts(b, (s, 0.475, -1.0585), (0, 0.24, -1), 0, 1, 0.005, 0.003)
b.text('HP 34', (0, 0.499, -1.0545), 0.052, 0x141414, y=180, x=-14, rough=0.7)
b.text('350', (0, 0.45, -1.0665), 0.052, 0x141414, y=180, x=-14, rough=0.7)
b.tube([(0.105, 0.79, -0.42), (0.118, 0.845, -0.62), (0.095, 0.872, -0.79), (0, 0.88, -0.835), (-0.095, 0.872, -0.79), (-0.118, 0.845, -0.62), (-0.105, 0.79, -0.42)], 0.0095, CHROME, 7, smooth=3, **chrome)


# Scooped saddle and separate pillion pad.
SADDLE = [(-0.445, 0.07, 0.838, 0.79), (-0.42, 0.13, 0.858, 0.765), (-0.33, 0.152, 0.834, 0.752), (-0.22, 0.135, 0.812, 0.752), (-0.12, 0.092, 0.822, 0.765), (-0.07, 0.05, 0.832, 0.785)]
pad(b, SADDLE, LEATHER)
piping(b, SADDLE, 0x7a5236)
PILLION = [(-0.745, 0.05, 0.872, 0.832), (-0.72, 0.096, 0.889, 0.815), (-0.6, 0.108, 0.886, 0.808), (-0.49, 0.098, 0.88, 0.808), (-0.462, 0.05, 0.866, 0.826)]
pad(b, PILLION, LEATHER)
piping(b, PILLION, 0x7a5236)
for s in (-1, 1):
    for z in (-0.37, -0.3):
        b.ring((s * 0.085, 0.748, z), (0, 1, 0), 0.02, 0.0035, CHROME, 10, 4, **chrome)

# Frame.
fr = dict(rough=0.35, metal=0.2)
b.tube([(0, 1.03, 0.405), (0, 0.85, 0.485)], 0.031, BLACK, 12, **fr)
b.tube([(0, 0.875, 0.45), (0, 0.66, 0.385), (0, 0.44, 0.335), (0, 0.3, 0.29)], 0.0185, BLACK, 9, smooth=3, **fr)
b.tube([(0, 0.92, 0.43), (0, 0.82, 0.2), (0, 0.76, -0.08), (0, 0.6, -0.2), (0, 0.36, -0.17)], 0.02, BLACK, 8, smooth=3, **fr)
for s in (-1, 1):
    b.tube([(s * 0.05, 0.765, -0.08), (s * 0.098, 0.742, -0.28), (s * 0.104, 0.752, -0.5), (s * 0.085, 0.782, -0.74)], 0.012, BLACK, 7, smooth=3, **fr)
    b.tube([(s * 0.088, 0.36, -0.13), (s * 0.105, 0.345, -0.4), (s * 0.108, 0.327, -0.66)], [0.024, 0.02, 0.018], BLACK, 8, smooth=3, squash=0.62, **fr)
    b.tube([(s * 0.1, 0.735, -0.43), (s * 0.07, 0.42, -0.15)], 0.0105, BLACK, 6, **fr)
    # Twin shocks: chrome cap over an exposed coil.
    top, bot = Vector((s * 0.132, 0.735, -0.47)), Vector((s * 0.13, 0.365, -0.635))
    ax = (bot - top).normalized()
    L = (bot - top).length
    b.cyl(top + ax * 0.06, ax, 0.026, 0.12, CHROME, 14, bevel=0.004, **chrome)
    # A real coil, wound round the damper, between two seats.
    b.cyl(top + ax * (L * 0.5), ax, 0.0085, L * 0.72, CHROME, 12, **chrome)
    turn_ = Vector((0, 1, 0)).rotation_difference(ax)
    b.tube([top + turn_ @ Vector((math.cos(i / 14 * TAU) * 0.0215, 0.112 + (L - 0.165) * i / 126, math.sin(i / 14 * TAU) * 0.0215)) for i in range(127)], 0.0036, 0x202023, 5, rough=0.35, metal=0.5)
    for q in (0.112, L - 0.052):
        b.lathe([(0.012, -0.003), (0.027, -0.003), (0.0275, 0.0), (0.027, 0.003), (0.012, 0.003)], top + ax * q, ax, ALLOY, 18, **alloy)
    for q, e in ((top, 0.018), (bot, 0.016)):
        b.cyl(q + Vector((s * 0.004, 0, 0)), (1, 0, 0), e, 0.028, BLACK, 16, bevel=0.003, **fr)
        bolts(b, q + Vector((s * 0.018, 0, 0)), (s, 0, 0), 0, 1, 0.009, 0.007)
    b.cyl(top + ax * (L - 0.025), ax, 0.02, 0.05, ALLOY, 12, bevel=0.004, **alloy)
    # Side panels with a gold coach line.
    def panel(u, w, s=s):
        a, r = u * TAU, w
        rr = 0.5 + 0.5 * abs(math.cos(a)) ** 2
        z = -0.225 + math.cos(a) * 0.135 * r * (1 - 0.10 * math.sin(a))
        y = 0.60 + math.sin(a) * 0.112 * r - math.cos(a) * 0.022 * r
        return (s * (0.128 - 0.02 * r ** 3 - 0.018 * (r > 0.99)), y, z)
    N = 72
    W = (0, 0.3, 0.55, 0.75, 0.88, 0.95, 0.985, 1)
    pv = [panel(i / N, W[j]) for j in range(8) for i in range(N)]
    pf = [[j * N + i, j * N + (i + 1) % N, (j + 1) * N + (i + 1) % N, (j + 1) * N + i] for j in range(7) for i in range(N)]
    b.add(pv, [f if s < 0 else f[::-1] for f in pf], PAINT, **gloss)
    ln = [Vector(panel(i / N, 0.80 + 0.022 * j)) + Vector((s * 0.0014, 0, 0)) for j in range(3) for i in range(N)]
    lf = [[j * N + i, j * N + (i + 1) % N, (j + 1) * N + (i + 1) % N, (j + 1) * N + i] for j in range(2) for i in range(N)]
    b.add(ln, [f if s < 0 else f[::-1] for f in lf], WHITE, **trim)
    # Its lock, and the rubber it sits on.
    b.lathe([(0.0105, 0), (0.0105, 0.003), (0.0085, 0.0045), (0, 0.0045)], (s * 0.1255, 0.655, -0.225), (s, 0.15, 0), CHROME, 16, **chrome)
b.box((0.17, 0.27, 0.24), (0, 0.6, -0.225), 0x19191b, bevel=0.02, rough=0.7)

# Engine: long-stroke single, black fins, polished covers.
def smooth_(pts, n=6):
    q = catmull([(*p, 0) for p in pts + pts[:3]], n)
    return [(v.x, v.y) for v in q[n:n + len(pts) * n]]


CASE = smooth_([(-0.235, 0.05), (-0.235, -0.045), (-0.205, -0.098), (-0.11, -0.112), (0.02, -0.118), (0.115, -0.10), (0.158, -0.035), (0.150, 0.045), (0.095, 0.108), (-0.02, 0.118), (-0.13, 0.105), (-0.20, 0.09)])
# Outlines are seen from the left, where ahead is towards -x; hence the turned sign.
case = lambda grow=0.0: [(-p[0] * (1 + grow), p[1] * (1 + grow)) for p in CASE][::-1]
for s in (-1, 1):
    b.cut(case(), [], 0.092, (s * 0.0475, 0.365, 0.055), (1, 0, 0), ENGINE, bevel=0.007, rough=0.5, metal=0.5)
b.cut(case(0.03), [], 0.007, (0, 0.365, 0.055), (1, 0, 0), ENGINE, bevel=0.0015, rough=0.5, metal=0.5)
# Ribs that stiffen the casing, and its mounting lugs.
for i in range(5):
    b.box((0.15, 0.007, 0.05), (0, 0.262 + i * 0.012, 0.165 + i * 0.012), ENGINE, x=40, bevel=0.002, rough=0.5, metal=0.5)
for y, z in ((0.30, 0.225), (0.47, -0.15), (0.275, -0.165)):
    b.cyl((0, y, z), (1, 0, 0), 0.017, 0.12, ENGINE, 14, bevel=0.003, rough=0.45, metal=0.5)
    b.cyl((0, y, z), (1, 0, 0), 0.007, 0.15, CHROME, 8, bevel=0.001, **chrome)


def stadium(r0, r1, d, n=22, dy=0.0):
    """Two circles and their tangents: the usual shape of an engine cover."""
    t = math.asin((r0 - r1) / d)
    front = [(-(math.cos(a) * r0), math.sin(a) * r0) for a in [-math.pi / 2 - t + (math.pi + 2 * t) * i / n for i in range(n + 1)]]
    back = [(-(-d + math.cos(a) * r1), dy + math.sin(a) * r1) for a in [math.pi / 2 + t + (math.pi - 2 * t) * i / n for i in range(n + 1)]]
    return (front + back)[::-1]


polish = dict(rough=0.22, metal=0.92)
for s, zc, r in ((-1, 0.12, 0.112), (1, 0.15, 0.104)):
    d = zc + 0.075
    b.cut(stadium(r, 0.066, d), [], 0.024, (s * 0.103, 0.365, zc), (1, 0, 0), ALLOY, bevel=0.006, **polish)
    b.cut(stadium(r * 0.93, 0.057, d), [], 0.014, (s * 0.115, 0.365, zc), (1, 0, 0), ALLOY, bevel=0.005, **polish)
    b.lathe([(r * 0.80, 0), (r * 0.80, 0.007), (r * 0.76, 0.010), (r * 0.70, 0.010), (r * 0.68, 0.007), (r * 0.40, 0.012), (0, 0.014)], (s * 0.1205, 0.365, zc), (s, 0, 0), ALLOY, 40, **polish)
    b.lathe([(0.030, 0), (0.030, 0.004), (0.027, 0.006), (0.0, 0.0065)], (s * 0.133, 0.365, zc), (s, 0, 0), BLACK, 24, rough=0.4)
    b.lathe([(0.038, 0), (0.038, 0.004), (0.034, 0.007), (0, 0.008)], (s * 0.1215, 0.365, -0.07), (s, 0, 0), ALLOY, 24, **polish)
    for i in range(9):
        a_ = math.radians(-100 + i * 200 / 8)
        bolts(b, (s * 0.1155, 0.365 + math.sin(a_) * r * 0.965, zc + math.cos(a_) * r * 0.965), (s, 0, 0), 0, 1, 0.0048, 0.005)
    for y in (-0.052, 0.052):
        bolts(b, (s * 0.1155, 0.365 + y, -0.095), (s, 0, 0), 0, 1, 0.0048, 0.005)
# Oil filler and its dipstick on the right, drain below.
b.lathe([(0.016, 0), (0.016, 0.004), (0.0185, 0.006), (0.0185, 0.016), (0.014, 0.019), (0, 0.019)], (-0.118, 0.448, 0.055), (-1, 0.25, 0), BLACK, 14, rough=0.5)
bolts(b, (0.0, 0.243, 0.05), (0, -1, 0), 0, 1, 0.011, 0.010)
tilt = 6


def slab(w, d, r, n=7):
    """Rounded rectangle, w across and d deep."""
    out = []
    for cx, cy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        out += [(cx * (w / 2 - r) + r * math.cos(math.radians(a0 + 90 * i / n)), cy * (d / 2 - r) + r * math.sin(math.radians(a0 + 90 * i / n))) for i in range(n + 1)]
    return out


lean = (0, math.cos(math.radians(tilt)), math.sin(math.radians(tilt)))
BARREL = dict(rough=0.52, metal=0.5)
b.cut(slab(0.150, 0.150, 0.045), [], 0.23, (0, 0.575, 0.157), lean, 0x202022, bevel=0.003, up=(0, 0, 1), **BARREL)
b.cut(slab(0.176, 0.186, 0.03), [], 0.012, (0, 0.473, 0.147), lean, 0x202022, bevel=0.003, up=(0, 0, 1), **BARREL)
for i in range(13):
    y = 0.488 + i * 0.0125
    b.cut(slab(0.192, 0.204, 0.040), [], 0.0036, (0, y, 0.1485 + i * 0.0013), lean, 0x232326, bevel=0.0009, up=(0, 0, 1), **BARREL)
# Head: deeper fins, then the rocker box in polished alloy.
for i in range(5):
    b.cut(slab(0.200 - i * 0.004, 0.216 - i * 0.004, 0.042), [], 0.0044, (0, 0.660 + i * 0.0135, 0.1665 + i * 0.0014), lean, 0x29292c, bevel=0.0011, up=(0, 0, 1), **BARREL)
b.cut(slab(0.168, 0.176, 0.034), [], 0.026, (0, 0.727, 0.1735), lean, ENGINE, bevel=0.005, up=(0, 0, 1), rough=0.45, metal=0.5)
b.cut(slab(0.146, 0.152, 0.030), [], 0.020, (0, 0.749, 0.1755), lean, ALLOY, bevel=0.007, up=(0, 0, 1), **polish)
b.cut(slab(0.080, 0.096, 0.020), [], 0.006, (0, 0.760, 0.1765), lean, ALLOY, bevel=0.002, up=(0, 0, 1), **polish)
for i, (u, v) in enumerate(((-1, -1), (-1, 1), (1, -1), (1, 1), (-1, 0), (1, 0))):
    bolts(b, (u * 0.078, 0.741 + v * 0.007, 0.174 + v * 0.072), lean, 0, 1, 0.0062, 0.006)
b.tube([(0, 0.675, 0.062), (0, 0.672, 0.02), (0, 0.665, -0.04), (0, 0.655, -0.12)], [0.024, 0.024, 0.027, 0.036], BLACK, 14, smooth=5, rough=0.6)
# Rectifier with its own cooling fins, coil and horn, tucked in front.
b.box((0.075, 0.05, 0.022), (0, 0.565, 0.352), BLACK, x=-14, bevel=0.003, rough=0.5, metal=0.4)
for i in range(7):
    b.box((0.003, 0.048, 0.016), (-0.030 + i * 0.010, 0.563, 0.369), BLACK, x=-14, bevel=0.0006, rough=0.5, metal=0.4)
b.lathe([(0.0, -0.03), (0.022, -0.03), (0.030, -0.012), (0.043, -0.004), (0.045, 0.004), (0.041, 0.008), (0.030, 0.005), (0.018, 0.009), (0, 0.010)], (0.062, 0.79, 0.44), (0.25, 0, 1), BLACK, 26, rough=0.35, metal=0.4)
b.ring((0.0635, 0.79, 0.4465), (0.25, 0, 1), 0.0435, 0.0022, CHROME, 26, 6, **chrome)
# Loom along the frame, taped, with its ties; cables run down from the bars.
b.tube([(0.02, 0.965, 0.40), (0.030, 0.90, 0.30), (0.032, 0.80, 0.12), (0.045, 0.745, -0.05), (0.06, 0.73, -0.2)], 0.0065, 0x121214, 6, smooth=6, rough=0.75)
for y, z in ((0.905, 0.31), (0.845, 0.20), (0.785, 0.08)):
    b.ring((0.031, y, z), (0, 0.5, 1), 0.0075, 0.0016, 0x0c0c0e, 8, 4, rough=0.6)
b.tube([(0.05, 0.93, 0.44), (0.075, 0.82, 0.40), (0.102, 0.62, 0.30), (0.118, 0.50, 0.15), (0.112, 0.462, 0.075)], 0.0036, 0x131315, 5, smooth=8, rough=0.6)
b.tube([(0.112, 0.462, 0.075), (0.111, 0.45, 0.06)], 0.0055, CHROME, 6, **chrome)

dress(b, [], (0.700, 0.170), (0.668, 0.005))

# Peashooter exhaust on the right.
hot(b, [(-0.02, 0.672, 0.255), (-0.04, 0.665, 0.315), (-0.085, 0.60, 0.365), (-0.128, 0.46, 0.362), (-0.15, 0.335, 0.30), (-0.158, 0.283, 0.18), (-0.162, 0.276, 0.02), (-0.166, 0.284, -0.13)], 0.0195, smooth=8)
b.lathe([(0.0, 0.0), (0.021, 0.0), (0.028, 0.03), (0.042, 0.1), (0.046, 0.2), (0.046, 0.56), (0.043, 0.68), (0.032, 0.78), (0.024, 0.805), (0.019, 0.8), (0.017, 0.72)], (-0.167, 0.284, -0.11), (0, 0.07, -1), CHROME, 34, **chrome)
# Its clamp, bracket and slotted heat shield.
b.lathe([(0.0215, -0.013), (0.0255, -0.013), (0.0262, 0.0), (0.0255, 0.013), (0.0215, 0.013)], (-0.166, 0.2838, -0.118), (0, 0.07, -1), ALLOY, 20, **alloy)
bolts(b, (-0.166, 0.312, -0.118), (0, 1, 0), 0, 1, 0.005, 0.006)
b.box((0.006, 0.075, 0.03), (-0.128, 0.345, -0.46), BLACK, z=20, bevel=0.0015, **fr)
bolts(b, (-0.137, 0.325, -0.46), (-1, 0, 0), 0, 1, 0.007, 0.006)

# Rider controls, chain guard, stand.
for s in (-1, 1):
    b.lathe([(0, -0.05), (0.0125, -0.05)] + [(0.0135 if i % 2 else 0.0112, -0.046 + i * 0.0061) for i in range(16)] + [(0.0125, 0.05), (0, 0.05)], (s * 0.178, 0.325, 0.02), (1, 0, 0), RUBBER, 12, rough=0.9)
    b.tube([(s * 0.08, 0.33, 0.0), (s * 0.135, 0.325, 0.02)], 0.01, BLACK, 6, **fr)
    b.cyl((s * 0.165, 0.405, -0.4), (1, 0, 0), 0.0115, 0.08, RUBBER, 8, rough=0.9)
feet([(0.14, 0.345, 0.02), (0.158, 0.345, 0.13), (0.17, 0.359, 0.165)], [(-0.13, 0.33, 0.03), (-0.19, 0.318, 0.13), (-0.188, 0.327, 0.165)])
b.box((0.026, 0.022, 0.40), (CHAIN_X, 0.452, -0.40), BLACK, x=-3, bevel=0.005, **fr)
b.box((0.004, 0.05, 0.40), (CHAIN_X + 0.0125, 0.432, -0.40), BLACK, x=-3, bevel=0.0012, **fr)
fine_chain(b, AXR, (0.352, -0.075))
# Axle nuts, chain adjusters and the rear brake: caliper, hose and master cylinder.
for s in (-1, 1):
    b.cyl((s * 0.122, 0.325, -0.65), (1, 0, 0), 0.0165, 0.012, CHROME, 6, bevel=0.0015, **chrome)
    b.cyl((s * 0.120, 0.325, -0.65), (1, 0, 0), 0.0095, 0.03, CHROME, 12, bevel=0.0015, **chrome)
    b.tube([(s * 0.113, 0.326, -0.668), (s * 0.113, 0.326, -0.708)], 0.0036, CHROME, 6, **chrome)
    b.box((0.010, 0.032, 0.006), (s * 0.110, 0.326, -0.694), ALLOY, bevel=0.0012, **alloy)
c_ = arc(AXR, 0.124, 62, -0.07)
for d in (-1, 1):
    b.box((0.021, 0.046, 0.078), c_ + Vector((d * 0.0155, 0, 0)), 0x26262a, x=28, bevel=0.008, rough=0.45, metal=0.45)
b.tube([c_ + Vector((-0.01, 0.025, 0.02)), (-0.085, 0.49, -0.50), (-0.10, 0.44, -0.33), (-0.102, 0.40, -0.17)], 0.0038, RUBBER, 5, smooth=6, rough=0.7)
b.cyl((-0.104, 0.405, -0.155), (0, 1, 0.1), 0.0125, 0.075, 0x26262a, 14, bevel=0.003, rough=0.4, metal=0.5)
# Centre stand, folded up.
for s in (-1, 1):
    b.tube([(s * 0.075, 0.245, -0.10), (s * 0.095, 0.205, -0.24), (s * 0.115, 0.185, -0.36)], 0.011, BLACK, 7, smooth=4, **fr)
b.tube([(0.1, 0.27, -0.05), (0.13, 0.2, -0.16), (0.14, 0.175, -0.27)], 0.0095, BLACK, 6, **fr)
for s in (-1, 1):
    m = arc(AXR, 0.372, 138)
    b.tube([(s * 0.06, m.y, m.z), (s * 0.135, m.y + 0.012, m.z - 0.01)], 0.007, CHROME, 5, **chrome)
    b.tube([(s * 0.086, 0.775, -0.7), arc(AXR, 0.36, 128, s * 0.083), arc(AXR, 0.345, 143, s * 0.083)], 0.0095, BLACK, 6, **fr)
    b.ball((s * 0.148, m.y + 0.013, m.z - 0.013), (0.024, 0.024, 0.026), 0xd97a12, 10, 7, rough=0.25, signal=True)

# ------------------------------------------------------------------ steering
f = Kit('handlebar_fork', 0.46)
fender(f, AXF, 0.375, 0.066, 44, 190, 0.05, 13)
for s in (-1, 1):
    x = s * 0.092
    top, low = Vector((x, 1.015, 0.452)), Vector((x, 0.335, 0.74))
    d = low - top
    f.tube([top + d * 0.02, top + d * 0.05, top + d * 0.52, top + d * 0.54], [0.028, 0.034, 0.033, 0.03], PAINT, 14, **gloss)
    f.tube([top + d * 0.5, top + d * 0.6], 0.0195, CHROME, 12, **chrome)
    f.tube([top + d * 0.585, top + d * 0.6, top + d * 0.94, top + d * 1.0, low + d * 0.03], [0.025, 0.029, 0.027, 0.031, 0.02], ALLOY, 14, **alloy)
    f.cyl((x + s * 0.028, 0.331, 0.74), (1, 0, 0), 0.016, 0.02, CHROME, 8, bevel=0.003, **chrome)
    # Mudguard stays.
    f.tube([(s * 0.07, 0.36, 0.735), arc(AXF, 0.365, 165, s * 0.066)], 0.0042, CHROME, 5, **chrome)
    f.tube([(s * 0.07, 0.36, 0.735), arc(AXF, 0.352, 112, s * 0.067)], 0.0042, CHROME, 5, **chrome)
    f.tube([(s * 0.1, 0.885, 0.51), (s * 0.158, 0.885, 0.515)], 0.006, CHROME, 5, **chrome)
    f.ball((s * 0.17, 0.885, 0.518), (0.024, 0.024, 0.027), 0xd97a12, 16, 8, rough=0.25, signal=True)
    # Pilot lamps, the "tiger eyes".
    f.lathe([(0.021, 0), (0.021, 0.02), (0.016, 0.026)], (s * 0.093, 1.008, 0.532), (s * 0.12, 0.1, 1), CHROME, 12, **chrome)
    f.lathe([(0.017, 0.0225), (0, 0.029)], (s * 0.093, 1.008, 0.532), (s * 0.12, 0.1, 1), 0xf4ead0, 12, rough=0.15)
f.box((0.235, 0.026, 0.066), (0, 1.02, 0.452), BLACK, x=-22, bevel=0.009, **fr)
f.box((0.235, 0.03, 0.066), (0, 0.835, 0.53), BLACK, x=-22, bevel=0.009, **fr)
# Casquette: one painted shell from fork to headlight, with a peaked brim.
HL = Vector((0, 0.948, 0.6))
f.lathe([(p.x, p.y) for p in catmull([(0.0, -0.185, 0), (0.052, -0.178, 0), (0.083, -0.145, 0), (0.1, -0.085, 0), (0.106, -0.02, 0), (0.106, 0.018, 0)], 4)], HL, (0, -0.02, 1), PAINT, 36, **gloss)
f.lathe([(0.106, 0.01), (0.112, 0.016), (0.113, 0.028), (0.105, 0.036), (0.098, 0.034)], HL, (0, -0.02, 1), CHROME, 32, **chrome)
# The brim is longest over the middle and runs out to nothing at either side.
def brim(u, v):
    a = math.radians(22 + 136 * u)
    long = 0.056 * max(0.0, math.sin((a - math.radians(22)) / math.radians(136) * math.pi)) ** 0.55
    r = 0.1125 + 0.004 * math.sin(v * math.pi * 0.5)
    return HL + Vector((math.cos(a) * r, math.sin(a) * r + 0.001, 0.012 + long * v))
f.sheet(brim, 28, 4, PAINT, **gloss)
f.tube([brim(i / 24, 1) for i in range(25)], 0.0017, PAINT, 5, **gloss)
BARS = Bars(f, [(0, 1.062, 0.432), (0.07, 1.066, 0.432), (0.14, 1.112, 0.415), (0.235, 1.134, 0.365), (0.31, 1.122, 0.312), (0.41, 1.104, 0.25)], CHROME, chrome, 0.011,
            mirror=((0.325, 1.285, 0.365), 0.054, CHROME, chrome), lever=(CHROME, chrome), hose=(0.045, 0.9, 0.45))
for s in (-1, 1):
    f.box((0.026, 0.034, 0.042), (s * 0.055, 1.055, 0.434), CHROME, x=-22, bevel=0.006, **chrome)
    for d in (-0.012, 0.012):
        bolts(f, (s * 0.055, 1.071, 0.428 + d), (0, 1, -0.4), 0, 1, 0.0045, 0.004)
# Speedo set in the top, facing the rider, with a small fuel gauge beside the key.
CLOCK = dial(f, (0, 1.056, 0.508), (0, 1, -0.62), 0.055, top=160, step=20)
f.cyl((-0.052, 1.037, 0.448), (0, 1, -0.5), 0.011, 0.02, CHROME, 10, bevel=0.002, **chrome)
caliper(f, AXF, 0.146, 1, 0.0)
# Gaiters over the stanchions' tops, axle clamps, and a reflector on each leg.
for s in (-1, 1):
    f.cyl((s * 0.123, 0.331, 0.74), (1, 0, 0), 0.0135, 0.012, CHROME, 6, bevel=0.0015, **chrome)
    f.box((0.004, 0.03, 0.05), (s * 0.122, 0.46, 0.688), 0xb85a10, x=-22, bevel=0.001, rough=0.2)
f.tube([(-0.075, 0.36, 0.735), (-0.115, 0.52, 0.66), (-0.105, 0.78, 0.54), (-0.05, 0.95, 0.47), (0.0, 1.03, 0.47)], 0.0036, 0x131315, 5, smooth=8, rough=0.6)

h = Kit('headlight')
# A real reflector, deep and stepped, with a hooded bulb in it; the glass in front is a node of its own.
bowl = [(0.0985 * math.sqrt(i / 16), -0.052 + 0.080 * i / 16) for i in range(16, 0, -1)]
h.lathe(bowl, HL, (0, -0.02, 1), 0xe8e9ea, 44, rough=0.06, metal=0.95, glow=True)
h.lathe([(0.026, -0.050), (0.026, -0.045), (0.011, -0.040), (0.011, -0.018), (0.008, -0.010), (0, -0.007)], HL, (0, -0.02, 1), 0xf6f2e6, 20, rough=0.1, glow=True)
h.lathe([(0.0145, -0.026), (0.0150, 0.000), (0.012, 0.006), (0, 0.008)], HL, (0, -0.02, 1), 0x8d9094, 20, rough=0.15, metal=0.9)
g = Kit('glass')
flute = []
SEG = 120
for rr, hh in [(p.x, p.y) for p in catmull([(0.1, 0.028, 0), (0.085, 0.042, 0), (0.05, 0.053, 0), (0.0, 0.057, 0)], 5)]:
    for i in range(SEG):
        a_ = i / SEG * TAU
        x_ = rr * math.cos(a_)
        # Pressed flutes run up and down, except in the clear middle.
        k_ = 0.0009 * math.cos(x_ * 700) * min(1, max(0, (rr - 0.02) / 0.02)) * min(1, (0.1 - rr) / 0.01)
        flute.append(HL + Vector((x_, rr * math.sin(a_), hh + k_)))
rows = len(flute) // SEG
g.add(flute, [[i * SEG + q, (i + 1) * SEG + q, (i + 1) * SEG + (q + 1) % SEG, i * SEG + (q + 1) % SEG] for i in range(rows - 1) for q in range(SEG)], WHITE, rough=0.05)
g.build(origin=tuple(HL), ao=0.0)
t = Kit('taillight')
t.lathe([(0.044, 0.012), (0.04, 0.028), (0.022, 0.037), (0, 0.039)], lp, (0, 0.28, -1), 0xa31212, 18, rough=0.2, glow=True)

wf = wheel('front_wheel', AXF, 0.331, 0.1, 1)
wr = wheel('rear_wheel', AXR, 0.325, 0.12, -1)
fit = dict(seat=(0.812, -0.25), roll=(1.0, -0.645), bars=BARS, peg=(0.178, 0.338, 0.02), knee=0.205)
extras = [
    saddlebags((0.225, 0.61, -0.56), 0.245),
    topbox((0.905, -0.93), (0.095, 0.872, -0.79)),
    guard((0.03, 0.66, 0.385), (0.3, 0.52, 0.4), (0.03, 0.33, 0.3)),
    flags((0.285, 1.14, 0.36), 0.085, PIVOT, 0.1),
]
finish('classic350', b, f, wf, wr, h, t, PIVOT, HL, lp, fit, CLOCK, extras)
