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
        prof, n = [(p.x, p.y) for p in catmull([(x, y, 0) for x, y in prof], 3)], n * 3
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
        return fine_wheel(k, axle, R, w, disc_side, rim, spokes + (4 if style == 'wire' else 0), rim_col, rim_fin, disc, style, knobs)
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


def smooth_loop(pts, n=6):
    """A closed outline through points, rounded."""
    q = catmull([(*p, 0) for p in list(pts) + list(pts[:3])], n)
    return [(v.x, v.y) for v in q[n:n + len(pts) * n]]


def slab(w, d, r, n=7):
    """Rounded rectangle, w across and d deep."""
    out = []
    for cx, cy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        out += [(cx * (w / 2 - r) + r * math.cos(math.radians(a0 + 90 * i / n)), cy * (d / 2 - r) + r * math.sin(math.radians(a0 + 90 * i / n))) for i in range(n + 1)]
    return out


def stadium(r0, r1, d, n=22, dy=0.0):
    """Two circles and their tangents: the usual shape of an engine cover."""
    t = math.asin((r0 - r1) / d)
    front = [(-(math.cos(a) * r0), math.sin(a) * r0) for a in [-math.pi / 2 - t + (math.pi + 2 * t) * i / n for i in range(n + 1)]]
    back = [(-(-d + math.cos(a) * r1), dy + math.sin(a) * r1) for a in [math.pi / 2 + t + (math.pi - 2 * t) * i / n for i in range(n + 1)]]
    return (front + back)[::-1]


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


def spoke(k, c, r0, r1, a0, a1, wide, deep, col, fin, flare=(0.5, 0.9), x=0.0, seg=12, n=8):
    """One arm of a cast wheel: a rounded bar that swells into the hub and the rim. wide and deep are (at the hub, at the rim)."""
    rings = []
    for i in range(n + 1):
        t = i / n
        a = math.radians(a0 + (a1 - a0) * t)
        out, along = Vector((0, math.sin(a), math.cos(a))), Vector((0, -math.cos(a), math.sin(a)))
        grow = 1 + flare[0] * max(0, 1 - t / 0.22) ** 2 + flare[1] * max(0, 1 - (1 - t) / 0.20) ** 2
        ww, dd = (wide[0] + (wide[1] - wide[0]) * t) * grow / 2, (deep[0] + (deep[1] - deep[0]) * t) / 2
        ring = []
        for s in range(seg):
            q = s / seg * TAU
            u, v = math.copysign(abs(math.cos(q)) ** 0.55, math.cos(q)), math.copysign(abs(math.sin(q)) ** 0.55, math.sin(q))
            ring.append(Vector(c) + out * (r0 + (r1 - r0) * t) + along * u * ww + Vector((x + v * dd, 0, 0)))
        rings.append(ring)
    k.loft(rings, col, caps=False, **fin)


def knobbly(k, c, R, w, n):
    """Blocks of rubber for rough roads: pairs down the middle, bigger ones out on the shoulders."""
    dull = dict(rough=0.95)
    for i in range(n):
        a = i / n * 360
        for s in (-1, 1):
            k.box((w * 0.21, 0.011, 0.024), arc(c, R - 0.0035, a + s * 90 / n, s * w * 0.135), RUBBER, x=90 - a - s * 90 / n, y=s * 7, bevel=0.0022, plain=True, **dull)
            k.box((w * 0.17, 0.013, 0.030), arc(c, R - 0.0125, a + 180 / n, s * w * 0.375), RUBBER, x=90 - a - 180 / n, z=-s * 30, bevel=0.0025, plain=True, **dull)


