"""Walls, roofs, windows, doors, railings, flags and signs shared by every region's buildings."""
from helpers import *

WOOD, WOOD2, WOODL = 0x7d4f30, 0x5c3a26, 0xa8733f
STONE, STONE2 = 0x8f877b, 0x777067
PLASTER, SLATE, SLATE2 = 0xe5d6b8, 0x5d6670, 0x4a525c
TEAL, MAROON, MUSTARD = 0x2f7f7c, 0x8c2f2a, 0xdda032
FLAGS = [0x2f62a8, 0xf0ece0, 0xc23a2e, 0x3a8a4c, 0xe7b02f]
wood = dict(rough=0.82, skin='wood')
stone = dict(rough=0.95, skin='stone')


def plinth(k, w, d, down=2.6, courses=True):
    k.box((w, down + 0.1, d), (0, -down / 2, 0), STONE, **stone)
    if courses:
        rnd = random.Random(int(w * 10))
        for i in range(9):
            x = rnd.uniform(-w / 2 + 0.5, w / 2 - 0.5)
            k.box((rnd.uniform(0.5, 0.9), 0.24, 0.06), (x, -0.25 - 0.32 * (i % 4), d / 2 + 0.01), [STONE2, 0xa39a8c][i % 2], **stone)


def window(k, at, w, h, frame, y=0, panes=True):
    m = k.m
    k.m = m @ place(at, y=y)
    k.box((w + 0.18, h + 0.18, 0.08), (0, 0, 0), frame, **wood)
    k.add([(-w / 2, -h / 2, 0.05), (w / 2, -h / 2, 0.05), (w / 2, h / 2, 0.05), (-w / 2, h / 2, 0.05)], [[0, 1, 2, 3]], 0xf2c67a, rough=0.2, glow=True)
    if panes:
        k.box((0.05, h, 0.03), (0, 0, 0.06), frame, **wood)
        k.box((w, 0.05, 0.03), (0, h * 0.12, 0.06), frame, **wood)
    k.m = m


def door(k, at, w, h, col, y=0):
    m = k.m
    k.m = m @ place(at, y=y)
    k.box((w + 0.2, h + 0.12, 0.08), (0, h / 2 + 0.03, 0), WOOD2, **wood)
    k.box((w, h, 0.06), (0, h / 2, 0.04), col, **wood)
    k.box((w * 0.62, h * 0.3, 0.03), (0, h * 0.68, 0.07), mix(col), **wood)
    k.m = m


def mix(c):
    return mixc(hexlin(c), hexlin(0xffffff), 0.18)


def gable(k, w, d, y, rise, over, col, col2, thick=0.12, rows=5, ridge_z=False, end=None, trim=0xa8733f, skin='slate'):
    """Roof in stepped courses, ridge along x unless ridge_z. `end` paints the walls under it."""
    m = k.m
    if ridge_z:
        k.m = m @ rot(y=90)
        w, d = d, w
    half = d / 2 + over
    L = w + over * 1.6
    s = rise / (d / 2)
    ang = math.degrees(math.atan(s))
    run = half / rows
    for side in (1, -1):
        for i in range(rows):
            z = (half - run * (i + 0.5))
            yy = y + rise - s * z + 0.02 * (rows - i) * 0.3
            k.box((L, thick, run / math.cos(math.radians(ang)) * 1.12), (0, yy + thick / 2, z * side), [col, col2][(i + (side > 0)) % 2], x=side * (ang - 2.2), rough=0.8, skin=skin)
    k.box((L + 0.1, 0.14, 0.34), (0, y + rise + 0.13, 0), col2, rough=0.8, skin=skin)
    # Gable ends
    for e in (1, -1):
        x = e * w / 2
        tri = [(x, y, d / 2), (x, y + rise, 0), (x, y, -d / 2)]
        k.add(tri, [[0, 2, 1] if e > 0 else [0, 1, 2]], WOOD if end is None else end, **(wood if end is None else dict(rough=0.9)))
        k.box((0.1, 0.16, d / 2 / math.cos(math.radians(ang)) * 1.24), (e * (w / 2 + over * 0.72), y + rise / 2 - s * over * 0.35 + 0.0, d / 4 + over * 0.36), trim, x=ang, **wood)
        k.box((0.1, 0.16, d / 2 / math.cos(math.radians(ang)) * 1.24), (e * (w / 2 + over * 0.72), y + rise / 2 - s * over * 0.35 + 0.0, -d / 4 - over * 0.36), trim, x=-ang, **wood)
    k.m = m


