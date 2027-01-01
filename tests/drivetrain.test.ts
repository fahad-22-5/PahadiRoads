import { describe, expect, it } from 'vitest'
import { DRIVE } from '../src/bike/drive.ts'
import { Drivetrain, engagement } from '../src/bike/drivetrain.ts'

const H = 1 / 120
const WHEEL = 0.335
const SPEC = DRIVE.classic350

/** The drivetrain with nothing round it but weight, wind, slope and a pair of brakes. */
class Rig {
  d = new Drivetrain(SPEC)
  v = 0
  a = 0
  hardest = 0
  farBack = 0
  constructor(public grade = 0) {}
  step(throttle: number, pulled: number, brake = 0) {
    const grip = brake + 0.14
    const other = -9.81 * this.grade - 0.0014 * this.v * Math.abs(this.v)
    const stop = Math.abs(this.v) > 0.01 ? -Math.sign(this.v) * grip : -Math.min(grip, Math.max(-grip, this.v / H + other))
    const drive = this.d.step(H, throttle, pulled, { v: this.v, other: other + stop, push: 5.5 + 0.3 * Math.max(0, this.a), hold: 3.6 }, WHEEL)
    const free = this.v + (other + drive) * H
    const next = Math.abs(free) <= grip * H ? 0 : free - Math.sign(free) * grip * H
    this.a = (next - this.v) / H
    this.v = next
    this.hardest = Math.max(this.hardest, this.a)
    this.farBack = Math.min(this.farBack, this.v)
  }
  run(seconds: number, throttle: number, pulled: number | ((t: number) => number), brake = 0) {
    for (let t = 0; t < seconds; t += H) this.step(throttle, typeof pulled === 'number' ? pulled : pulled(t), brake)
    return this
  }
  /** Rolling along in a gear with everything turning together. */
  rolling(v: number, gear: number) {
    this.v = v
    this.d.sync(v, gear, WHEEL)
    this.d.gear = gear
    this.d.w = Math.max(SPEC.idle / 9.55, (v / WHEEL) * this.d.ratio())
    return this
  }
}
/** Into first with the clutch in, then let it out over `seconds`. */
const setOff = (throttle: number, seconds: number, grade = 0) => {
  const r = new Rig(grade)
  r.run(0.5, throttle * 0.6, 1, grade ? 4 : 0)
  expect(r.d.change(-1, r.v, WHEEL)).toBe('clean')
  r.run(0.2, throttle * 0.6, 1, grade ? 4 : 0)
  return r.run(4, throttle, (t) => Math.max(0, 1 - t / seconds))
}

describe('the clutch lever', () => {
  it('lets go when pulled, holds when released, and bites in between', () => {
    const c = SPEC.clutch
    expect(engagement(c, 1)).toBe(0)
    expect(engagement(c, c.bite + 0.01)).toBe(0)
    expect(engagement(c, c.home - 0.01)).toBe(1)
    expect(engagement(c, 0)).toBe(1)
    let last = 0
    for (let p = 1; p >= 0; p -= 0.02) {
      const e = engagement(c, p)
      expect(e).toBeGreaterThanOrEqual(last)
      last = e
    }
    // Soft where it first takes up.
    expect(engagement(c, c.bite - 0.25 * (c.bite - c.home))).toBeLessThan(0.15)
  })
})

describe('setting off', () => {
  it('stalls with a lurch when the clutch is dumped at idle', () => {
    const r = setOff(0, 0.05)
    expect(r.d.on).toBe(false)
    expect(r.d.stalled).toBe(true)
    expect(r.hardest).toBeGreaterThan(3)
    expect(r.v).toBe(0)
  })
  it('pulls away cleanly with a little throttle and a steady hand', () => {
    const r = setOff(0.2, 1.4)
    expect(r.d.on).toBe(true)
    expect(r.d.locked).toBe(true)
    expect(r.v * 3.6).toBeGreaterThan(15)
    expect(r.farBack).toBe(0)
  })
  it('creeps away on the idle alone when it is let out slowly on the flat', () => {
    const r = setOff(0, 2.5)
    expect(r.d.on).toBe(true)
    expect(r.v * 3.6).toBeGreaterThan(5)
    expect(r.v * 3.6).toBeLessThan(12)
  })
  it('launches hard from high revs, and gently when feathered', () => {
    const hard = new Rig().run(1, 0.4, 1)
    hard.d.change(-1, 0, WHEEL)
    hard.run(0.2, 0.4, 1).run(1, 1, 0)
    expect(hard.hardest).toBeGreaterThan(5)
    expect(hard.d.on).toBe(true)
    const soft = new Rig().run(0.5, 0.1, 1)
    soft.d.change(-1, 0, WHEEL)
    soft.run(0.2, 0.1, 1).run(1.2, 0.15, 0.54)
    expect(soft.hardest).toBeLessThan(2.5)
    expect(soft.v).toBeGreaterThan(0.8)
    expect(soft.d.on).toBe(true)
  })
})

