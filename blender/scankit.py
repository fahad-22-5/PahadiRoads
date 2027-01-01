"""Reading scanned pictures and leaving finished ones for tools/ktx2.mjs.

Scans live in assets_source/scans (fetched by tools/fetch-scans.mjs, never committed).
Every array here has row 0 at the bottom, like texkit.py.
"""
import json
from texkit import *

SCANS = os.path.join(ROOT, 'assets_source', 'scans')
BAKED = os.path.join(ROOT, 'assets_source', 'baked')


def decode(a):
    return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)


def read(path, size=None):
    """A picture as stored values 0-1, (h, w, 3)."""
    im = bpy.data.images.load(path, check_existing=False)
    im.colorspace_settings.name = 'Non-Color'
    if size and im.size[0] != size:
        im.scale(size, size)
    w, h = im.size
    a = np.empty(w * h * 4, np.float32)
    im.pixels.foreach_get(a)
    bpy.data.images.remove(im)
    return a.reshape(h, w, 4)[..., :3]


def scan(name, kind, size=None):
    d = os.path.join(SCANS, 'tex', name)
    f = next((f for f in os.listdir(d) if f.startswith(kind + '.')), None)
    return read(os.path.join(d, f), size) if f else None


def leave(name, a, colour, top=False, **how):
    """Raw pixels for the packer. a holds display values, 3 or 4 channels. The first row is v = 0, unless `top` puts the picture's top there."""
    os.makedirs(BAKED, exist_ok=True)
    h, w, k = a.shape
    px = np.full((h, w, 4), 255, np.uint8)
    px[..., :k] = np.clip(a * 255 + 0.5, 0, 255).astype(np.uint8)
    (px[::-1] if top else px).tofile(os.path.join(BAKED, name + '.rgba'))
    with open(os.path.join(BAKED, name + '.json'), 'w') as f:
        json.dump(dict(width=w, height=h, colour=colour, **how), f)
    print(f'KIT left {name}: {w}x{h}')


def halve(a):
    return (a[::2, ::2] + a[1::2, ::2] + a[::2, 1::2] + a[1::2, 1::2]) / 4
