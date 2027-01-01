import { BUILD, type Car, type Make } from '../life/traffic.ts'
import { behind } from '../render/assets.ts'
import { SUN_REACH } from '../render/Shade.ts'
import { clamp, damp } from '../world/noise.ts'
import { newRoadPoint, STEP, type World } from '../world/World.ts'
import type { Bike } from './physics.ts'

const TALL: Record<Make, number> = { truck: 2.9, bus: 3.05, hatch: 1.5, jeep: 1.95, scooter: 1.62, tourer: 1.66 }
const REACH = 160
const here = newRoadPoint()
const back = newRoadPoint()
const bank = [0.5, 0.1]
let wait = 0

/** Tells the mirrors what is behind: how the road runs back, how the hillsides stand, and who is following. */
export function lookBehind(dt: number, b: Bike, world: World, cars: readonly Car[], night: number) {
  const p = world.at(b.s, here)
  const psi = Math.atan2(Math.sin(b.yaw - p.th), Math.cos(b.yaw - p.th))
  // The bend that matters is the one just ridden through.
  const q = world.at(Math.max(world.base * STEP, b.s - 25), back)
  behind.uShy.value = 0.5 / SUN_REACH
  behind.uWay.value.set(b.d, (p.k + q.k) / 2, psi, b.s % 36)

  if ((wait -= dt) < 0) {
    wait = 0.4
    for (const side of [0, 1]) {
      const sign = side ? -1 : 1
      let steep = -0.5
      for (const far of [11, 24, 60]) {
        const x = q.x + Math.cos(q.th) * far * sign
        const z = q.z - Math.sin(q.th) * far * sign
        steep = Math.max(steep, (world.height(x, z) - q.y - 1) / far)
      }
      bank[side] = steep
    }
  }
  const { value: banks } = behind.uBanks
  banks.x += (bank[0] - banks.x) * damp(1.5, dt)
  banks.y += (bank[1] - banks.y) * damp(1.5, dt)

  let near = REACH
  let who: Car | null = null
  for (const c of cars) {
    const gap = b.s - c.s - c.half
    if (gap > 0.5 && gap < near) { near = gap; who = c }
  }
  const { value: tail } = behind.uTail
  if (!who) tail.x = 1e4
  else {
    tail.set(near, who.d, BUILD[who.make].wide, TALL[who.make])
    const hex = who.paint
    const f = (n: number) => (((hex >> n) & 255) / 255) ** 2.2
    // One going the other way shows its tail, not its headlamps.
    behind.uTailHue.value.set(f(16), f(8), f(0), who.dir > 0 ? clamp(night, 0, 1) : 0)
  }
}
