"""Scanned odds and ends (CC0, listed in CREDITS.md) thinned out for the stalls and verandas: gas bottles, plastic chairs, pots.

Leaves their shapes in assets_source/baked/wares.json for house_tools.ware(), and one sheet with all their pictures, the
signboards (painted by tools/signs.html) and the shop goods (tools/livery.html) for tools/ktx2.mjs.
Where each picture lies is in tools/wares.json.
"""
import sys, os, glob
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scankit import *
from helpers import tris

# name: scan, picture, how many triangles, which objects to leave out
LIST = dict(
    chair=('plastic_monobloc_chair_01', '', 460, ''), gas=('propane_tank', '', 280, ''), bench=('painted_wooden_bench', '', 300, ''), drum=('Barrel_02', '', 220, ''),
    barrel=('barrel_03', '', 200, ''), box=('wooden_crate_02', '', 200, 'lid'), pot=('brass_pot_01', '', 220, ''), pan=('brass_pot_02', '', 170, ''),
    basket=('wicker_basket_02', '', 200, 'lid'), can=('plastic_jerrycan', '', 260, ''), tyre=('old_tyre', '', 280, ''),
    stool=('wooden_stool_02', '', 180, ''), bucket=('wooden_bucket_01', '', 200, 'handle'), cement=('cement_bag', '', 150, ''), carton=('cardboard_box_01', '', 120, ''),
    planter=('planter_pot_clay', '', 150, ''), oil=('oil_tin', '', 130, 'handle'), suitcase=('vintage_suitcase', '_01', 220, '_02'), fusebox=('utility_box_02', '', 160, ''),
)
where = json.load(open(os.path.join(ROOT, 'tools', 'wares.json')))
PAINTED = os.path.join(ROOT, 'assets_source', 'painted')
N = 2048
sheet = np.zeros((N, N, 3))


def put(name, a):
    x, y, w, h = where[name]
    sheet[N - y - h:N - y, x:x + w] = a


shapes = {}
for name, (src, part, limit, drop) in LIST.items():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    home = os.path.join(SCANS, 'mod', src)
    bpy.ops.import_scene.gltf(filepath=glob.glob(os.path.join(home, '*.gltf'))[0])
    obs = [o for o in bpy.data.objects if o.type == 'MESH' and not (drop and drop in o.name)]
    have = sum(tris(o) for o in obs)
    v, f, t, n = [], [], [], []
    x, y, w, h = where[name]
    for o in obs:
        m = o.modifiers.new('weld', 'WELD')
        m.merge_threshold = 0.0004
        m = o.modifiers.new('few', 'DECIMATE')
        m.ratio = min(1, limit / have)
        m.use_collapse_triangulate = True
        e = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
        me = e.to_mesh()
        uv = me.uv_layers.active.data
        turn = o.matrix_world.to_3x3()
        base = len(v)
        for p in me.vertices:
            q = o.matrix_world @ p.co
            v.append([round(q.x, 4), round(q.z, 4), round(-q.y, 4)])
        nor = [None] * len(me.vertices)
        for p in me.vertices:
            q = (turn @ p.normal).normalized()
            n.append([round(q.x, 3), round(q.z, 3), round(-q.y, 3)])
        for p in me.polygons:
            f.append([base + i for i in p.vertices])
            t.append([[round((x + 1.5 + min(1, max(0, uv[l].uv[0])) * (w - 3)) / N, 5), round((y + 1.5 + (1 - min(1, max(0, uv[l].uv[1]))) * (h - 3)) / N, 5)] for l in p.loop_indices])
    a = np.array(v)
    mid = (a.min(0) + a.max(0)) / 2
    a -= [mid[0], a[:, 1].min(), mid[2]]
    shapes[name] = dict(v=a.round(4).tolist(), f=f, t=t, n=n, size=(a.max(0) - a.min(0)).round(3).tolist())
    pic = lambda kind: next(p for p in glob.glob(os.path.join(home, 'textures', '*')) if part + '_' + kind in os.path.basename(p))
    c = read(pic('diff'), w).astype(np.float64)
    ao = read(pic('arm'), w).astype(np.float64)[..., :1]
    put(name, c * (0.55 + 0.45 * ao))
    print('KIT ware', name, len(f), shapes[name]['size'])
json.dump(shapes, open(os.path.join(BAKED, 'wares.json'), 'w'))

for file, names in (('signs.png', 'kitchen mural deodar trout rooms parvati batasia wifi kanchan omelette tashi khasi momo kerala frieze'), ('livery.png', 'tin sack calendar chips menu soap cloth')):
    im = read(os.path.join(PAINTED, file))
    for name in names.split():
        x, y, w, h = where[name]
        put(name, im[N - y - h:N - y, x:x + w])
leave('wares_c', sheet, True, top=True, quality=190)
