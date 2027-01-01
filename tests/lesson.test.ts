import { describe, expect, it } from 'vitest'
import { DRIVE } from '../src/bike/drive.ts'
import { engagement } from '../src/bike/drivetrain.ts'
import { Bike } from '../src/bike/physics.ts'
import { BIKE_IDS, BIKES, type BikeId } from '../src/bike/spec.ts'
import type { Controls } from '../src/core/input.ts'
import { hintText, Lesson, spot, STEPS, type Hint } from '../src/core/lesson.ts'
import { HILL_AT, SCHOOL_LAP, schoolRoad, World } from '../src/world/World.ts'

const DT = 1 / 60
const world = new World(11, schoolRoad(11))
world.ensure(12000, 0)

class Pupil {
  b: Bike
  hints: Hint[] = []
  l = new Lesson((c) => c.hint && this.hints.push(c.hint))
  c: Controls = { steer: 0, throttle: 0, brake: 0, rear: 0, horn: false, clutch: 0 }
  constructor(id: BikeId = 'classic350') {
    this.b = new Bike(BIKES[id])
    this.b.place(world, 100)
    this.b.handOver(DRIVE[id])
    this.b.box!.kill()
  }
  run(seconds: number, set: Partial<Controls> | ((t: number) => Partial<Controls>) = {}) {
    const { b, l } = this
    for (let t = 0; t < seconds; t += DT) {
      Object.assign(this.c, typeof set === 'function' ? set(t) : set)
      if (l.wish) {
        b.place(world, spot(l.wish, b.s))
        l.arrived(b.s)
      }
      if (l.hold) b.held = true
      const box = b.box!
      l.update(DT, {
        on: box.on, cranking: box.cranking > 0, gear: box.gear, lever: box.lever, grip: engagement(box.spec.clutch, box.lever), throttle: b.throttle, front: b.braking, rear: b.rear,
        s: b.s, v: b.v, rpm: box.rpm, redline: box.spec.redline, lug: box.lug, hop: b.hop, stalls: box.stalls, kicks: box.kicks, said: box.said, way: box.way,
      })
      b.update(DT, this.c, world, false, 0.5)
    }
    return this
  }
  kick(by: 1 | -1, half = false) {
    this.b.box!.change(by, this.b.v, this.b.spec.wheelRadius, half)
    return this.run(0.25)
  }
  at(step: number) {
    expect(this.l.card.step).toBe(step)
    return this
  }
  start() {
    this.b.box!.start()
    return this.run(3)
  }
  /** Up to and including the third step. */
  bite() {
    this.start().at(1).run(0.3, { clutch: 1 }).kick(-1).run(2.2).at(2)
    const { bite, home } = this.b.box!.spec.clutch
    this.run(1, (t) => ({ clutch: 1 - (1 - (bite * 0.6 + home * 0.4)) * Math.min(1, t) })).run(1.5).run(2.5, { clutch: 1 })
    return this.at(3)
  }
  change(by: 1 | -1) {
    return this.run(0.2, { clutch: 1, throttle: 0 }).kick(by).run(0.5, (t) => ({ clutch: Math.max(0, 1 - t / 0.4), throttle: 0 }))
  }
}

describe('the practice road', () => {
  it('is flat, straight and empty, with one hill in every lap', () => {
    const p = { x: 0, y: 0, z: 0, th: 0, k: 0, grade: 0, bank: 0 }
    for (let s = 0; s < 8000; s += 10) {
      world.at(s, p)
      expect(p.th).toBe(0)
      expect(p.k).toBe(0)
      expect(p.z).toBeCloseTo(s, 3)
      const t = s % SCHOOL_LAP
      if (t > 10 && t < HILL_AT - 10) expect(Math.abs(p.grade)).toBeLessThan(1e-6)
      if (t > HILL_AT + 70 && t < HILL_AT + 230) expect(p.grade).toBeCloseTo(0.07, 3)
      expect(p.grade).toBeGreaterThan(-1e-6)
      expect(world.broken(s)).toBe(0)
      // The land goes with it, or the road would hang in the air.
      expect(Math.abs(world.macro(p.x, p.z) - p.y)).toBeLessThan(5)
      expect(world.waterLevel(p.z)).toBeLessThan(p.y - 1)
    }
    expect(world.sites).toEqual([])
    expect(world.bumps).toEqual([])
    expect(world.fords).toEqual([])
  })
  it('is the same road for the thread that draws the land', () => {
    const twin = new World(11, JSON.parse(JSON.stringify(schoolRoad(11))))
    twin.ensure(3000, 0)
    expect(twin.ys.slice(0, 1400)).toEqual(world.ys.slice(0, 1400))
  })
  it('always has the right place not far off', () => {
    for (let s = 0; s < 9000; s += 77) {
      for (const which of ['flat', 'hill'] as const) {
        const at = spot(which, s)
        expect(at).toBeGreaterThan(s - 401)
        expect(at).toBeLessThan(s + SCHOOL_LAP)
      }
      expect(world.at(spot('hill', s), { x: 0, y: 0, z: 0, th: 0, k: 0, grade: 0, bank: 0 }).grade).toBeCloseTo(0.07, 3)
    }
  })
})