def fine_wheel(k, axle, R, w, disc_side, rim, spokes, rim_col, rim_fin, disc, style='wire', knobs=0):
    """A wheel to be looked at from a hand's breadth."""
    X = (1, 0, 0)
    c = (0, axle[1], axle[2])
    side = [(rim + 0.004, -0.36), (rim + 0.012, -0.44), (rim + 0.022, -0.485), (rim + 0.034, -0.49), (rim + 0.036, -0.502), (rim + 0.040, -0.502), (rim + 0.042, -0.492), (R - w * 0.30, -0.5), (R - w * 0.18, -0.478),
            (R - 0.017, -0.40), (R - 0.010, -0.31), (R - 0.0045, -0.20), (R - 0.001, -0.09)]
    if knobs:
        side = [(r - (0.007 if r > R - 0.02 else 0), x) for r, x in side]
    k.lathe([(r, x * w) for r, x in side] + [(R - (0.007 if knobs else 0), 0)] + [(r, -x * w) for r, x in side[::-1]], c, X, RUBBER, 44, **(dict(rough=0.93) if knobs else tyre))
    if knobs:
        knobbly(k, c, R, w, round(knobs * 0.75))
    # Rim: rolled lips, a deep well between them.
    lip = [(rim + 0.010, -0.37), (rim + 0.0125, -0.385), (rim + 0.0115, -0.405), (rim + 0.006, -0.408), (rim + 0.001, -0.395), (rim - 0.004, -0.36), (rim - 0.008, -0.29), (rim - 0.010, -0.16), (rim - 0.0125, -0.05)]
    k.lathe([(r, x * w) for r, x in lip] + [(r, -x * w) for r, x in lip[::-1]], c, X, rim_col, 44, **rim_fin)
    k.lathe([(0, -0.066), (0.012, -0.066), (0.013, -0.060), (0.024, -0.060), (0.026, -0.052), (0.034, -0.050), (0.057, -0.049), (0.059, -0.047), (0.059, -0.043), (0.057, -0.041), (0.040, -0.036), (0.034, -0.026), (0.032, 0),
             (0.034, 0.026), (0.040, 0.036), (0.057, 0.041), (0.059, 0.043), (0.059, 0.047), (0.057, 0.049), (0.034, 0.050), (0.026, 0.052), (0.024, 0.060), (0.013, 0.060), (0.012, 0.066), (0, 0.066)], c, X, ALLOY, 20, rough=0.3, metal=0.9)
    if style != 'wire':
        # Cast in one piece: a stout hub with a bearing seal, and arms that run out into the rim.
        k.lathe([(0.030, -0.058), (0.046, -0.054), (0.049, -0.048), (0.050, 0), (0.049, 0.048), (0.046, 0.054), (0.030, 0.058)], c, X, rim_col, 32, **rim_fin)
        for s in (-1, 1):
            k.lathe([(0.030, 0), (0.030, 0.004), (0.020, 0.005), (0.019, 0.003), (0.012, 0.003)], (s * 0.055, c[1], c[2]), (s, 0, 0), BLACK, 24, rough=0.6)
        for i in range(spokes):
            a = i / spokes * 360
            if style == 'split':
                fork = rim * 0.50
                spoke(k, c, 0.044, fork + 0.006, a, a, (0.034, 0.030), (0.052, 0.034), rim_col, rim_fin, flare=(0.5, 0.35))
                for d in (-1, 1):
                    spoke(k, c, fork - 0.008, rim - 0.006, a + d * 2.0, a + d * 93 / spokes, (0.019, 0.015), (0.033, 0.026), rim_col, rim_fin, flare=(0.1, 1.0), seg=10, n=6)
            else:
                spoke(k, c, 0.044, rim - 0.006, a, a + 9, (0.028, 0.016), (0.052, 0.027), rim_col, rim_fin)
        # Balance weights clipped to the lip.
        for q in (70, 76):
            k.box((0.004, 0.006, 0.020), arc(c, rim + 0.0035, q, w * 0.395), 0x8e8e8c, x=90 - q, bevel=0.001, rough=0.5, metal=0.7)
    for i in range(spokes if style == 'wire' else 0):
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
            for m in range(8):
                a = m / 8 * TAU + TAU / 16
                e = q if math.cos(a) > 0 else p
                out.append(e + u * (math.cos(a) * 0.0068) + v * (math.sin(a) * (0.0068 if abs(math.sin(a)) < 0.9 else 0.0060)))
            x0, x1 = CHAIN_X + s * wide, CHAIN_X + s * (wide - 0.0016)
            vs = [(x0, o.y, o.x) for o in out] + [(x1, o.y, o.x) for o in out]
            fs = [list(range(8)), list(range(8, 16))[::-1]] + [[j, 8 + j, 8 + (j + 1) % 8, (j + 1) % 8] for j in range(8)]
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
        if Kit.hero > 1:
            seg, rows = 52, 42
            # Its two halves are welded along a flange underneath.
            for s in (-1, 1):
                b.tube([(q.x * s, q.y, q.z) for q in (self.at(0.05 + 0.9 * i / 28, -0.62, 0.001) for i in range(29))], 0.0028, WHITE, 5, **gloss)
        b.loft([[self.at(i / rows, -s / seg * TAU) for s in range(seg)] for i in range(rows + 1)], WHITE, **{**gloss, **k})

    def patch(self, b, tc, pc, rt, rp, off, col, seg=14, rows=2, skew=0.0, **kw):
        """Oval laid on both flanks. skew leans it forward."""
        if Kit.hero > 1:
            seg, rows = 44, max(rows, 4)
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
        if Kit.hero > 1:
            n, rows = n * 4, max(rows * 2, 2)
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


def pleats(b, secs, zs, col, r=0.0042, deg=14, n=18, **kw):
    """Seams sewn across a pad, sunk into it, following the same rings."""
    q, zz = catmull([(s[1], s[2], s[3]) for s in secs], 6), [v.x for v in catmull([(s[0], 0, 0) for s in secs], 6)]
    for z in zs:
        i = max(0, min(len(zz) - 2, next((j for j, v in enumerate(zz) if v > z), len(zz)) - 1))
        w = q[i].lerp(q[i + 1], (z - zz[i]) / max(zz[i + 1] - zz[i], 1e-6))
        pts = []
        for j in range(n + 1):
            a = math.radians(deg + (180 - 2 * deg) * j / n)
            c, s = math.cos(a), math.sin(a)
            pts.append((math.copysign(abs(c) ** 0.72, c) * w.x, (w.y + w.z) / 2 + abs(s) ** 0.72 * (w.y - w.z) / 2 - r * 0.55, z))
        b.tube(pts, r, col, 5, **{'rough': 0.75, **kw})


def shroud(b, pts, bulge=0.012, col=WHITE, finish=gloss, seg=5, crease=None, screws=()):
    """A pressed cover on each flank, from its corners on the left, bowed outwards, its edge turned in.
    crease = (corner it runs to, height, width) presses a sharp fold into it; screws = where along the corners it is bolted on."""
    ring = catmull([Vector(p) for p in list(pts) + list(pts[:3])], seg)[seg:seg + len(pts) * seg]
    mid = sum(ring, Vector()) / len(ring)
    n, W = len(ring), (0.25, 0.5, 0.72, 0.88, 0.96, 1.0)
    fold = lambda p, w: 0.0
    if crease:
        d = ring[round(crease[0] * seg) % n] - mid
        d = Vector((0, d.y, d.z)).normalized()
        # High on the line, falling away gently behind it and steeply below.
        def fold(p, w):
            off = ((p.y - mid.y) * d.z - (p.z - mid.z) * d.y) * w
            return crease[1] * max(0.0, 1 - (off / crease[2] if off > 0 else -off / (crease[2] * 2.6)))
    for s in (-1, 1):
        at = lambda p, w, x=0.0: Vector((s * (mid.x + (p.x - mid.x) * w + bulge * (1 - w ** 2.5) + fold(p, w) + x), mid.y + (p.y - mid.y) * w, mid.z + (p.z - mid.z) * w))
        verts = [at(mid, 0)] + [at(p, w) for w in W for p in ring] + [at(p, 0.985, -0.010) for p in ring]
        rows = len(W) + 1
        faces = [[0, 1 + i, 1 + (i + 1) % n] for i in range(n)] + [[1 + j * n + i, 1 + (j + 1) * n + i, 1 + (j + 1) * n + (i + 1) % n, 1 + j * n + (i + 1) % n] for j in range(rows - 1) for i in range(n)]
        area = sum(ring[i - 1].z * ring[i].y - ring[i].z * ring[i - 1].y for i in range(n))
        b.add(verts, faces if (area < 0) == (s > 0) else [f[::-1] for f in faces], col, **finish)
        for q in screws:
            p = ring[round(q * seg) % n]
            b.lathe([(0.0085, -0.002), (0.0085, 0.002), (0.0065, 0.0042), (0.0038, 0.0042), (0.0034, 0.0015), (0, 0.0015)], at(p, 0.82, 0.0), (s, 0, 0), BLACK, 16, rough=0.4, metal=0.5)


