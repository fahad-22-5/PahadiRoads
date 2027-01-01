/** Buttons in the order every browser reports them for a standard controller. */
export const PAD = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, view: 8, start: 9, l3: 10, r3: 11, up: 12, down: 13, left: 14, right: 15 } as const
export type PadButton = keyof typeof PAD
export type PadMake = 'xbox' | 'sony' | 'nintendo'

const NAMES: Record<PadMake, Partial<Record<PadButton, string>>> = {
  xbox: { a: 'A', b: 'B', x: 'X', y: 'Y', lb: 'LB', rb: 'RB', lt: 'LT', rt: 'RT', view: 'View', start: 'Menu', l3: 'LS', r3: 'RS' },
  sony: { a: '✕', b: '○', x: '□', y: '△', lb: 'L1', rb: 'R1', lt: 'L2', rt: 'R2', view: 'Create', start: 'Options', l3: 'L3', r3: 'R3' },
  // The same places on the pad carry other letters.
  nintendo: { a: 'B', b: 'A', x: 'Y', y: 'X', lb: 'L', rb: 'R', lt: 'ZL', rt: 'ZR', view: '−', start: '+', l3: 'LS', r3: 'RS' },
}
const CROSS: Partial<Record<PadButton, string>> = { up: 'D-pad ↑', down: 'D-pad ↓', left: 'D-pad ←', right: 'D-pad →' }

export const makeOf = (id: string): PadMake =>
  /054c|playstation|dualshock|dualsense/i.test(id) ? 'sony' : /057e|nintendo|joy-con|switch/i.test(id) ? 'nintendo' : 'xbox'
/** What is printed on a button, on the controller in the rider's hands. */
export const padName = (make: PadMake, b: PadButton) => NAMES[make][b] ?? CROSS[b] ?? b

const DEAD = 0.13
/** A thumbstick as it should feel: still in the middle, round, and gentle for small movements. */
export function stick(x: number, y: number, curve = 1): [number, number] {
  const m = Math.hypot(x, y)
  if (m < DEAD) return [0, 0]
  const k = Math.min(1, (m - DEAD) / (0.96 - DEAD)) ** curve / m
  return [x * k, y * k]
}
/** Steering looks only at how far the stick is pushed sideways, so that pushing it up as well changes nothing. */
export function steerOf(x: number, dead = DEAD, curve = 1.35) {
  const m = Math.abs(x)
  return m < dead ? 0 : -Math.sign(x) * Math.min(1, (m - dead) / (0.95 - dead)) ** curve
}

const touched = (p: Gamepad) => p.buttons.some((b) => b.pressed || b.value > 0.15) || p.axes.slice(0, 4).some((a) => Math.abs(a) > 0.3)
let last = -1
/** The controller in use: with several plugged in, whichever was touched last. */
export function findPad(): Gamepad | null {
  // Wheels, pedals and drawing tablets also turn up in this list.
  const pads = (navigator.getGamepads?.() ?? []).filter((p): p is Gamepad => !!p?.connected && p.buttons.length >= 10 && p.axes.length >= 2)
  const busy = pads.find(touched)
  if (busy) last = busy.index
  return pads.find((p) => p.index === last) ?? pads.find((p) => p.mapping === 'standard') ?? pads[0] ?? null
}
export const padBusy = touched
