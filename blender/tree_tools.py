"""Everything for growing trees out of the pictures on a leaf sheet, and for photographing them for the far view.
Used by kasol_trees.py and south_trees.py.

UVs point into the sheet. Bark is marked by u >= 2: u - 2 goes round the trunk, v * 20 is metres up it.
"""
import random
from texkit import *
from foliage_tools import bleed

VIEWS = 8
PIC = (256, 512)
UP = np.array([0.0, 1.0, 0.0])


class Tree:
    """Everything in game axes: y up, metres."""

    def __init__(self, seed, cells):
        self.r = random.Random(seed)
        self.cells = cells
        self.v, self.f, self.t, self.c, self.n = [], [], [], [], []
        self.crown = (0.0, 0.5)

    def add(self, v, f, t, c, n):
        b = len(self.v)
        self.v += [np.asarray(p, float) for p in v]
        self.f += [[i + b for i in q] for q in f]
        self.t += t
        self.c += c
        self.n += n

    def limb(self, pts, r, seg=7, tone=1.0, turns=3):
        """Trunk or branch, wrapped in bark."""
        p = [np.asarray(q, float) for q in pts]
        v, t, n, run = [], [], [], 0.0
        for i, q in enumerate(p):
            d = p[min(i + 1, len(p) - 1)] - p[max(i - 1, 0)]
            d /= np.linalg.norm(d)
            u = np.cross(d, [0.3, 0.1, 1.0])
            u /= np.linalg.norm(u)
            w = np.cross(d, u)
            if i:
                run += np.linalg.norm(q - p[i - 1])
            for s in range(seg + 1):
                a = s / seg * TAU
                o = u * math.cos(a) + w * math.sin(a)
                v.append(q + o * r[i])
                n.append(o)
                t.append((2 + s / seg * turns, run * 1.6 / 20))
        k = seg + 1
        f = [[i * k + s, i * k + s + 1, i * k + k + s + 1, i * k + k + s] for i in range(len(p) - 1) for s in range(seg)]
        self.add(v, f, t, [tone if isinstance(tone, tuple) else (tone,) * 3] * len(v), n)

    def shade(self, p, glow):
        """Deep inside the crown is dark; the outside catches the sky."""
        y0, y1 = self.crown
        return glow * (0.80 + 0.28 * min(1, max(0, (p[1] - y0) / (y1 - y0))))

    def normal(self, p, lift):
        out = np.array([p[0], 0, p[2]])
        out = out / max(np.linalg.norm(out), 0.35)
        n = out + UP * lift
        return n / np.linalg.norm(n)

    def bough(self, at, along, size, kind, wide=1.0, roof=0.22, droop=0.2, bend=True, tone=1.0, dark=0.55, lift=0.7, roll=0.0):
        """A spray lying along a direction, folded like a shallow roof so it shows from every side."""
        r = self.r
        row, col = r.choice(self.cells[kind])
        flip = r.random() < 0.5
        a = np.asarray(along, float)
        a /= np.linalg.norm(a)
        side = np.cross(a, UP)
        side /= max(np.linalg.norm(side), 1e-3)
        over = np.cross(side, a)
        # Tipped over sideways, so a crown seen from the road is not all edges.
        q = r.gauss(0, roll) if roll else 0
        side, over = side * math.cos(q) + over * math.sin(q), over * math.cos(q) - side * math.sin(q)
        w = size * wide * 0.5
        tint = tone * r.uniform(0.88, 1.12)
        warm = r.uniform(-0.05, 0.05)
        v, t, c, n = [], [], [], []
        rows = 3 if bend else 2
        for i in range(rows):
            f = i / (rows - 1)
            mid = np.asarray(at) + a * size * f - UP * droop * size * f * f
            for j in (-1, 0, 1):
                p = mid + side * w * j - over * (roof * w * abs(j))
                v.append(p)
                u = 0.5 + 0.492 * j * (-1 if flip else 1)
                t.append(((col + u) / 4, 1 - (row + 1 - 0.988 * f - 0.004) / 4))
                s = self.shade(p, tint * (dark + (1 - dark) * min(1, f * 0.8 + 0.35 * abs(j))))
                c.append((s * (1 + warm), s, s * (1 - warm)))
                q = self.normal(p, lift) + side * j * 0.30 + over * 0.25
                n.append(q / np.linalg.norm(q))
        f = [[i * 3 + j, i * 3 + j + 1, i * 3 + j + 4, i * 3 + j + 3] for i in range(rows - 1) for j in (0, 1)]
        self.add(v, f, t, c, n)

    def build(self, name, leaf):
        me = bpy.data.meshes.new(name)
        me.from_pydata([(p[0], -p[2], p[1]) for p in self.v], [], self.f)
        uv = me.uv_layers.new(name='UVMap')
        li = np.empty(len(me.loops), np.int32)
        me.loops.foreach_get('vertex_index', li)
        uv.data.foreach_set('uv', np.array(self.t, np.float32)[li].ravel())
        col = me.color_attributes.new(name='Col', type='FLOAT_COLOR', domain='POINT')
        col.data.foreach_set('color', np.concatenate([np.array(self.c), np.ones((len(self.c), 1))], 1).astype(np.float32).ravel())
        nor = np.array(self.n)
        game = me.attributes.new('Nor', 'FLOAT_VECTOR', 'POINT')
        game.data.foreach_set('vector', nor.astype(np.float32).ravel())
        for p in me.polygons:
            p.use_smooth = True
        me.normals_split_custom_set_from_vertices([(q[0], -q[2], q[1]) for q in nor])
        me.color_attributes.active_color = col
        me.materials.append(leaf)
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        return ob


