"""People of the hills, in clay. One body, dressed and posed many ways: walking, at a wheel, on a saddle.

page = (limb, sway) tells the game what swings when they walk: 1 left leg, 2 right leg, 3 left arm, 4 right arm, 5 head.
"""
from sculpt import *
from sculpt import _v

SKINS_ = dict(wheat=0xa87148, tan=0x8f5c3a, brown=0x74472c, rosy=0xb47a55)
HAIR = 0x15100d


def up(a, b, t):
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))


def standing_pose(f=1.0, stoop=0.0, arms=None):
    """Joints for somebody on their feet, 1.68 m tall at f = 1. +x is their left."""
    j = dict(hip=(0.088 * f, 0.88 * f, 0), knee=(0.092 * f, 0.475 * f, 0.02), ankle=(0.088 * f, 0.085 * f, -0.02), pelvis=(0, 0.93 * f, 0), waist=(0, 1.06 * f, 0.005 + stoop * 0.3),
             chest=(0, 1.27 * f, 0.0 + stoop), neck=(0, 1.44 * f, -0.01 + stoop * 1.5), head=(0, 1.565 * f, 0.02 + stoop * 2.0), shoulder=(0.168 * f, 1.385 * f, -0.012 + stoop * 1.3))
    j['elbow'] = (0.222 * f, 1.10 * f, -0.045 + stoop)
    j['wrist'] = (0.225 * f, 0.865 * f, 0.055 + stoop)
    j['elbowR'], j['wristR'] = None, None
    j.update(arms or {})
    return j


def two(j, name, s):
    """A joint on the left (s = 1) or the right (-1). The right side mirrors the left unless it has its own."""
    own = j.get(name + 'R') if s < 0 else None
    p = own or j[name]
    return p if own else (p[0] * s, p[1], p[2])


