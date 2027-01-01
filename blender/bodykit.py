"""Pressed steel: a body lofted from a table of cross-sections, with windows, doors, lamps and wheel arches cut into it.

The shading comes from the uncut shell, so however the metal is sliced it still reflects as one smooth panel.
"""
import json
import numpy as np
from helpers import *

GLASS = 0x1a2422
RUBBER = 0x141416
DARK = 0x1b1c1f
STEEL = 0xa9aaac
CHROME = 0xd6d6d2
WHITE = 0xffffff
AMBER = 0xc2660e
TAIL = 0xb01414
HEAD = 0xfff0d2
gloss = dict(rough=0.26, metal=0.05)
chrome = dict(rough=0.16, metal=0.94)
steel = dict(rough=0.45, metal=0.7)
matt = dict(rough=0.86)
plastic = dict(rough=0.6)

with open(os.path.join(ROOT, 'tools', 'livery.json')) as f:
    SHEET = {n: (x / 2048, y / 2048, w / 2048, h / 2048) for n, (x, y, w, h) in json.load(f).items()}


def pchip(xs, ys, x):
    """Smooth curve through points that never overshoots them."""
    xs, ys = np.array(xs, float), np.array(ys, float)
    h, d = np.diff(xs), np.diff(ys) / np.diff(xs)
    m = np.zeros(len(xs))
    for i in range(1, len(xs) - 1):
        if d[i - 1] * d[i] > 0:
            a, b = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]
            m[i] = (a + b) / (a / d[i - 1] + b / d[i])
    m[0], m[-1] = d[0], d[-1]
    i = int(np.clip(np.searchsorted(xs, x) - 1, 0, len(h) - 1))
    t = (x - xs[i]) / h[i]
    return float((1 + 2 * t) * (1 - t) ** 2 * ys[i] + t * (1 - t) ** 2 * h[i] * m[i] + t * t * (3 - 2 * t) * ys[i + 1] + t * t * (t - 1) * h[i] * m[i + 1])


def rounded(poly, r, n=3):
    """A polygon with its corners rounded off. r is one radius, or one for each corner."""
    out = []
    rs = r if isinstance(r, (list, tuple)) else [r] * len(poly)
    for i, p in enumerate(poly):
        p = Vector(p)
        a, b = Vector(poly[i - 1]) - p, Vector(poly[(i + 1) % len(poly)]) - p
        q = min(rs[i], a.length * 0.48, b.length * 0.48)
        if q < 1e-4:
            out.append(tuple(p))
            continue
        a, b = p + a.normalized() * q, p + b.normalized() * q
        for k in range(n + 1):
            t = k / n
            out.append(tuple(a * (1 - t) ** 2 + p * 2 * t * (1 - t) + b * t * t))
    return out


def disc(at, r, n=18, a0=0, a1=360):
    full = a1 - a0 == 360
    return [(at[0] + math.cos(math.radians(a0 + (a1 - a0) * i / (n if full else n - 1))) * r, at[1] + math.sin(math.radians(a0 + (a1 - a0) * i / (n if full else n - 1))) * r) for i in range(n)]


