import { describe, expect, it } from 'vitest'
import { Calibration, KEY_WORDS, keyName, KEYS_START, PAD_START, PAD_WORDS, rebind, restore, validButton, validKey, validTrim, type KeyMap, type PadAct, type PadMap } from '../src/core/binds.ts'
import type { PadButton } from '../src/core/pad.ts'
import { trigger } from '../src/core/hands.ts'

describe('changing buttons and keys', () => {
  const pads: PadMap = PAD_START
  it('starts with the layout that was asked for, nothing on two buttons, and a word for everything', () => {
    expect(pads).toMatchObject({ throttle: 'rt', clutch: 'lt', front: 'rb', rear: 'lb', starter: 'a', horn: 'b', light: 'x', camera: 'y', left: 'left', right: 'right', behind: 'up', photo: 'down' })
    expect(KEYS_START).toMatchObject({ throttle: 'KeyW', front: 'KeyS', rear: 'Space', clutch: 'ShiftLeft', up: 'KeyE', down: 'KeyQ' })
    for (const m of [pads, KEYS_START]) {
      const used = Object.values(m).filter(Boolean)
      expect(new Set(used).size).toBe(used.length)
    }
    expect(Object.keys(PAD_WORDS).sort()).toEqual(Object.keys(PAD_START).sort())
    expect(Object.keys(KEY_WORDS).sort()).toEqual(Object.keys(KEYS_START).sort())
    expect(Object.values(KEYS_START).every(validKey)).toBe(true)
  })
  it('makes two things change places when they want the same button', () => {
    const m = rebind<PadAct, PadButton>(pads, 'front', 'b')
    expect(m.front).toBe('b')
    expect(m.horn).toBe('rb')
    expect(pads.front).toBe('rb')
    // Something that had no button leaves the other without one.
    const n = rebind<PadAct, PadButton>(pads, 'up', 'y')
    expect(n.up).toBe('y')
    expect(n.camera).toBeNull()
    expect(rebind(pads, 'front', 'rb')).toEqual(pads)
  })
  it('takes back what was saved, and starts afresh from anything broken', () => {
    const mine = rebind(pads, 'clutch', 'lb')
    expect(restore(pads, JSON.parse(JSON.stringify(mine)), validButton)).toEqual(mine)
    for (const bad of [undefined, null, 7, 'x', [], { front: 'lb' }]) expect(restore(pads, bad, validButton)).toEqual(pads)
    expect(restore(pads, { front: 'start', horn: 'nonsense', camera: null }, validButton)).toEqual({ ...pads, camera: null })
    expect(restore(KEYS_START as KeyMap, { up: 'Escape', down: 'ControlLeft', horn: 'KeyX' }, validKey)).toEqual({ ...KEYS_START, horn: 'KeyX' })
  })
  it('names keys the way they are printed', () => {
    expect(['KeyW', 'ShiftLeft', 'Comma', 'Digit4', 'ArrowUp', 'Space'].map(keyName)).toEqual(['W', 'Left Shift', ',', '4', '↑', 'Space'])
  })
})

describe('calibrating the triggers', () => {
  const run = (c: Calibration, seconds: number, l: number, r: number) => {
    for (let t = 0; t < seconds; t += 1 / 60) c.step(1 / 60, l, r)
  }
  it('learns where a worn trigger begins and ends', () => {
    const c = new Calibration()
    run(c, 1.1, 0.08, 0)
    expect(c.say).toBe('squeeze')
    run(c, 0.3, 0.5, 0.6)
    run(c, 1, 0.82, 1)
    expect(c.say).toBe('done')
    expect(c.trims.every(validTrim)).toBe(true)
    expect(trigger(0.08, c.trims[0])).toBe(0)
    expect(trigger(0.82, c.trims[0])).toBe(1)
    expect(trigger(0.45, c.trims[0])).toBeGreaterThan(0.35)
    expect(trigger(0.45, c.trims[0])).toBeLessThan(0.65)
    expect(trigger(1, c.trims[1])).toBe(1)
  })
  it('waits for the triggers to be let go, and changes nothing when only one is squeezed', () => {
    const c = new Calibration()
    run(c, 3, 0.9, 0)
    expect(c.say).toBe('rest')
    run(c, 1.1, 0, 0)
    run(c, 16, 1, 0)
    expect(c.say).toBe('failed')
  })
  it('leaves an ordinary trigger as it was', () => {
    for (let x = 0; x <= 1; x += 0.05) expect(trigger(x, [0, 1])).toBeCloseTo(trigger(x), 9)
  })
})
