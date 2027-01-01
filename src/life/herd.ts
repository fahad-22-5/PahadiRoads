import type { Bike } from '../bike/physics.ts'
import { clamp, damp, rngFrom, wrapAngle } from '../world/noise.ts'
import { HOMELY, type RegionId } from '../world/regions.ts'
import { newRoadPoint, STEP, type Site, type World } from '../world/World.ts'
import { RIDER, type Thing } from './things.ts'

export type Kin = 'yak' | 'dog' | 'goat' | 'sheep' | 'man' | 'shepherd' | 'picker' | 'monk' | 'child' | 'chaiwala'

/** Half length, half width, walking and hurrying speed, height of the hip. */
const BODY: Record<Kin, [half: number, wide: number, walk: number, run: number, hip: number]> = {
  yak: [1.05, 0.5, 0.7, 2.6, 0.9], dog: [0.35, 0.2, 1.1, 4.4, 0.36],
  goat: [0.5, 0.25, 0.9, 3.6, 0.43], sheep: [0.5, 0.28, 0.85, 3.4, 0.43], man: [0.3, 0.32, 1.1, 2.4, 0.88], shepherd: [0.3, 0.34, 0.9, 2.2, 0.86],
  picker: [0.35, 0.32, 0.5, 1.8, 0.8], monk: [0.3, 0.32, 1, 2.2, 0.86], child: [0.25, 0.25, 1.1, 2.8, 0.6], chaiwala: [0.3, 0.3, 0, 0, 0.86],
}
const FOLK = new Set<Kin>(['man', 'shepherd', 'picker', 'monk', 'child', 'chaiwala'])

/** How far the legs swing either way, in radians. */
export const swing = (c: { kin: Kin; gait: number }) => (FOLK.has(c.kin) ? 0.36 : 0.38) * Math.min(1.25, c.gait) * (c.gait > 0.02 ? 1 : 0)

const COATS: Partial<Record<Kin, number[]>> = {
  yak: [0x1f1a18, 0x2c221d, 0x4a3a30],
  dog: [0xb0793f, 0x2c2522, 0x96683a, 0x7a5a40], goat: [0xe9e2d4, 0x6a4a34, 0x2b2422, 0xc4ae90], sheep: [0xe4dac6, 0xd6c9b0, 0x5a4a3e],
}
const CLOTHES = [0x7a3b34, 0x3f5a6b, 0x8c7a56, 0x5d6b4c, 0x9a5b3c, 0x5a4a63, 0xb9ab8e, 0x37474c]
const SHAWLS = [0xb23a3a, 0xc98a2b, 0x2f7f7a, 0x9a3f70, 0x3b5a94]

export interface Beast extends Thing {
  kin: Kin
  /** Where it would rather be, across the road. */
  home: number
  /** Which way along the road it is going, and how fast it likes to go. */
  heading: 1 | -1
  walk: number
  /** 0-1: legs moving, head down in the grass. */
  gait: number
  graze: number
  step: number
  /** Which verge it makes for when something is coming, or 0. */
  flee: number
  calm: number
  coat: number
  second: number
  x: number
  y: number
  z: number
  yaw: number
  /** People at a stall or a door, and grazers off the road, are placed in the world rather than along the road. */
  still: boolean
  size: number
  /** Which group it belongs to. */
  flock: number
}

type Scene = 'flock' | 'dogs' | 'yaks' | 'walkers' | 'pickers' | 'monks' | 'none'
const SCENES: Record<RegionId, Partial<Record<Scene, number>>> = {
  kasol: { flock: 2.2, dogs: 1, walkers: 2, none: 7 },
  spiti: { yaks: 3, flock: 1.8, dogs: 0.6, monks: 0.8, walkers: 0.6, none: 5 },
  sikkim: { yaks: 1.2, dogs: 1.4, monks: 1.2, walkers: 2, none: 5.6 },
  darjeeling: { dogs: 1.6, walkers: 2.4, pickers: 3.4, monks: 0.6, none: 4.4 },
  meghalaya: { flock: 1.6, dogs: 1, walkers: 2.4, none: 6.6 },
  munnar: { dogs: 1, walkers: 2, pickers: 3.6, flock: 0.6, none: 5 },
}

const CELL = 170
/** Animals on the road clear to this far from the middle, just past where a wheel can go. */
const CLEAR = 4.35

/** Yaks, dogs, goats and people beside the road. Whatever is on it makes way, always in time. */
export class Herd {
  beasts: Beast[] = []
  /** Only those standing on the road, for others to steer by. */
  onRoad: Beast[] = []
  /** A flock on the road close ahead, and how many flocks the rider has waited for. */
  waited = 0
  /** Which animals have something to say: a grunt, a bleat, a bark. */
  calls: Beast[] = []
  private cells = new Set<number>()
  private p = newRoadPoint()
  private flocks = 0
  private patience = new Map<number, number>()
  private r: () => number

