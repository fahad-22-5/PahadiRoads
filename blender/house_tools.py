"""Walls, roofs, windows, doors, railings, flags and signs shared by every region's buildings.

What a wall or roof is made of is a photographed surface picked by SKINS in helpers.py; signboards, packets and scanned
odds and ends lie on one printed sheet (tools/wares.json, blender/wares.py).
Everything here is drawn finely on LOD0 and plainly on LOD1: pass lod on.
"""
import json
from helpers import *

WOOD, WOOD2, WOODL = 0x6f5039, 0x49352a, 0x957350
STONE, STONE2 = 0x9a9388, 0x827b71
PLASTER, SLATE, SLATE2 = 0xd8cbb0, 0x6b7178, 0x5a6168
TEAL, MAROON, MUSTARD = 0x5d827b, 0x7a4a40, 0xb8955a
FLAGS = [0x2f62a8, 0xf0ece0, 0xc23a2e, 0x3a8a4c, 0xe7b02f]
wood = dict(rough=0.82, skin='wood')
stone = dict(rough=0.95, skin='stone')
masonry = dict(rough=0.95, skin='masonry')
concrete = dict(rough=0.92, skin='concrete')
Kit.paged = True
AT = json.load(open(os.path.join(ROOT, 'tools', 'wares.json')))
_wares = None


# ---------------------------------------------------------------- things off the printed sheet
def printed(k, name, at, w, h, y=0, x=0, z=0, part=(0, 0, 1, 1), tint=0xffffff, sag=None):
    """A flat picture facing +z. part picks a piece of it: left, top, right, bottom, 0-1."""
    px, py, pw, ph = AT[name]
    u = lambda a: (px + 1 + a * (pw - 2)) / 2048
    v = lambda b: 1 - (py + 1 + b * (ph - 2)) / 2048  # glTF counts from the top, Blender from the foot
    l, t, r, b = part
    q = [(-w / 2, -h / 2, 0), (w / 2, -h / 2, 0), (w / 2, h / 2, 0), (-w / 2, h / 2, 0)]
    k.add(q, [[0, 1, 2, 3]], tint, m=place(at, x, y, z), rough=0.8, skin='ware', page=[(u(l), v(b)), (u(r), v(b)), (u(r), v(t)), (u(l), v(t))])


def packet(k, name, at, size, part, y=0, tint=0xffffff):
    """A box with the picture on its front and its colour on the other sides."""
    w, h, d = size
    m = k.m
    k.m = m @ place(at, 0, y)
    printed(k, name, (0, 0, d / 2), w, h, part=part, tint=tint)
    l, t, r, b = part
    e = (l + (r - l) * 0.02, t + (b - t) * 0.1, l + (r - l) * 0.06, b - (b - t) * 0.1)
    for a, ww in ((90, d), (-90, d)):
        printed(k, name, ((w / 2) * (1 if a > 0 else -1), 0, 0), ww, h, y=a, part=e, tint=0xb0b0b0)
    printed(k, name, (0, h / 2, 0), w, d, x=-90, part=(l, t, r, t + (b - t) * 0.06), tint=0xd8d8d8)
    k.m = m


def ware(k, name, at, y=0, s=1.0, x=0, z=0, tint=0xffffff):
    """A scanned object standing on a point."""
    global _wares
    if _wares is None:
        _wares = json.load(open(os.path.join(ROOT, 'assets_source', 'baked', 'wares.json')))
    q = _wares[name]
    m = place(at, x, y, z) @ Matrix.Scale(s, 4)
    c = hexlin(tint)
    n = [Vector(v) for v in q['n']]
    # Every face has its own corners on the sheet.
    v = [q['v'][i] for f in q['f'] for i in f]
    faces, i = [], 0
    for f in q['f']:
        faces.append(list(range(i, i + len(f))))
        i += len(f)
    k.add(v, faces, c, m=m, rough=0.8, skin='ware', normals=[n[i] for f in q['f'] for i in f], page=[(t[0], 1 - t[1]) for f in q['t'] for t in f])


# ---------------------------------------------------------------- walls
def plinth(k, w, d, down=2.6, courses=True):
    """Rubble stone under a lip of cement."""
    k.box((w, down + 0.02, d), (0, -down / 2 - 0.07, 0), STONE, **masonry)
    k.box((w + 0.07, 0.14, d + 0.07), (0, -0.02, 0), 0xa29a8c, bevel=0.02 if courses else 0, **concrete)


def beam(k, size, at, col, lod=0, **q):
    """A hewn timber: corners worn round, never quite the same twice."""
    f = 1 + k.rnd.uniform(-0.10, 0.10)
    c = mixc(hexlin(col) if isinstance(col, int) else col, (0.24, 0.20, 0.165), k.rnd.uniform(0, 0.28))
    c = tuple(v * f for v in c)
    k.box(size, at, c, bevel=0.0 if lod or min(size) < 0.035 else min(0.014, min(size) * 0.16), **{**wood, **q})


