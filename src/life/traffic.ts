import type { Bike } from '../bike/physics.ts'
import { LANE } from '../bike/physics.ts'
import { clamp, damp, rngFrom } from '../world/noise.ts'
import type { RegionId } from '../world/regions.ts'
import { newRoadPoint, type World } from '../world/World.ts'
import { collide, HULL } from './hull.ts'
import { headway, inLine, RIDER, threat, type Thing } from './things.ts'

export type Make = 'truck' | 'bus' | 'hatch' | 'jeep' | 'scooter' | 'tourer'

interface Build {
  half: number
  wide: number
  /** Cruising speed, slowest and fastest, and the sideways pull it takes in a bend. */
  speed: [number, number]
  bend: number
  /** Axles, front and back, from the middle. */
  axles: [number, number]
}
export const BUILD: Record<Make, Build> = {
  truck: { half: 3.65, wide: 1.3, speed: [8, 10.5], bend: 1.7, axles: [2.45, -1.85] },
  bus: { half: 4.65, wide: 1.3, speed: [9, 11.5], bend: 1.9, axles: [2.75, -2.35] },
  hatch: { half: 1.85, wide: 0.86, speed: [10.5, 13], bend: 2.8, axles: [1.08, -1.12] },
  jeep: { half: 2.35, wide: 0.98, speed: [10.5, 13.5], bend: 2.8, axles: [1.25, -1.25] },
  scooter: { half: 0.95, wide: 0.42, speed: [8, 10], bend: 3, axles: [0.64, -0.62] },
  tourer: { half: 1.15, wide: 0.46, speed: [11.5, 14], bend: 3.6, axles: [0.78, -0.7] },
}

export interface Car extends Thing {
  make: Make
  /** 1 travels with the rider, -1 comes the other way. */
  dir: 1 | -1
  /** Speed over the road, never negative. */
  pace: number
  want: number
  /** Sideways speed. */
  side: number
  lean: number
  rolled: number
  braking: boolean
  paint: number
  accent: number
  /** Seconds it has been held up, the thing it is going round, and whether it has already spoken to the rider. */
  held: number
  round: Thing | null
  hailed: boolean
  flash: number
  waving: number
  greeted: boolean
}

/** How often each kind is met, region by region. */
const MIX: Record<RegionId, Record<Make, number>> = {
  kasol: { truck: 4, bus: 2.4, hatch: 3, jeep: 2, scooter: 1.4, tourer: 2.6 },
  spiti: { truck: 3.2, bus: 1, hatch: 0.6, jeep: 3, scooter: 0, tourer: 4.2 },
  sikkim: { truck: 2.4, bus: 0.6, hatch: 1.4, jeep: 5, scooter: 0.6, tourer: 2.2 },
  darjeeling: { truck: 1.8, bus: 0.8, hatch: 2, jeep: 5, scooter: 2, tourer: 1.6 },
  meghalaya: { truck: 4, bus: 1, hatch: 3, jeep: 3, scooter: 1.4, tourer: 1.6 },
  munnar: { truck: 2, bus: 3, hatch: 3, jeep: 2, scooter: 2.6, tourer: 1.8 },
}
const MAKES = Object.keys(BUILD) as Make[]
const PAINT: Record<Make, number[]> = {
  truck: [0xc8551c, 0x24559a, 0x9a2a24, 0x2f7a4a, 0xd9a21e],
  bus: [0xf0e8d6],
  hatch: [0xe8e6df, 0xb4b7ba, 0x9a2320, 0x2c4c74, 0x6d6f70, 0xe8e6df],
  jeep: [0xe8e6df, 0xd8c9a0, 0x2a3f34, 0xb4b7ba, 0x7a2a22],
  scooter: [0x2f7f86, 0xb7352a, 0xe5dcc6, 0x3b4a63],
  tourer: [0x23262a, 0x7a1f1c, 0x3f4a33, 0x8a8478],
}
const JACKET = [0xc4602a, 0x2d5a68, 0x3a3a3c, 0x8f8a5a, 0x7d2b2a]

const HERE = 1.85
/** The far edge a vehicle may use. */
const VERGE = 3.9
const REACH = 1050
const TAIL = 190

