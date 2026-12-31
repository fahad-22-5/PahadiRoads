import type { Bike } from '../bike/physics.ts'
import { STEP, type Site, type World } from '../world/World.ts'
import type { Mark } from './passport.ts'

export interface Stop {
  mark: Mark
  /** Where the bike comes to rest. */
  s: number
  site: Site
  /** Which side of the road the place is on: 1 is the left. */
  side: 1 | -1
}

/** Which places stamp the passport, and as what. Meghalaya's shrine is the falling water. */
export function markOf(site: Site, region: string): Mark | null {
  switch (site.kind) {
    case 'chai_stall': case 'dhaba': case 'stall': case 'cafe_deodar': case 'cafe_river': return 'chai'
    case 'viewpoint': return 'view'
    case 'temple': case 'chorten': case 'gompa': case 'monastery': return 'shrine'
    default: return region === 'meghalaya' && site.water === 'falls' ? 'shrine' : null
  }
}

/** The next place to stop within `reach` metres, if there is one and there is still room to pull up. */
export function nextStop(world: World, b: Bike, reach = 170): Stop | null {
  const room = 4 + (b.v * b.v) / (2 * 2.6)
  let best: Stop | null = null
  for (const site of world.sites) {
    const s = site.i * STEP
    const gap = s - b.s
    if (gap < room || gap > reach || (best && s >= best.s)) continue
    const mark = markOf(site, world.journey.main(site.z).id)
    if (!mark) continue
    const p = world.at(s, { x: 0, y: 0, z: 0, th: 0, k: 0, grade: 0, bank: 0 })
    const d = (site.x - p.x) * Math.cos(p.th) - (site.z - p.z) * Math.sin(p.th)
    // Stop where the road is straight enough to stand, just short of a waterfall's spray.
    best = { mark, s: site.water ? s - 7 : s, site, side: d >= 0 ? 1 : -1 }
  }
  return best
}

/** The verge a stopped bike stands on. Always the left, whichever side the place is. */
export const KERB = 3.15
/** How fast to roll in, given the distance left. */
export const rollIn = (gap: number) => (gap < 0.35 ? 0 : Math.sqrt(2 * 1.7 * gap) * 0.96)

export const TANK = 60
/** Fuel left after riding this far. The tank never runs quite dry: on the last of it the engine just goes easy. */
export const burn = (fuel: number, km: number) => Math.max(0, fuel - km / TANK)
