"""Bodies for things that move: vehicle hulls, people and four-legged animals.

Paint parts take a colour of their own in the game, one per vehicle or person, so each model gives many looks.
Everything faces +z. The game swings legs below the hip and turns the wheels, which are drawn separately.
"""
from helpers import *

WHITE = 0xffffff
RUBBER, STEEL, DARK, GLASS = 0x17181a, 0xb9bcbd, 0x1b1c1f, 0x0f1417
gloss = dict(rough=0.28, metal=0.05)
matt = dict(rough=0.6)
glass = dict(rough=0.07, metal=0.1)
chrome = dict(rough=0.2, metal=0.9)
cloth = dict(rough=0.88)
HEAD, TAIL, AMBER = 0xfff0c8, 0xc81408, 0xff8a10


def ring(z, w, y0, y1, n=16, p=3.2, dx=0.0):
    """A rounded-square section across the body: half width w, from y0 up to y1."""
    cy, h = (y0 + y1) / 2, (y1 - y0) / 2
    out = []
    for i in range(n):
        a = (i + 0.5) / n * TAU
        c, s = math.cos(a), math.sin(a)
        out.append((dx + math.copysign(abs(c) ** (2 / p), c) * w, cy + math.copysign(abs(s) ** (2 / p), s) * h, z))
    return out


def hull(k, secs, col=WHITE, n=16, p=3.2, **kw):
    """Skin sections of (z, half width, bottom, top) from back to front."""
    kw = {**gloss, **kw}
    k.loft([ring(*s, n=n, p=p) for s in secs], col, **kw)


def quad(k, a, b, c, d, col, **kw):
    k.add([a, b, c, d], [[0, 1, 2, 3]], col, **kw)


def side(k, x, pts, col, **kw):
    """A flat shape on both flanks, given as (z, y) points."""
    for s in (-1, 1):
        k.add([(s * x, y, z) for z, y in pts], [list(range(len(pts)))[::s]], col, **kw)


def lamp(k, at, r, col, axis=(0, 0, 1), depth=0.04, seg=10, rim=True):
    if rim:
        k.cyl(at, axis, r * 1.2, depth, STEEL, seg, **chrome)
    o = Vector(at) + Vector(axis).normalized() * depth * 0.5
    k.cyl(tuple(o), axis, r, depth * 0.6, col, seg, rough=0.15, glow=True)


def arch(k, z, r, x, low, y=None):
    """The dark hollow a wheel sits in, cut off at the sill."""
    cy = r * 0.9 if y is None else y
    pts = [(z + math.cos(i / 14 * math.pi) * r, cy + math.sin(i / 14 * math.pi) * r) for i in range(15)]
    side(k, x, [(z - r, low)] + pts[::-1] + [(z + r, low)], 0x0c0c0d, rough=0.95)


def letters(k, text, at, size, col, y=0, x=0, res=1, **kw):
    k.text(text, at, size, col, y=y, x=x, res=res, **{**dict(rough=0.6), **kw})


# ---------------------------------------------------------------- people
SKIN = [0x8a5a3c, 0x9c6b48, 0x74482f]


def limb(k, pts, r, col, seg=7, **kw):
    k.tube(pts, r, col, seg, smooth=2, **{**cloth, **kw})