  constructor(private world: World) {
    this.r = rngFrom(world.seed, 4802)
  }

  private make(kin: Kin, s: number, d: number, r: () => number, over: Partial<Beast> = {}): Beast {
    const [half, wide, walk] = BODY[kin]
    const coats = COATS[kin] ?? CLOTHES
    const b: Beast = {
      kin, s, d, half, wide, v: 0, home: d, heading: r() < 0.5 ? 1 : -1, walk, gait: 0, graze: 0, step: r() * 6, flee: 0, calm: 2 + r() * 6,
      coat: coats[Math.floor(r() * coats.length)], second: SHAWLS[Math.floor(r() * SHAWLS.length)], x: 0, y: 0, z: 0, yaw: r() * 6.28, still: false,
      size: 0.92 + r() * 0.16, flock: 0, ...over,
    }
    this.beasts.push(b)
    return b
  }

  private people(site: Site, r: () => number) {
    const s = site.i * STEP
    const put = (kin: Kin, lx: number, lz: number, turn: number, over: Partial<Beast> = {}) => {
      const c = Math.cos(site.yaw)
      const n = Math.sin(site.yaw)
      this.make(kin, s, 9, r, { still: true, x: site.x + c * lx + n * lz, z: site.z - n * lx + c * lz, y: site.y + 0.04, yaw: site.yaw + turn, ...over })
    }
    const { kind } = site
    if (kind === 'chai_stall') {
      put('chaiwala', 0.2, -0.35, 0, { y: site.y + 0.05 })
      put(r() < 0.5 ? 'man' : 'shepherd', 1.9, 2.05, -2.6)
      if (r() < 0.7) put('dog', -2.6, 2.7, 1.2)
    } else if (kind === 'dhaba') {
      put('chaiwala', -1.4, -1.1, 0, { y: site.y + 0.05 })
      put('man', 1.6, 3.5, 2.2)
      put('man', 2.4, 3.3, -2.0)
      put('dog', -4.3, 3.4, 0.5)
    } else if (kind === 'temple' || kind === 'chorten') {
      if (r() < 0.8) put(kind === 'temple' ? 'picker' : 'monk', 0.9, 3.1, Math.PI, kind === 'temple' ? { kin: 'man' } : {})
    } else if (kind === 'viewpoint') {
      if (r() < 0.6) put('man', 0.6, -2.2, Math.PI - 0.3)
      if (r() < 0.4) put('child', -0.4, -2.3, Math.PI + 0.2)
    } else {
      const holy = kind === 'gompa' || kind === 'monastery'
      const n = Math.floor(r() * (holy ? 3.4 : 2.3))
      for (let i = 0; i < n; i++) put(holy ? 'monk' : r() < 0.4 ? 'child' : r() < 0.5 ? 'man' : 'shepherd', (r() - 0.5) * site.hw * 1.5, site.hd + 0.9 + r() * 0.7, (r() - 0.5) * 2)
    }
  }

