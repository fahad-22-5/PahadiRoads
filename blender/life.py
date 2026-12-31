"""Dogs, goats, yaks and the people of the hills. Each under 1,500 triangles.

Coats and clothes marked as paint take a colour of their own in the game. Legs hang free below the hip.
"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from helpers import *
from life_tools import *

reset()
COAT[:] = [0xb9a48c, 0x9a3028]
obs = []


def done(k, lim=1500, **kw):
    o = k.build(**{**dict(ao=0.35, ao_dist=0.35, smooth_angle=60), **kw})
    budget(o.name, [o], lim)
    obs.append(o)


def horns(k, at, s0, pts, r, col=0x4a4038):
    for s in (-1, 1):
        k.tube([(at[0] + s * x, at[1] + y, at[2] + z) for x, y, z in pts], [r, r * 0.75, r * 0.2], col, 6, smooth=2, rough=0.5)


k, n, hz, y = beast('yak', 1.8, 0.72, 0.86, (0.16, 0.36), 0.22, 0.045, WHITE, hump=0.12, hair=0.26, tail=(0.0, 0.1, -0.5, 0.08, 1.6, 1), detail=0.8)
horns(k, tuple(n + Vector((0, hz * 0.55, 0))), 1, ((0.09, 0.0, 0), (0.28, 0.06, 0.0), (0.3, 0.3, 0.08)), 0.032)
# Saddle cloth and red wool tassels: it carries tents over the pass.
k.loft([[(math.cos(a) * 0.40, y + math.sin(a) * 0.49, z) for a in [math.radians(d) for d in range(-10, 191, 20)]] for z in (-0.34, 0.24)], 0xa3262a, caps=False, **cloth)
k.loft([[(math.cos(a) * 0.405, y + math.sin(a) * 0.495, z) for a in [math.radians(d) for d in range(-10, 191, 20)]] for z in (-0.26, -0.16)], 0xe5b030, caps=False, **cloth)
for s in (-1, 1):
    k.ball(tuple(n + Vector((s * hz * 1.0, -0.02, 0))), (0.035, 0.08, 0.035), 0xc22a2a, 6, 5, **cloth)
done(k)

k, n, hz, y = beast('dog', 0.62, 0.36, 0.24, (0.19, 0.1), 0.1, 0.021, WHITE, tail=(0.24, 0.06, 0.34, -0.06, 0.6), muzzle=0x1a1412, detail=0.85)
for s in (-1, 1):
    k.lathe([(0.032, 0), (0.0, 0.085)], tuple(n + Vector((s * 0.045, 0.05, 0.0))), (s * 0.25, 1, 0.1), WHITE, 6, rough=0.9, paint=True)
done(k)

for name, wool in (('goat', False), ('sheep', True)):
    k, n, hz, y = beast(name, 0.78, 0.4, 0.42 if wool else 0.34, (0.26, 0.12), 0.115, 0.022, WHITE, tail=(0.12, 0.05, 0.06, 0.09, 0.7), muzzle=0x2b211c, detail=0.8)
    if wool:
        # Fleece, in lumps.
        rnd = random.Random(3)
        for i in range(9):
            a = rnd.uniform(-0.5, math.pi + 0.5)
            k.ball((math.cos(a) * 0.13, y + math.sin(a) * 0.12, rnd.uniform(-0.3, 0.26)), (0.12, 0.12, 0.13), WHITE, 7, 5, rough=0.98, paint=True)
    else:
        horns(k, tuple(n + Vector((0, hz * 0.5, 0))), 1, ((0.03, 0, 0), (0.06, 0.12, -0.05), (0.1, 0.18, -0.16)), 0.018)
        k.tube([tuple(n + Vector((0, -hz * 0.8, hz * 1.2))), tuple(n + Vector((0, -hz * 1.9, hz * 1.0)))], [0.022, 0.004], WHITE, 5, rough=0.95, paint=True)
    done(k)


# ---- people
def staff(k):
    k.tube([(0.31, 0.02, 0.26), (0.315, 0.9, 0.18), (0.3, 1.5, 0.12)], 0.014, 0x6b4a2e, 5, rough=0.85)


def basket(k):
    """A cane basket for tea leaves, hung from a band over the forehead."""
    k.lathe([(0.10, 0), (0.2, 0.42), (0.215, 0.44), (0.18, 0.43)], (0, 0.86, -0.32), (0, 1, 0), 0xb28a4e, 12, rough=0.9)
    k.ball((0, 1.28, -0.32), (0.185, 0.07, 0.185), 0x5f8a35, 10, 5, rough=0.9)
    for s in (-1, 1):
        k.tube([(s * 0.14, 1.27, -0.22), (s * 0.12, 1.48, -0.02), (s * 0.03, 1.545, 0.115)], 0.012, 0xd9c08a, 4, **cloth)


def satchel(k):
    k.box((0.27, 0.32, 0.13), (0, 1.0 * 0.78, -0.2), 0x24407a, bevel=0.035, **cloth)
    for s in (-1, 1):
        k.tube([(s * 0.09, 0.9, -0.14), (s * 0.095, 1.0, -0.02), (s * 0.095, 0.93, 0.1), (s * 0.09, 0.72, 0.13)], 0.014, 0x24407a, 4, **cloth)


def apron(k):
    k.box((0.27, 0.56, 0.02), (0, 0.84, 0.158), 0xd9cfb8, x=-3, bevel=0.005, **cloth)
    k.box((0.07, 0.3, 0.02), (0.13, 1.28, 0.12), 0xc33b2c, x=8, **cloth)


done(standing('man', cap='pahadi', legs=0x4a4238))
done(standing('shepherd', cap='pahadi', legs=0x8b8172, shawl=0x8f8576, beard=0x8b867e, robe=0x9a917f, hem=0.55, extra=staff, arm_out=0.25), 1600)
done(standing('picker', tall=1.55, legs=0x7b2f3a, robe=True, hem=0.2, scarf='accent', extra=basket, skin=SKIN[0]), 1600)
done(standing('monk', cap=None, robe=0x7a1f22, legs=0x7a1f22, hem=0.12, shawl=0x8a2526, skin=SKIN[1]), 1500)
done(standing('child', tall=1.18, legs=0x2c3654, scarf=None, cap='wool', extra=satchel), 1500)
done(standing('chaiwala', legs=0x3d3a36, robe=True, hem=0.7, cap='wool', extra=apron, arm_out=0.7, skin=SKIN[2]), 1500)

if '--no-pictures' not in sys.argv:
    def line(names, gap):
        x, out = 0, []
        for n in names:
            o = bpy.data.objects[n]
            o.rotation_euler = (0, 0, math.radians(-38))
            o.location = (x, 0, 0)
            x += gap
            out.append(o)
        return out
    preview('life_beasts.png', line(['yak', 'goat', 'sheep', 'dog'], 1.75), az=0, el=9, size=(1700, 560), lens=80)
    preview('life_people.png', line(['man', 'shepherd', 'picker', 'monk', 'child', 'chaiwala'], 1.0), az=0, el=6, size=(1500, 640), lens=80)
    for o in obs:
        o.rotation_euler = (0, 0, 0)
        o.location = (0, 0, 0)
export('life.glb', obs, quant=12)