def planks(k, w, h, at, col, lod=0, y=0, pitch=0.19, across=False, thick=0.028):
    """Boarding on a wall that faces +z before turning. Each board its own shade, with a dark joint between."""
    m = k.m
    k.m = m @ place(at, 0, y)
    L, W = (h, w) if not across else (w, h)
    n = max(1, round(W / pitch)) if not lod else 1
    s = W / n
    for i in range(n):
        p = -W / 2 + s * (i + 0.5)
        f = 1 + k.rnd.uniform(-0.16, 0.13)
        c = mixc(hexlin(col), (0.25, 0.215, 0.18), k.rnd.uniform(0, 0.30))
        c = tuple(v * f for v in c)
        t = thick * (1 + 0.25 * k.rnd.random())
        g = 0.007 if n > 1 else 0
        size, where = ((s - g, L, t), (p, 0, t / 2)) if not across else ((L, s - g, t), (0, p, t / 2))
        k.box(size, where, c, x=(k.rnd.uniform(-0.5, 0.9) if across and n > 1 else 0), **wood)
    k.m = m


def kathkuni(k, w, d, y0, y1, bands, lod=0):
    """Himachal walling: courses of dry stone laced with pairs of deodar beams, whose ends cross at the corners."""
    k.box((w - 0.05, y1 - y0, d - 0.05), (0, (y0 + y1) / 2, 0), STONE, **masonry)
    h = (y1 - y0) / bands
    for i in range(bands):
        y = y0 + h * (i + 1) - 0.07
        if lod:
            k.box((w + 0.04, 0.15, d + 0.04), (0, y, 0), WOOD, **wood)
            continue
        for s in (-1, 1):
            beam(k, (w + 0.34, 0.125, 0.11), (0, y, s * d / 2), WOOD if i % 2 else 0x7b5c43)
            beam(k, (0.11, 0.115, d + 0.34), (s * w / 2, y - 0.118, 0), 0x7b5c43 if i % 2 else WOOD)
            # Cross-ties show their ends between the corners.
            for j in range(3):
                beam(k, (0.10, 0.10, 0.10), ((j - 1) * w * 0.27 + 0.1 * s, y - 0.115, s * (d / 2 + 0.015)), WOOD2)


def window(k, at, w, h, frame, y=0, panes=True, shutters=None, sill=True):
    """Set back in the wall: a deep frame, a sill, thin bars, old glass. panes=False for one seen from afar."""
    m = k.m
    k.m = m @ place(at, y=y)
    glass = lambda z: k.add([(-w / 2, -h / 2, z), (w / 2, -h / 2, z), (w / 2, h / 2, z), (-w / 2, h / 2, z)], [[0, 1, 2, 3]], 0xf2c67a, rough=0.2, glow=True)
    if not panes:
        k.box((w + 0.16, h + 0.16, 0.06), (0, 0, 0), frame, **wood)
        glass(0.045)
        k.m = m
        return
    glass(0.012)
    t, out = 0.085, 0.105
    for s in (-1, 1):
        beam(k, (t, h + t * 2, out), (s * (w / 2 + t / 2), 0, out / 2), frame)
    beam(k, (w + t * 2 + 0.10, t + 0.015, out + 0.03), (0, h / 2 + t / 2, out / 2), frame)
    beam(k, (w + t * 2 + 0.14, 0.055, out + 0.09), (0, -h / 2 - 0.028, out / 2 + 0.03), mixc(hexlin(frame), (0.3, 0.27, 0.23), 0.35))
    # Two casements, each with its own slim frame.
    n = 2 if w > 0.8 else 1
    cw = w / n
    for i in range(n):
        x = -w / 2 + cw * (i + 0.5)
        for s in (-1, 1):
            k.box((0.042, h, 0.035), (x + s * (cw / 2 - 0.021), 0, 0.036), frame, **wood)
            k.box((cw, 0.042, 0.035), (x, s * (h / 2 - 0.021), 0.035), frame, **wood)
        k.box((cw, 0.022, 0.026), (x, h * 0.14, 0.032), frame, **wood)
        k.box((0.020, h, 0.024), (x, 0, 0.031), frame, **wood) if cw > 0.55 else None
    if shutters is not None:
        for s in (-1, 1):
            a = 12 if s > 0 else -19
            k.m = m @ place(at, y=y) @ place((s * (w / 2 + t), 0, out * 0.8), y=-a)
            planks(k, w * 0.47, h + 0.05, (s * w * 0.235, 0, 0), shutters, pitch=0.14, thick=0.02)
            for yy in (-h * 0.3, h * 0.3):
                k.box((w * 0.44, 0.06, 0.018), (s * w * 0.235, yy, 0.034), shutters, **wood)
    k.m = m