describe('the engine', () => {
  it('revs freely with the clutch in while the bike coasts', () => {
    const r = new Rig().rolling(10, 3)
    const before = r.d.rpm
    r.run(0.6, 1, 1)
    expect(r.d.rpm).toBeGreaterThan(before + 1500)
    expect(r.d.torque).toBe(0)
    expect(r.v).toBeLessThan(10)
    expect(r.v).toBeGreaterThan(9.6)
  })
  it('settles at its idle, and stutters at the limiter without running past it', () => {
    const r = new Rig().run(1, 0.3, 1).run(4, 0, 1)
    expect(Math.abs(r.d.rpm - SPEC.idle)).toBeLessThan(40)
    let cuts = 0, was = false, top = 0
    for (let i = 0; i < 360; i++) {
      r.step(1, 1)
      if (r.d.limiting && !was) cuts++
      was = r.d.limiting
      top = Math.max(top, r.d.rpm)
    }
    expect(cuts).toBeGreaterThan(5)
    expect(top).toBeLessThan(SPEC.redline * 1.05)
  })
  it('holds the bike back more the lower the gear, and not at all in neutral', () => {
    const slowed = [1, 2, 3, 4, 5, 0].map((gear) => 9 - new Rig().rolling(9, gear).run(0.5, 0, 0).v)
    for (let i = 1; i < slowed.length; i++) expect(slowed[i]).toBeLessThan(slowed[i - 1])
    expect(slowed[0]).toBeGreaterThan(slowed[2] * 1.5)
    // In neutral, only the wind and the tyres.
    expect(slowed[5]).toBeLessThan(0.15)
  })
  it('labours, then dies, in too high a gear', () => {
    const r = new Rig().rolling(4, 5).run(1, 0.5, 0)
    expect(r.d.on).toBe(true)
    expect(r.d.lug).toBeGreaterThan(0.6)
    r.run(5, 0.5, 0)
    expect(r.d.stalled).toBe(true)
    // The right gear for that speed simply pulls.
    const fine = new Rig().rolling(4, 1).run(2, 0.5, 0)
    expect(fine.d.lug).toBeLessThan(0.02)
    expect(fine.v).toBeGreaterThan(8)
  })
  it('stalls when braked to a stop in gear, but not with the clutch in', () => {
    expect(new Rig().rolling(8, 2).run(3, 0, 0, 5).d.stalled).toBe(true)
    expect(new Rig().rolling(8, 2).run(3, 0, 1, 5).d.on).toBe(true)
  })
})

describe('the gearbox', () => {
  it('goes 1-N-2-3-4-5, with neutral found only by a light touch', () => {
    const r = new Rig().run(0.1, 0, 1)
    const go = (by: 1 | -1, half = false) => {
      r.d.change(by, r.v, WHEEL, half)
      r.run(0.3, 0, 1)
      return r.d.gear
    }
    expect(r.d.gear).toBe(0)
    expect(go(-1)).toBe(1)
    expect(go(1)).toBe(2)
    expect(go(-1)).toBe(1)
    expect(go(1, true)).toBe(0)
    expect(go(1)).toBe(2)
    expect(go(-1, true)).toBe(0)
    expect(go(1, true)).toBe(0)
    expect([go(1), go(1), go(1), go(1), go(1)]).toEqual([2, 3, 4, 5, 5])
    // A light touch does nothing anywhere else.
    expect(go(-1, true)).toBe(5)
    expect(go(-1)).toBe(4)
  })
  it('needs the clutch, except for going up with the throttle shut', () => {
    const r = new Rig().rolling(11, 2).run(0.3, 0.6, 0)
    expect(r.d.change(1, r.v, WHEEL)).toBe('crunch')
    expect(r.d.gear).toBe(2)
    r.run(0.05, 0, 0)
    expect(r.d.change(-1, r.v, WHEEL)).toBe('crunch')
    expect(r.d.gear).toBe(2)
    expect(r.d.change(1, r.v, WHEEL)).toBe('rough')
    expect(r.d.gear).toBe(3)
  })
  it('refuses a gear that would burst the engine', () => {
    const r = new Rig().rolling(20, 3).run(0.1, 0, 1)
    expect(r.d.change(-1, r.v, WHEEL)).toBe('clean')
    r.run(0.3, 0, 1)
    expect(r.d.change(-1, r.v, WHEEL)).toBe('overrev')
    expect(r.d.gear).toBe(2)
  })
  it('jerks on a lazy downshift and slides in on a blip', () => {
    const down = (blip: boolean) => {
      const r = new Rig().rolling(12, 3).run(0.15, 0, 1)
      while (blip && r.d.rpm < ((r.v / WHEEL) * r.d.ratio(2) * 30) / Math.PI + 250) r.step(1, 1)
      expect(r.d.change(-1, r.v, WHEEL)).toBe('clean')
      while (r.d.shifting > 0) r.step(0, 1)
      let hops = 0
      for (let i = 0; i < 90; i++) {
        r.step(0, Math.max(0, 1 - (i * H) / 0.12))
        if (r.d.skid < -0.2) hops++
      }
      return hops
    }
    expect(down(false)).toBeGreaterThan(12)
    expect(down(true)).toBeLessThan(2)
  })
})