describe('the riding lesson', () => {
  it.each(BIKE_IDS)('can be passed from end to end on the %s', (id) => {
    const p = new Pupil(id).at(0).bite()
    p.run(2.6, (t) => ({ throttle: 0.25, clutch: Math.max(0, 1 - t / 2) })).run(3, { throttle: 0.45 }).at(4)
    p.change(1).run(3.5, { throttle: 0.55 }).change(1).run(3, { throttle: 0.4 }).at(5)
    p.run(6, () => ({ throttle: 0, clutch: 0, brake: p.b.v > 7.5 ? 0.4 : 0, rear: p.b.v > 7.5 ? 0.3 : 0 }))
    p.change(-1).run(2.5).at(6)
    p.run(6, () => ({ brake: 0.35, clutch: p.b.v < 4 ? 1 : 0 })).at(7)
    p.run(0.5, { brake: 0, rear: 1, clutch: 1 }).kick(-1)
    p.run(4, (t) => ({ throttle: 0.4, clutch: Math.max(0, 1 - t / 2.4), rear: t < 1.1 ? 1 : 0 })).run(5, { throttle: 0.5, rear: 0 })
    p.at(STEPS.length)
    expect(p.b.box!.on).toBe(true)
  })
  it('waits until each step is right, and says what went wrong', () => {
    const p = new Pupil()
    p.run(4).at(0)
    p.start().at(1)
    // No clutch: a crunch.
    p.run(0.3, { clutch: 0 }).kick(-1).run(3).at(1)
    expect(p.hints).toContain('crunch')
    p.run(0.3, { clutch: 1 }).kick(-1).run(2.2).at(2)
    // Dumped: a stall, and advice about the clutch.
    p.run(2, { clutch: 0 }).at(2)
    expect(p.b.box!.on).toBe(false)
    expect(p.l.card.hint).toBe('slower')
  })
  it('does not call idling along in first pulling away', () => {
    const p = new Pupil().bite().run(5, (t) => ({ throttle: 0, clutch: Math.max(0, 1 - t / 2) })).at(3)
    expect(p.l.card.hint).toBe('openUp')
    p.run(3, { throttle: 0.3 }).at(4)
  })
  it('notices neutral found by mistake, a stall at a stop, and rolling back', () => {
    const p = new Pupil().bite()
    p.run(2.6, (t) => ({ throttle: 0.25, clutch: Math.max(0, 1 - t / 2) })).run(3, { throttle: 0.45 }).at(4)
    p.run(0.2, { clutch: 1, throttle: 0 }).kick(1, true)
    expect(p.l.card.hint).toBe('wasNeutral')
    p.l.skip()
    p.l.skip()
    p.at(6)
    p.kick(1).run(1, { clutch: 0, throttle: 0.3 }).run(5, { throttle: 0, brake: 0.6 }).at(6)
    expect(p.l.card.hint).toBe('clutchLate')
    p.l.skip()
    p.run(0.5, { clutch: 1, brake: 0, rear: 1 }).at(7)
    p.run(3, { rear: 0 })
    expect(p.l.card.hint).toBe('rolled')
  })
  it('holds the bike on the hill until a brake is on', () => {
    const p = new Pupil()
    while (p.l.card.step < 7) p.l.skip()
    p.run(3)
    const { s } = p.b
    p.run(3)
    expect(p.b.s).toBeCloseTo(s, 1)
    expect(p.l.hold).toBe(true)
  })
  it('can be skipped, and taken again', () => {
    const p = new Pupil()
    while (p.l.card.step < 7) p.l.skip()
    p.run(0.1).l.skip()
    p.run(1).at(STEPS.length).l.skip()
    p.at(STEPS.length).l.restart()
    expect(p.l.cold).toBe(true)
    p.run(1).at(0)
  })
  it('never leaves a sentence unfinished', () => {
    const names = (a: string) => `<${a}>`
    const all = [...STEPS.flatMap((s) => [s.text(names), s.well]), ...(['crunch', 'findNeutral', 'second', 'shiftNow', 'nowDown', 'firstGear', 'rolled'] as const).map((h) => hintText(h, names))]
    for (const t of all) expect(t).toMatch(/^[A-Z].*[.]$/)
  })
})
