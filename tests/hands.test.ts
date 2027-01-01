import { describe, expect, it } from 'vitest'
import { FEEL, Lever, Press, Squeeze, trigger } from '../src/core/hands.ts'

/** Moves the stick through these heights (+ up) and lists what was asked for. */
const flick = (l: Lever, ...ups: number[]) => ups.map((u) => l.read(0, -u)).filter((x) => x).map((x) => `${x!.half ? 'half ' : ''}${x!.by > 0 ? 'up' : 'down'}`)

describe('the gear lever on the right stick', () => {
  it('gives one gear for one flick, however long it is held', () => {
    expect(flick(new Lever(), 0, 0.3, 0.7, 1, 1, 0.9, 0.7)).toEqual(['up'])
    expect(flick(new Lever(), 0, -1, -1, 0)).toEqual(['down'])
  })
  it('has to come back to the middle before the next', () => {
    const l = new Lever()
    expect(flick(l, 1, 0.4, 1, 0.3, 1)).toEqual(['up'])
    expect(flick(l, 0.2, 1)).toEqual(['up'])
  })
  it('finds neutral with a light touch, and never on the way through a full one', () => {
    expect(flick(new Lever(), 0.2, 0.45, 0.5, 0.3, 0.1)).toEqual(['half up'])
    expect(flick(new Lever(), 0, -0.4, 0)).toEqual(['half down'])
    expect(flick(new Lever(), 0.3, 0.5, 0.8, 0.5, 0.4, 0)).toEqual(['up'])
    expect(flick(new Lever(), 0, 0.33, 0)).toEqual([])
  })
  it('ignores a stick pushed sideways', () => {
    const l = new Lever()
    expect(l.read(0.9, -0.65)).toBeNull()
    expect(l.read(0, 0)).toBeNull()
  })
})

describe('buttons that stand in for a hand', () => {
  it('squeeze a brake on in about a third of a second and let go at once', () => {
    const b = new Squeeze()
    for (let i = 0; i < 6; i++) b.step(true, 1 / 60)
    // A quick tap is a light brake.
    expect(b.value).toBeGreaterThan(0.2)
    expect(b.value).toBeLessThan(0.35)
    for (let i = 0; i < 16; i++) b.step(true, 1 / 60)
    expect(b.value).toBe(1)
    for (let i = 0; i < 6; i++) b.step(false, 1 / 60)
    expect(b.value).toBe(0)
  })
  it('know a tap from a hold', () => {
    const run = (frames: number) => {
      const p = new Press(FEEL.hold.kill)
      return [...Array.from({ length: frames }, () => p.step(true, 1 / 60)), p.step(false, 1 / 60)].filter(Boolean)
    }
    expect(run(6)).toEqual(['down', 'tap'])
    expect(run(80)).toEqual(['down', 'hold'])
  })
  it('take the slack out of a trigger', () => {
    expect(trigger(0.03)).toBe(0)
    expect(trigger(1)).toBe(1)
    expect(trigger(0.5)).toBeCloseTo(0.495, 2)
  })
})