describe('starting', () => {
  it('needs neutral or the clutch, and takes less than a second', () => {
    const r = setOff(0, 0.05)
    expect(r.d.start()).toBe(false)
    r.run(0.1, 0, 1)
    expect(r.d.start()).toBe(true)
    r.run(0.8, 0, 1)
    expect(r.d.on).toBe(true)
    expect(r.d.stalled).toBe(false)
    expect(r.d.rpm).toBeGreaterThan(700)
    r.d.kill()
    r.run(2, 0, 1)
    expect(r.d.rpm).toBe(0)
    expect(r.d.stalled).toBe(false)
    r.d.gear = 0
    r.run(0.1, 0, 0)
    expect(r.d.start()).toBe(true)
  })
})

describe('hills', () => {
  it('rolls back when nothing holds it, and stays put on a brake', () => {
    const free = new Rig(0.07).run(1.5, 0, 1)
    expect(free.v).toBeLessThan(-0.6)
    expect(new Rig(0.07).run(1.5, 0, 1, 2).v).toBe(0)
  })
  it('can be held, and then ridden away, on the clutch', () => {
    const r = setOff(0.25, 1.4, 0.07)
    expect(r.d.on).toBe(true)
    expect(r.v * 3.6).toBeGreaterThan(12)
  })
  it('gathers speed downhill in neutral, and is held back in first', () => {
    const [loose, held] = [0, 1].map((gear) => new Rig(-0.06).rolling(5, gear).run(4, 0, 0).v)
    expect(loose).toBeGreaterThan(6.5)
    expect(held).toBeLessThan(5)
  })
  it('stays where it is parked in gear with the engine off', () => {
    const r = new Rig(0.07).run(0.1, 0, 1, 3)
    r.d.change(-1, 0, WHEEL)
    r.d.kill()
    r.run(0.4, 0, 1, 3).run(2, 0, 0)
    expect(Math.abs(r.v)).toBeLessThan(0.02)
  })
})

it('never shakes itself to pieces', () => {
  // Wild hands for ten minutes.
  const r = new Rig()
  let seed = 7
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 1200; i++) {
    const [t, p, b] = [rnd(), rnd() < 0.4 ? rnd() : Math.round(rnd()), rnd() < 0.2 ? 6 * rnd() : 0]
    r.d.change(rnd() < 0.6 ? 1 : -1, r.v, WHEEL, rnd() < 0.2)
    if (rnd() < 0.5) r.d.start()
    r.grade = (rnd() - 0.5) * 0.14
    r.run(0.5, t, p, b)
    expect(Number.isFinite(r.v + r.d.w + r.d.torque)).toBe(true)
    expect(Math.abs(r.a)).toBeLessThan(18)
    expect(r.d.rpm).toBeLessThan(SPEC.redline * 1.35)
  }
})

it('counts kicks and stalls, so sound and rumble hear each one once', () => {
  const box = new Drivetrain(DRIVE.classic350)
  const still = { v: 0, other: 0, push: 6, hold: 6 }
  box.step(1 / 120, 0, 1, still, 0.335)
  box.change(1, 0, 0.335)
  expect([box.kicks, box.said, box.way, box.stalls]).toEqual([1, 'clean', 1, 0])
  for (let i = 0; i < 240; i++) box.step(1 / 120, 0, 0, still, 0.335)
  expect([box.kicks, box.stalls, box.on, box.load]).toEqual([1, 1, false, 0])
})
