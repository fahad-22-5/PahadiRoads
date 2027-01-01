"""Triumph Speed 400: compact modern roadster. Gold upside-down fork, cut-away
tank, wide flat bar, black cast wheels, clipped tail and a stubby twin-tip can."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bikekit import *

reset()
# Looked at from a hand's breadth in the garage and from the saddle, so it gets the full treatment.
Kit.hero = 1.19
COAT[:] = [0xe0b021, 0x1d1d20]
SEAT = 0x202023
GOLD = 0xb98a34
GREY = 0x3d3f43
AXF, AXR = (0, 0.302, 0.715), (0, 0.312, -0.662)
PIVOT = (0, 0.92, 0.38)
K = Fork(AXF, 0.43, 0.028, 0.1)
steel = dict(rough=0.32, metal=0.75)

b = Kit('body', 0.66)
# Muscular tank: high square shoulders pinched hard at the knees.
T = Tank([(-0.12, 0.05, 0.83, 0.785), (-0.08, 0.085, 0.872, 0.77), (-0.01, 0.1, 0.918, 0.765), (0.07, 0.122, 0.962, 0.77), (0.15, 0.162, 0.99, 0.778),
          (0.24, 0.176, 0.995, 0.795), (0.32, 0.162, 0.975, 0.812), (0.375, 0.115, 0.935, 0.83), (0.40, 0.06, 0.90, 0.85)], square=3.0, tuck=0.32)
T.skin(b)
# A racing band over the top and down the shoulder.
for a0, a1 in ((1.20, 1.94),):
    b.sheet(lambda u, v: T.at(0.03 + 0.92 * u, a0 + (a1 - a0) * v, 0.0016), 18, 4, WHITE, **trim)
T.band(b, lambda u, w: (0.48 + 0.42 * u + 0.06 * w, -0.02 + 0.30 * w - 0.20 * u), 14, rows=5, off=0.0035)
filler(b, (0, 0.9935, 0.2), col=0x2a2a2d, fin=steel, bolts_=8)
# Radiator cowls carry the tank line down to the engine, over a black inner one.
shroud(b, [(0.160, 0.85, 0.20), (0.172, 0.87, 0.34), (0.162, 0.79, 0.415), (0.148, 0.70, 0.415), (0.146, 0.625, 0.395), (0.145, 0.66, 0.33), (0.152, 0.76, 0.255)], 0.010, crease=(4, 0.010, 0.028), screws=(0.2, 3.6))
shroud(b, [(0.148, 0.84, 0.21), (0.150, 0.85, 0.37), (0.138, 0.64, 0.40), (0.130, 0.66, 0.32)], 0.0, BLACK, dict(rough=0.6))
# Stepped one-piece seat and clipped tail.
SADDLE = [(-0.42, 0.09, 0.835, 0.78), (-0.38, 0.13, 0.832, 0.755), (-0.28, 0.142, 0.812, 0.745), (-0.17, 0.122, 0.812, 0.745), (-0.09, 0.075, 0.838, 0.765)]
pad(b, SADDLE, SEAT)
piping(b, SADDLE, 0x8c6a2a)
pad(b, [(-0.685, 0.05, 0.905, 0.875), (-0.655, 0.09, 0.912, 0.855), (-0.53, 0.112, 0.892, 0.825), (-0.42, 0.118, 0.868, 0.795), (-0.37, 0.09, 0.845, 0.79)], SEAT)
b.loft([[(math.copysign(abs(math.cos(a)) ** 0.7, math.cos(a)) * w, y + math.copysign(abs(math.sin(a)) ** 0.7, math.sin(a)) * hh, z) for a in [-i / 44 * TAU for i in range(44)]]
        for z, w, y, hh in ((-0.76, 0.035, 0.872, 0.014), (-0.72, 0.075, 0.862, 0.028), (-0.6, 0.108, 0.832, 0.036), (-0.42, 0.125, 0.775, 0.04), (-0.27, 0.115, 0.735, 0.04), (-0.2, 0.08, 0.72, 0.03))], WHITE, **gloss)
lp = Vector((0, 0.868, -0.755))
b.tube([(0, 0.80, -0.60), (0, 0.66, -0.80), (0, 0.52, -0.955)], [0.045, 0.036, 0.03], BLACK, 8, smooth=2, squash=0.35, rough=0.6)
fender(b, AXR, 0.348, 0.075, 70, 150, 0.02, 8, stripes=False, col=BLACK, finish=black)
b.tube([(0, 0.655, -0.70), (0, 0.42, -0.40)], 0.012, BLACK, 6, **fr)
plate(b, (0.50, -0.98), 24, '400')
for s in (-1, 1):
    blinker(b, s, (0.03, 0.62, -0.855), (0.115, 0.62, -0.865), 0.018)
    # Tubular frame, showing off its bends.
    b.tube([(s * 0.03, 0.93, 0.375), (s * 0.12, 0.80, 0.26), (s * 0.136, 0.70, 0.05), (s * 0.128, 0.58, -0.12), (s * 0.1, 0.38, -0.16)], 0.0165, GREY, 8, smooth=3, **steel)
    b.tube([(s * 0.03, 0.84, 0.41), (s * 0.095, 0.66, 0.33), (s * 0.105, 0.50, 0.26)], 0.0145, GREY, 8, smooth=2, **steel)
    b.tube([(s * 0.13, 0.66, -0.02), (s * 0.12, 0.735, -0.3), (s * 0.08, 0.82, -0.6)], 0.0125, GREY, 7, smooth=2, **steel)
    b.tube([(s * 0.12, 0.54, -0.14), (s * 0.105, 0.77, -0.44)], 0.0105, GREY, 6, **steel)
    # Cast swingarm, deep at the pivot.
    b.tube([(s * 0.095, 0.385, -0.13), (s * 0.118, 0.37, -0.40), (s * 0.12, 0.313, -0.675)], [0.036, 0.034, 0.022], 0x55575b, 8, smooth=3, squash=0.55, **steel)
b.tube([(0, 0.985, 0.355), (0, 0.79, 0.445)], 0.031, BLACK, 12, **fr)
b.box((0.17, 0.20, 0.25), (0, 0.635, -0.20), 0x19191b, bevel=0.05, rough=0.7)
side_panel(b, (0.655, -0.20), (0.062, 0.100), 0.108, 0.016, power=2.8, slope=-0.25)
b.cyl((0, 0.635, -0.3003), (0, 1, -0.18), 0.027, 0.07, GOLD, 24, bevel=0.005, rough=0.3, metal=0.75)
b.cyl((0, 0.53, -0.2814), (0, 1, -0.18), 0.012, 0.20, CHROME, 14, **chrome)
coil(b, (0, 0.60, -0.294), (0, 0.44, -0.2652), 0.028, 0.0052, 6, 0x202023)

# Engine: black cases, bright machined fin edges, bronze clutch cover.
cast = dict(rough=0.42, metal=0.5)
crankcase(b, (0.372, 0.045), 0.19, BLACK, cast, size=(0.96, 0.92), lugs=((0.31, 0.205), (0.475, -0.155), (0.29, -0.165)))
for s, r in ((-1, 0.103), (1, 0.094)):
    cover(b, s, 0.095, 0.37, 0.12, r, -0.05, 0.060, 0x6b5a3c, dict(rough=0.30, metal=0.82), hub=BLACK)
# Black fins, their edges machined bright.
water_barrel(b, (0.460, 0.120), 16, 0.160, (0.164, 0.188), 0.028, BLACK, cast, ribs=7, rib=(0x9a9b9d, dict(rough=0.24, metal=0.88)), cam=(0x2c2c30, dict(rough=0.35, metal=0.55)))
radiator(b, (0.67, 0.377), -16, (0.242, 0.205))
b.tube([(0.088, 0.745, 0.345), (0.094, 0.755, 0.28), (0.066, 0.715, 0.20)], 0.0130, RUBBER, 12, smooth=6, rough=0.7)
b.tube([(-0.092, 0.59, 0.392), (-0.102, 0.52, 0.34), (-0.108, 0.44, 0.215)], 0.0130, RUBBER, 12, smooth=6, rough=0.7)
loom(b, [(0.02, 0.91, 0.37), (0.060, 0.84, 0.31), (0.100, 0.755, 0.20), (0.118, 0.70, 0.04), (0.118, 0.68, -0.12)])
dress(b, [], (0.685, 0.188), (0.665, 0.03))
# Short upswept can with two tips.
hot(b, [(-0.03, 0.665, 0.28), (-0.05, 0.62, 0.345), (-0.085, 0.48, 0.35), (-0.115, 0.34, 0.26), (-0.135, 0.265, 0.10), (-0.145, 0.27, -0.08), (-0.155, 0.32, -0.19)], 0.021, 0xa89f92, 11, finish=dict(rough=0.28, metal=0.88))
b.lathe([(0.0, 0.0), (0.022, 0.0), (0.046, 0.05), (0.055, 0.12), (0.055, 0.30), (0.049, 0.325), (0, 0.327)], (-0.156, 0.305, -0.165), (-0.05, 0.42, -1), BLACK, 20, rough=0.35, metal=0.55)
tip = Vector((-0.156, 0.305, -0.165)) + Vector((-0.05, 0.42, -1)).normalized() * 0.32
for d in (0.021, -0.021):
    b.lathe([(0.018, -0.01), (0.018, 0.05), (0.0145, 0.05), (0.0135, 0.0), (0, 0.0)], tip + Vector((0, d * 0.9, d * 0.4)), (-0.05, 0.42, -1), 0xc9c8c4, 12, rough=0.2, metal=0.9)
b.cut(slab(0.16, 0.064, 0.014), [[(x + dx, y) for x, y in slab(0.007, 0.036, 0.0033, 4)] for dx in (-0.045, -0.027, -0.009, 0.009, 0.027, 0.045)], 0.006, (-0.222, 0.385, -0.325), (-1, 0, 0), 0xb9b8b4, bevel=0.0015, up=(0, 1, 0.42), rough=0.28, metal=0.88)
for d in (-0.066, 0.066):
    bolts(b, (-0.225, 0.385 - d * 0.387, -0.325 + d * 0.922), (-1, 0, 0), 0, 1, 0.0062, 0.005)
band_clamp(b, (-0.1545, 0.313, -0.178), (-0.07, 0.42, -0.9), 0.0230)
pegs(b, 0.355, -0.06, 0.178, rear=(0.47, -0.39))
chain(b, AXR, -0.09, 0.36, 0.088)
b.tube([(0.1, 0.28, -0.08), (0.135, 0.205, -0.17), (0.145, 0.175, -0.26)], 0.0095, BLACK, 6, **fr)

f = Kit('handlebar_fork', 0.66)
K.legs(f, 0.955, GOLD, dict(rough=0.28, metal=0.8), usd=True, low_col=BLACK, low_fin=black, r=0.032)
fender(f, AXF, 0.334, 0.066, 62, 140, 0.04, 9, stripes=False)
for s in (-1, 1):
    f.tube([(s * 0.085, 0.36, 0.69), arc(AXF, 0.33, 104, s * 0.066)], 0.007, BLACK, 5, **fr)
HL = Vector((0, 0.885, 0.545))
f.lathe([(0.0, -0.10), (0.045, -0.097), (0.078, -0.07), (0.093, -0.02), (0.097, 0.018), (0.092, 0.03), (0.084, 0.028)], HL, (0, -0.05, 1), BLACK, 28, **black)
# Daytime running light: a bar across the lens is what you notice first.
f.box((0.15, 0.009, 0.012), HL + Vector((0, 0.0, 0.036)), BLACK, rough=0.4)
for s in (-1, 1):
    f.box((0.014, 0.09, 0.09), (s * 0.095, 0.89, 0.48), BLACK, x=-24, bevel=0.004, **fr)
    blinker(f, s, (0.09, 0.825, 0.47), (0.155, 0.82, 0.49), 0.018)
BARS = Bars(f, [(0, 1.012, 0.355), (0.09, 1.013, 0.355), (0.17, 1.035, 0.345), (0.28, 1.04, 0.305), (0.40, 1.022, 0.235)], BLACK, black, 0.0125, bar_end=0.045, lever=(0x2a2a2d, black), hose=(0.055, 0.87, 0.435))
risers(f, (0.045,), (0.960, 0.364), (1.0125, 0.355), r=0.0135)
ignition(f, (0.0, 0.972, 0.402), (0, 0.92, -0.39), fob=0x202023)
CLOCK = dial(f, (0.012, 1.016, 0.445), (0, 0.8, -0.6), 0.056, BLACK, fr, face=0x14181d, ink=0xf0ece0, top=180, hand=0xe08a2c)
f.box((0.075, 0.03, 0.02), (-0.085, 1.005, 0.445), 0x12161b, x=-36, bevel=0.005, rough=0.15)
caliper(f, AXF, 0.15, 1, 0.0, up=0.58, col=0x8a6a30)

h = Kit('headlight')
lens(h, HL, (0, -0.05, 1), [(0.085, 0.022), (0.07, 0.034), (0.04, 0.041), (0, 0.043)], led=True)
t = Kit('taillight')
t.box((0.105, 0.03, 0.022), lp + Vector((0, 0, -0.008)), 0xa31212, bevel=0.005, rough=0.2, glow=True)
wf = wheel('front_wheel', AXF, 0.302, 0.112, 1, 'cast', 10, 0x1b1b1e, black, disc=0.15, sidewall=0.7, detail=0.7)
wr = wheel('rear_wheel', AXR, 0.312, 0.15, -1, 'cast', 10, 0x1b1b1e, black, disc=0.115, sidewall=0.66, detail=0.7)
fit = dict(seat=(0.815, -0.25), roll=(1.018, -0.60), bars=BARS, peg=(0.178, 0.368, -0.06), knee=0.226)
extras = [
    saddlebags((0.225, 0.66, -0.50), 0.25),
    topbox((0.925, -0.86), (0.08, 0.84, -0.64)),
    guard((0.09, 0.66, 0.32), (0.29, 0.50, 0.34), (0.08, 0.34, 0.24)),
    flags((0.25, 1.065, 0.32), 0.006, PIVOT, 0.19, size=0.058),
]
finish('speed400', b, f, wf, wr, h, t, PIVOT, HL, lp, fit, CLOCK, extras)
