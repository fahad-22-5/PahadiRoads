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
    k.box((w + 0.5, 0.12, d + 1.2), (0, 0.0, 0.3), WOODL, **wood)
    k.box((w, 2.3, 0.08), (0, 1.2, -d / 2), 0x3f8a86, **wood)
    for e in (1, -1):
        k.box((0.08, 2.3, d - 0.6), (e * w / 2, 1.2, -0.3), 0x3f8a86, **wood)
    k.box((w, 0.95, 0.55), (0, 0.5, d / 2 - 0.35), 0xc9553a, **wood)
    k.box((w + 0.2, 0.07, 0.75), (0, 1.0, d / 2 - 0.35), WOODL, **wood)
    for x in (-w / 2, w / 2):
        k.box((0.1, 2.75, 0.1), (x, 1.35, d / 2 + 0.75), WOOD, **wood)
    n = 7 if lod == 0 else 1
    for i in range(n):
        x0 = -w / 2 - 0.45 + (w + 0.9) * i / n
        x1 = -w / 2 - 0.45 + (w + 0.9) * (i + 1) / n
        c = [0x8f9699, 0x7f8689][i % 2] if i not in (2, 5) else 0x4d7ea0
        k.add([(x0, 2.5, d / 2 + 1.15), (x1, 2.5, d / 2 + 1.15), (x1, 2.95, -d / 2 - 0.4), (x0, 2.95, -d / 2 - 0.4)], [[0, 1, 2, 3]], c, rough=0.6)
    if lod == 0:
        for i in range(4):
            k.tube([(-1.4 + i * 0.95, 2.85, -0.6), (-1.35 + i * 0.95, 2.92, 0.1)], 0.13, STONE, 5, **stone)
        signboard(k, 'CHAI  MAGGI  OMLET', (0, 2.42, d / 2 + 1.2), 3.9, 0.46, 0xc23a2e, 0xf6e3b0, 0.31)
        # Shelves of jars and packets.
        for r in range(2):
            k.box((w - 0.2, 0.05, 0.3), (0, 1.35 + r * 0.5, -d / 2 + 0.2), WOODL, **wood)
            for i in range(11):
                x = -1.65 + i * 0.33
                k.box((0.2, 0.28, 0.14), (x, 1.52 + r * 0.5, -d / 2 + 0.2), [0xe7b02f, 0xc23a2e, 0x3a8a4c, 0x2f62a8, 0xe8801a, 0xf0ece0][(i * 5 + r * 3) % 6], rough=0.5)
        for i in range(4):
            x = -1.6 + i * 0.32
            k.cyl((x, 1.17, d / 2 - 0.2), (0, 1, 0), 0.115, 0.26, [0xd9b36a, 0xb5763a, 0xe9dcc0, 0xc98d4a][i], 9, rough=0.25)
            k.cyl((x, 1.32, d / 2 - 0.2), (0, 1, 0), 0.12, 0.05, 0xc23a2e, 9, rough=0.5)
        # Stove, kettle and pan.
        k.box((0.8, 0.2, 0.5), (1.1, 1.13, d / 2 - 0.35), 0x4a4b4e, rough=0.5)
        k.lathe([(0, 0), (0.17, 0), (0.19, 0.12), (0.09, 0.26), (0.03, 0.3), (0, 0.32)], (0.95, 1.24, d / 2 - 0.35), (0, 1, 0), 0xb9bcc0, 11, rough=0.3)
        k.tube([(1.10, 1.33, d / 2 - 0.35), (1.24, 1.42, d / 2 - 0.35)], 0.025, 0xb9bcc0, 5, rough=0.3)
        k.cyl((1.42, 1.27, d / 2 - 0.35), (0, 1, 0), 0.17, 0.08, 0x2a2a2c, 11, rough=0.4)
        for i in range(6):
            k.cyl((0.1 + (i % 3) * 0.11, 1.09, d / 2 - 0.15 - (i // 3) * 0.12), (0, 1, 0), 0.036, 0.1, 0xc98d4a, 6, rough=0.2)
        # Hanging strips.
        for i in range(9):
            x = -1.65 + i * 0.29
            c = [0xe7b02f, 0x3a8a4c, 0xc23a2e, 0x2f62a8, 0xe8801a][i % 5]
            for j in range(3):
                k.add([(x, 2.2 - j * 0.2, d / 2 + 0.75), (x + 0.13, 2.2 - j * 0.2, d / 2 + 0.75), (x + 0.13, 2.02 - j * 0.2, d / 2 + 0.76), (x, 2.02 - j * 0.2, d / 2 + 0.76)], [[0, 3, 2, 1]], c, rough=0.4, wave=True)
        # Bench, and bananas.
        k.box((2.2, 0.07, 0.32), (-0.4, 0.5, d / 2 + 0.55), WOODL, **wood)
        for s in (-1.3, 0.5):
            k.box((0.07, 0.46, 0.28), (s, 0.25, d / 2 + 0.55), WOOD2, **wood)
        for i in range(6):
            k.ball((1.65 + 0.07 * math.cos(i), 2.0 - i * 0.05, d / 2 + 0.7 + 0.07 * math.sin(i)), (0.03, 0.1, 0.03), 0xe3c23a, 5, 4, rough=0.6)
        bulbs(k, (-w / 2, 2.35, d / 2 + 0.7), (w / 2, 2.35, d / 2 + 0.7), 0.08, 3)
    else:
        k.box((3.9, 0.46, 0.06), (0, 2.42, d / 2 + 1.2), 0xc23a2e, rough=0.6)
        k.box((w - 0.2, 0.8, 0.06), (0, 1.7, -d / 2 + 0.2), 0xb5763a, rough=0.6)
    return k.build(ao=0.5 if lod == 0 else 0.3, ao_dist=1.0)


finish('south_props', (stall,))