def door(k, at, w, h, col, y=0, lod=0, ajar=0):
    """A plank door on a deep frame, with battens, a hasp and a worn step."""
    m = k.m
    k.m = m @ place(at, y=y)
    if lod:
        k.box((w + 0.16, h + 0.08, 0.06), (0, h / 2, 0), col, **wood)
        k.m = m
        return
    for s in (-1, 1):
        beam(k, (0.10, h + 0.1, 0.12), (s * (w / 2 + 0.05), h / 2 + 0.05, 0.05), WOOD2)
    beam(k, (w + 0.34, 0.13, 0.14), (0, h + 0.065, 0.06), WOOD2)
    k.box((w + 0.3, 0.07, 0.26), (0, 0.02, 0.1), 0x8f887c, bevel=0.02, **stone)
    planks(k, w, h, (0, h / 2, 0.005), col, pitch=w / 5)
    for yy in (h * 0.14, h * 0.50, h * 0.86):
        k.box((w * 0.97, 0.11, 0.022), (0, yy, 0.043), col, **wood)
    k.box((0.018, h, 0.012), (0, h / 2, 0.055), WOOD2, **wood)
    k.box((0.22, 0.03, 0.012), (0.05, h * 0.55, 0.066), 0x3a3632, rough=0.5, skin='none')
    k.ring((0.10, h * 0.51, 0.068), (0, 0, 1), 0.03, 0.006, 0x3a3632, 8, 4, rough=0.5, skin='none')
    k.m = m


def mix(c):
    return mixc(hexlin(c), hexlin(0xffffff), 0.18)


# ---------------------------------------------------------------- roofs
def slates(k, L, run, x0, y0, s, side, lod, cols):
    """One slope laid in overlapping stones from the eave up. The slope falls along +z * side from (ridge) y0 at a gradient s."""
    ang = math.atan(s)
    ca, sa = math.cos(ang), math.sin(ang)
    down = run / ca
    k.add([(x0, y0, 0), (x0 + L, y0, 0), (x0 + L, y0 - run * s, run * side), (x0, y0 - run * s, run * side)], [[0, 3, 2, 1] if side > 0 else [0, 1, 2, 3]], cols[0], rough=0.8, skin='slate')
    k.add([(x0, y0 - 0.05, 0), (x0 + L, y0 - 0.05, 0), (x0 + L, y0 - 0.05 - run * s, run * side), (x0, y0 - 0.05 - run * s, run * side)], [[0, 1, 2, 3] if side > 0 else [0, 3, 2, 1]], WOOD2, **wood)
    if lod:
        return
    rows = max(3, round(down / 0.36))
    for r in range(rows):
        t1 = down * (rows - r) / rows + 0.05
        t0 = max(0, t1 - down / rows - 0.10)
        x = x0 - 0.05 + (r % 2) * -0.14
        v, f, c = [], [], []
        while x < x0 + L + 0.02:
            w = k.rnd.uniform(0.28, 0.50)
            a, b = max(x0 - 0.05, x), min(x0 + L + 0.05, x + w - 0.012)
            x += w
            if b - a < 0.08:
                continue
            e = k.rnd.uniform(-0.05, 0.035)
            lift = 0.030 + k.rnd.uniform(0, 0.014)
            cant = k.rnd.uniform(-0.008, 0.008)
            i = len(v)
            for (xx, t, h) in ((a, t0, 0.006), (b, t0, 0.006), (b, t1 + e, lift + cant), (a, t1 + e + k.rnd.uniform(-0.03, 0.03), lift - cant), (b, t1 + e, lift + cant - 0.024), (a, t1 + e, lift - cant - 0.024)):
                v.append((xx, y0 - t * sa + h * ca, (t * ca + h * sa) * side))
            f += [[i, i + 3, i + 2, i + 1], [i + 3, i + 5, i + 4, i + 2]] if side > 0 else [[i, i + 1, i + 2, i + 3], [i + 3, i + 2, i + 4, i + 5]]
            g = k.rnd.uniform(0.66, 1.16)
            q = mixc(hexlin(cols[k.rnd.randrange(len(cols))]), (0.30, 0.25, 0.19), 0.45 * (k.rnd.random() < 0.13))
            c += [tuple(u * g for u in q)] * 4 + [tuple(u * g * 0.5 for u in q)] * 2
        k.add(v, f, 0xffffff, cols=c, rough=0.8, skin='slate', flat=True)