class Shell:
    """keys: {z: dict(top, roof, edge, belt, wide, mid, sill, low, crown)} in metres.

    Half of a cross-section runs from the middle of the roof (top + crown) out to its edge (roof wide, rounded by `edge`),
    down the side windows to the belt, out to its widest, in to the sill and across underneath.
    """
    KEYS = ('top', 'roof', 'edge', 'belt', 'beltw', 'mid', 'wide', 'sill', 'sillw', 'crown')

    def __init__(self, keys, stations, seg=(5, 3, 4, 4, 2), caps=True):
        zs = sorted(keys)
        self.rings = []
        for z in stations:
            v = {k: pchip(zs, [keys[a][k] for a in zs], z) for k in self.KEYS}
            self.rings.append([(x, y, z) for x, y in self.half(v, seg)])
        h = len(self.rings[0])
        rings = [r + [(-x, y, z) for x, y, z in r[-2:0:-1]] for r in self.rings]
        bm = self.bm = bmesh.new()
        self.tag = bm.faces.layers.int.new('tag')
        self.names = ['paint']
        vs = [[bm.verts.new(p) for p in r] for r in rings]
        n = len(rings[0])
        for i in range(len(vs) - 1):
            for s in range(n):
                t = (s + 1) % n
                bm.faces.new([vs[i][s], vs[i][t], vs[i + 1][t], vs[i + 1][s]])
        if caps:
            for ring, out in ((vs[0], -1), (vs[-1], 1)):
                c = sum((v.co for v in ring), Vector()) / n
                inner = ring
                for q in (0.62, 0.25):
                    new = [bm.verts.new(c + (v.co - c) * q) for v in ring]
                    for s in range(n):
                        t = (s + 1) % n
                        bm.faces.new([inner[s], inner[t], new[t], new[s]])
                    inner = new
                bm.faces.new(inner)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        self._remember()

    @staticmethod
    def half(v, seg):
        """The same number of points whatever the shape, so that rings join up."""
        top, roof, e, belt, bw, mid, wide, sill, sw, crown = (v[k] for k in Shell.KEYS)
        out = []
        a, b, c, d, n4 = seg
        for i in range(a):
            t = i / a
            out.append((t * (roof - e), top + crown * (1 - t * t)))
        for i in range(b + 1):
            q = i / b * math.pi / 2
            out.append((roof - e + math.sin(q) * e, top - e + math.cos(q) * e))
        for i in range(1, c + 1):
            t = i / c
            out.append((roof + (bw - roof) * t + 0.012 * math.sin(math.pi * t), top - e + (belt - top + e) * t))
        for i in range(1, d + 1):
            t = i / d
            # A full curve from the belt to the widest point, then tucked under to the sill.
            y = belt + (sill - belt) * t
            m = (belt - mid) / max(belt - sill, 1e-4)
            x = bw + (wide - bw) * math.sin(min(t / m, 1) * math.pi / 2) if t < m else wide + (sw - wide) * ((t - m) / max(1 - m, 1e-4)) ** 1.8
            out.append((x, y))
        for i in range(1, n4 + 1):
            t = i / n4
            out.append((sw * (1 - t) if i == n4 else sw - 0.05 * t * 2, sill - 0.05))
        return out

    def _remember(self, sharp=40):
        """Keeps the smooth shading of the whole shell, to put back on whatever is cut from it."""
        me = bpy.data.meshes.new('shell')
        self.bm.to_mesh(me)
        for p in me.polygons:
            p.use_smooth = True
        me.set_sharp_from_angle(angle=math.radians(sharp))
        cn = [Vector(c.vector) for c in me.corner_normals]
        self.faces0 = [([Vector(me.vertices[i].co) for i in p.vertices], [cn[i] for i in p.loop_indices], Vector(p.normal)) for p in me.polygons]
        self.tree = BVHTree.FromPolygons([v.co for v in me.vertices], [tuple(p.vertices) for p in me.polygons])
        bpy.data.meshes.remove(me)

    def normal(self, p, like):
        """Shading at a point, from the original panel that faces the same way."""
        best = None
        for co, no, i, d in self.tree.find_nearest_range(p, 0.05) or []:
            f = self.faces0[i]
            s = f[2].dot(like) - d * 30
            if best is None or s > best[0]:
                best = (s, co, f)
        if best is None:
            return like
        _, co, (pts, ns, fn) = best
        w = [1 / ((co - q).length + 1e-5) ** 2 for q in pts]
        if len(pts) == 4:
            # Bilinear would be exact; inverse distance squared along the edges is close, but blend it towards the plane's own weights.
            from mathutils.interpolate import poly_3d_calc
            w = poly_3d_calc(pts, co)
        n = sum((q * a for q, a in zip(ns, w)), Vector())
        return n.normalized() if n.length > 1e-6 and n.dot(like) > 0.2 else like

    def name(self, tag):
        if tag not in self.names:
            self.names.append(tag)
        return self.names.index(tag)

    def cut(self, poly, axis='x', sign=1, tag='glass', seal=0.0, deep=0.0, rim='rubber', facing=0.12, near=None, lip=0.0, arc=None):
        """Cuts a convex outline through the metal. 2D points are (z, y) from the side, (x, y) from the ends, (x, z) from above."""
        bm = self.bm
        I = {'x': (2, 1, 0), 'z': (0, 1, 2), 'y': (0, 2, 1)}[axis]
        u, v, w = I
        lo = [min(p[i] for p in poly) for i in (0, 1)]
        hi = [max(p[i] for p in poly) for i in (0, 1)]
        bm.normal_update()
        fs = []
        for f in bm.faces:
            if f.normal[w] * sign < facing or (near and not near(f.calc_center_median())):
                continue
            c = [p.co for p in f.verts]
            if max(p[u] for p in c) < lo[0] or min(p[u] for p in c) > hi[0] or max(p[v] for p in c) < lo[1] or min(p[v] for p in c) > hi[1]:
                continue
            fs.append(f)
        area = sum(poly[i - 1][0] * poly[i][1] - poly[i][0] * poly[i - 1][1] for i in range(len(poly)))
        for i in range(len(poly)):
            a, b = poly[i - 1], poly[i]
            n2 = (b[1] - a[1], a[0] - b[0]) if area > 0 else (a[1] - b[1], b[0] - a[0])
            if math.hypot(*n2) < 1e-7:
                continue
            no, co = Vector(), Vector()
            no[u], no[v] = n2
            co[u], co[v] = a
            no.normalize()
            es = {e for f in fs for e in f.edges}
            vs_ = {x for f in fs for x in f.verts}
            r = bmesh.ops.bisect_plane(bm, geom=list(fs) + list(es) + list(vs_), plane_co=co, plane_no=no, dist=1e-5)
            fs = [f for f in r['geom'] if isinstance(f, bmesh.types.BMFace) and (f.calc_center_median() - co).dot(no) < 0]
            fs = list(dict.fromkeys(fs))
        if not fs:
            print('KIT Error: nothing cut by', tag, lo, hi)
            return []
        if lip:
            # Metal turned outwards round the hole.
            r = bmesh.ops.inset_region(bm, faces=fs, thickness=lip, depth=0.014, use_even_offset=True)
            for f in r['faces']:
                c = f.calc_center_median()
                # An arch has no lip along its open side.
                f[self.tag] = self.name('paint' if not arc or abs(math.hypot(c.z - arc[0], c.y - arc[1]) - arc[2]) < lip and c.y > arc[1] - 0.05 else tag)
        if seal or deep:
            r = bmesh.ops.inset_region(bm, faces=fs, thickness=max(seal, 0.001), depth=-deep, use_even_offset=True)
            for f in r['faces']:
                f[self.tag] = self.name(rim)
        if seal or deep or lip:
            # Two nearly parallel edges can throw a corner far out: pull it back.
            for f in fs:
                for p in f.verts:
                    p.co[u] = min(max(p.co[u], lo[0] - 0.03), hi[0] + 0.03)
                    p.co[v] = min(max(p.co[v], lo[1] - 0.03), hi[1] + 0.03)
        t = self.name(tag)
        for f in fs:
            f[self.tag] = t
        return fs

    def split(self, y, tag, where=lambda c: True):
        """Everything above a height is another colour."""
        bm = self.bm
        bmesh.ops.bisect_plane(bm, geom=bm.faces[:] + bm.edges[:] + bm.verts[:], plane_co=(0, y, 0), plane_no=(0, 1, 0), dist=1e-5)
        for f in bm.faces:
            c = f.calc_center_median()
            if c.y > y and where(c):
                f[self.tag] = self.name(tag)

    def both(self, poly, **kw):
        for s in (1, -1):
            self.cut(poly, 'x', s, **kw)

    def lay(self, looks):
        """looks: {tag: (kit, colour, finish)}; a missing tag is a hole."""
        bm = self.bm
        bm.normal_update()
        vs, fs = {}, {}
        for f in bm.faces:
            t = self.names[f[self.tag]]
            if t in looks:
                fs.setdefault(t, []).append(f)
        for t, faces in fs.items():
            k, col, fin = looks[t]
            plain = t in ('rubber', 'gap', 'well')
            idx, verts, ns, out = {}, [], [], []
            for f in faces:
                row = []
                for p in f.verts:
                    n = f.normal if plain else self.normal(p.co, f.normal)
                    key = (p.index if p.index >= 0 else id(p), id(p), round(n.x, 2), round(n.y, 2), round(n.z, 2))
                    if key not in idx:
                        idx[key] = len(verts)
                        verts.append(p.co.copy())
                        ns.append(n.copy())
                    row.append(idx[key])
                out.append(row)
            if not plain and t != 'glass':
                k.clean |= set(range(len(k.v), len(k.v) + len(verts)))
            k.add(verts, out, col, normals=ns, **fin)