def head(k, at, skin, hair=0x17120f, r=0.105, cap=None, beard=False, helmet=None, scarf=None, turn=0):
    x, y, z = at
    if helmet is not None:
        k.ball((x, y + 0.02, z), (r * 1.27, r * 1.32, r * 1.42), WHITE if helmet == 'accent' else helmet, 12, 8, paint='accent' if helmet == 'accent' else False, **gloss)
        k.ball((x, y + r * 0.12, z + r * 0.62), (r * 1.17, r * 0.56, r * 0.92), GLASS, 12, 6, **glass)
        k.tube([(x, y - r * 2.2, z - r * 0.4), (x, y - r * 0.8, z - r * 0.1)], r * 0.62, 0x2a2624, 8, **cloth)
        return
    k.ball((x, y, z), (r * 0.86, r * 1.14, r), skin, 11, 8, rough=0.7)
    k.ball((x, y - r * 0.12, z + r * 0.95), (r * 0.17, r * 0.24, r * 0.2), skin, 6, 4, rough=0.7)
    k.ball((x, y + r * 0.2, z - r * 0.16), (r * 0.96, r * 1.06, r * 0.98), hair, 11, 7, rough=0.85)
    k.tube([(x, y - r * 1.9, z - r * 0.2), (x, y - r * 0.7, z)], r * 0.5, skin, 7, rough=0.7)
    for s in (-1, 1):
        k.ball((x + s * r * 0.34, y + r * 0.08, z + r * 0.9), (r * 0.13, r * 0.07, r * 0.08), 0x1a1210, 5, 4, rough=0.4)
    if beard:
        k.ball((x, y - r * 0.68, z + r * 0.4), (r * 0.7, r * 0.6, r * 0.62), beard, 9, 6, rough=0.9)
    if cap == 'pahadi':
        # The Himachali topi: grey wool with a bright woven band.
        k.cyl((x, y + r * 0.98, z - r * 0.05), (0, 1, 0), r * 1.03, r * 0.62, 0x6e6a64, 12, r2=r * 0.96, **cloth)
        k.lathe([(r * 1.08, 0), (r * 1.08, r * 0.52)], (x, y + r * 0.7, z - r * 0.05), (0, 1, 0), 0xa3242c, 12, a0=20, a1=160, **cloth)
        k.lathe([(r * 1.1, 0), (r * 1.1, r * 0.13)], (x, y + r * 0.88, z - r * 0.05), (0, 1, 0), 0xe5b030, 12, a0=20, a1=160, **cloth)
    elif cap == 'wool':
        k.ball((x, y + r * 0.42, z - r * 0.05), (r * 1.08, r * 0.95, r * 1.1), WHITE, 11, 7, paint='accent', **cloth)
    if scarf is not None:
        k.ball((x, y + r * 0.2, z - r * 0.16), (r * 1.12, r * 1.24, r * 1.1), WHITE if scarf == 'accent' else scarf, 11, 8, paint='accent' if scarf == 'accent' else False, **cloth)
        k.loft([ring(z - 0.02, r * 1.0, y - r * 2.3, y - r * 0.5, 10, 2), ring(z - r * 1.3, r * 1.1, y - r * 3.4, y - r * 0.4, 10, 2)], WHITE if scarf == 'accent' else scarf, paint='accent' if scarf == 'accent' else False, **cloth)


def torso(k, hip, chest, w=0.2, col=WHITE, paint=True, depth=0.13, **kw):
    """From hips to shoulders, leaning if the two points do."""
    a, b = Vector(hip), Vector(chest)
    out = []
    for t, wx, dz in ((0, 0.86, 1.0), (0.3, 0.84, 0.95), (0.62, 1.0, 1.08), (0.86, 1.06, 1.0), (1.0, 0.72, 0.7), (1.06, 0.34, 0.45)):
        c = a.lerp(b, t)
        up = (b - a).normalized()
        f = up.cross(Vector((-1, 0, 0))).normalized()
        n = 12
        out.append([c + Vector((1, 0, 0)) * math.cos(i / n * TAU) * w * wx + f * math.sin(i / n * TAU) * depth * dz for i in range(n)])
    k.loft(out, col, paint=paint, **{**cloth, **kw})


def seated(k, seat, hands, feet, lean=0.12, coat=True, legs=0x2c3442, helmet=0xe8e3d6, wave=None, skin=SKIN[1], scale=1.0, boots=0x1c1512):
    """Someone on a saddle. hands and feet are for the left side; the right mirrors them. wave lifts the left arm."""
    s0 = Vector(seat)
    chest = s0 + Vector((0, 0.5 * scale, lean))
    torso(k, s0 - Vector((0, 0.02, 0)), chest, 0.19 * scale, paint=coat and 'accent', col=WHITE if coat else 0x3a4a42)
    head(k, tuple(chest + Vector((0, 0.2 * scale, 0.05))), skin, helmet=helmet)
    for s in (-1, 1):
        h = Vector((hands[0] * s, hands[1], hands[2]))
        f = Vector((feet[0] * s, feet[1], feet[2]))
        sh = chest + Vector((s * 0.19 * scale, -0.045, 0))
        if s == 1 and wave:
            el = sh + Vector((0.2, 0.06, 0.02))
            top = sh + Vector((0.24, 0.36, 0.05))
            limb(k, [sh, el, top], [0.058, 0.05, 0.036], WHITE, paint=coat and 'accent')
            k.ball(tuple(top + Vector((0, 0.07, 0))), (0.045, 0.08, 0.025), skin, 7, 5, rough=0.7)
        else:
            el = sh.lerp(h, 0.5) + Vector((s * 0.07, -0.07, -0.05))
            limb(k, [sh, el, h], [0.058, 0.05, 0.036], WHITE, paint=coat and 'accent')
            k.ball(tuple(h), 0.045, 0x201d1b, 7, 5, **cloth)
        hip = s0 + Vector((s * 0.1, 0.02, 0.02))
        knee = hip.lerp(f, 0.42) + Vector((s * 0.07, 0.13, 0.17))
        limb(k, [hip, knee, f + Vector((0, 0.06, -0.02))], [0.092, 0.07, 0.05], legs, 8)
        k.box((0.09, 0.09, 0.25), tuple(f + Vector((0, 0.03, 0.05))), boots, bevel=0.02, **cloth)