def tin(k, L, run, x0, y0, s, side, lod, cols, pitch=0.152, lap=1.9, rust=0.5):
    """One slope of corrugated iron: real ripples, sheets that overlap, rust that starts at the nails."""
    ang = math.atan(s)
    ca, sa = math.cos(ang), math.sin(ang)
    down = run / ca
    if lod:
        k.add([(x0, y0, 0), (x0 + L, y0, 0), (x0 + L, y0 - run * s, run * side), (x0, y0 - run * s, run * side)], [[0, 3, 2, 1] if side > 0 else [0, 1, 2, 3]], cols[0], rough=0.55, skin='tin')
        return
    rows = max(1, round(down / lap))
    wide = 0.76
    n = max(1, round(L / wide))
    w = L / n
    for r in range(rows):
        t0, t1 = down * r / rows - (0.10 if r else 0), down * (r + 1) / rows + (0.04 if r == rows - 1 else 0)
        up = 0.016 * (rows - r)
        for i in range(n):
            # Sheet by sheet. Each lies a little over its neighbour, and some are older than others.
            x, g = x0 + w * i, k.rnd.uniform(0.80, 1.14)
            col, old = hexlin(cols[k.rnd.randrange(len(cols))]), k.rnd.random() < 0.18
            t2 = t1 + k.rnd.uniform(-0.02, 0.05)
            lift = up + 0.008 * (i % 2)
            at = lambda a, t, e=0: (x + a * (w + 0.03), y0 - t * sa + (lift + e) * ca, (t * ca + (lift + e) * sa) * side)
            v, c, f = [], [], []
            for t in (t0, t0 + (t2 - t0) * 0.55, t2 - 0.14):
                for a in (0, 0.5, 1):
                    v.append(at(a, t))
                    q = rust * ((0.55 if old else 0) + (0.55 if t > t2 - 0.2 else 0.1) * k.rnd.random() + 0.2 * (a != 0.5) * k.rnd.random())
                    c.append(tuple(u * g for u in mixc(col, hexlin(0x74452a), min(0.85, q))))
            for j in range(2):
                for a in range(2):
                    p = j * 3 + a
                    f.append([p, p + 3, p + 4, p + 1] if side > 0 else [p, p + 1, p + 4, p + 3])
            k.add(v, f, 0xffffff, cols=c, rough=0.55, skin='tin')
            # The last hand's breadth shows its ripples against the sky.
            v, c, f = [], [], []
            m = 20 if r == rows - 1 else 4
            for j in range(m + 1):
                e = (0, 0.016, 0, -0.016)[j % 4] if m > 4 else 0
                v += [at(j / m, t2 - 0.14), at(j / m, t2, e)]
                c += [tuple(u * g for u in mixc(col, hexlin(0x74452a), rust * (0.4 + 0.3 * old)))] * 2
            for j in range(m):
                f.append([2 * j, 2 * j + 1, 2 * j + 3, 2 * j + 2] if side > 0 else [2 * j, 2 * j + 2, 2 * j + 3, 2 * j + 1])
            k.add(v, f, 0xffffff, cols=c, rough=0.55, skin='tin')


def gable(k, w, d, y, rise, over, col, col2, thick=0.12, rows=5, ridge_z=False, end=None, trim=0x8a6a4c, skin='slate', lod=None, lace=None, ends=True):
    """A pitched roof, ridge along x unless ridge_z: rafters, battens, and whatever lies on them. `end` paints the walls under it."""
    lod = (1 if rows == 1 else 0) if lod is None else lod
    m = k.m
    if ridge_z:
        k.m = m @ rot(y=90)
        w, d = d, w
    half = d / 2 + over
    L = w + over * 1.6
    s = rise / (d / 2)
    ang = math.degrees(math.atan(s))
    top = y + rise + 0.13
    for side in (1, -1):
        if skin == 'slate':
            slates(k, L, half, -L / 2, top, s, side, lod, (col, col2))
        else:
            tin(k, L, half, -L / 2, top, s, side, lod, (col, col2))
        if not lod:
            # Rafter feet under the eave, and a board along them.
            n = max(4, round(L / 0.75))
            for i in range(n + 1):
                x = -L / 2 + 0.06 + (L - 0.12) * i / n
                zz = half - 0.42
                beam(k, (0.065, 0.10, 0.9), (x, top - s * zz - 0.115, zz * side), WOOD2, x=side * ang)
    if skin == 'slate':
        if lod:
            k.box((L, 0.10, 0.34), (0, top + 0.03, 0), col2, rough=0.8, skin='slate')
        else:
            n = round(L / 0.55)
            for i in range(n):
                for side in (1, -1):
                    k.box((L / n - 0.012, 0.028, 0.24), (-L / 2 + L * (i + 0.5) / n, top + 0.035 - 0.05 * s + k.rnd.uniform(0, 0.014), 0.105 * side), [col, col2][k.rnd.randrange(2)], x=side * (ang * 0.8), rough=0.8, skin='slate')
    else:
        k.add([(-L / 2, top + 0.045, 0), (L / 2, top + 0.045, 0), (L / 2, top + 0.02 - 0.2 * s, 0.2), (-L / 2, top + 0.02 - 0.2 * s, 0.2), (L / 2, top + 0.02 - 0.2 * s, -0.2), (-L / 2, top + 0.02 - 0.2 * s, -0.2)], [[0, 3, 2, 1], [0, 1, 4, 5]], col2, rough=0.55, skin='none')
    # Gable ends
    for e in (1, -1):
        x = e * w / 2
        tri = [(x, y, d / 2), (x, y + rise, 0), (x, y, -d / 2)]
        if ends:
            k.add(tri, [[0, 2, 1] if e > 0 else [0, 1, 2]], WOOD if end is None else end, **({**wood, 'skin': 'wood'} if end is None else dict(rough=0.9)))
            if end is None and not lod:
                n = round(d / 0.24)
                for i in range(n):
                    z = -d / 2 + d * (i + 0.5) / n
                    h = rise * (1 - abs(z) / (d / 2)) - 0.03
                    if h > 0.12:
                        beam(k, (0.03, h, d / n - 0.008), (x + e * 0.015, y + h / 2, z), WOOD)
        for side in (1, -1):
            long = math.hypot(half, half * s)
            k.box((0.045, 0.19, long), (e * (L / 2 - 0.02), top - s * half / 2 - 0.09, side * half / 2), lace if lace else trim, x=side * ang, **wood)
            if lace and not lod:
                for i in range(round(long / 0.26)):
                    t = (i + 0.5) / round(long / 0.26)
                    k.ball((e * (L / 2 - 0.02), top - s * half * t - 0.20, side * half * t), (0.016, 0.085, 0.10), lace, 7, 4, rough=0.8, skin='none')
    k.m = m


