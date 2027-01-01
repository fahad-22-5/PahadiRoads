import { grainAt, humpAt, type Bike } from '../bike/physics.ts'
import { clamp, smoothstep } from '../world/noise.ts'
import type { World } from '../world/World.ts'
import { rushOf } from './rush.ts'

/** One-off knocks: how strongly each motor turns, for how long, and how fast it flutters. */
const KNOCKS = {
  /** The gearbox changing by itself: felt, but only just. */
  easy: { low: 0.3, high: 0.38, last: 0.07, flutter: 0 },
  clean: { low: 0.4, high: 0.55, last: 0.08, flutter: 0 },
  neutral: { low: 0, high: 0.3, last: 0.06, flutter: 0 },
  rough: { low: 0.7, high: 0.6, last: 0.11, flutter: 0 },
  crunch: { low: 0.35, high: 1, last: 0.3, flutter: 16 },
  overrev: { low: 0.15, high: 0.5, last: 0.06, flutter: 0 },
  stall: { low: 1, high: 0.4, last: 0.26, flutter: 0 },
  start: { low: 0.7, high: 0.25, last: 0.16, flutter: 0 },
  /** A wheel coming back down. */
  land: { low: 0.65, high: 0.3, last: 0.12, flutter: 0 },
} as const

/** Jolts are kept this long, because a controller is only told what to do about twenty times a second. */
const HOLD = 0.03
/** Half the distance between the toy train's rails, in metres. */
const GAUGE = 0.305

/**
 * What the bike would send up through the bars to a controller, however much of the riding it does by itself.
 * `low` is the heavy motor and `high` the light one, 0-1. `clutch`, `gas`, `front` and `back` are for controllers that can shake
 * the trigger those are on by itself.
 */
export class Feel {
  low = 0
  high = 0
  clutch = 0
  gas = 0
  front = 0
  back = 0
  private box: Bike['box'] = null
  private gear = -1
  private stood = 0
  private kicks = 0
  private stalls = 0
  private cranking = false
  private knock: (typeof KNOCKS)[keyof typeof KNOCKS] = KNOCKS.clean
  private age = Infinity
  private t = 0
  /** How hard the wheels are being thrown up or down just now, 0-1, and how long ago that was. */
  private jolt = 0
  private since = 0
  private aloft = 0
  /** How far each wheel is to the side of the toy train's line. */
  private beside = [NaN, NaN]

  private hit(what: keyof typeof KNOCKS) {
    this.knock = KNOCKS[what]
    this.age = 0
  }

  /** The hardest knock either wheel is taking from what it is rolling over, 0-1. */
  private ground(b: Bike, world: World) {
    const v = Math.abs(b.v)
    let most = 0
    for (let i = 0; i < 2; i++) {
      const at = b.s + (i ? -0.5 : 0.5) * b.spec.wheelbase
      // The speed at which the wheel itself goes up or down. Climbing a speed breaker is the thump; coming off it is soft,
      // which keeps the two wheels apart.
      const x = world.bumpAt(at)
      const climb = (humpAt(x + 0.05) - humpAt(x - 0.05)) * 10 * b.v
      const hump = climb > 0 ? climb : climb * -0.18
      const grain = (Math.abs(grainAt(at + 0.05, b.gravel, b.broken, b.spec.rough) - grainAt(at - 0.05, b.gravel, b.broken, b.spec.rough)) * 10) * v
      most = Math.max(most, 1 - Math.exp(-hump * 1.1), 0.72 * (1 - Math.exp(-((grain * 0.85) ** 1.7))))
      // The toy train's rails, one after the other.
      const line = world.track(at)
      const off = line === null ? NaN : b.d - line
      const was = this.beside[i]
      this.beside[i] = off
      if (v > 0.5 && Math.abs(off - was) < 0.5 && [-GAUGE, GAUGE].some((r) => off > r !== was > r)) most = Math.max(most, 0.3 + 0.35 * smoothstep(2, 14, v))
    }
    return most
  }