def standing(name, tall=1.68, legs=0x3a3d46, robe=None, cap=None, beard=False, scarf=None, skin=SKIN[1], shawl=None, extra=None, hem=0.75, arm_out=0.0, lim=1400):
    """Someone on their feet. Legs hang free below the hip so that the game can walk them."""
    k = Kit(name)
    f = tall / 1.68
    hip = 0.86 * f
    for s in (-1, 1):
        limb(k, [(s * 0.085, hip + 0.02, 0), (s * 0.09, hip * 0.52, 0.015), (s * 0.085, 0.08, -0.01)], [0.085 * f, 0.062 * f, 0.045 * f], legs, 7)
        k.box((0.085, 0.075, 0.23), (s * 0.085, 0.037, 0.035), 0x241a15, bevel=0.018, **cloth)
    torso(k, (0, hip - 0.02, 0), (0, 1.4 * f, 0.0), 0.195 * f)
    if robe is not None:
        # A kurta, skirt or habit, open at the hem.
        rows = []
        for t in (0, 0.35, 0.7, 1):
            y = hip + 0.1 - (hip + 0.1 - hem * hip * (1 - 0)) * t if hem < 1 else hip
            w = 0.185 + 0.05 * t
            rows.append([(math.cos(i / 12 * TAU) * w, y, math.sin(i / 12 * TAU) * (0.13 + 0.05 * t)) for i in range(12)])
        k.loft(rows, WHITE if robe is True else robe, caps=False, paint=robe is True, **cloth)
    for s in (-1, 1):
        sh = Vector((s * 0.2 * f, 1.36 * f, 0))
        hand = Vector((s * (0.27 + arm_out * 0.1) * f, 0.83 * f + arm_out * 0.2, 0.05 + arm_out * 0.25))
        el = sh.lerp(hand, 0.5) + Vector((s * 0.02, 0, -0.03))
        limb(k, [sh, el, hand], [0.055, 0.047, 0.036], WHITE, paint=True)
        k.ball(tuple(hand - Vector((0, 0.05, 0))), (0.032, 0.06, 0.04), skin, 6, 5, rough=0.7)
    head(k, (0, 1.565 * f, 0.02), skin, cap=cap, beard=beard, scarf=scarf)
    if shawl is not None:
        rows = []
        for y, w, d in ((1.44, 0.10, 0.09), (1.39, 0.235, 0.15), (1.2, 0.275, 0.19), (0.98, 0.285, 0.2)):
            rows.append([(math.cos(i / 14 * TAU) * w * f, y * f - 0.05 * math.sin(i / 14 * TAU * 2), math.sin(i / 14 * TAU) * d) for i in range(14)])
        k.loft(rows, WHITE if shawl == 'accent' else shawl, caps=False, paint='accent' if shawl == 'accent' else False, **cloth)
    if extra:
        extra(k)
    return k