# ---------------------------------------------------------------- what people add to a house
def railing(k, a, b, y, col, posts=7, slats=True, h=0.85):
    a, b = Vector(a), Vector(b)
    n = (b - a)
    L = n.length
    ang = math.degrees(math.atan2(-n.z, n.x))
    mid = (a + b) / 2
    beam(k, (L, 0.065, 0.10), (mid.x, y + h, mid.z), col, y=ang)
    k.box((L, 0.05, 0.055), (mid.x, y + 0.12, mid.z), col, y=ang, **wood)
    if slats:
        k.box((L, 0.035, 0.045), (mid.x, y + h - 0.13, mid.z), col, y=ang, **wood)
        posts = max(posts, round(L / 0.20))
        for i in range(posts):
            p = a.lerp(b, (i + 0.5) / posts)
            k.box((0.032, h - 0.24, 0.026), (p.x, y + h / 2, p.z), mixc(hexlin(col), (0.2, 0.16, 0.13), k.rnd.uniform(0, 0.25)), y=ang, **wood)


def post(k, x, z, y0, y1, r, col, lod=0, bracket=True):
    """A pillar with a carved bracket either side where it meets the beam."""
    beam(k, (r * 2, y1 - y0, r * 2), (x, (y0 + y1) / 2, z), col, lod)
    if lod or not bracket:
        return
    k.box((r * 2.8, 0.10, r * 2.8), (x, y0 + 0.05, z), 0x8f887c, bevel=0.015, **stone)
    for s in (-1, 1):
        k.box((0.05, 0.42, 0.045), (x + s * 0.15, y1 - 0.18, z), col, z=s * -45, **wood)


def line(k, a, b, sag, r=0.006, col=0x2a2624, n=10):
    a, b = Vector(a), Vector(b)
    k.tube([a.lerp(b, i / n) - Vector((0, sag * 4 * (i / n) * (1 - i / n), 0)) for i in range(n + 1)], r, col, 5, caps=False, rough=0.8, skin='none')


def flags(k, a, b, sag, n, size=0.34):
    """Prayer flags on a line: blue, white, red, green, yellow, always in that order."""
    a, b = Vector(a), Vector(b)
    q = [a.lerp(b, i / n) - Vector((0, sag * 4 * (i / n) * (1 - i / n), 0)) for i in range(n + 1)]
    out = (b - a).cross(Vector((0, 1, 0))).normalized()
    for i in range(n):
        p, r = q[i], q[i + 1]
        p, r = p.lerp(r, 0.06), p.lerp(r, 0.94)
        L = size * k.rnd.uniform(0.98, 1.2)
        c = tuple(v * k.rnd.uniform(0.78, 1.05) for v in mixc(hexlin(FLAGS[i % 5]), (0.5, 0.47, 0.42), k.rnd.uniform(0.05, 0.3)))
        # Cloth hangs in a curl, its foot blown out a little and frayed.
        v, e = [], k.rnd.uniform(0.02, 0.09)
        for j in range(4):
            for u in range(4):
                t = j / 3
                o = p.lerp(r, u / 3) - Vector((0, L * t * (1 - 0.05 * (u % 2) * (j == 3)), 0))
                v.append(o + out * (e * t * t * 1.6 + 0.018 * math.sin(u * 2.1 + i) * t))
        k.add(v, [[j * 4 + u, (j + 1) * 4 + u, (j + 1) * 4 + u + 1, j * 4 + u + 1] for j in range(3) for u in range(3)], 0, rough=0.9, wave=True, cols=[c] * 16, skin='none')
    line(k, a, b, sag, 0.005, 0x3b3230, n)


def washing(k, a, b, sag=0.14, seed=1):
    """A line of clothes: shirts, a sari, towels."""
    a, b = Vector(a), Vector(b)
    rnd = random.Random(seed)
    line(k, a, b, sag, 0.004, 0x6a6660, 8)
    d = (b - a)
    L = d.length
    u = d.normalized()
    out = u.cross(Vector((0, 1, 0))).normalized()
    x = 0.15
    while x < L - 0.5:
        w, h = rnd.choice(((0.42, 0.58), (0.6, 1.0), (0.34, 0.78), (0.5, 0.42), (0.9, 1.1)))
        if x + w > L - 0.1:
            break
        col = rnd.choice((0xb9b2a2, 0x8c3a3a, 0x4a6484, 0xc0a064, 0x59705a, 0x9a8698, 0xd2ccbc))
        v = []
        for j in range(5):
            for i in range(7):
                t = (x + w * i / 6) / L
                p = a.lerp(b, t) - Vector((0, sag * 4 * t * (1 - t) + h * j / 4, 0))
                v.append(p + out * (math.sin(i * 1.7 + x * 9) * 0.022 * (0.4 + j / 4)))
        f = [[j * 7 + i, (j + 1) * 7 + i, (j + 1) * 7 + i + 1, j * 7 + i + 1] for j in range(4) for i in range(6)]
        k.add(v, f, col, rough=0.9, wave=True, skin='cloth')
        x += w + rnd.uniform(0.04, 0.2)