def ring(a):
    return np.array([math.cos(a), 0, math.sin(a)])


def card(name, row, tall, leaf):
    """The flat, far version. Its u covers the first of the eight views."""
    w = tall * PIC[0] / PIC[1] / 2
    T = Tree(0, {})
    v0, v1 = 1 - (row + 1) / 4, 1 - row / 4
    T.add([(-w, 0, 0), (w, 0, 0), (w, tall, 0), (-w, tall, 0)], [[0, 1, 2, 3]], [(0, v0), (1 / VIEWS, v0), (1 / VIEWS, v1), (0, v1)], [(1, 1, 1)] * 4, [UP] * 4)
    return T.build(name, leaf)


def leaf_material(name):
    """The leaf sheet, with bark painted in for the photographs: in the game that comes from elsewhere."""
    sheet = bpy.data.images.load(os.path.join(OUT, name))
    sheet.colorspace_settings.name = 'sRGB'
    leaf = matte('leaf', image=sheet, normals='Nor')
    # Bark lives outside the sheet; paint it in for the photographs.
    nt = leaf.node_tree
    tex = next(n for n in nt.nodes if n.type == 'TEX_IMAGE')
    bark = nt.nodes.new('ShaderNodeTexImage')
    bark.image = bpy.data.images.load(os.path.join(OUT, 'bark_c.webp'))
    uvn, sep = nt.nodes.new('ShaderNodeUVMap'), nt.nodes.new('ShaderNodeSeparateXYZ')
    scl, isb = nt.nodes.new('ShaderNodeVectorMath'), nt.nodes.new('ShaderNodeMath')
    scl.operation = 'MULTIPLY'
    scl.inputs[1].default_value = (1, 20, 1)
    isb.operation = 'GREATER_THAN'
    isb.inputs[1].default_value = 1.5
    nt.links.new(uvn.outputs[0], sep.inputs[0])
    nt.links.new(sep.outputs[0], isb.inputs[0])
    nt.links.new(uvn.outputs[0], scl.inputs[0])
    nt.links.new(scl.outputs[0], bark.inputs[0])
    mix = nt.nodes.new('ShaderNodeMix')
    mix.data_type = 'RGBA'
    mul = tex.outputs['Color'].links[0].to_node
    nt.links.new(isb.outputs[0], mix.inputs[0])
    nt.links.new(tex.outputs['Color'], next(i for i in mix.inputs if i.name == 'A' and i.type == 'RGBA'))
    nt.links.new(bark.outputs['Color'], next(i for i in mix.inputs if i.name == 'B' and i.type == 'RGBA'))
    nt.links.new(next(o for o in mix.outputs if o.type == 'RGBA'), mul.inputs[0])
    cut = tex.outputs['Alpha'].links[0].to_node
    top = nt.nodes.new('ShaderNodeMath')
    top.operation = 'MAXIMUM'
    nt.links.new(tex.outputs['Alpha'], top.inputs[0])
    nt.links.new(isb.outputs[0], top.inputs[1])
    nt.links.new(top.outputs[0], cut.inputs[0])
    return leaf


def photograph(name, obs, near, tall):
    """Each tree in near from eight sides: <name>.webp in colour, <name>_n.webp for its normals."""
    W, Hh = PIC
    rows = len(near)
    colour, normal = np.zeros((Hh * 4, W * VIEWS, 4)), np.full((Hh * 4, W * VIEWS, 3), 0.5)
    for o in obs:
        o.hide_render = True
    for row, (o, H) in enumerate(zip(near, tall)):
        o.hide_render = False
        for k in range(VIEWS):
            a = k / VIEWS * TAU
            # The camera stands at game direction (sin a, 0, cos a) from the tree.
            eye = (math.sin(a), -math.cos(a), 0)
            c, n, h, ao, al = shoot((0, 0, H * 0.53), H * 1.06, PIC, tuple(-e for e in eye), 2.0, (16, 6, 12), True, raw_normals=True)
            al = al * step(1, 3, np.minimum(np.arange(W), np.arange(W)[::-1]))[None, :]
            y = (3 - row) * Hh
            c = bleed(c * (0.45 + 0.55 * ao)[..., None], al)
            # What shows only when the picture shrinks should be no brighter than the crown.
            c = c * (1 - 0.35 * np.clip(1 - al / 0.5, 0, 1))[..., None]
            colour[y:y + Hh, k * W:(k + 1) * W] = np.concatenate([encode(c), al[..., None]], -1)
            normal[y:y + Hh, k * W:(k + 1) * W] = bleed(n * 0.5 + 0.5, al)
        o.hide_render = True
    save(f'{name}.webp', colour, 84)
    save(f'{name}_n.webp', normal[::2, ::2], 84)
    L = np.array([0.5, 0.6, 0.62])
    lit = (0.35 + 1.4 * np.clip(((normal * 2 - 1) * L).sum(-1), 0, 1))[..., None] * np.where(colour[..., :3] <= 0.04045, colour[..., :3] / 12.92, ((colour[..., :3] + 0.055) / 1.055) ** 2.4)
    save(f'{name}.png', encode(lit * colour[..., 3:] + srgb(0xa9bccb) * (1 - colour[..., 3:])), folder=os.path.join(ROOT, 'blender', 'previews', 'surfaces'))
