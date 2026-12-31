"""Helpers shared by the scripts that make cut-out pictures."""
from texkit import *


def bleed(rgb, a):
    """Grow colour out past the cut-out's edge, so no dark rim shows when it shrinks."""
    out = rgb * a[..., None]
    w = a.copy()
    acc, tot = out.copy(), w.copy()
    for r in (1.5, 4, 12, 40):
        k = np.maximum(blur(w, r), 0)
        b = np.stack([blur(out[..., i], r) for i in range(3)], -1)
        need = np.clip(1 - tot, 0, 1)
        fill = b / np.maximum(k, 1e-4)[..., None]
        good = np.clip(k * 60, 0, 1) * need
        acc += fill * good[..., None]
        tot += good
    mean = (rgb * a[..., None]).sum((0, 1)) / max(a.sum(), 1)
    return acc + mean * np.clip(1 - tot, 0, 1)[..., None]
