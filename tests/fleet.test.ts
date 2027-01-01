import { describe, expect, it } from 'vitest'
import { DRIVE, NO_AIDS, type Aids } from '../src/bike/drive.ts'
import { advice } from '../src/bike/drivetrain.ts'
import { Bike } from '../src/bike/physics.ts'
import { BIKE_IDS, BIKES, type BikeId } from '../src/bike/spec.ts'
import type { Controls } from '../src/core/input.ts'
import type { RoadPoint, World } from '../src/world/World.ts'

const road = (grade: number) => ({
  bumps: [],
  at: (s: number, out: RoadPoint) => Object.assign(out, { x: 0, z: s, y: s * grade, th: 0, k: 0, grade, bank: 0 }),
  broken: () => 0, wading: () => 0, bumpAt: () => 99,
}) as unknown as World

class Ride {
  b: Bike
  c: Controls = { steer: 0, throttle: 0, brake: 0, rear: 0, horn: false, clutch: 0 }
  hardest = 0
  hop = 0
  lift = 0
  back = 0
  private world: World
  constructor(id: BikeId, aids: Partial<Aids> = {}, grade = 0, v = 0) {
    this.b = new Bike(BIKES[id])
    this.world = road(grade)
    this.b.place(this.world, 100, v)
    this.b.handOver(DRIVE[id])
    this.b.aids = { ...NO_AIDS, ...aids }
  }
  get box() {
    return this.b.box!
  }
  run(seconds: number, set: Partial<Controls> | ((t: number) => Partial<Controls>) = {}) {
    for (let t = 0; t < seconds; t += 1 / 120) {
      Object.assign(this.c, typeof set === 'function' ? set(t) : set)
      this.b.update(1 / 120, this.c, this.world, false, 0.5)
      this.hop = Math.max(this.hop, this.b.hop)
      this.lift = Math.max(this.lift, this.b.lift)
      this.back = Math.min(this.back, this.b.v)
    }
    return this
  }
  gear(by: 1 | -1) {
    return this.box.change(by, this.b.v, this.b.spec.wheelRadius)
  }
  first(rear = 0) {
    this.run(0.2, { clutch: 1, rear })
    expect(this.gear(-1)).toBe('clean')
    return this.run(0.2)
  }
}
const letOut = (seconds: number, throttle: number) => (t: number) => ({ throttle, clutch: Math.max(0, 1 - t / seconds) })

