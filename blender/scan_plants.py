"""Trees, grass and scrub from scanned plants (CC0, listed in CREDITS.md).

The scans have up to seven million triangles each. Nothing that size can be drawn, so every branch is photographed:
the crown is split into a few hundred sprays, two dozen of them are photographed, and each is set back as two crossed
cards at the angle the real branch grows. The whole tree is photographed from eight sides for the distance.

  <tree>.glb              <tree>_LOD0 (trunk and sprays), _LOD1 (thinner trunk), _LOD2 (one card, eight views)
  fir_c / pine_c          the sprays: 24 from above (512 x 256), then 16 from the side (512 x 128)
  far_c / far_n           eight views of each tree, one row each
  verge_c                 grass, ferns and scrub, 4 x 4 pictures
  oak, gum                the same for the broadleaved trees of the south, with far2_c / far2_n and verge2_c

   blender/run.sh scan_plants -- fir pine verge oak gum gum2 verge2
"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scankit import *
from helpers import export

want = [a for a in sys.argv[sys.argv.index('--') + 1:]] if '--' in sys.argv else ['fir', 'fir2', 'pine', 'verge', 'oak', 'gum', 'gum2', 'verge2']
rng = np.random.default_rng(4)
UP = np.array([0.0, 1.0, 0.0])


# ---------------------------------------------------------------- reading a scan without opening it in Blender
def gltf(name):
    d = os.path.join(SCANS, 'mod', name)
    j = json.load(open(os.path.join(d, name + '.gltf')))
    raw = np.memmap(os.path.join(d, j['buffers'][0]['uri']), np.uint8, 'r')

    def get(i):
        a = j['accessors'][i]
        v = j['bufferViews'][a['bufferView']]
        t = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}[a['componentType']]
        k = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
        at = v.get('byteOffset', 0) + a.get('byteOffset', 0)
        out = np.frombuffer(raw[at:at + a['count'] * k * np.dtype(t).itemsize], t)
        return out.reshape(-1, k) if k > 1 else out

    def part(p):
        a = p['attributes']
        v = get(a['POSITION'])
        return dict(mat=j['materials'][p['material']]['name'], f=get(p['indices']).reshape(-1, 3).astype(np.int64), v=v, n=get(a['NORMAL']),
                    t=get(a['TEXCOORD_0']) if 'TEXCOORD_0' in a else np.zeros((len(v), 2), np.float32))

    return {n['name']: [part(p) for p in j['meshes'][n['mesh']]['primitives']] for n in j['nodes'] if 'mesh' in n}


def paint(src, mat, dry=0.0):
    """Colour (linear) and cut-out of one material, row 0 at the top as glTF has it."""
    d = os.path.join(SCANS, 'mod', src, 'textures')
    fs = os.listdir(d)
    pick = lambda s: next((os.path.join(d, f) for f in fs if f.startswith(s)), None)
    # Some scans call their files by other names than their materials.
    a = pick(f'{mat}_alpha') or (pick(f'{src}_alpha') if mat.endswith('leaves') else None)
    c = decode(read(pick(f'{mat}_diff') or pick(f'{src}_bark_diff') or pick(f"{mat.replace('branches', 'branch')}_diff") or pick(f'{src}_diff')).astype(np.float32))[::-1]
    if dry and pick(f'{mat}_dry'):
        c = c * (1 - dry) + decode(read(pick(f'{mat}_dry')).astype(np.float32))[::-1] * dry
    return c, (read(a)[::-1, :, 0] if a else None)


class Cloud:
    """Triangles with everything needed to photograph them."""

    def __init__(self, prims, src):
        v, n, t, m = [], [], [], []
        self.pics = []
        for i, p in enumerate(prims):
            f = p['f']
            v.append(p['v'][f].astype(np.float32))
            n.append(p['n'][f].mean(1).astype(np.float32))
            t.append(p['t'][f].astype(np.float32))
            m.append(np.full(len(f), i, np.uint8))
            self.pics.append(paint(src, p['mat'], p.get('dry', 0)))
        self.v, self.n, self.t, self.m = (np.concatenate(a) for a in (v, n, t, m))
        self.mid = self.v.mean(1)
        self.area = np.linalg.norm(np.cross(self.v[:, 1] - self.v[:, 0], self.v[:, 2] - self.v[:, 0]), axis=1) / 2

    def shoot(self, right, up, centre, wide, tall, w, h, which=None, ss=3, shade=None, crown=None, soft=0.45, bend=UP * 0.5, dense=1.6, most=400):
        """Looks along right x up from its positive side. Returns colour, normal (game axes), cover; row 0 at the bottom."""
        k = np.arange(len(self.v)) if which is None else which
        W, H = w * ss, h * ss
        toward = np.cross(right, up)
        px = self.area[k] * (W / wide) * (H / tall)
        times = np.clip(np.ceil(px * dense + rng.random(len(k))), 1, most).astype(np.int64)
        k = np.repeat(k, times)
        depth, ident = np.full(W * H, -1e9, np.float32), np.full((W * H, 6), 0, np.float32)
        nor = np.zeros((W * H, 3), np.float32)
        for a in range(0, len(k), 6_000_000):
            q = k[a:a + 6_000_000]
            r = rng.random((len(q), 2), np.float32)
            flip = r.sum(1) > 1
            r[flip] = 1 - r[flip]
            b = np.stack([1 - r.sum(1), r[:, 0], r[:, 1]], 1)[..., None]
            p = (self.v[q] * b).sum(1) - centre
            x, y, z = p @ right, p @ up, p @ toward
            ix, iy = np.floor((x / wide + 0.5) * W).astype(np.int64), np.floor((y / tall + 0.5) * H).astype(np.int64)
            uv = (self.t[q] * b).sum(1) % 1
            c = np.zeros((len(q), 3), np.float32)
            ok = (ix >= 0) & (ix < W) & (iy >= 0) & (iy < H)
            for i, (pic, cut) in enumerate(self.pics):
                at = self.m[q] == i
                if not at.any():
                    continue
                s = pic.shape[0]
                u, vv = (uv[at, 0] * (s - 1)).astype(np.int64), (uv[at, 1] * (s - 1)).astype(np.int64)
                c[at] = pic[vv, u]
                if cut is not None:
                    s2 = cut.shape[0]
                    ok[at] &= cut[(uv[at, 1] * (s2 - 1)).astype(np.int64), (uv[at, 0] * (s2 - 1)).astype(np.int64)] > 0.45
            keep = np.where(ok)[0]
            keep = keep[np.argsort(z[keep], kind='stable')]
            cell = iy[keep] * W + ix[keep]
            # The last to be written is the nearest.
            top = np.full(W * H, -1, np.int64)
            top[cell] = keep
            hit = np.where(top >= 0)[0]
            hit = hit[z[top[hit]] > depth[hit]]
            t = top[hit]
            depth[hit] = z[t]
            n = self.n[q[t]].copy()
            n[(n @ toward) < 0] *= -1
            world = p[t] + centre
            if crown is not None:
                out_ = crown(world)
                n = n * (1 - soft) + out_ * soft
            n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-6)
            s = shade(world) if shade is not None else 1.0
            ident[hit, :3] = c[t] * np.asarray(s)[..., None] if shade is not None else c[t]
            ident[hit, 3] = 1
            nor[hit] = n
        img = ident[:, :4].reshape(H, W, 4)
        nor = nor.reshape(H, W, 3)
        # Shrink, counting only what was hit.
        sq = lambda a: a.reshape(h, ss, w, ss, -1).sum((1, 3))
        cov = sq(img[..., 3:])
        c = sq(img[..., :3]) / np.maximum(cov, 1)
        n = sq(nor)
        n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-6)
        return c, n, cov[..., 0] / ss ** 2


def fill(a, cover, steps=9):
    """Runs the colour of leaves out into the gaps, so nothing dark bleeds in when the picture shrinks."""
    out = a * (cover > 0.02)[..., None]
    w = (cover > 0.02).astype(np.float64)
    done, whole = out.copy(), w.copy()
    for s in [2 ** i for i in range(steps)]:
        bl = lambda q: blur(q, s)
        ww = np.maximum(bl(w), 0)
        cc = np.stack([bl(out[..., i]) for i in range(3)], -1) / np.maximum(ww, 1e-4)[..., None]
        need = (whole < 0.5) & (ww > 0.01)
        done[need] = cc[need]
        whole[need] = 1
    done[whole < 0.5] = out.sum((0, 1)) / max(w.sum(), 1)
    return done


# ---------------------------------------------------------------- light inside a crown
def openness(cloud, twig, cell=0.3):
    """How much of the sky each part of the crown sees, on a grid. Returns a lookup by position."""
    lo, hi = cloud.v.reshape(-1, 3).min(0) - 1, cloud.v.reshape(-1, 3).max(0) + 1
    size = np.ceil((hi - lo) / cell).astype(int)
    q = ((cloud.mid[twig] - lo) / cell).astype(int)
    rho = np.zeros(size)
    np.add.at(rho, tuple(q.T), cloud.area[twig])
    rho = rho / cell ** 2
    see, total = np.zeros(size), 0
    for d in [(0, 1, 0), (1, 1, 0), (-1, 1, 0), (0, 1, 1), (0, 1, -1), (1, 0, 0), (-1, 0, 0), (0, 0, 1), (0, 0, -1), (1, 1, 1), (-1, 1, 1), (1, 1, -1), (-1, 1, -1)]:
        L = math.sqrt(sum(a * a for a in d))
        T = np.ones(size)
        drop = np.exp(-rho * 0.5 * L)
        for _ in range(int(max(size) / 1.2)):
            T = np.roll(T * drop, [-a for a in d], (0, 1, 2))
            for ax, a in enumerate(d):
                if a:
                    s = [slice(None)] * 3
                    s[ax] = -1 if a > 0 else 0
                    T[tuple(s)] = 1
        w = 1.0 + 0.8 * d[1] / L
        see += T * w
        total += w
    see /= total

    def look(p):
        g = (p - lo) / cell - 0.5
        i = np.clip(np.floor(g).astype(int), 0, size - 2)
        f = np.clip(g - i, 0, 1)
        out = 0
        for a in (0, 1):
            for b in (0, 1):
                for c in (0, 1):
                    out = out + see[i[:, 0] + a, i[:, 1] + b, i[:, 2] + c] * np.where(a, f[:, 0], 1 - f[:, 0]) * np.where(b, f[:, 1], 1 - f[:, 1]) * np.where(c, f[:, 2], 1 - f[:, 2])
        return 0.22 + 0.78 * np.clip(out * 1.5, 0, 1)
    return look


# ---------------------------------------------------------------- meshes
def bmake(name, v, f, t, n, c):
    me = bpy.data.meshes.new(name)
    v = np.asarray(v, float)
    me.from_pydata([(p[0], -p[2], p[1]) for p in v], [], [list(map(int, q)) for q in f])
    uv = me.uv_layers.new(name='UVMap')
    li = np.empty(len(me.loops), np.int32)
    me.loops.foreach_get('vertex_index', li)
    # The exporter turns v over; the game reads rows from the top.
    t = np.array(t, np.float32)
    uv.data.foreach_set('uv', np.stack([t[:, 0], 1 - t[:, 1]], 1)[li].ravel())
    col = me.color_attributes.new(name='Col', type='FLOAT_COLOR', domain='POINT')
    col.data.foreach_set('color', np.concatenate([np.array(c), np.ones((len(c), 1))], 1).astype(np.float32).ravel())
    me.color_attributes.active_color = col
    for p in me.polygons:
        p.use_smooth = True
    me.normals_split_custom_set_from_vertices([(q[0], -q[2], q[1]) for q in np.array(n, float)])
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def thin(prim, count):
    """The scanned trunk with far fewer triangles. Bark is marked by u >= 2; v * 20 is metres up it."""
    me = bpy.data.meshes.new('t')
    me.from_pydata(prim['v'].tolist(), [], prim['f'].tolist())
    ob = bpy.data.objects.new('t', me)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.remove_doubles(threshold=0.002)
    bpy.ops.object.mode_set(mode='OBJECT')
    d = ob.modifiers.new('d', 'DECIMATE')
    d.ratio = min(1, count / max(1, len(me.polygons)))
    bpy.ops.object.modifier_apply(modifier='d')
    v = np.array([p.co for p in me.vertices])
    f = np.array([list(p.vertices) for p in me.polygons if len(p.vertices) == 3])
    n = np.array([p.normal for p in me.vertices])
    bpy.data.objects.remove(ob)
    return v, f, n


def stout(prim, reach):
    """Only the pieces of wood long enough to be boughs. Loose twigs cannot be simplified, and are on the leaf pictures anyway."""
    f = prim['f']
    at = np.unique((prim['v'] / 0.002).round().astype(np.int64), axis=0, return_inverse=True)[1].reshape(-1)
    g = at[f]
    tag = np.arange(at.max() + 1)
    while True:
        low = tag[g].min(1)
        new = tag.copy()
        for i in range(3):
            np.minimum.at(new, g[:, i], low)
            np.minimum.at(new, tag[g[:, i]], low)
        new = new[new]
        if (new == tag).all():
            break
        tag = new
    piece = tag[at]
    lo, hi = np.full((len(tag), 3), 1e9), np.full((len(tag), 3), -1e9)
    np.minimum.at(lo, piece, prim['v'])
    np.maximum.at(hi, piece, prim['v'])
    keep = np.linalg.norm(hi - lo, axis=1)[piece[f[:, 0]]] > reach
    return dict(prim, f=f[keep])


def trunk(prims, count, H):
    parts = [thin(p, max(40, int(count * s))) for p, s in prims]
    V, F, T, N, C = [], [], [], [], []
    for v, f, n in parts:
        base = len(V)
        # Wrapped by angle about its own axis; the seam gets its own corners.
        axis = np.stack([np.interp(v[:, 1], np.linspace(0, H, 12), [np.median(v[(v[:, 1] > y - 0.9) & (v[:, 1] < y + 0.9), a]) if ((v[:, 1] > y - 0.9) & (v[:, 1] < y + 0.9)).any() else 0 for y in np.linspace(0, H, 12)]) for a in (0, 2)], 1)
        ang = np.arctan2(v[:, 0] - axis[:, 0], v[:, 2] - axis[:, 1]) / TAU
        for tri in f:
            a = ang[tri].copy()
            a[a < a.max() - 0.5] += 1
            for i, q in enumerate(tri):
                V.append(v[q]); N.append(n[q]); T.append((2.5 + a[i], v[q][1] / 20)); C.append((0.8,) * 3)
            F.append([len(V) - 3, len(V) - 2, len(V) - 1])
    return V, F, T, N, C


def clumps(cloud, twig, count, H):
    """Splits the crown where its branches part: by height and way round, then settled by k-means."""
    p = cloud.mid[twig]
    some = p[rng.choice(len(p), min(len(p), 40000), p=cloud.area[twig] / cloud.area[twig].sum())]
    # Round the trunk counts for more than up it, so clumps are long and flat as boughs are.
    warp = np.array([1.0, 1.45, 1.0])
    s = some * warp
    c = s[rng.choice(len(s), count, replace=False)]
    s = s.astype(np.float32)

    def nearest(a, c):
        """Squared distances by matrix product: seven million triangles would not fit any other way."""
        return (-2 * (a @ c.T) + (c * c).sum(1)[None]).argmin(1)

    c = c.astype(np.float32)
    for _ in range(15):
        near = nearest(s, c)
        w = np.bincount(near, minlength=count)
        new = np.stack([np.bincount(near, weights=s[:, a], minlength=count) for a in range(3)], 1) / np.maximum(w, 1)[:, None]
        c = np.where(w[:, None] > 0, new, s[rng.integers(len(s), size=count)]).astype(np.float32)
    out = np.empty(len(p), np.int32)
    q = (p * warp).astype(np.float32)
    for a in range(0, len(p), 100000):
        out[a:a + 100000] = nearest(q[a:a + 100000], c)
    return out


def tree(kind, src, node, H, many, tint, sat, slim=1.0, cut=0.0):
    """One tree: photographs of its sprays, two levels of mesh dressed with them, and eight views for the far sheet."""
    prims = [p for p in gltf(src)[node]]
    top = max(p['v'][:, 1].max() for p in prims)
    k = H / (top - cut)
    for p in prims:
        # Some stand on a piece of the ground they were scanned with; that goes below ours.
        p['v'] = (p['v'] - np.array([0, cut, 0], np.float32)) * np.array([k * slim, k, k * slim], np.float32)
        base = p['v'][p['v'][:, 1] < H * 0.06]
        if 'trunk' in p['mat'] or p['mat'] == src:
            foot = np.median(base[:, [0, 2]], 0)
    for p in prims:
        p['v'] = p['v'] - np.array([foot[0], 0, foot[1]], np.float32)
    cloud = Cloud(prims, src)
    is_twig = np.array(['twig' in p['mat'] or p['mat'].endswith('leaves') for p in prims])
    twig = np.where(is_twig[cloud.m])[0]
    see = openness(cloud, twig)
    g = np.array([0.2126, 0.7152, 0.0722], np.float32)
    for i, (pic, cut) in enumerate(cloud.pics):
        if is_twig[i]:
            grey = (pic @ g)[..., None]
            cloud.pics[i] = ((grey + (pic - grey) * sat) * np.array(tint, np.float32), cut)
    import time
    t0 = time.time()
    print(f'KIT {kind}: {len(cloud.v)} triangles, {top:.1f} m made {H} m')

    def crown(p):
        """Out from the trunk and a little up."""
        o = np.stack([p[:, 0], np.zeros(len(p)), p[:, 2]], 1)
        o /= np.maximum(np.linalg.norm(o, axis=1, keepdims=True), 0.5)
        o = o + UP * 0.45
        return o / np.linalg.norm(o, axis=1, keepdims=True)

    # ---- far views, which only change with the scan
    kept = os.path.join(BAKED, f'far_{kind}.npy')
    W, Hh = 256, 512
    wide = H * 1.06 * SPREAD.get(kind, 0.5)
    print(f'KIT {kind}: crown reaches {np.percentile(np.hypot(cloud.mid[twig][:, 0], cloud.mid[twig][:, 2]), (50, 99, 99.9)).round(1)} m of {wide / 2:.1f}')
    fc, fn = np.zeros((Hh, W * 8, 4)), np.zeros((Hh, W * 8, 3))
    for i in range(0 if os.path.exists(kept) and 'far' not in want else 8):
        a = i / 8 * TAU
        toward = np.array([math.sin(a), 0, math.cos(a)])
        right = np.cross(UP, toward)
        c, n, al = cloud.shoot(right, UP, np.array([0, H * 0.53, 0]), wide, H * 1.06, W, Hh, ss=2, shade=see, crown=crown, soft=0.55)
        edge = np.minimum(np.arange(W), np.arange(W)[::-1])
        al = al * step(0, 3, edge)[None]
        fc[:, i * W:(i + 1) * W] = np.concatenate([encode(fill(c, al)), al[..., None]], -1)
        fn[:, i * W:(i + 1) * W] = fill(n, al) * 0.5 + 0.5
    if fc.any():
        np.save(kept, np.concatenate([fc, fn], -1).astype(np.float32))

    # ---- sprays: a few dozen are photographed, and every bough of the crown is dressed with whichever fits it
    def lie(q):
        """How one clump of twigs lies: middle, axes (out along the bough, across it, square to both), extent."""
        w = cloud.area[q]
        P = cloud.mid[q]
        mid = (P * w[:, None]).sum(0) / w.sum()
        e = np.linalg.eigh(np.cov((P - mid).T, aweights=w))[1]
        out_ = np.array([mid[0], 0, mid[2]])
        along = e[:, 2] * (1 if e[:, 2] @ (out_ + 1e-3) > 0 else -1)
        if mid[1] > H * 0.95:
            along = UP
        side = np.cross(UP if abs(along[1]) < 0.9 else np.array([0, 0, 1.0]), along)
        side /= np.linalg.norm(side)
        over = np.cross(along, side)
        over *= np.sign(over[1]) or 1
        side = np.cross(over, along)
        ax = np.stack([along, side, over], 1)
        r = (P - mid) @ ax
        lo, hi = np.percentile(r, 1.5, 0) - 0.04, np.percentile(r, 98.5, 0) + 0.04
        return mid, ax, lo, hi

    S, A, B, HALF = 2048, 512, 256, 128
    def groups(n):
        """The triangles of each clump."""
        w = clumps(cloud, twig, n, H)
        order = np.argsort(w, kind='stable')
        return np.split(twig[order], np.cumsum(np.bincount(w, minlength=n))[:-1])

    who = groups(many[0])
    if kind == SHEET[kind]:
        size = np.array([cloud.area[q].sum() for q in who])
        good = [i for i in np.argsort(-size)[4:many[0] // 2]]
        picked = [good[int(j)] for j in np.linspace(0, len(good) - 1, 24)]
        sheet = np.zeros((S, S, 4))
        ratio = []
        for n_, i in enumerate(picked):
            q = who[i]
            mid, ax, lo, hi = lie(q)
            c0 = mid + ax @ ((lo + hi) / 2)
            L, D, U = hi - lo
            for face in ((0, 1) if n_ < 16 else (0,)):
                across, wide_, tall_px = (ax[:, 1], D, B) if face == 0 else (ax[:, 2], U, HALF)
                # Under each layer of needles it is darker.
                own = lambda w_: 0.42 + 0.62 * np.clip(((w_ - c0) @ ax[:, 2]) / U + 0.5, 0, 1)
                c, _, al = cloud.shoot(ax[:, 0], across, c0, L, wide_, A, tall_px, q, ss=3, shade=own)
                m = np.minimum(np.minimum(np.arange(A) + 4, np.arange(A)[::-1])[None], np.minimum(np.arange(tall_px), np.arange(tall_px)[::-1])[:, None])
                al = np.clip(al * 1.15, 0, 1) * step(0, 4, m)
                x, y = (n_ % 4) * A, (n_ // 4) * B if face == 0 else 1536 + (n_ // 4) * HALF
                sheet[y:y + tall_px, x:x + A] = np.concatenate([encode(fill(c, al)), al[..., None]], -1)
            ratio.append(D / L)
        leave(f'{kind}_c', sheet, True, quality=220)
        np.save(os.path.join(BAKED, f'{kind}_ratio.npy'), np.array(ratio))
    print(f'KIT parts: {[(p["mat"], len(p["f"])) for p in prims]}')
    print(f'KIT sprays photographed after {time.time() - t0:.0f} s', flush=True)
    ratio = np.load(os.path.join(BAKED, f'{SHEET[kind]}_ratio.npy'))

    def dress(n, swell):
        mine = who if n == many[0] else groups(n)
        V, F, T, N, C = [], [], [], [], []
        for i in range(n):
            q = mine[i]
            if len(q) < 40:
                continue
            mid, ax, lo, hi = lie(q)
            mx = (lo + hi) / 2
            L, D, U = (hi - lo) * swell
            fits = np.argsort(np.abs(ratio - D / L) + rng.random(24) * 0.25)[0]
            for face in (0, 1):
                k = fits if face == 0 else rng.integers(16)
                roll = rng.normal() * 0.42 + (0 if face == 0 else math.pi / 2)
                across = ax[:, 1] * math.cos(roll) + ax[:, 2] * math.sin(roll)
                span = D if face == 0 else max(U, D * 0.34)
                x, y, tall_px = (k % 4) * A, (k // 4) * B if face == 0 else 1536 + (k // 4) * HALF, B if face == 0 else HALF
                turn = 1 if face else rng.choice((-1, 1))
                b = len(V)
                for j, g in ((-0.5, -0.5), (-0.5, 0.5), (0.5, 0.5), (0.5, -0.5)):
                    # Tips hang a little.
                    pt = mid + ax @ mx + ax[:, 0] * (L * j) + across * (span * g) - UP * (0.10 * L * (j + 0.5) ** 2)
                    V.append(pt)
                    T.append(((x + 1.5 + (A - 3) * (j + 0.5)) / S, (y + 1.5 + (tall_px - 3) * (g * turn + 0.5)) / S))
                    N.append(crown(pt[None])[0])
                    C.append((float(see(pt[None])[0]),) * 3)
                F.append([b, b + 1, b + 2, b + 3])
        return V, F, T, N, C

    # The live boughs are on the cards already; the bare lower ones are only seen close to.
    stems = [(p, 1.0) for p in prims if 'trunk' in p['mat'] or p['mat'] == src]
    bare = [(p, 0.6) for p in prims if 'dead' in p['mat']]
    limbs = [(p, 1.3) for p in prims if p['mat'].endswith('branches')]
    obs = []
    for l, n in enumerate((900, 160)):
        V, F, T, N, C = dress(many[l], (1.12, 1.18)[l])
        wood = stems + (bare if l == 0 else []) + limbs
        if kind in SOUTH:
            wood = [(stout(p, H * (0.12, 0.3)[l]), s) for p, s in wood]
            # Shared by surface, so that whichever part is the trunk stays round.
            wood = [(p, 2.2 * len(p['f']) / sum(len(o['f']) for o, _ in wood)) for p, s in wood if len(p['f'])]
        tv, tf, tt, tn, tc = trunk(wood, n, H)
        print(f'KIT {kind} wood: {[len(p["f"]) for p, _ in wood]} became {len(tf)}')
        b = len(V)
        obs.append(bmake(f'{kind}_LOD{l}', V + tv, F + [[q + b for q in f] for f in tf], T + tt, N + tn, C + tc))
        print(f'KIT {kind}_LOD{l}: {sum(len(p.vertices) - 2 for p in obs[-1].data.polygons)} triangles')
    return obs


ROWS = ['fir', 'fir2', 'pine']
SOUTH = ['oak', 'gum', 'gum2']
# Width of the distant picture, as a share of the tree's height.
SPREAD = dict(oak=0.95, gum=0.42, gum2=0.8)
# Both firs are from one scan, and share its pictures; so are both gums.
SHEET = dict(fir='fir', fir2='fir', pine='pine', oak='oak', gum='gum', gum2='gum')


def card(kind, row, H):
    w, tall = H * 1.06 * SPREAD.get(kind, 0.5) / 2, H * 1.06
    v0, v1 = 1 - (row + 1) / 4, 1 - row / 4
    return bmake(f'{kind}_LOD2', [(-w, 0, 0), (w, 0, 0), (w, tall, 0), (-w, tall, 0)], [[0, 1, 2, 3]], [(0, v0), (1 / 8, v0), (1 / 8, v1), (0, v1)], [UP] * 4, [(1, 1, 1)] * 4)


# ---------------------------------------------------------------- what grows beside the road
# Cell of the 4 x 4 sheet, counted from the top left as in foliage.py: scan, which of its plants, how many, how dry, colour
VERGE = [
    (6, 'shrub_04', None, 5, 0.0, (0.55, 0.72, 0.5)),
    (7, 'fern_02', 'fern_02_a', 1, 0.0, (0.95, 1, 0.95)),
    (8, 'grass_medium_01', ('large', 'mid', 'tall'), 5, 0.0, (1, 1, 1)),
    (9, 'grass_medium_02', None, 5, 0.0, (1, 1, 1)),
    (10, 'grass_medium_01', ('tall', 'large'), 6, 0.35, (1, 1, 1)),
    (11, 'grass_medium_01', ('tall', 'mid', 'large'), 6, 1.0, (1, 1, 1)),
    (12, 'dandelion_01', None, 3, 0.0, (1, 1, 1)),
    (13, 'weed_plant_02', None, 3, 0.0, (1, 1, 1)),
    (15, 'nettle_plant', None, 3, 0.0, (1, 1, 1)),
]


# The second sheet, for the south and for the cold desert.
VERGE2 = [
    (0, 'anthurium_botany_01', None, 3, 0.0, (0.95, 1.05, 0.9)),
    (1, 'calathea_orbifolia_01', None, 4, 0.0, (0.9, 1.05, 0.85)),
    (2, 'shrub_sorrel_01', ('shrub_sorrel_01_d', 'shrub_sorrel_01_a', 'shrub_sorrel_01_b', 'shrub_sorrel_01_e'), 5, 0.0, (1, 1, 1)),
    (3, 'periwinkle_plant', None, 5, 0.0, (1, 1, 1)),
    (4, 'nettle_plant', None, 5, 0.0, (0.9, 1, 0.9)),
    (5, 'shrub_02', None, 4, 0.0, (1, 1, 1)),
    (6, 'shrub_03', None, 4, 0.0, (1, 1, 1)),
    (7, 'searsia_lucida', ('searsia_lucida_c', 'searsia_lucida_d', 'searsia_lucida_e'), 3, 0.0, (1, 1, 1)),
    (8, 'wild_rooibos_bush', None, 4, 0.0, (1, 1, 1)),
    (9, 'othonna_cerarioides', ('othonna_cerarioides_c', 'othonna_cerarioides_d', 'othonna_cerarioides_e'), 3, 0.0, (1, 1, 1)),
    (10, 'pachira_aquatica_01', ('pachira_aquatica_01_leaves_a', 'pachira_aquatica_01_leaves_c'), 2, 0.0, (1, 1, 1)),
    (11, 'fern_02', None, 4, 0.0, (0.95, 1, 0.95)),
    (12, 'grass_medium_02', None, 7, 0.0, (1, 1, 1)),
    (13, 'flower_gazania', ('flower_gazania_e', 'flower_gazania_d', 'flower_gazania_f'), 5, 0.0, (1, 1, 1)),
    (14, 'searsia_lucida', ('searsia_lucida_e', 'searsia_lucida_f', 'searsia_lucida_g'), 5, 0.0, (0.75, 0.95, 0.7)),
    (15, 'grass_medium_01', ('tall', 'large'), 9, 0.15, (1, 1, 1)),
]


def verge(cells, name):
    S, A = 2048, 512
    sheet = np.zeros((S, S, 4))
    for cell, src, pick, count, dry, tint in cells:
        parts = gltf(src)
        names = [n for n in parts if pick is None or any(n.replace(src + '_', '').startswith(p.replace(src + '_', '')) for p in ([pick] if isinstance(pick, str) else pick))]
        prims = []
        for i in range(count):
            a = rng.random() * TAU
            cs, sn = math.cos(a), math.sin(a)
            for p in parts[names[i % len(names)]]:
                v = p['v'] - [np.median(p['v'][:, 0]), 0, np.median(p['v'][:, 2])]
                if 'leaves_' in names[i % len(names)]:
                    # Leaves without their stem would hang in the air.
                    v = v - [0, np.percentile(v[:, 1], 6), 0]
                high = v[:, 1].max()
                turn = np.array([[cs, 0, -sn], [0, 1, 0], [sn, 0, cs]], np.float32)
                off = np.array([(i - (count - 1) / 2) / max(count - 1, 1) * 0.55 * high, 0, 0], np.float32) if count > 1 else 0
                prims.append(dict(p, v=(v @ turn + off).astype(np.float32), n=p['n'] @ turn, dry=dry))
        cloud = Cloud(prims, src)
        lo, hi = np.percentile(cloud.v.reshape(-1, 3), 0.5, 0), np.percentile(cloud.v.reshape(-1, 3), 99.7, 0)
        side = max((hi[0] - lo[0]) * 0.96, hi[1]) * 1.03
        low = lambda p: 0.38 + 0.62 * np.clip(p[:, 1] / (hi[1] * 0.55), 0, 1)
        c, n, al = cloud.shoot(np.array([1.0, 0, 0]), UP, np.array([(lo[0] + hi[0]) / 2, side / 2 - 0.01 * side, 0]), side, side, A, A, ss=3, shade=low, dense=4 if len(cloud.v) < 200000 else 1.6, most=20000)
        m = np.minimum(np.arange(A), np.arange(A)[::-1])
        al = np.clip(al * 1.5, 0, 1) * step(0, 10, m)[None] * step(0, 4, np.arange(A)[::-1])[:, None]
        x, y = (cell % 4) * A, S - (cell // 4 + 1) * A
        c = fill(c, al) * np.array(tint)
        sheet[y:y + A, x:x + A] = np.concatenate([encode(c), al[..., None]], -1)
        print(f'KIT verge {cell}: {src}, {side:.2f} m, {al.mean():.2f} covered, mean {(c * al[..., None]).sum((0, 1)) / al.sum()}')
    leave(name, sheet, True, top=True, quality=200)


KINDS = dict(
    fir=('fir_tree_01', 'fir_tree_01_a_LOD0', 21.0, (330, 100), (0.80, 0.92, 0.98), 0.75),
    fir2=('fir_tree_01', 'fir_tree_01_b_LOD0', 16.0, (280, 90), (0.80, 0.92, 0.98), 0.75),
    pine=('pine_tree_01', 'pine_tree_01_a_LOD0', 18.0, (300, 90), (0.90, 1.0, 0.92), 0.85),
    # Stout and dense: the oaks, chestnuts and figs of wet hillsides.
    oak=('island_tree_01', 'island_tree_01_LOD0', 15.0, (300, 90), (1, 1, 1), 0.9, 1.0, 0.12),
    # A long bare stem with its crown at the top, drawn out for eucalyptus and silver oak.
    gum=('tree_small_02', 'tree_small_02_LOD0', 27.0, (260, 80), (1, 1, 1), 0.85, 0.52),
    gum2=('tree_small_02', 'tree_small_02_LOD0', 14.0, (260, 80), (1, 1, 1), 0.85, 0.95),
    # Feathery and flat-topped, as the shade trees in tea gardens are.
)
if __name__ == '__main__':
    reset()
    os.makedirs(BAKED, exist_ok=True)
    obs = []
    for kind in ROWS + SOUTH:
        if kind in want:
            made = tree(kind, *KINDS[kind])
            obs = made + [card(kind, (ROWS if kind in ROWS else SOUTH).index(kind), KINDS[kind][2])]
            export(f'{kind}.glb', obs, quant=13, uv=13)
    if 'verge' in want:
        verge(VERGE, 'verge_c')
    if 'verge2' in want:
        verge(VERGE2, 'verge2_c')
    for rows, name in ((ROWS, 'far'), (SOUTH, 'far2')):
        have = [k for k in rows if os.path.exists(os.path.join(BAKED, f'far_{k}.npy'))]
        if not have or not any(k in want for k in rows):
            continue
        sheet, nor = np.zeros((2048, 2048, 4)), np.full((2048, 2048, 3), 0.5)
        for k in have:
            a = np.load(os.path.join(BAKED, f'far_{k}.npy'))
            y = (3 - rows.index(k)) * 512
            sheet[y:y + 512], nor[y:y + 512] = a[..., :4], a[..., 4:]
        leave(f'{name}_c', sheet, True, quality=200)
        leave(f'{name}_n', halve(nor), False, rdo=2.5)
