"""Royal Enfield Himalayan 450: tall adventure stance, high beak, small screen,
rails around a broad tank, racks front and rear, upswept exhaust, knobbly tyres."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bikekit import *

reset()
# Looked at from a hand's breadth in the garage and from the saddle, so it gets the full treatment.
Kit.hero = 1.19
COAT[:] = [0xdedcd2, 0x2c5d78]
SEAT = 0x2a2522
GREY = 0x3b3d40
AXF, AXR = (0, 0.347, 0.80), (0, 0.326, -0.71)
PIVOT = (0, 1.06, 0.42)
K = Fork(AXF, 0.46, 0.03, 0.098)
steel = dict(rough=0.4, metal=0.55)

b = Kit('body', 0.48)
# Broad-shouldered tank that drops away to a low waist.
T = Tank([(-0.13, 0.045, 0.875, 0.835), (-0.08, 0.075, 0.915, 0.81), (0.0, 0.105, 0.985, 0.80), (0.09, 0.145, 1.065, 0.80), (0.19, 0.172, 1.112, 0.815),
          (0.29, 0.172, 1.118, 0.845), (0.37, 0.145, 1.098, 0.88), (0.43, 0.095, 1.06, 0.92), (0.46, 0.045, 1.02, 0.95)], square=2.7, tuck=0.2)
T.skin(b)
T.band(b, lambda u, w: (0.34 + 0.50 * u + 0.05 * w, 0.30 + 0.34 * w - 0.12 * u), 10, rows=3)
T.band(b, lambda u, w: (0.30 + 0.56 * u + 0.04 * w, 0.10 + 0.06 * w - 0.10 * u), 10)
T.patch(b, 0.22, 0.0, 0.15, 0.55, 0.003, RUBBER, rough=0.85)
filler(b, (0, 1.1165, 0.24), col=0x26262a, fin=steel, bolts_=8)
# Split seat: a deep saddle, then a raised pillion.
SADDLE = [(-0.49, 0.10, 0.862, 0.80), (-0.45, 0.145, 0.866, 0.775), (-0.33, 0.16, 0.845, 0.765), (-0.2, 0.14, 0.835, 0.765), (-0.11, 0.095, 0.862, 0.785), (-0.07, 0.05, 0.892, 0.82)]
pad(b, SADDLE, SEAT)
piping(b, SADDLE, 0x5b5148)
pad(b, [(-0.80, 0.07, 0.905, 0.87), (-0.77, 0.115, 0.918, 0.85), (-0.62, 0.13, 0.916, 0.835), (-0.5, 0.12, 0.908, 0.835), (-0.47, 0.07, 0.89, 0.845)], SEAT)
# Tank rails: the bike's signature, and where jerrycans go.
for s in (-1, 1):
    b.tube([(s * 0.095, 0.80, 0.40), (s * 0.2, 0.87, 0.47), (s * 0.222, 1.0, 0.45), (s * 0.215, 1.06, 0.34), (s * 0.208, 1.035, 0.18), (s * 0.205, 0.90, 0.13), (s * 0.12, 0.79, 0.13)], 0.0115, GREY, 9, smooth=4, **steel)
    b.tube([(s * 0.215, 0.955, 0.462), (s * 0.216, 0.95, 0.142)], 0.0085, GREY, 6, **steel)
    # Rear rack and grab rails in one.
    b.tube([(s * 0.10, 0.80, -0.42), (s * 0.152, 0.87, -0.52), (s * 0.155, 0.925, -0.70), (s * 0.135, 0.94, -0.90), (s * 0.09, 0.94, -1.03), (0, 0.94, -1.05)], 0.0115, GREY, 8, smooth=3, **steel)
    b.tube([(s * 0.13, 0.94, -0.93), (0, 0.94, -0.93)], 0.008, GREY, 6, **steel)
    b.tube([(s * 0.135, 0.94, -0.84), (0, 0.94, -0.84)], 0.008, GREY, 6, **steel)
    b.tube([(s * 0.148, 0.915, -0.66), (s * 0.12, 0.76, -0.5)], 0.0095, GREY, 6, **steel)
    # Frame rails.
    b.tube([(s * 0.03, 1.0, 0.40), (s * 0.095, 0.83, 0.25), (s * 0.12, 0.72, 0.02), (s * 0.115, 0.62, -0.16), (s * 0.1, 0.42, -0.18)], 0.0165, BLACK, 8, smooth=3, **fr)
    b.tube([(s * 0.03, 0.92, 0.42), (s * 0.075, 0.68, 0.36), (s * 0.085, 0.42, 0.31)], 0.015, BLACK, 8, smooth=2, **fr)
    b.tube([(s * 0.115, 0.76, -0.1), (s * 0.115, 0.79, -0.42), (s * 0.1, 0.85, -0.86)], 0.0125, BLACK, 7, smooth=2, **fr)
    b.tube([(s * 0.095, 0.40, -0.15), (s * 0.115, 0.37, -0.44), (s * 0.118, 0.328, -0.72)], [0.028, 0.025, 0.02], GREY, 8, smooth=3, squash=0.62, **steel)
    b.tube([(s * 0.112, 0.80, -0.36), (s * 0.095, 0.47, -0.17)], 0.0105, BLACK, 6, **fr)
b.tube([(0, 1.12, 0.395), (0, 0.9, 0.503)], 0.032, BLACK, 12, **fr)
# Tail unit and hugger, with the lamp under the rack.
b.box((0.16, 0.06, 0.34), (0, 0.835, -0.80), BLACK, x=8, bevel=0.02, rough=0.6)
b.tube([(0, 0.83, -0.92), (0, 0.72, -1.02), (0, 0.60, -1.085)], [0.05, 0.045, 0.04], BLACK, 8, smooth=2, squash=0.35, rough=0.6)
fender(b, AXR, 0.366, 0.085, 58, 142, 0.02, 8, stripes=False, col=BLACK, finish=black)
b.tube([(0, 0.70, -0.70), (0, 0.42, -0.36)], 0.012, BLACK, 6, **fr)
lp = Vector((0, 0.845, -0.985))
b.box((0.13, 0.055, 0.05), lp + Vector((0, 0, 0.018)), BLACK, bevel=0.012, rough=0.5)
plate(b, (0.60, -1.115), 18, '450')
for s in (-1, 1):
    blinker(b, s, (0.03, 0.735, -1.02), (0.115, 0.735, -1.03))
side_panel(b, (0.70, -0.27), (0.085, 0.135), 0.128, 0.018, line=False, power=3.0, slope=-0.25)
b.box((0.18, 0.20, 0.26), (0, 0.68, -0.27), 0x19191b, bevel=0.02, rough=0.7)
# The preload can of the single rear shock peeks out below the seat.
b.cyl((0.05, 0.635, -0.244), (0, 1, -0.12), 0.030, 0.07, 0xb0392b, 24, bevel=0.005, rough=0.35, metal=0.3)
b.cyl((0.05, 0.54, -0.2325), (0, 1, -0.12), 0.013, 0.20, CHROME, 14, **chrome)
coil(b, (0.05, 0.60, -0.240), (0.05, 0.44, -0.2205), 0.030, 0.0055, 6, 0xb0392b, rough=0.35, metal=0.3)

# Liquid-cooled single: smooth tall cylinder, radiator ahead, bash plate below.
cast = dict(rough=0.45, metal=0.55)
crankcase(b, (0.437, 0.065), 0.20, GREY, cast, size=(1.0, 0.95), lugs=((0.375, 0.225), (0.54, -0.15), (0.35, -0.165)))
for s, r in ((-1, 0.106), (1, 0.097)):
    cover(b, s, 0.100, 0.43, 0.14, r, -0.045, 0.062, 0x5c5a50, dict(rough=0.38, metal=0.7), hub=0x2a2a2c, ring=0x8a7a55)
out_ = water_barrel(b, (0.530, 0.132), 14, 0.165, (0.168, 0.196), 0.030, 0x4a4c50, cast, ribs=5, rib=(0x6a6c70, dict(rough=0.32, metal=0.75)), cam=(0x77736a, dict(rough=0.32, metal=0.75)))
radiator(b, (0.72, 0.362), -18, (0.262, 0.215))
b.tube([(0.095, 0.80, 0.325), (0.098, 0.815, 0.27), (0.070, 0.775, 0.19)], 0.0135, RUBBER, 12, smooth=6, rough=0.7)
b.tube([(-0.100, 0.635, 0.375), (-0.108, 0.56, 0.33), (-0.112, 0.49, 0.22)], 0.0135, RUBBER, 12, smooth=6, rough=0.7)
for q, a in (((0.097, 0.808, 0.30), (0, 0.3, 1)), ((-0.104, 0.60, 0.355), (0, 1, 0.5))):
    b.ring(q, a, 0.0145, 0.0022, ALLOY, 20, 5, **alloy)
# Painted shrouds either side of the radiator.
shroud(b, [(0.178, 0.99, 0.30), (0.170, 0.985, 0.425), (0.160, 0.87, 0.445), (0.156, 0.755, 0.425), (0.160, 0.715, 0.37), (0.168, 0.80, 0.25)], 0.014, crease=(3, 0.011, 0.030), screws=(0.3, 2.9, 4.9))
b.sheet(lambda u, v: ((v - 0.5) * (0.25 - 0.05 * u), 0.285 + 0.20 * max(0, u - 0.62) / 0.38 + 0.03 * abs(2 * v - 1) ** 2, -0.12 + 0.47 * u), 18, 7, 0xb9b8b3, rough=0.35, metal=0.8)
for s in (-1, 1):
    for z in (0.02, 0.24):
        bolts(b, (s * 0.085, 0.296 + 0.10 * max(0, z - 0.16), z), (s * 0.3, -1, 0), 0, 1, 0.008, 0.005)
dress(b, [], (0.755, 0.192), (0.735, 0.04))
loom(b, [(0.02, 1.04, 0.40), (0.060, 0.93, 0.34), (0.105, 0.80, 0.20), (0.122, 0.72, 0.03), (0.118, 0.70, -0.14)])
# Header tucks under, then the can kicks up beside the back wheel.
hot(b, [(-0.03, 0.74, 0.285), (-0.05, 0.70, 0.345), (-0.085, 0.56, 0.36), (-0.115, 0.42, 0.29), (-0.135, 0.355, 0.13), (-0.15, 0.37, -0.10), (-0.165, 0.45, -0.24), (-0.175, 0.53, -0.36)], 0.0215, 0x8a8178, 11, finish=dict(rough=0.32, metal=0.85))
can(b, (-0.178, 0.515, -0.33), (-0.03, 0.28, -1), 0.46, 0.058, BLACK, dict(rough=0.4, metal=0.5), 0.85)
# Slotted heat shield, so that a pannier or a leg does not melt.
b.cut(slab(0.27, 0.074, 0.016), [[(x + dx, y + dy) for x, y in slab(0.030, 0.016, 0.0070, 4)] for dx in (-0.08, -0.04, 0.0, 0.04, 0.08) for dy in (0.0,)], 0.006, (-0.2455, 0.60, -0.57), (-1, 0, 0), ALLOY, bevel=0.0015, up=(0, 1, 0.287), rough=0.3, metal=0.85)
for d in (-0.115, 0.115):
    bolts(b, (-0.2485, 0.60 - d * 0.276, -0.57 + d * 0.961), (-1, 0, 0), 0, 1, 0.007, 0.005)
band_clamp(b, (-0.174, 0.522, -0.347), (-0.08, 0.6, -0.75), 0.0235)
b.tube([(-0.12, 0.80, -0.50), (-0.19, 0.67, -0.58)], 0.008, BLACK, 5, **fr)
pegs(b, 0.40, -0.01, 0.185, rear=(0.50, -0.42))
chain(b, AXR, -0.08, 0.41, 0.09)
b.tube([(0.11, 0.35, -0.08), (0.15, 0.25, -0.17), (0.16, 0.215, -0.28)], 0.01, BLACK, 6, **fr)

f = Kit('handlebar_fork', 0.5)
K.legs(f, 1.085, BLACK, black, r=0.034)
# High beak under the lamp.
def beak(off, u, v):
    w = (0.105 - 0.055 * u ** 1.6) * (v * 2 - 1)
    return (w, 0.825 - 0.02 * u + 0.055 * math.sin(math.pi * min(1, u * 0.9)) - 0.03 * abs(v * 2 - 1) ** 2.4 + off, 0.50 + 0.50 * u)
f.sheet(lambda u, v: beak(0, u, v), 18, 8, WHITE, **gloss)
f.sheet(lambda u, v: beak(-0.006, u, 1 - v), 14, 6, BLACK, rough=0.8)
f.sheet(lambda u, v: (lambda p: (p[0], p[1] + 0.0016, p[2]))(beak(0, 0.12 + 0.8 * u, 0.5 + 0.13 * (v - 0.5))), 24, 2, WHITE, **trim)
f.box((0.12, 0.06, 0.12), (0, 0.815, 0.52), BLACK, bevel=0.015, rough=0.6)
for s in (-1, 1):
    f.tube([(s * 0.075, 0.40, 0.775), arc(AXF, 0.372, 104, s * 0.055)], 0.006, BLACK, 5, **fr)
fender(f, AXF, 0.368, 0.055, 72, 128, 0.012, 7, stripes=False, col=BLACK, finish=black)
HL = Vector((0, 1.035, 0.60))
f.lathe([(0.0, -0.10), (0.05, -0.095), (0.085, -0.06), (0.096, -0.01), (0.098, 0.022), (0.09, 0.03)], HL, (0, -0.04, 1), BLACK, 26, **black)
for s in (-1, 1):
    f.tube([(s * 0.1, 0.99, 0.47), (s * 0.105, 1.02, 0.59), (s * 0.105, 1.15, 0.585)], 0.007, BLACK, 6, smooth=2, **fr)
    blinker(f, s, (0.09, 0.945, 0.50), (0.165, 0.94, 0.52))
# Small smoked screen.
def screen(u, v):
    a = (u * 2 - 1)
    return (a * (0.135 - 0.035 * v), 1.125 + 0.235 * v - 0.02 * a * a * v, 0.625 - 0.10 * v - 0.05 * a * a)
def windscreen(g):
    """Clear enough to read the road through, from either side, with a polished edge."""
    g.sheet(screen, 20, 8, 0x59646b, rough=0.05)
    g.sheet(lambda u, v: tuple(a + b for a, b in zip(screen(1 - u, v), (0, 0, -0.003))), 20, 8, 0x59646b, rough=0.05)
f.tube([screen(i / 20, 1) for i in range(21)], 0.0016, 0x20262a, 5, rough=0.2)
for u in (0, 1):
    f.tube([screen(u, i / 8) for i in range(9)], 0.0016, 0x20262a, 5, rough=0.2)
BARS = Bars(f, [(0, 1.165, 0.375), (0.08, 1.168, 0.375), (0.16, 1.222, 0.36), (0.28, 1.236, 0.31), (0.425, 1.215, 0.225)], BLACK, black, 0.012,
         mirror=((0.335, 1.41, 0.34), 0.052, BLACK, fr), guards=True, lever=(0x2a2a2d, black), hose=(0.055, 1.0, 0.46))
risers(f, (0.07,), (1.090, 0.386), (1.1655, 0.375), r=0.014)
ignition(f, (0, 1.112, 0.432), (0, 0.9, -0.43), fob=0x2c4a63)
CLOCK = dial(f, (0, 1.19, 0.475), (0, 0.72, -0.7), 0.058, BLACK, fr, face=0x101c26, ink=0xe8e4d8, top=10, step=1, unit='x1000', red=9, hand=0xe08a2c)
caliper(f, AXF, 0.155, 1, 0.0, up=0.68)

h = Kit('headlight')
lens(h, HL, (0, -0.04, 1), [(0.09, 0.022), (0.075, 0.034), (0.04, 0.042), (0, 0.044)], led=True, also=windscreen)
t = Kit('taillight')
t.box((0.105, 0.032, 0.016), lp + Vector((0, 0, -0.012)), 0xa31212, bevel=0.006, rough=0.2, glow=True)

wf = wheel('front_wheel', AXF, 0.347, 0.092, 1, rim_col=0x232326, rim_fin=black, knobs=28, detail=0.6, disc=0.155)
wr = wheel('rear_wheel', AXR, 0.326, 0.135, -1, rim_col=0x232326, rim_fin=black, knobs=22, detail=0.6, disc=0.135)
fit = dict(seat=(0.842, -0.25), roll=(1.028, -0.66), bars=BARS, peg=(0.185, 0.412, -0.01), knee=0.236)
extras = [
    saddlebags((0.255, 0.66, -0.66), 0.32),
    topbox((0.955, -0.97), (0.12, 0.94, -0.92)),
    guard((0.05, 0.62, 0.36), (0.31, 0.55, 0.36), (0.05, 0.33, 0.24)),
    flags((0.26, 1.25, 0.36), 0.03, PIVOT, 0.27),
]
finish('himalayan450', b, f, wf, wr, h, t, PIVOT, HL, lp, fit, CLOCK, extras)
