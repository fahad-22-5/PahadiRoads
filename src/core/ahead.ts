import type { Bike } from '../bike/physics.ts'
import { SPAN, type Region } from '../world/regions.ts'
import { STEP, World } from '../world/World.ts'

/** Metres of road surveyed on each call: about a millisecond's work. */
const STRIDE = 500

/**
 * How much road is left before the next region. The road winds, so this cannot be read off the map: a second surveyor
 * with the same seed goes ahead a little at a time, over road that the ride itself has not reached yet, until it gets there.
 */
export class Ahead {
  /** Metres of road to the border, or NaN until it has been found. */
  left = NaN
  next: Region | null = null
  private part = -1
  private border = NaN
  /** Read off the road itself rather than reported by the scout. */
  private sure = false
  private scout: World | null = null
  private scanned = 0

  update(world: World, b: Pick<Bike, 's' | 'z'>) {
    const part = Math.max(0, Math.floor(b.z / SPAN))
    if (part !== this.part || this.border <= b.s) {
      this.part = part
      this.next = world.journey.region(part + 1)
      this.border = NaN
      this.sure = false
      this.scout = null
    }
    const edge = (part + 1) * SPAN
    if (!this.sure && (Number.isNaN(this.border) || world.lastS > this.border + 100)) {
      const at = first(world, b.s, edge)
      if (!Number.isNaN(at)) {
        this.border = at
        this.sure = true
        this.scout = null
      }
    }
    if (Number.isNaN(this.border) && world.checkpoints.length) {
      if (!this.scout) {
        // The border is not on the road laid so far, so carry on from near the end of that.
        this.scout = new World(world.seed, world.checkpoints[world.checkpoints.length - 1])
        this.scanned = b.s
      }
      const { scout } = this
      scout.ensure(scout.lastS + STRIDE, scout.lastS - 2500)
      this.border = first(scout, Math.max(this.scanned, scout.firstS), edge)
      this.scanned = Math.max(b.s, scout.lastS)
      if (!Number.isNaN(this.border)) this.scout = null
    }
    this.left = this.border - b.s
  }
}

/** Where the road first reaches z, looking on from s. */
function first(w: World, s: number, z: number) {
  for (let i = Math.max(0, Math.ceil(s / STEP) - w.base); i < w.zs.length; i++) if (w.zs[i] >= z) return (w.base + i) * STEP
  return NaN
}

export const ahead = new Ahead()

/** The number and its unit, coarse enough not to flicker. */
export const wayLeft = (m: number): [string, string] =>
  m >= 995 ? [(m / 1000).toFixed(1), 'km'] : [String(Math.max(50, Math.round(m / 50) * 50)), 'm']