/** Something said by a vehicle this frame. */
export interface Hail {
  car: Car
  what: 'horn' | 'greet'
}

/**
 * The other people on the road. They keep left, slow for bends, speed breakers and animals, make room when they
 * meet the rider, and never touch anyone. Pure numbers: Life.ts draws them and the soundscape listens to them.
 */
export class Traffic {
  cars: Car[] = []
  /** Filled every update; whoever is interested reads it before the next one. */
  hails: Hail[] = []
  /** How many share the road: 1 is an ordinary day. */
  busy = 1
  private p = newRoadPoint()
  private q = newRoadPoint()
  private r: () => number
  private due = 0
  private started = false
  private rider: Thing = { s: 0, d: LANE, ...RIDER, v: 0 }
  /** The same with elbow room, for planning a line on auto-ride. */
  private roomy: Thing = { s: 0, d: LANE, half: 1.05, wide: 0.42, v: 0 }
  /** What the self-riding rider is going round, and on which side. */
  private over: { o: Thing; line: number } | null = null
  private wait = 0
  private sight: Thing = { s: 0, d: 0, half: 0, wide: 0, v: 0 }

  constructor(private world: World) {
    this.r = rngFrom(world.seed, 4801)
  }

  private roll(z: number): Make {
    const mix = MIX[this.world.journey.main(z).id]
    let k = this.r() * MAKES.reduce((a, m) => a + mix[m], 0)
    for (const m of MAKES) if ((k -= mix[m]) <= 0) return m
    return 'truck'
  }

  add(make: Make, dir: 1 | -1, s: number): Car {
    const { r } = this
    const b = BUILD[make]
    const want = b.speed[0] + r() * (b.speed[1] - b.speed[0])
    const paints = PAINT[make]
    const car: Car = {
      make, dir, s, d: dir * HERE, half: b.half, wide: b.wide, v: dir * want * 0.8, pace: want * 0.8, want, side: 0, lean: 0, rolled: r() * 6,
      braking: false, paint: paints[Math.floor(r() * paints.length)], accent: JACKET[Math.floor(r() * JACKET.length)],
      held: 0, round: null, hailed: false, flash: 0, waving: 0, greeted: false,
    }
    this.cars.push(car)
    return car
  }

  /** Can the rider's eye reach the road at s, or does the hill hide it? */
  private hidden(b: Bike, s: number) {
    const p = this.world.at(s, this.p)
    for (const t of [0.25, 0.45, 0.65, 0.82]) {
      const x = b.x + (p.x - b.x) * t
      const z = b.z + (p.z - b.z) * t
      if (this.world.height(x, z, 8) > b.y + 1.9 + (p.y + 2.4 - b.y - 1.9) * t + 1) return true
    }
    return false
  }

  private free(s: number, dir: number, gap: number) {
    return this.cars.every((c) => c.dir !== dir || Math.abs(c.s - s) > gap)
  }

  private spawn(b: Bike, from: number) {
    const { world: w, r } = this
    const dir = r() < 0.62 ? -1 : 1
    let s = 0
    // Come round a bend rather than out of thin air. On an open hillside, far enough off to be a speck.
    for (let at = from; at <= 760 && !s; at += 45) if (at > 620 || this.hidden(b, b.s + at)) s = b.s + at
    // Someone who has stopped for a while is passed from behind as well.
    if (dir > 0 && b.v < 3 && r() < 0.7) s = b.s - 150
    if (!s || s > w.lastS - 120 || s < w.firstS + 60 || !this.free(s, dir, 48)) return
    const make = this.roll(w.at(s, this.p).z)
    this.add(make, dir, s)
    // Tourers ride in company.
    if (make === 'tourer') {
      const more = Math.floor(r() * 3)
      for (let n = 1; n <= more; n++) if (this.free(s - dir * n * 15, dir, 10)) this.add('tourer', dir, s - dir * n * 15).want = this.cars[this.cars.length - 1 - 1].want
    }
  }