def railing(k, a, b, y, col, posts=7, slats=True, h=0.85):
    a, b = Vector(a), Vector(b)
    n = (b - a)
    L = n.length
    ang = math.degrees(math.atan2(-n.z, n.x))
    mid = (a + b) / 2
    k.box((L, 0.08, 0.09), (mid.x, y + h, mid.z), col, y=ang, **wood)
    k.box((L, 0.06, 0.06), (mid.x, y + 0.14, mid.z), col, y=ang, **wood)
    if slats:
        for i in range(posts):
            p = a.lerp(b, (i + 0.5) / posts)
            k.box((0.055, h - 0.1, 0.045), (p.x, y + h / 2, p.z), col, y=ang, **wood)


def flags(k, a, b, sag, n, size=0.34):
    """Prayer flags on a line: blue, white, red, green, yellow, always in that order."""
    a, b = Vector(a), Vector(b)
    q = [a.lerp(b, i / n) - Vector((0, sag * 4 * (i / n) * (1 - i / n), 0)) for i in range(n + 1)]
    for i in range(n):
        p, r = q[i], q[i + 1]
        p, r = p.lerp(r, 0.08), p.lerp(r, 0.92)
        dn = Vector((0, -size * 1.1, 0))
        c = FLAGS[i % 5]
        k.add([p, r, r + dn, p + dn], [[0, 3, 2, 1]], c, rough=0.9, wave=True, cols=[hexlin(c)] * 4)
    d = (b - a).cross(Vector((0, 1, 0))).normalized() * 0.008
    k.add([v for p in q for v in (p - d + Vector((0, 0.012, 0)), p + d - Vector((0, 0.012, 0)))], [[2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2] for i in range(n)], 0x3b3230, rough=0.9)


def bulbs(k, a, b, sag, n):
    a, b = Vector(a), Vector(b)
    for i in range(n):
        t = (i + 0.5) / n
        p = a.lerp(b, t) - Vector((0, sag * 4 * t * (1 - t) + 0.05, 0))
        r = 0.05
        k.add([p + Vector(v) * r for v in ((0, 1.2, 0), (1, 0, 0), (0, 0, 1), (-1, 0, 0), (0, 0, -1), (0, -1.2, 0))], [[0, 2, 1], [0, 3, 2], [0, 4, 3], [0, 1, 4], [5, 1, 2], [5, 2, 3], [5, 3, 4], [5, 4, 1]], 0xffdf9a, rough=0.3, glow=True)


def signboard(k, body, at, w, h, bg, fg, size, y=0, x=0):
    m = k.m
    k.m = m @ place(at, y=y, x=x)
    k.box((w + 0.12, h + 0.12, 0.05), (0, 0, -0.01), WOOD2, **wood)
    k.box((w, h, 0.05), (0, 0, 0.012), bg, rough=0.7)
    k.text(body, (0, 0.01, 0.045), size, fg, rough=0.7)
    k.m = m


def finish(file, makers, lone=()):
    """Budget, photograph and export each building at both levels, and any single-level objects after them."""
    sets = {}
    for fn in makers:
        pair = [fn(0), fn(1)]
        sets[pair[0].name[:-5]] = pair
        budget(pair[0].name, pair[:1], 3000)
        budget(pair[1].name, pair[1:], 420)
    if '--no-render' not in sys.argv:
        for name, pair in sets.items():
            preview(f'{name}.png', pair[:1], az=28, el=9, size=(860, 600), lens=45)
        for o in lone:
            preview(f'{o.name}.png', [o], az=48, el=12, size=(860, 600), lens=45)
    export(f'{file}.glb', [o for p in sets.values() for o in p] + list(lone), quant=13)