def head(k, at, skin, f=1.0, tilt=(0, 0, 0), tone=0.0, hair='short', beard=None, moustache=False, old=0.0, woman=False, tris_=1500, page=(5, 0), grey=HAIR, eyes=True):
    """A face, from the front of the neck to the hair."""
    m = k.m
    k.m = m @ place(at, *tilt) @ Matrix.Scale(f, 4)
    s = skin if isinstance(skin, int) else SKINS_[skin]
    w = 0.94 if woman else 1.0
    c = Clay(0.0045)
    o = dict(rough=0.58, page=page)
    c.ball((0, 0.036, -0.012), (0.074, 0.080, 0.092), s, k=0.03, **o)
    c.ball((0, -0.018, 0.022), (0.060 * w, 0.082, 0.064), s, k=0.03, **o)
    c.ball((0, -0.066, 0.036), (0.045 * w, 0.030, 0.042), s, k=0.03, **o)
    c.ball((0, -0.088, 0.066), (0.019 * w, 0.014, 0.014), s, k=0.022, **o)
    for x in (-1, 1):
        c.ball((x * 0.041 * w, -0.020, 0.057), (0.021, 0.018, 0.020), s, k=0.026, **o)
        c.ball((x * 0.0105, -0.025, 0.0985), (0.0075, 0.0065, 0.009), s, k=0.006, **o)
        c.ball((x * 0.074, -0.004, -0.006), (0.008, 0.031, 0.019), s, k=0.008, y=x * 24, z=x * -6, **o)
    c.limb((-0.031, 0.024, 0.079), (0.031, 0.024, 0.079), 0.0105, 0.0105, s, k=0.022, **o)
    c.limb((0, 0.016, 0.086), (0, -0.018, 0.106), 0.0075, 0.0115, s, k=0.012, **o)
    lip = s
    c.limb((-0.021, -0.0505, 0.081), (0, -0.0480, 0.091), 0.0036, 0.0058, lip, k=0.006, **o)
    c.limb((0, -0.0480, 0.091), (0.021, -0.0505, 0.081), 0.0058, 0.0036, lip, k=0.006, **o)
    c.limb((-0.015, -0.0595, 0.084), (0.015, -0.0595, 0.084), 0.0062, 0.0062, lip, k=0.007, **o)
    for x in (-1, 1):
        c.ball((x * 0.031, 0.004, 0.097), (0.0175, 0.0105, 0.017), s, k=0.014, carve=True)
    c.limb((-0.023, -0.0545, 0.098), (0.023, -0.0545, 0.098), 0.0032, 0.0032, s, k=0.004, carve=True)
    c.limb((0, -0.05, -0.014), (0, -0.175, -0.030), 0.050 * w, 0.054 * w, s, k=0.03, **o)
    if old:
        c.bump(lambda p: (ridges(p * _v((60, 130, 60))) - 0.4) * 0.0022 * old)

    def tint(p, n, col, who):
        r = np.ones(len(p))
        # Blood near the skin on nose, cheeks and ears; shade in the sockets and under the jaw; stubble.
        warm = np.exp(-((np.abs(p[:, 0]) - 0.040) ** 2 + (p[:, 1] + 0.022) ** 2) / 0.0005) * (p[:, 2] > 0.03) + np.exp(-(p[:, 0] ** 2 + (p[:, 1] + 0.02) ** 2) / 0.0002) * (p[:, 2] > 0.08)
        col = col * np.stack([1 + 0.14 * warm, 1 - 0.05 * warm, 1 - 0.06 * warm], 1)
        sock = np.exp(-(((np.abs(p[:, 0]) - 0.031) / 0.017) ** 2 + ((p[:, 1] - 0.006) / 0.012) ** 2)) * (p[:, 2] > 0.05)
        r -= 0.42 * sock
        brow = np.exp(-(((np.abs(p[:, 0]) - 0.032) / 0.017) ** 2) ** 2 - ((p[:, 1] - 0.0275 + np.abs(p[:, 0]) * 0.08) / 0.0052) ** 2) * (p[:, 2] > 0.05)
        col = col * r[:, None]
        col = col + (np.array(hexlin(grey)) - col) * (brow * (0.62 if woman else 0.9))[:, None]
        mouth = np.exp(-(((p[:, 1] + 0.0545) / 0.0085) ** 2) ** 2 - (p[:, 0] / 0.021) ** 4) * (p[:, 2] > 0.07)
        col = col * (1 - mouth[:, None] * np.array([0.10, 0.34, 0.32]))
        if not woman and not beard:
            shave = np.clip((-0.030 - p[:, 1]) / 0.02, 0, 1) * (p[:, 1] > -0.105) * np.clip((p[:, 2] + 0.0) / 0.03, 0, 1) * (1 - np.exp(-((p[:, 1] + 0.054) / 0.011) ** 2 - (p[:, 0] / 0.02) ** 2))
            col = col * (1 - shave[:, None] * np.array([0.34, 0.28, 0.20]))
        return col * (1 + tone)
    c.lay(k, tris_, tint)
    if eyes:
        for x in (-1, 1):
            # White, then iris and pupil as one dark disc under the same wet film.
            k.ball((x * 0.0305, 0.0025, 0.0718), 0.0124, 0x9d9388, 12, 8, rough=0.12, page=page)
            k.cyl((x * 0.0305, 0.0020, 0.0830), (x * 0.05, 0, 1), 0.0060, 0.0035, 0x140a06, 9, rough=0.06, page=page)
            k.tube([(x * 0.0165, 0.0030, 0.0815), (x * 0.0305, 0.0082, 0.0856), (x * 0.0445, 0.0028, 0.0785)], 0.0040, mixc(hexlin(s), (0, 0, 0), 0.55), 5, smooth=3, rough=0.6, page=page)
    if hair in ('short', 'bun', 'bald'):
        if hair != 'bald':
            h = Clay(0.006)
            q = dict(rough=0.66, page=page)
            h.ball((0, 0.043, -0.020), (0.081, 0.085, 0.094), grey, k=0.01, **q)
            h.ball((0, -0.015, -0.050), (0.068, 0.060, 0.060), grey, k=0.03, **q)
            if hair == 'bun':
                h.ball((0, -0.004, -0.120), (0.036, 0.034, 0.030), grey, k=0.016, **q)
            h.ball((0, -0.040, 0.085), (0.0685, 0.098, 0.085), grey, k=0.008, carve=True)
            h.ball((0, -0.090, 0.04), (0.10, 0.065, 0.10), grey, k=0.02, carve=True)
            for x in (-1, 1):
                h.ball((x * 0.082, -0.008, 0.004), (0.022, 0.036, 0.024), grey, k=0.006, carve=True)
            h.bump(lambda p: (ridges(p * _v((95, 22, 30)) + 4) - 0.45) * 0.006)
            h.lay(k, 520, lambda p, n, col, who: col * (0.8 + 0.9 * ridges(p * _v((95, 22, 30)) + 4))[:, None])
    if beard or moustache:
        h = Clay(0.0045)
        q = dict(rough=0.8, page=page)
        g = beard or grey
        h.limb((-0.030, -0.046, 0.076), (0, -0.0395, 0.094), 0.0034, 0.0062, g, k=0.008, **q)
        h.limb((0, -0.0395, 0.094), (0.030, -0.046, 0.076), 0.0062, 0.0034, g, k=0.008, **q)
        if beard:
            h.ball((0, -0.083, 0.044), (0.056, 0.044, 0.054), g, k=0.02, **q)
            for x in (-1, 1):
                h.limb((x * 0.060, -0.045, 0.030), (x * 0.071, 0.006, 0.006), 0.016, 0.006, g, k=0.016, **q)
            h.ball((0, -0.054, 0.104), (0.021, 0.0105, 0.02), g, k=0.006, carve=True)
            h.ball((0, -0.015, 0.075), (0.049, 0.030, 0.06), g, k=0.01, carve=True)
        h.bump(lambda p: (ridges(p * _v((130, 36, 90))) - 0.4) * 0.006)
        h.lay(k, 420 if beard else 90, lambda p, n, col, who: col * (0.7 + 0.8 * ridges(p * _v((130, 36, 90))))[:, None])
    k.m = m