  /**
   * `gust` is the air thrown aside by whatever is passing, 0-1. `share` is how much of it all to let through.
   * `world` is the road, for speed breakers, potholes, streams and rails.
   */
  update(dt: number, b: Bike, gust = 0, share = 1, world: World | null = null) {
    const { box } = b
    if (box !== this.box) {
      this.box = box
      this.kicks = box?.kicks ?? 0
      this.stalls = box?.stalls ?? 0
      this.cranking = false
      this.gear = -1
      this.age = Infinity
    }
    this.t = (this.t + dt) % 60
    this.age += dt
    this.stood = b.v > 0.5 ? 0 : this.stood + dt
    if (box) {
      if (box.kicks !== this.kicks) {
        this.kicks = box.kicks
        if (box.said !== 'none') this.hit(box.said === 'clean' && box.gear === 0 ? 'neutral' : box.said)
      }
      if (this.cranking && !box.cranking && box.on) this.hit('start')
      this.cranking = box.cranking > 0
      if (box.stalls !== this.stalls) {
        this.stalls = box.stalls
        this.hit('stall')
      }
    } else if (b.gear !== this.gear) {
      if (this.gear >= 0 && b.v > 1) this.hit('easy')
      this.gear = b.gear
    }
    const wave = (hz: number) => (Math.sin(this.t * hz * Math.PI * 2) > 0 ? 1 : 0)
    let low = 0
    let high = 0

    const on = !box || box.on
    const load = on ? b.throttle * b.spec.thump : 0
    if (on) {
      // A big single at idle: a slow, soft pulse that melts away as it spins up. Left standing by itself, it does not go on for ever.
      low += 0.13 * wave(3.6) * clamp((2000 - b.rpm) / 700, 0, 1) * (box ? 1 : clamp((9 - this.stood) / 3, 0, 1))
      // Pulling hard it can be felt working, most of all low down.
      low += 0.11 * load * clamp((4200 - b.rpm) / 2400, 0.25, 1)
      // Too high a gear shakes the whole bike.
      low += 0.75 * b.lug * (0.35 + 0.65 * wave(6))
      if (box?.limiting) high += 0.35
    }
    if (box?.cranking) low += 0.35 * wave(5.4)
    // The bite point: a fine tremble that begins as the plates touch, and stops once they turn together.
    const rub = box && box.gear && box.on ? clamp(Math.abs(box.slip) / 400, 0, 1) * clamp(box.engaged / 0.06, 0, 1) * (box.locked ? 0 : 1) : 0
    const strain = box ? clamp(Math.abs(box.torque) / box.spec.clutch.capacity, 0, 1) : 0
    this.clutch = rub * (0.25 + 0.5 * strain)
    high += rub * (0.12 + 0.3 * strain)
    // The brakes letting go and biting again.
    if (b.abs > 0.3) {
      high += 0.45 * wave(9)
      low += 0.3 * (1 - wave(9))
    }
    // Loose stones crackle in the light motor.
    const rolling = smoothstep(1, 10, b.v)
    const stones = Math.max(b.gravel, b.broken * 0.6) * rolling
    high += stones * (0.14 + 0.16 * Math.abs(Math.sin(b.s * 3.1) * Math.sin(b.s * 7.7)))
    // The tar singing in the tyres, from about 25 km/h up, and the engine in the bars as it spins up: a big single far more than a smooth twin.
    const swell = 0.85 + 0.15 * Math.sin(this.t * 7.3)
    high += 0.24 * smoothstep(5, 28, b.v) * swell
    if (on) high += (0.05 + 0.12 * b.spec.thump) * smoothstep(0.35, 0.95, b.rpm / b.spec.redline) * smoothstep(1, 6, b.v) * (0.6 + 0.4 * b.throttle)
    // The wind, leaning on the rider in shoves.
    const fast = rushOf(b.v)
    low += fast * (0.17 + 0.1 * Math.sin(this.t * 5.3) * Math.sin(this.t * 2.1))
    high += gust * 0.12
    low += gust * 0.3
    low += b.rattle * 0.14 * rolling + b.hit * 0.35 + b.hop * 0.7 + b.lock * 0.3
    if (world) {
      // Speed breakers, potholes and rails: the front wheel, and then the back one.
      const now = this.ground(b, world)
      this.since += dt
      if (now >= this.jolt) {
        this.jolt = now
        this.since = 0
      } else if (this.since > HOLD) this.jolt = Math.max(now, this.jolt * Math.exp(-38 * dt))
      low += this.jolt
      high += 0.55 * Math.max(0, this.jolt - 0.25)
      // Water pulling at the wheels.
      const wade = world.wading(b.s) * smoothstep(0.5, 5, b.v)
      low += wade * (0.24 + 0.14 * Math.sin(this.t * 9) * Math.sin(this.t * 4.1))
      high += wade * 0.12
    }
    if (this.aloft > 0.04 && Math.abs(b.lift) < 0.012) {
      this.hit('land')
      this.aloft = 0
    } else this.aloft = Math.max(this.aloft * Math.exp(-3 * dt), Math.abs(b.lift))
    high += b.spin * 0.35 + b.scrape * 0.4
    // The fork diving under hard braking.
    low += 0.12 * b.braking * smoothstep(4, 8, -b.accel)

    const bite = b.abs > 0.3 ? 0.35 + 0.45 * wave(9) : 0
    this.front = clamp(Math.max(bite, 0.16 * b.braking * smoothstep(2, 14, b.v)), 0, 1) * share
    this.back = clamp(Math.max(bite * 0.6, b.lock * 0.6), 0, 1) * share
    this.gas = clamp(0.14 * load + b.spin * 0.6 + (box?.limiting ? 0.5 : 0), 0, 1) * share
    this.clutch *= share
    const { knock } = this
    if (this.age < knock.last) {
      const beat = knock.flutter ? 0.4 + 0.6 * wave(knock.flutter) : 1
      low = Math.max(low, knock.low * beat)
      high = Math.max(high, knock.high * beat)
    }
    this.low = clamp(low, 0, 1) * share
    this.high = clamp(high, 0, 1) * share
    return this
  }
}
