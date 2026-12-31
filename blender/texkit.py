"""Bakes textures from real modelled detail: every blade, needle and pebble is geometry,
photographed straight on. Colour, relief and shading come out as separate maps."""
import bpy, math, os
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'public', 'textures')
SCRATCH = bpy.app.tempdir
TAU = math.pi * 2


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.use_denoising = False
    sc.cycles.use_adaptive_sampling = False
    sc.render.use_persistent_data = True
    sc.cycles.max_bounces = 1
    sc.cycles.transparent_max_bounces = 40
    sc.cycles.pixel_filter_type = 'BLACKMAN_HARRIS'
    try:
        p = bpy.context.preferences.addons['cycles'].preferences
        for kind in ('OPTIX', 'CUDA', 'HIP', 'METAL', 'ONEAPI'):
            try:
                p.compute_device_type = kind
            except TypeError:
                continue
            p.get_devices()
            found = [d for d in p.devices if d.type == kind]
            if found:
                for d in p.devices:
                    d.use = d.type == kind
                sc.cycles.device = 'GPU'
                break
    except KeyError:
        pass
    sc.view_settings.view_transform = 'Raw'
    sc.world = bpy.data.worlds.new('w')


def srgb(h):
    c = np.array([((h >> s) & 255) / 255 for s in (16, 8, 0)])
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def encode(a):
    a = np.clip(a, 0, 1)
    return np.where(a <= 0.0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - 0.055)


# ---------------------------------------------------------------- periodic noise
def fnoise(n, beta, seed, lo=1.0, hi=1e9, stretch=(1, 1), size=None):
    """Tileable cloud noise with a 1/f^beta spectrum, mean 0, deviation 1. stretch squeezes it in x or y."""
    w = size or n
    rng = np.random.default_rng(seed)
    f = np.fft.fft2(rng.standard_normal((n, w)))
    ky = np.fft.fftfreq(n)[:, None] * n * stretch[1]
    kx = np.fft.fftfreq(w)[None, :] * w * stretch[0]
    k = np.hypot(kx, ky)
    k[0, 0] = 1
    amp = k ** (-beta / 2) * (k >= lo) * (k <= hi)
    amp[0, 0] = 0
    a = np.real(np.fft.ifft2(f * amp))
    return a / a.std()


def worley(n, nx, ny, seed, dx=0, dy=0, jitter=0.9):
    """Tileable cells: nearest distance, gap to the next cell, cell id, and offset from its centre."""
    rng = np.random.default_rng(seed)
    px = rng.random((ny, nx)) * jitter + (1 - jitter) / 2
    py = rng.random((ny, nx)) * jitter + (1 - jitter) / 2
    y, x = np.mgrid[0:n, 0:n] / n
    x = (x + dx) * nx
    y = (y + dy) * ny
    ix, iy = np.floor(x).astype(int), np.floor(y).astype(int)
    f1, f2 = np.full((n, n), 9.0), np.full((n, n), 9.0)
    cid = np.zeros((n, n), int)
    ox, oy = np.zeros((n, n)), np.zeros((n, n))
    for j in (-1, 0, 1):
        for i in (-1, 0, 1):
            cx, cy = (ix + i) % nx, (iy + j) % ny
            ex = ix + i + px[cy, cx] - x
            ey = iy + j + py[cy, cx] - y
            d = np.hypot(ex, ey)
            near = d < f1
            f2 = np.where(near, f1, np.minimum(f2, d))
            f1 = np.where(near, d, f1)
            cid = np.where(near, cy * nx + cx, cid)
            ox, oy = np.where(near, -ex, ox), np.where(near, -ey, oy)
    return f1, f2 - f1, cid, ox, oy


def blur(a, r):
    n, w = a.shape[:2]
    ky, kx = np.fft.fftfreq(n)[:, None], np.fft.fftfreq(w)[None, :]
    g = np.exp(-2 * (math.pi * r) ** 2 * (kx ** 2 + ky ** 2))
    return np.real(np.fft.ifft2(np.fft.fft2(a) * g))


def step(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def lerp(a, b, t):
    t = np.asarray(t)
    if np.ndim(a) and np.shape(a)[-1] == 3 and t.ndim and t.shape[-1:] != (3,):
        t = t[..., None]
    return a + (b - a) * t


def relief(h, size):
    """Normals of a height field in metres that spans size metres. Row 0 is the bottom."""
    d = size / h.shape[0]
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * d)
    gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / (2 * d)
    il = 1 / np.sqrt(gx ** 2 + gy ** 2 + 1)
    return np.stack([-gx * il, -gy * il, il], -1)