describe.each(BIKE_IDS)('%s by hand', (id) => {
  const spec = DRIVE[id]
  it('has a gearbox that makes sense', () => {
    expect(spec.gears.length).toBe(id === 'classic350' || id === 'cb350' ? 5 : 6)
    for (let g = 1; g < spec.gears.length; g++) expect(spec.gears[g]).toBeLessThan(spec.gears[g - 1])
    expect(spec.clutch.home).toBeLessThan(spec.clutch.bite)
    expect(spec.clutch.capacity).toBeGreaterThan(Math.max(...spec.torque.map((t) => t[1])))
  })
  it('stalls when the clutch is dumped at idle, and pulls away when it is eased out', () => {
    expect(new Ride(id).first().run(1.5, letOut(0.05, 0)).box.on).toBe(false)
    const r = new Ride(id).first().run(3.5, letOut(2, 0.22))
    expect(r.box.on).toBe(true)
    expect(r.b.speedKmh).toBeGreaterThan(9)
  })
  it('never throws its front wheel far, however it is treated', () => {
    const r = new Ride(id).first().run(1, { throttle: 1, clutch: 1 }).run(2, { throttle: 1, clutch: 0 })
    expect(r.lift).toBeLessThan(0.3)
    expect(r.b.v).toBeGreaterThan(8)
  })
  it('stops at its limiter and slows harder in lower gears', () => {
    const r = new Ride(id).run(3, { throttle: 1, clutch: 1 })
    expect(r.box.rpm).toBeLessThan(spec.redline * 1.04)
    const slow = [1, 3].map((g) => {
      const e = new Ride(id, {}, 0, 7)
      e.box.sync(7, g, e.b.spec.wheelRadius)
      e.box.gear = g
      e.box.w = (7 / e.b.spec.wheelRadius) * e.box.ratio(g)
      return 7 - e.run(0.5).b.v
    })
    expect(slow[0]).toBeGreaterThan(slow[1] * 1.15)
  })
  it('is never stalled by a rider with anti-stall', () => {
    const r = new Ride(id, { stall: true }).first().run(2, letOut(0.05, 0))
    expect(r.box.on).toBe(true)
    // Braked to a stop in gear, and off again on nothing but the throttle.
    r.run(3, { throttle: 0, clutch: 0, brake: 0.7, rear: 0.4 })
    expect(r.b.v).toBeLessThan(0.05)
    expect(r.box.on).toBe(true)
    r.run(3, { throttle: 0.3, brake: 0, rear: 0 })
    expect(r.box.on).toBe(true)
    expect(r.b.speedKmh).toBeGreaterThan(8)
  })
  it('is held on a hill, until the clutch can carry it', () => {
    const free = new Ride(id, {}, 0.08).first(1).run(1, { rear: 0 })
    expect(free.back).toBeLessThan(-0.4)
    const r = new Ride(id, { hill: true }, 0.08).first(1).run(2, { rear: 0 })
    expect(r.b.held).toBe(true)
    expect(r.back).toBeGreaterThan(-0.05)
    r.run(3, letOut(2, 0.4))
    expect(r.b.held).toBe(false)
    expect(r.back).toBeGreaterThan(-0.05)
    expect(r.b.v).toBeGreaterThan(2)
  })
  it('blips itself up to the lower gear when asked to', () => {
    const down = (aids: Partial<Aids>) => {
      const r = new Ride(id, aids, 0, 13)
      r.box.gear = 3
      r.box.w = (13 / r.b.spec.wheelRadius) * r.box.ratio(3)
      r.run(0.25, { clutch: 1 })
      expect(r.gear(-1)).toBe('clean')
      r.run(0.3)
      const gap = r.box.gearboxRpm - r.box.rpm
      r.hop = 0
      r.run(0.6, letOut(0.1, 0))
      return { gap, hop: r.hop }
    }
    const lazy = down({})
    const helped = down({ blip: true })
    expect(lazy.gap).toBeGreaterThan(900)
    expect(Math.abs(helped.gap)).toBeLessThan(500)
    expect(helped.hop).toBeLessThanOrEqual(lazy.hop)
  })
  it('is told when to change', () => {
    const at = (v: number, gear: number, throttle: number) => {
      const r = new Ride(id, {}, 0, v)
      r.box.gear = gear
      r.box.w = (v / r.b.spec.wheelRadius) * r.box.ratio(gear)
      r.run(0.05, { throttle })
      return advice(r.box, throttle)
    }
    const top = (g: number) => ((spec.redline / 9.549) * BIKES[id].wheelRadius) / (spec.gears[g - 1] * spec.primary * spec.final)
    expect(at(top(1) * 0.95, 1, 1)).toBe(1)
    expect(at(top(1) * 0.65, 1, 1)).toBe(0)
    expect(at(top(1) * 0.65, 1, 0.15)).toBe(1)
    expect(at(top(spec.gears.length) * 0.95, spec.gears.length, 1)).toBe(0)
    expect(at(top(4) * 0.2, 4, 0.5)).toBe(-1)
    // Advice taken is never followed by the opposite advice.
    for (let g = 1; g < spec.gears.length; g++) for (const throttle of [0.15, 0.5, 1]) for (let f = 0.3; f < 1; f += 0.05) {
      if (at(top(g) * f, g, throttle) === 1) expect(at(top(g) * f, g + 1, throttle)).not.toBe(-1)
    }
  })
})

describe('five different bikes', () => {
  /** Revs gained in a third of a second of open throttle, clutch in. */
  const eager = (id: BikeId) => new Ride(id).run(0.33, { throttle: 1, clutch: 1 }).box.rpm - DRIVE[id].idle
  /** The quickest release that a careless rider gets away with. */
  const forgives = (id: BikeId) => {
    for (let t = 0.05; t < 4; t += 0.05) if (new Ride(id).first().run(t + 1.5, letOut(t, 0)).box.on) return t
    return 4
  }
  it('the Speed 400 revs quickest and the Classic slowest', () => {
    const e = Object.fromEntries(BIKE_IDS.map((id) => [id, eager(id)])) as Record<BikeId, number>
    expect(Math.max(...Object.values(e))).toBe(e.speed400)
    expect(Math.min(...Object.values(e))).toBe(e.classic350)
  })
  it('the CB350 forgives most, and the Jawa and Himalayan ask for more care than the Classic', () => {
    const f = Object.fromEntries(BIKE_IDS.map((id) => [id, forgives(id)])) as Record<BikeId, number>
    expect(f.cb350).toBeLessThanOrEqual(Math.min(...BIKE_IDS.filter((id) => id !== 'cb350').map((id) => f[id])))
    expect(f.classic350).toBeLessThanOrEqual(f.jawa42)
    expect(f.classic350).toBeLessThanOrEqual(f.himalayan450)
  })
})