def hand(k, wrist, to, skin, side=1, page=(0, 0), grip=0.35, f=1.0, tris_=200):
    """From the wrist towards `to`, half closed."""
    a, b = Vector(wrist), Vector(to)
    d = (b - a).normalized()
    s = skin if isinstance(skin, int) else SKINS_[skin]
    c = Clay(0.006)
    q = dict(rough=0.6, page=page)
    c.limb((0, 0.03, 0), (0, -0.030, 0), 0.023, 0.026, s, k=0.02, flat=0.66, across=(0, 0, 1), **q)
    c.limb((0, -0.035, 0), (0, -0.075, 0.002), 0.030, 0.034, s, k=0.02, flat=0.46, across=(0, 0, 1), **q)
    for i in range(4):
        z = (i - 1.5) * 0.0165
        L = (0.066, 0.076, 0.072, 0.058)[i]
        bend_ = grip * 1.4
        p1 = (-math.sin(bend_ * 0.5) * L * 0.5, -0.086 - math.cos(bend_ * 0.5) * L * 0.5, -z)
        p2 = (p1[0] - math.sin(bend_ * 1.5) * L * 0.5, p1[1] - math.cos(bend_ * 1.5) * L * 0.5, -z)
        c.limb((0, -0.082, -z), p1, 0.0092, 0.0084, s, k=0.006, **q)
        c.limb(p1, p2, 0.0084, 0.0068, s, k=0.006, **q)
    c.limb((0, -0.045, 0.024), (-0.016, -0.083, 0.046), 0.0125, 0.0095, s, k=0.014, **q)
    c.limb((-0.016, -0.083, 0.046), (-0.028, -0.104, 0.040), 0.0095, 0.0075, s, k=0.008, **q)
    m = k.m
    # Modelled hanging down, palm to the body, thumb ahead.
    k.m = m @ Matrix.Translation(a) @ Vector((0, -1, 0)).rotation_difference(d).to_matrix().to_4x4() @ Matrix.Diagonal((side * f, f, f, 1))
    c.lay(k, tris_, lambda p, n, col, who: col * (0.94 + 0.12 * vnoise(p * 60))[:, None])
    k.m = m