def hollow(h, size, reach=(0.01, 0.04, 0.12), power=1.0):
    """Shading in the low places of a height field."""
    px = h.shape[0] / size
    s = sum(np.clip((blur(h, r * px) - h) / r, 0, 2) for r in reach)
    return np.exp(-s * power)


# ---------------------------------------------------------------- geometry in bulk
def mesh(name, v, f, col, mat, smooth=True):
    """One mesh from arrays: v (n,3), f (m,3 or 4), col (n,3) linear."""
    me = bpy.data.meshes.new(name)
    v = np.asarray(v, np.float32)
    f = np.asarray(f, np.int32)
    k = f.shape[1]
    me.vertices.add(len(v))
    me.vertices.foreach_set('co', v.ravel())
    me.loops.add(f.size)
    me.loops.foreach_set('vertex_index', f.ravel())
    me.polygons.add(len(f))
    me.polygons.foreach_set('loop_start', np.arange(0, f.size, k, dtype=np.int32))
    me.polygons.foreach_set('use_smooth', np.full(len(f), smooth))
    c = me.color_attributes.new(name='Col', type='FLOAT_COLOR', domain='POINT')
    c.data.foreach_set('color', np.concatenate([np.clip(col, 0, 4), np.ones((len(v), 1))], 1).astype(np.float32).ravel())
    me.update(calc_edges=True)
    me.materials.append(mat)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def stamp(tv, tf, pos, size, yaw, tilt, col, shade=None, wrap=None, spin=None):
    """Copy a template (tv, tf) to many places. size is (n,) or (n,3). Returns v, f, c for mesh().
    With wrap, copies that cross the tile's edge reappear on the far side."""
    pos, yaw, tilt, col = (np.asarray(a, float) for a in (pos, yaw, tilt, col))
    size = np.asarray(size, float)
    if size.ndim == 1:
        size = np.repeat(size[:, None], 3, 1)
    if wrap:
        r = np.abs(tv).max(0).max() * size.max(1) * 1.5
        keep = [np.arange(len(pos))]
        shift = [np.zeros((len(pos), 3))]
        for sx in (-1, 0, 1):
            for sy in (-1, 0, 1):
                if not (sx or sy):
                    continue
                q = pos[:, :2] + np.array([sx, sy]) * wrap
                hit = np.where((q[:, 0] > -r) & (q[:, 0] < wrap + r) & (q[:, 1] > -r) & (q[:, 1] < wrap + r))[0]
                keep.append(hit)
                shift.append(np.tile([sx * wrap, sy * wrap, 0], (len(hit), 1)))
        k = np.concatenate(keep)
        pos = pos[k] + np.concatenate(shift)
        size, yaw, tilt, col = size[k], yaw[k], tilt[k], col[k]
        spin = spin[k] if spin is not None else None
    n, m = len(pos), len(tv)
    p = tv[None] * size[:, None]
    if spin is not None:
        c, s = np.cos(spin)[:, None], np.sin(spin)[:, None]
        p = np.stack([p[..., 0], p[..., 1] * c - p[..., 2] * s, p[..., 1] * s + p[..., 2] * c], -1)
    c, s = np.cos(tilt)[:, None], np.sin(tilt)[:, None]
    p = np.stack([p[..., 0] * c - p[..., 2] * s, p[..., 1], p[..., 0] * s + p[..., 2] * c], -1)
    c, s = np.cos(yaw)[:, None], np.sin(yaw)[:, None]
    p = np.stack([p[..., 0] * c - p[..., 1] * s, p[..., 0] * s + p[..., 1] * c, p[..., 2]], -1)
    p += pos[:, None]
    f = (tf[None] + (np.arange(n) * m)[:, None, None]).reshape(-1, tf.shape[1])
    cc = np.repeat(col[:, None], m, 1)
    if shade is not None:
        cc = cc * np.asarray(shade).reshape(1, m, -1)
    return p.reshape(-1, 3), f, cc.reshape(-1, 3)


def join(*parts):
    """Combine (v, f, c) triples whose faces have the same number of corners."""
    base, vs, fs, cs = 0, [], [], []
    for v, f, c in parts:
        vs.append(v)
        fs.append(f + base)
        cs.append(c)
        base += len(v)
    return np.concatenate(vs), np.concatenate(fs), np.concatenate(cs)


def blade(segs=4, bend=0.35, width=0.03, fold=0.0):
    """A leaf of length 1 along +x, curving in z. Width tapers to the tip."""
    t = np.linspace(0, 1, segs + 1)
    w = width * (1 - t ** 2.2) * (0.65 + 0.35 * np.minimum(1, t * 5)) + width * 0.03
    z = bend * (t - t * t) * 2
    v = np.concatenate([np.stack([t, -w, z], 1), np.stack([t, w, z + fold * w], 1)])
    f = np.array([[i, i + 1, i + segs + 2, i + segs + 1] for i in range(segs)])
    return v, f


