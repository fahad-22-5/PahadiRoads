"""Parts every Pahadi Roads motorcycle shares: wheels, mudguards, tanks, seats,
controls, and the garage add-ons. Each bike script says where they go.

Painted parts are modelled in white; the game multiplies in the chosen colours."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from helpers import *

WHITE = 0xffffff
CHROME = 0xd9d8d4
ALLOY = 0xa9a8a4
BLACK = 0x1c1c1f
ENGINE = 0x2b2b2e
RUBBER = 0x17171a
AMBER = 0xd97a12
gloss = dict(rough=0.22, metal=0.15, paint=True)
trim = dict(rough=0.35, metal=0.2, paint='accent')
chrome = dict(rough=0.14, metal=0.95)
alloy = dict(rough=0.38, metal=0.8)
black = dict(rough=0.45, metal=0.3)
fr = dict(rough=0.35, metal=0.2)
cloth = dict(rough=0.85)
leather = dict(rough=0.55, paint='leather')
tyre = dict(rough=0.92, paint='tyre')


def arc(axle, r, deg, x=0.0):
    """Point on a circle about an axle. 0 = ahead, 90 = above, 180 = behind."""
    a = math.radians(deg)
    return Vector((x, axle[1] + math.sin(a) * r, axle[2] + math.cos(a) * r))


def fender(k, axle, R, half, a0, a1, valance, n, stripes=True, col=WHITE, finish=gloss):
    prof = [(-half, -valance), (-half * 0.98, -valance * 0.45), (-half * 0.8, -0.004), (-half * 0.42, 0.008), (0, 0.0125)]
    if Kit.hero > 1:
        prof, n = [(p.x, p.y) for p in catmull([(x, y, 0) for x, y in prof], 3)], n * 4
    prof = prof + [(-x, y) for x, y in reversed(prof[:-1])]

    def grid(off, reverse, prof=prof):
        verts, faces, m = [], [], len(prof)
        for i in range(n + 1):
            t = i / n
            a = a0 + (a1 - a0) * t
            # Round off both ends so the guard reads as pressed steel.
            end = min(1, min(t, 1 - t) * n / 1.6)
            tuck = (1 - end) * 0.55
            for x, y in prof:
                verts.append(arc(axle, R + y * (1 if y > 0 else 1 - tuck) + off, a, x * (1 - tuck * 0.12)))
        for i in range(n):
            for j in range(m - 1):
                q = [i * m + j, i * m + j + 1, (i + 1) * m + j + 1, (i + 1) * m + j]
                faces.append(q[::-1] if reverse else q)
        return verts, faces
    v, f = grid(0, True)
    k.add(v, f, col, **finish)
    v, f = grid(-0.004, False, prof[::2])
    k.add(v, f, BLACK, rough=0.8)
    if Kit.hero > 1:
        # The edge is rolled over a wire.
        for s in (-1, 1):
            k.tube([arc(axle, R - valance * (0.45 + 0.55 * min(1, min(t, 1 - t) * 9)), a0 + (a1 - a0) * t, s * half * (0.99 if 0.1 < t < 0.9 else 0.96)) for t in [i / 40 for i in range(41)]], 0.0026, col, 4, **finish)
    if not stripes:
        return
    # Hand-lined stripes either side of the crown.
    for s in (-1, 1):
        def stripe(u, w, s=s):
            x = s * half * (0.56 + 0.05 * w)
            return arc(axle, R + 0.0075 - 0.0022 * w, a0 + (a1 - a0) * (0.05 + 0.9 * u), x)
        k.sheet(stripe, n, 1, WHITE, **trim)


def wheel(name, axle, R, w, disc_side, style='wire', spokes=32, rim_col=CHROME, rim_fin=chrome, knobs=0, detail=0.68, disc=0.146, sidewall=0.86):
    k = Kit(name, detail)
    X = (1, 0, 0)
    y, z = axle[1], axle[2]
    rim = R - w * sidewall
    if Kit.hero > 1:
        return fine_wheel(k, axle, R, w, disc_side, rim, spokes + 4, rim_col, rim_fin, disc)
    k.lathe([(rim + 0.004, -w * 0.36), (rim + 0.022, -w * 0.48), (R - w * 0.27, -w * 0.5), (R - 0.016, -w * 0.37), (R - 0.003, -w * 0.15),
             (R, 0), (R - 0.003, w * 0.15), (R - 0.016, w * 0.37), (R - w * 0.27, w * 0.5), (rim + 0.022, w * 0.48), (rim + 0.004, w * 0.36)], (0, y, z), X, RUBBER, 44, **(dict(rough=0.92) if knobs else tyre))
    # Blocky tread for rough roads.
    for i in range(knobs):
        a = i / knobs * 360
        for s in ((-1, 1) if i % 2 else (0,)):
            k.box((w * (0.3 if s else 0.42), 0.012, 0.03), arc((0, y, z), R - (0.008 if s else 0.001), a, s * w * 0.33), RUBBER, x=90 - a, rough=0.95)
    k.lathe([(rim + 0.008, -w * 0.38), (rim + 0.004, -w * 0.4), (rim - 0.008, -w * 0.3), (rim - 0.012, 0), (rim - 0.008, w * 0.3), (rim + 0.004, w * 0.4), (rim + 0.008, w * 0.38)], (0, y, z), X, rim_col, 40, **rim_fin)
    hub, hub_fin = (ALLOY, alloy) if style == 'wire' else (rim_col, rim_fin)
    k.lathe([(0, -0.062), (0.024, -0.062), (0.03, -0.052), (0.058, -0.045), (0.036, -0.03), (0.036, 0.03), (0.058, 0.045), (0.03, 0.052), (0.024, 0.062), (0, 0.062)], (0, y, z), X, hub, 20, **hub_fin)
    c = (0, y, z)
    for i in range(spokes):
        a = i / spokes * 360
        if style == 'wire':
            s = 1 if i % 2 else -1
            lead = 34 if (i // 2) % 2 else -34
            k.tube([arc(c, 0.05, a, s * 0.044), arc(c, rim - 0.006, a + lead * 0.62, s * 0.008)], 0.0021, CHROME, seg=3, caps=False, **chrome)
        elif style == 'split':
            # Each spoke forks into a Y on its way to the rim.
            mid = arc(c, 0.03 + rim * 0.42, a)
            k.tube([arc(c, 0.03, a), mid], [0.017, 0.013], rim_col, 6, squash=0.7, caps=False, **rim_fin)
            for d in (-1, 1):
                k.tube([mid, arc(c, rim - 0.004, a + d * 150 / spokes * 0.62)], [0.011, 0.0085], rim_col, 5, caps=False, **rim_fin)
        else:
            k.tube([arc(c, 0.03, a), arc(c, rim - 0.004, a + 9)], [0.0145, 0.0095], rim_col, 6, squash=0.62, caps=False, **rim_fin)
    dx = disc_side * 0.07
    k.lathe([(disc - 0.046, -0.0025), (disc, -0.0025), (disc, 0.0025), (disc - 0.046, 0.0025), (disc - 0.046, -0.0025)], (dx, y, z), X, 0xb4b4b2, 32, rough=0.3, metal=0.9)
    for i in range(6):
        a = i * 60
        k.box((0.004, disc - 0.08, 0.016), arc(c, disc - 0.071, a, dx), BLACK, x=90 - a + 14, **black)
    # Drilled face of the disc, on its carrier bolts, and the tyre valve.
    for i in range(10):
        a = i * 36
        for s in (-1, 1):
            p = arc(c, disc - 0.034 + (i % 3) * 0.0115, a, dx + s * 0.0029)
            t = arc((0, 0, 0), 0.0036, a) , arc((0, 0, 0), 0.0036, a + 90)
            k.add([p + t[0], p + t[1], p - t[0], p - t[1]], [[0, 1, 2, 3]], 0x2a2a2c, rough=0.8)
    bolts(k, (dx + disc_side * 0.003, y, z), X if disc_side > 0 else (-1, 0, 0), 0.047, 5, 0.006, 0.006)
    k.tube([arc(c, rim - 0.012, 45), arc(c, rim - 0.045, 45)], [0.0042, 0.0034], BLACK, 5, rough=0.5)
    return k.build(origin=axle, ao=0.35, ground=False, ao_dist=0.12)


def round_(r, n, x=0.0, y=0.0, a0=0.0):
    return [(x + r * math.cos(a0 + i / n * TAU), y + r * math.sin(a0 + i / n * TAU)) for i in range(n)]


def cog(n, r, tooth, steps=6):
    """Outline of a sprocket: rounded valleys where the rollers sit."""
    out = []
    for i in range(n * steps):
        a = i / (n * steps) * TAU
        c = math.cos(a * n)
        out.append(((r + tooth * (max(0, c) ** 0.6 - max(0, -c) ** 0.8 * 0.6)) * math.cos(a), (r + tooth * (max(0, c) ** 0.6 - max(0, -c) ** 0.8 * 0.6)) * math.sin(a)))
    return out


def fine_wheel(k, axle, R, w, disc_side, rim, spokes, rim_col, rim_fin, disc):
    """A wire wheel to be looked at from a hand's breadth."""
    X = (1, 0, 0)
    c = (0, axle[1], axle[2])
    side = [(rim + 0.004, -0.36), (rim + 0.012, -0.44), (rim + 0.022, -0.485), (rim + 0.034, -0.49), (rim + 0.036, -0.502), (rim + 0.040, -0.502), (rim + 0.042, -0.492), (R - w * 0.30, -0.5), (R - w * 0.18, -0.478),
            (R - 0.017, -0.40), (R - 0.010, -0.31), (R - 0.0045, -0.20), (R - 0.001, -0.09)]
    k.lathe([(r, x * w) for r, x in side] + [(R, 0)] + [(r, -x * w) for r, x in side[::-1]], c, X, RUBBER, 44, **tyre)
    # Rim: rolled lips, a deep well between them.
    lip = [(rim + 0.010, -0.37), (rim + 0.0125, -0.385), (rim + 0.0115, -0.405), (rim + 0.006, -0.408), (rim + 0.001, -0.395), (rim - 0.004, -0.36), (rim - 0.008, -0.29), (rim - 0.010, -0.16), (rim - 0.0125, -0.05)]
    k.lathe([(r, x * w) for r, x in lip] + [(r, -x * w) for r, x in lip[::-1]], c, X, rim_col, 44, **rim_fin)
    k.lathe([(0, -0.066), (0.012, -0.066), (0.013, -0.060), (0.024, -0.060), (0.026, -0.052), (0.034, -0.050), (0.057, -0.049), (0.059, -0.047), (0.059, -0.043), (0.057, -0.041), (0.040, -0.036), (0.034, -0.026), (0.032, 0),
             (0.034, 0.026), (0.040, 0.036), (0.057, 0.041), (0.059, 0.043), (0.059, 0.047), (0.057, 0.049), (0.034, 0.050), (0.026, 0.052), (0.024, 0.060), (0.013, 0.060), (0.012, 0.066), (0, 0.066)], c, X, ALLOY, 20, rough=0.3, metal=0.9)
    for i in range(spokes):
        a = i / spokes * 360
        s = 1 if i % 2 else -1
        lead = 34 if (i // 2) % 2 else -34
        inner = arc(c, 0.053, a, s * 0.050)
        out = arc(c, rim - 0.012, a + lead * 0.62, s * 0.008)
        d = (out - inner).normalized()
        k.tube([arc(c, 0.053, a, s * 0.040), inner, inner + d * 0.012, out], 0.0019, CHROME, 3, caps=False, **chrome)
        k.tube([out - d * 0.018, out - d * 0.016, out + d * 0.004], [0.0026, 0.0033, 0.0036], ALLOY, 3, caps=False, **alloy)
        k.ball(arc(c, 0.053, a, s * 0.0385), 0.0036, CHROME, 4, 3, **chrome)
    dx = disc_side * 0.07
    face = (disc_side, 0, 0)
    # Brake disc, drilled right through, floating on a black carrier.
    holes = [round_(disc - 0.048, 60)]
    for i in range(36):
        a = i / 36 * TAU
        r = disc - 0.036 + (i % 3) * 0.0125
        holes.append(round_(0.0031, 8, r * math.cos(a), r * math.sin(a)))
    k.cut(round_(disc, 90), holes, 0.0045, (dx, c[1], c[2]), face, 0xb4b4b2, bevel=0.0005, rough=0.26, metal=0.92)
    star = []
    for i in range(120):
        t = (i / 120 * 6) % 1
        star.append(((0.066 + (disc - 0.106) * max(0, math.cos((t - 0.5) * TAU)) ** 0.5) * math.cos(i / 120 * TAU), (0.066 + (disc - 0.106) * max(0, math.cos((t - 0.5) * TAU)) ** 0.5) * math.sin(i / 120 * TAU)))
    k.cut(star, [round_(0.030, 24)] + [round_(0.0085, 10, 0.066 * math.cos(q / 6 * TAU), 0.066 * math.sin(q / 6 * TAU)) for q in range(6)], 0.006, (dx, c[1], c[2]), face, BLACK, bevel=0.0012, **black)
    for i in range(6):
        k.cyl(arc(c, disc - 0.045, i * 60 + 30, dx), X, 0.0065, 0.0085, ALLOY, 10, bevel=0.0012, **alloy)
    bolts(k, (dx + disc_side * 0.003, c[1], c[2]), face, 0.047, 5, 0.006, 0.006)
    k.tube([arc(c, rim - 0.012, 45), arc(c, rim - 0.016, 45), arc(c, rim - 0.043, 45), arc(c, rim - 0.047, 45)], [0.0062, 0.004, 0.0034, 0.0044], BLACK, 6, rough=0.5)
    if k.name == 'rear_wheel':
        sprocket(k, c)
    return k.build(origin=axle, ao=0.45, ground=False, ao_dist=0.12)


CHAIN_X, TEETH, PITCH = 0.082, 38, 0.0159
REAR_R = PITCH / (2 * math.sin(math.pi / TEETH))


def sprocket(k, c):
    """It turns with the wheel, so it belongs to it."""
    holes = [round_(0.030, 24)] + [round_(0.0145, 16, 0.063 * math.cos(q / 5 * TAU), 0.063 * math.sin(q / 5 * TAU)) for q in range(5)]
    k.cut(cog(TEETH, REAR_R, 0.0042), holes, 0.0065, (CHAIN_X, c[1], c[2]), (1, 0, 0), 0x57544f, bevel=0.0009, rough=0.42, metal=0.85)
    bolts(k, (CHAIN_X + 0.003, c[1], c[2]), (1, 0, 0), 0.041, 5, 0.0062, 0.006, 36)


def fine_chain(b, axr, front, teeth=15):
    """Every link of it, round both sprockets."""
    r1, r0 = REAR_R, PITCH / (2 * math.sin(math.pi / teeth))
    P, Q = Vector((axr[2], axr[1])).to_3d(), Vector((front[1], front[0])).to_3d()
    d = Q - P
    L = d.length
    base, lean = math.atan2(d.y, d.x), math.asin((r1 - r0) / L)
    path = []
    n0 = Vector((math.cos(base + math.pi / 2 - lean), math.sin(base + math.pi / 2 - lean), 0))
    n1 = Vector((math.cos(base - math.pi / 2 + lean), math.sin(base - math.pi / 2 + lean), 0))
    for i in range(60):
        path.append(P + n0 * r1 + (Q + n0 * r0 - P - n0 * r1) * i / 60)
    a0, a1 = base + math.pi / 2 - lean, base - math.pi / 2 + lean
    path += [Q + Vector((math.cos(a0 + (a1 - a0) * i / 24), math.sin(a0 + (a1 - a0) * i / 24), 0)) * r0 for i in range(24)]
    # The lower run hangs a little slack.
    for i in range(60):
        t = i / 60
        path.append(Q + n1 * r0 + (P + n1 * r1 - Q - n1 * r0) * t - Vector((0, 0.010 * math.sin(t * math.pi), 0)))
    a2, a3 = a1, a0 - TAU
    path += [P + Vector((math.cos(a2 + (a3 - a2) * i / 48), math.sin(a2 + (a3 - a2) * i / 48), 0)) * r1 for i in range(49)]
    run = [0.0]
    for p, q in zip(path, path[1:]):
        run.append(run[-1] + (q - p).length)
    n = round(run[-1] / PITCH / 2) * 2
    def at(s):
        s = (s % n) / n * run[-1]
        i = max(0, next((j for j, v in enumerate(run) if v >= s), len(run) - 1) - 1)
        return path[i].lerp(path[i + 1], (s - run[i]) / max(run[i + 1] - run[i], 1e-9))
    for i in range(n):
        p, q = at(i), at(i + 1)
        u = (q - p).normalized()
        v = Vector((-u.y, u.x, 0))
        wide = 0.0098 if i % 2 else 0.0074
        for s in (-1, 1):
            out = []
            for m in range(12):
                a = m / 12 * TAU + TAU / 24
                e = q if math.cos(a) > 0 else p
                out.append(e + u * (math.cos(a) * 0.0068) + v * (math.sin(a) * (0.0068 if abs(math.sin(a)) < 0.9 else 0.0060)))
            x0, x1 = CHAIN_X + s * wide, CHAIN_X + s * (wide - 0.0016)
            vs = [(x0, o.y, o.x) for o in out] + [(x1, o.y, o.x) for o in out]
            fs = [list(range(12)), list(range(12, 24))[::-1]] + [[j, 12 + j, 12 + (j + 1) % 12, (j + 1) % 12] for j in range(12)]
            b.add(vs, [f if s < 0 else f[::-1] for f in fs], 0x5c5750 if i % 2 else 0x4c4843, rough=0.42, metal=0.8)
        b.lathe([(0, -0.0108), (0.0028, -0.0108), (0.0028, 0.0108), (0, 0.0108)], (CHAIN_X, p.y, p.x), (1, 0, 0), 0x6b655d, 3, rough=0.4, metal=0.85)
        b.lathe([(0.0050, -0.0056), (0.0050, 0.0056)], (CHAIN_X, p.y, p.x), (1, 0, 0), 0x3b3733, 4, rough=0.5, metal=0.7)
    # The little one it is driven by.
    b.cut(cog(teeth, r0, 0.0042), [round_(0.010, 12)], 0.007, (CHAIN_X, front[0], front[1]), (1, 0, 0), 0x57544f, bevel=0.0009, rough=0.45, metal=0.85)


class Tank:
    """A tank as a surface that pads, badges and stripes can be laid onto.
    secs: (z, half width, top, bottom) from the seat forward."""

    def __init__(self, secs, square=2.35, tuck=0.12):
        self.r = catmull([(s[1], s[2], s[3]) for s in secs], 4)
        self.z = catmull([(s[0], 0, 0) for s in secs], 4)
        self.n, self.tuck = square, tuck

    def at(self, t, phi, off=0.0):
        f = max(0, min(1, t)) * (len(self.r) - 1)
        i = min(int(f), len(self.r) - 2)
        a = self.r[i].lerp(self.r[i + 1], f - i)
        z = self.z[i].lerp(self.z[i + 1], f - i).x
        cy, hh = (a.y + a.z) / 2, (a.y - a.z) / 2
        c, s = math.cos(phi), math.sin(phi)
        x = math.copysign(abs(c) ** (2 / self.n), c) * (a.x + off)
        y = math.copysign(abs(s) ** (2 / self.n), s) * (hh + off)
        if s < 0:
            x *= 1 - self.tuck * -s
        return Vector((x, cy + y, z))

    def skin(self, b, seg=18, rows=17, **k):
        b.loft([[self.at(i / rows, -s / seg * TAU) for s in range(seg)] for i in range(rows + 1)], WHITE, **{**gloss, **k})

    def patch(self, b, tc, pc, rt, rp, off, col, seg=14, rows=2, skew=0.0, **kw):
        """Oval laid on both flanks. skew leans it forward."""
        for side in (1, -1):
            def p(r, a):
                u = rp * r * math.sin(a)
                q = self.at(tc + rt * r * math.cos(a) + skew * u, pc + u, off)
                return Vector((q.x * side, q.y, q.z))
            verts, faces = [p(0, 0)], []
            for r in range(1, rows + 1):
                verts += [p(r / rows, s / seg * TAU) for s in range(seg)]
            for s in range(seg):
                t = (s + 1) % seg
                faces.append([0, 1 + s, 1 + t])
                for r in range(rows - 1):
                    o = 1 + r * seg
                    faces.append([o + s, o + seg + s, o + seg + t, o + t])
            b.add(verts, [f if side < 0 else f[::-1] for f in faces], col, **kw)

    def band(self, b, fn, n, col=WHITE, both=True, rows=1, off=0.0014, **kw):
        """Stripe on the flanks: fn(u, w) gives (t, phi)."""
        for side in ((1, -1) if both else (1,)):
            def line(u, w, side=side):
                q = self.at(*fn(u, w), off)
                return (q.x * side, q.y, q.z)
            b.sheet(line, n, rows, col, **{**trim, **kw})


def pad(b, secs, col, seg=12, **kw):
    """Upholstery: rings of (z, half width, top, bottom)."""
    if Kit.hero > 1:
        seg = 36
    q = catmull([(s[1], s[2], s[3]) for s in secs], 6 if Kit.hero > 1 else 2)
    zz = catmull([(s[0], 0, 0) for s in secs], 6 if Kit.hero > 1 else 2)
    rr = []
    for a, z in zip(q, zz):
        ring = []
        for s in range(seg):
            t = -s / seg * TAU
            c, sn = math.cos(t), math.sin(t)
            ring.append((math.copysign(abs(c) ** 0.72, c) * a.x, (a.y + a.z) / 2 + math.copysign(abs(sn) ** 0.72, sn) * (a.y - a.z) / 2, z.x))
        rr.append(ring)
    b.loft(rr, col, **{**leather, **kw})


def side_panel(b, c, size, x, bulge=0.02, line=True, power=2.0, slope=0.0, n=26):
    """Rounded cover each side. c = (y, z), size = half (height, length)."""
    for s in (-1, 1):
        def p(i, w, s=s):
            a = i / n * TAU
            ca, sa = math.cos(a), math.sin(a)
            z = c[1] + math.copysign(abs(ca) ** (2 / power), ca) * size[1] * w
            y = c[0] + math.copysign(abs(sa) ** (2 / power), sa) * size[0] * w + slope * (z - c[1])
            return Vector((s * (x + bulge * (1 - w ** 3) - 0.018 * (w > 0.99)), y, z))
        pv = [p(i, (0, 0.55, 0.88, 1)[j]) for j in range(4) for i in range(n)]
        pf = [[j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i] for j in range(3) for i in range(n)]
        b.add(pv, [f if s < 0 else f[::-1] for f in pf], WHITE, **gloss)
        if line:
            ln = [p(i, 0.80 + 0.05 * j) + Vector((s * 0.0014, 0, 0)) for j in range(2) for i in range(n)]
            lf = [[i, (i + 1) % n, n + (i + 1) % n, n + i] for i in range(n)]
            b.add(ln, [f if s < 0 else f[::-1] for f in lf], WHITE, **trim)


def shock(b, s, top, bot, body=CHROME, spring=0x202023, finish=chrome):
    top, bot = Vector((s * top[0], top[1], top[2])), Vector((s * bot[0], bot[1], bot[2]))
    ax, L = (bot - top).normalized(), (bot - top).length
    b.cyl(top + ax * 0.06, ax, 0.026, 0.12, body, 14, bevel=0.004, **finish)
    m = 16
    b.lathe([(0.0135 + 0.0095 * (0.5 - 0.5 * math.cos(i * math.pi)), 0.115 + i * (L - 0.155) / m) for i in range(m + 1)], top, ax, spring, 8, rough=0.4, metal=0.5)
    b.cyl(top + ax * (L - 0.025), ax, 0.02, 0.05, ALLOY, 12, bevel=0.004, **alloy)


def plate(b, at, tilt, text, z_off=0.0055):
    """Yellowing hand-painted number plate, facing backwards."""
    y, z = at
    t = math.radians(tilt)
    b.box((0.19, 0.115, 0.006), (0, y, z), 0xe9e4d4, x=tilt, bevel=0.002, rough=0.6)
    b.box((0.2, 0.125, 0.004), (0, y, z + 0.005), BLACK, x=tilt, rough=0.6)
    for row, dy in (('HP 34', 0.026), (text, -0.026)):
        b.text(row, (0, y + dy * math.cos(t), z - z_off + dy * math.sin(t)), 0.052, 0x141414, y=180, x=-tilt, rough=0.7)


def blinker(k, s, stem, at, r=0.022):
    k.tube([(s * stem[0], stem[1], stem[2]), (s * at[0], at[1], at[2])], 0.006, BLACK, 5, **fr)
    k.ball((s * (at[0] + 0.01), at[1], at[2]), (r, r, r * 1.1), AMBER, 16, 8, rough=0.25, signal=True)


FEET = []


def feet(gear, brake):
    """Gear lever and back brake pedal: each a line of points from the shaft it turns on to the toe. Kits of their own, because boots move them."""
    FEET.clear()
    for name, pts, r in (('gear_lever', gear, 0.006), ('brake_pedal', brake, 0.007)):
        k = Kit(name, 0.8)
        k.tube(pts, r, CHROME, 5, **chrome)
        x, y, z = pts[-1]
        if name == 'gear_lever':
            k.cyl((x + 0.012, y, z), (1, 0, 0), 0.0085, 0.044, RUBBER, 8, rough=0.9)
        else:
            k.box((0.036, 0.008, 0.03), (x, y + 0.004, z), RUBBER, x=-12, rough=0.85)
        FEET.append(k.build(origin=pts[0], ao=0.0))


def pegs(b, y, z, x=0.178, rear=None):
    for s in (-1, 1):
        b.cyl((s * x, y, z), (1, 0, 0), 0.0125, 0.1, RUBBER, 8, rough=0.9)
        b.tube([(s * 0.08, y + 0.005, z - 0.02), (s * (x - 0.043), y, z)], 0.01, BLACK, 6, **fr)
        if rear:
            b.cyl((s * (x - 0.013), rear[0], rear[1]), (1, 0, 0), 0.0115, 0.08, RUBBER, 8, rough=0.9)
            b.tube([(s * 0.1, rear[0] + 0.06, rear[1] + 0.07), (s * (x - 0.05), rear[0], rear[1])], 0.0085, BLACK, 5, **fr)
    feet([(x - 0.038, y + 0.02, z), (x - 0.02, y + 0.02, z + 0.11), (x - 0.008, y + 0.034, z + 0.145)],
         [(-x + 0.048, y + 0.005, z + 0.01), (-x - 0.012, y - 0.007, z + 0.11), (-x - 0.01, y + 0.002, z + 0.145)])


def chain(b, axr, z0, y0, x=0.082):
    y, z = axr[1], axr[2]
    b.box((0.014, 0.045, (z0 - z) * 0.72), (x, y + 0.08, z + (z0 - z) * 0.5), BLACK, x=-3, bevel=0.005, **fr)
    for d in (0.056, -0.053):
        b.tube([(x, y0 + d * 0.62, z0), (x, y + d, z + 0.02)], 0.006, 0x4a4a4c, 4, rough=0.5, metal=0.7)
    b.lathe([(0.03, -0.004), (0.062, -0.004), (0.062, 0.004), (0.03, 0.004)], (x, y, z), (1, 0, 0), 0x6b6b6c, 20, rough=0.5, metal=0.8)


def can(b, at, axis, L, r, col=CHROME, finish=chrome, taper=0.8, x=20):
    """Silencer: a rolled drum with a turned-in tip."""
    b.lathe([(0.0, 0.0), (0.02, 0.0), (r * 0.72, L * 0.05), (r, L * 0.16), (r, L * 0.82), (r * taper, L * 0.97), (r * taper * 0.8, L), (r * 0.5, L * 0.985), (r * 0.42, L * 0.86)], at, axis, col, x, **finish)


class Fork:
    """The line of the front fork, so parts can be hung on it at any height."""

    def __init__(self, axle, rake, lead, half):
        self.ax, self.tan, self.lead, self.half = axle, math.tan(rake), lead, half

    def at(self, y, x=0.0, ahead=0.0):
        return Vector((x, y, self.ax[2] - self.lead - (y - self.ax[1]) * self.tan + ahead))

    def legs(self, f, top, col, finish, usd=False, low_col=ALLOY, low_fin=alloy, r=0.031):
        for s in (-1, 1):
            x = s * self.half
            a, z = self.at(top, x), self.at(self.ax[1] + 0.02, x)
            d = z - a
            if usd:
                f.tube([a, a + d * 0.03, a + d * 0.55, a + d * 0.57], [r * 0.9, r, r, r * 0.86], col, 14, **finish)
                f.tube([a + d * 0.56, a + d * 0.9], r * 0.62, CHROME, 10, **chrome)
                f.tube([a + d * 0.84, a + d * 0.88, a + d * 1.0], [r * 0.8, r * 0.98, r * 1.05], low_col, 12, **low_fin)
            else:
                f.tube([a, a + d * 0.03, a + d * 0.4, a + d * 0.42], [r * 0.9, r * 1.04, r, r * 0.9], col, 14, **finish)
                f.tube([a + d * 0.38, a + d * 0.6], r * 0.62, CHROME, 12, **chrome)
                f.tube([a + d * 0.55, a + d * 0.57, a + d * 0.94, a + d * 1.0], [r * 0.8, r * 0.94, r * 0.88, r], low_col, 14, **low_fin)
            f.box((r * 1.5, 0.05, 0.075), (x, self.ax[1] + 0.012, self.ax[2] - self.lead * 0.5), low_col, bevel=0.012, **low_fin)
            f.cyl((x + s * 0.03, self.ax[1], self.ax[2]), (1, 0, 0), 0.015, 0.018, CHROME, 8, bevel=0.003, **chrome)
        for y in (top - 0.004, top - 0.17):
            f.box((self.half * 2 + 0.056, 0.027, 0.066), self.at(y), BLACK, x=-math.degrees(math.atan(self.tan)), bevel=0.009, **fr)


class Bars:
    """Handlebar with everything on it. Built from its middle out to the left, and mirrored.
    The levers are kits of their own, because fingers pull them."""

    def __init__(self, f, pts, col=BLACK, finish=black, r=0.011, bar_end=None, mirror=None, guards=False, lever=(ALLOY, alloy), hose=(0.03, 0.9, 0.44)):
        a, b = Vector(pts[-2]), Vector(pts[-1])
        g0, g1 = b.lerp(a, min(1, 0.125 / (b - a).length)), b + (b - a).normalized() * 0.008
        self.centre, self.end = g0.lerp(g1, 0.5), g1
        X = (g1 - g0).normalized()
        Y = (Vector((0, 1, 0)) - X * X.y).normalized()
        Z = X.cross(Y)
        self.levers = []
        # One tube from end to end, so there is no seam in the middle.
        f.tube([(-p[0], p[1], p[2]) for p in pts[:0:-1]] + list(pts), r, col, 15, smooth=4, **finish)
        m = lambda p, s: (s * p[0], p[1], p[2])
        for s in (-1, 1):
            # Everything near the hand is placed about the grip: x out along the bar, y up, z ahead.
            def at(x, y, z, s=s):
                return m(self.centre + X * x + Y * y + Z * z, s)
            frame = Matrix((X, Y, Z)).transposed().to_4x4()
            frame.translation = self.centre
            frame = Matrix.Diagonal((s, 1, 1, 1)) @ frame
            # Ribbed grip with a flange at the inner end.
            f.m = frame
            ax = (1, 0, 0)
            f.lathe([(0.0, -0.064), (0.0265, -0.064), (0.0265, -0.0605), (0.0172, -0.058), (0.0158, -0.050), (0.0168, -0.044), (0.0168, 0.046), (0.0156, 0.051), (0.0185, 0.057), (0.0185, 0.065), (0, 0.067)], (0, 0, 0), ax, RUBBER, 16, rough=0.9)
            # Switches: a cast pod with a seam round it, and buttons under the thumb.
            f.box((0.030, 0.037, 0.040), (-0.081, 0.001, 0.002), 0x1b1b1e, bevel=0.008, rough=0.55)
            f.box((0.003, 0.039, 0.042), (-0.081, 0.001, 0.002), 0x0f0f11, bevel=0.008, rough=0.7)
            if s > 0:
                f.box((0.012, 0.005, 0.007), (-0.081, 0.004, -0.0195), 0x8b8b88, bevel=0.0015, rough=0.5)
                f.cyl((-0.081, -0.008, -0.0185), (0, 0, -1), 0.005, 0.005, 0x2f2f33, 10, bevel=0.001, rough=0.5)
                f.box((0.011, 0.006, 0.006), (-0.081, 0.014, -0.0175), 0xb98a2c, x=-25, bevel=0.0015, rough=0.5)
            else:
                f.box((0.014, 0.009, 0.007), (-0.081, 0.011, -0.0185), 0xa8261c, x=-18, bevel=0.002, rough=0.45)
                f.cyl((-0.081, -0.007, -0.0185), (0, 0, -1), 0.005, 0.005, 0x2f2f33, 10, bevel=0.001, rough=0.5)
            # Clamp and perch that carry the lever.
            f.cyl((-0.106, 0, 0), ax, 0.0185, 0.017, BLACK, 14, bevel=0.003, **fr)
            f.box((0.030, 0.014, 0.030), (-0.103, 0.002, 0.026), BLACK, bevel=0.004, **fr)
            f.cyl((-0.098, 0.002, 0.034), (0, 1, 0), 0.0055, 0.022, CHROME, 8, bevel=0.001, **chrome)
            if s < 0:
                # Brake fluid in its little pot, with a sight glass.
                f.box((0.046, 0.026, 0.040), (-0.118, 0.034, 0.020), 0x202024, bevel=0.006, rough=0.42, metal=0.3)
                f.box((0.050, 0.006, 0.044), (-0.118, 0.050, 0.020), 0x2c2c30, bevel=0.002, rough=0.4, metal=0.4)
                for q in (-0.017, 0.017):
                    f.lathe([(0.003, 0), (0.003, 0.002), (0, 0.002)], (-0.118 + q, 0.053, 0.020 + q * 0.7), (0, 1, 0), CHROME, 8, **chrome)
                f.lathe([(0.0065, 0), (0.0055, 0.0015), (0, 0.0015)], (-0.118, 0.034, -0.0005), (0, 0, -1), 0xc79a4e, 10, rough=0.15)
            f.m = Matrix.Identity(4)
            k = Kit('lever_left' if s > 0 else 'lever_right', 0.8)
            k.tube([at(-0.106, 0.002, 0.030), at(-0.088, 0.002, 0.037), at(-0.055, 0.001, 0.0445), at(-0.005, -0.001, 0.0475), at(0.045, -0.002, 0.0465), at(0.064, -0.002, 0.0485)], [0.0085, 0.0075, 0.0062, 0.0062, 0.0060, 0.0052], lever[0], 8, smooth=2, squash=0.72, **lever[1])
            k.ball(at(0.067, -0.002, 0.049), 0.0072, lever[0], 8, 6, **lever[1])
            self.levers.append(k.build(origin=at(-0.098, 0.002, 0.034), ao=0.0))
            # Clutch cable on the left, brake hose on the right, both looping in front of the clocks.
            h = Vector(hose)
            a0 = Vector(at(-0.118, 0.004 if s > 0 else 0.012, 0.034))
            f.tube([a0, a0 + Vector((-s * 0.016, 0.002, 0.012))], 0.0062, CHROME if s > 0 else BLACK, 6, **(chrome if s > 0 else fr))
            f.tube([a0, a0 + Vector((-s * 0.05, 0.006, 0.045)), Vector((s * (0.10 + h.x), h.y + (a0.y - h.y) * 0.45, h.z + 0.075)), Vector((s * h.x, h.y, h.z))], 0.0042, RUBBER, 5, smooth=4, rough=0.7)
            if bar_end:
                e = g1 + Vector((0.034, 0.045, 0.03))
                f.tube([m(g1, s), m(g1 + Vector((0.022, 0.006, 0.006)), s), m(e, s)], 0.006, BLACK, 6, **fr)
                _mirror(f, m(e + Vector((0.006, 0.045, 0.0)), s), s, bar_end, BLACK, fr)
            if mirror:
                tip, R, mc, mf = mirror
                st = Vector(at(-0.106, 0.018, 0.010, 1))
                f.tube([m(st - Vector((0, 0.006, 0)), s), m(st + Vector((0, 0.012, 0)), s)], 0.0072, mc, 8, **mf)
                f.tube([m(st, s), m(st.lerp(Vector(tip), 0.55) + Vector((-0.012, 0.01, 0.004)), s), m(tip, s)], 0.0048, mc, 7, smooth=3, **mf)
                _mirror(f, m(Vector(tip) + Vector((0.026, 0.016, -0.006)), s), s, R, mc, mf)
            if guards:
                # Knuckle guards against wind and branches.
                def shield(u, v, s=s):
                    p = g1.lerp(g0 - X * 0.03, u)
                    bow = math.sin(math.pi * min(1, u * 1.1)) * 0.03
                    h_ = (0.066 - 0.02 * abs(u - 0.45)) * (v - 0.42) * 2
                    return m(p + Vector((0.020 * (1 - u), h_, 0.088 + bow - 0.018 * (2 * v - 1) ** 2)), s)
                f.sheet(shield, 9, 6, 0x26262a, rough=0.5)
                f.tube([m(g1 + X * 0.004, s), m(g1 + Vector((0.026, 0.0, 0.05)), s), m(Vector(shield(0.08, 0.5, 1)) + Vector((0, 0, -0.004)), s)], 0.0075, BLACK, 6, smooth=2, **fr)


def _mirror(f, at, s, R, col, fin):
    f.lathe([(R * 0.93, 0.0), (R, 0.006), (R * 0.9, 0.018), (R * 0.45, 0.027), (0, 0.029)], at, (-s * 0.12, 0.02, 1), col, 34, **fin)
    # The glass. Its colour says where on it a point is; the game draws the road behind from that.
    z = Vector((-s * 0.12, 0.02, 1)).normalized()
    x = (Vector((1, 0, 0)) - z * z.x).normalized()
    y = z.cross(x)
    n = 18
    ring = [(math.cos(i / n * TAU), math.sin(i / n * TAU)) for i in range(n)]
    f.add([Vector(at) - z * 0.001] + [Vector(at) + (x * a + y * b) * R * 0.945 for a, b in ring],
          [[0, 1 + (i + 1) % n, 1 + i] for i in range(n)], WHITE,
          cols=[(0.5, 0.5, 0)] + [(0.5 + a / 2, 0.5 + b / 2, 0) for a, b in ring], rough=0.05, mirror=True)


def lens(h, at, axis, prof):
    """Headlamp glass: a bright bowl behind it, a shielded bulb in the middle and flutes across.
    prof = (radius, height) from the rim in."""
    R = prof[0][0]
    rows = catmull([(r, y, 0) for r, y in prof], 2)
    shade = lambda q: next(mixc(hexlin(a), hexlin(b), (q - x0) / (x1 - x0)) for (x0, a), (x1, b) in zip(GLASS, GLASS[1:]) if q <= x1)
    seg = 24
    q = Vector((0, 1, 0)).rotation_difference(Vector(axis).normalized())
    verts, cols, faces = [], [], []
    for r in rows:
        for s in range(seg):
            a = s / seg * TAU
            verts.append(Vector(at) + q @ Vector((math.cos(a) * r.x, r.y, math.sin(a) * r.x)))
            c = shade(min(1, max(0, r.x / R)))
            # The bowl is brighter above and below than at its sides.
            k = 0.60 + 0.24 * abs(math.sin(a)) + (0.09 if s % 2 else -0.05)
            cols.append(tuple(min(1, v * k) for v in c))
    for i in range(len(rows) - 1):
        for s in range(seg):
            t = (s + 1) % seg
            faces.append([i * seg + s, (i + 1) * seg + s, (i + 1) * seg + t, i * seg + t])
    h.add(verts, faces, WHITE, cols=cols, rough=0.06, glow=True)


GLASS = [(0.0, 0x2b2d31), (0.16, 0x35383c), (0.24, 0xf4efdf), (0.42, 0xb4babd), (0.62, 0xdfe2e0), (0.82, 0x8c9499), (1.0, 0x596066)]


def dial(f, at, up, R, rim=CHROME, fin=chrome, face=0xefe7d2, ink=0x1a1a1a, top=140, step=20, unit='km/h', red=None, hand=0xb3221c, depth=0.045, lamps=True):
    """Clock facing the rider, numbered from 0 to `top`. Its needle is a kit of its own: returns (needle, at, up)."""
    at, up = Vector(at), Vector(up).normalized()
    f.lathe([(R * 0.95, -depth), (R, 0.0), (R * 0.985, 0.007), (R * 0.93, 0.0095), (R * 0.87, 0.005)], at, up, rim, 32, **fin)
    lit = dict(rough=0.4, clock=True)
    f.lathe([(R * 0.88, 0.0032), (0, 0.0032)], at, up, face, 32, **lit)
    side = Vector((-1, 0, 0))
    v = up.cross(side)
    v = v if v.y > 0 else -v
    card = Matrix((side, v, up)).transposed().to_4x4()
    card.translation = at
    f.m = card
    n = top // step
    way = lambda q: math.radians(215 - 250 * q)
    def mark(q, r0, r1, w, col):
        c, s = math.cos(way(q)), math.sin(way(q))
        p = lambda r, o: (c * r - s * o, s * r + c * o, 0.0040)
        f.add([p(r0, -w), p(r1, -w), p(r1, w), p(r0, w)], [[0, 1, 2, 3]], col, **lit)
    for i in range(n * 2 + 1):
        big = i % 2 == 0
        late = red is not None and i / 2 * step >= red
        mark(i / 2 / n, R * (0.70 if big else 0.755), R * 0.84, R * (0.018 if big else 0.010), 0xb3221c if late else ink)
        if big:
            a = way(i / 2 / n)
            f.text(str(i // 2 * step), (math.cos(a) * R * 0.55, math.sin(a) * R * 0.55, 0.0040), R * 0.19, 0xb3221c if late else ink, **lit)
    f.text(unit, (0, -R * 0.30, 0.0040), R * 0.15, ink, **lit)
    if lamps:
        for x, c in ((-0.17, 0x2f8f4a), (0.0, 0x2c5fb0), (0.17, 0xd09020)):
            f.add([(x * R + R * 0.045 * math.cos(j / 8 * TAU), -R * 0.62 + R * 0.045 * math.sin(j / 8 * TAU), 0.0040) for j in range(8)], [list(range(8))], c, **lit)
    k = Kit('needle')
    k.m = card
    c, s = math.cos(way(0)), math.sin(way(0))
    p = lambda r, o, h: (c * r - s * o, s * r + c * o, h)
    w = R * 0.026
    k.add([p(-R * 0.16, -w * 1.5, 0.0068), p(R * 0.76, -w * 0.35, 0.0068), p(R * 0.76, w * 0.35, 0.0068), p(-R * 0.16, w * 1.5, 0.0068)], [[0, 1, 2, 3]], hand, **lit)
    k.cyl((0, 0, 0.0072), (0, 0, 1), R * 0.10, 0.004, 0x18181a, 14, bevel=0.001, rough=0.35)
    f.m = Matrix.Identity(4)
    return k.build(origin=tuple(at), ao=0.0), at, up


def bend(a, b, la, lb, pole):
    """Elbow or knee: the point la from a and lb from b, pushed towards pole."""
    d = b - a
    L = d.length
    if L > (la + lb) * 0.985:
        k = L / ((la + lb) * 0.985)
        la, lb = la * k, lb * k
    x = (la * la - lb * lb + L * L) / (2 * L)
    h = math.sqrt(max(0, la * la - x * x))
    n = d / L
    p = pole - n * pole.dot(n)
    return a + n * x + p.normalized() * h


def bolts(b, at, axis, R, n, r=0.0055, h=0.005, a0=0, col=CHROME, fin=chrome):
    """A ring of bolt heads about an axis."""
    q = Vector((0, 1, 0)).rotation_difference(Vector(axis).normalized())
    for i in range(n):
        a = math.radians(a0 + 360 * i / n)
        b.lathe([(r, 0), (r, h), (0, h * 1.15)], Vector(at) + q @ Vector((math.cos(a) * R, 0, math.sin(a) * R)), axis, col, 12, **fin)


def hot(k, pts, r, col=CHROME, seg=12, smooth=4, finish=chrome, stain=0.5):
    """Exhaust header: straw, bronze and blue where the metal has been hottest."""
    marks = [(0.0, 0x6e5a48), (0.10, 0x8a6638), (0.24, 0x6d4a52), (0.36, 0x4c5678), (0.52, 0x8f8f8c), (0.75, col), (1.0, col)]
    def tone(t):
        t = min(1, t / stain / 2)
        for (t0, c0), (t1, c1) in zip(marks, marks[1:]):
            if t <= t1:
                return mixc(hexlin(c0), hexlin(c1), (t - t0) / (t1 - t0))
        return hexlin(col)
    k.tube(pts, r, col, seg, smooth=smooth, tone=tone, **finish)
    a, b = Vector(pts[0]), Vector(pts[1])
    # Flange and its two nuts, where the pipe bolts to the head.
    d = (b - a).normalized()
    R = r if not isinstance(r, (list, tuple)) else r[0]
    k.lathe([(R * 0.9, 0), (R * 1.62, 0), (R * 1.62, 0.008), (R * 0.9, 0.009)], a + d * 0.006, d, ALLOY, 16, **alloy)
    bolts(k, a + d * 0.014, d, R * 1.36, 2, 0.0055, 0.008)


def caliper(f, axle, disc, side, lead, col=0x26262a, up=0.62, ang=128):
    """Brake caliper gripping the back of the disc, with its hose running up the fork."""
    x = side * 0.07
    c = arc(axle, disc - 0.022, ang, x)
    for d in (-1, 1):
        f.box((0.024, 0.052, 0.088), c + Vector((d * 0.0165, 0, 0)), col, x=90 - ang + 90, bevel=0.009, rough=0.4, metal=0.45)
    f.box((0.05, 0.02, 0.04), c + (c - Vector((x, axle[1], axle[2]))).normalized() * 0.026, col, x=90 - ang + 90, bevel=0.006, rough=0.4, metal=0.45)
    for d in (-0.018, 0.018):
        t = math.radians(ang)
        f.cyl(c + Vector((side * 0.030, math.cos(t) * d, -math.sin(t) * d)), (side, 0, 0), 0.0115, 0.006, ALLOY, 12, bevel=0.002, **alloy)
    f.tube([c + Vector((side * 0.012, 0.028, -0.004)), c + Vector((side * 0.022, 0.11, -0.03)), c + Vector((side * 0.008, 0.26, -0.105)), c + Vector((side * -0.02, up - 0.12, -0.21)), c + Vector((side * -0.03, up, -0.235))], 0.0038, RUBBER, 5, smooth=2, rough=0.7)


def piping(b, secs, col, deg=16, r=0.0034, n=9, **kw):
    """Welt along both sides of a pad, following the same rings."""
    q, zz = catmull([(s[1], s[2], s[3]) for s in secs], 2), catmull([(s[0], 0, 0) for s in secs], 2)
    a = math.radians(deg)
    for side in (-1, 1):
        pts = []
        for i in range(len(q)):
            w = q[i]
            pts.append((side * (abs(math.cos(a)) ** 0.72 * w.x + 0.0008), (w.y + w.z) / 2 + abs(math.sin(a)) ** 0.72 * (w.y - w.z) / 2, zz[i].x))
        b.tube(pts, r, col, 4, **{'rough': 0.6, **kw})


def dress(b, covers, head, carb, plug=1, col=ALLOY):
    """The small things that make an engine look like one: bolts, plug lead, throttle body, oil lines.
    covers = (side, x, y, z, radius); head and carb = (y, z)."""
    for s, x, y, z, r in covers:
        bolts(b, (s * x, y, z), (s, 0, 0), r * 0.965, 6, 0.0052, 0.0075, 12)
        b.lathe([(0.0145, 0), (0.0145, 0.007), (0.011, 0.010), (0, 0.010)], (s * (x + 0.012), y + r * 0.62, z - r * 0.55), (s, 0, 0), BLACK, 12, rough=0.45)
    hy, hz = head
    # Spark plug, cap and lead.
    b.cyl((plug * 0.088, hy - 0.012, hz + 0.02), (plug, 0.35, 0.1), 0.0105, 0.04, 0xe8e4d8, 10, bevel=0.002, rough=0.3)
    b.tube([(plug * 0.104, hy - 0.006, hz + 0.022), (plug * 0.135, hy + 0.006, hz + 0.012), (plug * 0.128, hy + 0.045, hz - 0.05), (plug * 0.07, hy + 0.065, hz - 0.11)], [0.0085, 0.007, 0.0042, 0.0042], 0x141416, 6, smooth=3, rough=0.6)
    # Rocker cover nuts.
    for s in (-1, 1):
        for d in (-0.055, 0.055):
            bolts(b, (s * 0.058, hy + 0.043, hz + d), (0, 1, 0), 0, 1, 0.0075, 0.007)
    # Throttle body between the head and the air box, with its clips and fuel line.
    cy, cz = carb
    b.lathe([(0.0, -0.03), (0.026, -0.03), (0.028, -0.012), (0.023, -0.008), (0.023, 0.012), (0.029, 0.016), (0.029, 0.03), (0, 0.03)], (0, cy, cz), (0, 0, 1), 0x86878a, 14, rough=0.4, metal=0.75)
    for d in (-0.04, 0.045):
        b.ring((0, cy, cz + d), (0, 0, 1), 0.0315, 0.0025, CHROME, 14, 4, **chrome)
    b.box((0.03, 0.032, 0.026), (0.036, cy + 0.004, cz), 0x1d1d20, bevel=0.006, rough=0.5)
    b.tube([(0.03, cy + 0.024, cz), (0.05, cy + 0.06, cz - 0.02), (0.04, cy + 0.11, cz - 0.03)], 0.0042, 0x3a2a20, 5, smooth=2, rough=0.5)
    # Oil line up the side of the barrel.
    b.tube([(-plug * 0.099, hy - 0.24, hz - 0.075), (-plug * 0.108, hy - 0.16, hz - 0.082), (-plug * 0.100, hy - 0.03, hz - 0.06), (-plug * 0.080, hy + 0.01, hz - 0.045)], 0.0042, CHROME, 5, smooth=2, **chrome)


# ------------------------------------------------------------------ garage add-ons
def saddlebags(at, x_right=None):
    """Canvas-and-leather panniers. at = (x, y, z) of the left bag's middle."""
    k = Kit('add_bags', 0.6)
    CANVAS, HIDE, BRASS = 0x6d6844, 0x5a3520, 0xb58c3c
    for s in (-1, 1):
        x = at[0] if s > 0 else (x_right or at[0])
        k.m = Matrix.Translation((s * x, at[1], at[2]))
        k.box((0.13, 0.25, 0.33), (0, 0, 0), CANVAS, bevel=0.03, taper=0.92, rough=0.9)
        k.box((0.142, 0.09, 0.325), (s * 0.004, 0.1, 0), HIDE, bevel=0.026, rough=0.55)
        k.box((0.05, 0.11, 0.2), (s * 0.07, -0.055, 0), CANVAS, bevel=0.018, rough=0.9)
        for z in (-0.095, 0.095):
            k.box((0.008, 0.19, 0.026), (s * 0.074, 0.03, z), HIDE, bevel=0.002, rough=0.55)
            k.box((0.006, 0.026, 0.034), (s * 0.08, -0.03, z), BRASS, bevel=0.002, rough=0.3, metal=0.85)
    k.m = Matrix.Identity(4)
    # Straps across the seat.
    for z in (-0.06, 0.06):
        k.tube([(at[0], at[1] + 0.13, at[2] + z), (0.1, at[1] + 0.2, at[2] + z), (-0.1, at[1] + 0.2, at[2] + z), (-(x_right or at[0]), at[1] + 0.13, at[2] + z)], 0.014, HIDE, 5, squash=0.4, rough=0.6)
    return k.build(ao=0.45, ao_dist=0.2, ground=False)


def topbox(at, legs):
    """A painted tin trunk, the kind every Indian household owns. at = its base middle."""
    k = Kit('add_box', 0.7)
    TIN, BRASS = 0x2f5d57, 0xc09a45
    y, z = at
    W, H, D = 0.38, 0.21, 0.27
    k.box((W, H, D), (0, y + H / 2, z), TIN, bevel=0.012, rough=0.4, metal=0.25)
    k.box((W + 0.014, 0.07, D + 0.014), (0, y + H + 0.012, z), TIN, bevel=0.014, rough=0.4, metal=0.25)
    k.box((W + 0.018, 0.009, D + 0.018), (0, y + H - 0.018, z), BRASS, rough=0.35, metal=0.7)
    for s in (-1, 1):
        for q in (-1, 1):
            k.box((0.035, 0.035, 0.035), (s * (W / 2 - 0.013), y + 0.017, z + q * (D / 2 - 0.013)), BRASS, bevel=0.006, rough=0.35, metal=0.7)
        k.tube([(s * 0.09, y + 0.004, z), (s * legs[0], legs[1], legs[2])], 0.009, BLACK, 6, **fr)
    # Truck-art lotus on the back.
    f = z - D / 2 - 0.001
    for ring, (n, R, col) in enumerate(((10, 0.068, 0xd9a02e), (8, 0.05, 0xc8463c), (6, 0.03, 0xf0e3c4))):
        for i in range(n):
            a = i / n * TAU
            c, sn = math.cos(a), math.sin(a)
            w = R * 0.36
            d = f - 0.0012 * (ring + 1)
            pt = lambda u, v: (u * c - v * sn, y + 0.1 + u * sn + v * c, d)
            k.add([pt(0, 0), pt(R * 0.55, w), pt(R, 0), pt(R * 0.55, -w)], [[0, 1, 2, 3]], col, rough=0.5)
    k.box((0.04, 0.05, 0.012), (0, y + H - 0.02, z - D / 2 - 0.008), BRASS, bevel=0.004, rough=0.3, metal=0.8)
    # A strip of red reflector.
    k.box((0.26, 0.016, 0.004), (0, y + 0.022, f), 0xb3221c, rough=0.25)
    return k.build(ao=0.4, ao_dist=0.2, ground=False)


def guard(top, wide, low, r=0.0125):
    """Crash bars around the engine. Points are (x, y, z) on the left."""
    k = Kit('add_guard', 0.75)
    for s in (-1, 1):
        t, w, l = [(s * p[0], p[1], p[2]) for p in (top, wide, low)]
        a = (w[0] * 0.98, w[1] + (t[1] - w[1]) * 0.55, w[2] * 0.96 + t[2] * 0.04)
        c = (w[0] * 0.98, w[1] - (w[1] - l[1]) * 0.55, w[2] * 0.9 + l[2] * 0.1)
        k.tube([t, (w[0] * 0.55, t[1] - 0.005, t[2] * 0.5 + w[2] * 0.5), a, w, c, (w[0] * 0.5, l[1] + 0.012, l[2] * 0.6 + w[2] * 0.4), l], r, CHROME, 9, smooth=3, **chrome)
        k.tube([(w[0] * 0.985, w[1] + 0.055, w[2]), (w[0] * 1.0, w[1], w[2]), (w[0] * 0.985, w[1] - 0.055, w[2])], r * 1.75, RUBBER, 8, smooth=2, rough=0.85)
    return k.build(ao=0.3, ao_dist=0.2, ground=False)


def flags(ends, sag, pivot, ahead=0.0, n=9, size=0.066):
    """Prayer flags strung across the handlebar. ends = left end (x, y, z)."""
    k = Kit('add_flags')
    LUNG = [0x2f5fae, 0xf0ece0, 0xb92f2a, 0x2f7d46, 0xe3b02c]
    a = Vector(ends)
    def string(t):
        u = t * 2 - 1
        return Vector((a.x * -u, a.y - sag * (1 - u * u), a.z + ahead * (1 - u * u)))
    k.tube([string(i / 10) for i in range(11)], 0.0022, 0xe8e0cc, 5, rough=0.8)
    for i in range(n):
        t0, t1 = (i + 0.08) / n, (i + 0.92) / n
        def cloth_(u, v, t0=t0, t1=t1):
            p = string(t0 + (t1 - t0) * u)
            return (p.x, p.y - size * v, p.z - 0.012 * v)
        k.sheet(cloth_, 2, 2, LUNG[i % 5], rough=0.9, wave=True)
    return k.build(origin=pivot, ao=0.0)


def finish(name, b, f, wf, wr, h, t, pivot, hl, lp, fit, clock, extras, ao=0.62):
    """Bake, check the budget, take pictures, export. `fit` says where a rider sits, holds on and rests a foot:
    seat (y, z), bars, peg (x, y, z), roll (y, z) and how wide the tank holds the knees."""
    body = b.build(ao=ao, ao_dist=0.3)
    fork = f.build(origin=pivot, ao=0.5, ao_dist=0.2)
    head = h.build(origin=tuple(hl))
    tail = t.build(origin=tuple(lp))
    needle, face, up = clock
    levers = fit['bars'].levers
    bare = [body, fork, wf, wr, head, tail, needle] + levers + FEET
    budget(name, bare, 120000 if Kit.hero > 1 else 15000)
    budget(name + ' with every add-on', bare + extras, 140000 if Kit.hero > 1 else 17500)
    # The rider is a model of their own; the bike only marks the places where the two touch.
    seat, roll = fit['seat'], fit['roll']
    marks = dict(seat=(0, *seat), roll=(0, *roll), grip=fit['bars'].centre, grip_end=fit['bars'].end, peg=fit['peg'], knee=(fit['knee'], 0, 0), dial=face, dial_up=face + up)
    at = lambda p: Vector((p[0], -p[2], p[1]))
    place_ = bpy.data.objects.new('rider', None)
    place_.location = at(marks['seat'])
    bpy.context.scene.collection.objects.link(place_)
    spots = [place_]
    for key, p in marks.items():
        e = bpy.data.objects.new('at_' + key, None)
        e.location = at(p)
        bpy.context.scene.collection.objects.link(e)
        parent(e, place_)
        spots.append(e)
    for o in (wf, head, needle, *levers):
        parent(o, fork)
    for o in (tail, *FEET):
        parent(o, body)
    if '--no-render' not in sys.argv:
        bike = [body, fork, wr]
        preview(f'{name}_side.png', bike, az=-90, el=4, size=(1000, 680))
        preview(f'{name}_34.png', bike, az=-38, el=12, size=(1000, 760))
        preview(f'{name}_left.png', bike + extras, az=60, el=10, size=(1000, 760))
        preview(f'{name}_view.png', bike, az=180, el=38, target=(0, 1.06, 0.36), dist=0.95, size=(1100, 800), lens=38)
    glass = [o for o in bpy.data.objects if o.name == 'glass']
    for o in glass:
        parent(o, fork)
    export(f'{name}.glb', bare + glass + spots + extras, uv=14)
