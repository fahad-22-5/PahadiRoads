"""Royal Enfield Classic 350: round headlight in a painted casquette, teardrop
tank with knee pads, split saddle, deep mudguards, peashooter exhaust."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bikekit import *

reset()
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


rings = [[tank(i / 15, -s / 18 * TAU) for s in range(18)] for i in range(16)]
b.loft(rings, PAINT, **gloss)
for side in (1, -1):
    def patch(tc, pc, rt, rp, off, col, seg=14, rows=2, **kw):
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
    patch(0.73, 0.12, 0.075, 0.2, 0.003, WHITE, seg=14, rows=2, **trim)
    patch(0.73, 0.12, 0.05, 0.13, 0.0042, 0xb8b8b8, seg=12, rows=1, **gloss)
    def line(u, w):
        t = 0.10 + 0.80 * u
        q = tank(t, 0.60 + 0.16 * math.sin(u * math.pi) + 0.022 * w, 0.0012)
        return (q.x * side, q.y, q.z)
    b.sheet(line, 15, 1, WHITE, **trim)
b.cyl((0, 1.0, 0.23), (0, 1, -0.03), 0.031, 0.014, CHROME, 40, bevel=0.004, **chrome)

# Rear mudguard, lamp housing, number plate, grab rail.
fender(b, AXR, 0.378, 0.08, 22, 200, 0.062, 16)
lp = arc(AXR, 0.40, 152)
b.lathe([(0, -0.05), (0.03, -0.05), (0.046, -0.02), (0.05, 0.012), (0.044, 0.016)], lp, (0, 0.28, -1), CHROME, 18, **chrome)
b.box((0.19, 0.115, 0.006), (0, 0.475, -1.055), 0xe9e4d4, x=14, bevel=0.002, rough=0.6)
b.box((0.2, 0.125, 0.004), (0, 0.475, -1.05), BLACK, x=14, rough=0.6)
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
    b.lathe([(0.0135 + 0.0095 * (0.5 - 0.5 * math.cos(i * math.pi)), 0.115 + i * 0.0092) for i in range(18)], top, ax, 0x202023, 8, rough=0.4, metal=0.5)
    b.cyl(top + ax * (L - 0.025), ax, 0.02, 0.05, ALLOY, 12, bevel=0.004, **alloy)
    # Side panels with a gold coach line.
    def panel(u, w, s=s):
        a, r = u * TAU, w
        rr = 0.5 + 0.5 * abs(math.cos(a)) ** 2
        z = -0.225 + math.cos(a) * 0.135 * r * (1 - 0.10 * math.sin(a))
        y = 0.60 + math.sin(a) * 0.112 * r - math.cos(a) * 0.022 * r
        return (s * (0.128 - 0.02 * r ** 3 - 0.018 * (r > 0.99)), y, z)
    pv = [panel(i / 26, (0, 0.55, 0.88, 1)[j]) for j in range(4) for i in range(26)]
    pf = [[j * 26 + i, j * 26 + (i + 1) % 26, (j + 1) * 26 + (i + 1) % 26, (j + 1) * 26 + i] for j in range(3) for i in range(26)]
    b.add(pv, [f if s < 0 else f[::-1] for f in pf], PAINT, **gloss)
    ln = [Vector(panel(i / 26, 0.80 + 0.045 * j)) + Vector((s * 0.0014, 0, 0)) for j in range(2) for i in range(26)]
    lf = [[i, (i + 1) % 26, 26 + (i + 1) % 26, 26 + i] for i in range(26)]
    b.add(ln, [f if s < 0 else f[::-1] for f in lf], WHITE, **trim)
b.box((0.17, 0.27, 0.24), (0, 0.6, -0.225), 0x19191b, bevel=0.02, rough=0.7)

# Engine: long-stroke single, black barrel, polished covers.
b.box((0.2, 0.2, 0.40), (0, 0.365, 0.07), ENGINE, bevel=0.045, rough=0.45, metal=0.5)
b.cyl((0, 0.375, 0.165), (1, 0, 0), 0.125, 0.19, ENGINE, 24, bevel=0.02, rough=0.45, metal=0.5)
for s, zc, r in ((-1, 0.12, 0.118), (1, 0.15, 0.108)):
    b.lathe([(r, 0), (r, 0.018), (r * 0.93, 0.034), (r * 0.6, 0.043), (0, 0.046)], (s * 0.1, 0.365, zc), (s, 0, 0), ALLOY, 26, rough=0.24, metal=0.88)
    b.lathe([(0.066, 0), (0.066, 0.014), (0.056, 0.026), (0, 0.03)], (s * 0.1, 0.355, -0.055), (s, 0, 0), ALLOY, 18, rough=0.24, metal=0.88)
    b.lathe([(0.034, 0), (0.034, 0.006), (0, 0.007)], (s * 0.144, 0.365, zc), (s, 0, 0), BLACK, 16, rough=0.4)
tilt = 6
for i in range(10):
    y = 0.478 + i * 0.0175
    w = 0.185 if i < 9 else 0.17
    b.box((w, 0.0062, 0.2), (0, y, 0.148 + i * 0.0016), 0x3a3a3d, x=tilt, rough=0.4, metal=0.6)
b.cyl((0, 0.56, 0.155), (0, 1, 0.1), 0.077, 0.2, 0x202022, 18, rough=0.5, metal=0.5)
b.box((0.17, 0.085, 0.2), (0, 0.695, 0.166), ENGINE, x=tilt, bevel=0.022, rough=0.4, metal=0.5)
b.box((0.12, 0.022, 0.15), (0, 0.742, 0.17), ALLOY, x=tilt, bevel=0.008, rough=0.25, metal=0.85)
b.tube([(0, 0.665, 0.07), (0, 0.665, -0.04), (0, 0.655, -0.12)], [0.027, 0.03, 0.036], BLACK, 12, smooth=2, rough=0.6)

dress(b, [(-1, 0.1, 0.365, 0.12, 0.118), (1, 0.1, 0.365, 0.15, 0.108)], (0.695, 0.166), (0.665, 0.015))

# Peashooter exhaust on the right.
hot(b, [(-0.02, 0.672, 0.255), (-0.04, 0.665, 0.315), (-0.085, 0.60, 0.365), (-0.128, 0.46, 0.362), (-0.15, 0.335, 0.30), (-0.158, 0.283, 0.18), (-0.162, 0.276, 0.02), (-0.166, 0.284, -0.13)], 0.0195)
b.lathe([(0.0, 0.0), (0.021, 0.0), (0.028, 0.03), (0.042, 0.1), (0.046, 0.2), (0.046, 0.56), (0.043, 0.68), (0.032, 0.78), (0.024, 0.805), (0.019, 0.8), (0.017, 0.72)], (-0.167, 0.284, -0.11), (0, 0.07, -1), CHROME, 20, **chrome)

# Rider controls, chain guard, stand.
for s in (-1, 1):
    b.cyl((s * 0.178, 0.325, 0.02), (1, 0, 0), 0.0125, 0.1, RUBBER, 8, rough=0.9)
    b.tube([(s * 0.08, 0.33, 0.0), (s * 0.135, 0.325, 0.02)], 0.01, BLACK, 6, **fr)
    b.cyl((s * 0.165, 0.405, -0.4), (1, 0, 0), 0.0115, 0.08, RUBBER, 8, rough=0.9)
b.tube([(0.14, 0.345, 0.02), (0.158, 0.345, 0.13), (0.17, 0.352, 0.165)], 0.006, CHROME, 5, **chrome)
b.tube([(-0.13, 0.33, 0.03), (-0.19, 0.318, 0.13), (-0.2, 0.33, 0.17)], 0.007, CHROME, 5, **chrome)
b.box((0.014, 0.05, 0.42), (0.082, 0.405, -0.38), BLACK, x=-3, bevel=0.005, **fr)
b.tube([(0.082, 0.385, -0.1), (0.082, 0.378, -0.63)], 0.006, 0x4a4a4c, 4, rough=0.5, metal=0.7)
b.tube([(0.082, 0.318, -0.1), (0.082, 0.272, -0.63)], 0.006, 0x4a4a4c, 4, rough=0.5, metal=0.7)
b.lathe([(0.03, -0.004), (0.062, -0.004), (0.062, 0.004), (0.03, 0.004)], (0.082, 0.325, -0.65), (1, 0, 0), 0x6b6b6c, 20, rough=0.5, metal=0.8)
b.tube([(0.1, 0.27, -0.05), (0.13, 0.2, -0.16), (0.14, 0.175, -0.27)], 0.0095, BLACK, 6, **fr)
for s in (-1, 1):
    m = arc(AXR, 0.372, 138)
    b.tube([(s * 0.06, m.y, m.z), (s * 0.135, m.y + 0.012, m.z - 0.01)], 0.007, CHROME, 5, **chrome)
    b.tube([(s * 0.086, 0.775, -0.7), arc(AXR, 0.36, 128, s * 0.083), arc(AXR, 0.345, 143, s * 0.083)], 0.0095, BLACK, 6, **fr)
    b.ball((s * 0.148, m.y + 0.013, m.z - 0.013), (0.024, 0.024, 0.026), 0xd97a12, 10, 7, rough=0.25)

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
    f.ball((s * 0.17, 0.885, 0.518), (0.024, 0.024, 0.027), 0xd97a12, 18, 10, rough=0.25)
    # Pilot lamps, the "tiger eyes".
    f.lathe([(0.021, 0), (0.021, 0.02), (0.016, 0.026)], (s * 0.093, 1.008, 0.532), (s * 0.12, 0.1, 1), CHROME, 12, **chrome)
    f.lathe([(0.017, 0.0225), (0, 0.029)], (s * 0.093, 1.008, 0.532), (s * 0.12, 0.1, 1), 0xf4ead0, 12, rough=0.15)
f.box((0.235, 0.026, 0.066), (0, 1.02, 0.452), BLACK, x=-22, bevel=0.009, **fr)
f.box((0.235, 0.03, 0.066), (0, 0.835, 0.53), BLACK, x=-22, bevel=0.009, **fr)
# Casquette: one painted shell from fork to headlight, with a peaked brim.
HL = Vector((0, 0.948, 0.6))
f.lathe([(0.0, -0.185), (0.052, -0.178), (0.083, -0.145), (0.1, -0.085), (0.106, -0.02), (0.106, 0.018)], HL, (0, -0.02, 1), PAINT, 28, **gloss)
f.lathe([(0.106, 0.01), (0.112, 0.016), (0.113, 0.028), (0.105, 0.036), (0.098, 0.034)], HL, (0, -0.02, 1), CHROME, 32, **chrome)
f.lathe([(0.108, 0.0), (0.115, 0.03), (0.1165, 0.068), (0.1135, 0.068), (0.111, 0.03)], HL + Vector((0, 0.002, 0)), (0, -0.02, 1), PAINT, 18, 200, 340, **gloss)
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

h = Kit('headlight')
lens(h, HL, (0, -0.02, 1), [(0.1, 0.028), (0.085, 0.042), (0.05, 0.053), (0, 0.057)])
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