def side_panel(b, c, size, x, bulge=0.02, line=True, power=2.0, slope=0.0, n=26):
    """Rounded cover each side. c = (y, z), size = half (height, length)."""
    W = (0, 0.55, 0.88, 1)
    if Kit.hero > 1:
        n, W = 76, (0, 0.25, 0.5, 0.7, 0.84, 0.93, 0.975, 1)
    for s in (-1, 1):
        if Kit.hero > 1:
            # Its lock, and a rubber grommet.
            for q, e, col, fin in ((0.0, 0.0105, CHROME, chrome), (-size[1] * 0.62, 0.006, RUBBER, dict(rough=0.9))):
                b.lathe([(e, 0), (e, 0.003), (e * 0.8, 0.0045), (0, 0.0045)], (s * (x + bulge * (1 - (0.55 if q == 0 else 0.65) ** 3) - 0.001), c[0] + size[0] * 0.5 + slope * q, c[1] + q), (s, 0.12, 0), col, 16, **fin)
        def p(i, w, s=s):
            a = i / n * TAU
            ca, sa = math.cos(a), math.sin(a)
            z = c[1] + math.copysign(abs(ca) ** (2 / power), ca) * size[1] * w
            y = c[0] + math.copysign(abs(sa) ** (2 / power), sa) * size[0] * w + slope * (z - c[1])
            return Vector((s * (x + bulge * (1 - w ** 3) - 0.018 * (w > 0.99)), y, z))
        pv = [p(i, v) for v in W for i in range(n)]
        pf = [[j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i] for j in range(len(W) - 1) for i in range(n)]
        b.add(pv, [f if s < 0 else f[::-1] for f in pf], WHITE, **gloss)
        if line:
            ln = [p(i, 0.80 + 0.05 * j) + Vector((s * 0.0014, 0, 0)) for j in range(2) for i in range(n)]
            lf = [[i, (i + 1) % n, n + (i + 1) % n, n + i] for i in range(n)]
            b.add(ln, [f if s < 0 else f[::-1] for f in lf], WHITE, **trim)


def coil(b, top, bot, R, r, turns, col, per=12, **kw):
    """A spring wound between two seats."""
    top, bot = Vector(top), Vector(bot)
    ax, L = (bot - top).normalized(), (bot - top).length
    q = Vector((0, 1, 0)).rotation_difference(ax)
    n = turns * per
    b.tube([top + q @ Vector((math.cos(i / per * TAU) * R, L * i / n, math.sin(i / per * TAU) * R)) for i in range(n + 1)], r, col, 5, **{**dict(rough=0.35, metal=0.5), **kw})
    for p in (top, bot):
        b.lathe([(R * 0.55, -0.003), (R + r * 1.5, -0.003), (R + r * 1.6, 0.0), (R + r * 1.5, 0.003), (R * 0.55, 0.003)], p, ax, ALLOY, 18, **alloy)


def shock(b, s, top, bot, body=CHROME, spring=0x202023, finish=chrome):
    top, bot = Vector((s * top[0], top[1], top[2])), Vector((s * bot[0], bot[1], bot[2]))
    ax, L = (bot - top).normalized(), (bot - top).length
    if Kit.hero > 1:
        b.cyl(top + ax * 0.055, ax, 0.026, 0.11, body, 16, bevel=0.005, **finish)
        b.cyl(top + ax * (L * 0.5), ax, 0.0085, L * 0.72, CHROME, 12, **chrome)
        coil(b, top + ax * 0.112, top + ax * (L - 0.052), 0.0215, 0.0038, 9, spring)
        b.cyl(top + ax * (L - 0.025), ax, 0.02, 0.05, ALLOY, 14, bevel=0.004, **alloy)
        for q, e in ((top, 0.018), (bot, 0.016)):
            b.cyl(q + Vector((s * 0.004, 0, 0)), (1, 0, 0), e, 0.028, BLACK, 16, bevel=0.003, **fr)
            bolts(b, q + Vector((s * 0.018, 0, 0)), (s, 0, 0), 0, 1, 0.009, 0.007)
        return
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
    if Kit.hero > 1:
        # A cup on a rubber stalk, with a ribbed lens that faces the traffic it speaks to.
        z = 1 if at[2] > 0 else -1
        c = Vector((s * (at[0] + 0.01), at[1], at[2]))
        k.tube([(s * stem[0], stem[1], stem[2]), (s * (at[0] - r * 0.6), at[1], at[2] - z * r * 0.35)], [0.0075, 0.0058], BLACK, 8, rough=0.75)
        k.lathe([(0, -r * 1.15), (r * 0.55, -r * 1.02), (r * 0.90, -r * 0.62), (r * 1.04, -r * 0.05), (r * 1.06, r * 0.10), (r * 0.98, r * 0.14)], c, (0, 0, z), BLACK, 26, rough=0.35, metal=0.25)
        prof = [(r * 0.97, r * 0.10)]
        for i in range(1, 9):
            a = i / 9 * math.pi / 2
            prof += [(r * 0.96 * math.cos(a), r * (0.12 + 0.62 * math.sin(a))), (r * 0.96 * math.cos(a) - r * 0.035, r * (0.12 + 0.62 * math.sin(a)))]
        k.lathe(prof + [(0, r * 0.76)], c, (0, 0, z), AMBER, 24, rough=0.18, signal=True)
        return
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
        if Kit.hero > 1:
            b.lathe([(0, -0.05), (0.0125, -0.05)] + [(0.0135 if i % 2 else 0.0112, -0.046 + i * 0.0061) for i in range(16)] + [(0.0125, 0.05), (0, 0.05)], (s * x, y, z), (1, 0, 0), RUBBER, 12, rough=0.9)
        else:
            b.cyl((s * x, y, z), (1, 0, 0), 0.0125, 0.1, RUBBER, 8, rough=0.9)
        b.tube([(s * 0.08, y + 0.005, z - 0.02), (s * (x - 0.043), y, z)], 0.01, BLACK, 6, **fr)
        if rear:
            b.cyl((s * (x - 0.013), rear[0], rear[1]), (1, 0, 0), 0.0115, 0.08, RUBBER, 8, rough=0.9)
            b.tube([(s * 0.1, rear[0] + 0.06, rear[1] + 0.07), (s * (x - 0.05), rear[0], rear[1])], 0.0085, BLACK, 5, **fr)
    feet([(x - 0.038, y + 0.02, z), (x - 0.02, y + 0.02, z + 0.11), (x - 0.008, y + 0.034, z + 0.145)],
         [(-x + 0.048, y + 0.005, z + 0.01), (-x - 0.012, y - 0.007, z + 0.11), (-x - 0.01, y + 0.002, z + 0.145)])