def foot(k, ankle, yaw, kind, side, page, f=1.0, pitch=0, skin='tan', col=0x1d1512):
    m = k.m
    k.m = m @ place(ankle, pitch, yaw * side) @ Matrix.Scale(f, 4)
    c = Clay(0.009)
    q = dict(rough=0.62, page=page)
    if kind == 'sandal':
        s = SKINS_[skin]
        c.limb((0, 0.03, 0), (0, -0.045, -0.006), 0.036, 0.038, s, k=0.03, **q)
        c.limb((0, -0.045, 0.0), (0, -0.055, 0.13), 0.034, 0.026, s, k=0.03, flat=0.75, **q)
        c.limb((0, -0.058, 0.12), (0, -0.060, 0.155), 0.036, 0.026, s, k=0.02, flat=0.5, **q)
        c.lay(k, 170)
        k.box((0.088, 0.018, 0.265), (0, -0.076, 0.055), 0x2a211b, bevel=0.008, rough=0.85, page=page)
        k.tube([(-0.042, -0.07, 0.075), (-0.02, -0.022, 0.085), (0.02, -0.022, 0.085), (0.042, -0.07, 0.075)], 0.009, 0x2a1b14, 5, smooth=2, rough=0.7, page=page)
    else:
        boot = kind == 'boot'
        c.limb((0, 0.06 if boot else 0.01, -0.004), (0, -0.035, -0.012), 0.050, 0.046, col, k=0.03, **q)
        c.limb((0, -0.040, -0.030), (0, -0.046, 0.115), 0.041, 0.037, col, k=0.03, flat=0.86, **q)
        c.ball((0, -0.050, 0.130), (0.046, 0.034, 0.056), col, k=0.03, **q)
        c.box((0, -0.085, 0.05), (0.2, 0.03, 0.4), 0.004, col, k=0.008, carve=True)
        c.lay(k, 190)
        k.box((0.078, 0.020, 0.240), (0, -0.075, 0.046), 0x0d0c0b if kind != 'trainer' else 0xb9b4a8, bevel=0.009, rough=0.9, page=page)
    k.m = m


def legs(k, j, col, r=(0.086, 0.066, 0.056), f=1.0, still=False, tris_=900, seed=1.0, paint=False, rough=0.9, deep=0.011, cuff=0.0):
    c = Clay(0.013)
    for s, n in ((1, 1), (-1, 2)):
        pg = (0, 0) if still else (n, 1)
        h, kn, an = two(j, 'hip', s), two(j, 'knee', s), two(j, 'ankle', s)
        q = dict(k=0.03, rough=rough, paint=paint)
        c.limb(h, kn, r[0] * f, r[1] * f, col, page=pg, **q)
        c.limb(kn, up(kn, an, 0.97), r[1] * f, (r[2] + cuff) * f, col, page=pg, **q)
    c.ball(j['pelvis'], (0.155 * f, 0.10 * f, 0.108 * f), col, k=0.05, rough=rough, paint=paint)
    ky, hy, ay = j['knee'][1], j['hip'][1], j['ankle'][1]
    # Bunched behind the knee and over the shoe, pulled smooth on the thigh.
    c.folds((13, 24, 13), deep * 1.5, lambda p: np.exp(-((p[:, 1] - ky) / 0.10) ** 2) + np.exp(-((p[:, 1] - ay) / 0.10) ** 2) * 0.9, seed)
    c.folds((20, 6, 20), deep * 0.8, None, seed + 5)
    c.lay(k, tris_, lambda p, n, cc, who: cc * (0.82 + 0.3 * vnoise(p * 5 + seed))[:, None])