# ---------------------------------------------------------------- animals
def beast(name, L, hip, girth, neck, headsize, leg, col, belly=None, paint=True, tail=None, hump=0.0, hair=0.0, sit=False, muzzle=None, detail=1.0):
    """A four-legged animal, from its length, height at the hip and girth. The coat takes the game's colour."""
    k = Kit(name, detail)
    kw = dict(rough=0.9, paint=paint)
    b = girth / 2
    # Lying down, it is the belly that rests on the ground.
    y = b * 1.0 if sit else hip + b * 0.72
    secs = []
    for t, w, h, up in ((0, 0.35, 0.45, 0.12), (0.07, 0.78, 0.8, 0.06), (0.2, 0.97, 0.97, 0.03), (0.42, 1.06, 1.04, -0.05), (0.62, 1.02, 1.03, -0.03), (0.8, 0.9, 1.02, 0.03 + hump), (0.93, 0.68, 0.86, 0.07 + hump * 0.6), (1.0, 0.42, 0.55, 0.12)):
        z = (t - 0.5) * L
        n = 12
        secs.append([(math.cos(i / n * TAU) * b * w * 0.82, y + up * girth + math.sin(i / n * TAU) * b * h, z) for i in range(n)])
    k.loft(secs, col, **kw)
    # Neck and head.
    n0 = Vector((0, y + girth * 0.18, L * 0.42))
    n1 = Vector((0, y + neck[0], L * 0.5 + neck[1]))
    k.tube([n0, n0.lerp(n1, 0.55) + Vector((0, 0.02, 0)), n1], [b * 0.72, b * 0.5, headsize * 0.62], col, 9, smooth=2, **kw)
    hz, m = headsize, muzzle or 0x3a2c26
    k.tube([n1 + Vector((0, hz * 0.18, -hz * 0.35)), n1 + Vector((0, hz * 0.1, hz * 0.25)), n1 + Vector((0, -hz * 0.42, hz * 1.15)), n1 + Vector((0, -hz * 0.62, hz * 1.6))], [hz * 0.42, hz * 0.6, hz * 0.4, hz * 0.3], col, 9, smooth=2, **kw)
    k.ball(tuple(n1 + Vector((0, -hz * 0.62, hz * 1.62))), (hz * 0.32, hz * 0.27, hz * 0.2), m, 8, 5, rough=0.5)
    for s in (-1, 1):
        k.ball(tuple(n1 + Vector((s * hz * 0.5, hz * 0.08, hz * 0.45))), hz * 0.1, 0x0e0a08, 6, 4, rough=0.15)
        k.ball(tuple(n1 + Vector((s * hz * 0.85, hz * 0.2, -hz * 0.1))), (hz * 0.45, hz * 0.2, hz * 0.09), col, 7, 5, z=s * -14, y=s * 18, **kw)
    # Legs: two joints each, slightly bent behind.
    for f in (-1, 1):
        for s in (-1, 1):
            z, x = f * L * 0.37, s * b * 0.5
            if sit:
                if f > 0:
                    # Forelegs tucked back under the chest, knees forward.
                    k.tube([(x * 1.1, y - b * 0.2, z - 0.06), (x * 1.5, leg * 1.7, z + 0.2), (x * 1.35, leg * 0.9, z - 0.16)], [leg * 2.4, leg * 1.6, leg * 0.95], col, 7, smooth=1, **kw)
                    hoof = (x * 1.35, leg * 0.8, z - 0.18)
                else:
                    # The haunch spreads, and the hind foot comes forward beside the belly.
                    k.ball((x * 1.45, y * 0.72, z + 0.1), (b * 0.42, b * 0.68, b * 0.92), col, 9, 6, **kw)
                    k.tube([(x * 2.0, leg * 1.8, z - 0.08), (x * 2.25, leg * 1.1, z + 0.18), (x * 2.2, leg * 0.9, z + 0.4)], [leg * 1.5, leg * 1.1, leg * 0.95], col, 7, smooth=1, **kw)
                    hoof = (x * 2.2, leg * 0.8, z + 0.43)
                k.ball(hoof, (leg * 1.05, leg * 0.8, leg * 1.4), m, 6, 4, rough=0.7)
                continue
            knee = 0.06 * hip if f > 0 else -0.14 * hip
            k.tube([(x, hip + b * 0.5, z), (x * 1.05, hip * 0.98, z), (x * 1.0, hip * 0.5, z + knee), (x * 1.0, 0.07 * hip, z + (0 if f > 0 else -0.04 * hip))], [leg * 2.5, leg * 1.9, leg * 1.05, leg * 0.85], col, 7, smooth=1, **kw)
            k.cyl((x, 0.045 * hip, z + 0.01), (0, 1, 0), leg * 1.12, 0.09 * hip, m, 7, r2=leg * 0.9, rough=0.7)
    if tail:
        p = [(0, y + girth * 0.32, -L * 0.49), (0, y + tail[0], -L * 0.49 - tail[1]), (0, y + tail[2], -L * 0.49 - tail[3])]
        if sit:
            p = [p[0], (0.12, 0.10, -L * 0.52), (0.34, leg, -L * 0.42)]
        k.tube(p, [leg * 0.7, leg * 0.5, leg * tail[4]], col, 6, smooth=2, **kw)
        if len(tail) > 5:
            k.ball(p[2], (leg * 0.8, leg * 2.2, leg * 0.8), 0x2a2019, 6, 5, rough=0.95)
    if hair:
        # A skirt of long hair, for the yak.
        for s in (-1, 1):
            v, n = [], 14
            for i in range(n + 1):
                z = (i / n - 0.5) * L * 0.95
                drop_ = hair * (0.8 + 0.2 * math.sin(i * 2.7))
                v += [(s * b * 0.84, y + b * 0.05, z), (s * b * (0.98), y - b * 0.55, z), (s * b * 0.86, y - b * 0.7 - drop_, z)]
            k.add(v, [q for i in range(n) for q in ([3 * i, 3 * i + 1, 3 * i + 4, 3 * i + 3], [3 * i + 1, 3 * i + 2, 3 * i + 5, 3 * i + 4])], col, rough=0.95, paint=paint)
    return k, n1, hz, y
