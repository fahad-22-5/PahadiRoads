"""The people of the hills, in clay (see sculpt.py and folk.py). Each at two levels of detail.

Clothes marked as paint take a colour of their own in the game. The second coordinates say which limb a corner
belongs to, and how far it goes along: 1-2 legs, 3-4 arms, 5 head.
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


# ---------------------------------------------------------------- people
def feet(k, j, kind, f=1.0, skin='tan', col=0x1d1512):
    for s, n in ((1, 1), (-1, 2)):
        foot(k, two(j, 'ankle', s), 8, kind, s, (n, 1), f, skin=skin, col=col)


def man():
    k = Kit('man')
    j = standing_pose()
    legs(k, j, 0x34322f, seed=1)
    # A kurta, and over it the sleeveless waistcoat everybody's uncle owns.
    top(k, j, 0xb8ae9a, paint=False, hem=0.70, loose=0.006, flare=0.02, seed=2)
    v = Clay(0.013)
    q = dict(rough=0.9, paint=True)
    v.ball(up(j['pelvis'], j['waist'], 0.5), (0.170, 0.13, 0.122), 0xffffff, k=0.06, **q)
    v.ball(j['chest'], (0.172, 0.165, 0.126), 0xffffff, k=0.07, **q)
    v.limb((0.13, 1.395, -0.012), (-0.13, 1.395, -0.012), 0.066, 0.066, 0xffffff, k=0.05, **q)
    v.box((0, 0.80, 0), (1, 0.36, 1), 0.006, 0, k=0.01, carve=True)
    for s in (-1, 1):
        v.ball((s * 0.215, 1.30, -0.02), (0.056, 0.13, 0.09), 0, k=0.012, carve=True)
    v.limb((0, 1.52, 0.03), (0, 1.33, 0.155), 0.062, 0.020, 0, k=0.012, carve=True)
    v.box((0, 1.1, 0.14), (0.010, 0.60, 0.09), 0.002, 0, k=0.006, carve=True)
    v.folds((14, 9, 14), 0.006, None, 4)
    v.over(k, reach=0.03)
    v.lay(k, 1100, lambda p, n, cc, who: cc * (0.82 + 0.28 * vnoise(p * 8))[:, None])
    for i in range(4):
        k.ball((-0.022, 1.25 - i * 0.085, 0.1285 - (i == 3) * 0.004), 0.008, 0x17120e, 6, 4, rough=0.3)
    hands(k, j, 'tan')
    head(k, j['head'], 'tan', moustache=True, old=0.5)
    topi(k, j['head'])
    feet(k, j, 'shoe')
    done(k, 10000, 1100)


def shepherd():
    k = Kit('shepherd')
    j = standing_pose(1.0, stoop=0.012, arms=dict(elbowR=(-0.235, 1.13, 0.045), wristR=(-0.285, 1.13, 0.275), heldR=True))
    legs(k, j, 0x9a917f, seed=3, r=(0.090, 0.070, 0.048))
    # The chola: a coat of his own sheep's wool, hitched up with yards of black rope.
    top(k, j, 0xa89f8c, paint=False, hem=0.56, loose=0.022, flare=0.055, sleeve=(0.066, 0.060, 0.052), seed=5, deep=0.018, rough=0.97, tris_=1700)
    for i in range(7):
        y, t = 0.985 + i * 0.015, 0.02 * ((i % 3) - 1)
        k.tube([(math.cos(a) * 0.196, y + t * math.cos(a), 0.006 + math.sin(a) * 0.160) for a in [q / 22 * TAU for q in range(23)]], 0.0095, 0x17130f, 5, rough=0.95)
    shawl(k, j, 0x5f574b, drop=0.20, seed=9)
    hands(k, j, 'brown')
    head(k, j['head'], 'brown', beard=0x8f8a82, grey=0x6f6a62, old=1.0)
    topi(k, j['head'])
    feet(k, j, 'shoe', col=0x33241a)
    w = j['wristR']
    k.tube([(w[0] - 0.01, 0.0, w[2] + 0.10), (w[0] - 0.006, 0.7, w[2] + 0.075), (w[0], 1.12, w[2] + 0.055), (w[0] + 0.008, 1.58, w[2] + 0.03)], [0.012, 0.013, 0.014, 0.016], 0x4a3220, 7, smooth=3, rough=0.8)
    done(k, 11000, 1200)


def cane(k, at, r0, r1, h, col=0xa67c46):
    """Woven split bamboo."""
    x, y, z = at
    n, rows = 26, 11
    v, c = [], []
    for j_ in range(rows + 1):
        t = j_ / rows
        for i in range(n):
            a = i / n * TAU
            bulge = 0.0045 * (1 if (i + j_) % 2 else -1)
            r = r0 + (r1 - r0) * t ** 0.7 + bulge
            v.append((x + math.cos(a) * r, y + h * t, z + math.sin(a) * r))
            c.append(tuple(q * (1.05 if (i + j_) % 2 else 0.52) for q in hexlin(col)))
    k.add(v, [[j_ * n + i, (j_ + 1) * n + i, (j_ + 1) * n + (i + 1) % n, j_ * n + (i + 1) % n] for j_ in range(rows) for i in range(n)], col, cols=c, rough=0.72)
    k.ring((x, y + h, z), (0, 1, 0), r1 + 0.002, 0.011, 0x7d5730, 22, 6, rough=0.7)


def picker():
    k = Kit('picker')
    f = 0.93
    j = standing_pose(f, stoop=0.03)
    legs(k, j, 0x5b2530, f=f, seed=6, r=(0.082, 0.066, 0.058))
    top(k, j, 0xffffff, f=f, hem=0.40, loose=0.004, flare=0.055, sleeve=(0.050, 0.046, 0.040), seed=7, sway=0.55)
    hands(k, j, 'brown', f=0.92)
    head(k, j['head'], 'brown', f=0.95, woman=True, hair='bun')
    headscarf(k, j['head'], f=0.95)
    feet(k, j, 'sandal', f=0.92, skin='brown')
    # The basket hangs from a band over the crown.
    cane(k, (0, 0.80, -0.285), 0.105, 0.195, 0.44)
    l = Clay(0.02)
    l.ball((0, 1.235, -0.285), (0.175, 0.065, 0.175), 0x4f6b22, k=0.02, rough=0.7)
    l.bump(lambda p: (vnoise(p * 42) - 0.3) * 0.05)
    l.lay(k, 520, lambda p, n, cc, who: cc * (0.45 + 1.1 * vnoise(p * 42))[:, None])
    for s in (-1, 1):
        k.tube([(s * 0.150, 1.20, -0.19), (s * 0.118, 1.40, -0.04), (s * 0.086, 1.515, 0.055), (0, 1.566, 0.092)], 0.011, 0xb9a06a, 5, smooth=3, rough=0.95)
    done(k, 11000, 1300)


def monk():
    k = Kit('monk')
    j = standing_pose(1.0)
    M = 0x5f1519
    legs(k, j, M, seed=8)
    top(k, j, 0x9a6a1c, paint=False, hem=None, seed=9, sleeve=(0.054, 0.050, 0.046), short=True, skin='tan')
    # The lower robe, pleated, and the long maroon shawl over the left shoulder.
    c = Clay(0.013)
    q = dict(rough=0.93)
    c.limb((0, 1.02, 0), (0, 0.17, 0.01), 0.155, 0.215, M, k=0.03, flat=0.82, **q)
    c.box((0, 0.0, 0), (1, 0.28, 1), 0.004, 0, k=0.006, carve=True)
    c.bump(lambda p: np.sin(np.arctan2(p[:, 0], p[:, 2]) * 17 + vnoise(p * 4) * 5) * 0.010 * np.clip((1.0 - p[:, 1]) / 0.4, 0, 1))
    c.lay(k, 1100, lambda p, n, cc, who: cc * (0.72 + 0.42 * vnoise(p * 6))[:, None], lambda p: [(1 if v[0] > 0 else 2, float(np.clip((0.86 - v[1]) * 1.3, 0, 1) * 0.55 * min(1, abs(v[0]) / 0.08))) for v in p])
    shawl(k, j, 0x6b181c, drop=0.30, seed=12, tris_=1300)
    hands(k, j, 'tan')
    head(k, j['head'], 'wheat', hair='bald', tone=0.0)
    feet(k, j, 'shoe', col=0x3a2418)
    done(k, 11000, 1200)


def child():
    k = Kit('child')
    f = 0.70
    j = standing_pose(f)
    legs(k, j, 0x252c40, f=f * 1.02, seed=10)
    top(k, j, 0x5c2026, paint=False, f=f * 1.06, hem=0.585, loose=0.004, seed=11, rough=0.96)
    hands(k, j, 'wheat', f=0.74)
    # A child's head is nearly as big as a grown-up's.
    h = (0, j['head'][1] + 0.022, 0.016)
    head(k, h, 'wheat', f=0.86, woman=True, hair='short')
    woolcap(k, h, f=0.87)
    feet(k, j, 'shoe', f=0.74)
    for s in (-1, 1):
        k.box((0.035, 0.022, 0.012), (s * 0.022, 1.012, 0.052), 0xd8d4ca, z=s * -24, bevel=0.004, rough=0.9)
    b = Clay(0.011)
    b.box((0, 0.84, -0.155), (0.25, 0.31, 0.13), 0.04, 0x23385f, k=0.02, rough=0.85)
    b.box((0, 0.785, -0.225), (0.19, 0.15, 0.06), 0.02, 0x2c4674, k=0.016, rough=0.85)
    b.folds((16, 16, 16), 0.014, None, 14)
    b.lay(k, 420)
    for s in (-1, 1):
        k.tube([(s * 0.078, 0.97, -0.115), (s * 0.085, 1.005, -0.01), (s * 0.083, 0.92, 0.085), (s * 0.090, 0.74, 0.055), (s * 0.095, 0.715, -0.07)], 0.012, 0x1b2c4c, 5, smooth=3, rough=0.9)
    done(k, 10000, 1000)


def chaiwala():
    """Pouring tea from a height, as it should be."""
    k = Kit('chaiwala')
    j = standing_pose(1.0, arms=dict(elbow=(0.245, 1.13, 0.07), wrist=(0.13, 1.05, 0.285), elbowR=(-0.285, 1.22, 0.10), wristR=(-0.13, 1.30, 0.285), held=True, heldR=True))
    legs(k, j, 0x34322f, seed=14)
    top(k, j, 0xffffff, hem=0.66, loose=0.008, flare=0.02, seed=15, sleeve=(0.056, 0.050, 0.045))
    a = Clay(0.012)
    a.limb((0, 1.10, 0.010), (0, 0.70, 0.028), 0.166, 0.186, 0x9c9484, k=0.02, flat=0.82, rough=0.95)
    a.box((0, 0.9, -0.17), (1, 1.2, 0.36), 0.004, 0, k=0.006, carve=True)
    a.box((0, 0.48, 0), (1, 0.30, 1), 0.004, 0, k=0.006, carve=True)
    a.box((0, 1.33, 0), (1, 0.34, 1), 0.004, 0, k=0.006, carve=True)
    a.folds((13, 6, 13), 0.008, None, 4)
    a.over(k, 0.009)
    a.lay(k, 620, lambda p, n, cc, who: cc * (0.55 + 0.55 * vnoise(p * 9))[:, None])
    for s in (-1, 1):
        k.tube([(s * 0.11, 1.15, 0.125), (s * 0.072, 1.42, 0.07), (s * 0.03, 1.455, -0.05)], 0.008, 0x8f8878, 4, smooth=3, rough=0.95)
    hands(k, j, 'brown', grip=0.9)
    head(k, j['head'], 'brown', moustache=True)
    woolcap(k, j['head'])
    feet(k, j, 'sandal', skin='brown')
    steel = dict(rough=0.25, metal=0.9)
    k.lathe([(0, 0), (0.045, 0), (0.052, 0.02), (0.055, 0.085), (0.053, 0.085), (0.049, 0.01)], (-0.055, 1.235, 0.335), (0.75, 0.66, 0), 0xa5a29a, 14, **steel)
    k.tube([(-0.11, 1.285, 0.30), (-0.185, 1.335, 0.285)], 0.007, 0x2a2420, 5, rough=0.6)
    k.cyl((0.075, 1.055, 0.335), (0, 1, 0), 0.027, 0.085, 0x9c5a24, 10, r2=0.033, rough=0.08)
    k.tube([(0.002, 1.275, 0.335), (0.045, 1.24, 0.335), (0.073, 1.09, 0.335)], [0.006, 0.0045, 0.0035], 0x9c5a24, 5, smooth=4, rough=0.08)
    done(k, 11000, 1200)


man()
shepherd()
picker()
monk()
child()
chaiwala()

if '--no-pictures' not in sys.argv:
    names = [o.name for o in obs if not o.name.endswith('_far')]
    for tag in ('', '_far'):
        for i, n in enumerate(names):
            o = bpy.data.objects[n + tag]
            o.rotation_euler = (0, 0, math.radians(-38))
            o.location = (i * 0.85, 0, 0)
        preview(f'people{tag}.png', [bpy.data.objects[n + tag] for n in names], az=0, el=7, size=(1700, 740), lens=80)
    for o in obs:
        o.rotation_euler = (0, 0, 0)
        o.location = (0, 0, 0)
export('people.glb', obs, quant=13)
