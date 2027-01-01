import { KEY_WORDS, keyName, PAD_WORDS, type KeyAct, type KeyMap, type PadAct, type PadMap } from '../core/binds.ts'
import type { Names } from '../core/lesson.ts'
import { padName, type PadButton, type PadMake } from '../core/pad.ts'
import { useUi, type Device } from '../core/store.ts'

/** What to press for something: the key, and the button on a controller. */
const FOR = {
  go: ['W', 'rt'], stop: ['F', 'b'], done: ['Esc', 'b'],
} satisfies Record<string, [string, PadButton]>

export const pressFor = (what: keyof typeof FOR, device: Device, make: PadMake) => (device === 'pad' ? padName(make, FOR[what][1]) : FOR[what][0])

/** The same for Manual, where the rider chooses. */
export function manualKey(act: PadAct & KeyAct, device: Device, make: PadMake): string {
  const { pads, keys } = useUi.getState()
  if (device === 'pad') {
    const b = pads[act]
    return b ? padName(make, b) : act === 'up' || act === 'down' ? `${gearStick()} ${act}` : 'nothing yet'
  }
  const k = keys[act]
  return k ? keyName(k) : 'nothing yet'
}
/** Said the way a teacher would, for the riding lesson. */
export const lessonNames = (device: Device, make: PadMake): Names => (act) => {
  const pad = device === 'pad'
  if (act === 'up' || act === 'down') return pad ? `flick the ${gearStick()} ${act}` : `press ${manualKey(act, device, make)}`
  if (act === 'neutral') return pad ? `nudge the ${gearStick()} lightly from first or second` : `press ${manualKey(act, device, make)} in first or second`
  return manualKey(act, device, make)
}
export const gearStick = () => (useUi.getState().swapped ? 'left stick' : 'right stick')
const cap = (t: string) => t[0].toUpperCase() + t.slice(1)

/** The whole list for the settings screen, in the words of whatever is being used. */
export function controlsList(device: Device, make: PadMake, byHand: { pads: PadMap; keys: KeyMap; swapped: boolean } | null = null): [string, string][] {
  const n = (b: PadButton) => padName(make, b)
  if (byHand && device === 'pad') return [
    [byHand.swapped ? 'Right stick' : 'Left stick', 'Lean and steer'], [cap(gearStick()), 'Up and down for gears'], ['Half a flick', 'Neutral, from 1 or 2'],
    ...(Object.keys(PAD_WORDS) as PadAct[]).flatMap((a): [string, string][] => (byHand.pads[a] ? [[n(byHand.pads[a]), PAD_WORDS[a]]] : [])),
    [n('start'), 'This page'],
  ]
  if (byHand) return [
    ...(Object.keys(KEY_WORDS) as KeyAct[]).flatMap((a): [string, string][] => (byHand.keys[a] ? [[keyName(byHand.keys[a]), KEY_WORDS[a]]] : [])),
    ['F3', 'Engine readings'], ['Esc', 'This page'],
  ]
  if (device === 'pad') return [
    ['Left stick', 'Steer'], ['Right stick', 'Look around'], [n('rt'), 'Throttle'], [n('lt'), 'Brakes, then roll back'], [n('a'), 'Slide the back wheel'], [n('r3'), 'Press to look behind'],
    [n('b'), 'Pull over'], [n('x'), 'Horn'], [n('y'), 'Camera'], [`${n('lb')} ${n('rb')}`, 'Gears'], [n('up'), 'Headlight'], [n('down'), 'Auto-ride'],
    [n('left'), 'Hold speed'], [n('right'), 'Photo mode'], [n('view'), 'Journeys'], [n('start'), 'This page'],
  ]
  if (device === 'touch') return [
    ['Left thumb', 'Steer'], ['Drag the view', 'Look around'], ['Tap the board', 'Pull over'], ['Hold brake when stopped', 'Roll back'],
  ]
  return [
    ['W A S D', 'Ride (or arrows)'], ['Drag the view', 'Look around'], ['Space', 'Slide the back wheel'], ['V', 'Look behind'], ['W + Space', 'Quick start'], ['F', 'Pull over'],
    ['X', 'Hold speed'], ['T', 'Auto-ride'], ['C', 'Camera'], ['L', 'Headlight'], ['H', 'Horn'], ['M', 'Mute'],
    ['G', 'Garage'], ['J', 'Journeys'], ['P', 'Photo mode'], ['B', 'Passport'], ['R', 'Reset bike'], ['S at a stop', 'Roll back'],
  ]
}

/** Gives a new panel's main button the focus without scrolling away from the top of the panel. */
export const settle = (el: HTMLElement | null) => el?.focus({ preventScroll: true })

export const useDevice = () => {
  const device = useUi((s) => s.device)
  const make = useUi((s) => s.padMake)
  return { device, make }
}