  private fill(n: number) {
    const { world: w } = this
    const r = rngFrom(w.seed, n, 55)
    const s0 = n * CELL
    let lived = false
    for (const q of w.sites) {
      const s = q.i * STEP
      if (s < s0 || s >= s0 + CELL || !q.kind || !(HOMELY.has(q.kind) || q.kind === 'viewpoint' || q.kind === 'chorten')) continue
      lived = true
      this.people(q, r)
    }
    if (n < 2) return
    const s = s0 + 30 + r() * 100
    const p = w.at(s, this.p)
    const z = p.z
    if (w.drifts(z) > 0.05 || Math.abs(p.k) > 0.04) return
    const mix = SCENES[w.journey.main(z).id]
    let k = r() * Object.values(mix).reduce((a, v) => a + v, 0)
    let scene: Scene = 'none'
    for (const [name, v] of Object.entries(mix)) if ((k -= v) <= 0) { scene = name as Scene; break }
    if (lived && scene !== 'dogs') scene = r() < 0.5 ? 'dogs' : 'walkers'
    const side = r() < 0.5 ? 1 : -1
    if (scene === 'yaks') {
      const many = 1 + Math.floor(r() * 3)
      for (let i = 0; i < many; i++) {
        this.make('yak', s + i * (2.6 + r() * 3), (r() - 0.35) * side * 5, r, { walk: r() < 0.5 ? 0 : BODY.yak[2] * 0.6 })
      }
    } else if (scene === 'flock') {
      const id = ++this.flocks
      const heading = r() < 0.5 ? 1 : -1
      const many = 7 + Math.floor(r() * 7)
      const kin: Kin = r() < 0.6 ? 'goat' : 'sheep'
      for (let i = 0; i < many; i++) this.make(r() < 0.85 ? kin : 'goat', s + (i >> 1) * 1.25 + r() * 0.8, side * (0.2 + r() * 3.6) - side * 0.6, r, { heading, flock: id, walk: 0.85 })
      this.make('shepherd', s - heading * 3 + (heading > 0 ? 0 : (many >> 1) * 1.25), side * 2.2, r, { heading, flock: id, walk: 0.85 })
    } else if (scene === 'dogs') {
      const many = 1 + Math.floor(r() * 2)
      for (let i = 0; i < many; i++) this.make('dog', s + i * 3, (r() - 0.5) * 7, r, { walk: r() < 0.5 ? 0 : 1 })
    } else if (scene === 'walkers' || scene === 'monks') {
      const many = 1 + Math.floor(r() * 2.4)
      const heading = r() < 0.5 ? 1 : -1
      for (let i = 0; i < many; i++) this.make(scene === 'monks' ? 'monk' : (['man', 'child', 'man', 'picker'] as const)[Math.floor(r() * 4)], s + i * 1.2, side * (4.35 + (i % 2) * 0.12), r, { heading, walk: 0.95 + r() * 0.2 })
    } else if (scene === 'pickers') {
      for (let i = 0; i < 7; i++) {
        const at = s + (r() - 0.5) * 34
        const d = side * (9 + r() * 13)
        const q = w.at(at, this.p)
        const x = q.x + Math.cos(q.th) * d
        const zz = q.z - Math.sin(q.th) * d
        if (w.tea(x, zz) < 0.4) continue
        const y = w.height(x, zz)
        if (w.lastDist < 7 || w.lastPad < 2) continue
        this.make('picker', at, d, r, { still: true, x, y: y - 0.05, z: zz, yaw: r() * 6.28 })
      }
    }
  }

  /** `cars` are the other vehicles, which animals fear as much as the rider. */
  update(dt: number, b: Bike, cars: readonly (Thing & { dir: 1 | -1 })[], horn: boolean) {
    const { world: w, r } = this
    this.calls.length = 0
    const from = Math.floor((b.s - 90) / CELL)
    const to = Math.floor((b.s + 430) / CELL)
    for (let n = Math.max(0, from); n <= to; n++) {
      // A stretch that has not been built yet is left for later.
      if (this.cells.has(n) || (n + 1) * CELL >= w.lastS - 20) continue
      this.cells.add(n)
      if (n * CELL > w.firstS + 10) {
        const before = this.beasts.length
        this.fill(n)
        // Nobody steps out under a vehicle that is already there.
        const fresh = this.beasts.splice(before)
        this.beasts.push(...fresh.filter((c) => c.still || !cars.some((q) => Math.abs(q.s - c.s) < 16)))
      }
    }
    for (const n of this.cells) if (n < from - 2 || n > to + 2) this.cells.delete(n)
    // Anyone met is forgotten once they are well behind, and a warp leaves nobody behind.
    this.beasts = this.beasts.filter((c) => c.s > b.s - 140 && c.s < b.s + 700)

    this.onRoad.length = 0
    for (const c of this.beasts) {
      this.live(dt, c, b, cars, horn)
      if (!c.still && Math.abs(c.d) < 5.2) this.onRoad.push(c)
      if (Math.abs(c.s - b.s) < 45 && r() < dt * (c.kin === 'dog' ? 0.06 : FOLK.has(c.kin) ? 0 : 0.035)) this.calls.push(c)
    }

    // ---- patience: sitting still while a flock goes by
    const near = this.beasts.find((c) => c.flock && c.s > b.s - 4 && c.s - b.s < 32)
    if (near && b.v < 1.2) {
      const had = this.patience.get(near.flock) ?? 0
      this.patience.set(near.flock, had + dt)
      if (had < 5 && had + dt >= 5) this.waited++
    }
  }

