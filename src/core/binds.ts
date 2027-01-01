import { PAD, type PadButton } from './pad.ts'

/** Everything a controller can be asked to do in Manual, and where it starts out. A gear on a button is extra: the stick always shifts. */
export const PAD_START = {
  throttle: 'rt', clutch: 'lt', front: 'rb', rear: 'lb', starter: 'a', horn: 'b', light: 'x', camera: 'y', left: 'left', right: 'right', behind: 'up', photo: 'down',
  stop: 'l3', places: 'view', up: null, down: null, neutral: null,
} as const satisfies Record<string, PadButton | null>
export type PadAct = keyof typeof PAD_START
export type PadMap = Record<PadAct, PadButton | null>

/** The same for the keyboard. */
export const KEYS_START = {
  throttle: 'KeyW', clutch: 'ShiftLeft', front: 'KeyS', rear: 'Space', leanLeft: 'KeyA', leanRight: 'KeyD', up: 'KeyE', down: 'KeyQ', neutral: 'KeyN', starter: 'Enter',
  left: 'Comma', right: 'Period', horn: 'KeyH', light: 'KeyL', behind: 'KeyV', walk: 'KeyZ', stop: 'KeyF', camera: 'KeyC', auto: 'KeyT', photo: 'KeyP', places: 'KeyJ', garage: 'KeyG', passport: 'KeyB', mute: 'KeyM', reset: 'KeyR',
} as const satisfies Record<string, string>
export type KeyAct = keyof typeof KEYS_START
export type KeyMap = Record<KeyAct, string | null>

export const PAD_WORDS: Record<PadAct, string> = {
  throttle: 'Throttle', clutch: 'Clutch, pulled in to let go', front: 'Front brake', rear: 'Rear brake', up: 'Gear up, as well as the stick', down: 'Gear down, as well as the stick', neutral: 'Neutral, from 1 or 2',
  starter: 'Start. Hold to stop the engine', horn: 'Horn', light: 'Headlight. Hold for high beam', camera: 'Camera', left: 'Left indicator', right: 'Right indicator', behind: 'Look behind',
  photo: 'Photo mode', stop: 'Pull over', places: 'Journeys',
}
export const KEY_WORDS: Record<KeyAct, string> = {
  throttle: 'Throttle', clutch: 'Clutch', front: 'Front brake', rear: 'Rear brake', leanLeft: 'Lean left', leanRight: 'Lean right', up: 'Gear up', down: 'Gear down', neutral: 'Neutral, from 1 or 2',
  starter: 'Start. Hold to stop the engine', left: 'Left indicator', right: 'Right indicator', horn: 'Horn', light: 'Headlight', behind: 'Look behind', walk: 'Walk it back', stop: 'Pull over', camera: 'Camera',
  auto: 'Auto-ride', photo: 'Photo mode', places: 'Journeys', garage: 'Garage', passport: 'Passport', mute: 'Mute', reset: 'Reset bike',
}

/** These always open and close things, so nobody can lock themselves out of the settings. */
export const FIXED_BUTTON: PadButton = 'start'
export const FIXED_KEYS = ['Escape', 'F3']
/** Held together with W or R, these would close or reload the page in the middle of a ride. */
const RISKY = /^(Control|Alt|Meta|F\d|Tab)/

/** Gives `act` a new button. Whatever had it before takes the old one in exchange, so nothing is ever on two at once. */
export function rebind<A extends string, B>(map: Record<A, B | null>, act: A, to: B): Record<A, B | null> {
  const out = { ...map }
  for (const other of Object.keys(map) as A[]) if (other !== act && map[other] === to) out[other] = map[act]
  out[act] = to
  return out
}

/** Takes a saved layout back in: only what still makes sense, and nothing twice. */
export function restore<A extends string, B extends string>(start: Record<A, B | null>, saved: unknown, valid: (x: string) => boolean): Record<A, B | null> {
  const from = (saved && typeof saved === 'object' ? saved : {}) as Record<string, unknown>
  const out = { ...start }
  const used = new Set<string>()
  const acts = Object.keys(start) as A[]
  const good = (x: unknown) => x === null || (typeof x === 'string' && valid(x))
  for (const a of acts) if (a in from && good(from[a])) out[a] = from[a] as B | null
  for (const a of acts) {
    const x = out[a]
    if (x === null) continue
    // Two on one button can only be a damaged file: start afresh.
    if (used.has(x)) return { ...start }
    used.add(x)
  }
  return out
}
export const validButton = (x: string) => x in PAD && x !== FIXED_BUTTON
export const validKey = (x: string) => /^[A-Z][A-Za-z0-9]+$/.test(x) && !FIXED_KEYS.includes(x) && !RISKY.test(x)

/** What a trigger reports when it is let go, and when it is squeezed right in. */
export type Trim = [rest: number, full: number]
export const TRIM: Trim = [0, 1]
export const validTrim = (t: unknown): t is Trim => Array.isArray(t) && t.length === 2 && t.every((x) => typeof x === 'number' && x >= 0 && x <= 1) && t[1] - t[0] >= 0.3

const NAMES: Record<string, string> = {
  ShiftLeft: 'Left Shift', ShiftRight: 'Right Shift', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
  Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: '\'', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Minus: '-', Equal: '=', Backquote: '`', CapsLock: 'Caps Lock', NumpadEnter: 'Numpad Enter',
}
/** What is printed on a key. */
export const keyName = (code: string) => NAMES[code] ?? code.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Numpad ')

/**
 * Learns what the two triggers report at rest and right in. Feed it every frame.
 * `say` is what the rider has to do now, or how it ended.
 */
export class Calibration {
  say: 'rest' | 'squeeze' | 'done' | 'failed' = 'rest'
  trims: [Trim, Trim] = [[...TRIM], [...TRIM]]
  /** How full each trigger has been, for the picture. */
  far = [0, 0]
  private t = 0
  private still = 0
  private high = [0, 0]

  step(dt: number, left: number, right: number) {
    if (this.say === 'done' || this.say === 'failed') return
    this.t += dt
    const now = [left, right]
    if (this.say === 'rest') {
      // Still held: wait for them to be let go.
      if (now.some((x) => x > 0.35)) this.t = 0
      else now.forEach((x, i) => (this.trims[i][0] = this.t === dt ? x : Math.max(this.trims[i][0], x)))
      if (this.t > 1) {
        this.say = 'squeeze'
        this.t = 0
      }
      return
    }
    now.forEach((x, i) => {
      if (x > this.high[i] + 0.004) this.still = 0
      this.high[i] = Math.max(this.high[i], x)
      this.far[i] = this.high[i]
    })
    const ready = now.every((x, i) => x > this.trims[i][0] + 0.35 && x > this.high[i] - 0.03)
    this.still = ready ? this.still + dt : 0
    if (this.still > 0.7) {
      this.high.forEach((x, i) => {
        // A hair inside both ends, so that let go is nothing and right in is everything.
        this.trims[i] = [Math.min(0.6, this.trims[i][0] + (this.trims[i][0] > 0.005 ? 0.015 : 0)), Math.min(1, x - 0.01)]
      })
      this.say = this.trims.every(validTrim) ? 'done' : 'failed'
    } else if (this.t > 15) this.say = 'failed'
  }
}
