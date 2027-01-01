import { NO_AIDS, type Aids, type DriveSpec } from './drive.ts'

const RPM = 30 / Math.PI
/** Closer than this the plates can take hold of one another, rad/s. */
const NEAR = 14
/** A dead engine turned by its own compression, Nm. */
const COMPRESSION = 15
/** What fighting too high a gear costs on top, Nm. Enough for it to lose in the end. */
const LABOUR = 5

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}

/** What a good rider would do with the gear lever now: 1 up, -1 down, 0 leave it. */
export function advice(box: Drivetrain, throttle: number): 1 | -1 | 0 {
  const { spec, gear } = box
  if (!box.on || !gear || box.shifting > 0 || engagement(spec.clutch, box.lever) < 0.9) return 0
  const rpm = box.gearboxRpm
  const [, starts] = spec.lug
  if (gear < spec.gears.length) {
    const next = (rpm * spec.gears[gear]) / spec.gears[gear - 1]
    // Early when ambling, late when in a hurry, and never into a gear that would labour.
    if (rpm > spec.redline * (0.5 + 0.38 * smooth(0.2, 0.9, throttle)) && next > starts * 1.05) return 1
  }
  if (gear > 1 && throttle > 0.08 && rpm < starts * (gear > 2 ? 1 : 0.8)) return -1
  return 0
}

export type ShiftResult = 'clean' | 'rough' | 'crunch' | 'overrev' | 'none'

/** What the bike is doing at the back tyre during one step. */
export interface Ground {
  /** Speed along the road, m/s, - when rolling back. */
  v: number
  /** Everything else that speeds the bike up or slows it: slope, wind, brakes, m/s². */
  other: number
  /** The most the tyre can push the bike, and hold it back, m/s². */
  push: number
  hold: number
}

/** How far the plates are pressed together, 0-1, for how far the lever is pulled, 0-1. */
export function engagement(c: DriveSpec['clutch'], pulled: number) {
  return clamp((c.bite - pulled) / (c.bite - c.home), 0, 1) ** c.curve
}

/**
 * Engine and back wheel turning separately, joined by a clutch and a sequential gearbox.
 * Knows nothing about the screen, the road's shape or the controller. Step it at a fixed 120 Hz.
 */
export class Drivetrain {
  /** Engine speed, rad/s. */
  w: number
  /** 0 is neutral. */
  gear = 0
  on = true
  /** Seconds the starter has been turning, or 0. */
  cranking = 0
  /** Set when it died by itself rather than by the switch. */
  stalled = false
  private low = 0
  private cut = 0
  /** Broken drive during a change, seconds left. */
  shifting = 0
  /** Where the engine is in its cycle, which is what makes it shudder when it labours. */
  private beat = 0
  /** Throttle as last given, 0-1. */
  private twist = 0
  private pulled = 0
  aids: Aids = NO_AIDS
  /** How far anti-stall is holding the clutch open, 0-1. */
  saving = 0
  /** Seconds left of a blip, and the engine speed it is making for, rad/s. */
  private blip = 0
  private meetAt = 0

  // ---- for the screen, the sound and the tests
  engaged = 0
  /** Carried by the clutch, Nm, + when the engine drives the wheel. */
  torque = 0
  /** The two sides turning as one. */
  locked = false
  /** The tyre, rather than the clutch, is what is slipping: + spinning, - hopping. 0-1. */
  skid = 0
  lug = 0
  limiting = false
  /** Counted up each time, so sound, rumble and the rider can all notice in their own time: boots on the lever, and stalls. */
  kicks = 0
  stalls = 0
  /** What came of the last kick, and which way it went. */
  said: ShiftResult = 'none'
  way: 1 | -1 = 1
  /** Speed of the gearbox side of the clutch, rad/s. */
  inner = 0

  constructor(public spec: DriveSpec) {
    this.w = spec.idle / RPM
  }

  /** How far the clutch was pulled in the last step, by the rider or by anti-stall. */
  get lever() {
    return this.pulled
  }
  get rpm() {
    return this.w * RPM
  }
  get gearboxRpm() {
    return this.inner * RPM
  }
  get slip() {
    return this.gear ? this.rpm - this.gearboxRpm : 0
  }

  /** Engine turns for each turn of the wheel. */
  ratio(gear = this.gear) {
    const { gears, primary, final } = this.spec
    return gear ? gears[gear - 1] * primary * final : 0
  }

  /** How hard the engine is being asked to work, 0-1: a little for turning itself, the rest for what the clutch is passing on. */
  get load() {
    return this.on ? clamp(this.twist * 0.6 + (Math.max(0, this.torque) / this.best(4000)) * 0.55, 0, 1) : 0
  }

