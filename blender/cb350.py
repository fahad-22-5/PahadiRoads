"""Honda CB350: upright neo-retro. Long two-tone tank, chrome guards, big finned
barrel, Y-spoke wheels, tuck-and-roll seat and a long polished silencer."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bikekit import *

reset()
# Looked at from a hand's breadth in the garage and from the saddle, so it gets the full treatment.
Kit.hero = 1.19
COAT[:] = [0x28508a, 0xd9dad6]
SEAT = 0x232021
AXF, AXR = (0, 0.336, 0.765), (0, 0.325, -0.676)
PIVOT = (0, 0.99, 0.43)
K = Fork(AXF, 0.44, 0.03, 0.094)

b = Kit('body', 0.51)
# Long tank with a ridge along its shoulder and a silver lower half.
T = Tank([(-0.13, 0.05, 0.875, 0.825), (-0.09, 0.09, 0.912, 0.795), (0.0, 0.118, 0.955, 0.772), (0.10, 0.136, 0.990, 0.762), (0.21, 0.146, 1.008, 0.762),
          (0.31, 0.142, 1.004, 0.775), (0.39, 0.122, 0.975, 0.80), (0.44, 0.065, 0.93, 0.85)], square=2.6, tuck=0.08)
T.skin(b)
T.band(b, lambda u, w: (0.05 + 0.90 * u, 0.12 - 0.62 * w + 0.16 * math.sin(math.pi * u) * (1 - w)), 18, rows=4)
T.band(b, lambda u, w: (0.05 + 0.90 * u, 0.12 + 0.16 * math.sin(math.pi * u) + 0.035 * (w - 0.5)), 18, 0x1b1b1d, paint=False, rough=0.4)
T.patch(b, 0.64, -0.10, 0.085, 0.15, 0.0045, 0xc9a14a, rows=1, rough=0.3, metal=0.6)
filler(b, (0, 1.0075, 0.22))
# Tuck-and-roll seat.
SEAT_ = [(-0.76, 0.07, 0.862, 0.815), (-0.73, 0.118, 0.880, 0.80), (-0.52, 0.136, 0.868, 0.785), (-0.42, 0.14, 0.852, 0.778), (-0.25, 0.138, 0.838, 0.775), (-0.13, 0.10, 0.858, 0.788), (-0.09, 0.06, 0.876, 0.81)]
pad(b, SEAT_, SEAT)
pleats(b, SEAT_, [-0.71 + i * 0.038 for i in range(14)], 0x100e0e)
piping(b, SEAT_, 0x4a4544)
b.tube([(0.125, 0.79, -0.50), (0.142, 0.85, -0.68), (0.115, 0.89, -0.82), (0, 0.897, -0.85), (-0.115, 0.89, -0.82), (-0.142, 0.85, -0.68), (-0.125, 0.79, -0.50)], 0.0105, CHROME, 7, smooth=3, **chrome)
# Bright steel guards.
fender(b, AXR, 0.374, 0.078, 28, 182, 0.05, 15, stripes=False, col=CHROME, finish=chrome)
lp = arc(AXR, 0.398, 142)
b.box((0.10, 0.085, 0.07), lp + Vector((0, 0.0, 0.012)), CHROME, x=-14, bevel=0.018, **chrome)
plate(b, (0.475, -1.055), 14, 'CB')
b.tube([(0, 0.53, -1.03), (0, 0.44, -1.035)], 0.02, BLACK, 5, squash=0.3, **fr)
for s in (-1, 1):
    blinker(b, s, (0.05, 0.595, -0.985), (0.14, 0.60, -0.995), 0.026)

b.tube([(0, 1.04, 0.405), (0, 0.85, 0.493)], 0.031, BLACK, 12, **fr)
for s in (-1, 1):
    b.tube([(s * 0.02, 0.88, 0.45), (s * 0.055, 0.64, 0.40), (s * 0.07, 0.34, 0.33), (s * 0.085, 0.24, 0.20), (s * 0.09, 0.24, -0.10), (s * 0.09, 0.37, -0.19)], 0.0155, BLACK, 8, smooth=3, **fr)
    b.tube([(s * 0.05, 0.79, 0.08), (s * 0.1, 0.77, -0.12), (s * 0.108, 0.77, -0.44), (s * 0.09, 0.79, -0.76)], 0.0125, BLACK, 7, smooth=2, **fr)
    b.tube([(s * 0.09, 0.36, -0.15), (s * 0.108, 0.345, -0.42), (s * 0.112, 0.327, -0.686)], [0.024, 0.02, 0.018], BLACK, 8, smooth=3, squash=0.62, **fr)
    b.tube([(s * 0.1, 0.755, -0.42), (s * 0.08, 0.41, -0.18)], 0.0105, BLACK, 6, **fr)
    shock(b, s, (0.134, 0.75, -0.49), (0.13, 0.365, -0.66), CHROME, 0xb9b8b4)
b.box((0.075, 0.07, 0.54), (0, 0.762, 0.13), BLACK, x=-4, **fr)
side_panel(b, (0.62, -0.255), (0.1, 0.14), 0.12, 0.022, power=3.2, slope=0.08)
b.box((0.165, 0.25, 0.25), (0, 0.61, -0.255), 0x19191b, bevel=0.02, rough=0.7)

# Tall air-cooled single: the fins are the show.
bright = dict(rough=0.34, metal=0.8)
crankcase(b, (0.36, 0.055), 0.19, 0x8f8f8d, dict(rough=0.42, metal=0.75), lugs=((0.30, 0.225), (0.47, -0.15), (0.275, -0.165)))
for s, zc, r in ((-1, 0.125, 0.116), (1, 0.14, 0.108)):
    cover(b, s, 0.095, 0.36, zc, r, -0.062, 0.066, CHROME, dict(rough=0.18, metal=0.94), hub=0x2a2a2c)
barrel(b, (0.478, 0.146), 5, 13, 0.0138, (0.200, 0.214), 0.040, 0x9c9c9a, bright, heads=4, rocker=(0xa5a5a2, dict(rough=0.24, metal=0.9)))
# Oil filler on the right, kick-start boss on the left.
b.lathe([(0.016, 0), (0.016, 0.004), (0.0185, 0.006), (0.0185, 0.016), (0.014, 0.019), (0, 0.019)], (-0.116, 0.452, 0.06), (-1, 0.25, 0), BLACK, 14, rough=0.5)
b.tube([(0, 0.685, 0.07), (0, 0.685, -0.04), (0, 0.675, -0.13)], [0.027, 0.03, 0.036], BLACK, 12, smooth=4, rough=0.6)
dress(b, [], (0.710, 0.164), (0.685, 0.015))
loom(b, [(0.02, 0.975, 0.40), (0.045, 0.90, 0.33), (0.052, 0.775, 0.16), (0.060, 0.765, -0.02), (0.070, 0.755, -0.20)])
loom(b, [(0.05, 0.94, 0.44), (0.078, 0.82, 0.42), (0.104, 0.62, 0.33), (0.118, 0.50, 0.17), (0.112, 0.462, 0.085)], 0.0036, 2)
# Long silencer, level and low.
hot(b, [(-0.02, 0.695, 0.265), (-0.045, 0.69, 0.33), (-0.09, 0.61, 0.385), (-0.13, 0.45, 0.375), (-0.152, 0.32, 0.30), (-0.16, 0.268, 0.17), (-0.163, 0.262, 0.02), (-0.167, 0.268, -0.12)], 0.021)
b.lathe([(0.0, 0.0), (0.022, 0.0), (0.030, 0.03), (0.043, 0.13), (0.049, 0.30), (0.054, 0.66), (0.054, 0.76), (0.046, 0.775), (0.03, 0.77), (0.026, 0.68)], (-0.168, 0.268, -0.10), (0, 0.045, -1), CHROME, 20, **chrome)
band_clamp(b, (-0.167, 0.2675, -0.112), (0, 0.045, -1), 0.0235)
b.box((0.006, 0.090, 0.030), (-0.130, 0.335, -0.47), BLACK, z=20, bevel=0.0015, **fr)
bolts(b, (-0.141, 0.312, -0.47), (-1, 0, 0), 0, 1, 0.007, 0.006)
pegs(b, 0.325, 0.02, 0.18, rear=(0.415, -0.42))
chain(b, AXR, -0.10, 0.325)
b.tube([(0.1, 0.26, -0.06), (0.13, 0.195, -0.17), (0.14, 0.17, -0.28)], 0.0095, BLACK, 6, **fr)

f = Kit('handlebar_fork', 0.48)
K.legs(f, 1.03, CHROME, chrome)
fender(f, AXF, 0.374, 0.064, 48, 176, 0.045, 13, stripes=False, col=CHROME, finish=chrome)
for s in (-1, 1):
    f.tube([(s * 0.07, 0.365, 0.755), arc(AXF, 0.366, 158, s * 0.064)], 0.0045, CHROME, 5, **chrome)
    f.tube([(s * 0.07, 0.40, 0.735), arc(AXF, 0.366, 112, s * 0.064)], 0.0045, CHROME, 5, **chrome)
    # Fork gaiters.
    a, z = K.at(0.60, s * 0.094), K.at(0.52, s * 0.094)
    d = (z - a).normalized()
    f.lathe([(0.026 + 0.009 * (i % 2), i * 0.0115) for i in range(9)], a, d, RUBBER, 12, rough=0.9)
HL = Vector((0, 0.955, 0.595))
f.lathe([(0.0, -0.15), (0.05, -0.143), (0.084, -0.105), (0.101, -0.045), (0.104, 0.01)], HL, (0, -0.03, 1), BLACK, 26, rough=0.2, metal=0.3)
f.lathe([(0.104, 0.002), (0.113, 0.01), (0.114, 0.026), (0.105, 0.037), (0.096, 0.034)], HL, (0, -0.03, 1), CHROME, 26, **chrome)
for s in (-1, 1):
    f.box((0.012, 0.13, 0.07), (s * 0.104, 0.955, 0.53), CHROME, x=-25, bevel=0.004, **chrome)
    blinker(f, s, (0.1, 0.89, 0.53), (0.175, 0.89, 0.55), 0.028)
    # A pair of trumpet horns.
    f.lathe([(0.012, 0), (0.016, 0.03), (0.036, 0.055), (0.038, 0.06), (0.01, 0.03)], (s * 0.055, 0.80, 0.50), (0, -0.05, 1), CHROME, 14, **chrome)
BARS = Bars(f, [(0, 1.09, 0.41), (0.08, 1.092, 0.41), (0.15, 1.142, 0.392), (0.25, 1.16, 0.33), (0.385, 1.125, 0.205)], CHROME, chrome, 0.011,
         mirror=((0.335, 1.315, 0.345), 0.053, CHROME, chrome), hose=(0.05, 0.93, 0.46))
risers(f, (0.05,), (1.035, 0.418), (1.0905, 0.41), CHROME, chrome)
ignition(f, (-0.072, 1.078, 0.462), (0, 0.8, -0.6))
# One big dial with a little screen beside it.
CLOCK = dial(f, (0.02, 1.075, 0.505), (0, 0.8, -0.6), 0.06, top=160, face=0x15171b, ink=0xefeade)
f.box((0.05, 0.035, 0.02), (-0.072, 1.067, 0.523), 0x12161b, x=-36, bevel=0.005, rough=0.15)
caliper(f, AXF, 0.155, 1, 0.0)

h = Kit('headlight')
lens(h, HL, (0, -0.03, 1), [(0.098, 0.028), (0.083, 0.043), (0.048, 0.054), (0, 0.058)])
t = Kit('taillight')
t.box((0.082, 0.062, 0.03), lp + Vector((0, 0.004, -0.034)), 0xa31212, x=-14, bevel=0.01, rough=0.2, glow=True)
wf = wheel('front_wheel', AXF, 0.336, 0.1, 1, 'split', 7, 0x97979a, dict(rough=0.35, metal=0.75), disc=0.155)
wr = wheel('rear_wheel', AXR, 0.325, 0.128, -1, 'split', 7, 0x97979a, dict(rough=0.35, metal=0.75), disc=0.12)
fit = dict(seat=(0.838, -0.25), roll=(1.026, -0.645), bars=BARS, peg=(0.18, 0.338, 0.02), knee=0.212)
extras = [
    saddlebags((0.225, 0.64, -0.56), 0.245),
    topbox((0.925, -0.96), (0.115, 0.89, -0.82)),
    guard((0.03, 0.64, 0.41), (0.3, 0.50, 0.43), (0.08, 0.30, 0.30)),
    flags((0.24, 1.17, 0.34), 0.05, PIVOT, 0.2),
]
finish('cb350', b, f, wf, wr, h, t, PIVOT, HL, lp, fit, CLOCK, extras)
