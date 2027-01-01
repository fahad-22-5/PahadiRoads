import type { Bike } from '../bike/physics.ts'
import { clamp } from '../world/noise.ts'

/** One-off knocks: how strongly each motor turns, for how long, and how fast it flutters. */
const KNOCKS = {
  clean: { low: 0.4, high: 0.55, last: 0.08, flutter: 0 },
  neutral: { low: 0, high: 0.3, last: 0.06, flutter: 0 },
  rough: { low: 0.7, high: 0.6, last: 0.11, flutter: 0 },
  crunch: { low: 0.35, high: 1, last: 0.3, flutter: 16 },
  overrev: { low: 0.15, high: 0.5, last: 0.06, flutter: 0 },
  stall: { low: 1, high: 0.4, last: 0.26, flutter: 0 },
  start: { low: 0.7, high: 0.25, last: 0.16, flutter: 0 },
} as const

/**
 * What the bike would send up through the bars, for a controller in Manual mode.
 * `low` is the heavy motor and `high` the light one, 0-1. `clutch` is for controllers that can shake the clutch trigger by itself.
 */
export class Feel {
  low = 0
  high = 0
  clutch = 0
  private box: Bike['box'] = null
  private kicks = 0
  private stalls = 0
  private cranking = false
  private knock: (typeof KNOCKS)[keyof typeof KNOCKS] = KNOCKS.clean
  private age = Infinity
  private t = 0

  private hit(what: keyof typeof KNOCKS) {
    this.knock = KNOCKS[what]
    this.age = 0
  }

  update(dt: number, b: Bike) {
    const { box } = b
    this.low = this.high = this.clutch = 0
    if (!box) {
      this.box = null
      return this
    }
    if (box !== this.box) {
      this.box = box
      this.kicks = box.kicks
      this.stalls = box.stalls
      this.cranking = false
      this.age = Infinity
    }
    this.t = (this.t + dt) % 60
    this.age += dt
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
    const wave = (hz: number) => (Math.sin(this.t * hz * Math.PI * 2) > 0 ? 1 : 0)
    let low = 0
    let high = 0

    if (box.on) {
      // A big single at idle: a slow, soft pulse that melts away as it spins up.
      low += 0.13 * wave(3.6) * clamp((2000 - b.rpm) / 700, 0, 1)
      // Too high a gear shakes the whole bike.
      low += 0.75 * b.lug * (0.35 + 0.65 * wave(6))
      if (box.limiting) high += 0.35
    }
    if (box.cranking) low += 0.35 * wave(5.4)
    // The bite point: a fine tremble that begins as the plates touch, and stops once they turn together.
    const rub = box.gear && box.on ? clamp(Math.abs(box.slip) / 400, 0, 1) * clamp(box.engaged / 0.06, 0, 1) * (box.locked ? 0 : 1) : 0
    const strain = clamp(Math.abs(box.torque) / box.spec.clutch.capacity, 0, 1)
    this.clutch = rub * (0.25 + 0.5 * strain)
    high += rub * (0.12 + 0.3 * strain)
    // The brakes letting go and biting again.
    if (b.abs > 0.3) {
      high += 0.45 * wave(9)
      low += 0.3 * (1 - wave(9))
    }
    low += b.rattle * 0.5 + b.hit * 0.35 + b.hop * 0.7
    high += b.spin * 0.35 + b.scrape * 0.4
    const { knock } = this
    if (this.age < knock.last) {
      const on = knock.flutter ? 0.4 + 0.6 * wave(knock.flutter) : 1
      low = Math.max(low, knock.low * on)
      high = Math.max(high, knock.high * on)
    }
    this.low = clamp(low, 0, 1)
    this.high = clamp(high, 0, 1)
    return this
  }
}