  /** `beasts` are the animals and people on the road; `blocked` says how fast something at s, d may go for the toy train. */
  update(dt: number, b: Bike, beasts: readonly Thing[], horn: boolean, blocked: (at: Thing, dir: 1 | -1) => number) {
    const { world: w, cars, rider } = this
    this.hails.length = 0
    rider.s = b.s
    rider.d = b.d
    rider.v = b.v

    this.due -= dt
    if (!this.started) {
      this.started = true
      for (const at of [190, 330, 520]) this.spawn(b, at)
    }
    if (this.due <= 0) {
      this.due = 3.5 + this.r() * 6
      if (cars.length < 7 * this.busy) this.spawn(b, 170)
    }
    this.cars = cars.filter((c) => {
      const off = c.s - b.s
      // Anyone stuck for good quietly goes once nobody is looking.
      return off > -TAIL && off < REACH && c.s > w.firstS + 20 && c.s < w.lastS - 40 && !(c.held > 40 && off < -30)
    })
    for (const c of this.cars) this.drive(dt, c, b, beasts, horn, blocked)
    this.spread()
  }

  /** Two vehicles squeezing past each other share out the last few centimetres. */
  private spread() {
    const { cars } = this
    for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i]
      const c = cars[j]
      if (Math.abs(a.s - c.s) > a.half + c.half + 0.2) continue
      const close = a.wide + c.wide + 0.06 - Math.abs(a.d - c.d)
      if (close <= 0) continue
      const way = Math.sign(a.d - c.d) || 1
      const shove = (q: Car, by: number) => {
        const was = q.d
        q.d = clamp(q.d + by, q.wide - VERGE - 0.3, VERGE + 0.3 - q.wide)
        return Math.abs(by) - Math.abs(q.d - was)
      }
      const short = shove(a, (way * close) / 2) + shove(c, (-way * close) / 2)
      if (short > 0.001) {
        shove(a, way * short)
        shove(c, -way * short)
      }
    }
  }

  private drive(dt: number, c: Car, b: Bike, beasts: readonly Thing[], horn: boolean, blocked: (at: Thing, dir: 1 | -1) => number) {
    const { world: w, q, rider } = this
    const { dir } = c
    const build = BUILD[c.make]
    let limit = c.want
    let bend = 0
    for (const a of [2, 10, 20, 32, 46]) {
      const k = Math.abs(w.at(c.s + dir * a, q).k)
      bend = Math.max(bend, k)
      const corner = Math.sqrt(build.bend / Math.max(1e-4, k))
      limit = Math.min(limit, Math.sqrt(corner * corner + 2 * 1.5 * Math.max(0, a - 3)))
    }
    for (const at of w.bumps) {
      const gap = (at - c.s) * dir
      if (gap > -c.half - 1 && gap < 70) limit = Math.min(limit, Math.sqrt(9 + 2 * 1.3 * Math.max(0, gap - c.half)))
    }
    limit = Math.min(limit, blocked(c, dir))

    // ---- whoever is in the way
    const away = (b.s - c.s) * dir
    const meets = dir < 0 && away > -6 && away < 95
    const chased = dir > 0 && away < c.half + 3 && away > -46
    let first: Thing | null = null
    let facing = false
    const look = (o: Thing) => {
      const most = o === rider ? headway(c, dir, o, 1.5, 3, 0.1) : headway(c, dir, o)
      if (most < 1e3 && o.v * dir < -0.1) facing = true
      if (most < limit) {
        limit = most
        first = o
      }
    }
    look(rider)
    for (const o of this.cars) if (o !== c) look(o)
    for (const o of beasts) look(o)

    // ---- the line to keep
    const edge = VERGE - c.wide
    const lane = Math.min(HERE, edge)
    let line = lane
    if (meets) {
      // Room for the rider, and as much as there is for one on the wrong side.
      const wrong = b.d < 0.5
      line = wrong ? edge : Math.min(edge, lane + 0.35)
      if (wrong && away < 70 && away > 0) {
        c.flash = 1.2
        if (!c.hailed && b.v > 2) {
          c.hailed = true
          this.hails.push({ car: c, what: 'horn' })
        }
      }
    } else if (facing || c.held > 2) line = edge
    else if (chased) line = Math.min(edge, lane + (horn || away > -30 ? 0.95 : 0.4))

    // ---- going round what will not move on
    const blockage = first as Thing | null
    if (blockage && Math.abs(blockage.v) < 3.2 && c.pace < 5) c.held += dt
    else if (c.pace > 1) c.held = Math.max(0, c.held - dt * 2)
    if (!c.round && blockage && blockage.v * dir > -0.2 && c.held > 1.6 && bend < 0.05) c.round = blockage
    if (c.round) {
      const o = c.round
      const past = (c.s - o.s) * dir
      if (past > c.half + o.half + 2 || past < -45 || Math.abs(o.v) > c.want * 0.8) c.round = null
      else {
        const by = c.wide + o.wide + 0.5
        const left = o.d * dir + by
        const right = o.d * dir - by
        const busy = (at: number) => at < 0.2 && [rider, ...this.cars].some((t) => t !== c && t !== o && t.v * dir <= 0.1 && (t.s - c.s) * dir > 0 && (t.s - c.s) * dir < 75 && inLine(at * dir, c.wide, t))
        const taken = (at: number) => [rider, ...this.cars, ...beasts].some((t) => t !== c && t !== o && Math.abs(t.s - c.s) < c.half + t.half + 6 && inLine(at * dir, c.wide, t))
        const fits = left <= edge && !taken(left)
        const goes = right >= -edge && !busy(right) && !taken(right)
        // Whichever side it is already on, when both will do.
        if (fits && !(goes && c.d * dir < o.d * dir - 0.3)) line = left
        else if (goes) line = right
      }
    }

    // Never sideways into somebody: stop short of whoever is alongside, or will be in a moment.
    let goal = line * dir
    const reach = 3 + c.pace * 1.5
    const beside = (o: Thing) => {
      const gap = (o.s - c.s) * dir
      const room = c.half + o.half
      if (o === c || gap < -room - 2.5 - Math.max(0, o.v * dir - c.pace) * 1.5 || gap > room + reach) return
      // Past the rider it only needs its real width, and the bit a stiff body cuts off a bend.
      const apart = o === rider ? HULL[c.make].wide + o.wide + 0.16 + c.half * c.half * Math.abs(w.at(c.s, q).k) * 0.5 : c.wide + o.wide + 0.24
      if (o.d >= c.d) goal = Math.min(goal, o.d - apart)
      else goal = Math.max(goal, o.d + apart)
    }
    beside(rider)
    for (const o of this.cars) beside(o)
    for (const o of beasts) beside(o)
    goal = clamp(goal, -edge, edge)

    // ---- drive
    const dv = limit - c.pace
    const pull = clamp(dv * (dv < 0 ? 2.6 : 0.7), -6.5, build.bend > 2.5 ? 1.7 : 1)
    c.pace = Math.max(0, c.pace + pull * dt)
    if (limit < 0.05 && c.pace < 0.1) c.pace = 0
    c.braking = pull < -0.7 || c.pace < 0.1
    c.v = c.pace * dir
    // Held up, it shuffles over a little at a time.
    const quick = Math.max(c.held > 1.6 ? 0.6 : 0, Math.min(1.7, c.pace * 0.3))
    c.side += (clamp((goal - c.d) * 1.3, -quick, quick) - c.side) * damp(3.5, dt)
    if (c.pace < 0.05 && c.held <= 1.6) c.side = 0
    c.d = clamp(c.d + c.side * dt, -edge, edge)
    c.s += c.v * dt
    c.rolled += c.pace * dt
    const k = w.at(c.s, q).k * dir
    c.lean += (Math.atan((c.pace * c.pace * k) / 9.81 + (c.side * dir) * 0.12) - c.lean) * damp(5, dt)
    c.flash = Math.max(0, c.flash - dt)

    // ---- manners
    if (c.make === 'tourer') {
      const gap = Math.abs(away)
      const near = away > -3 && away < 75 && dir < 0
      c.waving += ((near ? 1 : 0) - c.waving) * damp(5, dt)
      if (horn && gap < 60 && !c.greeted) {
        c.greeted = true
        this.hails.push({ car: c, what: 'greet' })
      }
    }
    // Hill manners: one toot before a blind bend, if there is somebody to hear it.
    if (!c.hailed && bend > 0.045 && meets && (c.make === 'truck' || c.make === 'bus' || c.make === 'jeep')) {
      c.hailed = true
      this.hails.push({ car: c, what: 'horn' })
    }
    if (dir > 0 && away > 0 && away < 30 && c.held > 3 && !c.hailed) {
      c.hailed = true
      this.hails.push({ car: c, what: 'horn' })
    }
  }

  /** The last word, once everyone has moved: the bike slides off whatever bodywork it touches. */
  part(b: Bike) {
    // Between two of them, pushed off one may mean pushed into the other.
    for (let n = 0; n < 4; n++) {
      let met = 0
      for (const c of this.cars) if (collide(this.world, b, c)) met++
      if (met < 2 && n) break
      if (!met) break
    }
  }

  /**
   * How fast the rider may go for what is ahead, and with auto-ride on, the line that goes round it.
   * Slower company is overtaken only when the far lane is empty for long enough.
   */
  guide(dt: number, b: Bike, beasts: readonly Thing[], auto: boolean): { clear: number; line: number } {
    const { roomy: rider, world: w } = this
    rider.s = b.s
    rider.d = b.d
    rider.v = b.v
    let clear = Infinity
    if (!auto) {
      this.over = null
      const { k } = w.at(b.s, this.q)
      for (const c of this.cars) {
        const { half, wide } = HULL[c.make]
        const sight = this.sight
        sight.s = c.s
        sight.d = c.d
        sight.v = c.v
        sight.half = half
        sight.wide = wide
        clear = Math.min(clear, threat(b, k, sight, 0.03, 6.5))
      }
      for (const o of beasts) clear = Math.min(clear, threat(b, k, o, 0.22, 5))
      return { clear, line: LANE }
    }
    let first: Thing | null = null
    let near = 62
    for (const list of [this.cars as readonly Thing[], beasts]) for (const o of list) {
      // Creeping out from behind something that has stopped, only its real size counts.
      const round = o === this.over?.o && b.v < 2.5 && Math.abs(o.v) < 0.3
      clear = Math.min(clear, round ? Math.min(1.8, threat(b, w.at(b.s, this.q).k, o, 0.02, 3)) : headway(rider, 1, o, 1.6, 3.4))
      const gap = o.s - b.s
      // Whatever stands in the way of the rider's own lane, not only of where the bike is just now.
      if (gap > 0 && gap < near && o.v < 13 && o.v > -0.2 && inLine(LANE, rider.wide, o)) {
        near = gap
        first = o
      }
    }
    const free = (line: number, need: number) => ![...this.cars, ...beasts].some((o) => o !== first && o !== this.over?.o && o.s > b.s - 3 && o.s - b.s < need && inLine(line, rider.wide, o))
    if (this.over) {
      const { o } = this.over
      const past = b.s - o.s
      if (past > o.half + 7 || past < -80 || o.v > b.v + 3) this.over = null
      // It drifts, so the line follows it.
      else if (Math.abs(this.over.line - o.d) < o.wide + rider.wide + 0.4) this.over.line += Math.sign(this.over.line - o.d) * dt
    } else if (first) {
      const o = first as Thing
      this.wait += dt
      const by = o.wide + rider.wide + 0.62
      const inner = o.d - by
      const outer = o.d + by
      const time = (near + o.half + 9) / Math.max(3, 14 - Math.max(0, o.v))
      const need = Math.min(230, time * (14 + 11))
      let straight = true
      for (let a = 0; a < 70; a += 14) if (Math.abs(w.at(b.s + a, this.q).k) > 0.02) straight = false
      if (outer <= 3.3 && free(outer, near + 12)) this.over = { o, line: outer }
      else if (inner > 0.55 && free(inner, near + 12)) this.over = { o, line: inner }
      // Into the other lane: only with a clear view, or creeping round something that is not going anywhere.
      else if (inner >= -3.3 && (straight || (o.v < 0.5 && this.wait > 2.5)) && free(inner, straight ? need : 45) && free(Math.min(inner, -HERE), straight ? need : 45)) this.over = { o, line: inner }
    } else this.wait = 0
    return { clear, line: this.over?.line ?? LANE }
  }
}
