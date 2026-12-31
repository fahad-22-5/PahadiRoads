import type { Bike } from '../bike/physics.ts'
import type { Climate } from '../core/climate.ts'
import { clamp } from '../world/noise.ts'
import type { Company } from '../life/Life.ts'
import { HOMELY } from '../world/regions.ts'
import type { Whistle } from '../world/Train.ts'
import type { World } from '../world/World.ts'
import type { Place } from './nature.ts'

const place: Place = {
  speed: 0, gravel: 0, scrape: 0, skid: 0, hit: 0, hour: 12, night: 0, wind: 0, rain: 0, snow: 0, wet: 0,
  river: 0, riverPan: 0, village: 0, villagePan: 0, forest: 0, train: 0, trainPan: 0, beat: 0, whistles: 0, region: 'kasol', company: null as unknown as Company, rung: 0,
}

/** Works out what can be heard from the saddle. Reuses one object, so it can run every frame. */
export function listen(world: World, b: Bike, c: Climate, train: Whistle, company: Company, rung: number): Place {
  const p = place
  p.company = company
  p.rung = rung
  // Unit vector to the rider's right.
  const rx = -Math.cos(b.yaw)
  const rz = Math.sin(b.yaw)
  p.speed = b.v
  p.gravel = Math.max(b.gravel, b.broken * 0.6)
  p.scrape = b.scrape
  p.skid = Math.max(b.lock, b.spin * 0.7) * (1 - Math.max(b.gravel, b.broken * 0.6)) * (1 - 0.7 * c.wet)
  p.hit = b.hit
  p.hour = c.hour
  p.night = c.night
  p.wind = c.wind
  p.rain = c.rain
  p.snow = c.snow
  p.wet = c.wet
  const dx = world.centre(b.z) - b.x
  const away = Math.hypot(dx, b.y - world.waterLevel(b.z))
  p.river = 1 / (1 + (away / 62) ** 2)
  p.riverPan = clamp((dx * rx) / Math.max(30, away), -1, 1)
  p.village = 0
  p.villagePan = 0
  p.region = world.journey.main(b.z).id
  p.train = train.near
  p.trainPan = train.pan
  p.beat = train.beat
  p.whistles = train.blown
  for (const s of world.sites) {
    if (s.water) {
      // Falls beside the road take over from the river while they last, but never from the bike; a ford gurgles underfoot.
      const fx = s.x - b.x
      const fz = s.z - b.z
      const d = Math.hypot(fx, fz)
      const loud = 0.7 / (1 + (d / 20) ** 2)
      if (loud > p.river) {
        p.river = loud
        p.riverPan = clamp((fx * rx + fz * rz) / Math.max(12, d), -1, 1)
      }
      continue
    }
    if (!s.kind || !HOMELY.has(s.kind)) continue
    const sx = s.x - b.x
    const sz = s.z - b.z
    const d = Math.hypot(sx, sz)
    const near = 1 / (1 + (d / 110) ** 2)
    if (near > p.village) {
      p.village = near
      p.villagePan = (sx * rx + sz * rz) / Math.max(12, d)
    }
  }
  p.forest = world.forest(b.x, b.z)
  return p
}
