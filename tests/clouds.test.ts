import { describe, expect, it } from 'vitest'
import { GAP, banks, follow } from '../src/render/banks.ts'
import { REGIONS } from '../src/world/regions.ts'
import { World } from '../src/world/World.ts'

describe('cloud on the mountainsides', () => {
  it('knows where the valley runs, from behind the rider to far ahead', () => {
    const world = new World(2024)
    const [z, ox, oz] = [5230, 512, 5120]
    follow(world, z, ox, oz)
    const from = banks.uMidZ.value + oz
    expect(from).toBeLessThanOrEqual(z - GAP)
    expect(from + (banks.uMid.value.length - 1) * GAP).toBeGreaterThan(z + 6000)
    banks.uMid.value.forEach((x, i) => expect(x + ox).toBeCloseTo(world.centre(from + i * GAP), 3))
  })

  it('leaves some sky open in every region on a fair day', () => {
    for (const r of Object.values(REGIONS)) {
      const [, deep, much] = r.air.banks
      expect(deep).toBeGreaterThan(80)
      expect(much).toBeGreaterThan(0.3)
      expect(much).toBeLessThan(0.9)
    }
  })
})
