import type { ShiftResult } from '../bike/drivetrain.ts'
import { HILL_AT, HILL_LEN, SCHOOL_LAP } from '../world/World.ts'

/** What the teacher sees of the bike, every frame. Everything that counts only ever counts up. */
export interface Reading {
  on: boolean
  cranking: boolean
  /** 0 is neutral. */
  gear: number
  /** How far the clutch is pulled, and how much of the engine it is passing on. */
  lever: number
  grip: number
  throttle: number
  front: number
  rear: number
  s: number
  v: number
  rpm: number
  redline: number
  /** Is the engine labouring in too high a gear, 0-1. */
  lug: number
  /** Did the back wheel hop on a change down? */
  hop: number
  stalls: number
  kicks: number
  said: ShiftResult
  way: 1 | -1
}

/** The names of the controls as the rider has them. */
export type Names = (act: 'starter' | 'clutch' | 'throttle' | 'front' | 'rear' | 'up' | 'down' | 'neutral') => string

const HINTS = {
  crunch: (n: Names) => `That crunch was the gears. Pull ${n('clutch')} all the way in, then change.`,
  findNeutral: (n: Names) => `Neutral first: ${n('neutral')}, until the gear shows a green N.`,
  startAgain: (n: Names) => `It stopped. Pull ${n('clutch')} in and press ${n('starter')}.`,
  second: (n: Names) => `That was second. Keep the clutch in and ${n('down')}.`,
  slower: () => 'Release the clutch more slowly. It should take a second or two.',
  moreGas: () => 'Give it a little more throttle before the clutch bites.',
  lessGas: () => 'Less throttle. The engine should only hum.',
  letOut: () => 'Let the clutch out a little, into the marked part of its bar, and hold it there.',
  pullIn: (n: Names) => `Too far. Pull ${n('clutch')} back in a little, so that it only just drags.`,
  rideOff: () => 'Now a little throttle, and let the clutch out slowly.',
  openUp: (n: Names) => `It is rolling on idle alone. Open ${n('throttle')} a little.`,
  allOut: () => 'It is rolling. Let the clutch out the rest of the way.',
  shiftNow: (n: Names) => `Hear it working? Shut the throttle, clutch in, then ${n('up')}.`,
  wasNeutral: () => 'That was neutral. Keep the clutch in and change up again, a little more firmly.',
  labouring: () => 'It is labouring. Pick up more speed before changing up.',
  tooFast: (n: Names) => `Too fast for that gear. Slow down with ${n('front')} and ${n('rear')}, then change down.`,
  brake: (n: Names) => `Shut the throttle and squeeze ${n('front')}, with some ${n('rear')}.`,
  nowDown: (n: Names) => `Slow enough. Clutch in, then ${n('down')}.`,
  hop: () => 'The back wheel hopped. Blip the throttle as you change down, or let the clutch out more gently.',
  letGo: () => 'Good change. Let the clutch out again.',
  clutchLate: (n: Names) => `It stalled. Pull ${n('clutch')} in just before you stop. Start it, ride off, and try once more.`,
  moving: () => 'Get rolling first, so that there is something to stop.',
  rolled: (n: Names) => `It rolled back. Stop with ${n('rear')}, and keep it on until the clutch begins to pull.`,
  firstGear: (n: Names) => `First gear for a hill. Clutch in, then ${n('down')}.`,
  letBrakeGo: (n: Names) => `The clutch is pulling. Let go of ${n('rear')} now.`,
} satisfies Record<string, (n: Names) => string>
export type Hint = keyof typeof HINTS
export const hintText = (h: Hint, n: Names) => HINTS[h](n)

export const STEPS: { title: string; text: (n: Names) => string; well: string }[] = [
  { title: 'Start in neutral', text: (n) => `The green N means no gear is in. Press ${n('starter')} to start the engine.`, well: 'Listen to that.' },
  { title: 'Clutch in, first gear', text: (n) => `Pull ${n('clutch')} all the way in and hold it. Then ${n('down')} for first.`, well: 'First gear.' },
  { title: 'Find the bite', text: () => 'Let the clutch out very slowly until the engine note drops and the bike wants to creep. Hold it there for a moment.', well: 'That is the bite. Remember where it is.' },
  { title: 'Pull away', text: (n) => `A little throttle with ${n('throttle')}, and ease the clutch out through the bite. Once you are rolling, let it all the way out.`, well: 'You are riding.' },
  { title: 'Second and third', text: (n) => `For each gear: throttle shut, clutch in, ${n('up')}, clutch out, throttle on.`, well: 'Smooth.' },
  { title: 'Brake and change down', text: (n) => `Slow down with ${n('front')} and ${n('rear')}. Below 35 km/h, clutch in, ${n('down')} to second, clutch out.`, well: 'Down a gear.' },
  { title: 'Stop without stalling', text: (n) => `Brake gently, and pull ${n('clutch')} in just before the bike stops. Keep it in.`, well: 'Stopped, and still running.' },
  { title: 'Hill start', text: (n) => `Hold ${n('rear')}. Clutch in, first gear, some throttle, and let the clutch out to the bite. When the bike pulls, let the brake go.`, well: 'Up the hill, without rolling back.' },
]
const HILL = STEPS.length - 1
/** How long "well done" stands before the next step, in seconds. */
const PRAISE = 1.8