def chain(b, axr, z0, y0, x=0.082):
    y, z = axr[1], axr[2]
    if Kit.hero > 1:
        fine_chain(b, axr, (y0, z0))
        mid, lean = z + (z0 - z) * 0.47, math.degrees(math.atan2(y0 - y, z0 - z))
        b.box((0.026, 0.020, (z0 - z) * 0.68), (CHAIN_X, (y + y0) / 2 + 0.118, mid), BLACK, x=-lean - 2, bevel=0.005, **fr)
        b.box((0.004, 0.046, (z0 - z) * 0.68), (CHAIN_X + 0.0125, (y + y0) / 2 + 0.100, mid), BLACK, x=-lean - 2, bevel=0.0012, **fr)
        # Axle nuts, chain adjusters, and the back brake with its hose and little cylinder.
        for s in (-1, 1):
            b.cyl((s * 0.124, y, z), (1, 0, 0), 0.0165, 0.012, CHROME, 6, bevel=0.0015, **chrome)
            b.cyl((s * 0.122, y, z), (1, 0, 0), 0.0095, 0.03, CHROME, 12, bevel=0.0015, **chrome)
            b.tube([(s * 0.115, y + 0.001, z - 0.018), (s * 0.115, y + 0.001, z - 0.058)], 0.0036, CHROME, 6, **chrome)
            b.box((0.010, 0.032, 0.006), (s * 0.112, y + 0.001, z - 0.044), ALLOY, bevel=0.0012, **alloy)
        c = arc(axr, 0.118, 62, -0.07)
        for d in (-1, 1):
            b.box((0.021, 0.046, 0.078), c + Vector((d * 0.0155, 0, 0)), 0x26262a, x=28, bevel=0.008, rough=0.45, metal=0.45)
        b.tube([c + Vector((-0.01, 0.025, 0.02)), (-0.088, y + 0.165, z + 0.15), (-0.104, y + 0.115, z + 0.32), (-0.106, y0 + 0.075, z0 - 0.07)], 0.0038, RUBBER, 5, smooth=6, rough=0.7)
        b.cyl((-0.108, y0 + 0.08, z0 - 0.055), (0, 1, 0.1), 0.0125, 0.075, 0x26262a, 14, bevel=0.003, rough=0.4, metal=0.5)
        return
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
        if Kit.hero > 1:
            for s in (-1, 1):
                x = s * self.half
                seal = self.ax[1] + (top - self.ax[1]) * (0.145 if usd else 0.445)
                d = (self.at(0.4) - self.at(0.8)).normalized()
                f.lathe([(r * 0.62, -0.012), (r * 0.80, -0.011), (r * 0.86, -0.004), (r * 1.04, 0.0), (r * 1.06, 0.010), (r * 0.9, 0.013)], self.at(seal, x), d, RUBBER, 24, rough=0.7)
                # The foot that grips the axle, split and bolted.
                bolts(f, (x + s * r * 0.78, self.ax[1] + 0.020, self.ax[2] - self.lead * 0.5 - 0.024), (s, 0, 0), 0, 1, 0.006, 0.006)
                f.box((0.004, 0.030, 0.048), self.at(self.ax[1] + 0.20, x + s * r * 0.98), 0xb85a10, x=-math.degrees(math.atan(self.tan)), bevel=0.001, rough=0.2)
            self.clamp(f, top - 0.004, 0.022, col if usd else CHROME)
            self.clamp(f, top - 0.17, 0.030, None)
            return
        for y in (top - 0.004, top - 0.17):
            f.box((self.half * 2 + 0.056, 0.027, 0.066), self.at(y), BLACK, x=-math.degrees(math.atan(self.tan)), bevel=0.009, **fr)


    def clamp(self, f, y, thick, cap):
        """Forged yoke that holds both legs: the thing in the middle of a rider's view. cap is the colour of the nuts on top, or None underneath."""
        up = (self.at(y + 1) - self.at(y)).normalized()
        h = self.half
        half = [(h + 0.041, 0.004), (h + 0.034, 0.030), (h + 0.006, 0.041), (h - 0.030, 0.030), (0.040, 0.030), (0.0, 0.040)]
        back = [(0.0, -0.046), (0.036, -0.038), (h - 0.034, -0.026), (h + 0.004, -0.040), (h + 0.034, -0.028)]
        loop_ = half + [(-x, z) for x, z in half[-2::-1]] + [(-x, z) for x, z in back[::-1]] + back[1:]
        f.cut(smooth_loop(loop_, 7), [], thick, self.at(y), up, 0x26262a, bevel=0.005, up=(0, 0, 1), rough=0.42, metal=0.45)
        for s in (-1, 1):
            # Pinch bolts at the back of each leg.
            f.cyl(self.at(y, s * (h - 0.020)) + Vector((0, 0, -0.040)), (1, 0, 0), 0.0075, 0.030, 0x26262a, 12, bevel=0.002, rough=0.4, metal=0.5)
            bolts(f, self.at(y, s * (h - 0.036)) + Vector((0, 0, -0.040)), (-s, 0, 0), 0, 1, 0.0052, 0.005)
            if cap:
                top = self.at(y, s * h) + up * (thick / 2)
                f.lathe([(0.030, -0.002), (0.030, 0.004), (0.0275, 0.0065), (0.021, 0.0065)], top, up, cap, 30, rough=0.25, metal=0.85)
                f.cyl(top + up * 0.010, up, 0.0165, 0.010, cap, 6, bevel=0.0012, rough=0.28, metal=0.85)
                f.cyl(top + up * 0.017, up, 0.0065, 0.006, BLACK, 12, bevel=0.001, **fr)
        if cap:
            top = self.at(y) + up * (thick / 2)
            f.cyl(top + up * 0.002, up, 0.0225, 0.004, ALLOY, 24, bevel=0.001, **alloy)
            f.cyl(top + up * 0.011, up, 0.0175, 0.016, CHROME, 6, bevel=0.0015, **chrome)
            f.lathe([(0.011, 0.0), (0.0105, 0.003), (0.007, 0.004), (0.006, 0.001), (0, 0.001)], top + up * 0.019, up, CHROME, 20, **chrome)