def merge(k, *others):
    """Adds finished kits to another."""
    for o in others:
        b = len(k.v)
        k.v += o.v
        k.f += [[b + i for i in f] for f in o.f]
        k.soft |= {(b + i, b + j) for i, j in o.soft}
        k.clean |= {b + i for i in o.clean}
        for a in ('c', 's', 'flat', 'n', 'p'):
            getattr(k, a).extend(getattr(o, a))
    return k


def decal(k, name, quad, off=0.0, col=WHITE, flip=False, part=(0, 0, 1, 1), grid=1, **kw):
    """Signwriting: a piece of the livery sheet on a quad, given from its bottom left, bottom right, top right, top left as read."""
    x, y, w, h = SHEET[name]
    x, y, w, h = x + part[0] * w, y + part[1] * h, part[2] * w, part[3] * h
    e = 0.0006
    a, b, c, d = (Vector(p) for p in quad)
    n = (b - a).cross(d - a).normalized()
    vs, pg = [], []
    for j in range(grid + 1):
        for i in range(grid + 1):
            s, t = i / grid, j / grid
            p = (a * (1 - s) + b * s) * (1 - t) + (d * (1 - s) + c * s) * t + n * off
            vs.append(p)
            pg.append((x + e + (w - 2 * e) * s, 1 - (y + h - e - (h - 2 * e) * t)))
    k.add(vs, [[j * (grid + 1) + i, j * (grid + 1) + i + 1, (j + 1) * (grid + 1) + i + 1, (j + 1) * (grid + 1) + i] for j in range(grid) for i in range(grid)], col, page=pg, **{**gloss, **kw})


