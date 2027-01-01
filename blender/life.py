"""Dogs, goats, sheep and yaks, in clay (see sculpt.py). Each at two levels of detail.

Coats marked as paint take a colour of their own in the game. The second coordinates say which limb a corner
belongs to, and how far it goes along: 1-4 legs, 5 head and neck.
"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from folk import *
from sculpt import _v

reset()
Kit.paged = True
COAT[:] = [0xb9a48c, 0x9a3028]
obs = []


def done(k, lim, few=900, **kw):
    o = k.build(**{**dict(ao=0.45, ao_dist=0.3, smooth_angle=180), **kw})
    budget(o.name, [o], lim)
    obs.extend([o, far(o, o.name + '_far', few)])
    budget(obs[-1].name, obs[-1:], few)


# ---------------------------------------------------------------- animals
def quad(c, H, zs, w, col, thin=1.0, paint=True, neck=((0, 0.80, 0.34), (0, 0.98, 0.50)), head=0.1, belly=0.0, rough=0.95, tuck=0.04, hump=0.0, leg=0.046, sock=None, deep=0.17, throat=0.09):
    """The trunk, legs and neck of anything on four feet. H is the height of its back; zs stretches it; w its girth."""
    P = lambda x, y, z: (x * H * w, y * H, z * H * zs)
    q = dict(rough=rough, paint=paint)
    k = 0.10 * H
    c.ball(P(0, 0.795, -0.34), (0.125 * H * w, 0.15 * H, 0.17 * H), col, k=k, **q)
    c.ball(P(0, 0.745 - belly * 0.5 + tuck, -0.10), (0.140 * H * w + belly * H * 0.4, (0.155 + belly) * H, 0.24 * H * zs), col, k=k, **q)
    c.ball(P(0, 0.715, 0.20), (0.135 * H * w, (deep + 0.02) * H, 0.20 * H), col, k=k, **q)
    c.ball(P(0, 0.84 + hump * 0.5, 0.22), (0.085 * H * w, (0.12 + hump) * H, 0.17 * H), col, k=k, **q)
    for s in (-1, 1):
        f = 1 if s > 0 else 2
        b = 3 if s > 0 else 4
        so = col if sock is None else sock
        t = leg * H * thin
        fore = [P(s * 0.075, 0.72, 0.26), P(s * 0.088, 0.50, 0.22), P(s * 0.082, 0.275, 0.255), P(s * 0.082, 0.085, 0.240), P(s * 0.082, 0.035, 0.275)]
        hind = [P(s * 0.075, 0.76, -0.33), P(s * 0.098, 0.53, -0.245), P(s * 0.085, 0.325, -0.405), P(s * 0.085, 0.085, -0.375), P(s * 0.085, 0.035, -0.340)]
        for pts, rr, n in ((fore, (1.9, 1.35, 0.78, 0.62, 0.72), f), (hind, (2.6, 1.7, 0.82, 0.62, 0.72), b)):
            for i in range(4):
                c.limb(pts[i], pts[i + 1], rr[i] * t, rr[i + 1] * t, col if i < 2 else so, k=0.035 * H, page=(n, 1), rough=rough, paint=paint if i < 2 or sock is None else False)
    a, b = (P(0, 0, 0)[0], neck[0][1] * H, neck[0][2] * H * zs), (0, neck[1][1] * H, neck[1][2] * H * zs)
    c.limb(a, b, throat * 1.45 * H, throat * H, col, k=k, flat=1.25, page=(5, 0.5), **q)
    return a, b


def limbs(c, a, b, H):
    """Corner by corner: which leg, or how far along the neck."""
    a, b = _v(a), _v(b)

    def page(p):
        out = []
        for i, v in zip(c.owner(p), p):
            n, w = c.parts[i]['page']
            if n == 5:
                t = np.dot(v - a, b - a) / np.dot(b - a, b - a)
                w = float(np.clip(t * 1.1, 0, 1))
            out.append((n, w))
        return out
    return page


def fur(c, along=(70, 16, 70), deep=0.008, seed=1.0, fade=None):
    c.bump(lambda p: (ridges(p * _v(along) + seed) - 0.42) * deep * (fade(p) if fade else 1))


def mottle(along, seed=1.0, lo=0.66, hi=0.62):
    return lambda p, n, col, who: col * (lo + hi * ridges(p * _v(along) + seed))[:, None]


def strands(k, pts, drop, wide, col, rnd, paint=True, lean=0.0, page=(0, 0), out=0.25, rows=1):
    """Locks of long hair hanging from a line of points, each with the way it faces."""
    for p, n in pts:
        p, n = Vector(p), Vector(n).normalized()
        for r_ in range(rows):
            L = drop * rnd.uniform(0.65, 1.2)
            side = Vector((0, 1, 0)).cross(n).normalized() * wide * rnd.uniform(0.6, 1.3)
            o = p + Vector((0, rnd.uniform(-0.03, 0.03), 0)) + n * 0.004 * r_
            mid = o + Vector((0, -L * 0.55, 0)) + n * L * out * rnd.uniform(0.3, 0.8) + Vector((0, 0, lean * L))
            tip = o + Vector((0, -L, 0)) + n * L * out * rnd.uniform(0.0, 0.7) + Vector((0, 0, lean * L * 1.6 + rnd.uniform(-0.1, 0.1) * L))
            up_ = (n + Vector((0, 0.5, 0))).normalized()
            t = rnd.uniform(0.55, 1.15)
            rgb = hexlin(col) if isinstance(col, int) else col
            a, b = tuple(v * t for v in rgb), tuple(v * t * 0.62 for v in rgb)
            k.add([o - side, o + side, mid + side * 0.8, mid - side * 0.8, tip], [[0, 1, 2, 3], [3, 2, 4]], col, cols=[b, b, a, a, a], rough=0.95, paint=paint, page=page, normals=[up_] * 5)


def eyes(k, at, x, r, page=(5, 1), slit=False):
    for s in (-1, 1):
        k.ball((at[0] + s * x, at[1], at[2]), r, 0x120b07 if not slit else 0x8a6a2c, 9, 6, rough=0.05, page=page)
        if slit:
            k.box((r * 0.5, r * 0.55, r * 1.5), (at[0] + s * (x + r * 0.78), at[1], at[2]), 0x080605, rough=0.05, page=page)


def hoof(k, H, zs, w, col=0x1a1512):
    for s in (-1, 1):
        for z, n in ((0.262, 1), (-0.352, 3)):
            n = n if s > 0 else n + 1
            for t in (-1, 1):
                k.cyl((s * 0.0835 * H * w + t * 0.016 * H, 0.030 * H, z * H * zs), (0, 1, -0.25), 0.024 * H, 0.066 * H, col, 7, r2=0.018 * H, rough=0.6, page=(n, 1))


def yak():
    k = Kit('yak')
    H, zs, w = 1.24, 1.12, 1.5
    c = Clay(0.026)
    W = 0xffffff
    a, b = quad(c, H, zs, w, W, hump=0.10, belly=0.07, leg=0.062, neck=((0, 0.78, 0.36), (0, 0.72, 0.60)), throat=0.115, sock=0x2a211c)
    o = dict(page=(5, 1), paint=True, rough=0.95)
    hx = (0, 0.74 * H, 0.66 * H * zs)
    c.ball(hx, (0.125, 0.135, 0.15), W, k=0.08, x=35, **o)
    c.limb(hx, (0, hx[1] - 0.24, hx[2] + 0.20), 0.105, 0.072, W, k=0.06, **o)
    c.ball((0, hx[1] - 0.275, hx[2] + 0.235), (0.080, 0.062, 0.062), 0x8d8279, k=0.03, page=(5, 1), rough=0.7)
    for s in (-1, 1):
        c.ball((s * 0.215, hx[1] - 0.015, hx[2] - 0.055), (0.095, 0.045, 0.026), W, k=0.02, z=s * -24, y=s * 20, **o)
    fur(c, (20, 5, 20), 0.045, 2.0)
    fur(c, (62, 12, 62), 0.014, 5.0)
    c.lay(k, 4200, mottle((40, 9, 40), 5, 0.5, 0.9), limbs(c, a, b, H))
    eyes(k, (0, hx[1] - 0.06, hx[2] + 0.105), 0.094, 0.017)
    for s in (-1, 1):
        k.ball((s * 0.030, hx[1] - 0.268, hx[2] + 0.293), (0.016, 0.012, 0.008), 0x140e0b, 7, 5, rough=0.4, page=(5, 1))
        q = [(s * 0.075, hx[1] + 0.085, hx[2] - 0.05), (s * 0.24, hx[1] + 0.10, hx[2] - 0.055), (s * 0.36, hx[1] + 0.24, hx[2] + 0.00), (s * 0.33, hx[1] + 0.43, hx[2] + 0.02)]
        k.tube(q, [0.040, 0.034, 0.024, 0.005], 0x4a4138, 9, smooth=4, rough=0.42, page=(5, 1), tone=lambda t: mixc(hexlin(0x6b6052), hexlin(0x1d1814), t))
        k.tube([(s * 0.15, hx[1] - 0.06, hx[2] - 0.06), (s * 0.155, hx[1] - 0.22, hx[2] - 0.05)], [0.014, 0.034], 0xa3202a, 6, rough=0.95, page=(5, 1))
    hoof(k, H, zs, w)
    # The skirt of hair that sweeps the ground, a beard under the throat, the bush of a tail.
    rnd = random.Random(8)
    line = []
    for i in range(118):
        t = i / 117
        z = (-0.46 + 0.98 * t) * H * zs * 0.92
        for s in (-1, 1):
            line.append(((s * 0.255 * (0.72 + 0.5 * math.sin(math.pi * min(1, max(0, t * 0.9 + 0.08)))), 0.66 * H, z), (s, 0, (t - 0.5) * 0.7)))
    for y, d in ((0.72, 0.34), (0.62, 0.42), (0.52, 0.40)):
        strands(k, [((p[0] * (1.05 if y > 0.6 else 0.96), y * H, p[2]), n) for p, n in line], d, 0.0135, W, rnd, out=0.14, lean=-0.05)
    strands(k, [((rnd.uniform(-0.09, 0.09), 0.66 * H - 0.1 * i / 44, (0.40 + 0.2 * i / 44) * H * zs), (rnd.uniform(-1, 1), 0, 1)) for i in range(44)], 0.26, 0.013, W, rnd, page=(5, 0.5))
    strands(k, [((rnd.uniform(-0.05, 0.05), 0.90 * H - 0.5 * i / 60, -0.50 * H * zs - 0.02), (rnd.uniform(-1, 1), 0, -1)) for i in range(60)], 0.40, 0.015, W, rnd, out=0.12)
    strands(k, [((rnd.uniform(-0.10, 0.10), hx[1] + 0.12, hx[2] + 0.02), (rnd.uniform(-0.8, 0.8), 0.2, 1)) for i in range(34)], 0.17, 0.009, W, rnd, page=(5, 1), out=0.3)
    # It carries tents over the pass: a wool saddle cloth, a girth and a crupper.
    m = Clay(0.024)
    m.limb((0, 0.86 * H, -0.20 * H), (0, 0.84 * H, 0.12 * H), 0.235, 0.235, 0x7d1f22, k=0.05, flat=0.9, rough=0.95)
    m.box((0, 0.44 * H, 0), (2, 0.56 * H, 2), 0.02, 0, k=0.03, carve=True)
    m.folds((9, 9, 4), 0.02, None, 3)

    def stripes(p, n, col, who):
        t = np.abs(((p[:, 2] + 0.5) * 7) % 1 - 0.5)
        out = np.where((t < 0.10)[:, None], np.array(hexlin(0xb98a2a)), np.where((t > 0.42)[:, None], np.array(hexlin(0x23405c)), col))
        return out * (0.7 + 0.5 * vnoise(p * 16))[:, None]
    m.lay(k, 620, stripes)
    done(k, 10000, 1900)


def dog():
    k = Kit('dog')
    H, zs, w = 0.50, 1.18, 0.92
    c = Clay(0.011)
    W = 0xffffff
    a, b = quad(c, H, zs, w, W, leg=0.042, neck=((0, 0.84, 0.33), (0, 1.10, 0.50)), throat=0.085, tuck=0.055, deep=0.18)
    o = dict(page=(5, 1), rough=0.9)
    h = Vector((0, 1.18 * H, 0.545 * H * zs))
    P = lambda x, y, z: (x, h.y + y, h.z + z)
    c.ball(P(0, 0, 0), (0.050, 0.046, 0.062), W, k=0.03, paint=True, **o)
    c.limb(P(0, -0.014, 0.045), P(0, -0.029, 0.118), 0.030, 0.019, W, k=0.024, paint=True, **o)
    c.limb(P(0, -0.036, 0.04), P(0, -0.044, 0.105), 0.020, 0.012, 0xd8c6a8, k=0.014, **o)
    c.ball(P(0, -0.019, 0.134), (0.0125, 0.0105, 0.009), 0x0c0a09, k=0.004, page=(5, 1), rough=0.3)
    for s in (-1, 1):
        c.limb(P(s * 0.033, 0.030, -0.012), P(s * 0.050, 0.086, -0.004), 0.021, 0.006, W, k=0.012, flat=0.42, across=(1, 0, 0), paint=True, **o)
        c.ball(P(s * 0.041, 0.056, 0.006), (0.010, 0.022, 0.006), W, k=0.006, z=s * -16, carve=True)
    # The tail that curls over the back.
    t = [(0, 0.86 * H, -0.50 * H * zs), (0.004, 1.02 * H, -0.60 * H * zs), (0.012, 1.16 * H, -0.52 * H * zs), (0.03, 1.12 * H, -0.40 * H * zs)]
    c.chain(t, [0.017, 0.019, 0.016, 0.008], W, k=0.02, paint=True, rough=0.95)
    fur(c, (120, 30, 60), 0.0035, 1)

    def coat(p, n, col, who):
        # Pale below and on the feet, dark along the back, and a dark muzzle.
        under = np.clip((0.66 * H - p[:, 1]) / (0.16 * H), 0, 1) * (p[:, 1] > 0.5 * H) * np.clip(-n[:, 1] * 1.5 + 0.2, 0, 1)
        feet = np.clip((0.14 * H - p[:, 1]) / (0.06 * H), 0, 1)
        col = col + (np.array(hexlin(0xfff2dc)) * 1.25 - col) * np.maximum(under, feet)[:, None] * 0.8
        back = np.clip(n[:, 1], 0, 1) ** 2 * (p[:, 1] > 0.8 * H)
        muzzle = np.clip((p[:, 2] - h.z - 0.075) / 0.04, 0, 1) * (p[:, 1] > h.y - 0.1)
        return col * (1 - 0.34 * back - 0.55 * muzzle)[:, None] * (0.80 + 0.34 * ridges(p * _v((110, 24, 50))))[:, None]
    c.lay(k, 3600, coat, limbs(c, a, b, H))
    eyes(k, P(0, 0.008, 0.046), 0.0295, 0.0078)
    done(k, 4200, 800)


def goat(name, wool):
    k = Kit(name)
    H, zs, w = 0.60, 1.22, (1.22 if wool else 1.0)
    c = Clay(0.014)
    W = 0xffffff
    a, b = quad(c, H, zs, w, W, leg=0.036, belly=0.05, sock=0x2a211c if wool else None, neck=((0, 0.84, 0.32), (0, 1.10, 0.47)), throat=0.088 if wool else 0.072, deep=0.17)
    o = dict(page=(5, 1), rough=0.92)
    h = Vector((0, 1.17 * H, 0.50 * H * zs))
    P = lambda x, y, z: (x, h.y + y, h.z + z)
    face, pf = (0x2b221d, False) if wool else (W, True)
    c.ball(P(0, 0, 0), (0.046, 0.052, 0.060), face, k=0.03, x=20, paint=pf, **o)
    c.limb(P(0, -0.012, 0.03), P(0, -0.085, 0.112), 0.042, 0.025, face, k=0.03, paint=pf, **o)
    c.ball(P(0, -0.096, 0.122), (0.026, 0.020, 0.018), 0x3b2d27 if not wool else 0x1c1512, k=0.012, page=(5, 1), rough=0.6)
    for s in (-1, 1):
        # Long ears that hang.
        c.limb(P(s * 0.044, 0.012, -0.018), P(s * 0.098, -0.042 if not wool else -0.012, -0.004), 0.014, 0.019, face, k=0.012, flat=0.35, across=(0, 1, 0), paint=pf, **o)
        c.limb(P(s * 0.098, -0.042 if not wool else -0.012, -0.004), P(s * 0.112, -0.088 if not wool else -0.03, 0.006), 0.019, 0.008, face, k=0.01, flat=0.35, across=(0, 1, 0), paint=pf, **o)
    if wool:
        c.ball((0, 0.80 * H, 0), (0.155, 0.135, 0.36), W, k=0.06, paint=True, rough=0.97)
        c.ball(P(0, 0.045, -0.025), (0.050, 0.035, 0.045), W, k=0.02, paint=True, page=(5, 1), rough=0.97)
        body = lambda p: np.clip((p[:, 1] - 0.50 * H) / (0.10 * H), 0, 1) * np.clip((h.z + 0.01 - p[:, 2]) / 0.05, 0, 1)
        c.bump(lambda p: (1 - np.abs(vnoise(p * 26) * 2 - 1)) * 0.026 * body(p))
        fur(c, (75, 60, 75), 0.012, 3, body)
        tint = lambda p, n, col, who: col * (0.50 + 0.62 * (1 - np.abs(vnoise(p * 26) * 2 - 1)) * np.where(body(p) > 0.5, 1, 0.9) + 0.14 * vnoise(p * 90))[:, None] * (1 - 0.20 * np.clip((0.66 * H - p[:, 1]) / (0.2 * H), 0, 1))[:, None]
    else:
        fur(c, (75, 15, 75), 0.011, 2)
        pat = lambda p, n, col, who: col * (0.62 + 0.62 * ridges(p * _v((75, 15, 75)) + 2))[:, None] * np.where(vnoise(p * 7 + 3) > 0.60, 0.42, 1.0)[:, None]
        tint = pat
    c.lay(k, 3900, tint, limbs(c, a, b, H))
    eyes(k, P(0, -0.004, 0.030), 0.040, 0.0078, slit=True)
    hoof(k, H, zs, w)
    rnd = random.Random(3)
    if not wool:
        for s in (-1, 1):
            k.tube([P(s * 0.020, 0.045, -0.004), P(s * 0.036, 0.125, -0.030), P(s * 0.066, 0.175, -0.095), P(s * 0.098, 0.165, -0.165)], [0.0145, 0.0125, 0.0090, 0.0025], 0x5d5247, 8, smooth=4, rough=0.6, page=(5, 1), tone=lambda t: mixc(hexlin(0x6e6355), hexlin(0x2c251f), (t * 9) % 1 * 0.5 + 0.3 * t))
        # Long hair along the flanks, and the beard.
        line = [((s * (0.085 + 0.055 * math.sin(math.pi * i / 47)), 0.64 * H, (-0.44 + 0.80 * i / 47) * H * zs), (s, 0, 0)) for i in range(48) for s in (-1, 1)]
        strands(k, line, 0.11, 0.0065, W, rnd, rows=2, out=0.18)
        strands(k, [(P(rnd.uniform(-0.012, 0.012), -0.085, 0.085), (rnd.uniform(-1, 1), 0, 1)) for _ in range(7)], 0.095, 0.008, W, rnd, page=(5, 1), out=0.1)
    strands(k, [((rnd.uniform(-0.012, 0.012), 0.86 * H, -0.52 * H * zs), (rnd.uniform(-1, 1), 0, -1)) for _ in range(8)], 0.085 if not wool else 0.14, 0.015, W, rnd, out=0.5)
    done(k, 6200, 1100)


yak()
dog()
goat('goat', False)
goat('sheep', True)

if '--no-pictures' not in sys.argv:
    names = [o.name for o in obs if not o.name.endswith('_far')]
    for tag in ('', '_far'):
        for i, n in enumerate(names):
            o = bpy.data.objects[n + tag]
            o.rotation_euler = (0, 0, math.radians(-55))
            o.location = (i * 1.55, 0, 0)
        preview(f'life{tag}.png', [bpy.data.objects[n + tag] for n in names], az=0, el=7, size=(1700, 740), lens=80)
    for o in obs:
        o.rotation_euler = (0, 0, 0)
        o.location = (0, 0, 0)
export('life.glb', obs, quant=13)
