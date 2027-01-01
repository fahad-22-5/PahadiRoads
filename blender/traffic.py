"""Everything that shares the road: bodies of pressed steel with real windows, somebody at the wheel, and painted lettering.

For each vehicle three pieces are exported: `name` with its cabin and people, `name_glass` to be drawn see-through, and
`name_far`, one light piece with dark windows for when it is a long way off. The game keeps the wheels.
`-- hatch jeep` builds only those, for a quick look, and exports nothing.
"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from folk import *
from sculpt import _v
from bodykit import *

ONLY = [a for a in sys.argv[sys.argv.index('--') + 1:] if not a.startswith('--')] if '--' in sys.argv else []
reset()
Kit.paged = True
COAT[:] = [0xd9641e, 0x1f6a6a]
obs = []
SHOW = {}
want = lambda n: not ONLY or n in ONLY


def done(name, wheels, body, glass, inside, lim=22000, few=3000, near=(), **kw):
    """wheels: (x, z, radius, width, kind) for each one, only to be drawn in the preview."""
    whole = Kit(name)
    whole.near = list(near)
    merge(whole, body, inside) if inside else merge(whole, body)
    o = whole.build(**{**dict(ao=0.55, ao_dist=0.45, smooth_angle=35), **kw})
    budget(name, [o], lim)
    made = [o]
    if glass:
        g = Kit(name + '_glass')
        merge(g, glass)
        made.append(g.build(ao=0))
    lite = Kit(name + '_lite')
    lite.near = list(near)
    merge(lite, body, glass) if glass else merge(lite, body, *([inside] if inside else []))
    f = far(lite.build(**{**dict(ao=0.55, ao_dist=0.45, smooth_angle=35), **kw}), name + '_far', few)
    bpy.data.objects.remove(bpy.data.objects[name + '_lite'])
    budget(f.name, [f], few)
    made.append(f)
    SHOW[name] = wheels
    obs.extend(made)


# ---------------------------------------------------------------- wheels, radius 1 and width 1, stretched to fit
def tyre_(k, inner, grooves, shoulder=0.10, seg=32, blocks=0):
    prof = [(inner, -0.36), (inner + 0.05, -0.46), (0.86, -0.50), (1 - shoulder * 0.6, -0.47), (1 - 0.012, -0.38)]
    n = len(grooves)
    for g in grooves:
        prof += [(1.0, g - 0.035), (0.972, g - 0.028), (0.972, g + 0.028), (1.0, g + 0.035)]
    prof += [(1 - 0.012, 0.38), (1 - shoulder * 0.6, 0.47), (0.86, 0.50), (inner + 0.05, 0.46), (inner, 0.36)]
    k.lathe(prof, (0, 0, 0), (1, 0, 0), 0x1a1a1b, seg, rough=0.93)
    for i in range(blocks):
        a = i / blocks * TAU
        for s in (-1, 1):
            k.box((0.13, 0.03, TAU / blocks * 0.55), (s * 0.42, math.cos(a) * 0.985, math.sin(a) * 0.985), 0x161617, x=math.degrees(a), rough=0.95)


if want('wheels'):
    k = Kit('wheel_truck')
    tyre_(k, 0.56, (-0.2, 0, 0.2), blocks=26)
    # A dished steel rim bolted to a fat hub, in the grey-orange of old primer and brake dust.
    for s in (-1, 1):
        k.lathe([(0.57, s * 0.40), (0.545, s * 0.43), (0.525, s * 0.38), (0.50, s * 0.22), (0.40, s * 0.14), (0.31, s * 0.16), (0.29, s * 0.20)], (0, 0, 0), (1, 0, 0), 0x8f8578, 32, rough=0.72)
        k.lathe([(0.29, s * 0.20), (0.285, s * 0.24), (0.17, s * 0.25), (0.155, s * 0.42), (0.11, s * 0.46), (0, s * 0.46)], (0, 0, 0), (1, 0, 0), 0x5a524a, 20, rough=0.7)
        for i in range(8):
            a = i / 8 * TAU
            k.cyl((s * 0.255, math.cos(a) * 0.225, math.sin(a) * 0.225), (1, 0, 0), 0.030, 0.07, 0x33302c, 6, rough=0.6)
            a += TAU / 16
            k.cyl((s * 0.165, math.cos(a) * 0.43, math.sin(a) * 0.43), (1, 0, 0), 0.048, 0.012, 0x0d0d0d, 9, rough=0.95)
    o = k.build(ao=0.5, ao_dist=0.25, ground=False, smooth_angle=35)
    budget(o.name, [o], 4200)
    obs += [o, far(o, o.name + '_far', 260)]

    k = Kit('wheel')
    tyre_(k, 0.66, (-0.22, -0.01, 0.2), seg=32)
    for s in (-1, 1):
        k.lathe([(0.67, s * 0.38), (0.645, s * 0.42), (0.625, s * 0.37), (0.60, s * 0.20), (0.46, s * 0.17), (0.38, s * 0.26), (0.20, s * 0.27), (0.17, s * 0.34), (0.06, s * 0.37), (0, s * 0.37)], (0, 0, 0), (1, 0, 0), 0x8f9091, 32, rough=0.42, metal=0.6)
        for i in range(12):
            a = i / 12 * TAU
            k.cyl((s * 0.187, math.cos(a) * 0.53, math.sin(a) * 0.53), (1, 0, 0), 0.034, 0.012, 0x0b0b0b, 8, rough=0.95)
        for i in range(4):
            a = (i + 0.5) / 4 * TAU
            k.cyl((s * 0.285, math.cos(a) * 0.28, math.sin(a) * 0.28), (1, 0, 0), 0.036, 0.05, 0x504e4a, 6, rough=0.5, metal=0.6)
    o = k.build(ao=0.5, ao_dist=0.25, ground=False, smooth_angle=35)
    budget(o.name, [o], 3400)
    obs += [o, far(o, o.name + '_far', 260)]

    k = Kit('wheel_thin')
    k.lathe([(0.66, -0.34), (0.70, -0.46), (0.84, -0.48), (0.95, -0.30), (1.0, -0.06), (0.985, -0.03), (0.985, 0.03), (1.0, 0.06), (0.95, 0.30), (0.84, 0.48), (0.70, 0.46), (0.66, 0.34)], (0, 0, 0), (1, 0, 0), 0x18181a, 30, rough=0.92)
    k.lathe([(0.69, -0.36), (0.64, -0.33), (0.62, 0), (0.64, 0.33), (0.69, 0.36)], (0, 0, 0), (1, 0, 0), 0x8d8f92, 30, rough=0.35, metal=0.8)
    k.cyl((0, 0, 0), (1, 0, 0), 0.24, 0.62, 0x6b6d70, 16, bevel=0.03, rough=0.45, metal=0.7)
    for i in range(5):
        a = i / 5 * TAU
        k.tube([(0, math.cos(a) * 0.12, math.sin(a) * 0.12), (0, math.cos(a + 0.10) * 0.42, math.sin(a + 0.10) * 0.42), (0, math.cos(a) * 0.66, math.sin(a) * 0.66)], [0.10, 0.07, 0.085], 0x55585c, 6, smooth=2, rough=0.45, metal=0.6)
    o = k.build(ao=0.4, ao_dist=0.25, ground=False, smooth_angle=35)
    budget(o.name, [o], 2400)
    obs += [o, far(o, o.name + '_far', 260)]

    # The tourer's: wire spokes, laced left and right.
    k = Kit('wheel_wire')
    k.lathe([(0.77, -0.36), (0.80, -0.50), (0.90, -0.50), (0.97, -0.30), (1.0, -0.10), (0.984, -0.07), (0.984, 0.07), (1.0, 0.10), (0.97, 0.30), (0.90, 0.50), (0.80, 0.50), (0.77, 0.36)], (0, 0, 0), (1, 0, 0), 0x18181a, 30, rough=0.92)
    k.lathe([(0.80, -0.38), (0.755, -0.36), (0.735, 0), (0.755, 0.36), (0.80, 0.38)], (0, 0, 0), (1, 0, 0), 0xc9c8c4, 30, **chrome)
    k.cyl((0, 0, 0), (1, 0, 0), 0.20, 0.8, 0x77787a, 16, bevel=0.03, rough=0.42, metal=0.75)
    k.cyl((0.46, 0, 0), (1, 0, 0), 0.43, 0.05, 0x8b8c8d, 20, rough=0.3, metal=0.8)
    for i in range(28):
        a = i / 28 * TAU
        s, lean = (1 if i % 2 else -1), (0.42 if i % 4 < 2 else -0.42)
        k.tube([(s * 0.30, math.cos(a) * 0.19, math.sin(a) * 0.19), (s * 0.03, math.cos(a + lean) * 0.75, math.sin(a + lean) * 0.75)], 0.011, 0xb9b9b6, 3, caps=False, rough=0.25, metal=0.9)
    o = k.build(ao=0, smooth_angle=35)
    budget(o.name, [o], 2400)
    obs += [o, far(o, o.name + '_far', 260)]


# ---------------------------------------------------------------- who is in it
def sitter(k, seat_, hands_=None, feet_=None, skin='tan', shirt=0x8a8f96, f=1.0, hat=None, moustache=False, woman=False, legs_=None, lean=0.02, yaw=0, fine=1.0, rnd=1.0, hair='short', grey=HAIR):
    """Somebody in a seat. Only what shows over the sill is worth the clay."""
    m = k.m
    if yaw:
        k.m = m @ Matrix.Translation(seat_) @ rot(0, yaw, 0) @ Matrix.Translation(-Vector(seat_))
    x, y, z = seat_
    hands_ = hands_ or ((x + 0.14, y + 0.10, z + 0.30), (x - 0.14, y + 0.10, z + 0.30))
    feet_ = feet_ or ((x + 0.12, y - 0.34, z + 0.50), (x - 0.12, y - 0.34, z + 0.50))
    j = seated_pose(seat_, (0, 0, 0), (0, 0, 0), lean, f)
    for i, tag in ((0, ''), (1, 'R')):
        s = 1 if i == 0 else -1
        sh = Vector(seat_) + Vector((0.168 * f * s, 0.505 * f, lean))
        h, ft, hp = Vector(hands_[i]), Vector(feet_[i]), Vector(seat_) + Vector((0.10 * s, 0.03, 0.03))
        j['shoulder' + tag], j['hip' + tag], j['wrist' + tag], j['ankle' + tag] = tuple(sh), tuple(hp), tuple(h), tuple(ft)
        j['elbow' + tag] = tuple(bend(sh, h, 0.285 * f, 0.255 * f, Vector((0.5 * s, -1, -0.3)).normalized()))
        j['knee' + tag] = tuple(bend(hp, ft, 0.43 * f, 0.41 * f, Vector((0.15 * s, 0.6, 1)).normalized()))
    top(k, j, shirt, paint=False, f=f, still=True, tris_=int(620 * fine), seed=rnd, loose=0.004)
    if legs_:
        legs(k, j, legs_, f=f, still=True, tris_=int(420 * fine), seed=rnd)
    hands(k, j, skin, f=f, still=True, grip=0.9, tris_=int(70 * fine))
    h = j['head']
    head(k, h, skin, f=f, moustache=moustache, woman=woman, hair=hair, grey=grey, tris_=int(560 * fine), page=(0, 0), eyes=fine > 0.9)
    if hat == 'topi':
        topi(k, h, f)
    elif hat == 'scarf':
        headscarf(k, h, 0x9c3a52, False, f, tail=False)
    elif hat:
        woolcap(k, h, hat, False, f)
    k.m = m
    return j


def lining(sh, k, g, extra=None, trim=None):
    """What each cut of a shell is made of."""
    looks = dict(paint=(k, WHITE, dict(paint=True, **gloss)), glass=(g, GLASS, dict(rough=0.06)), rubber=(k, RUBBER, dict(rough=0.8)), gap=(k, 0x0c0c0d, dict(rough=0.95)),
                 well=(k, 0x131313, dict(rough=0.95)), black=(k, 0x1a1b1d, dict(rough=0.55)), accent=(k, WHITE, dict(paint='accent', **gloss)))
    looks.update(extra or {})
    sh.lay(looks)


def well(k, z, y, r, x0, x1, n=12):
    """The inside of a wheel arch."""
    for s in (-1, 1):
        k.add([(s * x, y + math.sin(a) * r, z + math.cos(a) * r) for a in [math.pi * i / n for i in range(n + 1)] for x in (x0, x1)], [[i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2] for i in range(n)], 0x121213, rough=0.96)
        k.add([(s * x0, y + math.sin(a) * r, z + math.cos(a) * r) for a in [math.pi * i / n for i in range(n + 1)]], [list(range(n + 1))], 0x0d0d0e, rough=0.96)


def arch_(z, y, r, n=14):
    return disc((z, y), r, n, 0, 180) + [(z - r, y - 0.5), (z + r, y - 0.5)]


def wiper(k, a, b, out):
    k.tube([a, tuple((Vector(a) + Vector(b)) / 2 + Vector(out) * 1.4), b], 0.006, 0x0e0e0f, 4, **plastic)
    d = (Vector(b) - Vector(a)) * 0.5
    k.tube([tuple(Vector(b) - d * 0.5 + Vector(out) * 0.5), tuple(Vector(b) + d * 0.35 + Vector(out) * 0.5)], 0.006, 0x0e0e0f, 4, **plastic)


def K(top, roof, edge, belt, beltw, mid, wide, sill, sillw, crown=0.03):
    return dict(top=top, roof=roof, edge=edge, belt=belt, beltw=beltw, mid=mid, wide=wide, sill=sill, sillw=sillw, crown=crown)


def bag(k, at, size, col, y=0, seed=1.0, n=420, edge=0.05, deep=0.022):
    """Anything soft and full."""
    c = Clay(0.022)
    c.box(at, size, edge, col, k=0.03, y=y, rough=0.92)
    c.folds((12, 9, 12), deep, None, seed)
    c.lay(k, n, lambda p, nn, cc, who: cc * (0.66 + 0.55 * vnoise(p * 11 + seed))[:, None])


# ---------------------------------------------------------------- the small hatchback every family had
def hatch():
    k, g, i = Kit('hatch'), Kit('hatch_g'), Kit('hatch_i')
    keys = {
        -1.765: K(0.90, 0.60, 0.05, 0.86, 0.66, 0.62, 0.69, 0.30, 0.64, 0.015),
        -1.70: K(0.99, 0.60, 0.05, 0.90, 0.695, 0.62, 0.735, 0.27, 0.68, 0.02),
        -1.42: K(1.385, 0.575, 0.06, 0.915, 0.735, 0.62, 0.768, 0.235, 0.71, 0.02),
        -1.22: K(1.43, 0.575, 0.06, 0.915, 0.745, 0.62, 0.778, 0.225, 0.72, 0.025),
        -0.30: K(1.465, 0.575, 0.06, 0.910, 0.755, 0.62, 0.785, 0.215, 0.73, 0.035),
        0.22: K(1.425, 0.565, 0.06, 0.905, 0.750, 0.62, 0.783, 0.215, 0.73, 0.03),
        0.90: K(0.955, 0.66, 0.05, 0.885, 0.735, 0.62, 0.778, 0.225, 0.72, 0.025),
        1.45: K(0.84, 0.64, 0.05, 0.775, 0.700, 0.60, 0.752, 0.24, 0.69, 0.025),
        1.66: K(0.765, 0.62, 0.05, 0.705, 0.675, 0.58, 0.720, 0.27, 0.66, 0.02),
        1.72: K(0.70, 0.60, 0.05, 0.645, 0.640, 0.54, 0.680, 0.31, 0.62, 0.01),
    }
    st = [-1.765, -1.74, -1.70, -1.64, -1.56, -1.48, -1.42, -1.34, -1.22, -1.0, -0.75, -0.5, -0.25, 0, 0.12, 0.22, 0.34, 0.48, 0.62, 0.76, 0.90, 1.05, 1.2, 1.35, 1.48, 1.58, 1.66, 1.70, 1.72]
    b = Shell(keys, st)
    # Side glass: front door, rear door, and the quarter light behind it.
    b.both(rounded([(-0.40, 0.935), (0.66, 0.935), (0.225, 1.345), (-0.40, 1.395)], [0.03, 0.02, 0.05, 0.04]), seal=0.014, deep=0.008)
    b.both(rounded([(-1.16, 0.935), (-0.48, 0.935), (-0.48, 1.395), (-1.16, 1.375)], [0.05, 0.03, 0.04, 0.05]), seal=0.014, deep=0.008)
    b.both(rounded([(-1.44, 0.945), (-1.23, 0.94), (-1.23, 1.34), (-1.33, 1.31)], 0.03), seal=0.012, deep=0.006)
    b.cut(rounded([(-0.60, 0.99), (0.60, 0.99), (0.485, 1.375), (-0.485, 1.375)], 0.045), 'z', 1, seal=0.018, deep=0.008, near=lambda c: c.y > 0.9)
    b.cut(rounded([(-0.555, 1.00), (0.555, 1.00), (0.50, 1.35), (-0.50, 1.35)], 0.05), 'z', -1, seal=0.018, deep=0.008, near=lambda c: c.y > 0.9)
    # Shut lines.
    for a in (rounded([(-0.45, 0.285), (0.70, 0.285), (0.72, 0.90), (-0.45, 0.91)], 0.035), rounded([(-1.20, 0.56), (-0.96, 0.285), (-0.458, 0.285), (-0.458, 0.91), (-1.20, 0.91)], 0.035)):
        b.both(a, tag='paint', seal=0.006, deep=0.004, rim='gap')
    b.cut(rounded([(-0.625, 0.93), (0.625, 0.93), (0.575, 1.60), (-0.575, 1.60)], 0.05), 'y', 1, tag='paint', seal=0.006, deep=0.004, rim='gap', near=lambda c: c.y < 1)
    b.cut(rounded([(-0.60, 0.50), (0.60, 0.50), (0.575, 0.93), (-0.575, 0.93)], 0.04), 'z', -1, tag='paint', seal=0.006, deep=0.004, rim='gap')
    for z, r in ((1.08, 0.325), (-1.12, 0.325)):
        b.both(arch_(z, 0.30, r), tag='hole', lip=0.02, arc=(z, 0.30, r))
        well(k, z, 0.30, r + 0.012, 0.50, 0.752)
    b.cut(rounded([(-0.625, 0.555), (0.625, 0.555), (0.60, 0.69), (-0.60, 0.69)], 0.02), 'z', 1, tag='black', seal=0.006, deep=0.018, rim='black')
    lining(b, k, g)
    for s in (-1, 1):
        lens(k, (s * 0.50, 0.622, 1.712), 0.066)
        k.box((0.085, 0.10, 0.03), (s * 0.632, 0.622, 1.668), AMBER, bevel=0.01, y=s * 38, rough=0.2)
        # Tail lamps stand proud of the corners.
        k.box((0.13, 0.17, 0.04), (s * 0.565, 0.755, -1.772), TAIL, bevel=0.012, y=s * -14, rough=0.18, glow=True)
        k.box((0.13, 0.055, 0.042), (s * 0.565, 0.638, -1.776), AMBER, bevel=0.01, y=s * -14, rough=0.2)
        for z in (-0.33, -1.06):
            k.box((0.022, 0.028, 0.14), (s * 0.795, 0.835, z), 0x17181a, bevel=0.008, **plastic)
        k.box((0.022, 0.045, 2.0), (s * 0.79, 0.575, -0.05), 0x1c1d1f, bevel=0.008, **plastic)
        k.tube([(s * 0.735, 0.96, 0.60), (s * 0.83, 0.985, 0.615)], 0.016, 0x1a1b1d, 6, **plastic)
        k.box((0.165, 0.11, 0.075), (s * 0.875, 1.0, 0.61), 0x1a1b1d, bevel=0.025, **plastic)
        k.box((0.14, 0.085, 0.006), (s * 0.875, 1.0, 0.571), 0x6f7f88, rough=0.04, metal=0.9)
        # Rain gutter along the roof.
        k.tube([(s * 0.60, 1.10, 0.70), (s * 0.583, 1.40, 0.24), (s * 0.592, 1.428, -0.3), (s * 0.592, 1.395, -1.22), (s * 0.615, 1.15, -1.56)], 0.008, 0x191a1b, 4, smooth=3, rough=0.7)
        k.box((0.05, 0.16, 0.012), (s * 0.66, 0.2, -1.50), 0x151516, **matt)
    for y in (0.585, 0.62, 0.655):
        k.box((0.84, 0.010, 0.012), (0, y, 1.706), 0x9b9d9e, **steel)
    for z, y, s in ((1.755, 0.405, 1), (-1.775, 0.43, -1)):
        k.loft([[(x * 0.70, y + dy, z - s * (0.16 * abs(x) ** 5) + s * dz) for x in (-1, -0.97, -0.9, -0.6, 0, 0.6, 0.9, 0.97, 1)] for dy, dz in ((-0.07, -0.03), (-0.07, 0.012), (-0.045, 0.035), (0.045, 0.035), (0.07, 0.012), (0.07, -0.03))][::1], 0x202123, caps=False, **plastic)
    decal(k, 'plate1', [(-0.21, 0.36, 1.800), (0.21, 0.36, 1.800), (0.21, 0.462, 1.800), (-0.21, 0.462, 1.800)])
    decal(k, 'plate1', [(0.21, 0.525, -1.790), (-0.21, 0.525, -1.790), (-0.21, 0.627, -1.790), (0.21, 0.627, -1.790)])
    wiper(k, (-0.30, 0.985, 0.905), (0.10, 1.13, 0.72), (0, 0.02, 0.02))
    wiper(k, (0.14, 0.985, 0.905), (0.48, 1.12, 0.72), (0, 0.02, 0.02))
    k.tube([(-0.60, 1.43, 0.16), (-0.63, 1.86, 0.02)], 0.004, STEEL, 4, **chrome)
    k.cyl((0.45, 0.27, -1.78), (0, 0, 1), 0.022, 0.16, 0x4c4a47, 9, rough=0.6, metal=0.6)
    k.box((1.24, 0.03, 3.0), (0, 0.24, -0.05), 0x111112, **matt)
    # Roof rack, with the holiday's luggage under a rope.
    for s in (-1, 1):
        k.tube([(s * 0.50, 1.555, -1.15), (s * 0.50, 1.555, 0.12)], 0.012, STEEL, 6, **steel)
        for z in (-1.0, -0.05):
            k.tube([(s * 0.565, 1.44, z), (s * 0.50, 1.555, z)], 0.012, 0x222325, 5, **plastic)
    for z in (-1.0, -0.68, -0.37, -0.05):
        k.tube([(-0.50, 1.555, z), (0.50, 1.555, z)], 0.010, STEEL, 5, **steel)
    k.box((0.78, 0.22, 0.50), (-0.04, 1.685, -0.72), 0x5b2c20, bevel=0.03, y=3, rough=0.6)
    for x in (-0.24, 0.16):
        k.box((0.035, 0.226, 0.508), (x, 1.687, -0.72), 0x2b1710, bevel=0.005, y=3, rough=0.7)
    bag(k, (0.10, 1.665, -0.22), (0.66, 0.20, 0.42), 0x31465e, 6)
    for z in (-0.86, -0.56, -0.24):
        k.tube([(-0.5, 1.56, z), (-0.435, 1.70, z), (-0.40, 1.802 if z < -0.5 else 1.772, z), (0.34, 1.802 if z < -0.5 else 1.772, z + 0.02), (0.40, 1.70, z), (0.5, 1.56, z)], 0.005, 0xb9a06a, 4, rough=0.95)
    # The cabin: right-hand drive.
    i.box((1.34, 0.18, 0.30), (0, 0.90, 0.66), 0x1e1d1d, bevel=0.05, **matt)
    i.box((1.40, 0.05, 2.1), (0, 0.32, -0.35), 0x161515, **matt)
    at, u, v = steering(i, (-0.34, 0.965, 0.42), 0.185)
    for x in (-0.34, 0.34):
        seat(i, (x, 0.50, -0.10), 0.46, 0.56)
    i.box((1.24, 0.18, 0.46), (0, 0.50, -0.92), 0x2b2724, bevel=0.05, **matt)
    i.box((1.24, 0.52, 0.14), (0, 0.80, -1.16), 0x2b2724, bevel=0.05, x=-14, **matt)
    sitter(i, (-0.34, 0.59, -0.14), ((-0.20, 1.02, 0.34), (-0.49, 1.0, 0.34)), skin='wheat', shirt=0xc9ced2, f=0.94, moustache=True, rnd=2)
    sitter(i, (0.34, 0.59, -0.16), skin='wheat', shirt=0xa23b5e, f=0.88, woman=True, hair='bun', rnd=3)
    sitter(i, (0.28, 0.58, -0.98), skin='wheat', shirt=0xd9a432, f=0.66, rnd=4, fine=0.7)
    # Something swinging from the mirror.
    k2 = i
    k2.box((0.17, 0.05, 0.02), (0, 1.335, 0.24), 0x141414, bevel=0.01, **plastic)
    k2.ball((0, 1.24, 0.25), (0.018, 0.022, 0.018), 0xc8641a, 8, 5, **matt)
    k2.tube([(0, 1.33, 0.25), (0, 1.2, 0.25)], 0.003, 0xa02020, 3, **matt)
    done('hatch', [(0.685, 1.08, 0.29, 0.17, 'wheel'), (0.685, -1.12, 0.29, 0.17, 'wheel')], k, g, i, 22000, 3200)


if want('hatch'):
    hatch()


# ---------------------------------------------------------------- the shared jeep that leaves when it is full, and it is always full
def jeep():
    k, g, i = Kit('jeep'), Kit('jeep_g'), Kit('jeep_i')
    keys = {
        -2.10: K(1.84, 0.70, 0.07, 1.14, 0.80, 0.80, 0.835, 0.46, 0.80, 0.01),
        -2.03: K(1.915, 0.72, 0.07, 1.14, 0.825, 0.80, 0.865, 0.42, 0.835, 0.02),
        -1.2: K(1.95, 0.72, 0.07, 1.14, 0.83, 0.80, 0.872, 0.41, 0.84, 0.03),
        0.30: K(1.93, 0.715, 0.07, 1.13, 0.83, 0.80, 0.872, 0.41, 0.84, 0.03),
        0.86: K(1.185, 0.72, 0.05, 1.11, 0.815, 0.80, 0.865, 0.41, 0.83, 0.025),
        1.60: K(1.12, 0.68, 0.05, 1.05, 0.775, 0.78, 0.845, 0.43, 0.81, 0.03),
        1.90: K(1.085, 0.66, 0.05, 1.01, 0.755, 0.76, 0.82, 0.46, 0.79, 0.02),
        1.955: K(1.04, 0.64, 0.05, 0.97, 0.735, 0.74, 0.80, 0.49, 0.77, 0.01),
    }
    b = Shell(keys, [-2.10, -2.08, -2.03, -1.9, -1.6, -1.2, -0.8, -0.4, 0, 0.15, 0.30, 0.40, 0.52, 0.64, 0.76, 0.86, 1.0, 1.2, 1.4, 1.6, 1.75, 1.84, 1.90, 1.935, 1.955])
    b.both(rounded([(-0.38, 1.18), (0.68, 1.18), (0.32, 1.80), (-0.38, 1.82)], [0.03, 0.02, 0.05, 0.04]), seal=0.016, deep=0.010)
    b.both(rounded([(-1.16, 1.18), (-0.47, 1.18), (-0.47, 1.82), (-1.16, 1.83)], 0.04), seal=0.016, deep=0.010)
    b.both(rounded([(-1.94, 1.19), (-1.26, 1.19), (-1.26, 1.83), (-1.94, 1.81)], 0.05), seal=0.016, deep=0.008)
    b.cut(rounded([(-0.68, 1.23), (0.68, 1.23), (0.62, 1.835), (-0.62, 1.835)], 0.05), 'z', 1, seal=0.020, deep=0.008, near=lambda c: c.y > 1.13)
    b.cut(rounded([(-0.60, 1.24), (0.60, 1.24), (0.57, 1.78), (-0.57, 1.78)], 0.05), 'z', -1, seal=0.020, deep=0.008)
    for a in (rounded([(-0.43, 0.49), (0.76, 0.49), (0.80, 1.12), (-0.43, 1.145)], 0.04), rounded([(-1.21, 0.80), (-0.90, 0.49), (-0.438, 0.49), (-0.438, 1.145), (-1.21, 1.145)], 0.04)):
        b.both(a, tag='paint', seal=0.007, deep=0.005, rim='gap')
    b.cut(rounded([(-0.70, 0.56), (0.70, 0.56), (0.70, 1.86), (-0.70, 1.86)], 0.05), 'z', -1, tag='paint', seal=0.007, deep=0.005, rim='gap', near=lambda c: c.y < 1.20)
    b.cut(rounded([(-0.69, 0.92), (0.69, 0.92), (0.655, 1.88), (-0.655, 1.88)], 0.06), 'y', 1, tag='paint', seal=0.007, deep=0.005, rim='gap', near=lambda c: c.y < 1.3)
    for z in (1.25, -1.25):
        b.both(arch_(z, 0.38, 0.425), tag='hole', lip=0.03, arc=(z, 0.38, 0.425))
        well(k, z, 0.38, 0.435, 0.50, 0.835)
    b.cut(rounded([(-0.70, 0.74), (0.70, 0.74), (0.67, 0.965), (-0.67, 0.965)], 0.04), 'z', 1, tag='black', seal=0.008, deep=0.03, rim='paint')
    lining(b, k, g)
    for s in (-1, 1):
        lens(k, (s * 0.555, 0.852, 1.945), 0.092)
        k.box((0.13, 0.07, 0.03), (s * 0.66, 0.665, 1.94), AMBER, bevel=0.012, y=s * 20, rough=0.2)
        k.box((0.11, 0.30, 0.05), (s * 0.765, 0.92, -2.10), TAIL, bevel=0.014, rough=0.18, glow=True)
        k.box((0.112, 0.07, 0.054), (s * 0.765, 0.90, -2.10), AMBER, bevel=0.01, rough=0.2)
        # Flared plastic arches, step boards, a stripe of trim.
        for z in (1.25, -1.25):
            k.tube([(s * (0.872 if z < 0 else 0.862), 0.38 + math.sin(a) * 0.44, z + math.cos(a) * 0.44) for a in [math.pi * q / 14 for q in range(15)]], 0.026, 0x1b1c1d, 6, **plastic)
        k.box((0.16, 0.035, 1.55), (s * 0.90, 0.415, 0.0), 0x1c1d1e, bevel=0.012, **plastic)
        for z in (-0.5, 0.5):
            k.tube([(s * 0.72, 0.45, z), (s * 0.88, 0.40, z)], 0.014, DARK, 5, **matt)
        k.box((0.014, 0.10, 1.66), (s * 0.874, 0.79, 0.02), WHITE, bevel=0.004, paint='accent', **gloss)
        for z in (-0.32, -1.08):
            k.box((0.024, 0.032, 0.15), (s * 0.886, 1.04, z), 0x17181a, bevel=0.008, **plastic)
        k.tube([(s * 0.81, 1.20, 0.70), (s * 0.93, 1.24, 0.72)], 0.016, DARK, 6, **plastic)
        k.box((0.16, 0.20, 0.07), (s * 0.965, 1.29, 0.72), 0x1a1b1d, bevel=0.025, **plastic)
        k.box((0.135, 0.165, 0.006), (s * 0.965, 1.29, 0.683), 0x6f7f88, rough=0.04, metal=0.9)
        k.box((0.24, 0.26, 0.012), (s * 0.76, 0.30, -1.74), 0x141415, **matt)
        k.tube([(s * 0.745, 1.25, 0.80), (s * 0.735, 1.88, 0.30), (s * 0.742, 1.895, -1.0), (s * 0.74, 1.86, -2.02)], 0.009, 0x191a1b, 4, smooth=2, rough=0.7)
    for q in range(7):
        k.box((0.045, 0.185, 0.030), ((q - 3) * 0.125, 0.852, 1.935), WHITE, bevel=0.010, paint=True, **gloss)
    for z, y, s in ((2.02, 0.56, 1), (-2.17, 0.55, -1)):
        k.loft([[(x * 0.84, y + dy, z - s * 0.17 * abs(x) ** 6 + s * dz) for x in (-1, -0.97, -0.9, -0.6, 0, 0.6, 0.9, 0.97, 1)] for dy, dz in ((-0.09, -0.05), (-0.09, 0.02), (-0.05, 0.05), (0.05, 0.05), (0.09, 0.02), (0.09, -0.05))], 0x202123, caps=False, **plastic)
    for s in (-1, 1):
        # A bull bar, as fitted by everyone and permitted to no one.
        k.tube([(s * 0.33, 0.50, 2.08), (s * 0.34, 0.95, 2.10), (s * 0.27, 1.00, 2.09), (0, 1.00, 2.10)], 0.022, CHROME, 8, smooth=3, **chrome)
    k.tube([(-0.34, 0.74, 2.10), (0.34, 0.74, 2.10)], 0.018, CHROME, 7, **chrome)
    decal(k, 'plate3', [(-0.22, 0.515, 2.10), (0.22, 0.515, 2.10), (0.22, 0.622, 2.10), (-0.22, 0.622, 2.10)])
    decal(k, 'plate3', [(-0.38, 0.62, -2.118), (-0.72, 0.62, -2.118), (-0.72, 0.705, -2.118), (-0.38, 0.705, -2.118)])
    decal(k, 'taxi', [(-0.58, 1.875, 0.372), (0.58, 1.875, 0.372), (0.56, 1.94, 0.322), (-0.56, 1.94, 0.322)], off=0.006)
    wiper(k, (-0.34, 1.215, 0.865), (0.10, 1.40, 0.72), (0, 0.02, 0.02))
    wiper(k, (0.16, 1.215, 0.865), (0.55, 1.38, 0.73), (0, 0.02, 0.02))
    # Spare wheel on the back door.
    k.lathe([(0.16, -0.09), (0.30, -0.11), (0.345, -0.05), (0.35, 0), (0.345, 0.05), (0.30, 0.11), (0.16, 0.09)], (0.0, 0.985, -2.235), (0, 0, 1), 0x1a1a1b, 28, rough=0.93)
    k.lathe([(0.20, -0.06), (0.17, -0.05), (0.13, -0.085), (0.05, -0.085), (0, -0.07)], (0.0, 0.985, -2.235), (0, 0, 1), 0x9a9b9c, 20, rough=0.45, metal=0.6)
    k.box((1.30, 0.04, 3.5), (0, 0.44, -0.1), 0x111112, **matt)
    k.cyl((0, 0.34, -1.25), (1, 0, 0), 0.05, 1.3, 0x1a1a1a, 8, **matt)
    k.ball((0.05, 0.34, -1.25), (0.15, 0.13, 0.13), 0x1a1a1a, 10, 7, **matt)
    k.cyl((0, 0.36, 1.25), (1, 0, 0), 0.04, 1.3, 0x1a1a1a, 8, **matt)
    # The rack, and half a hostel's belongings under a sheet and rope.
    for s in (-1, 1):
        for y in (2.06, 2.18):
            k.tube([(s * 0.70, y, -1.95), (s * 0.70, y, 0.28)], 0.013, 0x2b2c2e, 6, rough=0.55)
        for z in (-1.95, -1.2, -0.46, 0.28):
            k.tube([(s * 0.71, 1.93, z), (s * 0.70, 2.18, z)], 0.012, 0x2b2c2e, 5, rough=0.55)
    for z in (-1.95, 0.28):
        for y in (2.06, 2.18):
            k.tube([(-0.70, y, z), (0.70, y, z)], 0.013, 0x2b2c2e, 6, rough=0.55)
    for q in range(7):
        k.box((1.38, 0.012, 0.07), (0, 2.055, -1.8 + q * 0.32), 0x3a3b3c, rough=0.6)
    bag(k, (-0.22, 2.24, -1.55), (0.80, 0.34, 0.62), 0x2b3f55, 8, 1)
    bag(k, (0.36, 2.20, -1.60), (0.44, 0.27, 0.56), 0x7c2f28, -5, 2)
    bag(k, (0.10, 2.22, -0.88), (1.05, 0.31, 0.60), 0x8a8064, 3, 3, edge=0.10)
    bag(k, (-0.28, 2.20, -0.28), (0.62, 0.26, 0.46), 0x3c4a33, -9, 4, edge=0.11)
    bag(k, (0.36, 2.19, -0.24), (0.42, 0.24, 0.50), 0xa0541f, 10, 5)
    for z, h in ((-1.72, 2.44), (-1.38, 2.43), (-0.98, 2.40), (-0.72, 2.40), (-0.26, 2.35)):
        k.tube([(-0.70, 2.10, z), (-0.58, h - 0.06, z), (-0.2, h, z + 0.01), (0.3, h - 0.01, z), (0.60, h - 0.10, z), (0.70, 2.10, z)], 0.006, 0xb9a06a, 4, rough=0.95)
    # Cabin.
    i.box((1.48, 0.20, 0.30), (0, 1.12, 0.62), 0x1e1d1d, bevel=0.05, **matt)
    steering(i, (-0.38, 1.20, 0.38), 0.19)
    for x in (-0.38, 0.38):
        seat(i, (x, 0.72, -0.12), 0.50, 0.60, 0x39302a)
    i.box((1.42, 0.18, 0.46), (0, 0.72, -0.92), 0x39302a, bevel=0.05, **matt)
    i.box((1.42, 0.60, 0.14), (0, 1.06, -1.18), 0x39302a, bevel=0.05, x=-12, **matt)
    for s in (-1, 1):
        i.box((0.36, 0.14, 0.8), (s * 0.58, 0.72, -1.68), 0x39302a, bevel=0.04, **matt)
    sitter(i, (-0.38, 0.81, -0.14), ((-0.24, 1.27, 0.30), (-0.54, 1.24, 0.30)), skin='tan', shirt=0x6a7a5a, hat='topi', moustache=True, rnd=2)
    sitter(i, (0.38, 0.81, -0.14), skin='brown', shirt=0xa8a294, rnd=3, hair='short', f=0.97)
    for x, sk, sh, ht, wo, r in ((-0.48, 'wheat', 0x8c2f46, 'scarf', True, 4), (0.02, 'tan', 0x39506b, None, False, 5), (0.48, 'wheat', 0xb07a2a, 0x3a5a4a, False, 6)):
        sitter(i, (x, 0.81, -0.94), skin=sk, shirt=sh, hat=ht, woman=wo, rnd=r, f=0.95, fine=0.8)
    sitter(i, (0.50, 0.80, -1.66), skin='tan', shirt=0x555049, hat=0x7a2a22, yaw=-90, rnd=7, f=0.95, fine=0.7)
    for q in range(4):
        i.ball(((q - 1.5) * 0.06, 1.245, 0.60), (0.022, 0.018, 0.022), 0xd08a1a, 7, 4, **matt)
    done('jeep', [(0.755, 1.25, 0.36, 0.22, 'wheel'), (0.755, -1.25, 0.36, 0.22, 'wheel')], k, g, i, 30000, 3800)


if want('jeep'):
    jeep()


# ---------------------------------------------------------------- the truck: a painted temple on wheels
def spring(k, x, y, z, L, n=6):
    for q in range(n):
        l = L * (1 - q * 0.13)
        k.tube([(x, y + 0.10 - q * 0.017, z - l), (x, y - q * 0.019, z), (x, y + 0.10 - q * 0.017, z + l)], 0.032, 0x2a2521, 4, smooth=4, squash=0.24, rough=0.85)


def truck():
    k, g, i = Kit('truck'), Kit('truck_g'), Kit('truck_i')
    Y, R, G, B, P = 0xc98f16, 0x8f1a16, 0x155c36, 0x1a3f78, 0xa8365a
    # Two steel rails, cross members, axles on leaf springs, tank, battery, air bottles, spare wheel.
    for s in (-1, 1):
        k.box((0.08, 0.24, 6.9), (s * 0.43, 0.84, -0.05), 0x241f1c, bevel=0.01, **matt)
        spring(k, s * 0.50, 0.50, 2.45, 0.72)
        spring(k, s * 0.56, 0.56, -1.85, 0.78, 9)
        k.cyl((s * 0.43, 0.72, 1.98), (0.1 * s, 1, -0.3), 0.035, 0.42, 0x2a2521, 8, **matt)
    for z in (-3.3, -2.4, -1.2, -0.3, 0.8, 1.7, 3.2):
        k.box((0.84, 0.16, 0.08), (0, 0.84, z), 0x241f1c, **matt)
    k.box((1.7, 0.13, 0.12), (0, 0.46, 2.45), 0x2a2521, bevel=0.02, **matt)
    k.cyl((0, 0.47, -1.85), (1, 0, 0), 0.10, 1.7, 0x2a2521, 12, **matt)
    k.ball((0, 0.47, -1.85), (0.24, 0.25, 0.22), 0x2a2521, 14, 9, **matt)
    k.tube([(0, 0.50, -1.6), (0, 0.72, 1.2)], 0.05, 0x3a342f, 8, **matt)
    k.cyl((0.80, 0.70, 0.25), (0, 0, 1), 0.27, 1.05, 0x33435c, 22, bevel=0.03, rough=0.5)
    for z in (-0.05, 0.55):
        k.ring((0.80, 0.70, z), (0, 0, 1), 0.275, 0.014, 0x1c1c1c, 22, 5, **matt)
    k.cyl((0.90, 0.95, 0.55), (0, 1, 0), 0.05, 0.05, CHROME, 10, **chrome)
    k.box((0.34, 0.36, 0.52), (-0.80, 0.66, 0.50), 0x2b2b2c, bevel=0.02, **matt)
    for y in (0.58, 0.78):
        k.cyl((-0.78, y, -0.25), (0, 0, 1), 0.10, 0.75, 0x38393b, 12, bevel=0.02, rough=0.6)
    k.tube([(-0.5, 0.55, 1.2), (-0.62, 0.50, -0.6), (-0.9, 0.48, -0.9)], 0.045, 0x3d2f26, 8, smooth=3, rough=0.9)
    k.lathe([(0.22, -0.11), (0.40, -0.13), (0.45, 0), (0.40, 0.13), (0.22, 0.11)], (0, 0.56, -2.95), (0, 1, 0), 0x1a1a1b, 22, rough=0.93)
    for s in (-1, 1):
        # Wooden mudguards over the back wheels, and flaps with a word of advice.
        k.box((0.56, 0.035, 1.35), (s * 0.90, 0.985, -1.85), 0x2a2521, bevel=0.01, **matt)
        k.box((0.56, 0.50, 0.014), (s * 0.90, 0.56, -2.62), 0x161616, **matt)
        decal(k, 'flap', [(s * 0.90 + 0.26, 0.33, -2.630), (s * 0.90 - 0.26, 0.33, -2.630), (s * 0.90 - 0.26, 0.79, -2.630), (s * 0.90 + 0.26, 0.79, -2.630)], rough=0.85)
        # Side underrun rails.
        for y in (0.55, 0.78):
            k.box((0.03, 0.07, 1.0), (s * 1.10, y, -0.62), 0xb9b3a4, bevel=0.008, rough=0.6)

    # The cab, built by a coachbuilder from steel sheet and optimism.
    keys = {
        1.58: K(2.94, 1.00, 0.10, 2.02, 1.085, 1.5, 1.10, 0.80, 1.085, 0.05),
        1.64: K(2.98, 1.02, 0.10, 2.02, 1.10, 1.5, 1.125, 0.78, 1.10, 0.06),
        2.60: K(3.00, 1.03, 0.10, 2.02, 1.11, 1.5, 1.135, 0.78, 1.11, 0.06),
        3.10: K(2.97, 1.02, 0.10, 2.02, 1.10, 1.5, 1.13, 0.78, 1.10, 0.05),
        3.30: K(2.10, 1.04, 0.07, 1.98, 1.085, 1.45, 1.115, 0.78, 1.09, 0.03),
        3.44: K(1.90, 1.03, 0.08, 1.80, 1.065, 1.40, 1.085, 0.79, 1.065, 0.02),
        3.50: K(1.76, 1.00, 0.08, 1.68, 1.04, 1.36, 1.05, 0.82, 1.03, 0.01),
    }
    b = Shell(keys, [1.58, 1.60, 1.64, 1.9, 2.2, 2.5, 2.8, 3.0, 3.10, 3.14, 3.18, 3.22, 3.26, 3.30, 3.36, 3.41, 3.44, 3.475, 3.50])
    b.both(rounded([(2.00, 2.06), (3.06, 2.06), (3.00, 2.72), (2.00, 2.76)], [0.05, 0.04, 0.10, 0.05]), seal=0.022, deep=0.014)
    b.both(rounded([(1.68, 2.10), (1.91, 2.10), (1.91, 2.72), (1.68, 2.72)], 0.05), seal=0.016, deep=0.010)
    for x0, x1 in ((-0.985, -0.03), (0.03, 0.985)):
        b.cut(rounded([(x0, 2.16), (x1, 2.16), (x1 * 0.985, 2.86), (x0 * 0.985, 2.86)], 0.06), 'z', 1, seal=0.026, deep=0.012, near=lambda c: c.y > 2.05)
    b.cut(rounded([(-0.55, 2.2), (0.55, 2.2), (0.55, 2.6), (-0.55, 2.6)], 0.05), 'z', -1, seal=0.02, deep=0.01)
    b.both(rounded([(1.96, 0.94), (3.02, 0.94), (3.10, 2.02), (3.05, 2.80), (1.96, 2.84)], 0.05), tag='paint', seal=0.008, deep=0.006, rim='gap', near=lambda c: c.y < 2.04 or c.z > 3.03 or c.z < 1.99 or c.y > 2.74)
    b.both(arch_(2.45, 0.56, 0.60), tag='hole', lip=0.03, arc=(2.45, 0.56, 0.60))
    well(k, 2.45, 0.56, 0.61, 0.62, 1.09)
    b.cut(rounded([(-0.60, 1.10), (0.60, 1.10), (0.56, 1.62), (-0.56, 1.62)], 0.05), 'z', 1, tag='black', seal=0.012, deep=0.04, rim='black')
    lining(b, k, g)
    for q in range(8):
        k.box((1.12, 0.020, 0.035), (0, 1.145 + q * 0.062, 3.487), 0xb5b2a8, bevel=0.005, rough=0.35, metal=0.6)
    k.box((0.05, 0.50, 0.03), (0, 1.36, 3.495), 0xb5b2a8, bevel=0.01, rough=0.35, metal=0.6)
    # Painted garlands across the nose and doors, bumper in warning stripes.
    decal(k, 'bonnet', [(-0.98, 1.655, 3.512), (0.98, 1.655, 3.512), (0.96, 1.95, 3.408), (-0.96, 1.95, 3.408)], off=0.016, grid=6, paint=True)
    for s in (-1, 1):
        q = [(s * 1.142, 1.02, 3.0 if s > 0 else 2.0), (s * 1.142, 1.02, 2.0 if s > 0 else 3.0), (s * 1.132, 1.90, 2.0 if s > 0 else 3.0), (s * 1.132, 1.90, 3.0 if s > 0 else 2.0)]
        decal(k, 'side2' if s > 0 else 'side3', q, off=0.004, part=(0.06, 0.2, 0.88, 0.62), grid=3, paint=True)
        lens(k, (s * 0.80, 1.30, 3.505), 0.105)
        k.cyl((s * 0.80, 1.52, 3.50), (0, 0, 1), 0.05, 0.05, AMBER, 12, rough=0.2)
        # Horns on the roof, long mirrors, grab handles, marigolds and black tassels against the evil eye.
        k.lathe([(0.018, 0), (0.022, 0.2), (0.035, 0.3), (0.085, 0.40), (0.080, 0.40), (0.02, 0.28)], (s * 0.72, 3.13, 2.85), (0, 0, 1), CHROME, 16, **chrome)
        k.tube([(s * 1.09, 2.62, 3.10), (s * 1.34, 2.66, 3.28), (s * 1.34, 2.05, 3.28), (s * 1.10, 2.02, 3.14)], 0.013, 0x2a2a2b, 6, rough=0.5, metal=0.5)
        k.box((0.20, 0.44, 0.05), (s * 1.34, 2.36, 3.29), 0x17181a, bevel=0.02, **plastic)
        k.box((0.175, 0.40, 0.006), (s * 1.34, 2.36, 3.262), 0x6f7f88, rough=0.04, metal=0.9)
        k.tube([(s * 1.14, 1.9, 1.93), (s * 1.18, 1.95, 1.93), (s * 1.18, 2.5, 1.93), (s * 1.13, 2.55, 1.93)], 0.012, CHROME, 6, **chrome)
        k.box((0.026, 0.035, 0.16), (s * 1.15, 1.93, 2.14), 0x17181a, bevel=0.008, **plastic)
        k.box((0.30, 0.03, 0.34), (s * 1.02, 0.72, 2.95 if s < 0 else 1.9), 0x2a2a2b, bevel=0.008, **matt)
        t = Clay(0.014)
        t.limb((s * 1.00, 0.60, 3.52), (s * 1.01, 0.18, 3.52), 0.030, 0.062, 0x0c0b0b, k=0.02, rough=0.95)
        t.folds((40, 5, 40), 0.03, None, 2)
        t.lay(k, 180)
        k.ball((s * 1.00, 0.62, 3.52), 0.035, R, 8, 6, **matt)
    k.loft([[(x * 1.16, 0.80 + dy, 3.56 - 0.10 * abs(x) ** 6 + dz) for x in (-1, -0.97, -0.9, -0.5, 0, 0.5, 0.9, 0.97, 1)] for dy, dz in ((-0.15, -0.06), (-0.15, 0), (-0.13, 0.02), (0.13, 0.02), (0.15, 0), (0.15, -0.06))], Y, caps=False, **gloss)
    decal(k, 'warn', [(-1.04, 0.69, 3.581), (1.04, 0.69, 3.581), (1.04, 0.91, 3.581), (-1.04, 0.91, 3.581)], off=0.004, part=(0, 0, 1, 1))
    decal(k, 'plate2', [(-0.27, 0.73, 3.590), (0.27, 0.73, 3.590), (0.27, 0.865, 3.590), (-0.27, 0.865, 3.590)])
    # The crown over the windscreen, a tin visor under it.
    pts = [(-1.14, 2.94), (1.14, 2.94), (1.24, 3.06), (1.20, 3.20), (0.80, 3.26), (0.45, 3.31), (0.2, 3.43), (0, 3.48), (-0.2, 3.43), (-0.45, 3.31), (-0.80, 3.26), (-1.20, 3.20), (-1.24, 3.06)]
    k.cut(pts, [], 0.05, (0, 0, 3.22), (0, 0, 1), R, bevel=0.012, **gloss)
    sign(k, 'crown', [(x * 0.985, 2.945 + (y - 2.94) * 0.98) for x, y in pts], (-1.24, 2.94, 1.24, 3.48), 3.2475, rough=0.4)
    k.loft([[(x * 1.04, 2.93 - 0.10 * t - 0.02 * x * x, 3.22 + 0.24 * t) for x in (-1, -0.5, 0, 0.5, 1)] for t in (0, 0.5, 1)], G, caps=False, **gloss)
    for q in range(-5, 6):
        k.ball((q * 0.21, 2.985 - 0.0 * q * q, 3.262), 0.020, (0xd94f1f, 0xe7b428, 0x2f8a55)[q % 3], 8, 5, rough=0.2)
    for s in (-1, 1):
        wiper(k, (s * 0.62, 2.13, 3.305), (s * 0.20, 2.40, 3.235), (0, 0.02, 0.03))
    # A garland of marigolds inside the glass.
    n = 25
    for q in range(n):
        t = q / (n - 1) * 2 - 1
        i.ball((t * 0.95, 2.80 - 0.16 * (1 - (abs(t) * 2 % 1 * 2 - 1) ** 2), 3.07), 0.030, (0xe08a14, 0xc9560f, 0xe7b428)[q % 3], 7, 5, **matt)

    # The load body: posts and planks, painted panels between them.
    x0, y0, y1, za, zb = 1.15, 1.06, 2.42, -3.50, 1.46
    for q in range(9):
        k.box((0.245, 0.05, zb - za), (-1.0 + q * 0.25, 1.03, (za + zb) / 2), 0x5b4330, bevel=0.006, **matt)
    for z in [za + 0.15 + q * 0.78 for q in range(7)]:
        k.box((2.24, 0.11, 0.09), (0, 0.97, z), 0x3c2c20, bevel=0.01, **matt)
    N = 4
    step = (zb - za - 0.10) / N
    for s in (-1, 1):
        for q in range(7):
            h = (y1 - y0 - 0.02) / 7
            k.box((0.036, h - 0.006, zb - za), (s * (x0 - 0.01), y0 + h * (q + 0.5), (za + zb) / 2), WHITE, bevel=0.006, paint='accent', **gloss)
        for y in (y0 + 0.02, y1 + 0.02):
            k.box((0.085, 0.085, zb - za + 0.06), (s * (x0 + 0.012), y, (za + zb) / 2), Y, bevel=0.012, **gloss)
        for q in range(N + 1):
            z = za + 0.05 + q * step
            k.box((0.085, y1 - y0 + 0.12, 0.085), (s * (x0 + 0.02), (y0 + y1) / 2, z), Y, bevel=0.012, **gloss)
            for y in (y0 + 0.2, y1 - 0.2):
                k.cyl((s * (x0 + 0.064), y, z), (1, 0, 0), 0.016, 0.012, 0x4a4642, 7, rough=0.6, metal=0.5)
        for q in range(N):
            a, c = za + 0.05 + q * step + 0.055, za + 0.05 + (q + 1) * step - 0.055
            l, r = (c, a) if s > 0 else (a, c)
            X = s * (x0 + 0.014)
            decal(k, f'side{(q + (0 if s > 0 else 2)) % 4 + 1}', [(X, y0 + 0.075, l), (X, y0 + 0.075, r), (X, y1 - 0.035, r), (X, y1 - 0.035, l)], paint='accent', grid=2)
            # Hooks for the rope.
            k.tube([(s * (x0 + 0.05), y0 - 0.03, (a + c) / 2), (s * (x0 + 0.09), y0 - 0.06, (a + c) / 2), (s * (x0 + 0.09), y0, (a + c) / 2)], 0.009, 0x3a3634, 5, **matt)
    k.box((2.28, y1 - y0 + 0.5, 0.06), (0, (y0 + y1) / 2 + 0.25, zb), WHITE, bevel=0.01, paint='accent', **gloss)
    # The tailgate, where every truck speaks its mind.
    k.box((2.30, y1 - y0, 0.05), (0, (y0 + y1) / 2, za), Y, bevel=0.01, **gloss)
    decal(k, 'tail', [(1.10, y0 + 0.07, za - 0.027), (-1.10, y0 + 0.07, za - 0.027), (-1.10, y1 - 0.05, za - 0.027), (1.10, y1 - 0.05, za - 0.027)], grid=4)
    for s in (-1, 1):
        for y in (y0 + 0.14, y1 - 0.14):
            k.box((0.10, 0.07, 0.03), (s * 1.10, y, za - 0.035), 0x3a3634, bevel=0.008, rough=0.6, metal=0.4)
        k.tube([(s * 1.19, 1.5, za - 0.02), (s * 1.19, 1.28, za - 0.05), (s * 1.16, 1.12, za - 0.03)], 0.010, 0x3a3634, 4, smooth=2, **matt)
        k.box((0.28, 0.13, 0.05), (s * 0.90, 0.80, za - 0.10), 0x2a2a2b, bevel=0.01, **matt)
        lens(k, (s * 0.96, 0.80, za - 0.125), 0.052, TAIL, (0, 0, -1), dome=0.35, seg=12)
        k.cyl((s * 0.82, 0.80, za - 0.13), (0, 0, 1), 0.045, 0.03, AMBER, 12, rough=0.2)
    k.box((2.16, 0.13, 0.10), (0, 0.60, za - 0.06), Y, bevel=0.015, **gloss)
    decal(k, 'warn', [(1.06, 0.545, za - 0.111), (-1.06, 0.545, za - 0.111), (-1.06, 0.655, za - 0.111), (1.06, 0.655, za - 0.111)], off=0.003)
    decal(k, 'plate2', [(0.27, 0.72, za - 0.05), (-0.27, 0.72, za - 0.05), (-0.27, 0.855, za - 0.05), (0.27, 0.855, za - 0.05)])
    for s in (-1, 1):
        k.box((0.05, 0.28, 0.06), (s * 0.5, 0.76, za + 0.0), 0x2a2521, **matt)
    # The load, humped under a tarpaulin that is roped down and beginning to go at the folds.
    c = Clay(0.045)
    for z, h, w in ((-3.05, 0.56, 1.0), (-2.2, 0.74, 1.03), (-1.3, 0.66, 1.03), (-0.4, 0.80, 1.03), (0.45, 0.68, 1.03), (1.08, 0.58, 1.0)):
        c.ball((0.06 * math.sin(z * 3), y1 - 0.12, z), (w * 1.02, h, 0.62), 0x4d5440, k=0.25, rough=0.88)
    c.box((0, y1 + 0.02, (za + zb) / 2), (2.34, 0.20, zb - za + 0.04), 0.06, 0x4d5440, k=0.10, rough=0.88)
    c.box((0, y1 - 1.06, 0), (5, 2, 12), 0.01, 0, k=0.02, carve=True)
    c.folds((5, 7, 3.2), 0.075, None, 3)
    for z in (-3.0, -2.15, -1.3, -0.4, 0.45, 1.05):
        c.bump(lambda p, z=z: -0.028 * np.exp(-((p[:, 2] - z) / 0.035) ** 2))
    worn = lambda p, n_, cc, who: cc * (0.62 + 0.62 * vnoise(p * 3.1))[:, None] * (1 + 0.35 * (vnoise(p * 9) > 0.72))[:, None] + np.outer(0.05 * (ridges(p * _v((5, 7, 3.2)) + 3) > 0.80), (1, 0.95, 0.85))
    c.lay(k, 3400, worn)
    for z in (-3.0, -2.15, -1.3, -0.4, 0.45, 1.05):
        up_ = []
        for q in range(13):
            a = math.pi * q / 12
            # Lies on the sheet: walk in from outside until the clay is met.
            d = _v((math.cos(a), math.sin(a) * 0.9, 0))
            o = _v((0, y1 - 0.05, z))
            rs = np.arange(0.3, 1.5, 0.015)
            f_ = c.field(np.array([o + d * r for r in rs]))
            r = rs[np.argmax(f_ > 0)]
            up_.append(tuple(o + d * (r + 0.010)))
        k.tube([(x0 + 0.09, y0 - 0.04, z)] + up_ + [(-x0 - 0.09, y0 - 0.04, z)], 0.011, 0xa8946a, 5, rough=0.95)
    # Cab furniture, driver and the cleaner who calls the corners.
    i.box((1.95, 0.24, 0.34), (0, 1.92, 3.10), 0x3a2016, bevel=0.05, rough=0.5)
    steering(i, (-0.52, 2.06, 2.82), 0.26, -62)
    for x, w in ((-0.55, 0.56), (0.40, 0.95)):
        seat(i, (x, 1.38, 2.18), w, 0.66, 0x5a1f1c)
    i.box((2.0, 0.05, 1.7), (0, 1.02, 2.5), 0x161515, **matt)
    sitter(i, (-0.55, 1.50, 2.18), ((-0.32, 2.08, 2.74), (-0.72, 2.08, 2.74)), ((-0.42, 1.12, 2.9), (-0.68, 1.12, 2.9)), skin='brown', shirt=0xb9a37c, moustache=True, legs_=0x3a3a3c, rnd=2, fine=1.2)
    sitter(i, (0.58, 1.50, 2.20), ((0.98, 2.03, 2.45), (0.44, 1.60, 2.5)), skin='tan', shirt=0x7a2f2a, hat=0x35506a, rnd=3, f=0.95)
    done('truck', [(0.95, 2.45, 0.46, 0.26, 'wheel_truck'), (0.92, -1.85, 0.46, 0.46, 'wheel_truck')], k, g, i, 36000, 5200)


if want('truck'):
    truck()


# ---------------------------------------------------------------- the hill bus
def bus():
    k, g, i = Kit('bus'), Kit('bus_g'), Kit('bus_i')
    CREAM = 0xd9cfae
    keys = {
        -4.37: K(2.94, 1.02, 0.14, 1.50, 1.13, 1.1, 1.14, 0.60, 1.11, 0.04),
        -4.28: K(3.00, 1.06, 0.14, 1.50, 1.17, 1.1, 1.18, 0.56, 1.15, 0.06),
        -4.0: K(3.02, 1.07, 0.14, 1.50, 1.18, 1.1, 1.19, 0.55, 1.16, 0.07),
        3.9: K(3.02, 1.07, 0.14, 1.50, 1.18, 1.1, 1.19, 0.55, 1.16, 0.07),
        4.20: K(2.99, 1.06, 0.15, 1.50, 1.17, 1.1, 1.18, 0.55, 1.15, 0.06),
        4.34: K(2.90, 1.02, 0.15, 1.48, 1.14, 1.1, 1.155, 0.56, 1.12, 0.04),
        4.46: K(1.62, 1.03, 0.10, 1.44, 1.09, 1.1, 1.11, 0.58, 1.07, 0.02),
        4.50: K(1.46, 1.00, 0.10, 1.30, 1.05, 1.0, 1.07, 0.60, 1.03, 0.01),
    }
    b = Shell(keys, [-4.37, -4.34, -4.28, -4.15, -4.0, -3.2, -2.35, -1.5, -0.6, 0.3, 1.2, 2.1, 2.75, 3.4, 3.9, 4.06, 4.20, 4.28, 4.34, 4.36, 4.38, 4.40, 4.42, 4.44, 4.46, 4.48, 4.50])
    b.split(1.25, 'cream')
    # Eight windows down the right, seven and a door down the left. Most of the panes are slid open.
    bays = [-4.02 + q * 0.925 for q in range(8)]
    for s in (1, -1):
        for q, z in enumerate(bays):
            if s > 0 and q == 7:
                continue
            a, m, c = z, z + 0.42, z + 0.84
            shut = (q * 5 + (s > 0)) % 3 == 0
            for u, v, tag in ((a, m - 0.008, 'glass'), (m + 0.008, c, 'glass' if shut else 'hole')):
                b.cut(rounded([(u, 1.56), (v, 1.56), (v, 2.52), (u, 2.52)], 0.03), 'x', s, tag=tag, seal=0.016, deep=0.012)
    b.cut(rounded([(3.12, 0.62), (3.86, 0.62), (3.86, 2.60), (3.12, 2.60)], 0.05), 'x', 1, tag='hole', seal=0.02, deep=0.02)
    for x0, x1 in ((-1.015, -0.02), (0.02, 1.015)):
        b.cut(rounded([(x0, 1.64), (x1, 1.64), (x1 * 0.97, 2.55), (x0 * 0.97, 2.55)], 0.07), 'z', 1, seal=0.026, deep=0.012, near=lambda c: c.y > 1.5)
    b.cut(rounded([(-0.90, 1.62), (0.90, 1.62), (0.88, 2.44), (-0.88, 2.44)], 0.08), 'z', -1, seal=0.024, deep=0.012)
    b.cut(rounded([(-0.80, 2.62), (0.80, 2.62), (0.78, 2.87), (-0.78, 2.87)], 0.04), 'z', 1, tag='black', seal=0.02, deep=0.02, rim='rubber', near=lambda c: c.y > 2.5)
    for z in (2.75, -2.35):
        b.both(arch_(z, 0.56, 0.60), tag='hole', lip=0.03, arc=(z, 0.56, 0.60))
        well(k, z, 0.56, 0.61, 0.55, 1.14)
    for z0, z1 in ((-1.55, -0.55), (-0.45, 0.55), (0.65, 1.65), (-4.1, -3.1)):
        b.both(rounded([(z0, 0.66), (z1, 0.66), (z1, 1.00), (z0, 1.00)], 0.04), tag='paint', seal=0.007, deep=0.005, rim='gap')
    b.cut(rounded([(-0.72, 0.84), (0.72, 0.84), (0.70, 1.14), (-0.70, 1.14)], 0.05), 'z', 1, tag='black', seal=0.01, deep=0.03, rim='black')
    b.cut(rounded([(-0.95, 0.70), (0.95, 0.70), (0.95, 1.22), (-0.95, 1.22)], 0.05), 'z', -1, tag='paint', seal=0.007, deep=0.005, rim='gap')
    lining(b, k, g, dict(cream=(k, CREAM, gloss)))
    for s in (-1, 1):
        # Waist rail and lower rubbing strips follow the side, and the name runs between them.
        for y, h, col in ((1.47, 0.045, 0xa9a69a), (1.245, 0.035, 0xa9a69a)):
            k.box((0.022, h, 8.2), (s * 1.186, y, -0.05), col, bevel=0.007, rough=0.4, metal=0.6)
        q = [(s * 1.192, 1.275, 2.0 if s > 0 else -3.9), (s * 1.192, 1.275, -3.9 if s > 0 else 2.0), (s * 1.190, 1.445, -3.9 if s > 0 else 2.0), (s * 1.190, 1.445, 2.0 if s > 0 else -3.9)]
        decal(k, 'busside', q, off=0.004, part=(0, 0, 1, 1), grid=1)
        for q_, z in enumerate(bays):
            if s > 0 and q_ == 7:
                continue
            # Safety bars across each window.
            for y in (1.76, 1.94):
                k.tube([(s * 1.165, y, z - 0.01), (s * 1.165, y, z + 0.85)], 0.008, STEEL, 5, **steel)
        lens(k, (s * 0.86, 0.99, 4.495), 0.105)
        k.box((0.14, 0.09, 0.03), (s * 0.90, 0.79, 4.49), AMBER, bevel=0.012, y=s * 10, rough=0.2)
        lens(k, (s * 1.00, 1.05, -4.375), 0.060, TAIL, (0, 0, -1), dome=0.35, seg=12)
        k.cyl((s * 1.00, 0.90, -4.38), (0, 0, 1), 0.05, 0.03, AMBER, 12, rough=0.2)
        k.cyl((s * 1.00, 1.20, -4.38), (0, 0, 1), 0.05, 0.03, 0x8a1010, 12, rough=0.2)
        k.tube([(s * 1.08, 2.82, 4.30), (s * 1.33, 2.80, 4.60), (s * 1.34, 2.15, 4.62)], 0.014, 0x1a1b1c, 6, smooth=2, **plastic)
        k.box((0.22, 0.40, 0.06), (s * 1.34, 2.20, 4.62), 0x17181a, bevel=0.025, **plastic)
        k.box((0.19, 0.36, 0.006), (s * 1.34, 2.20, 4.588), 0x6f7f88, rough=0.04, metal=0.9)
        for z in (2.14, -3.0):
            k.box((0.34, 0.34, 0.014), (s * 0.95, 0.40, z), 0x141415, **matt)
        wiper(k, (s * 0.62, 1.62, 4.462), (s * 0.18, 2.02, 4.42), (0, 0.02, 0.03))
    for q in range(5):
        k.box((1.36, 0.022, 0.03), (0, 0.885 + q * 0.052, 4.487), 0xa9a69a, bevel=0.006, rough=0.4, metal=0.6)
    decal(k, 'busfront', [(-0.94, 1.235, 4.515), (0.94, 1.235, 4.515), (0.94, 1.54, 4.485), (-0.94, 1.54, 4.485)], off=0.012, grid=3)
    decal(k, 'busboard', [(-0.76, 2.645, 4.382), (0.76, 2.645, 4.382), (0.74, 2.85, 4.362), (-0.74, 2.85, 4.362)], off=0.006, glow=False)
    decal(k, 'busback', [(0.92, 1.26, -4.374), (-0.92, 1.26, -4.374), (-0.92, 1.54, -4.374), (0.92, 1.54, -4.374)], off=0.006)
    for z, y, s in ((4.56, 0.62, 1), (-4.43, 0.62, -1)):
        k.loft([[(x * 1.16, y + dy, z - s * 0.16 * abs(x) ** 6 + s * dz) for x in (-1, -0.97, -0.9, -0.5, 0, 0.5, 0.9, 0.97, 1)] for dy, dz in ((-0.12, -0.06), (-0.12, 0), (-0.09, 0.03), (0.09, 0.03), (0.12, 0), (0.12, -0.06))], 0x27282a, caps=False, **plastic)
    decal(k, 'plate3', [(-0.27, 0.55, 4.594), (0.27, 0.55, 4.594), (0.27, 0.685, 4.594), (-0.27, 0.685, 4.594)])
    decal(k, 'plate3', [(0.27, 0.80, -4.378), (-0.27, 0.80, -4.378), (-0.27, 0.935, -4.378), (0.27, 0.935, -4.378)], off=0.004)
    k.box((1.9, 0.05, 8.4), (0, 0.56, 0), 0x121213, **matt)
    for z in (2.75, -2.35):
        k.cyl((0, 0.48, z), (1, 0, 0), 0.08, 1.9, 0x1d1b1a, 10, **matt)
    k.cyl((-0.55, 0.42, -3.6), (0, 0, 1), 0.07, 1.0, 0x3d2f26, 10, **matt)
    # Ladder up the back to a rack of other people's luggage.
    for x in (0.62, 0.98):
        k.tube([(x, 0.60, -4.47), (x, 2.90, -4.47), (x, 3.16, -4.30), (x, 3.26, -4.02)], 0.014, STEEL, 6, smooth=2, **steel)
    for y in [0.72 + q * 0.27 for q in range(9)]:
        k.tube([(0.62, y, -4.47), (0.98, y, -4.47)], 0.011, STEEL, 5, **steel)
    for s in (-1, 1):
        k.tube([(s * 0.96, 3.26, -4.05), (s * 0.96, 3.26, 1.5)], 0.014, STEEL, 6, **steel)
        k.tube([(s * 0.96, 3.16, -4.05), (s * 0.96, 3.16, 1.5)], 0.010, STEEL, 5, **steel)
        for z in [-4.05 + q * 0.925 for q in range(7)]:
            k.tube([(s * 1.00, 2.98, z), (s * 0.96, 3.26, z)], 0.012, STEEL, 5, **steel)
    for z in (-4.05, 1.5):
        k.tube([(-0.96, 3.26, z), (0.96, 3.26, z)], 0.014, STEEL, 6, **steel)
    rnd = random.Random(4)
    z = -3.75
    for q, c in enumerate((0x5c2f24, 0x2e4658, 0x7a6b46, 0x454d33, 0x77302c, 0x56485e, 0x8a7f6a)):
        w = rnd.uniform(0.45, 0.72)
        h = rnd.uniform(0.28, 0.46)
        x = rnd.uniform(-0.32, 0.32)
        if q % 3 == 1:
            k.box((0.9, h * 0.8, w), (x, 3.09 + h * 0.4, z + w / 2), c, bevel=0.02, y=rnd.uniform(-7, 7), rough=0.5)
        else:
            bag(k, (x, 3.09 + h / 2, z + w / 2), (rnd.uniform(0.75, 1.1), h, w), c, rnd.uniform(-9, 9), q, 380, 0.11, 0.03)
        k.tube([(-0.96, 3.16, z + w / 2), (x - 0.48, 3.10 + h * 1.02, z + w / 2), (x + 0.48, 3.10 + h * 1.02, z + w / 2), (0.96, 3.16, z + w / 2)], 0.007, 0xb9a06a, 4, rough=0.95)
        z += w * 0.98
    # A spare tyre, naturally.
    k.lathe([(0.24, -0.11), (0.40, -0.13), (0.46, 0), (0.40, 0.13), (0.24, 0.11)], (-0.2, 3.20, 1.0), (0.05, 1, 0), 0x1a1a1b, 24, rough=0.93)
    # Inside: seats in twos, the driver behind his rail, and a full load of passengers.
    i.box((2.2, 0.06, 7.9), (0, 0.86, -0.1), 0x2a2622, **matt)
    i.box((2.05, 0.05, 7.9), (0, 2.90, -0.1), 0xa39a80, **matt)
    for q in range(8):
        z = -3.72 + q * 0.925
        for s in (-1, 1):
            if s > 0 and q == 7:
                continue
            if q == 7:
                continue
            i.box((0.84, 0.12, 0.40), (s * 0.70, 1.26, z), 0x2f4a3c, bevel=0.03, **matt)
            i.box((0.84, 0.62, 0.09), (s * 0.70, 1.56, z - 0.22), 0x2f4a3c, bevel=0.03, x=-8, **matt)
            i.tube([(s * 0.32, 1.86, z - 0.27), (s * 1.08, 1.86, z - 0.27)], 0.012, STEEL, 5, **steel)
    for s in (-1, 1):
        i.tube([(s * 0.34, 2.72, -3.9), (s * 0.34, 2.72, 3.2)], 0.014, STEEL, 5, **steel)
    shirts = [0x8c2f46, 0x39506b, 0xa8824a, 0x5a6a4a, 0xb9b2a0, 0x6a3f5c, 0x8f4a22, 0x2f5a5a, 0x9a9a98, 0x6d2a24]
    hats = [None, 'scarf', 'topi', None, 0x5a2a5e, None, 'topi', 'scarf', None, 0x28506a]
    n = 0
    for q in range(7):
        for s in (-1, 1):
            n += 1
            if n % 7 == 3:
                continue
            z = -3.72 + q * 0.925
            h = hats[n % 10]
            out = n % 4 == 0
            sitter(i, (s * 0.84, 1.33, z), (((s * 1.13, 1.64, z + 0.24), (s * 0.66, 1.50, z + 0.30)) if s > 0 else ((s * 0.66, 1.50, z + 0.30), (s * 1.13, 1.64, z + 0.24))) if out else None, skin=('wheat', 'tan', 'brown')[n % 3], shirt=shirts[n % 10], hat=h, woman=h == 'scarf', moustache=n % 5 == 2, rnd=n, f=0.93, fine=0.5)
    i.box((2.0, 0.22, 0.34), (0, 1.52, 4.12), 0x2a2825, bevel=0.05, **matt)
    steering(i, (-0.60, 1.74, 3.86), 0.26, -60)
    seat(i, (-0.62, 1.20, 3.30), 0.52, 0.62, 0x3a2b24)
    sitter(i, (-0.62, 1.31, 3.30), ((-0.42, 1.78, 3.80), (-0.80, 1.78, 3.80)), ((-0.5, 0.94, 3.95), (-0.75, 0.94, 3.95)), skin='tan', shirt=0x8a7a50, moustache=True, legs_=0x4a4232, rnd=5)
    i.tube([(-0.2, 1.72, 3.02), (-1.1, 1.72, 3.02)], 0.014, STEEL, 5, **steel)
    # The door stands folded back; the conductor hangs out of it by one hand.
    k.box((0.34, 1.90, 0.03), (1.03, 1.61, 3.12), WHITE, bevel=0.01, y=12, paint=True, **gloss)
    for q, y in enumerate((0.62, 0.90)):
        i.box((0.30 - q * 0.06, 0.035, 0.70), (1.03 - q * 0.16, y, 3.49), 0x55524c, bevel=0.008, **matt)
    k.tube([(1.185, 1.0, 3.14), (1.185, 2.3, 3.14)], 0.014, CHROME, 6, **chrome)
    m = i.m
    i.m = Matrix.Translation((0.93, 0.915, 3.52)) @ rot(0, 62, 0)
    j = standing_pose(0.98, arms=dict(elbow=(0.30, 1.50, 0.06), wrist=(0.33, 1.66, 0.16), held=True))
    legs(i, j, 0x4a4232, still=True, tris_=420, seed=4, f=0.98)
    top(i, j, 0x8a7a50, paint=False, still=True, tris_=620, seed=6, f=0.98)
    hands(i, j, 'brown', still=True, grip=0.9, tris_=70)
    head(i, j['head'], 'brown', moustache=True, tris_=600, page=(0, 0))
    for s in (1, -1):
        foot(i, two(j, 'ankle', s), 8, 'shoe', s, (0, 0))
    i.m = m
    for q in range(17):
        t = q / 8 - 1
        i.ball((t * 0.9, 2.52 - 0.13 * (1 - t * t), 4.24), 0.028, (0xe08a14, 0xc9560f)[q % 2], 7, 5, **matt)
    done('bus', [(1.02, 2.75, 0.48, 0.26, 'wheel_truck'), (0.97, -2.35, 0.48, 0.36, 'wheel_truck')], k, g, i, 46000, 5600)


if want('bus'):
    bus()


# ---------------------------------------------------------------- two wheels
def scooter():
    k, p = Kit('scooter'), Kit('scooter_p')
    gl = dict(paint=True, **gloss)
    c = Clay(0.012)
    q = dict(paint=True, rough=0.24)
    # Side panels swelling over the engine, sweeping up to the tail; a flat floor; the apron and its leg shield.
    c.ball((0, 0.60, -0.42), (0.165, 0.19, 0.36), 0xffffff, k=0.08, x=8, **q)
    c.ball((0, 0.70, -0.66), (0.115, 0.095, 0.24), 0xffffff, k=0.08, x=14, **q)
    c.ball((0, 0.52, -0.16), (0.140, 0.20, 0.13), 0xffffff, k=0.06, **q)
    c.box((0, 0.985, -0.45), (1, 0.42, 1.2), 0.01, 0, k=0.03, x=2, carve=True)
    c.box((0, 0.20, -0.55), (1, 0.42, 1.0), 0.01, 0, k=0.03, x=8, carve=True)
    f = lambda y: 0.445 - (y - 0.3) * 0.16
    s_ = Clay(0.012)
    s_.limb((0, 0.44, f(0.44) + 0.01), (0, 0.66, f(0.66) + 0.01), 0.150, 0.185, 0xffffff, k=0.05, flat=0.26, **q)
    s_.limb((0, 0.66, f(0.66) + 0.01), (0, 0.90, f(0.90) + 0.01), 0.185, 0.090, 0xffffff, k=0.05, flat=0.30, **q)
    s_.limb((0, 0.46, f(0.46) + 0.055), (0, 0.90, f(0.90) + 0.035), 0.055, 0.060, 0xffffff, k=0.10, **q)
    h = Clay(0.011)
    h.ball((0, 1.005, 0.335), (0.105, 0.075, 0.085), 0xffffff, k=0.04, **q)
    h.limb((-0.19, 1.035, 0.285), (0.19, 1.035, 0.285), 0.040, 0.040, 0xffffff, k=0.06, flat=0.8, across=(0, 1, 0), **q)
    m = Clay(0.011)
    m.ball((0, 0.40, 0.655), (0.070, 0.085, 0.215), 0xffffff, k=0.03, x=6, **q)
    m.ball((0, 0.225, 0.64), (0.052, 0.235, 0.235), 0, k=0.012, carve=True)
    for a, n in ((c, 1500), (s_, 900), (h, 500), (m, 480)):
        a.lay(k, n)
    k.box((0.33, 0.05, 0.40), (0, 0.305, 0.18), 0x1b1c1d, bevel=0.018, **plastic)
    k.box((0.27, 0.012, 0.34), (0, 0.335, 0.18), 0x2b2c2d, bevel=0.004, **matt)
    t = Clay(0.012)
    t.box((0, 0.80, -0.40), (0.25, 0.085, 0.72), 0.04, 0x201c1a, k=0.03, rough=0.62)
    t.ball((0, 0.855, -0.16), (0.13, 0.03, 0.13), 0, k=0.06, carve=True)
    t.lay(k, 420)
    lens(k, (0, 1.005, 0.412), 0.058, axis=(0, 0.05, 1))
    k.cyl((0, 1.075, 0.305), (0, 1, 0.35), 0.06, 0.02, 0x141516, 16, rough=0.2)
    k.box((0.19, 0.055, 0.05), (0, 0.715, -0.875), TAIL, bevel=0.015, rough=0.18, glow=True)
    for s in (-1, 1):
        k.box((0.045, 0.04, 0.05), (s * 0.118, 0.715, -0.865), AMBER, bevel=0.012, rough=0.2)
        k.box((0.045, 0.028, 0.05), (s * 0.155, 1.00, 0.335), AMBER, bevel=0.01, rough=0.2)
        k.cyl((s * 0.275, 1.045, 0.262), (1, 0, -0.16), 0.0175, 0.14, 0x141414, 9, **matt)
        k.tube([(s * 0.20, 1.055, 0.30), (s * 0.27, 1.06, 0.325), (s * 0.345, 1.045, 0.305)], 0.006, STEEL, 5, **steel)
        k.tube([(s * 0.17, 1.05, 0.29), (s * 0.235, 1.15, 0.28), (s * 0.27, 1.20, 0.275)], 0.0065, CHROME, 5, smooth=2, **chrome)
        k.ball((s * 0.30, 1.235, 0.28), (0.062, 0.043, 0.020), 0x151617, 12, 6, **plastic)
        k.ball((s * 0.30, 1.235, 0.266), (0.054, 0.036, 0.008), 0x6f7f88, 12, 5, rough=0.04, metal=0.9)
        k.tube([(s * 0.062, 0.225, 0.64), (s * 0.058, 0.52, 0.53)], 0.017, 0x8d8f92, 7, **steel)
        # Grab rail round the back, and crash bars like every family has.
        k.tube([(s * 0.13, 0.76, -0.52), (s * 0.155, 0.83, -0.76), (s * 0.06, 0.86, -0.87), (0, 0.86, -0.88)], 0.011, CHROME, 6, smooth=3, **chrome)
        k.tube([(s * 0.13, 0.28, 0.33), (s * 0.24, 0.30, 0.34), (s * 0.24, 0.50, 0.38), (s * 0.15, 0.56, 0.42)], 0.011, CHROME, 6, smooth=3, **chrome)
    k.box((0.13, 0.17, 0.34), (-0.11, 0.285, -0.50), 0x4a4b4d, bevel=0.03, rough=0.6, metal=0.4)
    k.cyl((0.165, 0.305, -0.62), (0, 0.10, 1), 0.052, 0.40, 0x3c3c3e, 12, bevel=0.015, rough=0.5, metal=0.4)
    k.box((0.02, 0.10, 0.26), (0.222, 0.315, -0.62), 0x8a8b8c, bevel=0.008, **steel)
    k.box((0.12, 0.24, 0.02), (0, 0.42, -0.885), 0x161617, bevel=0.006, x=-14, **plastic)
    decal(k, 'plate4', [(0.085, 0.43, -0.918), (-0.085, 0.43, -0.918), (-0.085, 0.53, -0.892), (0.085, 0.53, -0.892)], off=0.004)
    decal(k, 'plate4', [(-0.075, 0.475, 0.628), (0.075, 0.475, 0.628), (0.075, 0.525, 0.620), (-0.075, 0.525, 0.620)], off=0.004, part=(0, 0.3, 1, 0.55))
    k.cyl((0.0, 0.225, 0.64), (1, 0, 0), 0.02, 0.16, 0x5a5b5d, 8, **steel)
    # He rides; she sits sideways behind him, as grandmothers have always done, holding the shopping.
    j = seated_pose((0, 0.855, -0.24), ((0.275, 1.07, 0.235), (-0.275, 1.07, 0.235)), ((0.10, 0.42, 0.16), (-0.10, 0.42, 0.16)), lean=0.05, f=0.97, elbow=(0.6, -0.7, -0.3))
    legs(p, j, 0x2f3340, still=True, tris_=900, seed=2, r=(0.080, 0.064, 0.052))
    top(p, j, 0xb8b4a6, paint=False, still=True, tris_=1300, seed=3, hem=None, loose=0.006)
    hands(p, j, 'tan', still=True, grip=0.95, tris_=130)
    for s in (1, -1):
        foot(p, two(j, 'ankle', s), 6, 'shoe', s, (0, 0), 0.96)
    helmet(p, (j['head'][0], j['head'][1] + 0.005, j['head'][2]), 0x7a1f1c, False, 0.97)
    m0 = p.m
    p.m = m0 @ Matrix.Translation((0, 0.865, -0.56)) @ rot(0, 90, 0) @ Matrix.Translation((0, -0.865, 0.56))
    y = seated_pose((0, 0.865, -0.56), ((-0.05, 1.06, -0.24), (-0.235, 1.10, -0.36)), ((0.10, 0.42, -0.17), (-0.06, 0.42, -0.18)), lean=0.02, f=0.92, elbow=(0.6, -0.7, -0.3))
    S = 0x8f2f2a
    legs(p, y, S, still=True, tris_=700, seed=5, r=(0.088, 0.085, 0.085), f=0.95)
    d = Clay(0.013)
    d.limb((0, 0.90, -0.50), (0.02, 0.88, -0.20), 0.150, 0.130, S, k=0.06, flat=0.7, rough=0.85)
    d.limb((0.02, 0.86, -0.20), (0.02, 0.50, -0.16), 0.125, 0.155, S, k=0.06, flat=0.72, rough=0.85)
    d.folds((16, 5, 16), 0.020, None, 7)
    gold = lambda q_, n_, cc, who: np.where((np.abs(q_[:, 1] - 0.43) < 0.028)[:, None], np.array(hexlin(0xb98a2a)), cc) * (0.75 + 0.4 * vnoise(q_ * 9))[:, None]
    d.box((0, 0.2, 0), (3, 0.42, 3), 0.004, 0, k=0.006, carve=True)
    d.lay(p, 900, gold)
    top(p, y, 0xc9923a, paint=False, still=True, tris_=900, seed=6, f=0.92)
    hands(p, y, 'wheat', f=0.9, still=True, grip=0.7, tris_=110)
    head(p, y['head'], 'wheat', f=0.94, woman=True, hair='bun', grey=0x3a3633, page=(0, 0), tris_=900)
    headscarf(p, y['head'], S, False, 0.94)
    for s in (1, -1):
        foot(p, two(y, 'ankle', s), 6, 'sandal', s, (0, 0), 0.9, skin='wheat')
    p.m = m0
    bag(p, (0.17, 1.00, -0.40), (0.15, 0.24, 0.24), 0xa88b52, 4, 9, 220, 0.05)
    done('scooter', [(0, 0.64, 0.225, 0.11, 'wheel_thin'), (0, -0.62, 0.225, 0.12, 'wheel_thin')], k, None, p, 17000, 2600)


if want('scooter'):
    scooter()


_moto = []


def machine():
    """The player's own Classic, thinned out: everything but its wheels and the add-ons."""
    if not _moto:
        have = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=os.path.join(MODELS, 'classic350.glb'))
        new = [o for o in bpy.data.objects if o not in have]
        bpy.context.view_layer.update()
        keep = {'body': 7000, 'handlebar_fork': 3000, 'headlight': 420, 'glass': 120, 'taillight': 105, 'lever_left': 60, 'lever_right': 60, 'add_guard': 400}
        for o in new:
            if o.type != 'MESH' or o.name not in keep:
                continue
            m = o.modifiers.new('few', 'DECIMATE')
            m.ratio = min(1, keep[o.name] / tris(o))
            m.use_collapse_triangulate = True
            dg = bpy.context.evaluated_depsgraph_get()
            me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
            M = o.matrix_world
            R_ = M.to_3x3()
            V = [M @ v.co for v in me.vertices]
            uv = me.uv_layers[0].data
            col = me.color_attributes[0]
            cn = me.corner_normals
            vs, ns, cs, fs, su = [], [], [], [], []
            for f in me.polygons:
                row = []
                codes = [int((uv[li].uv[1]) // 2) for li in f.loop_indices]
                best = max(codes, key=codes.count)
                for li in f.loop_indices:
                    vi = me.loops[li].vertex_index
                    n = R_ @ Vector(cn[li].vector)
                    a = uv[li].uv
                    row.append(len(vs))
                    vs.append((V[vi].x, V[vi].z, -V[vi].y))
                    ns.append((n.x, n.z, -n.y))
                    cs.append(tuple(col.data[li if col.domain == 'CORNER' else vi].color[:3]))
                    r, mt = a[0], a[1]
                    # Headlamp glass is a light here; clock faces, mirrors and indicators are plain.
                    r = r - 6 if 6 <= r < 8 else 0.05 if 8 <= r < 10 else r - 10 if r >= 10 else r
                    su.append((min(0.95, max(0.05, r)) if r < 2 else r, min(0.95, max(0.02, mt - 2 * (codes[len(row) - 1]))) + 2 * best))
                fs.append(row)
            _moto.append((o.name, vs, fs, cs, ns, su))
        for o in new:
            bpy.data.objects.remove(o)
    return _moto


def laden():
    """The loaded motorcycle of a traveller going the other way. Kept apart from its two riders, so that it is only downloaded once; the game puts them together."""
    k = Kit('tourer_bike')
    for n, vs, fs, cs, ns, su in machine():
        if n in ('headlight', 'glass'):
            continue
        k.add(vs, fs, 0, cols=cs, normals=ns, surfs=su)
    lens(k, (0, 0.95, 0.655), 0.088, axis=(0, 0, 1))
    k.box((0.07, 0.05, 0.03), (0, 0.55, -1.03), TAIL, bevel=0.012, rough=0.18, glow=True)
    # Aluminium boxes, dented on every pass; a dry bag, a mat and a jerrycan.
    for s in (-1, 1):
        k.box((0.20, 0.36, 0.44), (s * 0.335, 0.64, -0.72), 0x8e9194, bevel=0.022, rough=0.42, metal=0.7)
        k.box((0.212, 0.035, 0.452), (s * 0.335, 0.80, -0.72), 0x6f7275, bevel=0.01, rough=0.42, metal=0.7)
        for z in (-0.86, -0.58):
            k.box((0.014, 0.10, 0.03), (s * 0.442, 0.79, z), 0x1a1a1b, bevel=0.004, **plastic)
        for y in (0.50, 0.78):
            k.tube([(s * 0.15, y, -0.45), (s * 0.235, y, -0.52), (s * 0.235, y, -0.95), (s * 0.12, y, -0.98)], 0.010, 0x1c1c1e, 5, **matt)
    c = Clay(0.016)
    c.limb((-0.27, 1.00, -0.78), (0.27, 1.00, -0.78), 0.145, 0.145, 0xa8501a, k=0.02, rough=0.45)
    c.folds((14, 5, 5), 0.018, lambda q: np.clip((np.abs(q[:, 0]) - 0.16) / 0.1, 0.15, 1), 3)
    c.lay(k, 700, lambda q, n, cc, who: cc * (0.8 + 0.35 * vnoise(q * 8))[:, None])
    k.cyl((0, 1.195, -0.80), (1, 0, 0), 0.075, 0.56, 0x35503c, 14, **matt)
    for x in (-0.17, 0.17):
        k.tube([(x, 0.84, -0.62), (x, 1.02, -0.625), (x, 1.20, -0.71), (x, 1.285, -0.80), (x, 1.19, -0.89), (x, 1.00, -0.94), (x, 0.84, -0.92)], 0.008, 0x141414, 5, smooth=2, **matt)
    # Prayer flags tied between the mirrors.
    for q, col in enumerate((0x2f62a8, 0xe4dfd0, 0xb23528, 0x2f7a4a, 0xd9a627)):
        x = -0.15 + q * 0.065
        k.add([(x, 1.165, 0.40), (x + 0.055, 1.165, 0.40), (x + 0.050, 1.10, 0.42), (x + 0.004, 1.10, 0.42)], [[0, 1, 2, 3]], col, **matt)
    k.tube([(-0.30, 1.20, 0.35), (0, 1.165, 0.40), (0.30, 1.20, 0.35)], 0.003, 0xc9b48a, 3, smooth=3, **matt)
    return k


def tourer(name, wave, k):
    """Who rides it. The second one has a hand up."""
    p = Kit(name)
    gr = (0.36, 1.09, 0.245)
    hl, hr = gr, (-gr[0], gr[1], gr[2])
    if wave:
        hr = (-0.46, 1.68, 0.16)
    j = seated_pose((0, 0.845, -0.25), (hl, hr), ((0.185, 0.375, 0.00), (-0.185, 0.375, 0.00)), lean=0.10, f=1.0, elbow=(0.75, -0.55, -0.35), spread=0.12)
    if wave:
        j['elbowR'] = tuple(bend(Vector((-0.168, 1.35, -0.15)), Vector(hr), 0.285, 0.255, Vector((-0.8, -0.6, 0))))
    legs(p, j, 0x23262b, still=True, tris_=1300, seed=2, r=(0.088, 0.070, 0.060))
    top(p, j, 0xffffff, paint='accent', still=True, tris_=1900, seed=3, loose=0.014, sleeve=(0.066, 0.058, 0.046), rough=0.8, deep=0.014)
    # Panels across a riding jacket, and gloves.
    for s in (1, -1):
        a = Vector(two(j, 'shoulder', s))
        b_ = Clay(0.012)
        b_.ball(tuple(a + Vector((0.030 * s, 0.022, 0))), (0.066, 0.052, 0.076), 0x1c1d1f, k=0.02, rough=0.8)
        e = Vector(two(j, 'elbow', s))
        b_.ball(tuple(e), (0.062, 0.070, 0.062), 0x1c1d1f, k=0.02, rough=0.8)
        b_.lay(p, 260)
        w = Vector(two(j, 'wrist', s))
        e2 = (w - e).normalized()
        to = tuple(w + e2 * 0.1) if (wave and s < 0) else (gr[0] * s + 0.03 * s, gr[1] - 0.02, gr[2] + 0.12)
        hand(p, tuple(w), to, 0x1a1a1c, s, (0, 0), 0.05 if (wave and s < 0) else 0.95, 1.12, 260)
        k_ = Vector(two(j, 'knee', s))
        g_ = Clay(0.012)
        g_.ball(tuple(k_ + Vector((0, 0.01, 0.025))), (0.066, 0.080, 0.060), 0x141516, k=0.02, rough=0.6)
        g_.lay(p, 150)
        foot(p, two(j, 'ankle', s), 6, 'boot', s, (0, 0), 1.04, col=0x17130f)
    helmet(p, (j['head'][0], j['head'][1] + 0.01, j['head'][2]), 0xd8d4c8, False)
    b2 = Clay(0.014)
    b2.box((0, 1.20, -0.30), (0.30, 0.42, 0.17), 0.05, 0x2b2f33, k=0.03, x=6, rough=0.85)
    b2.box((0, 1.12, -0.40), (0.22, 0.22, 0.07), 0.03, 0x33383d, k=0.02, x=6, rough=0.85)
    b2.folds((13, 9, 13), 0.014, None, 5)
    b2.lay(p, 520)
    done(name, [(0, 0.78, 0.335, 0.11, 'wheel_wire'), (0, -0.65, 0.325, 0.13, 'wheel_wire')], p, None, None, 8000, 1200, near=[k])
    return p


if want('tourer'):
    load = laden()
    sat = tourer('tourer', False, load)
    tourer('tourer_wave', True, load)
    done('tourer_bike', [], load, None, None, 16000, 2300, near=[sat])
    del SHOW['tourer_bike']



def dress(name, x, z=0.0, tag=''):
    """Stand a vehicle on its wheels at x for its portrait."""
    out = []
    for n in (name + tag,) + ((name + '_glass',) if not tag else ()) + (('tourer_bike' + tag,) if name.startswith('tourer') else ()):
        if n not in bpy.data.objects:
            continue
        o = bpy.data.objects[n].copy()
        bpy.context.scene.collection.objects.link(o)
        o.location = (x, -z, 0)
        if n.endswith('_glass'):
            o.data = o.data.copy()
            m = bpy.data.materials.get('pane') or bpy.data.materials.new('pane')
            m.use_nodes = True
            p = next(q for q in m.node_tree.nodes if q.type == 'BSDF_PRINCIPLED')
            p.inputs['Base Color'].default_value = (0.02, 0.03, 0.03, 1)
            p.inputs['Roughness'].default_value = 0.05
            p.inputs['Alpha'].default_value = 0.38
            m.surface_render_method = 'BLENDED'
            o.data.materials[0] = m
        out.append(o)
    for wx, wz, r, w, kind in SHOW[name]:
        for s in ((-1, 1) if wx else (1,)):
            if kind in bpy.data.objects:
                o = bpy.data.objects[kind].copy()
                bpy.context.scene.collection.objects.link(o)
                o.location = (x + s * wx, -(z + wz), r)
                o.scale = (w, r, r)
                out.append(o)
    return out


if '--no-pictures' not in sys.argv:
    for n in SHOW:
        a = dress(n, 0)
        big = n in ('truck', 'bus')
        preview(f't_{n}.png', a, az=38, el=10, size=(1100, 800), lens=75)
        preview(f't_{n}_b.png', a, az=212, el=10, size=(1100, 800), lens=75)
        f = dress(n, 0, tag='_far')
        for o in a:
            bpy.data.objects.remove(o)
        preview(f't_{n}_f.png', f, az=38, el=10, size=(600, 440), lens=75)
        for o in f:
            bpy.data.objects.remove(o)
if not ONLY:
    export('traffic.glb', obs, quant=13)