def bulbs(k, a, b, sag, n):
    a, b = Vector(a), Vector(b)
    line(k, a, b, sag, 0.005, 0x1f1d1c, 8)
    for i in range(n):
        t = (i + 0.5) / n
        p = a.lerp(b, t) - Vector((0, sag * 4 * t * (1 - t) + 0.05, 0))
        k.ball(p - Vector((0, 0.02, 0)), (0.032, 0.042, 0.032), 0xffdf9a, 7, 5, rough=0.3, glow=True)
        k.cyl(p + Vector((0, 0.03, 0)), (0, 1, 0), 0.016, 0.035, 0x1f1d1c, 6, rough=0.6, skin='none')


def tank(k, at, r=0.52, h=1.05, legs=True, col=0x17181a):
    """The black plastic water tank on every roof in the hills."""
    x, y, z = at
    if legs:
        for a in (-1, 1):
            for b in (-1, 1):
                k.box((0.05, 0.5, 0.05), (x + a * r * 0.7, y + 0.25, z + b * r * 0.7), 0x5a5650, rough=0.7, skin='none')
        k.box((r * 1.9, 0.05, r * 1.9), (x, y + 0.5, z), 0x6a655c, **wood)
        y += 0.52
    prof = [(0, 0), (r, 0)]
    for i in range(6):
        t = h * (i + 0.5) / 6
        prof += [(r, t - h / 20), (r * 1.035, t), (r, t + h / 20)]
    prof += [(r, h), (r * 0.72, h + r * 0.28), (r * 0.36, h + r * 0.34), (r * 0.36, h + r * 0.44), (0, h + r * 0.46)]
    k.lathe(prof, (x, y, z), (0, 1, 0), col, 20, rough=0.6, skin='none')
    printed(k, 'tin', (x, y + h * 0.55, z + r * 1.045), 0.26, 0.26, part=(0, 0.25, 1, 0.75), tint=0xd0d0d0)
    k.tube([(x + r, y + 0.08, z), (x + r + 0.14, y + 0.08, z), (x + r + 0.16, y - 0.5, z + 0.05)], 0.018, 0xb0aca0, 5, smooth=3, rough=0.6, skin='none')


def pipe(k, pts, r=0.045, col=0x9b9688):
    k.tube(pts, r, col, 7, rough=0.7, skin='none')


def dish(k, at, y=0, r=0.36):
    """Television comes from the sky."""
    m = k.m
    k.m = m @ place(at, 0, y)
    k.lathe([(0, 0.0), (r * 0.5, 0.03), (r * 0.85, 0.085), (r, 0.125), (r * 0.99, 0.135), (r * 0.84, 0.095), (r * 0.5, 0.042), (0, 0.012)], (0, 0.30, 0), (0, 0.62, 0.78), 0xb4b2aa, 18, rough=0.5, skin='none')
    k.tube([(0, 0.30, 0), (0, 0.05, 0), (0, 0.0, -0.10)], 0.02, 0x6a6862, 6, rough=0.5, skin='none')
    k.tube([(0, 0.06, 0.10), (0, 0.48, 0.42)], 0.010, 0x6a6862, 5, rough=0.5, skin='none')
    k.cyl((0, 0.50, 0.42), (0, 0.62, 0.78), 0.032, 0.09, 0x34363a, 8, rough=0.5, skin='none')
    k.m = m


def firewood(k, at, L, h, y=0, seed=3, deep=0.42):
    """Split logs stacked against a wall, cut ends outward."""
    m = k.m
    k.m = m @ place(at, 0, y)
    rnd = random.Random(seed)
    yy = 0.05
    row = 0
    while yy < h:
        x = -L / 2 + 0.05 * (row % 2)
        while x < L / 2 - 0.04:
            r = rnd.uniform(0.042, 0.068)
            n = rnd.choice((4, 5, 6, 7))
            a0 = rnd.random() * 6
            ring = [(math.cos(a0 + i / n * TAU) * r * rnd.uniform(0.78, 1.08), math.sin(a0 + i / n * TAU) * r * rnd.uniform(0.72, 1.02)) for i in range(n)]
            z = rnd.uniform(-0.035, 0.035)
            sh = rnd.uniform(0.7, 1.15)
            a = [(x + r + p, yy + q, deep / 2 + z) for p, q in ring]
            b = [(x + r + p, yy + q, -deep / 2 + z) for p, q in ring]
            k.add(a + b, [[i, i + n, (i + 1) % n + n, (i + 1) % n] for i in range(n)], tuple(v * sh for v in hexlin(0x6e5844)), rough=0.95, skin='bark')
            k.add(a, [list(range(n))], tuple(v * sh for v in hexlin(0xa8865a)), **wood)
            x += r * 2.02
        yy += 0.098
        row += 1
    k.m = m


