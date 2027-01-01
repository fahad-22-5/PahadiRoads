import { describe, expect, it } from 'vitest'
import { TILE_VERTS, buildTile } from '../src/world/tileBuilder.ts'
import { VERGE_CHUNK, VERGE_STRIDE, buildVerge } from '../src/world/vergeBuilder.ts'
import { World, newRoadPoint } from '../src/world/World.ts'

describe('ground and roadside plants', () => {
  const w = new World(7)
  w.ensure(6000, 0)
  const p = newRoadPoint()

  it('splits every patch of ground between its surfaces', () => {
    const t = buildTile(w, 0, Math.floor(w.xs[100] / 128), Math.floor(w.zs[100] / 128))
    expect(t.splat.length).toBe(TILE_VERTS * 4)
    const seen = [0, 0, 0, 0]
    for (let i = 0; i < t.splat.length; i += 4) {
      // Grass is what is left, so the rest may never add up to more than the whole.
      expect(t.splat[i] + t.splat[i + 1] + t.splat[i + 2] + t.splat[i + 3]).toBeLessThanOrEqual(255)
      for (let k = 0; k < 4; k++) seen[k] = Math.max(seen[k], t.splat[i + k])
    }
    // Worked earth beside the road.
    expect(seen[1]).toBeGreaterThan(120)
  })

  it('plants the same verge every time, on the ground and never on the tarmac', () => {
    for (const n of [4, 17, 31]) {
      const a = buildVerge(w, n)
      expect(a).toEqual(buildVerge(w, n))
      expect(a.length / VERGE_STRIDE).toBeGreaterThan(500)
      w.at((n + 0.5) * VERGE_CHUNK, p)
      const ox = Math.round(p.x)
      const oz = Math.round(p.z)
      let near = 1e9
      const off = [1e9, -1e9]
      const tall = [1e9, -1e9]
      for (let i = 0; i < a.length; i += VERGE_STRIDE) {
        const h = a[i + 1] - w.height(a[i] + ox, a[i + 2] + oz)
        near = Math.min(near, w.lastDist)
        off[0] = Math.min(off[0], h)
        off[1] = Math.max(off[1], h)
        tall[0] = Math.min(tall[0], a[i + 3])
        tall[1] = Math.max(tall[1], a[i + 3])
      }
      expect(near).toBeGreaterThan(5)
      expect(off[1]).toBeLessThan(1.7)
      expect(off[0]).toBeGreaterThan(-0.4)
      expect(tall[0]).toBeGreaterThan(0.05)
      expect(tall[1]).toBeLessThan(1.3)
    }
  })
})
