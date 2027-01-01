"""Clay: bodies built up from rounded lumps that melt into each other, like a sculptor's maquette.

Each lump is a distance field. They are added up on a grid, skinned in one piece, thinned to a triangle budget, and then
shaded with the exact slope of the clay, creases and all, so that few triangles still look like cloth and muscle.
Everything is in the game's axes, in metres.
"""
import numpy as np
import openvdb
from helpers import *
from mathutils import noise as mnoise


def _v(p):
    return np.array(p, np.float64)


def turn(x=0, y=0, z=0):
    """3x3 from degrees, the same order as helpers.rot."""
    return np.array(rot(x, y, z).to_3x3())


# A lattice of random numbers, for folds and fur.
_R = np.random.default_rng(7).random((32, 32, 32))


def vnoise(p):
    """Smooth noise 0-1 at points (n, 3); repeats every 32."""
    i = np.floor(p).astype(int)
    f = p - i
    f = f * f * (3 - 2 * f)
    out = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                w = (f[:, 0] if a else 1 - f[:, 0]) * (f[:, 1] if b else 1 - f[:, 1]) * (f[:, 2] if c else 1 - f[:, 2])
                out = out + w * _R[(i[:, 0] + a) % 32, (i[:, 1] + b) % 32, (i[:, 2] + c) % 32]
    return out


def ridges(p):
    """Cloth: crests that wander and fork, 0-1."""
    a = 1 - np.abs(vnoise(p) * 2 - 1)
    b = 1 - np.abs(vnoise(p * 2.1 + 9.3) * 2 - 1)
    return (a * a * 0.68 + b * b * 0.32)


def kit_bury(k, clay):
    """Drops whatever the newest garment hides, which could only ever poke through it."""
    if not k.f:
        return
    p = np.array([tuple(q) for q in k.v])
    inside = clay.field(p) < -0.0045
    keep = [not all(inside[i] for i in f) for f in k.f]
    for n in ('f', 'c', 's', 'flat', 'n', 'p'):
        a = getattr(k, n)
        a[:] = [q for q, y in zip(a, keep) if y]