export interface Card {
  /** Which step, counted from 0. The number of steps when all are done. */
  step: number
  hint: Hint | ''
  well: boolean
}

/** Watches one rider learn. It knows nothing of the screen: whoever drives it reads `card` and does what `wish` says. */
export class Lesson {
  card: Card = { step: 0, hint: '', well: false }
  /** Somewhere the bike has to be put before the lesson can go on. */
  wish: 'flat' | 'hill' | null = null
  /** On the hill, the bike is held until the rider has a brake on. */
  hold = false
  /** The bike has been put there, and the land around it is still being drawn. */
  placed = false
  /** The lesson begins with a cold engine. */
  cold = true
  private praise = 0
  /** How long this step has gone on, and how long the right thing has been held. */
  private t = 0
  private held = 0
  private was: Reading | null = null
  /** Marks made along the way, for the step at hand. */
  private from = 0
  private low = 0
  private spoiled = false
  private braked = false
  private high = 0
  private top = 0
  private gas = 0
  private opened = false

  constructor(private tell: (c: Card) => void = () => {}) {}

  private show(c: Partial<Card>) {
    const next = { ...this.card, ...c }
    if (next.step === this.card.step && next.hint === this.card.hint && next.well === this.card.well) return
    this.card = next
    this.tell(next)
  }

  private go(step: number) {
    this.t = this.held = this.praise = this.high = this.top = this.gas = 0
    this.braked = this.spoiled = this.opened = false
    this.was = null
    this.hold = false
    this.wish = step === HILL ? 'hill' : null
    this.placed = false
    this.show({ step, hint: '', well: false })
  }
  skip() {
    if (this.card.step < STEPS.length && !this.wish) this.go(this.card.step + 1)
  }
  restart() {
    this.go(0)
    this.cold = true
    this.wish = 'flat'
  }
  /** The bike stands where it was wished to be. */
  arrived(s: number) {
    this.hold = this.wish === 'hill'
    this.wish = null
    this.placed = false
    this.from = this.low = s
    this.was = null
  }