def top(k, j, col, f=1.0, paint=True, w=1.0, hem=None, flare=0.0, loose=0.0, sleeve=(0.058, 0.050, 0.038), still=False, tris_=1500, seed=2.0, rough=0.92, deep=0.012, short=False, skin='tan', collar=None, sway=0.5, sleeve_col=None, sleeve_paint=None, belly=0.0):
    """Shirt, coat or kurta with its sleeves. hem is how low it hangs."""
    c = Clay(0.013)
    sp = paint if sleeve_paint is None else sleeve_paint
    sc = col if sleeve_col is None else sleeve_col
    q = dict(rough=rough, paint=paint)
    pe, wa, ch, ne = j['pelvis'], j['waist'], j['chest'], j['neck']
    c.ball(up(pe, wa, 0.25), ((0.158 + loose) * w * f, 0.115 * f, (0.112 + loose) * f), col, k=0.06, **q)
    c.ball(up(wa, ch, 0.1), ((0.145 + loose) * w * f, 0.14 * f, (0.105 + loose + belly) * f), col, k=0.07, **q)
    c.ball(ch, ((0.160 + loose * 0.7) * w * f, 0.155 * f, (0.112 + loose * 0.5) * f), col, k=0.07, **q)
    c.limb(up(two(j, 'shoulder', 1), ne, 0.25), up(two(j, 'shoulder', -1), ne, 0.25), 0.066 * f, 0.066 * f, col, k=0.06, **q)
    c.limb(up(ch, ne, 0.55), up(ch, ne, 0.95), 0.085 * f, 0.056 * f, col, k=0.05, **q)
    if hem is not None:
        y = hem
        x0 = (pe[0], pe[1], pe[2])
        c.limb(x0, (pe[0], y, pe[2] + 0.008), (0.158 + loose) * f, (0.172 + loose + flare) * f, col, k=0.05, flat=0.80, **q)
        c.box((0, y - 0.25, 0), (1.2, 0.5, 1.2), 0.004, col, k=0.006, carve=True)
    for s, n in ((1, 3), (-1, 4)):
        a, b, d = two(j, 'shoulder', s), two(j, 'elbow', s), two(j, 'wrist', s)
        pg = (0, 0) if still or j.get('held' if s > 0 else 'heldR') else (n, 1)
        o = dict(k=0.028, rough=rough, paint=sp, page=pg)
        end = up(b, d, 0.96)
        if short:
            c.limb(a, up(a, b, 0.80), (sleeve[0] + 0.008) * f, (sleeve[1] + 0.014) * f, sc, **o)
        else:
            c.limb(a, b, sleeve[0] * f, sleeve[1] * f, sc, **o)
            c.limb(b, end, sleeve[1] * f, sleeve[2] * f, sc, **o)
    eb = [np.array(two(j, 'elbow', s)) for s in (1, -1)]
    wy = wa[1]
    c.folds((17, 26, 17), deep * 1.35, lambda p: np.clip(sum(np.exp(-np.sum((p - e) ** 2, 1) / 0.012) for e in eb) + np.exp(-((p[:, 1] - wy) / 0.11) ** 2) * (np.abs(p[:, 0]) < 0.2) * 0.9, 0, 1), seed)
    c.folds((15, 5, 15), deep, lambda p: np.clip((ch[1] - p[:, 1]) / 0.2 + 0.45, 0.35, 1), seed + 3, lean=0.02)

    def page(p):
        who = c.owner(p)
        out = []
        for i, v in zip(who, p):
            pg = c.parts[i]['page']
            if pg[0] == 0 and hem is not None and not still and v[1] < pe[1]:
                # The skirt of a long coat goes with whichever leg is under it.
                pg = (1 if v[0] > 0 else 2, sway * min(1, abs(v[0]) / 0.06))
            out.append(pg)
        return out

    def tint(p, n, cc, who):
        return cc * (0.84 + 0.26 * vnoise(p * 6 + seed) - 0.16 * (ridges(p * _v((17, 20, 17)) + seed) < 0.28))[:, None]
    c.lay(k, tris_, tint, page)
    k.worn.append(c)
    if collar is not None:
        # Turned down over the neckline.
        a = Vector(ne)
        k.lathe([(0.060 * f, 0.020), (0.066 * f, 0.024), (0.078 * f, -0.016)], tuple(a + Vector((0, 0.008, 0.008))), (0, 1, 0.18), collar, 12, a0=-60, a1=240, rough=0.9, paint=paint if collar == 0xffffff else False)
    if short:
        for s, n in ((1, 3), (-1, 4)):
            a, b, d = two(j, 'shoulder', s), two(j, 'elbow', s), two(j, 'wrist', s)
            pg = (0, 0) if still or j.get('held' if s > 0 else 'heldR') else (n, 1)
            q2 = Clay(0.010)
            q2.limb(up(a, b, 0.7), b, 0.042 * f, 0.037 * f, SKINS_[skin], page=pg, rough=0.6)
            q2.limb(b, d, 0.037 * f, 0.024 * f, SKINS_[skin], page=pg, rough=0.6)
            q2.lay(k, 220)


