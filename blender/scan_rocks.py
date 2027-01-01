"""Cliffs and boulders from photographed rock (CC0, listed in CREDITS.md).

Each scan is thinned to three levels of detail that share its own UVs. What the thinning loses is baked back
from the full scan into a normal map; the scan's own crevice shading goes into the colour.
  rocks.glb           <name>_LOD0..2, game axes, metres, foot at y = 0, face towards +z
  rocks_c_<n>.ktx2    colour, one per scan, in LIST order
  rocks_n_<n>.ktx2    slope and roughness
"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scankit import *
from helpers import export

# scan: object to take (None: join all), triangles at each level, size
LIST = [
    ('mountainside', None, (16000, 3600, 560), 1.0),
    ('namaqualand_cliff_02', None, (14000, 3400, 560), 1.0),
    ('rock_face_02', None, (5000, 1200, 260), 1.0),
    ('boulder_01', None, (2400, 500, 110), 1.0),
    ('rock_moss_set_02', 0, (1500, 360, 90), 1.0),
]
SHORT = ['crag', 'ledge', 'slab', 'block', 'mossy']
want = [a for a in sys.argv[sys.argv.index('--') + 1:]] if '--' in sys.argv else []

reset()
sc = bpy.context.scene
sc.cycles.max_bounces = 0
out = []
for i, (src, only, tris, size) in enumerate(LIST):
    had = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(SCANS, 'mod', src, src + '.gltf'))
    new = [o for o in bpy.data.objects if o not in had and o.type == 'MESH']
    if only is not None:
        new.sort(key=lambda o: -len(o.data.polygons))
        for o in new[1:]:
            bpy.data.objects.remove(o)
        new = new[:1]
    bpy.ops.object.select_all(action='DESELECT')
    for o in new:
        o.select_set(True)
    bpy.context.view_layer.objects.active = new[0]
    if len(new) > 1:
        bpy.ops.object.join()
    high = bpy.context.view_layer.objects.active
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    # Scans come with their seams cut open, which would stop them from being thinned.
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.remove_doubles(threshold=0.0001)
    bpy.ops.object.mode_set(mode='OBJECT')
    # Its middle over the origin, its foot on the ground.
    co = np.empty(len(high.data.vertices) * 3, np.float32)
    high.data.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3)
    co -= [(co[:, 0].min() + co[:, 0].max()) / 2, np.median(co[:, 1]), np.percentile(co[:, 2], 1)]
    high.data.vertices.foreach_set('co', co.ravel())
    high.data.update()
    colour = next(n.image for m in high.data.materials for n in m.node_tree.nodes if n.type == 'TEX_IMAGE' and '_diff' in n.image.name)
    levels = []
    for l, n in enumerate(tris):
        o = high.copy()
        o.data = high.data.copy()
        o.name = f'{SHORT[i]}_LOD{l}'
        o.data.name = o.name
        sc.collection.objects.link(o)
        bpy.context.view_layer.objects.active = o
        d = o.modifiers.new('d', 'DECIMATE')
        d.ratio = n / sum(len(p.vertices) - 2 for p in high.data.polygons)
        d.use_collapse_triangulate = True
        bpy.ops.object.select_all(action='DESELECT')
        o.select_set(True)
        bpy.ops.object.modifier_apply(modifier='d')
        # Open edges stay put when the scan is thinned, so no cracks show between neighbours.
        for p in o.data.polygons:
            p.use_smooth = True
        o.data.normals_split_custom_set_from_vertices([v.normal for v in o.data.vertices])
        levels.append(o)
    # ---- what the thin one lost, photographed off the full one
    low = levels[0]
    m = bpy.data.materials.new('bake')
    m.use_nodes = True
    low.data.materials.clear()
    low.data.materials.append(m)
    shots = {}
    for kind, res in (('NORMAL', 1024),):
        im = bpy.data.images.new(kind, res, res, float_buffer=True)
        im.colorspace_settings.name = 'Non-Color'
        t = m.node_tree.nodes.new('ShaderNodeTexImage')
        t.image = im
        m.node_tree.nodes.active = t
        bpy.ops.object.select_all(action='DESELECT')
        high.select_set(True)
        low.select_set(True)
        bpy.context.view_layer.objects.active = low
        sc.cycles.samples = 8
        bpy.ops.object.bake(type=kind, use_selected_to_active=True, cage_extrusion=0.25, max_ray_distance=0.6, margin=12, normal_space='TANGENT')
        a = np.empty(res * res * 4, np.float32)
        im.pixels.foreach_get(a)
        shots[kind] = a.reshape(res, res, 4)[..., :3]
    colour.colorspace_settings.name = 'Non-Color'
    w, h = colour.size
    a = np.empty(w * h * 4, np.float32)
    colour.pixels.foreach_get(a)
    c = decode(a.reshape(h, w, 4)[..., :3].astype(np.float64))
    # The scan knows its own crevices better than a bake off the thinned mesh does.
    arm = os.path.join(SCANS, 'mod', src, 'textures', f'{src}_arm_2k.jpg')
    ao = read(arm, w)[..., 0] if os.path.exists(arm) else np.ones((h, w))
    g = c @ np.array([0.2126, 0.7152, 0.0722])
    c = (g[..., None] + (c - g[..., None]) * 0.85) * (0.3 + 0.7 * ao)[..., None]
    leave(f'rocks_c_{i}', encode(c), True, top=True, quality=160)
    leave(f'rocks_n_{i}', shots['NORMAL'], False, top=True, rdo=4.0)
    print(f'KIT mean {SHORT[i]}: {c.reshape(-1, 3).mean(0).round(4)}')
    for o in levels:
        o.data.materials.clear()
        out.append(o)
        P = np.array([v.co for v in o.data.vertices])
        print(f'KIT {o.name}: {len(o.data.polygons)} tris, {P.min(0).round(2)} {P.max(0).round(2)}')
    bpy.data.objects.remove(high)
export('rocks.glb', out, quant=14, uv=14)