def risers(f, xs, low, high, col=BLACK, fin=fr, r=0.0125):
    """Posts under the handlebar, each with a cap over it held by two bolts."""
    for s in (-1, 1):
        for x in xs:
            a, b = Vector((s * x, *low)), Vector((s * x, *high))
            f.tube([a, a.lerp(b, 0.5), b], [r * 1.12, r, r * 1.05], col, 16, **fin)
            f.cyl(b, (1, 0, 0), 0.0215, 0.028, col, 22, bevel=0.0025, **fin)
            f.box((0.030, 0.0025, 0.050), b, 0x0c0c0d, x=-18, rough=0.7)
            for d in (-0.0175, 0.0175):
                bolts(f, b + Vector((0, 0.0125 - d * 0.3, d)), (0, 1, -0.32), 0, 1, 0.0042, 0.005)
                f.box((0.022, 0.018, 0.012), b + Vector((0, 0.003 - d * 0.3, d)), col, x=-18, bevel=0.003, **fin)


def ignition(f, at, up, fob=0x6b3a1e):
    """The key in its lock, on a leather fob that hangs over the yoke."""
    at, up = Vector(at), Vector(up).normalized()
    f.lathe([(0.0165, -0.012), (0.0165, 0.003), (0.0145, 0.005), (0.0115, 0.005), (0.011, 0.0035), (0, 0.0035)], at, up, CHROME, 28, **chrome)
    f.lathe([(0.0112, 0.0036), (0, 0.0036)], at, up, 0x17171a, 20, rough=0.5)
    side = Vector((1, 0, 0))
    m = Matrix((side, up.cross(side) * -1, up)).transposed().to_4x4()
    m.translation = at
    f.m = m
    f.box((0.0024, 0.009, 0.020), (0, 0, 0.012), 0xb9b8b4, bevel=0.0005, rough=0.3, metal=0.9)
    f.box((0.0075, 0.022, 0.019), (0, 0, 0.027), 0x141416, bevel=0.0028, rough=0.55)
    f.m = Matrix.Identity(4)
    top = at + up * 0.033
    f.ring(top + Vector((0.004, 0.0, -0.004)), (0.3, 0, 1), 0.0085, 0.0009, CHROME, 18, 5, **chrome)
    f.tube([top + Vector((0.007, -0.006, -0.006)), top + Vector((0.012, -0.020, -0.012)), top + Vector((0.014, -0.046, -0.016))], [0.0055, 0.0100, 0.0115], fob, 10, smooth=4, squash=0.22, rough=0.6)


def filler(b, at, tilt=0.0, R=0.0335, col=CHROME, fin=chrome, bolts_=0):
    """Fuel cap: stepped, on a rubber ring, with a flap over its keyhole; or an aircraft one, ringed with little bolts."""
    at, up = Vector(at), Vector((0, 1, tilt)).normalized()
    if bolts_:
        b.lathe([(R * 1.28, -0.004), (R * 1.28, 0.002), (R * 1.24, 0.0038), (R * 0.97, 0.0038), (R * 0.95, 0.002)], at, up, col, 48, **fin)
        b.lathe([(R * 0.94, 0.0), (R * 0.94, 0.0045), (R * 0.90, 0.006), (0, 0.0068)], at, up, col, 44, **fin)
        bolts(b, at + up * 0.0034, up, R * 1.11, bolts_, 0.0032, 0.0022)
    else:
        b.lathe([(R * 1.12, -0.005), (R * 1.12, 0.0015), (R * 1.02, 0.003)], at, up, RUBBER, 34, rough=0.9)
        b.lathe([(R, 0.0), (R, 0.0075), (R * 0.96, 0.0092), (R * 0.85, 0.0098), (R * 0.82, 0.0112), (R * 0.36, 0.0132), (0, 0.0135)], at, up, col, 46, **fin)
    b.box((0.010, 0.003, 0.019), at + up * (0.0078 if bolts_ else 0.0138) + Vector((0, 0, -0.004)), 0x9a9a98, x=math.degrees(tilt), rough=0.3, metal=0.9)
    b.cyl(at + up * (0.0078 if bolts_ else 0.0140) + Vector((0, 0, 0.007)), (1, 0, 0), 0.0022, 0.012, 0x8a8a88, 10, rough=0.3, metal=0.9)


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
        f.tube([(-p[0], p[1], p[2]) for p in pts[:0:-1]] + list(pts), r, col, 15, smooth=8 if Kit.hero > 1 else 4, **finish)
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
            k.tube([at(-0.106, 0.002, 0.030), at(-0.088, 0.002, 0.037), at(-0.055, 0.001, 0.0445), at(-0.005, -0.001, 0.0475), at(0.045, -0.002, 0.0465), at(0.064, -0.002, 0.0485)], [0.0085, 0.0075, 0.0062, 0.0062, 0.0060, 0.0052], lever[0], 8, smooth=5 if Kit.hero > 1 else 2, squash=0.72, **lever[1])
            k.ball(at(0.067, -0.002, 0.049), 0.0072, lever[0], 8, 6, **lever[1])
            self.levers.append(k.build(origin=at(-0.098, 0.002, 0.034), ao=0.0))
            # Clutch cable on the left, brake hose on the right, both looping in front of the clocks.
            h = Vector(hose)
            a0 = Vector(at(-0.118, 0.004 if s > 0 else 0.012, 0.034))
            f.tube([a0, a0 + Vector((-s * 0.016, 0.002, 0.012))], 0.0062, CHROME if s > 0 else BLACK, 6, **(chrome if s > 0 else fr))
            f.tube([a0, a0 + Vector((-s * 0.05, 0.006, 0.045)), Vector((s * (0.10 + h.x), h.y + (a0.y - h.y) * 0.45, h.z + 0.075)), Vector((s * h.x, h.y, h.z))], 0.0042, RUBBER, 6, smooth=10 if Kit.hero > 1 else 4, rough=0.7)
            if bar_end:
                e = g1 + Vector((0.034, 0.045, 0.03))
                f.tube([m(g1, s), m(g1 + Vector((0.022, 0.006, 0.006)), s), m(e, s)], 0.006, BLACK, 8, smooth=6 if Kit.hero > 1 else 0, **fr)
                _mirror(f, m(e + Vector((0.006, 0.045, 0.0)), s), s, bar_end, BLACK, fr)
            if mirror:
                tip, R, mc, mf = mirror
                st = Vector(at(-0.106, 0.018, 0.010, 1))
                f.tube([m(st - Vector((0, 0.006, 0)), s), m(st + Vector((0, 0.012, 0)), s)], 0.0072, mc, 8, **mf)
                f.tube([m(st, s), m(st.lerp(Vector(tip), 0.55) + Vector((-0.012, 0.01, 0.004)), s), m(tip, s)], 0.0048, mc, 8, smooth=9 if Kit.hero > 1 else 3, **mf)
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
    n = 54 if Kit.hero > 1 else 18
    ring = [(math.cos(i / n * TAU), math.sin(i / n * TAU)) for i in range(n)]
    f.add([Vector(at) - z * 0.001] + [Vector(at) + (x * a + y * b) * R * 0.945 for a, b in ring],
          [[0, 1 + (i + 1) % n, 1 + i] for i in range(n)], WHITE,
          cols=[(0.5, 0.5, 0)] + [(0.5 + a / 2, 0.5 + b / 2, 0) for a, b in ring], rough=0.05, mirror=True)


