import { describe, expect, it } from 'vitest'
import { drip, visor } from '../src/render/visor.ts'
import { newRoadPoint, World } from '../src/world/World.ts'

describe('the long road through Kasol', () => {
  it('passes by turns through deep wood and open meadow, and past side streams', () => {
    const p = newRoadPoint()
    for (const seed of [2024, 77, 5, 31]) {
      const w = new World(seed)
      w.ensure(7600, 0)
      let deep = 0
      let open = 0
      for (let s = 0; s < 7000; s += 10) {
        w.at(s, p)
        const v = w.stretch(p.z)
        expect(Math.abs(v)).toBeLessThanOrEqual(1)
        if (v > 0.6) deep++
        if (v < -0.6) open++
      }
      expect(deep, `wood on ${seed}`).toBeGreaterThan(40)
      expect(open, `meadow on ${seed}`).toBeGreaterThan(15)
      expect(w.sites.filter((q) => q.water).length, `streams on ${seed}`).toBeGreaterThan(0)
    }
  })
  it('leaves the other regions as they were', () => {
    const w = new World(9, undefined, 1)
    for (let z = 0; z < 3000; z += 100) expect(w.stretch(z)).toBe(0)
  })
})

describe('rain on the visor', () => {
  it('gathers in the rain and dries off after it', () => {
    for (let i = 0; i < 600; i++) drip(1 / 60, 1, 12, true)
    const wet = visor.uDrops.value
    expect(wet).toBeGreaterThan(0.3)
    expect(wet).toBeLessThanOrEqual(1)
    for (let i = 0; i < 3600; i++) drip(1 / 60, 0, 12, true)
    expect(visor.uDrops.value).toBeLessThan(0.05)
  })
})