class Clay:
    def __init__(self, cell=0.012):
        self.cell = cell
        self.parts = []
        self.carves = []
        # Functions of points that push the surface out, in metres.
        self.bumps = []
        self.under = []

    def _put(self, fn, lo, hi, k, col, rough, paint, page, carve):
        (self.carves if carve else self.parts).append(dict(fn=fn, lo=np.minimum(lo, hi), hi=np.maximum(lo, hi), k=k, col=np.array(hexlin(col) if isinstance(col, int) else col), rough=rough, paint=paint, page=page))
        return self

    def ball(self, at, r, col=0xffffff, k=0.02, x=0, y=0, z=0, rough=0.85, paint=False, page=(0, 0), carve=False):
        c, r = _v(at), _v(r if isinstance(r, (tuple, list)) else (r, r, r))
        R = turn(x, y, z)
        big = r.max()

        def fn(p):
            q = (p - c) @ R
            a = np.linalg.norm(q / r, axis=1)
            b = np.linalg.norm(q / (r * r), axis=1)
            return np.where(b > 1e-9, a * (a - 1) / np.maximum(b, 1e-9), -r.min())
        return self._put(fn, c - big, c + big, k, col, rough, paint, page, carve)

    def box(self, at, size, edge, col=0xffffff, k=0.01, x=0, y=0, z=0, rough=0.85, paint=False, page=(0, 0), carve=False):
        c, h = _v(at), _v(size) / 2 - edge
        R = turn(x, y, z)
        big = np.linalg.norm(_v(size) / 2)

        def fn(p):
            q = np.abs((p - c) @ R) - h
            return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - edge
        return self._put(fn, c - big, c + big, k, col, rough, paint, page, carve)

    def limb(self, a, b, ra, rb, col=0xffffff, k=0.02, flat=1.0, across=(1, 0, 0), rough=0.85, paint=False, page=(0, 0), carve=False):
        """A tapering round bone from a to b. flat squashes it along the direction that is square to `across`."""
        a, b = _v(a), _v(b)
        d = b - a
        L = max(np.linalg.norm(d), 1e-6)
        d = d / L
        across = _v(across)
        if abs(np.dot(across, d)) > 0.9 * np.linalg.norm(across):
            across = _v((0, 1, 0)) if abs(d[1]) < 0.9 else _v((0, 0, 1))
        u = across - d * np.dot(across, d)
        u = u / max(np.linalg.norm(u), 1e-6)
        w = np.cross(d, u)

        def fn(p):
            q = p - a
            t = np.clip(q @ d / L, 0, 1)
            e = q - np.outer(t * L, d)
            r = ra + (rb - ra) * t
            return np.sqrt((e @ u) ** 2 + (e @ w / flat) ** 2 + (e @ d) ** 2) - r
        big = max(ra, rb)
        return self._put(fn, np.minimum(a, b) - big, np.maximum(a, b) + big, k, col, rough, paint, page, carve)

    def chain(self, pts, rs, col=0xffffff, **kw):
        for i in range(len(pts) - 1):
            self.limb(pts[i], pts[i + 1], rs[i], rs[i + 1], col, **kw)
        return self

    def bump(self, fn):
        self.bumps.append(fn)
        return self

    def folds(self, scale=(16, 7, 16), deep=0.012, where=None, seed=0.0, lean=0.0):
        """Creases in cloth. Small scale along y makes them hang, large makes them bunch. where(p) fades them, 0-1."""
        s = _v(scale)

        def fn(p):
            q = p * s + seed
            q[:, 0] += p[:, 1] * lean * 10
            # Wander, so that no two creases run alike.
            q[:, 0] += (vnoise(p * 9 + seed + 3) - 0.5) * 1.6
            h = (ridges(q) - 0.42) * deep
            return h * (where(p) if where else 1)
        return self.bump(fn)

    def over(self, kit, gap=0.013, reach=0.045):
        """Worn on top: wherever it comes near what the kit already wears, it lies round the outside of that."""
        self.under = list(kit.worn)
        self.gap, self.reach = gap, reach
        return self

    # ---- measuring
    def field(self, p, bumps=True):
        d = np.full(len(p), 1e3)
        for q in self.parts:
            e = q['fn'](p)
            k = q['k']
            h = np.maximum(k - np.abs(d - e), 0) / k
            d = np.minimum(d, e) - h * h * k * 0.25
        if self.under:
            e = np.maximum(np.min([u.field(p) for u in self.under], 0) - self.gap, d - self.reach)
            h = np.maximum(0.012 - np.abs(d - e), 0) / 0.012
            d = np.minimum(d, e) - h * h * 0.003
        for q in self.carves:
            e = -q['fn'](p)
            k = q['k']
            h = np.maximum(k - np.abs(d - e), 0) / k
            d = np.maximum(d, e) + h * h * k * 0.25
        if bumps:
            for b in self.bumps:
                d = d - b(p)
        return d

    def owner(self, p):
        """Which lump each point belongs to."""
        return np.argmin(np.stack([q['fn'](p) for q in self.parts]), 0)

    def slope(self, p, e=None):
        e = e or self.cell * 0.35
        g = np.stack([self.field(p + _v(o) * e) - self.field(p - _v(o) * e) for o in ((1, 0, 0), (0, 1, 0), (0, 0, 1))], 1)
        return g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-9)

    def skin(self, limit):
        """Vertices, triangles and exact normals."""
        pad = self.cell * 4 + 0.02
        lo = np.min([q['lo'] for q in self.parts], 0) - pad
        hi = np.max([q['hi'] for q in self.parts], 0) + pad
        n = np.ceil((hi - lo) / self.cell).astype(int) + 1
        ax = [lo[i] + np.arange(n[i]) * self.cell for i in range(3)]
        d = np.empty(n, np.float32)
        for i in range(0, n[0], 24):
            g = np.stack(np.meshgrid(ax[0][i:i + 24], ax[1], ax[2], indexing='ij'), -1)
            d[i:i + 24] = self.field(g.reshape(-1, 3)).reshape(g.shape[:3])
        grid = openvdb.FloatGrid(1.0)
        grid.copyFromArray(d)
        v, t, q = grid.convertToPolygons(isovalue=0.0, adaptivity=0.0)
        v = v * self.cell + lo
        me = bpy.data.meshes.new('clay')
        me.from_pydata(v.tolist(), [], [list(map(int, f))[::-1] for f in np.asarray(t).tolist()] + [list(map(int, f))[::-1] for f in np.asarray(q).tolist()])
        ob = bpy.data.objects.new('clay', me)
        bpy.context.scene.collection.objects.link(ob)
        have = tris(ob)
        if have > limit:
            m = ob.modifiers.new('few', 'DECIMATE')
            m.ratio = limit / have
            m.use_collapse_triangulate = True
        dg = bpy.context.evaluated_depsgraph_get()
        out = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), depsgraph=dg)
        v = np.array([p.co for p in out.vertices])
        f = [list(p.vertices) for p in out.polygons]
        bpy.data.objects.remove(ob)
        bpy.data.meshes.remove(me)
        bpy.data.meshes.remove(out)
        nrm = self.slope(v)
        # The skinner may wind either way round: face outwards.
        a, b, c = (v[[t[i] for t in f]] for i in range(3))
        if np.sum(np.cross(b - a, c - a) * nrm[[t[0] for t in f]]) < 0:
            f = [t[::-1] for t in f]
        return v, f, nrm

    def lay(self, k, limit, tint=None, page=None):
        """Adds the finished piece to a kit. tint(p, n, colours) may repaint it; page(p) gives each corner its limb."""
        v, f, n = self.skin(limit)
        if self.under:
            kit_bury(k, self)
        who = self.owner(v)
        col = np.stack([self.parts[i]['col'] for i in who])
        if tint is not None:
            col = tint(v, n, col, who)
        pg = [self.parts[i]['page'] for i in who] if page is None else page(v)
        surf = [(min(0.95, self.parts[i]['rough']), 0.02 + COATED[self.parts[i]['paint']]) for i in who]
        # What takes the game's paint is one thing or another, never a blend.
        for t in f:
            m = surf[t[0]]
            if any(int(surf[i][1]) != int(m[1]) for i in t):
                # Split along the seam: this face goes wholly to the side most of it is on.
                codes = [int(surf[i][1]) for i in t]
                best = max(codes, key=codes.count)
                i0 = t[codes.index(best)]
                k.add([v[i] for i in t], [[0, 1, 2]], 0, cols=[tuple(col[i]) if int(surf[i][1]) == best else tuple(col[i0]) for i in t], normals=[n[i] for i in t], page=[pg[i] for i in t], surfs=[surf[i] if int(surf[i][1]) == best else surf[i0] for i in t])
        whole = [t for t in f if len({int(surf[i][1]) for i in t}) == 1]
        k.add([tuple(p) for p in v], whole, 0, cols=[tuple(c) for c in col], normals=[tuple(x) for x in n], page=pg, surfs=surf)
        return len(f)