def sign(k, name, pts, box, z, col=WHITE, **kw):
    """Lettering cut to an outline, facing +z. box is the left, bottom, right and top that the whole picture would fill."""
    x, y, w, h = SHEET[name]
    l, b, r, t = box
    k.add([(p[0], p[1], z) for p in pts], [list(range(len(pts)))], col, page=[(x + w * (0.001 + 0.998 * (p[0] - l) / (r - l)), 1 - (y + h * (1 - (0.001 + 0.998 * (p[1] - b) / (t - b))))) for p in pts], **{**gloss, **kw})


def lens(k, at, r, col=HEAD, axis=(0, 0, 1), glow=True, rim=True, dome=0.25, seg=18):
    """A lamp: a bright bowl, the bulb in it, a domed glass and a chrome ring."""
    A = Vector(axis).normalized()
    at = Vector(at)
    if glow and col == HEAD:
        # In front of the panel it is let into, or the paint would hide it.
        k.lathe([(r, 0), (r * 0.97, r * 0.055), (r * 0.5, r * 0.085), (0, r * 0.09)], at, A, 0xd9d4c4, seg, rough=0.2, glow=True)
        k.ball(at - A * r * 0.18, r * 0.30, col, 10, 6, rough=0.2, glow=True)
        for a in range(-2, 3):
            x = a * r * 0.34
            up = Vector((0, 1, 0))
            s = up.cross(A).normalized()
            L = math.sqrt(max(r * r * 0.86 - x * x, 0))
            k.tube([at + s * x - up * L + A * r * 0.02, at + s * x + A * r * 0.14, at + s * x + up * L + A * r * 0.02], r * 0.035, 0xc9ccca, 4, smooth=2, rough=0.1, metal=0.5)
    else:
        k.lathe([(r, 0), (r * 0.86, r * dome * 0.7), (r * 0.45, r * dome), (0, r * dome)], at, A, col, seg, rough=0.14, glow=glow)
    if rim:
        k.ring(at, A, r * 1.06, r * 0.11, CHROME, seg, 6, **chrome)


def seat(k, at, w=0.48, back=0.60, col=0x2b2724, tilt=-12):
    x, y, z = at
    k.box((w, 0.16, 0.48), (x, y, z + 0.04), col, bevel=0.045, **matt)
    k.box((w, back, 0.14), (x, y + back * 0.5 + 0.02, z - 0.24), col, bevel=0.045, x=tilt, **matt)


def steering(k, at, r=0.20, tilt=-28, col=DARK):
    n = Vector((0, math.sin(math.radians(-tilt)), -math.cos(math.radians(-tilt))))
    at = Vector(at)
    k.ring(at, n, r, 0.014, col, 20, 6, **plastic)
    k.cyl(at - n * 0.02, n, 0.05, 0.03, col, 10, **plastic)
    k.tube([at - n * 0.02, at - n * 0.45 + Vector((0, -0.08, 0))], 0.022, col, 6, **plastic)
    u = Vector((1, 0, 0))
    v = n.cross(u)
    for a in (-90, 30, 150):
        q = math.radians(a)
        k.tube([at - n * 0.01, at + (u * math.cos(q) + v * math.sin(q)) * r], 0.010, col, 4, **plastic)
    return at, u, v


def bead(k, pts, w, h, col, closed=True, **kw):
    """A moulding that follows a line: rubber round a window, or chrome along a flank."""
    p = [Vector(q) for q in pts] + ([Vector(pts[0])] if closed else [])
    k.tube(p, w, col, 5, caps=not closed, squash=h / w, **kw)
