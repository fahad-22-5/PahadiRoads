import { expect, it } from 'vitest'
import type { BufferAttribute } from 'three'
import { River } from '../src/world/River.ts'
import { World } from '../src/world/World.ts'

it('fills every row of the water ribbon, and again after riding on', () => {
  const w = new World(2024)
  w.ensure(6000, 0)
  const river = new River(w)
  const river3 = river.mesh.geometry.attributes.river as BufferAttribute
  const pos = river.mesh.geometry.attributes.position as BufferAttribute
  for (const z of [300, 700, 2600]) {
    for (let f = 0; f < 60; f++) river.update(z, 512, 512)
    const cols = 15
    for (let r = 0; r < river3.count / cols; r++) {
      let deep = 0
      for (let c = 0; c < cols; c++) deep = Math.max(deep, river3.getZ(r * cols + c))
      expect(deep).toBeGreaterThan(0.4)
      // The outer edges end inside the banks, so no edge of water is ever exposed.
      expect(river3.getZ(r * cols)).toBeLessThan(0)
      expect(river3.getZ(r * cols + cols - 1)).toBeLessThan(0)
    }
    const mid = Math.floor(river3.count / 2)
    const worldZ = pos.getZ(mid) + river.mesh.position.z + 512
    expect(pos.getY(mid)).toBeCloseTo(w.waterLevel(worldZ), 3)
  }
  river.dispose()
})