def plant(k, at, h=0.35, col=0x5a7a38, bloom=0xb23a4c, seed=0, pot=True, n=26):
    """Geraniums and money plants in whatever holds earth."""
    rnd = random.Random(seed * 7 + 1)
    x, y, z = at
    if pot:
        if rnd.random() < 0.6:
            ware(k, 'planter', at, rnd.randrange(360), 0.95)
        else:
            ware(k, 'oil', at, rnd.randrange(360), 1.1)
        y += 0.19
    for i in range(n):
        a, r = rnd.random() * TAU, rnd.random() ** 0.6 * h * 0.55
        hy = y + rnd.uniform(0.04, 1) * h * (1 - r / h * 0.6)
        p = Vector((x + math.cos(a) * r, hy, z + math.sin(a) * r))
        s = rnd.uniform(0.05, 0.085)
        flower = bloom is not None and rnd.random() < 0.24 and hy > y + h * 0.4
        c = mixc(hexlin(bloom if flower else col), (0.02, 0.03, 0.01) if not flower else (0.8, 0.7, 0.6), rnd.uniform(0, 0.35))
        o = Vector((math.cos(a), rnd.uniform(0.2, 1.0), math.sin(a))).normalized()
        u = o.cross(Vector((0, 1, 0))).normalized() * s * (0.7 if flower else 0.55)
        w = u.cross(o).normalized() * s * (0.7 if flower else 1)
        k.add([p - w, p + u, p + w + o * s * 0.3, p - u], [[0, 1, 2, 3]], c, rough=0.9, skin='none')


def signboard(k, body, at, w, h, bg=None, fg=None, size=0, y=0, x=0, lod=0, tint=0xffffff):
    """A painted board in a wooden frame. body names its picture in tools/wares.json."""
    m = k.m
    k.m = m @ place(at, y=y, x=x)
    if lod:
        k.box((w + 0.06, h + 0.06, 0.05), (0, 0, -0.01), WOOD2, **wood)
    else:
        k.box((w, h, 0.03), (0, 0, -0.005), WOOD2, **wood)
        for s in (-1, 1):
            beam(k, (w + 0.12, 0.055, 0.06), (0, s * (h / 2 + 0.02), 0.0), WOOD2)
            beam(k, (0.055, h + 0.04, 0.06), (s * (w / 2 + 0.03), 0, 0.0), WOOD2)
    printed(k, body, (0, 0, 0.018), w, h, tint=tint)
    k.m = m


def finish(file, makers, lone=(), near=28000, far_=1500):
    """Budget, photograph and export each building at both levels, and any single-level objects after them."""
    want = [a[2:] for a in sys.argv if a.startswith('--') and a[2:] and not a.startswith('--no') and a[2:] in {f.__name__ for f in makers}]
    sets = {}
    for fn in makers:
        if want and fn.__name__ not in want:
            continue
        pair = [fn(0), fn(1)]
        sets[pair[0].name[:-5]] = pair
        budget(pair[0].name, pair[:1], near)
        budget(pair[1].name, pair[1:], far_)
    if '--no-render' not in sys.argv:
        for name, pair in sets.items():
            big = max(pair[0].dimensions) > 14
            preview(f'{name}.png', pair[:1], az=28, el=9, size=(1100, 760), lens=45)
        for o in lone:
            preview(f'{o.name}.png', [o], az=48, el=12, size=(860, 600), lens=45)
    if not want:
        export(f'{file}.glb', [o for p in sets.values() for o in p] + list(lone), quant=13)


# ---------------------------------------------------------------- what a tea stall is made of
STEEL = 0x8f8b82
metal = dict(rough=0.35, skin='metal')


def shed(k, w, run, z, y, drop, side, cols, lod=0, rust=0.6, under=True):
    """A single slope of tin from its high edge at z, on purlins."""
    m = k.m
    k.m = m @ Matrix.Translation((0, 0, z))
    s = drop / run
    tin(k, w, run, -w / 2, y, s, side, lod, cols, rust=rust)
    if under and not lod:
        ang = math.degrees(math.atan(s)) * side
        for i in range(4):
            t = 0.12 + (run - 0.3) * i / 3
            beam(k, (w - 0.1, 0.06, 0.05), (0, y - s * t - 0.045, t * side), WOOD2, x=ang)
    k.m = m


def kettle(k, at, r=0.13, col=0x6e6a62):
    """Aluminium, black with soot to the shoulder."""
    x, y, z = at
    k.lathe([(0, 0), (r * 0.88, 0), (r, r * 0.32), (r * 0.96, r * 0.7), (r * 0.66, r * 1.12), (r * 0.34, r * 1.24), (r * 0.34, r * 1.30), (r * 0.10, r * 1.42), (r * 0.10, r * 1.56), (0, r * 1.6)], at, (0, 1, 0), col, 16, **metal)
    k.tube([(x + r * 0.85, y + r * 0.45, z), (x + r * 1.35, y + r * 0.8, z), (x + r * 1.75, y + r * 1.35, z)], [r * 0.2, r * 0.13, r * 0.09], col, 7, **metal)
    k.ring((x, y + r * 1.25, z), (0, 0, 1), r * 0.82, r * 0.06, 0x2b2522, 12, 5, a0=0, a1=180, **metal)


