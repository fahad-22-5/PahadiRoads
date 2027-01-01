"""Ground, rock, road, timber and plaster from photographed surfaces (CC0, listed in CREDITS.md).

Colour carries its own crevice shading; the second picture holds slope in x and y, and height.
src/render/means.json records the average colour of each, which the shaders divide by.
"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scankit import *

# name: scan, how much of its colour to keep (0 grey - 1), multiply, contrast of broad light and dark, relief strength
LIST = dict(
    grass=('leafy_grass', 1.0, (0.86, 1.0, 0.80), 0.8, 1.0),
    forest=('sparse_grass', 0.85, (1.35, 1.15, 1.5), 0.9, 1.0),
    soil=('forest_ground_04', 0.85, (1.0, 1.0, 1.0), 0.6, 1.0),
    rock=('rock_face_03', 0.62, (1.0, 1.0, 1.0), 0.8, 1.0),
    cobble=('ganges_river_pebbles', 1.0, (1.0, 1.0, 1.0), 1.0, 1.0),
    asphalt=('asphalt_02', 0.7, (1.0, 0.97, 0.98), 0.7, 1.0),
    wood=('weathered_brown_planks', 0.9, (1.0, 1.0, 1.0), 0.8, 1.0),
    bark=('pine_bark', 0.55, (0.95, 0.95, 0.95), 0.7, 1.0),
    plaster=('worn_mossy_plasterwall', 0.8, (1.0, 1.0, 1.0), 0.85, 1.0),
    pale=('asphalt_04', 0.7, (1.0, 0.99, 0.95), 0.8, 1.0),
    gravel=('rocky_trail', 0.8, (1.0, 1.0, 1.0), 0.7, 1.0),
    broad=('aerial_asphalt_01', 0.25, (1.0, 1.0, 0.95), 1.0, 1.0),
    stone=('stacked_stone_wall', 0.7, (1.0, 1.0, 1.02), 0.8, 1.0),
    leather=('brown_leather', 1.0, (1.0, 1.0, 1.0), 0.6, 1.0),
    denim=('denim_fabric', 1.0, (1.0, 1.0, 1.0), 0.6, 1.0),
    tin=('worn_corrugated_iron', 0.9, (1.0, 1.0, 1.0), 0.8, 1.0),
    slate=('roof_slates_02', 0.7, (1.0, 1.0, 1.03), 0.8, 1.0),
)
# How finely each is packed. The road and the ground under it get the most; cloth is only ever seen in small patches.
QUALITY = dict(denim=90, leather=90, tin=130, slate=130, cobble=150, wood=150, plaster=150, bark=150, broad=150)
want = [a for a in sys.argv[sys.argv.index('--') + 1:]] if '--' in sys.argv else []
reset()
where = os.path.join(ROOT, 'src', 'render', 'means.json')
means = json.load(open(where)) if os.path.exists(where) else {}
for name, (src, sat, mul, broad, bump) in LIST.items():
    if want and name not in want:
        continue
    c = decode(scan(src, 'diff').astype(np.float64))
    ao = scan(src, 'ao')
    n = scan(src, 'nor').astype(np.float64) * 2 - 1
    d = scan(src, 'disp').astype(np.float64)[..., 0]
    g = c @ np.array([0.2126, 0.7152, 0.0722])
    c = (g[..., None] + (c - g[..., None]) * sat) * np.array(mul)
    # Large light and dark patches are what gives a repeat away.
    lum = c.mean(-1)
    c *= ((lum.mean() / np.maximum(blur(lum, 200), 1e-3)) ** (1 - broad))[..., None]
    if ao is not None:
        c *= (0.35 + 0.65 * ao[..., :1])
    d = d - blur(d, 260) * 0.8
    lo, hi = np.percentile(d, (0.5, 99.5))
    d = np.clip((d - lo) / max(hi - lo, 1e-5), 0, 1)
    nn = np.stack([n[..., 0] * bump * 0.5 + 0.5, n[..., 1] * bump * 0.5 + 0.5, d], -1)
    leave(f'{name}_c', encode(c), True, quality=QUALITY.get(name, 200))
    leave(f'{name}_n', halve(nn), False, rdo=1.6 if name in ('asphalt', 'pale', 'rock', 'gravel') else 4.0)
    means[name] = [round(float(v), 4) for v in np.clip(c, 0, 1).reshape(-1, 3).mean(0)]
json.dump(means, open(where, 'w'), indent=0)
print('KIT means', means)
