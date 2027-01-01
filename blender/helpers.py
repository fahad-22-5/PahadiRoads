"""Shared kit for every Pahadi Roads model.

Everything is authored in GAME axes, in metres: x = left, y = up, z = forward,
ground at y = 0. Kit.build() converts to Blender's axes, and the glTF exporter
converts back, so numbers here are the numbers the game sees.

One material covers every asset. Surface settings travel with the vertices:
  colour  -> COLOR_0 (linear)
  UV.x    -> roughness, +2 = cloth that flutters, +4 = lamp or window that glows,
             +6 = the face of a clock, lit at night, +8 = mirror glass, whose red and
             green hold the place on the glass instead of a colour, +10 = an indicator
  UV.y    -> bikes: metalness, +2 = takes the bike's paint colour, +4 = its accent colour,
             +6 leather, +8 denim, +10 waxed canvas, +12 tyre
             buildings and props: 2 x surface (see SKINS), which picks a texture
"""
import bpy, bmesh, math, os, random, sys
from mathutils import Vector, Matrix, Quaternion
from mathutils.bvhtree import BVHTree

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODELS = os.path.join(ROOT, 'public', 'models')
PREVIEWS = os.path.join(ROOT, 'blender', 'previews')
TAU = math.pi * 2
# Paint and accent shown in previews. The exported model carries plain white there; the game tints it.
COAT = [0x7a1a1f, 0xc9a14a]


# What a surface is made of. Timber also records which way its grain runs: x, y or z.
SKINS = dict(stone=1, plaster=2, wood=3, bark=6, slate=7, tin=9, masonry=11, ware=12, concrete=13, cloth=14, metal=15)


# Added to a bike's metalness to say what a face is made of.
COATED = {False: 0, True: 2, 'accent': 4, 'leather': 6, 'denim': 8, 'canvas': 10, 'tyre': 12}


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def hexlin(h):
    """0xRRGGBB (sRGB) to linear rgb."""
    out = []
    for s in (16, 8, 0):
        c = ((h >> s) & 255) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return tuple(out)


def mixc(a, b, t):
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))


def kit_material():
    m = bpy.data.materials.get('kit')
    if m:
        return m
    m = bpy.data.materials.new('kit')
    m.use_nodes = True
    nt = m.node_tree
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    col = nt.nodes.new('ShaderNodeVertexColor')
    col.layer_name = 'Shown'
    uv = nt.nodes.new('ShaderNodeUVMap')
    uv.uv_map = 'Surf'
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(col.outputs['Color'], bsdf.inputs['Base Color'])
    nt.links.new(uv.outputs['UV'], sep.inputs[0])
    for i, name in enumerate(('Roughness', 'Metallic')):
        f = nt.nodes.new('ShaderNodeMath')
        f.operation = 'MODULO'
        f.inputs[1].default_value = 2
        nt.links.new(sep.outputs[i], f.inputs[0])
        nt.links.new(f.outputs[0], bsdf.inputs[name])
    m.use_backface_culling = False
    return m


