import { padName, type PadButton, type PadMake } from '../core/pad.ts'
import { useUi, type Device } from '../core/store.ts'

/** What to press for something: the key, and the button on a controller. */
const FOR = {
  go: ['W', 'rt'], stop: ['F', 'b'], done: ['Esc', 'b'],
} satisfies Record<string, [string, PadButton]>

export const pressFor = (what: keyof typeof FOR, device: Device, make: PadMake) => (device === 'pad' ? padName(make, FOR[what][1]) : FOR[what][0])

/** The whole list for the settings screen, in the words of whatever is being used. */
export function controlsList(device: Device, make: PadMake): [string, string][] {
  const n = (b: PadButton) => padName(make, b)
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