def fine_lens(h, at, axis, prof, led, also=None):
    """A real reflector with a hooded bulb in it, or a projector with a ring of light; the clear front is a node of its own."""
    R, rim = prof[0]
    if led:
        h.lathe([(R * 0.99, rim - 0.006), (R * 0.90, rim - 0.018), (R * 0.72, rim - 0.022), (R * 0.70, rim - 0.034), (R * 0.44, rim - 0.036)], at, axis, 0x1a1b1e, 44, rough=0.3, metal=0.5)
        h.lathe([(R * 0.93, rim - 0.010), (R * 0.90, rim - 0.0085), (R * 0.84, rim - 0.0125), (R * 0.84, rim - 0.018)], at, axis, 0xf6f3ea, 48, rough=0.15, glow=True)
        h.lathe([(R * 0.44, rim - 0.036), (R * 0.44, rim - 0.014), (R * 0.40, rim - 0.011), (R * 0.37, rim - 0.014)], at, axis, 0x8e9194, 36, rough=0.2, metal=0.9)
        h.lathe([(R * 0.37, rim - 0.018), (R * 0.30, rim - 0.008), (R * 0.16, rim - 0.001), (0, rim + 0.001)], at, axis, 0xe4ebf2, 32, rough=0.05, metal=0.2, glow=True)
    else:
        h.lathe([(R * 0.985 * math.sqrt(i / 16), rim - 0.080 + 0.078 * i / 16) for i in range(16, 0, -1)], at, axis, 0xe8e9ea, 44, rough=0.06, metal=0.95, glow=True)
        h.lathe([(0.026, rim - 0.078), (0.026, rim - 0.073), (0.011, rim - 0.068), (0.011, rim - 0.046), (0.008, rim - 0.038), (0, rim - 0.035)], at, axis, 0xf6f2e6, 20, rough=0.1, glow=True)
        h.lathe([(0.0145, rim - 0.054), (0.0150, rim - 0.028), (0.012, rim - 0.022), (0, rim - 0.020)], at, axis, 0x8d9094, 20, rough=0.15, metal=0.9)
    g = Kit('glass')
    SEG, verts = 112, []
    q = Vector((0, 1, 0)).rotation_difference(Vector(axis).normalized())
    rows = catmull([(r, y, 0) for r, y in prof], 5)
    for p in rows:
        for i in range(SEG):
            a = i / SEG * TAU
            x = p.x * math.cos(a)
            # Pressed flutes run up and down, except in the clear middle.
            k = 0 if led else 0.0009 * math.cos(x * 700) * min(1, max(0, (p.x - 0.02) / 0.02)) * min(1, max(0, (R - p.x) / 0.01))
            verts.append(at + q @ Vector((x, p.y + k, p.x * math.sin(a))))
    g.add(verts, [[i * SEG + s, i * SEG + (s + 1) % SEG, (i + 1) * SEG + (s + 1) % SEG, (i + 1) * SEG + s] for i in range(len(rows) - 1) for s in range(SEG)], WHITE, rough=0.05)
    if also:
        also(g)
    g.build(origin=tuple(at), ao=0.0)


def lens(h, at, axis, prof, led=False, also=None):
    """Headlamp glass: a bright bowl behind it, a shielded bulb in the middle and flutes across.
    prof = (radius, height) from the rim in."""
    R = prof[0][0]
    if Kit.hero > 1:
        return fine_lens(h, Vector(at), axis, prof, led, also)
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
        b.lathe([(r, 0), (r, h), (0, h * 1.15)], Vector(at) + q @ Vector((math.cos(a) * R, 0, math.sin(a) * R)), axis, col, 8, **fin)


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
    if Kit.hero > 1:
        t = math.radians(ang)
        out, along = Vector((0, math.sin(t), math.cos(t))), Vector((0, math.cos(t), -math.sin(t)))
        shape = smooth_loop([(-0.050, -0.014), (-0.030, -0.024), (0.030, -0.024), (0.050, -0.014), (0.046, 0.018), (0.022, 0.030), (-0.022, 0.030), (-0.046, 0.018)], 5)
        for d in (-1, 1):
            f.cut(shape, [], 0.024, c + Vector((d * 0.0175, 0, 0)), (1, 0, 0), col, bevel=0.0055, up=out, rough=0.38, metal=0.5)
        f.cut(smooth_loop([(-0.030, -0.008), (0.030, -0.008), (0.026, 0.012), (-0.026, 0.012)], 5), [], 0.020, c + out * 0.022, (1, 0, 0), col, bevel=0.003, up=out, rough=0.38, metal=0.5)
        for d in (-0.019, 0.019):
            f.lathe([(0.0150, 0), (0.0150, 0.002), (0.0125, 0.0035), (0.0105, 0.0015), (0, 0.0015)], c + along * d + Vector((side * 0.0295, 0, 0)), (side, 0, 0), ALLOY, 24, **alloy)
            f.cyl(c + along * d * 1.9 + out * 0.008 + Vector((side * 0.030, 0, 0)), (1, 0, 0), 0.0062, 0.010, CHROME, 6, bevel=0.001, **chrome)
        f.cyl(c + out * 0.020, (1, 0, 0), 0.0032, 0.050, CHROME, 8, **chrome)
        # Bleed nipple under its rubber cap, and the banjo bolt of the hose.
        f.tube([c + along * 0.030 + out * 0.026 + Vector((side * 0.018, 0, 0)), c + along * 0.032 + out * 0.044 + Vector((side * 0.018, 0, 0))], [0.0048, 0.0036], RUBBER, 8, rough=0.8)
        hose = [c + Vector((side * 0.012, 0.028, -0.004)), c + Vector((side * 0.022, 0.11, -0.03)), c + Vector((side * 0.008, 0.26, -0.105)), c + Vector((side * -0.02, up - 0.12, -0.21)), c + Vector((side * -0.03, up, -0.235))]
        f.cyl(hose[0] + Vector((0, -0.003, 0)), (side, 0, 0), 0.0075, 0.016, CHROME, 6, bevel=0.001, **chrome)
        f.tube([hose[0], hose[0].lerp(hose[1], 0.35)], 0.0058, 0x8d8c88, 8, rough=0.35, metal=0.8)
        f.tube(hose, 0.0038, RUBBER, 7, smooth=8, rough=0.7)
        return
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