def catmull(pts, n):
    """Resample a polyline as a Catmull-Rom curve with n steps per span."""
    p = [Vector(v) for v in pts]
    out = []
    for i in range(len(p) - 1):
        a, b, c, d = p[max(i - 1, 0)], p[i], p[i + 1], p[min(i + 2, len(p) - 1)]
        for k in range(n):
            t = k / n
            out.append(0.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    out.append(p[-1])
    return out


def rot(x=0, y=0, z=0):
    """Rotation in degrees: about x, then z, then yaw about y."""
    return (Matrix.Rotation(math.radians(y), 4, 'Y') @ Matrix.Rotation(math.radians(z), 4, 'Z') @ Matrix.Rotation(math.radians(x), 4, 'X'))


def place(at=(0, 0, 0), x=0, y=0, z=0):
    return Matrix.Translation(at) @ rot(x, y, z)


class Kit:
    """Collects shapes, then bakes them into a single mesh object."""
    # Set by scripts whose models are textured by surface rather than by metalness.
    skinned = False
    # Above 1 for bikes seen close to: everything rounder, every edge bevelled, shading baked more finely.
    hero = 1.0
    # Set by scripts whose models carry a second set of coordinates: `page` in add().
    paged = False

    def __init__(self, name, detail=1.0):
        self.name = name
        # Other kits that stand close by and shade this one.
        self.near = []
        # Clothes already put on (see sculpt.py), for the next layer to go over.
        self.worn = []
        # Scales the roundness of tubes, lathes and balls to meet a triangle budget.
        self.q = detail
        self.v, self.f, self.c, self.s, self.flat = [], [], [], [], []
        # Per face, where wanted: exact normals, and places on a printed sheet (or, on bodies, which limb a corner belongs to).
        self.n, self.p = [], []
        # Edges along round things, which are smooth however few sides there are.
        self.soft = set()
        # Corners that take no contact shading: big smooth panels, where it would show as patches.
        self.clean = set()
        self.m = Matrix.Identity(4)
        self.rnd = random.Random(name)

    # ---- core
    def add(self, verts, faces, col, rough=0.8, metal=0.0, paint=False, wave=False, glow=False, clock=False, mirror=False, signal=False, flat=False, cols=None, m=None, skin=None, normals=None, page=None, surfs=None):
        base = len(self.v)
        mat = self.m @ m if m is not None else self.m
        flip = mat.to_3x3().determinant() < 0
        nm = mat.to_3x3().inverted_safe().transposed() if normals else None
        self.v += [mat @ Vector(p) for p in verts]
        rgb = hexlin(col) if isinstance(col, int) else col
        surf = (min(0.95, max(0.05, rough)) + (2 if wave else 0) + (4 if glow else 6 if clock else 8 if mirror else 10 if signal else 0), min(0.95, max(0.02, metal)) + COATED[paint])
        if Kit.skinned:
            surf = (surf[0], self._skin(skin, rough, wave or glow or signal or metal > 0.1, verts, mat))
        for f in faces:
            idx = [base + i for i in f]
            if flip:
                idx.reverse()
            self.f.append(idx)
            self.c.append([cols[i] for i in (reversed(f) if flip else f)] if cols else rgb)
            self.s.append(surf)
            self.flat.append(flat)
            turn = reversed(f) if flip else f
            self.p.append(None if page is None else page if isinstance(page, tuple) else [page[i] for i in (reversed(f) if flip else f)])
            self.n.append([nm @ Vector(normals[i]) for i in turn] if normals else None)
            if surfs:
                self.s[-1] = [surfs[i] for i in (reversed(f) if flip else f)]

    @staticmethod
    def _skin(skin, rough, plain, verts, mat):
        if skin is None:
            # Anything dull and undescribed is limewash or painted plaster.
            skin = 'plaster' if rough >= 0.84 and not plain else 'none'
        if skin == 'none':
            return 0.02
        k = SKINS[skin]
        if skin == 'wood':
            v = [Vector(p) for p in verts]
            span = [max(p[i] for p in v) - min(p[i] for p in v) for i in range(3)]
            long = Vector([1.0 if i == span.index(max(span)) else 0.0 for i in range(3)])
            d = mat.to_3x3() @ long
            k += max(range(3), key=lambda i: abs(d[i]))
        if skin in ('slate', 'tin') and abs((mat.to_3x3() @ Vector((1, 0, 0))).x) < 0.7:
            # A roof turned a quarter: its courses run the other way.
            k += 1
        return 2 * k + 0.02

    def _n(self, n, lo):
        if Kit.hero > 1:
            return max(n, round(n * Kit.hero))
        # Big round covers keep enough sides to look round.
        return n if n <= lo else max(lo, 18 if 22 <= n < 40 else 0, round(n * self.q))

    # ---- shapes
    def box(self, size, at=(0, 0, 0), col=0xffffff, x=0, y=0, z=0, bevel=0.0, taper=1.0, plain=False, **k):
        """plain keeps its bevels to one face each, for things there are hundreds of."""
        sx, sy, sz = (v / 2 for v in size)
        fine = Kit.hero > 1 and min(size) > 0.005 and not plain
        if Kit.hero > 1:
            bevel = bevel or min(size) * 0.12
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=2)
        for v in bm.verts:
            t = taper if v.co.y > 0 else 1
            v.co = (v.co.x * sx * t, v.co.y * sy, v.co.z * sz * t)
        if bevel > 0:
            bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=(3 if bevel > 0.007 else 2) if fine else 1, affect='EDGES', profile=0.5)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.verts.index_update()
        self.add([v.co.copy() for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces], col, m=place(at, x, y, z), **k)
        bm.free()

    def tube(self, pts, r, col, seg=8, smooth=0, caps=True, squash=1.0, tone=None, **k):
        """Sweep a circle along points. r is a number or one radius per point; tone(t) a colour along it."""
        seg = self._n(seg, 5)
        smooth = self._n(smooth, 1) if smooth else 0
        rs = list(r) if isinstance(r, (list, tuple)) else [r] * len(pts)
        p = [Vector(v) for v in pts]
        if smooth:
            q = catmull(pts, smooth)
            rs = [rs[min(i // smooth, len(rs) - 1)] + ((rs[min(i // smooth + 1, len(rs) - 1)] - rs[min(i // smooth, len(rs) - 1)]) * ((i % smooth) / smooth)) for i in range(len(q))]
            p = q
        verts, faces = [], []
        t0 = (p[1] - p[0]).normalized()
        n = t0.orthogonal().normalized() if abs(t0.y) > 0.95 else t0.cross(Vector((0, 1, 0))).normalized()
        prev = t0
        for i, c in enumerate(p):
            t = (p[min(i + 1, len(p) - 1)] - p[max(i - 1, 0)]).normalized()
            n = prev.rotation_difference(t) @ n
            prev = t
            b = t.cross(n)
            for s in range(seg):
                a = s / seg * TAU
                verts.append(c + (n * math.cos(a) + b * math.sin(a) * squash) * rs[i])
        for i in range(len(p) - 1):
            for s in range(seg):
                a, b = i * seg + s, i * seg + (s + 1) % seg
                faces.append([a, b, b + seg, a + seg])
        if caps:
            faces.append(list(range(seg))[::-1])
            faces.append([(len(p) - 1) * seg + s for s in range(seg)])
        if tone:
            k['cols'] = [tone(i // seg / (len(p) - 1)) for i in range(len(verts))]
        b = len(self.v)
        self.soft |= {(b + i * seg + s, b + (i + 1) * seg + s) for i in range(len(p) - 1) for s in range(seg)}
        self.add(verts, faces, col, **k)

    def lathe(self, prof, at, axis, col, seg=24, a0=0.0, a1=360.0, **k):
        """Spin (radius, height) points about an axis through a point."""
        seg = self._n(seg, 6)
        ax = Vector(axis).normalized()
        q = Vector((0, 1, 0)).rotation_difference(ax)
        full = abs(a1 - a0 - 360) < 1e-6
        rows = seg if full else seg + 1
        verts, faces = [], []
        for s in range(rows):
            a = math.radians(a0 + (a1 - a0) * s / seg)
            for r, h in prof:
                verts.append(Vector(at) + q @ Vector((math.cos(a) * r, h, math.sin(a) * r)))
        n = len(prof)
        for s in range(seg):
            t = (s + 1) % rows
            for i in range(n - 1):
                quad = [s * n + i, s * n + i + 1, t * n + i + 1, t * n + i]
                if prof[i][0] < 1e-6:
                    quad = [quad[0], quad[1], quad[2]]
                elif prof[i + 1][0] < 1e-6:
                    quad = [quad[0], quad[1], quad[3]]
                faces.append(quad)
        b = len(self.v)
        self.soft |= {(b + s * n + i, b + s * n + i + 1) for s in range(rows) for i in range(n - 1)}
        self.add(verts, faces, col, **k)

    def cyl(self, at, axis, r, h, col, seg=16, bevel=0.0, r2=None, **k):
        """Solid cylinder centred on a point."""
        t = r if r2 is None else r2
        b = bevel
        self.lathe([(0, -h / 2), (r - b, -h / 2)] + ([(r, -h / 2 + b)] if b else []) + ([(t, h / 2 - b)] if b else []) + [(t - b, h / 2), (0, h / 2)], at, axis, col, seg, **k)

    def ring(self, at, axis, R, r, col, seg=24, sides=8, a0=0, a1=360, **k):
        self.lathe([(R + r * math.cos(i / sides * TAU), r * math.sin(i / sides * TAU)) for i in range(sides + 1)], at, axis, col, seg, a0, a1, **k)

    def ball(self, at, r, col, seg=14, rings=9, x=0, y=0, z=0, **k):
        seg, rings = self._n(seg, 6), self._n(rings, 4)
        rx, ry, rz = r if isinstance(r, (tuple, list)) else (r, r, r)
        verts, faces = [Vector((0, ry, 0))], []
        for i in range(1, rings):
            a = math.pi * i / rings
            for s in range(seg):
                b = s / seg * TAU
                verts.append(Vector((math.sin(a) * math.cos(b) * rx, math.cos(a) * ry, math.sin(a) * math.sin(b) * rz)))
        verts.append(Vector((0, -ry, 0)))
        last = len(verts) - 1
        for s in range(seg):
            t = (s + 1) % seg
            faces.append([0, 1 + t, 1 + s])
            for i in range(rings - 2):
                a = 1 + i * seg
                faces.append([a + s, a + t, a + seg + t, a + seg + s])
            faces.append([last, last - seg + s, last - seg + t])
        self.add(verts, faces, col, m=place(at, x, y, z), **k)

    def loft(self, rings, col, caps=True, **k):
        """Skin a list of closed rings with equal point counts."""
        n = len(rings[0])
        verts = [Vector(p) for r in rings for p in r]
        faces = []
        for i in range(len(rings) - 1):
            for s in range(n):
                t = (s + 1) % n
                faces.append([i * n + s, i * n + t, (i + 1) * n + t, (i + 1) * n + s])
        if caps:
            faces.append(list(range(n))[::-1])
            faces.append([(len(rings) - 1) * n + s for s in range(n)])
        self.add(verts, faces, col, **k)

    def sheet(self, fn, nu, nv, col, **k):
        """Grid surface from fn(u, v) with u, v in 0..1."""
        verts = [Vector(fn(i / nu, j / nv)) for j in range(nv + 1) for i in range(nu + 1)]
        w = nu + 1
        self.add(verts, [[j * w + i, j * w + i + 1, (j + 1) * w + i + 1, (j + 1) * w + i] for j in range(nv) for i in range(nu)], col, **k)

    def text(self, body, at, size, col, y=0, x=0, z=0, depth=0.0, res=1, **k):
        """Low-resolution lettering, centred, facing +z before rotation."""
        cu = bpy.data.curves.new('t', 'FONT')
        cu.body = body
        cu.size = size
        cu.resolution_u = max(res, 4) if Kit.hero > 1 else res
        cu.align_x, cu.align_y = 'CENTER', 'CENTER'
        ob = bpy.data.objects.new('t', cu)
        me = bpy.data.meshes.new_from_object(ob)
        self.add([(v.co.x, v.co.y, depth) for v in me.vertices], [list(p.vertices) for p in me.polygons], col, m=place(at, x, y, z), **k)
        bpy.data.objects.remove(ob)
        bpy.data.curves.remove(cu)
        bpy.data.meshes.remove(me)

    def cut(self, outer, holes, thick, at, axis, col, bevel=0.0, up=(0, 1, 0), **k):
        """A plate cut to an outline, with holes through it. Points are (along, up) looking at the side that axis comes out of."""
        cu = bpy.data.curves.new('p', 'CURVE')
        cu.dimensions = '2D'
        cu.fill_mode = 'BOTH'
        cu.extrude = max(thick / 2 - bevel, 0.0)
        cu.bevel_depth = bevel
        cu.bevel_resolution = 1 if bevel > 0.004 else 0
        cu.offset = -bevel
        for loop in [outer] + list(holes):
            sp = cu.splines.new('POLY')
            sp.points.add(len(loop) - 1)
            for p, q in zip(sp.points, loop):
                p.co = (q[0], q[1], 0, 1)
            sp.use_cyclic_u = True
        ob = bpy.data.objects.new('p', cu)
        me = bpy.data.meshes.new_from_object(ob)
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
        bm.to_mesh(me)
        bm.free()
        z = Vector(axis).normalized()
        y = (Vector(up) - z * z.dot(Vector(up))).normalized()
        m = Matrix((y.cross(z), y, z)).transposed().to_4x4()
        m.translation = Vector(at)
        self.add([v.co.copy() for v in me.vertices], [list(p.vertices) for p in me.polygons], col, m=m, **k)
        bpy.data.objects.remove(ob)
        bpy.data.curves.remove(cu)
        bpy.data.meshes.remove(me)

    # ---- output
    def build(self, origin=(0, 0, 0), smooth_angle=38, ao=0.0, ground=True, ao_dist=0.6, fix_normals=False):
        o = Vector(origin)
        me = bpy.data.meshes.new(self.name)
        me.from_pydata([Vector((p.x - o.x, -(p.z - o.z), p.y - o.y)) for p in self.v], [], self.f)
        if fix_normals:
            bm = bmesh.new()
            bm.from_mesh(me)
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            bm.to_mesh(me)
            bm.free()
        shade = [1.0] * len(self.v)
        if ao > 0:
            shade = self._occlusion(ao, ground, ao_dist)
        uv = me.uv_layers.new(name='Surf')
        sheet = me.uv_layers.new(name='Page') if Kit.paged else None
        col = me.color_attributes.new(name='Col', type='FLOAT_COLOR', domain='CORNER')
        shown = me.color_attributes.new(name='Shown', type='FLOAT_COLOR', domain='CORNER')
        coats = [hexlin(c) for c in COAT]
        for p, c, ss, f, at in zip(me.polygons, self.c, self.s, self.flat, self.p):
            p.use_smooth = not f
            for k, li in enumerate(p.loop_indices):
                vi = me.loops[li].vertex_index
                # recalc_face_normals may reverse a face, so match per-corner colours by index.
                src = self.f[p.index].index(vi) if isinstance(c, list) or isinstance(at, list) or isinstance(ss, list) else 0
                s = ss[src] if isinstance(ss, list) else ss
                if sheet:
                    sheet.data[li].uv = (0, 0) if at is None else at[src] if isinstance(at, list) else at
                r = c[src] if isinstance(c, list) else c
                a = shade[vi] if s[0] < 8 else 1.0
                col.data[li].color = (r[0] * a, r[1] * a, r[2] * a, 1)
                tint = (1, 1, 1) if Kit.skinned or s[1] < 2 or s[1] >= 6 else coats[1] if s[1] >= 4 else coats[0]
                shown.data[li].color = (*(r[i] * a * tint[i] for i in range(3)), 1)
                uv.data[li].uv = s
        me.set_sharp_from_angle(angle=math.radians(smooth_angle))
        for e in me.edges:
            if (min(e.vertices), max(e.vertices)) in self.soft:
                e.use_edge_sharp = False
        for p, f in zip(me.polygons, self.flat):
            if f:
                p.use_smooth = False
        if any(n is not None for n in self.n):
            own = [tuple(c.vector) for c in me.corner_normals]
            for p, n in zip(me.polygons, self.n):
                if n is not None:
                    for li in p.loop_indices:
                        q = n[self.f[p.index].index(me.loops[li].vertex_index)]
                        own[li] = (q.x, -q.z, q.y)
            me.normals_split_custom_set(own)
        weigh = Kit.hero > 1
        me.color_attributes.active_color = col
        me.materials.append(kit_material())
        ob = bpy.data.objects.new(self.name, me)
        ob.location = (o.x, -o.z, o.y)
        bpy.context.scene.collection.objects.link(ob)
        if weigh:
            # Large faces keep their own direction, and the bevels between them take up the turn.
            w = ob.modifiers.new('w', 'WEIGHTED_NORMAL')
            w.keep_sharp = True
            w.weight = 80
        return ob

    def _occlusion(self, strength, ground, dist):
        """Soft contact shading baked into the vertex colours."""
        faces = [f for f in self.f]
        verts = list(self.v)
        if ground:
            b = len(verts)
            verts += [Vector((-60, -0.01, -60)), Vector((-60, -0.01, 60)), Vector((60, -0.01, 60)), Vector((60, -0.01, -60))]
            faces = faces + [[b, b + 1, b + 2, b + 3]]
        for other in self.near:
            b = len(verts)
            verts += other.v
            faces = faces + [[b + i for i in f] for f in other.f]
        tree = BVHTree.FromPolygons(verts, faces)
        normals = [Vector() for _ in self.v]
        for f in self.f:
            p = [self.v[i] for i in f]
            n = (p[1] - p[0]).cross(p[2] - p[0])
            for i in f:
                normals[i] += n
        rnd = random.Random(4)
        dirs = []
        for _ in range(48 if Kit.hero > 1 else 20):
            z, a = rnd.random() ** 0.5, rnd.random() * TAU
            r = math.sqrt(1 - z * z)
            dirs.append(Vector((r * math.cos(a), r * math.sin(a), z)))
        out = []
        for at, (v, n) in enumerate(zip(self.v, normals)):
            if n.length < 1e-12 or at in self.clean:
                out.append(1.0)
                continue
            n = n.normalized()
            q = Vector((0, 0, 1)).rotation_difference(n)
            hit = 0.0
            for d in dirs:
                h = tree.ray_cast(v + n * 0.004, q @ d, dist)
                if h[0] is not None:
                    hit += 1 - 0.6 * h[3] / dist
            out.append(1 - strength * hit / len(dirs))
        return out


def tris(ob):
    ob.data.calc_loop_triangles()
    return len(ob.data.loop_triangles)


def far(o, name, limit):
    """A copy of a finished model with fewer triangles, for when it is a long way off."""
    c = o.copy()
    c.data = o.data.copy()
    c.name = name
    bpy.context.scene.collection.objects.link(c)
    m = c.modifiers.new('few', 'DECIMATE')
    m.ratio = min(1, limit * 0.97 / tris(o))
    m.use_collapse_triangulate = True
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(c.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    c.modifiers.clear()
    c.data = me
    return c


def parent(child, par):
    child.parent = par
    child.location = child.location - par.location


def budget(label, obs, limit):
    n = sum(tris(o) for o in obs)
    print(f"KIT {label}: {n} tris (budget {limit}) {'OK' if n <= limit else 'OVER'}  " + ' '.join(f'{o.name}={tris(o)}' for o in obs) if len(obs) < 12 else f'KIT {label}: {n}')
    if n > limit:
        raise SystemExit(f'{label} is over budget')


def export(filename, obs, quant=14, uv=12):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs:
        o.hide_set(False)
        o.select_set(True)
    os.makedirs(MODELS, exist_ok=True)
    path = os.path.join(MODELS, filename)
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_apply=True,
        export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_animations=False, export_morph=False,
        export_skins=False, export_cameras=False, export_lights=False,
        export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6,
        export_draco_position_quantization=quant, export_draco_normal_quantization=9,
        export_draco_texcoord_quantization=uv, export_draco_color_quantization=9)
    print(f'KIT wrote {filename}: {os.path.getsize(path) / 1024:.0f} KB')


def preview(filename, obs, az=35, el=14, target=None, dist=None, size=(900, 640), lens=60, sky=0xc9d6df):
    """Render only these objects, three-quarter view, warm sun like the game's."""
    sc = bpy.context.scene
    everyone = {o: o.hide_render for o in sc.objects}
    family = set(obs)
    for o in obs:
        family |= set(o.children_recursive)
    for o in sc.objects:
        o.hide_render = o not in family
    bpy.context.view_layer.update()
    pts = [o.matrix_world @ Vector(c) for o in family if o.type == 'MESH' for c in o.bound_box]
    lo = Vector([min(p[i] for p in pts) for i in range(3)])
    hi = Vector([max(p[i] for p in pts) for i in range(3)])
    mid = Vector((target[0], -target[2], target[1])) if target else (lo + hi) / 2
    span = (hi - lo).length
    d = dist or span * lens / 36 * 0.98
    a, e = math.radians(az), math.radians(el)
    # az 0 looks at the front (+z in game), 90 at the left side.
    eye = mid + Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))) * d
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    cam.data.lens = lens
    cam.data.clip_end = 2000
    cam.location = eye
    cam.rotation_euler = (mid - eye).to_track_quat('-Z', 'Y').to_euler()
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy = 4.2
    sun.data.color = (1, 0.86, 0.68)
    sun.data.angle = 0.03
    sun.rotation_euler = (math.radians(52), 0, a + math.radians(-48))
    gm = bpy.data.meshes.new('floor')
    g = span * 20
    gm.from_pydata([(-g, -g, 0), (g, -g, 0), (g, g, 0), (-g, g, 0)], [], [(0, 1, 2, 3)])
    fm = bpy.data.materials.new('floor')
    fm.use_nodes = True
    next(n for n in fm.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Base Color'].default_value = (0.42, 0.37, 0.29, 1)
    gm.materials.append(fm)
    floor = bpy.data.objects.new('floor', gm)
    for o in (cam, sun, floor):
        sc.collection.objects.link(o)
    if not sc.world:
        sc.world = bpy.data.worlds.new('w')
    sc.world.use_nodes = True
    bg = next(n for n in sc.world.node_tree.nodes if n.type == 'BACKGROUND')
    bg.inputs[0].default_value = (*hexlin(sky), 1)
    bg.inputs[1].default_value = 0.75
    sc.camera = cam
    sc.render.engine = 'BLENDER_EEVEE'
    sc.eevee.taa_render_samples = 24
    sc.render.resolution_x, sc.render.resolution_y = size
    sc.render.image_settings.file_format = 'PNG'
    os.makedirs(PREVIEWS, exist_ok=True)
    sc.render.filepath = os.path.join(PREVIEWS, filename)
    bpy.ops.render.render(write_still=True)
    for o in (cam, sun, floor):
        bpy.data.objects.remove(o)
    for o, h in everyone.items():
        o.hide_render = h
