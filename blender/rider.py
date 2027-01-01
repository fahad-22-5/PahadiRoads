"""The traveller: one rider for every motorcycle. Belted waxed-canvas jacket,
leather gloves, jeans, lace-up boots, a full-face helmet and a canvas rucksack.

Modelled sitting on the Classic 350. The game gives this body a skeleton and
bends it to fit each bike, so arms, legs, boots and hands are modelled once, for
the left, and mirrored there. Hands are modelled about the grip itself: x runs
out along the bar, y is up and z is ahead, with the middle of the grip at 0."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bikekit import *
from mathutils import noise

reset()
# Ridden behind all day, so as finely made as the bike.
Kit.hero = 1.5
FINE = 3
JACKET, HIDE, TRIM = 0x4a3020, 0x2c1c14, 0x3a2617
DENIM, FADED, STITCH = 0x3a434f, 0x4e5863, 0xb98a4c
GLOVE, PALM = 0x3d281b, 0x271a14
BOOT, SOLE = 0x4a2b1a, 0x171412
CANVAS, STRAP, BRASS = 0x565c3a, 0x5b3822, 0xb58c3c
SCARF, CREAM = 0x8a2a24, 0xe9e0c9
wax = dict(rough=0.78, paint='canvas')
jean = dict(rough=0.88, paint='denim')
hide = dict(rough=0.52, paint='leather')
wool = dict(rough=0.92)
brass = dict(rough=0.32, metal=0.85)

# Joints of the seated pose. src/bike/Rider.ts has the same numbers.
SHOULDER, ELBOW_POLE, WRIST = Vector((0.186, 1.342, -0.10)), Vector((0.75, -0.65, -0.25)), Vector((0.305, 1.135, 0.20))
ELBOW = bend(SHOULDER, WRIST, 0.285, 0.25, ELBOW_POLE)
HIP, KNEE, ANKLE = Vector((0.092, 0.868, -0.215)), Vector((0.205, 0.80, 0.205)), Vector((0.178, 0.392, 0.0))
print('KIT joints elbow', [round(v, 4) for v in ELBOW])


class Skin:
    """A closed surface at(t, angle, offset) that patches, seams and pockets can lie on."""

    def lay(self, k, n, seg, col, caps=True, t0=0.0, t1=1.0, off=0.0, **kw):
        n, seg = n * FINE, seg * FINE
        k.loft([[self.at(t0 + (t1 - t0) * i / n, -s / seg * TAU, off) for s in range(seg)] for i in range(n + 1)], col, caps=caps, **kw)

    def panel(self, k, t0, t1, p0, p1, nu, nv, off, col, lip=True, **kw):
        """Four-sided piece sewn on: its edges tuck into the cloth below."""
        nu, nv = nu * FINE, nv * FINE
        verts, faces = [], []
        a = 1 if lip else 0
        us = ([0] if lip else []) + [i / nu for i in range(nu + 1)] + ([1] if lip else [])
        vs = ([0] if lip else []) + [j / nv for j in range(nv + 1)] + ([1] if lip else [])
        for j, v in enumerate(vs):
            for i, u in enumerate(us):
                edge = lip and (i in (0, len(us) - 1) or j in (0, len(vs) - 1))
                verts.append(self.at(t0 + (t1 - t0) * u, math.radians(p0 + (p1 - p0) * v), -0.002 if edge else off))
        w = len(us)
        for j in range(len(vs) - 1):
            for i in range(w - 1):
                faces.append([j * w + i, j * w + i + 1, (j + 1) * w + i + 1, (j + 1) * w + i])
        k.add(verts, faces, col, **kw)

    def oval(self, k, tc, pc, rt, rp, off, col, seg=36, **kw):
        verts = [self.at(tc, math.radians(pc), off)]
        for r, o in ((0.55, off), (0.93, off * 0.9), (1.0, -0.002)):
            for s in range(seg):
                a = s / seg * TAU
                verts.append(self.at(tc + rt * r * math.cos(a), math.radians(pc + rp * r * math.sin(a)), o))
        faces = [[0, 1 + s, 1 + (s + 1) % seg] for s in range(seg)]
        for r in range(2):
            o = 1 + r * seg
            faces += [[o + s, o + seg + s, o + seg + (s + 1) % seg, o + (s + 1) % seg] for s in range(seg)]
        k.add(verts, faces, col, **kw)

    def seam(self, k, t0, t1, p, n, col, r=0.0022, off=0.0012, **kw):
        n *= FINE
        k.tube([self.at(t0 + (t1 - t0) * i / n, math.radians(p), off) for i in range(n + 1)], r, col, 4, caps=False, **kw)


def fold(t, a, t0, a0, wide, amp, skew=0.0, spread=1.0):
    """One soft crease ridge across a sleeve: highest at angle a0, fading round the limb."""
    c = math.cos((a - a0) * spread) if abs(math.remainder(a - a0, TAU)) * spread < math.pi / 2 else 0
    return amp * c * math.exp(-((t - t0 - skew * math.remainder(a - a0, TAU)) / wide) ** 2)


def crumple(t, a, long, seed, amp):
    """Small creases that run round a limb, sharp in the valleys, crossing here and there. Strongest where it bends."""
    p = Vector((math.cos(a) * 0.9, math.sin(a) * 0.9, t * long * 13 + seed))
    warp = noise.noise(p * 0.7 + Vector((3, 1, 7))) * 0.8
    r = abs(noise.noise(p + Vector((0, 0, warp)))) + 0.45 * abs(noise.noise(p * 2.1 + Vector((5, 2, warp))))
    return amp * (min(1.0, r * 2.6) - 0.62)


class Limb(Skin):
    """A sleeve or trouser leg. Angle 0 faces `up`, 90 degrees is t x up."""

    def __init__(self, pts, radii, up, folds=(), squash=1.0, n=12):
        self.p = catmull(pts, n)
        self.r = [v.x for v in catmull([(r, 0, 0) for r in radii], n)]
        self.folds, self.squash = folds, squash
        self.long = sum((b - a).length for a, b in zip(self.p, self.p[1:]))
        self.seed = self.p[0].x * 31 + self.p[0].y * 17
        t0 = (self.p[1] - self.p[0]).normalized()
        nrm = Vector(up)
        self.n = []
        for i in range(len(self.p)):
            t = (self.p[min(i + 1, len(self.p) - 1)] - self.p[max(i - 1, 0)]).normalized()
            nrm = (nrm - t * nrm.dot(t)).normalized()
            self.n.append((nrm.copy(), t.cross(nrm)))

    def at(self, t, a, off=0.0):
        f = max(0, min(1, t)) * (len(self.p) - 1)
        i = min(int(f), len(self.p) - 2)
        q = f - i
        c = self.p[i].lerp(self.p[i + 1], q)
        n, b = self.n[i][0].lerp(self.n[i + 1][0], q), self.n[i][1].lerp(self.n[i + 1][1], q)
        r = self.r[i] + (self.r[i + 1] - self.r[i]) * q + off
        for w in self.folds:
            r += fold(t, a, w[0], w[1], w[2] * 1.3, w[3] * 1.35, *w[4:])
        # Cuffs and shoulder seams are sewn flat.
        r += crumple(t, a, self.long, self.seed, 0.0050 * min(1, t * 9, (1 - t) * 9) * (0.55 + 0.45 * math.cos((t - 0.5) * TAU))) if 0 < t < 1 else 0
        return c + (n * math.cos(a) + b * math.sin(a) * self.squash) * r


class Trunk(Skin):
    """The jacket. secs: (y, z, half width, half depth) from the bottom; angle 90 is the chest."""

    def __init__(self, secs, folds=(), lift=0.0, n=3):
        self.s = catmull([(s[0], s[1], s[2]) for s in secs], n)
        self.d = [v.x for v in catmull([(s[3], 0, 0) for s in secs], n)]
        self.folds, self.lift = folds, lift

    def at(self, t, a, off=0.0):
        f = max(0, min(1, t)) * (len(self.s) - 1)
        i = min(int(f), len(self.s) - 2)
        q = f - i
        s = self.s[i].lerp(self.s[i + 1], q)
        d = self.d[i] + (self.d[i + 1] - self.d[i]) * q
        for w in self.folds:
            off += fold(t, a, *w)
        off += crumple(t, a * 1.0, 0.6, 4.2, 0.0055 * max(0.0, min(1, t * 8, (1 - t) * 8)))
        c, sn = math.cos(a), math.sin(a)
        x = math.copysign(abs(c) ** 0.86, c) * (s.z + off)
        front = sn * (d + off)
        return Vector((x, s.x + sn * 0.014 + self.lift * (1 - t) * max(0, sn) ** 1.5, s.y + front))


def pillow(k, size, at, col, x=0, y=0, z=0, seg=12, rings=7, soft=0.45, sag=0.0, **kw):
    """A stuffed box: canvas pulled round by what is inside it."""
    verts, faces = [], []
    p = lambda v, e: math.copysign(abs(v) ** e, v)
    for i in range(rings + 1):
        e = -math.pi / 2 + math.pi * i / rings
        for s in range(seg):
            a = -s / seg * TAU
            u, v, w = p(math.cos(e), soft) * p(math.cos(a), soft), p(math.sin(e), soft), p(math.cos(e), soft) * p(math.sin(a), soft)
            verts.append(Vector((u * size[0] / 2 * (1 + sag * -v), v * size[1] / 2, w * size[2] / 2 * (1 + sag * -v))))
    for i in range(rings):
        for s in range(seg):
            t = (s + 1) % seg
            faces.append([i * seg + s, i * seg + t, (i + 1) * seg + t, (i + 1) * seg + s])
    k.add(verts, faces, col, m=place(at, x, y, z), **kw)


def buckle(k, at, x=0, y=0, w=0.026, h=0.02):
    k.box((w, h, 0.005), at, BRASS, x=x, y=y, bevel=0.0015, **brass)
    k.box((w * 0.6, h * 0.5, 0.0062), at, HIDE, x=x, y=y, rough=0.6)


# ------------------------------------------------------------------ jacket
j = Kit('rider', 0.7)
D = math.radians
COAT_ = Trunk([(0.985, -0.248, 0.157, 0.112), (1.05, -0.228, 0.161, 0.116), (1.12, -0.201, 0.170, 0.121), (1.20, -0.168, 0.183, 0.123), (1.27, -0.139, 0.193, 0.119),
               (1.325, -0.118, 0.188, 0.107), (1.367, -0.102, 0.160, 0.092), (1.40, -0.088, 0.118, 0.079), (1.428, -0.077, 0.082, 0.07), (1.442, -0.071, 0.070, 0.065)],
              folds=[(0.10, D(60), 0.035, 0.007, 0.05), (0.16, D(120), 0.04, 0.007, -0.05), (0.25, D(35), 0.04, 0.006, 0.08), (0.27, D(150), 0.04, 0.006, -0.08),
                     (0.12, D(-90), 0.04, 0.006, 0, 0.7), (0.24, D(-60), 0.04, 0.005, 0.05), (0.42, D(20), 0.05, 0.005, 0.12), (0.42, D(160), 0.05, 0.005, -0.12)])
COAT_.lay(j, 16, 20, JACKET, **wax)
# Yoke over the shoulders, a cream band across the chest and back, storm flap and pockets.
for s in (0, 180):
    COAT_.panel(j, 0.60, 0.80, s - 42 if s else -42, s + 42 if s else 42, 3, 5, 0.0035, HIDE, **hide)
COAT_.panel(j, 0.435, 0.485, 0, 360, 1, 20, 0.0035, CREAM, lip=False, rough=0.55)
COAT_.panel(j, 0.0, 0.93, 83, 97, 7, 1, 0.0045, JACKET, **wax)
COAT_.seam(j, 0.01, 0.92, 90, 9, BRASS, 0.002, 0.0055, **brass)
for i in range(5):
    j.ball(COAT_.at(0.1 + i * 0.17, D(84), 0.007), 0.0048, BRASS, 6, 4, **brass)
for p0, p1 in ((44, 74), (106, 136)):
    COAT_.panel(j, 0.52, 0.66, p0, p1, 1, 2, 0.008, JACKET, **wax)
    COAT_.panel(j, 0.625, 0.68, p0 - 2, p1 + 2, 1, 2, 0.0125, TRIM, **hide)
    COAT_.panel(j, 0.16, 0.36, p0 - 6, p1, 2, 2, 0.009, JACKET, **wax)
    COAT_.panel(j, 0.32, 0.39, p0 - 8, p1 + 2, 1, 2, 0.0135, TRIM, **hide)
    m = (p0 + p1) / 2
    for t in (0.637, 0.335):
        j.ball(COAT_.at(t, D(m), 0.014), 0.005, BRASS, 6, 4, **brass)
for p in (10, 170):
    COAT_.seam(j, 0.02, 0.55, p, 8, TRIM, **hide)
# Stand-up collar with a red scarf stuffed inside and its tail over the shoulder.
RIM = [(math.cos(a) * 1.0, math.sin(a)) for a in [-s / 16 * TAU for s in range(16)]]
ring = lambda y, z, w, d, dip=0.0: [Vector((c * w, y - max(0, sn) * dip, z + sn * d)) for c, sn in RIM]
j.loft([ring(1.415, -0.082, 0.083, 0.074), ring(1.447, -0.071, 0.079, 0.074, 0.012), ring(1.468, -0.063, 0.082, 0.078, 0.03), ring(1.466, -0.063, 0.074, 0.070, 0.03), ring(1.43, -0.073, 0.066, 0.062)], HIDE, caps=False, **hide)
rag = random.Random(3)
j.loft([[v * 1.0 + Vector(((rag.random() - 0.5) * 0.007, (rag.random() - 0.5) * 0.008, (rag.random() - 0.5) * 0.007)) for v in ring(y, z, w, d, 0.016)]
        for y, z, w, d in ((1.44, -0.07, 0.066, 0.062), (1.462, -0.063, 0.073, 0.071), (1.478, -0.058, 0.070, 0.068), (1.49, -0.053, 0.074, 0.071), (1.506, -0.049, 0.066, 0.064), (1.525, -0.043, 0.06, 0.06))], SCARF, **wool)
j.tube([(0.035, 1.462, -0.125), (0.062, 1.415, -0.178), (0.082, 1.345, -0.238), (0.088, 1.25, -0.285)], [0.022, 0.03, 0.03, 0.022], SCARF, 8, smooth=3, squash=0.3, **wool)
for i in range(5):
    j.tube([(0.072 + i * 0.008, 1.255, -0.283), (0.070 + i * 0.009, 1.215, -0.297)], 0.0018, SCARF, 3, caps=False, **wool)

# ------------------------------------------------------------------ rucksack, riding on the shoulders
p = Kit('rider_pack', 0.5)
pillow(p, (0.285, 0.38, 0.15), (0, 1.17, -0.375), CANVAS, x=17, sag=0.05, **wax)
pillow(p, (0.225, 0.15, 0.07), (0, 1.085, -0.465), 0x4c5234, x=17, seg=10, rings=5, **wax)
for s in (-1, 1):
    pillow(p, (0.07, 0.2, 0.11), (s * 0.155, 1.105, -0.375), 0x4c5234, x=17, seg=8, rings=5, **wax)
# The lid flops over the top, and leather straps hold it down.
def lid(u, v):
    a = u * 2 - 1
    q = place((0, 1.17, -0.375), 17) @ Vector((a * 0.138, 0.187 - 0.012 * a * a + 0.012 * math.sin(v * math.pi) - max(0, v - 0.72) * 0.40, 0.082 - 0.175 * min(1, v / 0.75) - max(0, v - 0.75) * 0.03))
    return (q.x, q.y - (0.052 * abs(a) ** 3), q.z)
p.sheet(lid, 6, 7, 0x4c5234, **wax)
for s in (-1, 1):
    A = place((s * 0.072, 1.17, -0.375), 17)
    p.tube([A @ Vector((0, 0.2, -0.02)), A @ Vector((0, 0.165, -0.092)), A @ Vector((0, 0.06, -0.088)), A @ Vector((0, 0.0, -0.105)), A @ Vector((0, -0.10, -0.128)), A @ Vector((0, -0.17, -0.09))], 0.011, STRAP, 6, smooth=2, squash=0.24, **hide)
    buckle(p, A @ Vector((0, 0.035, -0.098)), x=17)
    buckle(p, A @ Vector((0, -0.045, -0.128)), x=17)
    # Shoulder straps, flat against the chest.
    path = [COAT_.at(t, D(a if s > 0 else 180 - a), 0.010) for t, a in ((0.70, -72), (0.78, -45), (0.80, 20), (0.70, 55), (0.52, 50), (0.34, 34), (0.22, 8), (0.18, -30))]
    p.tube([Vector((s * 0.09, 1.31, -0.30))] + path + [Vector((s * 0.12, 1.02, -0.36))], 0.0195, 0x4c5234, 8, smooth=3, squash=0.32, **wax)
    q = COAT_.at(0.52, D(50 if s > 0 else 130), 0.018)
    buckle(p, q, x=-18, y=s * 24, w=0.036)
# Bedroll straps left empty would look odd: a tin mug hangs from one instead.
MUG = Vector((-0.17, 1.03, -0.47))
p.lathe([(0, -0.036), (0.033, -0.036), (0.036, -0.03), (0.037, 0.034), (0.039, 0.037), (0.035, 0.036), (0.034, -0.03), (0, -0.031)], MUG, (0.25, 1, -0.2), CREAM, 14, rough=0.25)
p.lathe([(0.0385, 0.034), (0.0395, 0.038), (0.0355, 0.0375)], MUG, (0.25, 1, -0.2), 0x24406e, 14, rough=0.25)
p.tube([MUG + Vector((-0.036, 0.024, 0)), MUG + Vector((-0.062, 0.02, -0.004)), MUG + Vector((-0.06, -0.018, -0.002)), MUG + Vector((-0.034, -0.02, 0))], 0.004, CREAM, 5, smooth=3, rough=0.25)

# ------------------------------------------------------------------ bedroll, on the pillion
r = Kit('rider_roll', 0.5)
N = 12
spiral = lambda x, g: [Vector((x, (0.108 + g + 0.004 * math.sin(a * 5 + 4)) * math.sin(a), (0.112 + g) * math.cos(a))) for a in [s / N * TAU for s in range(N)]]
r.loft([spiral(-0.262, -0.03), spiral(-0.268, -0.008), spiral(-0.245, 0.003), spiral(-0.15, -0.004), spiral(-0.135, -0.009), spiral(-0.12, -0.003), spiral(0, 0.005), spiral(0.12, -0.003), spiral(0.135, -0.009), spiral(0.15, -0.004), spiral(0.245, 0.003), spiral(0.268, -0.008), spiral(0.262, -0.03)], 0x7b7446, **wax)
for s in (-1, 1):
    # The rolled end: rings of blanket and mat.
    for i, (g, c) in enumerate(((0.094, 0x57512f), (0.066, 0x6d673f), (0.036, 0x57512f))):
        r.lathe([(g, 0), (g * 0.9, 0.006), (max(0.0, g - 0.03), 0.002)], (s * 0.263, 0, 0), (s, 0, 0), c, 24, **wool)
    r.loft([spiral(s * 0.135 - s * 0.018, -0.004), spiral(s * 0.135 - s * 0.014, 0.0015), spiral(s * 0.135 + s * 0.014, 0.0015), spiral(s * 0.135 + s * 0.018, -0.004)], STRAP, caps=False, **hide)
    buckle(r, (s * 0.135, 0.068, -0.088), x=42, w=0.036, h=0.03)

# ------------------------------------------------------------------ hips and the skirt of the jacket: seen looking down
l = Kit('rider_lap', 0.8)
HIPS = Trunk([(0.80, -0.27, 0.12, 0.10), (0.84, -0.265, 0.158, 0.122), (0.905, -0.258, 0.166, 0.127), (0.97, -0.25, 0.150, 0.110)])
HIPS.lay(l, 4, 14, DENIM, **jean)
SKIRT = Trunk([(0.868, -0.262, 0.188, 0.146), (0.90, -0.258, 0.182, 0.140), (0.95, -0.251, 0.168, 0.124), (0.992, -0.245, 0.158, 0.114), (1.02, -0.238, 0.157, 0.112)], lift=0.055,
              folds=[(0.3, D(50), 0.16, 0.008, 0.3), (0.35, D(130), 0.16, 0.008, -0.3), (0.3, D(-60), 0.16, 0.007, 0.2), (0.3, D(-120), 0.16, 0.007, -0.2)])
SKIRT.lay(l, 7, 20, JACKET, **wax)
SKIRT.panel(l, 0.0, 0.06, 0, 360, 1, 20, 0.002, TRIM, lip=False, **hide)
SKIRT.panel(l, 0.0, 0.9, 83, 97, 6, 1, 0.0045, JACKET, **wax)
SKIRT.panel(l, 0.70, 0.94, 0, 360, 1, 20, 0.0065, HIDE, lip=False, **hide)
BK = SKIRT.at(0.82, D(90), 0.012)
buckle(j, BK, x=-12, w=0.05, h=0.042)
SKIRT.panel(l, 0.70, 0.90, 100, 124, 1, 3, 0.0085, STRAP, **hide)

# ------------------------------------------------------------------ left sleeve
a = Kit('rider_arm', 0.8)
inner = (WRIST - SHOULDER).cross(Vector((0, 0, 1)))
SLEEVE = Limb([Vector((0.10, 1.352, -0.108)), Vector((0.15, 1.352, -0.106)), SHOULDER + Vector((0.012, -0.004, 0)), SHOULDER.lerp(ELBOW, 0.5) + Vector((0.004, 0, 0)), SHOULDER.lerp(ELBOW, 0.88), ELBOW + Vector((0.004, -0.006, -0.004)), ELBOW.lerp(WRIST, 0.16), ELBOW.lerp(WRIST, 0.55), ELBOW.lerp(WRIST, 0.88), WRIST],
              [0.060, 0.072, 0.0725, 0.0615, 0.0565, 0.057, 0.0565, 0.050, 0.042, 0.040], (0, 1, 0.2), squash=0.94,
              folds=[(0.30, D(-70), 0.022, 0.007, 0.05), (0.37, D(70), 0.022, 0.006, -0.05), (0.44, D(-100), 0.02, 0.006, 0.04), (0.50, D(20), 0.018, 0.0085, 0.03), (0.545, D(-20), 0.016, 0.0085, -0.03),
                     (0.59, D(30), 0.018, 0.008, 0.03), (0.66, D(-60), 0.022, 0.006, 0.04), (0.74, D(100), 0.022, 0.0055, -0.04), (0.82, D(-20), 0.016, 0.0055, 0.03), (0.87, D(120), 0.014, 0.006, 0.02), (0.915, D(0), 0.012, 0.0055, -0.02), (0.945, D(180), 0.012, 0.005, 0.02)])
SLEEVE.lay(a, 30, 13, JACKET, **wax)
# A leather cuff with a strap, and the seam down the back.
SLEEVE.panel(a, 0.945, 1.0, 0, 360, 1, 14, 0.0035, HIDE, lip=False, **hide)
SLEEVE.panel(a, 0.955, 0.985, -30, 95, 1, 7, 0.0075, STRAP, **hide)
a.ball(SLEEVE.at(0.97, D(78), 0.009), 0.0055, BRASS, 7, 4, **brass)
SLEEVE.seam(a, 0.24, 0.94, 118, 12, TRIM, 0.0017, 0.001, **hide)
# Inside of the cuff, so the sleeve looks hollow where the glove goes in.
a.cyl(WRIST + (WRIST - ELBOW).normalized() * 0.001, WRIST - ELBOW, 0.036, 0.002, 0x120c08, 14, rough=0.95)

# ------------------------------------------------------------------ left leg
g = Kit('rider_leg')
LEG = Limb([HIP + Vector((-0.012, -0.004, -0.05)), HIP, HIP.lerp(KNEE, 0.5) + Vector((0.004, 0.018, 0)), HIP.lerp(KNEE, 0.86) + Vector((0, 0.012, 0)), KNEE + Vector((0, -0.012, -0.012)), KNEE.lerp(ANKLE, 0.18) + Vector((0, 0, 0.012)), KNEE.lerp(ANKLE, 0.5) + Vector((0, 0, -0.014)), KNEE.lerp(ANKLE, 0.8) + Vector((0, 0, -0.004)), ANKLE + Vector((0, 0.028, 0.002))],
           [0.096, 0.100, 0.087, 0.075, 0.070, 0.065, 0.063, 0.057, 0.0585], (0, 1, 0),
           folds=[(0.10, D(20), 0.018, 0.010, 0.05), (0.16, D(-20), 0.018, 0.010, -0.05), (0.23, D(30), 0.02, 0.007, 0.05), (0.40, D(160), 0.018, 0.007, 0.03), (0.455, D(200), 0.016, 0.009, -0.03), (0.50, D(170), 0.016, 0.010, 0.02), (0.55, D(190), 0.016, 0.008, 0.02),
                  (0.70, D(90), 0.02, 0.005, 0.04), (0.80, D(-60), 0.016, 0.006, 0.04), (0.86, D(60), 0.014, 0.0075, -0.03), (0.905, D(-20), 0.012, 0.008, 0.03), (0.945, D(120), 0.012, 0.0075, 0.02)])
LEG.lay(g, 30, 13, DENIM, **jean)
LEG.oval(g, 0.46, 0, 0.115, 58, 0.006, FADED, 12, **jean)
LEG.seam(g, 0.05, 0.95, 88, 12, STITCH, 0.0013, 0.0012, rough=0.8)
# Turn-up over the boot.
LEG.panel(g, 0.93, 0.995, 0, 360, 1, 14, 0.0055, FADED, lip=False, **jean)

# ------------------------------------------------------------------ left boot; the peg is under the ball of the foot
o = Kit('rider_boot')
F = Vector((0.198, 0.351, 0.055))


def last(y, grow, heel=0.0, toe=0.0, n=16):
    """Outline of a foot at height y above the sole."""
    out = []
    for q in range(n):
        t = q / n * TAU
        c, s_ = math.cos(t), math.sin(t)
        z = s_ * (0.142 + grow) * (1 - toe / 0.142 if s_ > 0 else 1 - heel / 0.142)
        w = 0.043 + grow + 0.005 * math.sin(s_ * 2.2) - 0.006 * max(0, -s_)
        out.append(Vector((F.x + math.copysign(abs(c) ** 0.75, c) * w + 0.006 * max(0, s_), F.y + y, F.z + z)))
    return out


o.loft([last(-0.004, 0.0), last(0.004, 0.004), last(0.013, 0.0045), last(0.018, 0.002)], SOLE, rough=0.92)
o.box((0.074, 0.017, 0.07), (F.x - 0.002, F.y - 0.010, F.z - 0.103), SOLE, bevel=0.005, rough=0.92)
o.loft([last(0.017, 0.0045), last(0.021, 0.0045)], STITCH, caps=False, rough=0.7)
up = lambda y, g_, h, t_, sq: [Vector((F.x + (v.x - F.x) * sq, v.y, v.z)) for v in last(y, g_, h, t_)]
o.loft([last(0.02, 0.0005), last(0.038, 0.001, 0.001, 0.002), up(0.055, -0.003, 0.003, 0.028, 0.95), up(0.072, -0.008, 0.008, 0.070, 0.90), up(0.090, -0.010, 0.030, 0.096, 0.90), up(0.108, -0.009, 0.050, 0.094, 0.98), up(0.135, -0.006, 0.071, 0.093, 1.06), up(0.165, -0.004, 0.090, 0.082, 1.08)], BOOT, **hide)
# Toe cap, heel counter and laces.
o.loft([[v + Vector((0, 0, 0.0)) for v in up(0.022, 0.0025, 0.002, 0.001, 1.01)][:9], up(0.046, 0.0015, 0.003, 0.005, 0.99)[:9], up(0.060, -0.004, 0.004, 0.022, 0.92)[:9]], HIDE, caps=False, **hide)
for i in range(5):
    z = F.z + 0.052 - i * 0.0175
    y = F.y + 0.0705 + i * 0.0108 + (0.012 if i > 3 else 0)
    o.tube([(F.x - 0.026, y - 0.005, z - 0.004), (F.x + 0.003, y + 0.004, z + 0.004), (F.x + 0.031, y - 0.005, z - 0.004)], 0.0026, 0xb9a070, 4, smooth=1, rough=0.85)

# ------------------------------------------------------------------ left glove, closed round the grip
h = Kit('rider_hand', 0.8)
f = Kit('rider_pinch')
FINGERS = [(-0.034, 0.0104, 0.0), (-0.0115, 0.0110, 0.0015), (0.0115, 0.0106, 0.0), (0.0325, 0.0094, -0.003)]


def oval_ring(x, y, z, w, t, tilt=0.0, n=14):
    c_, s_ = math.cos(tilt), math.sin(tilt)
    out = []
    for q in range(n):
        an = -q / n * TAU
        u, v = math.copysign(abs(math.cos(an)) ** 0.8, math.cos(an)) * w, math.copysign(abs(math.sin(an)) ** 0.8, math.sin(an)) * t
        out.append(Vector((x + u, y + v * c_, z + v * s_)))
    return out


# Wrist, back of the hand and the row of knuckles.
h.loft([oval_ring(-0.003, 0.028, -0.128, 0.0325, 0.0290), oval_ring(-0.003, 0.0285, -0.112, 0.0345, 0.0300), oval_ring(-0.003, 0.029, -0.098, 0.0315, 0.0255), oval_ring(-0.0025, 0.0295, -0.082, 0.0335, 0.0245), oval_ring(-0.002, 0.031, -0.062, 0.0395, 0.0235),
        oval_ring(-0.0015, 0.033, -0.042, 0.0435, 0.0215), oval_ring(-0.001, 0.0355, -0.022, 0.0455, 0.0185), oval_ring(-0.001, 0.0365, -0.005, 0.0452, 0.0160), oval_ring(-0.001, 0.034, 0.008, 0.0435, 0.0125)], GLOVE, **hide)
# Heel of the palm against the grip, and the ball of the thumb.
h.ball((0.018, 0.012, -0.030), (0.026, 0.017, 0.017), PALM, 10, 6, x=20, **hide)
h.ball((-0.030, 0.014, -0.046), (0.0165, 0.0165, 0.030), GLOVE, 10, 7, y=-14, x=14, **hide)
# Cuff with a pull strap, piping, and raised seams running to the knuckles.
h.loft([oval_ring(-0.003, 0.0285, -0.113, 0.0355, 0.0310), oval_ring(-0.003, 0.0288, -0.110, 0.0368, 0.0322), oval_ring(-0.003, 0.0288, -0.094, 0.0345, 0.0285), oval_ring(-0.003, 0.0288, -0.092, 0.0325, 0.0265)], PALM, caps=False, **hide)
h.box((0.034, 0.004, 0.015), (0.006, 0.0590, -0.101), STRAP, x=8, bevel=0.0012, **hide)
h.ball((0.018, 0.0608, -0.101), (0.0042, 0.002, 0.0042), BRASS, 7, 4, **brass)
for x0, x1 in ((-0.0085, -0.023), (0.0, 0.0), (0.0085, 0.022)):
    h.tube([(x0, 0.0542, -0.084), (x0 * 0.6 + x1 * 0.4, 0.0545, -0.058), (x1, 0.0545, -0.020), (x1, 0.0515, -0.004)], 0.0013, PALM, 3, smooth=2, caps=False, **hide)
# Padding over the knuckles.
for x, rad, dy in FINGERS:
    h.ball((x, 0.0455 + dy, 0.0015), (rad * 1.02, 0.0085, 0.0145), HIDE, 8, 5, x=16, **hide)


def finger(k, x, rad, dy, path, tip):
    pts = [(x * (1 - 0.10 * i / (len(path) - 1)), y + dy, z) for i, (y, z) in enumerate(path)]
    n = len(pts)
    rr = [rad * v for v in (1.0, 1.04, 0.96, 1.04, 0.92, 0.95, 0.86, 0.5)][:n]
    k.tube(pts, rr, GLOVE, 8, smooth=2, **hide)
    # Seams across the backs of the joints.
    for i in (2, 4):
        a0, a1 = Vector(pts[i]), Vector(pts[i + 1])
        t = (a1 - Vector(pts[i - 1])).normalized()
        k.lathe([(rr[i] * 1.0, -0.0018), (rr[i] * 1.09, 0), (rr[i] * 1.0, 0.0018)], a0, t, PALM, 8, **hide)
    k.ball(pts[-1], rad * 0.80, tip, 8, 4, **hide)


GRIPPED = [(0.037, -0.006), (0.0385, 0.010), (0.0315, 0.0235), (0.0185, 0.0325), (0.001, 0.0325), (-0.0145, 0.0255), (-0.0245, 0.013), (-0.0265, 0.001)]
COVERING = [(0.037, -0.006), (0.0385, 0.011), (0.0355, 0.027), (0.0285, 0.0425), (0.0185, 0.0545), (0.006, 0.0615), (-0.0065, 0.0625), (-0.0165, 0.0575)]
for x, rad, dy in FINGERS[2:]:
    finger(h, x, rad, dy, GRIPPED, PALM)
# Two fingers always cover the lever; the game pulls them in.
for x, rad, dy in FINGERS[:2]:
    finger(f, x, rad, dy, COVERING, PALM)
# Thumb round the inside of the grip.
h.tube([(-0.027, 0.018, -0.058), (-0.040, 0.010, -0.038), (-0.049, -0.004, -0.021), (-0.049, -0.019, -0.006), (-0.042, -0.0275, 0.009), (-0.034, -0.028, 0.020)], [0.0145, 0.0138, 0.0122, 0.0118, 0.0105, 0.0085], GLOVE, 9, smooth=2, **hide)
h.ball((-0.034, -0.028, 0.020), 0.0084, PALM, 7, 4, **hide)
h.lathe([(0.0122, -0.0018), (0.0131, 0), (0.0122, 0.0018)], (-0.0492, -0.006, -0.019), (0, -0.7, 0.7), PALM, 10, **hide)

# ------------------------------------------------------------------ helmet: its own node, so the head can stay level
d = Kit('rider_head', 0.8)
C = Vector((0, 1.592, -0.02))
WHITE_, RED, GOLD = 0xeee4cc, 0xa8322b, 0xc08a2e


def dome(az, el, k_=1.0):
    """Azimuth 0 = face, elevation up from the ears. The chin bar juts out."""
    ca, ce = math.cos(az), math.cos(el)
    x, y, z = math.sin(az) * ce * 0.127, math.sin(el) * 0.142, ca * ce * 0.150
    jaw = max(0, ca) ** 1.6 * math.exp(-((el + 0.55) / 0.42) ** 2)
    z += 0.030 * jaw
    x *= 1 - 0.05 * jaw - 0.07 * max(0, -math.sin(el)) ** 2
    # The back of the shell flicks out a little above the neck.
    z -= 0.010 * max(0, -ca) * math.exp(-((el + 0.55) / 0.3) ** 2)
    return C + Vector((x, y, z)) * k_


def shell(a0, a1, e0, e1, grow, col, nu, nv, lip=False, **kw):
    def fn(u, v):
        edge = lip and (u in (0, 1) or v in (0, 1))
        return dome(math.radians(a0 + (a1 - a0) * u), math.radians(e0 + (e1 - e0) * v), 1 if edge else 1 + grow)
    d.sheet(fn, nu, nv, col, **kw)


# Shell with a real opening for the eyes.
NU, NV = 28, 14
E0, E1 = -46.0, 90.0
port = lambda az, el: abs(az) < 66 and -15 < el < 24
verts, faces = [], []
for jj in range(NV + 1):
    for ii in range(NU + 1):
        verts.append(dome(math.radians(-180 + 360 * ii / NU), math.radians(E0 + (E1 - E0) * jj / NV)))
for jj in range(NV):
    for ii in range(NU):
        if port(-180 + 360 * (ii + 0.5) / NU, E0 + (E1 - E0) * (jj + 0.5) / NV):
            continue
        faces.append([jj * (NU + 1) + ii, jj * (NU + 1) + ii + 1, (jj + 1) * (NU + 1) + ii + 1, (jj + 1) * (NU + 1) + ii])
d.add(verts, faces, WHITE_, rough=0.18)
# Lining and dark inside behind the visor.
shell(-75, 75, -22, 32, -0.09, 0x0d0d0f, 12, 4, rough=0.95)
shell(-180, 180, -50, -44, 0.012, 0x211a17, 28, 1, rough=0.85)
d.loft([[C + Vector((math.sin(q) * w, y, math.cos(q) * w * 1.12)) for q in [s / 18 * TAU for s in range(12)]] for w, y in ((0.093, -0.106), (0.082, -0.098), (0.075, -0.06))], 0x1a1614, caps=False, rough=0.95)
# Smoked visor, rubber gasket and pivots.
shell(-69, 69, -16, 25.5, 0.028, 0x565e68, 40, 12, rough=0.04, metal=0.95)
for e0, e1 in ((25, 28.5), (-18.5, -15.5)):
    shell(-71, 71, e0, e1, 0.034, 0x1d1d20, 14, 1, rough=0.6)
for s in (-1, 1):
    shell(s * 68, s * 71.5, -18, 28, 0.034, 0x1d1d20, 1, 5, rough=0.6)
    at = dome(math.radians(s * 78), math.radians(5), 1.0)
    d.lathe([(0.024, -0.002), (0.024, 0.006), (0.019, 0.0095), (0, 0.0105)], at, (s, 0.05, 0.1), 0x26262a, 16, rough=0.4)
    d.lathe([(0.008, 0), (0.008, 0.013), (0, 0.0135)], at, (s, 0.05, 0.1), ALLOY, 8, **alloy)
    # Racing stripes over the crown, edged in gold.
    shell(s * 7, s * 17, 31, 86, 0.013, RED, 1, 8, rough=0.2)
    shell(180 - s * 17, 180 - s * 7, -32, 86, 0.013, RED, 1, 10, rough=0.2)
    shell(s * 18.5, s * 20.5, 31, 82, 0.013, GOLD, 1, 8, rough=0.25, metal=0.4)
    shell(180 - s * 20.5, 180 - s * 18.5, -32, 82, 0.013, GOLD, 1, 10, rough=0.25, metal=0.4)
    # Side panel and chin vents.
    shell(s * 84, s * 146, -34, -8, 0.013, RED, 6, 2, rough=0.2)
    shell(s * 86, s * 144, -31, -11, 0.018, WHITE_, 6, 2, rough=0.2)
    for i in range(3):
        shell(s * 13, s * 30, -28.5 - i * 4, -26.5 - i * 4, 0.008, 0x151517, 3, 1, rough=0.7)
shell(-9, 9, -37, -27, 0.012, 0x222225, 4, 2, lip=True, rough=0.5)
shell(-14, 14, 46, 54, 0.02, 0x222225, 4, 2, lip=True, rough=0.5)
# Chin strap.
d.tube([dome(math.radians(-82), math.radians(-40), 0.86), C + Vector((-0.055, -0.128, 0.035)), C + Vector((0.055, -0.128, 0.035)), dome(math.radians(82), math.radians(-40), 0.86)], 0.009, 0x1a1a1c, 5, smooth=3, squash=0.3, rough=0.85)

PIVOT = (0, 1.47, -0.04)
kits = [j, p, l, a, g, o]
for k in kits:
    k.near = [q for q in kits if q is not k]
obs = [k.build(ao=0.55, ao_dist=0.16, ground=False) for k in kits]
obs += [r.build(ao=0.4, ao_dist=0.12, ground=False)]
grip = Kit('grip')
grip.cyl((0, 0, 0), (1, 0, 0), 0.0165, 0.14, RUBBER, 12)
h.near, f.near = [f, grip], [h, grip]
hand, pinch = h.build(ao=0.55, ao_dist=0.03, ground=False), f.build(ao=0.5, ao_dist=0.03, ground=False)
head = d.build(origin=PIVOT, ao=0.35, ao_dist=0.08, ground=False)
obs += [hand, pinch, head]
twice = [o_ for o_ in obs if o_.name in ('rider_arm', 'rider_leg', 'rider_boot', 'rider_hand', 'rider_pinch')]
budget('rider', obs, 60000)
print('KIT rider with both sides:', sum(tris(o_) for o_ in obs) + sum(tris(o_) for o_ in twice))

if '--no-render' not in sys.argv:
    # Put the hands where they go, and mirror the left side, only for the picture.
    sc = bpy.context.scene
    x_ = Vector((0.80, -0.12, -0.50)).normalized()
    y_ = (Vector((0, 1, 0)) - x_ * x_.y).normalized()
    z_ = x_.cross(y_)
    M = Matrix((x_, y_, z_)).transposed().to_4x4()
    M.translation = Vector((0.352, 1.112, 0.275))
    W = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))  # game -> blender
    game = lambda m: W @ m @ W.inverted()
    shown = []
    for s in (1, -1):
        mir = Matrix.Diagonal((s, 1, 1, 1))
        for q in twice:
            c_ = q.copy()
            sc.collection.objects.link(c_)
            c_.matrix_world = game(mir @ (M if q.name in ('rider_hand', 'rider_pinch') else Matrix.Identity(4)))
            shown.append(c_)
    roll = next(q for q in obs if q.name == 'rider_roll').copy()
    sc.collection.objects.link(roll)
    roll.matrix_world = game(Matrix.Translation((0, 1.0, -0.645)))
    shown += [roll] + [q for q in obs if q.name in ('rider', 'rider_pack', 'rider_lap', 'rider_head')]
    preview('rider_34.png', shown, az=-38, el=10, size=(1000, 900))
    preview('rider_back.png', shown, az=-150, el=14, size=(1000, 900))
    preview('rider_hand.png', [c_ for c_ in shown if c_.name.startswith(('rider_hand', 'rider_pinch', 'rider_arm'))], az=165, el=38, target=(0.33, 1.12, 0.23), dist=0.75, size=(1000, 800))
export('rider.glb', obs, uv=14)
