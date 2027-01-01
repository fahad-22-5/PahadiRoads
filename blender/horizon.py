"""The mountains round each region as they really stand, seen from above the valley, for everything beyond the drawn land.

Heights are NASA's SRTM (tools/fetch-dem.mjs). Between its 30-metre points, gullies and buttresses are grown by noise that
follows the fall of the slope. Snow and forest settle by height and steepness.
  horizon_c.ktx2, horizon_<region>_c.ktx2   colour, and how much sky the ground hides
  horizon_n.ktx2, horizon_<region>_n.ktx2   which way it faces, and how far off it is
Across: once round from the road's direction. Up: sine of the angle above level, LOW to HIGH.

   blender/run.sh horizon -- spiti
"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scankit import *

LOW, HIGH = -0.05, 0.30
NEAR = 5500.0
# eye: metres above the sea. ahead: where the road points, degrees from north. lift: how much taller than life.
# snow, wood, meadow: the heights between which each comes in or gives out.
PLACES = dict(
    # The road runs up the Parvati valley: a little south of east.
    kasol=dict(W=8192, FAR=52000.0, K=3, eye=2750, ahead=104, lift=1.0, snow=(3900, 4700), wood=(3700, 3150), meadow=(4300, 3700),
               rock=(0.135, 0.122, 0.112), grass=(0.115, 0.112, 0.058), tree=(0.022, 0.034, 0.022)),
    # Cold desert: banded ochre, grey and violet, and snow only on the heads of the hills.
    spiti=dict(W=8192, FAR=52000.0, K=3, eye=4350, ahead=318, lift=1.15, snow=(5250, 5950), wood=(0, -1), meadow=(4700, 3900),
               rock=(0.205, 0.158, 0.118), grass=(0.200, 0.158, 0.098), tree=(0.05, 0.05, 0.03), beds=1.0),
    sikkim=dict(W=8192, FAR=56000.0, K=2, eye=3450, ahead=330, lift=1.2, cling=(2.6, 1.4), snow=(4250, 4950), wood=(4050, 3400), meadow=(4600, 4000),
                rock=(0.105, 0.105, 0.104), grass=(0.085, 0.100, 0.045), tree=(0.016, 0.032, 0.020)),
    # Kangchenjunga stands a little left of the road, as large as a long lens makes it.
    darjeeling=dict(W=8192, FAR=60000.0, K=2, eye=3950, ahead=26, lift=1.5, cling=(3.4, 1.7), snow=(4400, 5000), wood=(4000, 3500), meadow=(4500, 4000),
                    rock=(0.120, 0.112, 0.108), grass=(0.080, 0.100, 0.040), tree=(0.016, 0.032, 0.020)),
    # A tableland cut by gorges.
    meghalaya=dict(W=4096, FAR=52000.0, K=3, eye=1050, ahead=350, lift=1.8, snow=(9000, 9900), wood=(1800, 1350), meadow=(9000, 8000),
                   rock=(0.110, 0.104, 0.088), grass=(0.062, 0.088, 0.030), tree=(0.018, 0.038, 0.018)),
    # Grass on the tops, evergreen shola in the folds, bare domes of gneiss.
    munnar=dict(W=4096, FAR=52000.0, K=3, eye=1500, ahead=335, lift=1.35, snow=(9000, 9900), wood=(2350, 1700), meadow=(9000, 8000),
                rock=(0.112, 0.102, 0.094), grass=(0.074, 0.096, 0.032), tree=(0.020, 0.040, 0.018)),
)
want = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
if len(want) != 1:
    # Each place wants the whole of the memory, so they go one after another.
    import subprocess
    for name in want or PLACES:
        subprocess.run([bpy.app.binary_path, '--background', '--factory-startup', '--python', __file__, '--', name])
    sys.exit()
PLACE = want[0]
P = PLACES[PLACE]
W, H = P['W'], 512
FAR, EYE, AHEAD = P['FAR'], float(P['eye']), math.radians(P['ahead'])

reset()
d = os.path.join(SCANS, 'dem', PLACE)
w = json.load(open(os.path.join(d, 'where.json')))
r, n = w['r'], 2 ** w['z']
Z = np.zeros((256 * (2 * r + 1),) * 2, np.float32)
for i in range(-r, r + 1):
    for j in range(-r, r + 1):
        a = np.round(read(os.path.join(d, f"{w['x'] + i}_{w['y'] + j}.png"))[::-1] * 255)
        Z[(j + r) * 256:(j + r + 1) * 256, (i + r) * 256:(i + r + 1) * 256] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
# The radar left a few towers where it lost the ground.
mid = np.median(np.stack([np.roll(Z, (a, b), (0, 1)) for a in (-2, 0, 2) for b in (-2, 0, 2)]), 0)
Z = np.where(np.abs(Z - mid) > 260, mid, Z)
del mid
CELL = 40075016.7 * math.cos(math.radians(w['lat'])) / n / 256
x0 = ((w['lon'] + 180) / 360 * n - w['x'] + r) * 256
y0 = ((1 - math.asinh(math.tan(math.radians(w['lat']))) / math.pi) / 2 * n - w['y'] + r) * 256
print(f'KIT heights {Z.min():.0f} to {Z.max():.0f} m, {CELL:.1f} m apart')

# ---- finer than the survey: spurs and gullies that run down the slope, on a grid three times as fine
K = P['K']
idx = np.arange(Z.shape[0] * K) / K
lo = np.clip(np.floor(idx).astype(int), 0, Z.shape[0] - 2)
f = (idx - lo).astype(np.float32)
f = f * f * (3 - 2 * f) * 0.4 + f * 0.6
fine = Z[lo] * (1 - f[:, None]) + Z[lo + 1] * f[:, None]
fine = fine[:, lo] * (1 - f[None]) + fine[:, lo + 1] * f[None]
S = fine.shape[0]
C = CELL / K
rng = np.random.default_rng(8)


def smooth_noise(cells):
    g = rng.random((cells + 3, cells + 3), np.float32)
    q = np.arange(S) / S * cells
    i = q.astype(int)
    t = (q - i).astype(np.float32)
    t = t * t * (3 - 2 * t)
    a = g[i] * (1 - t[:, None]) + g[i + 1] * t[:, None]
    return a[:, i] * (1 - t[None]) + a[:, i + 1] * t[None]


gy, gx = np.gradient(fine, C)
steep = np.sqrt(gx * gx + gy * gy)
rough = np.clip(steep * 1.3 - 0.25, 0, 1.3)
extent = S * C
for size, tall in ((420, 95), (190, 46), (85, 22), (40, 10)):
    q = 1 - np.abs(smooth_noise(int(extent / size)) * 2 - 1)
    fine += (q * q - 0.35) * tall * rough
gy, gx = np.gradient(fine, C)
steep = np.sqrt(gx * gx + gy * gy).astype(np.float32)


def look(a, px, py):
    i, j = np.clip(px.astype(int), 0, S - 2), np.clip(py.astype(int), 0, S - 2)
    u, v = np.clip(px - i, 0, 1), np.clip(py - j, 0, 1)
    return (a[j, i] * (1 - u) + a[j, i + 1] * u) * (1 - v) + (a[j + 1, i] * (1 - u) + a[j + 1, i + 1] * u) * v


# ---- walk outwards; whatever stands above everything nearer is seen
turn = (np.arange(W) + 0.5) / W * TAU
# Looking along the road, x runs to the left, so turning towards +x is turning north from east.
bearing = AHEAD - turn
ex, ny = np.sin(bearing), np.cos(bearing)
rows = (np.arange(H) + 0.5) / H * (HIGH - LOW) + LOW
dist = np.zeros((H, W), np.float32)
top = np.full(W, -1.0)
t = NEAR
while t < FAR:
    px, py = x0 * K + ex * t / C, y0 * K - ny * t / C
    inside = (px > 1) & (px < S - 2) & (py > 1) & (py < S - 2)
    z = (look(fine, px, py) - EYE - t * t / (2 * 6371000 * 1.15)) * P['lift']
    # The nearest hills rise from below, or the first of them would be a wall as wide as itself.
    z = lerp(-0.09 * t, z, float(step(NEAR, NEAR * 1.7, t)))
    s = np.where(inside, z / np.sqrt(z * z + t * t), -1)
    up = s > top
    if up.any():
        c = np.where(up)[0]
        a = np.clip(np.ceil((top[c] - LOW) / (HIGH - LOW) * H - 0.5), 0, H).astype(int)
        b = np.clip(np.ceil((s[c] - LOW) / (HIGH - LOW) * H - 0.5), 0, H).astype(int)
        for k in np.where(b > a)[0]:
            dist[a[k]:b[k], c[k]] = t
        top[c] = s[c]
    t += max(9.0, t * 0.0011)
hit = dist > 0
px, py = x0 * K + ex[None] * dist / C, y0 * K - ny[None] * dist / C
alt = look(fine, px, py)
g_e, g_s = look(gx, px, py), look(gy, px, py)
st = np.sqrt(g_e ** 2 + g_s ** 2)
# Game axes: z along the road, x to its left.
fe, fn = math.sin(AHEAD), math.cos(AHEAD)
le, ln = math.sin(AHEAD - TAU / 4), math.cos(AHEAD - TAU / 4)
e, s_ = -g_e, g_s
N = np.stack([e * le + s_ * ln, np.ones_like(e), e * fe + s_ * fn], -1)
N /= np.linalg.norm(N, axis=-1, keepdims=True)

grain = look(smooth_noise(int(extent / 60)), px, py)
blot = look(smooth_noise(int(extent / 700)), px, py)
north = np.clip(g_s / np.maximum(st, 0.2) * -1, -1, 1)
snow = step(*P['snow'], alt + (blot - 0.5) * 900 - north * 260) * step(*P.get('cling', (1.75, 1.0)), st + (grain - 0.5) * 0.55)
wood = step(*P['wood'], alt + (blot - 0.5) * 600) * step(1.7, 1.1, st + (grain - 0.5) * 0.4)
meadow = step(*P['meadow'], alt + (blot - 0.5) * 500) * step(1.2, 0.8, st)
rock = np.array(P['rock']) * (0.65 + 0.7 * grain)[..., None]
if P.get('beds'):
    # Old sea floor, tilted: each bed its own colour, right across a mountainside.
    lie = alt + (px - py) * C * 0.10 + blot * 260
    band = np.stack([np.sin(lie / q + k) for k, q in enumerate((61.0, 143.0, 27.0))], -1) @ np.array([0.45, 0.4, 0.15])
    rock = rock * (1 + 0.30 * band)[..., None] * (1 + np.stack([band * 0.05, band * 0, -band * 0.12], -1))
c = rock
c = lerp(c, np.array(P['grass']) * (0.75 + 0.5 * grain)[..., None], meadow)
c = lerp(c, np.array(P['tree']) * (0.6 + 0.8 * grain)[..., None], wood)
c = lerp(c, np.array([0.80, 0.82, 0.86]) * (0.9 + 0.1 * grain)[..., None], snow)
# Hollows see less of the sky.
hollow = fine - blur(fine[::K, ::K], 9).repeat(K, 0).repeat(K, 1)[:S, :S]
c = c * (0.62 + 0.38 * step(-90, 60, look(hollow.astype(np.float32), px, py)))[..., None]
for k in range(W):
    seen = np.where(hit[:, k])[0]
    if len(seen) and seen[-1] + 1 < H:
        c[seen[-1] + 1:, k] = c[seen[-1], k]
        N[seen[-1] + 1:, k] = N[seen[-1], k]
        dist[seen[-1] + 1:, k] = dist[seen[-1], k]
print(f'KIT skyline {np.percentile(top, (5, 50, 95)).round(3)}')
NAME = 'horizon' if PLACE == 'kasol' else f'horizon_{PLACE}'
leave(f'{NAME}_c', np.concatenate([encode(np.clip(c, 0, 1)), hit[..., None].astype(float)], -1), True, quality=200)
far = np.clip(np.log(np.maximum(dist, NEAR) / NEAR) / math.log(FAR / NEAR), 0, 1)
leave(f'{NAME}_n', np.stack([N[..., 0] * 0.5 + 0.5, N[..., 2] * 0.5 + 0.5, far], -1), False, rdo=2.0)
