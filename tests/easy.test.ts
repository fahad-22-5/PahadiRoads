import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { Bike } from '../src/bike/physics.ts'
import { BIKE_IDS, BIKES } from '../src/bike/spec.ts'
import type { Controls } from '../src/core/input.ts'
import { World } from '../src/world/World.ts'

/**
 * How the bikes rode before Manual mode was added, written down. Easy and Semi must go on riding exactly like this.
 * After changing either on purpose, delete the file and run this once to write it afresh.
 */
const FILE = new URL('./easy.golden.json', import.meta.url)
const DT = 1 / 60

/** The same busy half minute for everyone: gas, bends, both brakes, stops, quick starts, rain and gears by hand. */
function trace(id: (typeof BIKE_IDS)[number], how: 'auto' | 'easy' | 'semi') {
  const world = new World(2024)
  world.ensure(6000, 0)
  const b = new Bike(BIKES[id])
  b.place(world, 400, 0)
  b.manual = how === 'semi'
  const c: Controls = { steer: 0, throttle: 0, brake: 0, rear: 0, horn: false }
  const out: number[][] = []
  for (let i = 0; i < 2100; i++) {
    const t = i * DT
    if (how === 'auto') b.autopilot(world, c)
    else {
      c.throttle = t < 9 ? 1 : t < 11 ? 0 : t < 14 ? 0.5 : t < 17 ? 0 : t < 18.5 ? 1 : t < 27 ? 0.85 : 0
      c.brake = t > 9.5 && t < 10.5 ? 0.8 : t > 14 && t < 18 ? 1 : t > 29 ? 0.5 : 0
      c.rear = t > 24 && t < 24.6 ? 1 : 0
      c.steer = Math.sin(t * 1.3) * (t % 5 < 2 ? 0.8 : 0.2)
      c.analog = t > 20
      c.back = t > 33
      b.slick = t > 22 ? 0.8 : 0
      if (how === 'semi' && i % 130 === 100) b.change(t < 9 || (t > 18 && t < 26) ? 1 : -1)
    }
    b.update(i % 7 === 3 ? DT * 1.6 : DT, c, world, how === 'auto', how === 'semi' ? 0 : 0.5)
    if (i % 60 === 59) out.push([b.s, b.d, b.v, b.k, b.lean, b.pitch, b.rpm, b.gear, b.slide, b.lift, b.lug].map((n) => +n.toFixed(5) || 0))
  }
  return out
}

describe('Easy and Semi', () => {
  it('ride exactly as they did before Manual mode', () => {
    const now = Object.fromEntries(BIKE_IDS.flatMap((id) => (['auto', 'easy', 'semi'] as const).map((how) => [`${id} ${how}`, trace(id, how)])))
    if (!existsSync(FILE)) writeFileSync(FILE, JSON.stringify(now))
    expect(now).toEqual(JSON.parse(readFileSync(FILE, 'utf8')))
  })
})