  private live(dt: number, c: Beast, b: Bike, cars: readonly (Thing & { dir: 1 | -1 })[], horn: boolean) {
    const { world: w, r } = this
    const [, , walk, run, hip] = BODY[c.kin]
    if (c.still) {
      // Heads turn to watch the bike go by.
      if (c.kin === 'child' || c.kin === 'man' || c.kin === 'dog') {
        const dx = b.x - c.x
        const dz = b.z - c.z
        if (dx * dx + dz * dz < 26 * 26) c.yaw += wrapAngle(Math.atan2(dx, dz) - c.yaw) * damp(1.6, dt)
      }
      c.gait *= 1 - damp(4, dt)
      return
    }
    // ---- is anything coming?
    let coming = false
    let where = 0
    const fear = (s: number, d: number, v: number, dir: number, loud: boolean, car: boolean) => {
      const gap = (c.s - s) * dir
      if (gap > -2.5 && gap < 9 + v * (loud ? 4 : 2.9) && (v > 0.6 || car)) {
        coming = true
        where = d
      }
    }
    fear(b.s, b.d, b.v, 1, horn, false)
    for (const q of cars) if (Math.abs(q.s - c.s) < 60) fear(q.s, q.d, Math.abs(q.v), q.dir, false, true)

    let goal = c.home
    let speed = walk
    if (run > 0 && Math.abs(c.d) < CLEAR) {
      if (coming) {
        // The nearer verge, unless that means crossing in front of whatever is coming.
        if (!c.flee) c.flee = Math.abs(c.d - where) < 0.5 ? Math.sign(c.d) || 1 : c.d > where ? 1 : -1
        c.calm = 3 + r() * 5
      } else if ((c.calm -= dt) < 0) c.flee = 0
      if (c.flee) {
        goal = c.flee * CLEAR
        speed = coming ? run : walk
      }
    } else if (c.flee && !coming && (c.calm -= dt) < 0) c.flee = 0
    if (c.flee && Math.abs(c.d) >= CLEAR - 0.15) goal = c.d

    const off = goal - c.d
    let across = Math.abs(off) > 0.12 ? Math.sign(off) * Math.min(speed || walk, Math.abs(off) * 2.4 + 0.1) : 0
    let along = c.walk * c.heading * (c.flee && coming ? 0.25 : 1)
    // Keep a little apart from the rest of the flock.
    if (c.flock) for (const o of this.beasts) {
      if (o === c || o.flock !== c.flock) continue
      const ds = c.s - o.s
      const dd = c.d - o.d
      const m = Math.hypot(ds, dd)
      if (m < 0.95 && m > 0.001) {
        along += (ds / m) * (0.95 - m) * 1.6
        across += (dd / m) * (0.95 - m) * 1.2
      }
    }
    c.v = along
    c.s += along * dt
    c.d = clamp(c.d + across * dt, -4.7, 4.7)
    const pace = Math.hypot(along, across)
    const p = w.at(c.s, this.p)
    if (pace > 0.12) c.yaw += clamp(wrapAngle(p.th + Math.atan2(across, along) - c.yaw), -4.5 * dt, 4.5 * dt)
    // How much of the road it takes up depends on which way it stands.
    const turn = Math.abs(Math.sin(c.yaw - p.th))
    const [half, wide] = BODY[c.kin]
    c.half = half + (wide - half) * turn
    c.wide = wide + (half - wide) * turn
    // Feet stay where they are put: the faster the ground goes by, the quicker the step.
    c.step += (pace * dt) / (hip * Math.max(0.2, swing(c)))
    c.gait += (clamp(pace / Math.max(0.5, walk || 1), 0, 1.6) - c.gait) * damp(7, dt)
    const idle = pace < 0.12 && !FOLK.has(c.kin) && c.kin !== 'dog' && !coming
    c.graze += ((idle ? 0.55 + 0.45 * Math.sin(c.step * 3) : 0) - c.graze) * damp(1.2, dt)
    c.x = p.x + Math.cos(p.th) * c.d
    c.z = p.z - Math.sin(p.th) * c.d
    c.y = p.y - p.bank * c.d - Math.max(0, Math.abs(c.d) - 3.5) * 0.05
  }

  /** Out of the way at the very last, if nothing else has worked. */
  part(b: Bike, cars: readonly Thing[]) {
    for (const c of this.onRoad) {
      for (const q of cars) {
        const close = c.wide + q.wide + 0.05 - Math.abs(c.d - q.d)
        if (close > 0 && Math.abs(c.s - q.s) < c.half + q.half + 0.3) c.d = clamp(c.d + (Math.sign(c.d - q.d) || 1) * close, -5, 5)
      }
      if (Math.abs(c.s - b.s) > c.half + 1) continue
      const close = c.wide + RIDER.wide + 0.06 - Math.abs(c.d - b.d)
      if (close <= 0) continue
      const way = Math.sign(c.d - b.d) || 1
      const to = clamp(c.d + way * close, -5, 5)
      const left = close - Math.abs(to - c.d)
      c.d = to
      if (left > 0) b.d = clamp(b.d - way * left, -4.2, 4.2)
    }
  }
}