  /** Full-throttle pull at the crank, Nm. */
  private best(rpm: number) {
    const t = this.spec.torque
    if (rpm <= t[0][0]) return t[0][1]
    for (let i = 1; i < t.length; i++) {
      if (rpm > t[i][0]) continue
      const [a, b] = [t[i - 1], t[i]]
      return a[1] + ((b[1] - a[1]) * (rpm - a[0])) / (b[0] - a[0])
    }
    return t[t.length - 1][1]
  }

  /** Drag of the engine with the throttle shut, Nm. */
  drag(rpm = this.rpm) {
    const [rest, more] = this.spec.braking
    return rest + more * clamp(rpm / this.spec.redline, 0, 1.3)
  }

  /** Is the drive broken, by the lever, by neutral or in the middle of a change? */
  get free() {
    return this.gear === 0 || this.shifting > 0 || engagement(this.spec.clutch, this.pulled) < 0.03
  }

  /** Takes up a ride that is already going, or stands ready to set off. */
  sync(v: number, gear?: number, wheelRadius = 0.33) {
    this.on = true
    this.stalled = false
    this.cranking = this.low = this.cut = this.shifting = this.lug = this.skid = this.torque = 0
    this.twist = this.pulled = this.saving = this.blip = 0
    const top = this.spec.gears.length
    if (v < 1.5) this.gear = 0
    else {
      this.gear = clamp(gear ?? 1, 1, top)
      const rpm = (g: number) => (v / wheelRadius) * this.ratio(g) * RPM
      while (this.gear > 1 && rpm(this.gear) < this.spec.lug[1]) this.gear--
      while (this.gear < top && rpm(this.gear) > this.spec.redline * 0.8) this.gear++
    }
    this.inner = (v / wheelRadius) * this.ratio()
    this.w = Math.max(this.spec.idle / RPM, this.inner)
  }

  /** One click of the lever. `half` is the light touch that finds neutral between first and second. */
  change(by: 1 | -1, v: number, wheelRadius: number, half = false): ShiftResult {
    const said = this.move(by, v, wheelRadius, half)
    this.kicks++
    this.said = said
    this.way = by
    return said
  }

  private move(by: 1 | -1, v: number, wheelRadius: number, half: boolean): ShiftResult {
    const { gear, spec } = this
    let to: number
    if (half) {
      if (!(gear === 1 && by > 0) && !(gear === 2 && by < 0)) return 'none'
      to = 0
    } else to = gear === 0 ? (by > 0 ? 2 : 1) : gear + by
    if ((!half && to < 1) || to > spec.gears.length) return 'none'
    const next = (Math.abs(v) / wheelRadius) * this.ratio(to) * RPM
    if (to && next > spec.redline * 1.1) return 'overrev'
    const pulled = engagement(spec.clutch, this.pulled) < 0.12
    // With the clutch in, a quick rider can be on the next gear before the last has quite gone home.
    if (this.shifting > 0 && !pulled) return 'none'
    // With the engine dead there is nothing for the dogs to fight.
    const quiet = pulled || (!this.on && Math.abs(v) < 0.3)
    if (!quiet) {
      // Neutral slips out, and the next gear up slips in, only while nothing is pulling on them.
      const loose = this.twist < 0.12 && gear !== 0
      if (!loose || (by < 0 && !half)) return 'crunch'
    }
    this.gear = to
    this.shifting = spec.shift * (quiet ? 1 : 1.3)
    if (this.aids.blip && by < 0 && to && next > spec.idle * 1.2) {
      this.blip = 0.8
      this.meetAt = next / RPM
    }
    return quiet ? 'clean' : 'rough'
  }

  /** Presses the starter. Says whether it may turn. */
  start() {
    if (this.on || this.cranking > 0) return false
    if (this.gear !== 0 && engagement(this.spec.clutch, this.pulled) > 0.05) return false
    this.cranking = 1e-6
    return true
  }

  kill() {
    this.on = false
    this.stalled = false
    this.cranking = 0
  }

  /** Torque at the crank for this throttle, before the clutch takes its share, Nm. */
  private pull(throttle: number, h: number) {
    const { spec } = this
    const rpm = this.rpm
    if (!this.on) return 0
    if (rpm > spec.redline) this.cut = 0.055
    this.cut = Math.max(0, this.cut - h)
    this.limiting = this.cut > 0
    const drag = this.drag(rpm)
    if (this.cut > 0) return -drag
    const x = Math.max(0.12, rpm / spec.redline)
    // How well it breathes. A small opening is plenty at low revs and runs out of air at high ones.
    const air = 2.8 * throttle ** spec.throttleCurve
    let share = air / Math.hypot(air, x) / (2.8 / Math.hypot(2.8, x))
    const gross = this.best(rpm) + drag
    // Idle control: opens itself a little as the revs sag, as far as it is able.
    const help = clamp(((spec.idle - rpm) / spec.idle) * 4 * spec.idleHelp + drag, 0, drag + spec.idleHelp)
    share = Math.max(share, help / Math.max(1, gross))
    return Math.min(1, share) * gross - drag
  }