def hands(k, j, skin, f=1.0, still=False, grip=0.35, aim=None, tris_=200):
    for s, n in ((1, 3), (-1, 4)):
        b, d = two(j, 'elbow', s), two(j, 'wrist', s)
        held = still or j.get('held' if s > 0 else 'heldR')
        to = up(b, d, 1.4) if not aim else (aim[0] * s, aim[1], aim[2])
        hand(k, d, to, skin, s, (0, 0) if held else (n, 1), grip if not held else 0.9, f, tris_)


# ---------------------------------------------------------------- what they wear on their heads and shoulders
def topi(k, at, f=1.0, tilt=(0, 0, 0)):
    """The Himachali cap: grey wool, with a woven band across the front."""
    m = k.m
    k.m = m @ place(at, *tilt) @ Matrix.Scale(f, 4)
    c = Clay(0.007)
    q = dict(rough=0.95, page=(5, 0))
    c.limb((0, 0.060, -0.012), (0, 0.118, -0.016), 0.090, 0.084, 0x57534d, k=0.02, **q)
    c.box((0, 0.20, 0), (0.4, 0.13, 0.4), 0.01, 0, k=0.016, carve=True)
    c.box((0, -0.02, 0), (0.4, 0.12, 0.4), 0.004, 0, k=0.006, carve=True)
    c.bump(lambda p: (vnoise(p * 50) - 0.5) * 0.004)
    c.lay(k, 420)
    band = dict(rough=0.9, page=(5, 0))
    for r, h0, h1, col in ((0.0945, 0.048, 0.106, 0x7d1a20), (0.0955, 0.054, 0.060, 0xc99a28), (0.0955, 0.094, 0.100, 0xc99a28)):
        k.lathe([(r, h0), (r + 0.001, h1)], (0, 0, -0.013), (0, 1, 0), col, 22, a0=12, a1=168, **band)
    for i in range(9):
        a = math.radians(24 + i * 16.5)
        x, z = math.cos(a) * 0.0962, math.sin(a) * 0.0962 - 0.013
        u = Vector((-math.sin(a), 0, math.cos(a)))
        v = [Vector((x, 0.077, z)) + u * p * 0.011 + Vector((0, q_ * 0.014, 0)) for p, q_ in ((-1, 0), (0, -1), (1, 0), (0, 1))]
        k.add(v, [[0, 1, 2, 3]], (0xd9a92c, 0x2c6a4a, 0xd8d0bc)[i % 3], **band)
    k.m = m