  update(dt: number, r: Reading) {
    const { step } = this.card
    if (step >= STEPS.length || this.wish) return
    if (this.card.well) {
      if ((this.praise -= dt) <= 0) this.go(step + 1)
      return
    }
    const was = this.was ?? r
    this.was = { ...r }
    this.t += dt
    const stalled = r.stalls > was.stalls
    const kicked = r.kicks > was.kicks ? r.said : 'none'
    const changed = kicked === 'clean' || kicked === 'rough'
    const out = r.grip > 0.95
    // For telling why it stalled.
    this.gas = Math.max(r.throttle, this.gas - dt * 1.5)
    const hint = (h: Hint | '') => this.show({ hint: h })
    /** Counts up while something is so. */
    const steady = (so: boolean, need: number) => (this.held = so ? this.held + dt : 0) >= need
    if (kicked === 'crunch') hint('crunch')
    let done = false
    switch (step) {
      case 0:
        done = r.on && r.gear === 0
        if (r.gear) hint('findNeutral')
        break
      case 1:
        done = r.on && r.gear === 1 && r.lever > 0.8
        if (stalled) hint('startAgain')
        else if (r.gear > 1) hint('second')
        else if (r.on && this.card.hint === 'startAgain') hint('')
        break
      case 2: {
        // In small helpings too: a key can only be tapped.
        if (r.on && r.gear === 1 && r.grip > 0.05 && r.grip < 0.8 && r.v < 3) this.held += dt
        if (stalled) this.held = 0
        done = this.held > 0.9
        if (stalled) hint('slower')
        else if (r.on && r.gear === 1) {
          if (r.throttle > 0.5) hint('lessGas')
          else if (out && r.v > 1) hint('pullIn')
          else if (r.grip === 0 && this.t > 9 && !this.card.hint) hint('letOut')
        }
        break
      }
      case 3:
        this.opened ||= r.throttle > 0.08
        done = steady(r.on && r.gear > 0 && out && r.v > 2.5 && this.opened, 0.5)
        if (stalled) hint(this.gas < 0.06 ? 'moreGas' : 'slower')
        else if (r.on && r.gear === 2 && r.v < 1) hint('second')
        else if (r.rpm > r.redline * 0.75 && !out) hint('lessGas')
        else if (r.on && out && r.v > 1.5 && !this.opened) hint('openUp')
        else if (r.on && r.v > 3 && !out && r.gear) hint('allOut')
        else if (r.on && r.lever > 0.9 && r.v < 0.5 && this.t > 10 && !this.card.hint) hint('rideOff')
        break
      case 4:
        done = steady(r.on && r.gear >= 3 && out, 0.4)
        if (stalled) hint('startAgain')
        else if (changed && r.gear === 0) hint('wasNeutral')
        else if (changed) hint('')
        else if (r.on && r.gear && r.lug > 0.4 && r.v > 1.5) hint('labouring')
        else if (r.rpm > r.redline * 0.85 && out && r.gear < 3) hint('shiftNow')
        break
      case 5:
        this.braked ||= Math.max(r.front, r.rear) > 0.15 && r.v < was.v
        this.high = Math.max(this.high, r.gear)
        if (changed && r.way < 0 && r.gear) {
          hint('letGo')
          this.top = r.v
        }
        if (this.high > 2 && this.braked) done = steady(r.on && r.gear === 2 && out && r.v < 11, 0.4)
        // Somehow in second already: any change down after braking will do.
        else if (this.high === 2 && this.braked) done = steady(r.on && r.gear === 1 && out && r.v < 8, 0.4)
        if (stalled) hint('startAgain')
        else if (kicked === 'overrev') hint('tooFast')
        else if (r.hop > 0.5 && r.gear < this.high) hint('hop')
        else if (r.gear === this.high && !this.card.hint) {
          if (this.t > 7 && r.v > 9.7) hint('brake')
          else if (this.braked && r.v < 8.5) hint('nowDown')
        }
        break
      case 6:
        this.top = Math.max(this.top, r.v)
        if (stalled) {
          this.top = 0
          hint('clutchLate')
        } else if (this.top < 2 && r.on && this.t > 5 && !this.card.hint) hint('moving')
        else if (this.top > 2 && (this.card.hint === 'moving' || (this.card.hint === 'clutchLate' && r.v > 2))) hint('')
        done = steady(r.on && this.top > 2 && r.v < 0.15 && (r.gear === 0 || r.grip === 0), 0.8)
        break
      case HILL: {
        if (Math.max(r.front, r.rear) > 0.3) this.hold = false
        const still = Math.abs(r.v) < 0.1
        this.low = Math.min(this.low, r.s)
        if (stalled) hint(this.gas < 0.06 ? 'moreGas' : 'slower')
        else if (this.from - this.low > 1 && !this.spoiled) {
          this.spoiled = true
          hint('rolled')
        } else if (r.on && r.gear > 1 && still) hint('firstGear')
        else if (r.gear === 1 && r.grip > 0.35 && r.throttle > 0.05 && r.rear > 0.5 && still) hint('letBrakeGo')
        // Stopped again: a fresh try begins here.
        if (still && (this.spoiled || r.s > this.from + 1)) {
          this.spoiled = false
          this.from = this.low = r.s
        }
        done = steady(r.on && !this.spoiled && r.s - this.from > 6 && r.v > 1.8 && out, 0.3)
        // Off the top or the bottom of the hill without having done it.
        const on = (((r.s - HILL_AT) % SCHOOL_LAP) + SCHOOL_LAP) % SCHOOL_LAP
        if (!done && on > HILL_LEN - 40) this.go(HILL)
        break
      }
    }
    if (done) {
      this.praise = PRAISE
      this.show({ hint: '', well: true })
    }
  }
}

/** Where on the practice road to put the bike: the nearest one ahead, or only just behind. */
export const spot = (which: 'flat' | 'hill', s: number) => {
  const at = which === 'hill' ? HILL_AT + 90 : 100
  return Math.max(0, Math.ceil((s - 400 - at) / SCHOOL_LAP)) * SCHOOL_LAP + at
}
