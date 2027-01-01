import { describe, expect, it } from 'vitest'
import { DRIVE } from '../src/bike/drive.ts'
import { Bike } from '../src/bike/physics.ts'
import { BIKES } from '../src/bike/spec.ts'
import type { Controls } from '../src/core/input.ts'
import { handsOn } from '../src/core/modes.ts'
import type { RoadPoint, World } from '../src/world/World.ts'

const DT = 1 / 60
const SPEC = DRIVE.classic350
/** A straight road at one slope. */
const road = (grade: number) => ({
  bumps: [],
  at: (s: number, out: RoadPoint) => Object.assign(out, { x: 0, z: s, y: s * grade, th: 0, k: 0, grade, bank: 0 }),
  broken: () => 0, wading: () => 0, bumpAt: () => 99,
}) as unknown as World

class Test {
  b = new Bike(BIKES.classic350)
  c: Controls = { steer: 0, throttle: 0, brake: 0, rear: 0, horn: false, clutch: 0 }
  world: World
  highest = 0
  back = 0
  constructor(grade = 0, v = 0) {
    this.world = road(grade)
    this.b.place(this.world, 100, v)
    this.b.handOver(SPEC)
  }
  run(seconds: number, set: Partial<Controls> | ((t: number) => Partial<Controls>) = {}, dt = DT) {
    for (let t = 0; t < seconds; t += dt) {
      Object.assign(this.c, typeof set === 'function' ? set(t) : set)
      this.b.update(dt, this.c, this.world, false, 0.5)
      this.highest = Math.max(this.highest, this.b.lift)
      this.back = Math.min(this.back, this.b.v)
    }
    return this
  }
  first() {
    this.run(0.2, { clutch: 1 })
    expect(this.b.box!.change(-1, this.b.v, this.b.spec.wheelRadius)).toBe('clean')
    return this.run(0.25)
  }
}

describe('riding the Classic by hand', () => {
  it('sets off, goes up through the box, and stops with the clutch in', () => {
    const r = new Test().first().run(2.5, (t) => ({ throttle: 0.3, clutch: Math.max(0, 1 - t / 1.4) }))
    expect(r.b.speedKmh).toBeGreaterThan(12)
    for (let g = 2; g <= 4; g++) {
      r.run(0.15, { throttle: 0, clutch: 1 })
      expect(r.b.box!.change(1, r.b.v, r.b.spec.wheelRadius)).toBe('clean')
      r.run(0.2).run(2.5, (t) => ({ throttle: 0.6, clutch: Math.max(0, 1 - t / 0.3) }))
      expect(r.b.box!.gear).toBe(g)
    }
    expect(r.b.speedKmh).toBeGreaterThan(45)
    r.run(4, { throttle: 0, clutch: 1, brake: 0.8, rear: 0.5 })
    expect(r.b.v).toBe(0)
    expect(r.b.box!.on).toBe(true)
  })
  it('lifts the front a little on a hard launch, and never far', () => {
    const r = new Test().first().run(0.8, { throttle: 1, clutch: 1 }).run(2, { throttle: 1, clutch: 0 })
    expect(r.highest).toBeGreaterThan(0.03)
    expect(r.highest).toBeLessThan(0.2)
    expect(r.b.lift).toBeLessThan(0.02)
  })
  it('rolls back on a hill until something holds it, and the back brake does', () => {
    const r = new Test(0.07).first().run(2, { clutch: 1 })
    expect(r.b.v).toBeLessThan(-0.7)
    // Boots down, so it never runs away backwards.
    r.run(6)
    expect(r.b.v).toBeGreaterThan(-3)
    r.run(1, { rear: 1 })
    expect(r.b.v).toBe(0)
    r.run(1)
    expect(r.b.v).toBe(0)
  })
  it('starts on a hill off the back brake', () => {
    const r = new Test(0.07).first().run(0.5, { rear: 1, throttle: 0.3 })
    r.back = 0
    r.run(3, (t) => ({ throttle: 0.35, clutch: Math.max(0, 1 - t / 1.5), rear: t < 0.8 ? 1 : 0 }))
    expect(r.b.box!.on).toBe(true)
    expect(r.b.speedKmh).toBeGreaterThan(10)
    expect(r.back).toBeGreaterThan(-0.15)
  })
  it('stops hardest with the front, shorter with both, and pulses rather than locks in the wet', () => {
    const from = (set: Partial<Controls>, slick = 0) => {
      const r = new Test(0, 15)
      r.b.slick = slick
      let abs = 0
      const s = r.b.s
      for (let i = 0; i < 900 && r.b.v > 0; i++) {
        r.run(DT / 2, { clutch: 1, ...set })
        abs = Math.max(abs, r.b.abs)
      }
      return { far: r.b.s - s, abs }
    }
    const [front, rear, both, wet] = [from({ brake: 1 }), from({ rear: 1 }), from({ brake: 1, rear: 1 }), from({ brake: 1, rear: 1 }, 1)]
    expect(both.far).toBeLessThan(front.far)
    expect(front.far).toBeLessThan(rear.far * 0.6)
    expect(both.abs).toBeLessThan(0.1)
    expect(wet.abs).toBeGreaterThan(0.8)
    expect(wet.far).toBeGreaterThan(both.far * 1.15)
  })
  it('takes over and hands back on the move without a jolt', () => {
    const r = new Test(0, 12)
    const before = r.b.v
    expect(r.b.box!.gear).toBeGreaterThan(0)
    r.run(0.1, { throttle: 0.2 })
    expect(Math.abs(r.b.v - before)).toBeLessThan(0.3)
    expect(r.b.rpm).toBeGreaterThan(1300)
    r.b.handOver(null)
    expect(r.b.box).toBeNull()
    r.run(1, { throttle: 0.3 })
    expect(Math.abs(r.b.v - before)).toBeLessThan(2)
    // Standing still it is in neutral, ticking over.
    expect(new Test().b.box!.gear).toBe(0)
  })
  it('does not stall when it is the traffic that stops the bike', () => {
    const r = new Test(0, 6)
    for (let i = 0; i < 300; i++) {
      r.b.clear = Math.max(0, 6 - i * 0.05)
      r.run(DT / 2, { throttle: 0.1 })
    }
    expect(r.b.v).toBeLessThan(0.1)
    expect(r.b.box!.on).toBe(true)
  })
  it('rides the same at any frame rate, and is drawn moving evenly', () => {
    const go = (dt: number) => new Test(0, 10).run(3, { throttle: 0.5 }, dt).b
    expect(Math.abs(go(1 / 144).s - go(1 / 40).s)).toBeLessThan(0.4)
    const r = new Test(0, 20)
    r.run(0.5, { throttle: 0.2 })
    const steps = Array.from({ length: 40 }, () => {
      const s = r.b.s
      r.run(1e-9, {}, 1 / 87)
      return (r.b.s - s) * 87
    })
    expect(Math.max(...steps) - Math.min(...steps)).toBeLessThan(0.5)
  })
  it('is offered only where there is a clutch to pull', () => {
    expect(handsOn('manual', BIKES.classic350, 'pad')).toBe(SPEC)
    expect(handsOn('manual', BIKES.classic350, 'touch')).toBeNull()
    expect(handsOn('semi', BIKES.classic350, 'pad')).toBeNull()
    expect(handsOn('easy', BIKES.classic350, 'keys')).toBeNull()
  })
})