def woolcap(k, at, col=0xffffff, paint='accent', f=1.0):
    m = k.m
    k.m = m @ place(at) @ Matrix.Scale(f, 4)
    c = Clay(0.007)
    c.ball((0, 0.045, -0.015), (0.088, 0.092, 0.100), col, k=0.02, rough=0.96, paint=paint, page=(5, 0))
    c.limb((0, 0.030, -0.010), (0, 0.052, -0.014), 0.092, 0.092, col, k=0.01, rough=0.96, paint=paint, page=(5, 0))
    c.box((0, -0.06, 0), (0.4, 0.16, 0.4), 0.004, 0, k=0.008, x=-8, carve=True)
    c.bump(lambda p: (np.sin(np.arctan2(p[:, 0], p[:, 2] + 0.012) * 42)) * 0.0016)
    c.lay(k, 420)
    k.m = m


def headscarf(k, at, col=0xffffff, paint='accent', f=1.0, tail=True):
    """A cotton shawl over the hair, falling on the shoulders."""
    m = k.m
    k.m = m @ place(at) @ Matrix.Scale(f, 4)
    c = Clay(0.008)
    q = dict(rough=0.9, paint=paint)
    c.ball((0, 0.040, -0.020), (0.089, 0.094, 0.103), col, k=0.03, page=(5, 0), **q)
    c.limb((0, -0.01, -0.045), (0, -0.16, -0.050), 0.082, 0.105, col, k=0.05, page=(0, 0), **q)
    c.limb((0.055, -0.10, 0.01), (0.145, -0.215, 0.015), 0.050, 0.058, col, k=0.05, flat=0.6, **q)
    c.limb((-0.055, -0.10, 0.01), (-0.145, -0.215, 0.015), 0.050, 0.058, col, k=0.05, flat=0.6, **q)
    if tail:
        c.limb((0, -0.15, -0.08), (0.02, -0.36, -0.115), 0.10, 0.12, col, k=0.05, flat=0.34, **q)
        c.limb((-0.10, -0.18, 0.045), (0.08, -0.185, 0.07), 0.038, 0.042, col, k=0.05, **q)
    c.ball((0, -0.022, 0.075), (0.060, 0.086, 0.075), 0, k=0.012, carve=True)
    c.limb((0, -0.05, -0.012), (0, -0.2, -0.02), 0.060, 0.062, 0, k=0.02, carve=True)
    c.folds((26, 9, 26), 0.010, lambda p: np.clip((0.04 - p[:, 1]) / 0.08, 0.15, 1), 4.0)
    c.lay(k, 900, lambda p, n, cc, who: cc * (0.82 + 0.3 * vnoise(p * 9))[:, None])
    k.m = m


def shawl(k, j, col, paint=False, f=1.0, drop=0.34, seed=6.0, over=1, tris_=1000, rough=0.96):
    """A blanket round the shoulders, one end thrown over."""
    c = Clay(0.013)
    q = dict(rough=rough, paint=paint)
    ch, ne = j['chest'], j['neck']
    L, R = two(j, 'shoulder', 1), two(j, 'shoulder', -1)
    c.limb(up(L, ne, 0.1), up(R, ne, 0.1), 0.078 * f, 0.078 * f, col, k=0.06, **q)
    for s, p in ((1, L), (-1, R)):
        c.limb(p, (p[0] * 1.14, p[1] - drop * f, p[2] + 0.012), 0.066 * f, 0.070 * f, col, k=0.06, **q)
    c.limb((0, ch[1] + 0.02, ch[2] - 0.045), (0, ch[1] - drop * 0.8 * f, ch[2] - 0.055), 0.15 * f, 0.17 * f, col, k=0.08, flat=0.55, **q)
    c.limb((over * 0.13 * f, ne[1] - 0.03, ne[2] + 0.07), (-over * 0.10 * f, ch[1] - drop * 0.7 * f, ch[2] + 0.115), 0.060 * f, 0.085 * f, col, k=0.05, flat=0.5, **q)
    c.limb((0, ch[1] + 0.09, ch[2] + 0.05), (0, ch[1] - drop * 0.35, ch[2] + 0.07), 0.12 * f, 0.13 * f, col, k=0.06, flat=0.5, **q)
    c.limb(up(ne, (0, ne[1] - 0.2, ne[2]), 0.3), (0, ne[1] + 0.13, ne[2] + 0.02), 0.064 * f, 0.075 * f, 0, k=0.02, carve=True)
    c.folds((11, 7, 11), 0.022, None, seed, lean=0.05)
    c.over(k)
    c.lay(k, tris_, lambda p, n, cc, who: cc * (0.78 + 0.34 * vnoise(p * 7 + 2))[:, None])


