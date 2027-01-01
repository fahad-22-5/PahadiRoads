import type { World } from '../world/World.ts'

/** The valley's middle is noted at this many points, this far apart. */
export const MIDS = 14
export const GAP = 600

/** What the clouds need to know of the land, set by the ride. */
export const banks = {
  on: true,
  uMid: { value: new Array<number>(MIDS).fill(0) },
  uMidZ: { value: 0 },
}

/** Notes where the valley runs, so that cloud lies along its walls and leaves the middle open. */
export function follow(world: World, z: number, ox: number, oz: number) {
  const from = (Math.floor(z / GAP) - 2) * GAP
  for (let i = 0; i < MIDS; i++) banks.uMid.value[i] = world.centre(from + i * GAP) - ox
  banks.uMidZ.value = from - oz
}