def jar(k, at, col, s=1.0):
    """A sweet jar: what is in it, the shine round it, a red lid."""
    x, y, z = at
    k.cyl((x, y + 0.085 * s, z), (0, 1, 0), 0.064 * s, 0.17 * s, col, 12, rough=0.25, skin='none')
    k.lathe([(0.070 * s, 0.17 * s), (0.052 * s, 0.205 * s), (0.052 * s, 0.215 * s), (0, 0.215 * s)], at, (0, 1, 0), 0xb9b6a8, 12, rough=0.25, skin='none')
    k.cyl((x, y + 0.228 * s, z), (0, 1, 0), 0.058 * s, 0.036 * s, 0x9c3226, 12, rough=0.5, skin='none')


def glass_chai(k, at):
    x, y, z = at
    k.cyl((x, y + 0.034, z), (0, 1, 0), 0.026, 0.066, 0x8a5426, 8, r2=0.031, rough=0.2, skin='none')
    k.cyl((x, y + 0.078, z), (0, 1, 0), 0.031, 0.022, 0xb4b0a2, 8, r2=0.034, rough=0.2, skin='none')


def pot(k, at, r=0.2, h=0.24, lid=True, col=STEEL):
    """A steel bhagona with a rolled rim and a dented lid."""
    prof = [(0, 0), (r * 0.86, 0), (r, h * 0.16), (r, h), (r * 1.09, h + 0.008), (r * 1.09, h + 0.02)]
    prof += [(r * 0.98, h + 0.022), (r * 0.5, h + 0.045), (r * 0.12, h + 0.05), (r * 0.12, h + 0.08), (0, h + 0.085)] if lid else [(r * 0.97, h + 0.016), (r * 0.95, h * 0.7), (0, h * 0.68)]
    k.lathe(prof, at, (0, 1, 0), col, 16, **metal)


def bench(k, at, y=0, L=1.4, col=TEAL):
    m = k.m
    k.m = m @ place(at, 0, y)
    for s in (-1, 1):
        beam(k, (L, 0.04, 0.14), (0, 0.45, s * 0.075), col)
        beam(k, (0.06, 0.43, 0.22), (s * L * 0.4, 0.215, 0), WOOD2)
    beam(k, (L * 0.78, 0.06, 0.03), (0, 0.25, 0), WOOD2)
    k.m = m


def strips(k, x0, x1, y, z, n, rows=4, seed=1):
    """Ladders of crisp and shampoo packets hanging from the beam."""
    rnd = random.Random(seed)
    for i in range(n):
        x = x0 + (x1 - x0) * i / max(1, n - 1)
        c, r = rnd.randrange(8), rnd.randrange(2)
        for j in range(rows - (rnd.random() < 0.3)):
            p = (c / 8, r / 2, (c + 1) / 8, (r + 1) / 2)
            a = rnd.uniform(-22, 22)
            for back in (0, 180):
                printed(k, 'chips', (x + rnd.uniform(-0.01, 0.01), y - 0.11 - j * 0.205, z + (0.012 if not back else -0.012)), 0.125, 0.20, y=a + back, x=rnd.uniform(-7, 7), part=p)


def shelf_goods(k, at, w, y=0, rows=(0.0, 0.42, 0.84), deep=0.26, seed=2):
    """Shelves of biscuits, soap and oil against a wall, facing +z."""
    rnd = random.Random(seed)
    m = k.m
    k.m = m @ place(at, 0, y)
    for r in rows:
        beam(k, (w, 0.032, deep), (0, r, deep / 2), WOODL)
        x = -w / 2 + 0.05
        while x < w / 2 - 0.16:
            kind = rnd.random()
            if kind < 0.42:
                c, q = rnd.randrange(8), rnd.randrange(2)
                packet(k, 'chips', (x + 0.07, r + 0.11, deep * 0.55), (0.125, 0.19, 0.06), (c / 8, q / 2, (c + 1) / 8, (q + 1) / 2), y=rnd.uniform(-14, 14))
                x += 0.155
            elif kind < 0.62:
                u, v = rnd.uniform(0, 0.7), 0.25 * rnd.randrange(4)
                packet(k, 'soap', (x + 0.13, r + 0.085, deep * 0.5), (0.25, 0.14, 0.12), (u, v + 0.015, u + 0.24, v + 0.20))
                x += 0.28
            elif kind < 0.78:
                jar(k, (x + 0.075, r + 0.016, deep * 0.5), rnd.choice((0xa8763c, 0xc9a24e, 0x84492a, 0xd2c294, 0x6e7a3c)))
                x += 0.165
            elif kind < 0.9:
                packet(k, 'tin', (x + 0.085, r + 0.115, deep * 0.5), (0.16, 0.2, 0.15), (0, 0, 1, 1), y=rnd.uniform(-8, 8))
                x += 0.19
            else:
                x += 0.13
    k.m = m


def sack(k, at, y=0, s=1.0, n=1):
    """Potatoes, fifty kilos of them."""
    m = k.m
    for i in range(n):
        k.m = m @ place((at[0], at[1] + i * 0.21 * s, at[2]), 0, y + i * 11)
        k.ball((0, 0.12 * s, 0), (0.40 * s, 0.125 * s, 0.25 * s), 0xa08c64, 12, 7, rough=0.95, skin='none')
        printed(k, 'sack', (0, 0.06 * s, 0.243 * s), 0.34 * s, 0.13 * s, x=-16, part=(0, 0.16, 1, 0.78))
    k.m = m