  /** One step of `h` seconds. Returns what the engine adds to the bike's speed, m/s². */
  step(h: number, throttle: number, pulled: number, ground: Ground, wheelRadius: number): number {
    const { spec } = this
    // Like a clutch that opens by itself as the engine slows: quick to let go, slower to take up again.
    const sag = this.aids.stall && this.on && this.gear ? smooth(spec.idle * 0.82, Math.max(spec.stall * 1.2, spec.idle * 0.55), this.rpm) : 0
    this.saving = Math.max(sag, this.saving - 3 * h)
    // From wherever the hand is, or from home, just far enough to slip.
    if (this.saving > 0) pulled = Math.max(pulled, this.saving > 0.01 ? spec.clutch.home + (1 - spec.clutch.home) * this.saving : 0)
    if (this.blip > 0) {
      this.blip -= h
      // Once the clutch is home again the wheel turns the engine by itself.
      if (this.shifting === 0 && engagement(spec.clutch, pulled) > 0.5) this.blip = 0
      else throttle = Math.max(throttle, clamp((this.meetAt - this.w) / 25, 0, 1))
    }
    this.twist = throttle
    this.pulled = pulled
    if (this.shifting > 0) this.shifting = Math.max(0, this.shifting - h)
    const g = this.ratio() / wheelRadius
    const inner = ground.v * g
    this.inner = inner
    const joined = this.gear > 0 && this.shifting === 0
    const e = joined ? engagement(spec.clutch, pulled) : 0
    this.engaged = this.gear > 0 ? e : engagement(spec.clutch, pulled)

    // ---- starter
    if (this.cranking > 0) {
      this.cranking += h
      const turning = 320 / RPM
      this.w += (turning - this.w) * Math.min(1, 14 * h)
      if (this.cranking > 0.55) {
        this.cranking = 0
        this.on = true
        this.stalled = false
        this.low = 0
        this.w = (spec.idle * 0.95) / RPM
      } else if (e > 0.05) this.cranking = 0
    }

    let own = this.pull(throttle, h)

    // ---- too high a gear: heavy going for each stroke, and little to show for it
    const tall = this.gear ? smooth(0, 0.55, 1 - spec.gears[this.gear - 1] / spec.gears[0]) : 0
    const [worst, starts] = spec.lug
    const labour = this.on ? smooth(starts, worst, this.rpm) * tall * e * smooth(0.03, 0.3, throttle) : 0
    this.lug += (labour - this.lug) * Math.min(1, 10 * h)
    this.beat = (this.beat + (this.w * h) / (4 * Math.PI)) % 1
    if (this.lug > 0.001) own -= this.lug * (Math.max(0, own) * (0.88 + 0.5 * Math.sin(this.beat * 2 * Math.PI)) + LABOUR)

    // ---- clutch
    let torque = 0
    this.locked = false
    this.skid = 0
    /** Against its own compression a dead engine can be held still, but not driven. */
    const dead = this.on || this.cranking > 0 ? 0 : COMPRESSION + this.drag(0)
    if (e > 0) {
      const slip = this.w - inner
      // Linings grab a little harder the faster they rub.
      const plates = spec.clutch.capacity * e * (0.85 + 0.15 * Math.min(1, Math.abs(slip) / 100)) * (slip < 0 ? spec.clutch.slipper : 1)
      const tyre = ((slip > 0 ? ground.push : ground.hold) * spec.mass) / g
      const most = Math.min(plates, tyre)
      const sum = 1 / spec.inertia + (g * g) / spec.mass
      /** What it would take for both sides to come out of this step turning together. */
      const meet = () => (slip + h * (own / spec.inertia - ground.other * g)) / (h * sum)
      torque = clamp(meet(), -most, most)
      for (let i = 0; dead && i < 4; i++) {
        own = -clamp((this.w - (h * torque) / spec.inertia) * (spec.inertia / h), -dead, dead)
        torque = clamp(meet(), -most, most)
      }
      this.locked = Math.abs(slip) < NEAR && Math.abs(torque) < most
      if (!this.locked && tyre < plates && Math.abs(slip) > NEAR) this.skid = Math.sign(slip) * smooth(NEAR, 90, Math.abs(slip))
    } else if (dead) own = -clamp(this.w * (spec.inertia / h), 0, dead)
    this.torque = torque
    if (this.cranking === 0) this.w = Math.max(0, this.w + (h * (own - torque)) / spec.inertia)

    // ---- stalling, and the other way about: rolling fast enough in gear turns a dead engine over
    if (this.on) {
      this.low = this.rpm < spec.stall ? this.low + h : 0
      if (this.low > 0.05 || this.w <= 0) {
        this.on = false
        this.stalled = true
        this.stalls++
      }
    } else if (this.stalled && this.locked && this.rpm > spec.stall * 2) {
      this.on = true
      this.stalled = false
      this.low = 0
    }
    return (torque * g) / spec.mass
  }
}
