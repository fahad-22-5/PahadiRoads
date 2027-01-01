"""The roadside tea stall, found wherever two people might stop."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from house_tools import *

reset()
Kit.skinned = True


def stall(lod):
    """Planks, tin, a kettle that never cools, and strips of shampoo and gutka swinging from the beam."""
    k = Kit(f'stall_LOD{lod}')
    w, d = 3.8, 2.8
    plinth(k, w + 0.6, d + 1.3, down=2.2, courses=False)
    f = d / 2
    paint = 0x5d827b
    if lod:
        k.box((w + 0.5, 0.12, d + 1.2), (0, 0.0, 0.3), WOODL, **wood)
        k.box((w, 2.3, 0.08), (0, 1.2, -f), paint, **wood)
        for e in (1, -1):
            k.box((0.08, 2.3, d - 0.6), (e * w / 2, 1.2, -0.3), paint, **wood)
        k.box((w, 0.95, 0.55), (0, 0.5, f - 0.35), 0x96553f, **wood)
        for x in (-w / 2, w / 2):
            k.box((0.1, 2.6, 0.1), (x, 1.3, f + 0.75), WOOD, **wood)
        shed(k, w + 0.9, d + 1.55, f + 1.15, 2.52, -0.45, -1, (0x8f9699, 0x7f8689), 1)
        printed(k, 'omelette', (0, 2.42, f + 1.2), 3.8, 0.46)
        printed(k, 'soap', (0, 1.75, -f + 0.2), w - 0.2, 0.9)
        return k.build(ao=0.3, ao_dist=1.0)
    for i in range(13):
        beam(k, (w + 0.5, 0.05, 0.29), (0, 0.035, -1.6 + i * 0.30), WOODL)
    k.box((w, 2.3, 0.03), (0, 1.2, -f - 0.02), WOOD2, **wood)
    planks(k, w, 2.3, (0, 1.2, -f), 0x7a8a7c, pitch=0.24)
    for e in (1, -1):
        for turn in (90, -90):
            planks(k, d - 0.5, 2.3, (e * w / 2, 1.2, -0.3), paint if turn == 90 * e else 0x7a8a7c, y=turn, pitch=0.22)
        post(k, e * w / 2, f + 0.75, 0.05, 2.42, 0.05, WOOD)
        post(k, e * w / 2, f - 0.06, 0.05, 2.46, 0.055, WOOD, bracket=False)
    planks(k, w, 0.95, (0, 0.52, f - 0.08), 0x96553f, pitch=0.2)
    printed(k, 'tin', (-1.2, 0.52, f - 0.035), 0.6, 0.6)
    printed(k, 'chips', (0.5, 0.52, f - 0.035), 1.1, 0.55)
    beam(k, (w + 0.25, 0.05, 0.76), (0, 1.02, f - 0.35), WOODL)
    shed(k, w + 0.9, d + 1.55, f + 1.15, 2.52, -0.45, -1, (0x8f9699, 0x7f8689, 0x6c8494), rust=0.9)
    for i in range(4):
        k.ball((-1.4 + i * 0.95, 2.80 + 0.03 * (i % 2), -0.4 + 0.7 * (i % 2)), (0.17, 0.10, 0.13), [STONE, STONE2][i % 2], 8, 6, y=i * 47, **stone)
    beam(k, (w + 0.3, 0.09, 0.08), (0, 2.40, f + 0.75), WOOD2)
    signboard(k, 'omelette', (0, 2.42, f + 1.21), 3.9, 0.49)
    shelf_goods(k, (0, 1.22, -f + 0.03), w - 0.2, rows=(0, 0.42, 0.84), seed=5)
    for i, c in enumerate((0xc9a24e, 0xa8763c, 0xd2c294, 0x84492a, 0xb08a50)):
        jar(k, (-1.7 + i * 0.19, 1.045, f - 0.18), c, 1.15)
    # Stove, kettle and pan.
    k.box((0.8, 0.14, 0.42), (1.1, 1.115, f - 0.35), 0x4a4a48, bevel=0.015, **metal)
    for x in (0.93, 1.30):
        k.cyl((x, 1.192, f - 0.35), (0, 1, 0), 0.06, 0.012, 0x5a86c8, 9, rough=0.5, glow=True)
        k.ring((x, 1.20, f - 0.35), (0, 1, 0), 0.10, 0.012, 0x1c1b1a, 12, 5, **metal)
    kettle(k, (0.93, 1.21, f - 0.35), 0.15)
    k.lathe([(0, 0), (0.13, 0), (0.17, 0.045), (0.165, 0.045), (0.125, 0.008), (0, 0.008)], (1.32, 1.21, f - 0.35), (0, 1, 0), 0x2a2a2a, 16, **metal)
    k.cyl((1.32, 1.222, f - 0.35), (0, 1, 0), 0.10, 0.012, 0xc99a3c, 14, rough=0.7, skin='none')
    k.tube([(1.47, 1.25, f - 0.35), (1.72, 1.29, f - 0.28)], 0.012, 0x2a2a2a, 5, **metal)
    pot(k, (0.45, 1.045, f - 0.5), 0.15, 0.18)
    for i in range(6):
        glass_chai(k, (-0.15 + (i % 3) * 0.1, 1.045, f - 0.15 - (i // 3) * 0.12))
    strips(k, -1.75, 0.3, 2.34, f + 0.75, 12, 4, 11)
    # Bananas, bought by the finger.
    for i in range(16):
        a = i * 2.4
        k.ball((1.62 + 0.075 * math.cos(a), 2.15 - i * 0.022, f + 0.75 + 0.075 * math.sin(a)), (0.022, 0.085, 0.022), [0xc8a438, 0xb89a3c, 0x98a040][i % 3], 7, 5, z=math.cos(a) * 26, x=-math.sin(a) * 26, rough=0.7, skin='none')
    line(k, (1.62, 2.38, f + 0.75), (1.62, 1.85, f + 0.75), 0, 0.012, 0x6a5a3c)
    bench(k, (-0.5, 0.06, f + 0.42), 0, 2.0)
    ware(k, 'chair', (1.25, 0.06, f + 0.5), -18, tint=0xb8d0e8)
    ware(k, 'gas', (w / 2 + 0.25, 0.0, 0.4), 0)
    ware(k, 'barrel', (-w / 2 - 0.0, 0.06, f + 0.25), 0, 0.85)
    sack(k, (-1.5, 0.06, -0.3), 90, 0.9, 2)
    printed(k, 'menu', (w / 2 + 0.05, 1.6, 0.1), 0.8, 0.6, y=90)
    bulbs(k, (-w / 2, 2.35, f + 0.7), (w / 2, 2.35, f + 0.7), 0.06, 4)
    return k.build(ao=0.55, ao_dist=1.0)


finish('south_props', (stall,))