# ------------------------------------------------------------------ engines
# Outline of a crankcase about its middle, as (ahead, up).
CRANKCASE = [(-0.235, 0.05), (-0.235, -0.045), (-0.205, -0.098), (-0.11, -0.112), (0.02, -0.118), (0.115, -0.10), (0.158, -0.035), (0.150, 0.045), (0.095, 0.108), (-0.02, 0.118), (-0.13, 0.105), (-0.20, 0.09)]


def crankcase(b, at, wide, col, fin, size=(1, 1), pts=CRANKCASE, lugs=()):
    """Two castings bolted together down the middle, ribbed in front."""
    y, z = at
    out = lambda g: [(-p[0] * size[0] * g, p[1] * size[1] * g) for p in smooth_loop(pts)]
    for s in (-1, 1):
        b.cut(out(1.0), [], wide / 2, (s * wide / 4, y, z), (1, 0, 0), col, bevel=0.007, **fin)
    b.cut(out(1.03), [], 0.007, (0, y, z), (1, 0, 0), col, bevel=0.0015, **fin)
    for i in range(5):
        b.box((wide * 0.8, 0.007, 0.05), (0, y - 0.103 * size[1] + i * 0.012, z + (0.110 + i * 0.012) * size[0]), col, x=40, bevel=0.002, **fin)
    for ly, lz in lugs:
        b.cyl((0, ly, lz), (1, 0, 0), 0.017, wide * 0.66, col, 14, bevel=0.003, **fin)
        b.cyl((0, ly, lz), (1, 0, 0), 0.007, wide * 0.84, CHROME, 8, bevel=0.001, **chrome)
    bolts(b, (0, y - 0.118 * size[1], z), (0, -1, 0), 0, 1, 0.011, 0.010)


def cover(b, s, x, y, zc, r, zb, rb, col, fin, hub=BLACK, hub_fin=dict(rough=0.4), ring=None):
    """Engine side cover: a stepped casting over the crank at zc and the shaft behind it at zb, with its screws and a round cap."""
    d = zc - zb
    b.cut(stadium(r, rb, d), [], 0.024, (s * (x + 0.010), y, zc), (1, 0, 0), col, bevel=0.006, **fin)
    b.cut(stadium(r * 0.93, rb * 0.86, d), [], 0.014, (s * (x + 0.022), y, zc), (1, 0, 0), col, bevel=0.005, **fin)
    o = x + 0.0275
    b.lathe([(r * 0.80, 0), (r * 0.80, 0.007), (r * 0.76, 0.010), (r * 0.70, 0.010), (r * 0.68, 0.007), (r * 0.40, 0.012), (0, 0.014)], (s * o, y, zc), (s, 0, 0), ring or col, 44, **fin)
    b.lathe([(r * 0.30, 0), (r * 0.30, 0.004), (r * 0.27, 0.006), (0.0, 0.0065)], (s * (o + 0.0125), y, zc), (s, 0, 0), hub, 28, **hub_fin)
    b.lathe([(rb * 0.58, 0), (rb * 0.58, 0.004), (rb * 0.52, 0.007), (0, 0.008)], (s * (o + 0.001), y, zb), (s, 0, 0), col, 26, **fin)
    for i in range(9):
        a = math.radians(-100 + i * 25)
        bolts(b, (s * (x + 0.0225), y + math.sin(a) * r * 0.965, zc + math.cos(a) * r * 0.965), (s, 0, 0), 0, 1, 0.0048, 0.005)
    for q in (-0.8, 0.8):
        bolts(b, (s * (x + 0.0225), y + q * rb, zb - rb * 0.38), (s, 0, 0), 0, 1, 0.0048, 0.005)


def barrel(b, at, tilt, n, pitch, size, r, col, fin, core=0x202022, heads=5, rocker=(ALLOY, dict(rough=0.22, metal=0.92)), thick=0.0036):
    """Air-cooled cylinder: thin fins round a dark core, deeper ones on the head, a rocker box on top. Returns the height reached along it."""
    w, d = size
    up = Vector((0, math.cos(math.radians(tilt)), math.sin(math.radians(tilt))))
    o = Vector((0, *at))
    lay = lambda ww, dd, rr, t, h, c, f, bev: b.cut(slab(ww, dd, rr), [], t, o + up * h, up, c, bevel=bev, up=(0, 0, 1), **f)
    dull = dict(rough=0.55, metal=0.5)
    H = (n - 1) * pitch
    lay(w * 0.78, d * 0.74, r * 0.95, H + heads * pitch + 0.02, (H + heads * pitch) / 2, core, dull, 0.003)
    lay(w * 0.90, d * 0.90, r * 0.8, 0.012, -0.012, core, dull, 0.003)
    for i in range(n):
        lay(w, d, r, thick, i * pitch, col, fin, thick * 0.26)
    h = H
    for i in range(heads):
        h += pitch * 1.06
        lay(w * 1.04 - i * 0.004, d * 1.06 - i * 0.004, r, thick * 1.2, h, col, fin, thick * 0.3)
    h += 0.016
    lay(w * 0.88, d * 0.87, r * 0.85, 0.024, h, col, fin, 0.005)
    lay(w * 0.76, d * 0.75, r * 0.75, 0.018, h + 0.020, rocker[0], rocker[1], 0.006)
    lay(w * 0.42, d * 0.47, r * 0.5, 0.005, h + 0.0305, rocker[0], rocker[1], 0.0016)
    for u in (-1, 1):
        for v in (-1, 0, 1):
            bolts(b, o + up * (h + 0.012) + Vector((u * w * 0.405, 0, 0)) + Vector((0, -up.z, up.y)) * v * d * 0.35, up, 0, 1, 0.006, 0.006)
    return h + 0.033