def helmet(k, at, col=0xffffff, paint='accent', f=1.0, tilt=(0, 0, 0), visor=True):
    m = k.m
    k.m = m @ place(at, *tilt) @ Matrix.Scale(f, 4)
    c = Clay(0.009)
    g = dict(rough=0.22, paint=paint)
    c.ball((0, 0.028, -0.008), (0.122, 0.128, 0.140), col, k=0.03, **g)
    c.ball((0, -0.070, 0.045), (0.098, 0.062, 0.096), col, k=0.05, **g)
    c.ball((0, 0.016, 0.145), (0.104, 0.050, 0.075), 0, k=0.012, carve=True)
    c.box((0, -0.19, 0), (0.5, 0.16, 0.5), 0.01, 0, k=0.02, carve=True)
    c.lay(k, 900)
    if visor:
        k.sheet(lambda u, v: (math.sin((u - 0.5) * 2.5) * 0.122, 0.064 - 0.100 * v, 0.006 + math.cos((u - 0.5) * 2.5) * (0.130 - 0.004 * abs(v - 0.5))), 12, 4, 0x0b0e10, rough=0.05)
    k.tube([(0, -0.15, -0.02), (0, -0.07, 0.0)], [0.066, 0.075], 0x191614, 9, rough=0.95)
    k.m = m


# ---------------------------------------------------------------- sitting down
def seated_pose(seat, hands_, feet, lean=0.10, f=1.0, knees=None, spread=0.10, elbow=(0.10, -0.06, -0.05)):
    """Hips at `seat`. hands and feet are for the left side and mirror unless given as a pair."""
    s = Vector(seat)
    L = lambda v, i: v[i] if isinstance(v[0], tuple) else (v if i == 0 else (-v[0], v[1], v[2]))
    j = dict(pelvis=tuple(s + Vector((0, 0.06, 0.0))), waist=tuple(s + Vector((0, 0.19 * f, lean * 0.25 - 0.01))), chest=tuple(s + Vector((0, 0.39 * f, lean * 0.72))), neck=tuple(s + Vector((0, 0.56 * f, lean * 1.08))),
             head=tuple(s + Vector((0, 0.685 * f, lean * 1.25 + 0.03))), shoulder=tuple(s + Vector((0.168 * f, 0.505 * f, lean * 1.0))))
    for i, tag in ((0, ''), (1, 'R')):
        x = 1 if i == 0 else -1
        sh = Vector((j['shoulder'][0] * x, *j['shoulder'][1:]))
        h = Vector(L(hands_, i))
        j['elbow' + tag] = tuple(bend(sh, h, 0.285 * f, 0.255 * f, Vector((elbow[0] * x, elbow[1], elbow[2])).normalized()))
        j['wrist' + tag] = tuple(h)
        ft = Vector(L(feet, i))
        hp = s + Vector((spread * x, 0.03, 0.03))
        j['hip' + tag] = tuple(hp)
        j['knee' + tag] = knees[i] if knees else tuple(bend(hp, ft, 0.43 * f, 0.41 * f, Vector((0.25 * x, 0.6, 1)).normalized()))
        j['ankle' + tag] = tuple(ft)
    return j


def bend(a, b, l1, l2, pole):
    """Where the middle joint goes when a limb of two bones reaches from a to b."""
    d = b - a
    L = min(d.length, (l1 + l2) * 0.998)
    x = (l1 * l1 - l2 * l2 + L * L) / (2 * L)
    h = math.sqrt(max(l1 * l1 - x * x, 0))
    u = d.normalized()
    p = Vector(pole)
    p = (p - u * p.dot(u)).normalized()
    return a + u * x + p * h