def pebble(seed, sub=2, rough=0.22, squash=0.6):
    import bmesh
    from mathutils import noise, Vector
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
    v = []
    for p in bm.verts:
        q = p.co * (1 + rough * noise.noise(p.co * 1.1 + Vector((seed * 7.1, 0, 0))) * 1.6 + rough * 0.4 * noise.noise(p.co * 2.9 + Vector((0, seed * 3.3, 0))))
        v.append((q.x, q.y, q.z * squash))
    f = [[a.index for a in t.verts] for t in bm.faces]
    bm.free()
    return np.array(v), np.array(f)


# ---------------------------------------------------------------- photographing it
_modes = []


def matte(name='matte', grain=0.0, scale=40.0, image=None, normals=None):
    """A material that can show its colour, its normal, or its height and shading."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    N = nt.nodes.new
    L = nt.links.new
    col = N('ShaderNodeVertexColor')
    col.layer_name = 'Col'
    colour = col.outputs['Color']
    alpha = None
    if image:
        tex = N('ShaderNodeTexImage')
        tex.image = image
        mul = N('ShaderNodeVectorMath')
        mul.operation = 'MULTIPLY'
        L(tex.outputs['Color'], mul.inputs[0])
        L(colour, mul.inputs[1])
        colour, alpha = mul.outputs[0], tex.outputs['Alpha']
    if grain:
        no = N('ShaderNodeTexNoise')
        no.inputs['Scale'].default_value = scale
        no.inputs['Detail'].default_value = 4
        geo = N('ShaderNodeNewGeometry')
        L(geo.outputs['Position'], no.inputs['Vector'])
        mr = N('ShaderNodeMapRange')
        mr.inputs[1].default_value, mr.inputs[2].default_value = 0.3, 0.7
        mr.inputs[3].default_value, mr.inputs[4].default_value = 1 - grain, 1 + grain
        L(no.outputs[0], mr.inputs[0])
        sc = N('ShaderNodeVectorMath')
        sc.operation = 'SCALE'
        L(colour, sc.inputs[0])
        L(mr.outputs[0], sc.inputs['Scale'])
        colour = sc.outputs[0]
    geo = N('ShaderNodeNewGeometry')
    half = N('ShaderNodeVectorMath')
    half.operation = 'MULTIPLY_ADD'
    half.inputs[1].default_value = half.inputs[2].default_value = (0.5, 0.5, 0.5)
    if normals:
        # Normals written on the mesh, unlike Cycles' own, do not flip on the back of a leaf.
        at = N('ShaderNodeAttribute')
        at.attribute_name = normals
        L(at.outputs['Vector'], half.inputs[0])
    else:
        L(geo.outputs['Normal'], half.inputs[0])
    sep = N('ShaderNodeSeparateXYZ')
    L(geo.outputs['Position'], sep.inputs[0])
    ao = N('ShaderNodeAmbientOcclusion')
    ao.samples = 1
    comb = N('ShaderNodeCombineXYZ')
    L(sep.outputs[2], comb.inputs[0])
    L(ao.outputs['AO'], comb.inputs[1])
    L(sep.outputs[1], comb.inputs[2])
    outs = [colour, half.outputs[0], comb.outputs[0]]
    em = N('ShaderNodeEmission')
    out = N('ShaderNodeOutputMaterial')
    shader = em.outputs[0]
    if alpha:
        tr = N('ShaderNodeBsdfTransparent')
        cut = N('ShaderNodeMath')
        cut.operation = 'GREATER_THAN'
        cut.inputs[1].default_value = 0.4
        L(alpha, cut.inputs[0])
        mx = N('ShaderNodeMixShader')
        L(cut.outputs[0], mx.inputs[0])
        L(tr.outputs[0], mx.inputs[1])
        L(em.outputs[0], mx.inputs[2])
        shader = mx.outputs[0]
    L(shader, out.inputs['Surface'])

    def mode(i, reach):
        ao.inputs['Distance'].default_value = reach
        L(outs[i], em.inputs['Color'])
    _modes.append(mode)
    return m


def shoot(centre, across, res, facing=(0, 0, -1), reach=0.03, samples=(24, 16, 96), clear=False, raw_normals=False):
    """Three flat photographs. Returns colour (linear), normal (camera x, y, z), height, shading, alpha.
    Arrays have row 0 at the bottom."""
    from mathutils import Vector
    sc = bpy.context.scene
    w, h = res if isinstance(res, tuple) else (res, res)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = across
    cam.data.clip_end = 200
    d = Vector(facing).normalized()
    cam.location = Vector(centre) - d * 60
    cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    sc.collection.objects.link(cam)
    sc.camera = cam
    sc.render.resolution_x, sc.render.resolution_y = w, h
    sc.render.film_transparent = clear
    s = sc.render.image_settings
    s.file_format = 'OPEN_EXR'
    s.color_mode = 'RGBA'
    s.color_depth = '32'
    shots = []
    for i in range(3):
        for m in _modes:
            m(i, reach)
        sc.cycles.samples = samples[i]
        sc.render.filepath = os.path.join(SCRATCH, f'shot{i}.exr')
        bpy.ops.render.render(write_still=True)
        im = bpy.data.images.load(sc.render.filepath, check_existing=False)
        im.colorspace_settings.name = 'Non-Color'
        a = np.empty(w * h * 4, np.float32)
        im.pixels.foreach_get(a)
        shots.append(a.reshape(h, w, 4).astype(float))
        bpy.data.images.remove(im)
    bpy.data.objects.remove(cam)
    a = shots[0][..., 3:]
    un = lambda q: q[..., :3] / np.maximum(q[..., 3:], 1e-3)
    n = un(shots[1]) * 2 - 1
    R = np.array(d.to_track_quat('-Z', 'Y').to_matrix())
    if not raw_normals:
        n = n @ R
    n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-6)
    m = un(shots[2])
    return un(shots[0]), n, m[..., 0], np.clip(m[..., 1], 0, 1), a[..., 0]


def clear():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    for me in list(bpy.data.meshes):
        bpy.data.meshes.remove(me)
    for m in list(bpy.data.materials):
        bpy.data.materials.remove(m)
    _modes.clear()


# ---------------------------------------------------------------- files
def save(name, a, quality=85, folder=OUT):
    """Write an (h, w, 3 or 4) array of display values, row 0 at the bottom."""
    os.makedirs(folder, exist_ok=True)
    h, w = a.shape[:2]
    alpha = a.shape[2] == 4
    im = bpy.data.images.new('out', w, h, alpha=True, float_buffer=True)
    im.colorspace_settings.name = 'Non-Color'
    im.alpha_mode = 'CHANNEL_PACKED'
    px = np.ones((h, w, 4), np.float32)
    px[..., :a.shape[2]] = np.clip(a, 0, 1)
    if alpha:
        # save_render divides colour by alpha on the way out, so multiply first.
        px[..., :3] *= np.where(px[..., 3:] > 0, px[..., 3:], 1)
    im.pixels.foreach_set(px.ravel())
    sc = bpy.context.scene
    s = sc.render.image_settings
    s.file_format = 'PNG' if name.endswith('.png') else 'WEBP'
    s.color_mode = 'RGBA' if alpha else 'RGB'
    if s.file_format == 'PNG':
        s.color_depth = '8'
    s.quality = quality
    path = os.path.join(folder, name)
    im.save_render(path, scene=sc)
    bpy.data.images.remove(im)
    print(f'KIT wrote {name}: {w}x{h}, {os.path.getsize(path) / 1024:.0f} KB')


def surface(name, col, nrm, hgt, ao, tone=None):
    """A ground layer: <name>_c = colour with shading, <name>_n = normal x, normal y, height."""
    lo, hi = np.percentile(hgt, (0.5, 99.5))
    h = np.clip((hgt - lo) / (hi - lo), 0, 1)
    c = col * ao[..., None]
    if tone is not None:
        c = c * (srgb(tone) / c.reshape(-1, 3).mean(0)) ** 0.8
    save(f'{name}_c.webp', encode(c), 80)
    save(f'{name}_n.webp', np.stack([nrm[..., 0] * 0.5 + 0.5, nrm[..., 1] * 0.5 + 0.5, h], -1), 86)
    m = c.reshape(-1, 3).mean(0)
    print(f'KIT mean {name}: {m[0]:.4f}, {m[1]:.4f}, {m[2]:.4f}')
    # A lit swatch, two tiles across, to look at.
    light = np.array([-0.55, 0.45, 0.7]) / np.linalg.norm([-0.55, 0.45, 0.7])
    lit = c * (0.35 + 1.5 * np.clip((nrm * light).sum(-1), 0, 1))[..., None]
    s = encode(lit[::2, ::2] * 1.5)
    save(f'{name}.png', np.tile(s, (2, 2, 1))[:768, :768], folder=os.path.join(ROOT, 'blender', 'previews', 'surfaces'))