def water_barrel(b, at, tilt, H, size, r, col, fin, ribs=4, rib=None, cam=None):
    """Water-cooled cylinder: smooth sides with a few ribs, a deep head, and a cover with two camshafts under it."""
    w, d = size
    rc, rf = rib or (col, fin)
    cc, cf = cam or (col, fin)
    up = Vector((0, math.cos(math.radians(tilt)), math.sin(math.radians(tilt))))
    fwd = Vector((0, -up.z, up.y))
    o = Vector((0, *at))
    lay = lambda ww, dd, rr, t, h, c, f, bev: b.cut(slab(ww, dd, rr), [], t, o + up * h, up, c, bevel=bev, up=(0, 0, 1), **f)
    lay(w * 0.90, d * 0.90, r, H, H / 2, col, fin, 0.004)
    lay(w, d, r, 0.012, 0.004, col, fin, 0.003)
    for i in range(ribs):
        lay(w * 1.02, d * 1.03, r, 0.0052, H * (0.26 + 0.60 * i / max(1, ribs - 1)), rc, rf, 0.0014)
    lay(w * 1.0, d * 1.02, r, 0.046, H + 0.024, col, fin, 0.005)
    lay(w * 1.03, d * 1.05, r, 0.004, H + 0.049, 0x8a8a88, dict(rough=0.4, metal=0.7), 0.001)
    lay(w * 0.96, d * 0.98, r * 0.9, 0.022, H + 0.061, cc, cf, 0.007)
    for v in (-1, 1):
        b.cyl(o + up * (H + 0.066) + fwd * v * d * 0.26, (1, 0, 0), 0.025, w * 0.88, cc, 26, bevel=0.006, **cf)
        for u in (-1, 1):
            bolts(b, o + up * (H + 0.071) + fwd * v * d * 0.43 + Vector((u * w * 0.40, 0, 0)), up, 0, 1, 0.006, 0.006)
    bolts(b, o + up * (H + 0.073), up, 0, 1, 0.012, 0.004)
    # Coolant leaves the head at the back and comes in at the side.
    return o + up * (H + 0.03)


def radiator(b, at, tilt, size, col=BLACK, cap=-1):
    """Fine fins and flat tubes between two tanks, a fan behind, a pressure cap."""
    w, h = size
    f = b.m
    b.m = place((0, *at), tilt)
    dull = dict(rough=0.6, metal=0.3)
    b.box((w * 0.86, h * 0.94, 0.018), (0, 0, 0), 0x0d0d0e, rough=0.8)
    for i in range(24):
        b.box((w * 0.87, 0.0019, 0.024), (0, h * (-0.455 + 0.91 * i / 23), 0), 0x3c3e41, rough=0.5, metal=0.6)
    for i in range(26):
        x = w * (-0.42 + 0.84 * i / 25)
        b.add([(x, -h * 0.46, 0.0105), (x + 0.0012, -h * 0.46, 0.0105), (x + 0.0012, h * 0.46, 0.0105), (x, h * 0.46, 0.0105)], [[0, 1, 2, 3]], 0x595c60, rough=0.5, metal=0.6)
    for s in (-1, 1):
        b.box((w * 0.07, h, 0.036), (s * w * 0.465, 0, 0), col, bevel=0.008, **dull)
        b.box((w * 1.0, 0.012, 0.032), (0, s * h * 0.497, 0), col, bevel=0.003, **dull)
    b.cyl((cap * w * 0.40, h * 0.5 + 0.008, 0), (0, 1, 0), 0.015, 0.018, col, 20, bevel=0.002, **dull)
    b.cyl((cap * w * 0.40, h * 0.5 + 0.021, 0), (0, 1, 0), 0.0185, 0.007, ALLOY, 20, bevel=0.002, **alloy)
    b.ring((0, 0, -0.030), (0, 0, 1), h * 0.40, 0.007, col, 40, 8, **dull)
    b.cyl((0, 0, -0.034), (0, 0, 1), 0.030, 0.030, col, 20, bevel=0.004, **dull)
    b.m = f


def band_clamp(b, at, axis, r):
    """Steel band round a pipe, pulled tight by a bolt."""
    at, d = Vector(at), Vector(axis).normalized()
    b.lathe([(r, -0.011), (r + 0.0042, -0.011), (r + 0.0050, 0.0), (r + 0.0042, 0.011), (r, 0.011)], at, d, ALLOY, 26, **alloy)
    side = d.cross(Vector((1, 0, 0))).normalized()
    if side.y < 0:
        side = -side
    for q in (-0.005, 0.005):
        b.box((0.004, 0.016, 0.016), at + side * (r + 0.011) + Vector((q, 0, 0)), ALLOY, x=-math.degrees(math.atan2(side.z, side.y)) * -1, bevel=0.001, **alloy)
    b.cyl(at + side * (r + 0.012), (1, 0, 0), 0.0036, 0.026, CHROME, 6, bevel=0.0006, **chrome)


def loom(b, pts, r=0.0062, ties=3):
    """Taped wiring, tied to the frame."""
    b.tube(pts, r, 0x121214, 7, smooth=8, rough=0.75)
    q = catmull(pts, 8)
    for i in range(1, ties + 1):
        k = round(i * (len(q) - 2) / (ties + 1))
        b.ring(q[k], q[k + 1] - q[k], r * 1.12, 0.0016, 0x0c0c0e, 14, 5, rough=0.6)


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
    budget(name, bare, 135000 if Kit.hero > 1 else 15000)
    budget(name + ' with every add-on', bare + extras, 150000 if Kit.hero > 1 else 17500)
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
