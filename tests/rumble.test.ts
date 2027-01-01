import { describe, expect, it } from 'vitest'
import { DRIVE } from '../src/bike/drive.ts'
import { Bike } from '../src/bike/physics.ts'
import { BIKES } from '../src/bike/spec.ts'
import { Feel } from '../src/core/rumble.ts'

const DT = 1 / 60
const ready = () => {
  const b = new Bike(BIKES.classic350)
  b.handOver(DRIVE.classic350)
  b.rpm = 1050
  const feel = new Feel()
  feel.update(DT, b)
  /** The most each motor gives over a while. */
  const most = (seconds = 0.4) => {
    let [low, high, clutch] = [0, 0, 0]
    for (let t = 0; t < seconds; t += DT) {
      feel.update(DT, b)
      low = Math.max(low, feel.low)
      high = Math.max(high, feel.high)
      clutch = Math.max(clutch, feel.clutch)
    }
    return { low, high, clutch }
  }
  return { b, box: b.box!, feel, most }
}

describe('what the controller feels in Manual', () => {
  it('pulses softly at idle and goes quiet once it spins up', () => {
    const { b, most } = ready()
    const idle = most()
    expect(idle.low).toBeGreaterThan(0.05)
    expect(idle.low).toBeLessThan(0.2)
    b.rpm = 3500
    expect(most().low).toBe(0)
  })
  it('trembles while the plates rub, and stops when they hold', () => {
    const { b, box, most } = ready()
    b.rpm = 3000
    box.gear = 1
    box.w = 300
    box.inner = 100
    box.engaged = 0.4
    box.torque = 15
    const rub = most()
    expect(rub.clutch).toBeGreaterThan(0.3)
    expect(rub.high).toBeGreaterThan(0.1)
    box.locked = true
    expect(most().clutch).toBe(0)
  })
  it('tells a clean change from a crunch, and a stall from both', () => {
    const { b, box, most } = ready()
    b.rpm = 3000
    const after = (said: 'clean' | 'crunch') => {
      box.gear = 2
      box.said = said
      box.kicks++
      return most()
    }
    const [clean, crunch] = [after('clean'), after('crunch')]
    expect(crunch.high).toBeGreaterThan(clean.high)
    expect(clean.high).toBeGreaterThan(0.3)
    box.stalls++
    box.on = false
    expect(most().low).toBe(1)
    // And then nothing: the engine is dead.
    expect(most().low).toBe(0)
  })
  it('pulses with the ABS and shakes when labouring', () => {
    const { b, most } = ready()
    b.rpm = 3000
    b.abs = 1
    expect(most().high).toBeGreaterThan(0.4)
    b.abs = 0
    b.lug = 1
    expect(most().low).toBeGreaterThan(0.6)
  })
  it('says nothing outside Manual, where the old rumble is used', () => {
    const { b, most } = ready()
    b.handOver(null)
    b.rattle = 1
    expect(most()).toEqual({ low: 0, high: 0, clutch: 0 })
  })
})
