import { describe, expect, it } from 'vitest'
import { DRIVE } from '../src/bike/drive.ts'
import { Bike } from '../src/bike/physics.ts'
import { BIKES } from '../src/bike/spec.ts'
import { Feel } from '../src/core/rumble.ts'
import { World } from '../src/world/World.ts'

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

describe('what the controller feels', () => {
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
  it('feels the road, the wind and the gearbox when the bike changes gear by itself', () => {
    const { b, most } = ready()
    b.handOver(null)
    b.rpm = 3000
    most()
    expect(most().low).toBe(0)
    b.v = 9
    const slow = most()
    b.v = 27
    const fast = most(2)
    expect(slow.low).toBe(0)
    expect(fast.low).toBeGreaterThan(0.08)
    expect(fast.low).toBeLessThan(0.3)
    b.v = 9
    b.gravel = 1
    expect(most().high).toBeGreaterThan(0.1)
    b.gravel = 0
    b.gear++
    expect(most(0.05).high).toBeGreaterThan(0.3)
  })
  it('buzzes more the faster it goes, and not at all on loose ground while standing', () => {
    const { b, most } = ready()
    b.handOver(null)
    b.rpm = 3000
    const at = (kmh: number) => {
      b.v = kmh / 3.6
      return most(1).high
    }
    most()
    const [slow, mid, fast] = [at(15), at(55), at(100)]
    expect(slow).toBeLessThan(0.05)
    expect(mid).toBeGreaterThan(slow + 0.05)
    expect(fast).toBeGreaterThan(mid + 0.08)
    expect(fast).toBeLessThan(0.45)
    b.v = 0
    b.gravel = b.rattle = 1
    expect(most().low + most().high).toBe(0)
  })
  describe('on a real road', () => {
    const world = new World(2024)
    world.ensure(6000, 0)
    /** Rides a stretch at one speed and returns what the heavy motor did, frame by frame. */
    const ride = (id: keyof typeof BIKES, from: number, to: number, kmh: number) => {
      const b = new Bike(BIKES[id])
      const feel = new Feel()
      b.place(world, from, kmh / 3.6)
      const low: number[] = []
      while (b.s < to) {
        b.v = kmh / 3.6
        b.update(DT, { steer: 0, throttle: 0.3, brake: 0, rear: 0, horn: false }, world, false, 0.5)
        low.push(feel.update(DT, b, 0, 1, world).low)
      }
      return low
    }
    const hump = world.bumps.find((s) => s > 600)!
    it('gives a speed breaker two thumps, the front wheel and then the back', () => {
      for (const kmh of [18, 30, 40]) {
        const low = ride('classic350', hump - 3, hump + 4, kmh)
        const thumps = low.filter((x, i) => x > 0.5 && low[i - 1] <= 0.5).length
        expect(thumps, `${kmh} km/h`).toBe(2)
      }
      const hardest = (kmh: number) => Math.max(...ride('classic350', hump - 3, hump + 4, kmh))
      expect(hardest(10)).toBeLessThan(hardest(30))
    })
    it('shakes on broken road, and less on a bike built for it', () => {
      let bad = 600
      while (world.broken(bad) < 0.9 || world.broken(bad + 30) < 0.9) bad += 5
      let good = 950
      while ([0, 10, 20, 30].some((a) => world.broken(good + a) > 0 || Math.abs(world.bumpAt(good + a)) < 20)) good += 5
      const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length
      const rough = mean(ride('classic350', bad, bad + 30, 50))
      expect(rough).toBeGreaterThan(mean(ride('classic350', good, good + 30, 50)) + 0.1)
      expect(mean(ride('himalayan450', bad, bad + 30, 50))).toBeLessThan(rough * 0.8)
    })
    it('ticks over the rails where the toy train crosses', () => {
      const b = new Bike(BIKES.classic350)
      const feel = new Feel()
      const flat = { bumpAt: () => 1e9, wading: () => 0 }
      b.v = 10
      const taps: number[] = []
      for (let i = 0; i < 120; i++) {
        b.s += b.v * DT
        taps.push(feel.update(DT, b, 0, 1, { ...flat, track: (s: number) => (s - 10) * 0.15 + b.d } as unknown as World).low)
      }
      // Two rails under two wheels.
      expect(taps.filter((x, i) => x > 0.35 && taps[i - 1] <= 0.35).length).toBe(4)
    })
  })
  it('puts the throttle and the brakes in the triggers that work them', () => {
    const { b, feel } = ready()
    b.handOver(null)
    b.v = 15
    b.throttle = 1
    feel.update(DT, b)
    expect(feel.gas).toBeGreaterThan(0.05)
    expect(feel.front).toBe(0)
    b.throttle = 0
    b.braking = 1
    b.abs = 1
    feel.update(DT, b)
    expect(feel.gas).toBe(0)
    expect(feel.front).toBeGreaterThan(0.3)
  })
  it('falls quiet when left standing, and when asked to', () => {
    const { b, feel, most } = ready()
    b.handOver(null)
    b.rpm = 1000
    expect(most().low).toBeGreaterThan(0.05)
    most(10)
    expect(most().low).toBe(0)
    b.rattle = 1
    feel.update(DT, b, 0, 0)
    expect(feel.low + feel.high + feel.gas + feel.front).toBe(0)
  })
})
