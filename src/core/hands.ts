import type { Trim } from './binds.ts'

/** How a controller and the keys feel in Manual mode. */
export const FEEL = {
  stickDead: 0.12,
  /** 1 is straight; higher is gentler round the middle. */
  steerCurve: 1.4,
  triggerDead: 0.04,
  /** The gear lever: a full flick, a light one, and how far back it has to come before the next. */
  shiftAt: 0.6,
  halfAt: 0.35,
  rearmAt: 0.25,
  /** Seconds for a button to squeeze a brake fully on, and to let it go. */
  squeeze: 0.35,
  release: 0.08,
  /** The same for the keys that stand in for the throttle and the clutch. */
  keyThrottle: [0.45, 0.12],
  keyClutch: [0.07, 0.25],
  /** Setting off, a key lets the clutch out as slowly as a careful hand would. */
  keyClutchAway: 1.5,
  /** Seconds to hold a button for its other meaning. */
  hold: { kill: 1, beam: 0.35 },
} as const

/** A trigger with its slack taken out, 0-1, for one that reports `trim` when let go and when squeezed right in. */
export const trigger = (x: number, trim?: Trim, dead: number = FEEL.triggerDead) =>
  Math.min(1, Math.max(0, ((trim ? (x - trim[0]) / (trim[1] - trim[0]) : x) - dead) / (0.97 - dead)))

/** The right stick as a foot lever: one flick, one gear, and back to the middle before the next. */
export class Lever {
  private armed = true
  private far = 0
  /** Takes the stick as the controller reports it, + right and + down. Says what was asked for, once. */
  read(x: number, y: number): { by: 1 | -1; half: boolean } | null {
    const up = -y
    const m = Math.abs(up)
    if (m < FEEL.rearmAt) {
      const far = this.far
      const light = this.armed && Math.abs(far) >= FEEL.halfAt
      this.armed = true
      this.far = 0
      return light ? { by: far > 0 ? 1 : -1, half: true } : null
    }
    // Pushed sideways it is for looking, not for shifting.
    if (!this.armed || Math.abs(x) > m) return null
    if (m > Math.abs(this.far)) this.far = up
    if (m <= FEEL.shiftAt) return null
    this.armed = false
    this.far = 0
    return { by: up > 0 ? 1 : -1, half: false }
  }
}

/** Something that is only on or off, squeezed and let go the way a hand would. */
export class Squeeze {
  value = 0
  step(on: boolean, dt: number, down: number = FEEL.squeeze, up: number = FEEL.release) {
    this.value = on ? Math.min(1, this.value + dt / down) : Math.max(0, this.value - dt / up)
    return this.value
  }
}

/** Tells a tap from a hold. A tap is known when the button comes up, a hold as soon as it has lasted. */
export class Press {
  private since = 0
  held = false
  constructor(private long: number) {}
  step(down: boolean, dt: number): 'down' | 'tap' | 'hold' | null {
    if (!down) {
      const tapped = this.since > 0 && !this.held
      this.since = 0
      this.held = false
      return tapped ? 'tap' : null
    }
    const first = this.since === 0
    this.since += Math.max(dt, 1e-4)
    if (!this.held && this.since >= this.long) {
      this.held = true
      return 'hold'
    }
    return first ? 'down' : null
  }
}
