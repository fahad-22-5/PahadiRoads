import type { Bike } from '../bike/physics.ts'
import { clamp } from '../world/noise.ts'
import { newRoadPoint, type World } from '../world/World.ts'
import { BUILD, type Car, type Make } from './traffic.ts'

/**
 * The bodywork itself, measured from the models at the height of a handlebar: half its length and width, how round
 * its corners are, and how far its middle sits ahead of its origin. Mirrors and roof racks are above the bars.
 */
export const HULL: Record<Make, { half: number; wide: number; round: number; mid: number }> = {
  truck: { half: 3.55, wide: 1.2, round: 0.22, mid: 0 },
  bus: { half: 4.48, wide: 1.21, round: 0.34, mid: 0.08 },
  hatch: { half: 1.77, wide: 0.79, round: 0.36, mid: 0 },
  jeep: { half: 2.18, wide: 0.96, round: 0.2, mid: -0.12 },
  scooter: { half: 0.82, wide: 0.27, round: 0.2, mid: 0 },
  tourer: { half: 1.0, wide: 0.35, round: 0.24, mid: 0.1 },
}

/** The bike and rider: narrow at the wheels, widest at the bars and knees. How far forward, and how wide. */
export const OUTLINE: [along: number, r: number][] = [[0.72, 0.12], [0.3, 0.32], [-0.1, 0.32], [-0.45, 0.24], [-0.78, 0.14]]

export interface Stand {
  x: number
  z: number
  yaw: number
}
const p = newRoadPoint()
const q = newRoadPoint()

/** Where a vehicle really stands. It is stiff: on a bend its ends and its middle leave the curve of the road. */
export function stand(world: World, c: Car, out: Stand): Stand {
  const [fore, aft] = BUILD[c.make].axles
  const lag = c.pace > 0.3 ? (c.side * (fore - aft)) / Math.max(4, c.pace) : 0
  world.at(c.s + fore * c.dir, p)
  world.at(c.s + aft * c.dir, q)
  const fx = p.x + Math.cos(p.th) * c.d
  const fz = p.z - Math.sin(p.th) * c.d
  const ax = q.x + Math.cos(q.th) * (c.d - lag)
  const az = q.z - Math.sin(q.th) * (c.d - lag)
  const t = -aft / (fore - aft)
  out.x = ax + (fx - ax) * t
  out.z = az + (fz - az) * t
  out.yaw = Math.atan2(fx - ax, fz - az)
  return out
}

/** Is this spot, low enough to matter, inside a vehicle or within `near` metres of its sides? */
export function covered(world: World, cars: Car[], s: number, x: number, z: number, near: number): boolean {
  for (const c of cars) {
    if (Math.abs(c.s - s) > 30) continue
    const h = HULL[c.make]
    const v = stand(world, c, seen)
    const dx = x - v.x
    const dz = z - v.z
    const along = dx * Math.sin(v.yaw) + dz * Math.cos(v.yaw) - h.mid
    const across = dx * Math.cos(v.yaw) - dz * Math.sin(v.yaw)
    if (Math.abs(along) < h.half + near && Math.abs(across) < h.wide + near) return true
  }
  return false
}
const seen: Stand = { x: 0, z: 0, yaw: 0 }

export interface Touch {
  /** How deep the bike is in it, or minus the space between them. */
  deep: number
  /** Which way is out, in the world. */
  nx: number
  nz: number
}

/** How close the bike's outline is to a vehicle's bodywork. */
export function touching(b: Pick<Bike, 'x' | 'z' | 'yaw' | 'slide'>, make: Make, at: Stand, out: Touch): Touch {
  const { half, wide, round, mid } = HULL[make]
  const sin = Math.sin(at.yaw)
  const cos = Math.cos(at.yaw)
  const bx = Math.sin(b.yaw + b.slide)
  const bz = Math.cos(b.yaw + b.slide)
  out.deep = -1e9
  for (const [along, r] of OUTLINE) {
    const dx = b.x + bx * along - at.x
    const dz = b.z + bz * along - at.z
    const v = dx * sin + dz * cos - mid
    const u = dx * cos - dz * sin
    const ev = Math.abs(v) - (half - round)
    const eu = Math.abs(u) - (wide - round)
    let nu: number
    let nv: number
    let gap: number
    if (eu > 0 && ev > 0) {
      const m = Math.hypot(eu, ev)
      gap = m - round
      nu = eu / m
      nv = ev / m
    } else if (eu > ev) [gap, nu, nv] = [eu - round, 1, 0]
    else [gap, nu, nv] = [ev - round, 0, 1]
    if (r - gap <= out.deep) continue
    nu *= Math.sign(u) || 1
    nv *= Math.sign(v) || 1
    out.deep = r - gap
    out.nx = nu * cos + nv * sin
    out.nz = -nu * sin + nv * cos
  }
  return out
}

const at: Stand = { x: 0, z: 0, yaw: 0 }
const hit: Touch = { deep: 0, nx: 0, nz: 0 }

/**
 * Metal against metal: the bike slides along whatever it touches and loses only the speed it was carrying into it.
 * Nose first into something solid, that is all of it.
 */
export function collide(world: World, b: Bike, c: Car): boolean {
  if (Math.abs(c.s - b.s) > HULL[c.make].half + 2.4) return false
  stand(world, c, at)
  for (let n = 0; n < 5; n++) {
    touching(b, c.make, at, hit)
    if (hit.deep <= 0) return n > 0
    const { nx, nz, deep } = hit
    world.at(b.s, p)
    const along = nx * Math.sin(p.th) + nz * Math.cos(p.th)
    const across = nx * Math.cos(p.th) - nz * Math.sin(p.th)
    const want = b.d + across * deep
    const d = clamp(want, -4.2, 4.2)
    // Pinned against the edge of the road, it is the vehicle that gives way.
    if (Math.abs(want - d) > 1e-4) {
      c.d -= Math.sign(across) * Math.abs(want - d)
      stand(world, c, at)
    }
    b.nudge(world, (along * deep) / Math.max(0.3, 1 - p.k * b.d), d - b.d)

    // ---- what the touch does to the speed of each
    const cx = Math.sin(p.th) * c.v + Math.cos(p.th) * c.side
    const cz = Math.cos(p.th) * c.v - Math.sin(p.th) * c.side
    let vx = Math.sin(b.yaw) * b.v
    let vz = Math.cos(b.yaw) * b.v
    const into = -((vx - cx) * nx + (vz - cz) * nz)
    if (into <= 0) continue
    vx += nx * into * 1.04
    vz += nz * into * 1.04
    b.knock(into, vx, vz)
    // Whoever drove into the bike stops for it.
    if (nx * Math.sin(at.yaw) + nz * Math.cos(at.yaw) > 0.4) c.pace = Math.min(c.pace, Math.max(0, b.v * c.dir))
  }
  return true
}
