import { describe, expect, it } from 'vitest'
import { Bike, LANE } from '../src/bike/physics.ts'
import { BIKES, BIKE_IDS, type BikeId } from '../src/bike/spec.ts'
import type { Controls } from '../src/core/input.ts'
import { World } from '../src/world/World.ts'

const DT = 1 / 60
const input = (c: Partial<Controls> = {}): Controls => ({ steer: 0, throttle: 0, brake: 0, horn: false, ...c })
/** Dead straight unless told otherwise, so these measure the bike and not the road. */
const road = (grade = 0, bumps: number[] = []) => {
  const world = new World(1)
  world.at = (at, o) => Object.assign(o, { x: 0, y: at * grade, z: at, th: 0, k: 0, grade, bank: 0 })
  world.broken = () => 0
  world.bumps = bumps
  return world
}
const ready = (id: BikeId, kmh: number, world = road()) => {
  const b = new Bike(BIKES[id])
  b.place(world, 200, kmh / 3.6)
  return { b, world }
}
const ride = (b: Bike, world: World, seconds: number, c: (t: number) => Controls, assist = 0.5) => {
  for (let t = 0; t < seconds; t += DT) b.update(DT, c(t), world, false, assist)
}

describe('how the bike feels', () => {
  it.each(BIKE_IDS)('a tap nudges, a press changes line, and holding leans further: %s', (id) => {
    const moved = (seconds: number) => {
      const { b, world } = ready(id, 55)
      let lean = 0
      for (let t = 0; t < 2.6; t += DT) {
        b.update(DT, input({ steer: t < seconds ? -1 : 0, throttle: 0.35 }), world, false, 0.5)
        lean = Math.max(lean, -b.lean * 57.3)
      }
      return { d: LANE - b.d, lean }
    }
    const [tap, press] = [moved(0.12), moved(0.4)]
    const { b, world } = ready(id, 55)
    const at = [0.3, 0.6, 1.1].map((t0) => {
      while (b.s < 200 + (t0 * 55) / 3.6) b.update(DT, input({ steer: -1, throttle: 0.35 }), world, false, 0)
      return -b.lean * 57.3
    })
    console.log(`TOUCH ${id}: tap ${tap.d.toFixed(2)} m at ${tap.lean.toFixed(0)} deg, press ${press.d.toFixed(2)} m at ${press.lean.toFixed(0)} deg, held ${at.map((a) => a.toFixed(0)).join(' > ')} deg`)
    expect(tap.d).toBeGreaterThan(0.18)
    expect(tap.d).toBeLessThan(0.8)
    expect(press.d).toBeGreaterThan(tap.d * 1.8)
    expect(press.lean).toBeLessThan(33)
    expect(at[1]).toBeGreaterThan(at[0] + 4)
    expect(at[2]).toBeGreaterThan(at[1] + 4)
  })

  it('has only so much grip to share between braking and turning', () => {
    const turn = (brake: number) => {
      const { b, world } = ready('classic350', 60)
      ride(b, world, 0.9, () => input({ steer: 1 }), 0)
      const k = b.k
      ride(b, world, 0.25, () => input({ steer: 1, brake }), 0)
      return (b.k * b.v * b.v) / (k * 16.6 ** 2)
    }
    const stop = (steer: number, slick = 0) => {
      const { b, world } = ready('classic350', 60)
      b.slick = slick
      const s = b.s
      ride(b, world, 8, (t) => input({ steer: t < 0.7 ? steer : 0, brake: t > 0.5 ? 1 : 0 }), 0)
      return b.s - s
    }
    console.log(`GRIP: braking leaves ${(turn(1) * 100).toFixed(0)}% of the bend; stops in ${stop(0).toFixed(1)} m dry, ${stop(0, 1).toFixed(1)} m in the rain`)
    expect(turn(1)).toBeLessThan(turn(0) - 0.12)
    expect(stop(0, 1)).toBeGreaterThan(stop(0) * 1.1)
  })

  it('lets the tail out on wet or loose roads, gathers it up again, and never crashes for it', () => {
    const worst = (id: BikeId, slick: number) => {
      const { b, world } = ready(id, 50)
      b.slick = slick
      let most = 0
      // Only while it is on the tarmac: the straight road runs out before the turn does.
      while (Math.abs(b.d) < 3.3) {
        b.update(DT, input({ steer: 1, throttle: 1 }), world, false, 0.5)
        most = Math.max(most, Math.abs(b.slide))
      }
      ride(b, world, 1.2, () => input({ throttle: 0.2 }))
      expect(Math.abs(b.slide)).toBeLessThan(0.02)
      expect(b.crashed).toBe(0)
      return most * 57.3
    }
    console.log(`SLIDE: dry ${worst('speed400', 0).toFixed(1)}, wet ${worst('speed400', 1).toFixed(1)}, Himalayan wet ${worst('himalayan450', 1).toFixed(1)} deg`)
    expect(worst('speed400', 0)).toBeLessThan(0.5)
    expect(worst('speed400', 1)).toBeGreaterThan(1.5)
    expect(worst('himalayan450', 1)).toBeLessThan(worst('speed400', 1))
  })

  it('slows on the engine, more in a low gear', () => {
    const coast = (gear: number | null) => {
      const { b, world } = ready('classic350', 45)
      ride(b, world, 1, () => input({ throttle: 0.3 }))
      b.v = 45 / 3.6
      if (gear !== null) { b.manual = true; b.gear = gear }
      ride(b, world, 2, () => input())
      return 45 - b.speedKmh
    }
    console.log(`COAST from 45 for 2 s: automatic loses ${coast(null).toFixed(1)}, second ${coast(1).toFixed(1)}, fifth ${coast(4).toFixed(1)} km/h`)
    expect(coast(1)).toBeGreaterThan(coast(4) * 1.5)
  })

  it('changes gear by hand, within reason', () => {
    const { b, world } = ready('classic350', 0)
    b.manual = true
    ride(b, world, 6, () => input({ throttle: 1 }))
    const first = b.speedKmh
    expect(b.gear).toBe(0)
    expect(b.rpm).toBeLessThan(BIKES.classic350.redline * 1.1)
    for (let g = 1; g < 5; g++) { b.change(1); ride(b, world, 5, () => input({ throttle: 1 })) }
    console.log(`BY HAND: first runs out at ${first.toFixed(0)}, fifth reaches ${b.speedKmh.toFixed(0)} km/h`)
    expect(b.speedKmh).toBeGreaterThan(first * 2)
    // First at top speed would burst the engine.
    b.gear = 1
    b.change(-1)
    expect(b.gear).toBe(1)
  })

  it('stands still on a slope, and walks backwards only when asked', () => {
    const { b, world } = ready('classic350', 0, road(-0.07))
    const s = b.s
    ride(b, world, 3, () => input())
    expect(b.s).toBeCloseTo(s, 3)
    ride(b, world, 3, () => input({ brake: 1 }))
    expect(b.s).toBeCloseTo(s, 3)
    ride(b, world, 3, () => input({ brake: 0.75, back: true }))
    expect(b.s).toBeLessThan(s - 1.2)
    expect(b.v).toBeGreaterThan(-1)
    ride(b, world, 1, () => input())
    expect(b.v).toBe(0)
    ride(b, world, 2, () => input({ throttle: 1 }))
    expect(b.v).toBeGreaterThan(3)
  })

  it('holds a speed uphill and down until the brakes are touched', () => {
    for (const grade of [0, 0.06, -0.06]) {
      const { b, world } = ready('classic350', 50, road(grade))
      b.hold()
      ride(b, world, 15, () => input())
      expect(Math.abs(b.speedKmh - 50)).toBeLessThan(4)
      ride(b, world, 0.4, () => input({ brake: 0.5 }))
      expect(b.cruise).toBe(0)
    }
  })

  it('feels a speed breaker, and slows for it on auto-ride', () => {
    const jolt = (id: BikeId, kmh: number) => {
      const { b, world } = ready(id, kmh, road(0, [230]))
      let most = 0
      for (let t = 0; t < 4; t += DT) { b.update(DT, input({ throttle: 0.3 }), world, false, 0.5); most = Math.max(most, Math.abs(b.heave)) }
      expect(Math.abs(b.heave)).toBeLessThan(0.01)
      return most
    }
    const { b, world } = ready('classic350', 55, road(0, [330]))
    let over = 0
    const c = input()
    for (let t = 0; t < 14; t += DT) {
      b.autopilot(world, c)
      b.update(DT, c, world, true, 0.5)
      if (Math.abs(b.s - 330) < 1) over = Math.max(over, b.speedKmh)
    }
    console.log(`BREAKER: classic ${(jolt('classic350', 40) * 100).toFixed(1)} cm, himalayan ${(jolt('himalayan450', 40) * 100).toFixed(1)} cm; auto-ride takes it at ${over.toFixed(0)} km/h`)
    expect(jolt('classic350', 40)).toBeGreaterThan(0.015)
    expect(over).toBeLessThan(24)
    expect(b.speedKmh).toBeGreaterThan(45)
  })

  it('stops for whatever is in the way on auto-ride', () => {
    const { b, world } = ready('classic350', 50)
    const c = input()
    for (let t = 0; t < 14; t += DT) {
      b.clear = Math.sqrt(2 * 3 * Math.max(0, 280 - b.s))
      b.autopilot(world, c)
      b.update(DT, c, world, true, 0.5)
    }
    expect(b.s).toBeLessThan(282)
    expect(b.v).toBeLessThan(0.3)
  })

  it('locks the back wheel on the back brake, swings the tail, and hooks up again when let go', () => {
    const slide = (steer: number) => {
      const { b, world } = ready('classic350', 50)
      let out = 0
      let turned = 0
      for (let t = 0; t < 0.9; t += DT) { b.update(DT, input({ steer, rear: 1 }), world, false, 0); out = Math.max(out, Math.abs(b.slide)); turned = Math.abs(b.psi) }
      const { lock } = b
      ride(b, world, 1.2, () => input({ throttle: 0.2 }), 0)
      expect(Math.abs(b.slide)).toBeLessThan(0.02)
      expect(b.crashed).toBe(0)
      return { out: out * 57.3, turned, lock }
    }
    const plain = () => {
      const { b, world } = ready('classic350', 50)
      ride(b, world, 0.9, () => input({ steer: 1 }), 0)
      return Math.abs(b.psi)
    }
    const [bent, straight] = [slide(1), slide(0)]
    console.log(`BACK BRAKE: tail out ${bent.out.toFixed(0)} deg in a turn, ${straight.out.toFixed(0)} in a straight line; turns ${((bent.turned / plain() - 1) * 100).toFixed(0)}% further`)
    expect(bent.lock).toBeGreaterThan(0.9)
    expect(bent.out).toBeGreaterThan(12)
    expect(bent.out).toBeLessThan(35)
    expect(straight.out).toBeLessThan(5)
    // The wheel stops turning while the front rolls on.
    const { b, world } = ready('classic350', 50)
    ride(b, world, 0.5, () => input({ rear: 1 }), 0)
    const [f, r] = [b.wheel, b.wheelR]
    ride(b, world, 0.1, () => input({ rear: 1 }), 0)
    expect(b.wheel).not.toBeCloseTo(f, 1)
    expect(Math.abs(b.wheelR - r)).toBeLessThan(0.15)
  })

  it('launches harder with the revs held against the brake', () => {
    const go = (id: BikeId, hold: boolean) => {
      const { b, world } = ready(id, 0)
      ride(b, world, 0.9, () => (hold ? input({ throttle: 1, rear: 1 }) : input()), 0)
      expect(b.v).toBeLessThan(0.05)
      let t = 0
      let up = 0
      while (b.v < 40 / 3.6 && t < 20) { b.update(DT, input({ throttle: 1 }), world, false, 0); t += DT; up = Math.max(up, b.lift) }
      ride(b, world, 2, () => input({ throttle: 0.5 }), 0)
      expect(Math.abs(b.lift)).toBeLessThan(0.01)
      return { t, up: up * 57.3 }
    }
    for (const id of ['classic350', 'speed400'] as const) console.log(`LAUNCH ${id}: 0-40 in ${go(id, false).t.toFixed(2)} s, held ${go(id, true).t.toFixed(2)} s, front wheel up ${go(id, true).up.toFixed(1)} deg`)
    expect(go('classic350', true).t).toBeLessThan(go('classic350', false).t - 0.2)
    expect(go('speed400', true).up).toBeGreaterThan(1.5)
  })

  it('labours in too high a gear, and pulls hardest where the engine likes to be', () => {
    const pull = (gear: number, kmh: number) => {
      const { b, world } = ready('classic350', kmh)
      b.manual = true
      b.gear = gear
      ride(b, world, 0.6, () => input({ throttle: 1 }), 0)
      b.v = kmh / 3.6
      ride(b, world, 1, () => input({ throttle: 1 }), 0)
      return { gain: b.speedKmh - kmh, lug: b.lug }
    }
    const [low, high] = [pull(1, 28), pull(4, 28)]
    console.log(`GEARS at 28 km/h: second gains ${low.gain.toFixed(1)} km/h in a second, fifth ${high.gain.toFixed(1)}`)
    expect(low.gain).toBeGreaterThan(high.gain * 2)
    expect(high.lug).toBeGreaterThan(0.3)
    expect(low.lug).toBeLessThan(0.05)
  })

  it('changes line on the throttle and the brake in mid bend', () => {
    const radius = (c: Partial<Controls>) => {
      const { b, world } = ready('classic350', 45)
      ride(b, world, 1, () => input({ steer: 1, throttle: 0.4 }), 0)
      b.v = 12.5
      ride(b, world, 0.4, () => input({ steer: 1, ...c }), 0)
      return 1 / Math.abs(b.k)
    }
    const [steady, open, trail] = [radius({ throttle: 0.4 }), radius({ throttle: 1 }), radius({ brake: 0.2 })]
    console.log(`LINE: opening up runs ${((open / steady - 1) * 100).toFixed(0)}% wider, a touch of brake ${((1 - trail / steady) * 100).toFixed(0)}% tighter`)
    expect(open).toBeGreaterThan(steady * 1.06)
    expect(trail).toBeLessThan(steady * 0.96)
  })

  it('lifts the back wheel under the hardest braking and sets it down again', () => {
    const { b, world } = ready('speed400', 60)
    let tip = 0
    for (let t = 0; t < 4; t += DT) { b.update(DT, input({ brake: 1 }), world, false, 0); tip = Math.min(tip, b.lift) }
    console.log(`STOPPIE speed400: ${(-tip * 57.3).toFixed(1)} deg`)
    expect(tip).toBeLessThan(-0.01)
    expect(tip).toBeGreaterThan(-0.12)
    expect(Math.abs(b.lift)).toBeLessThan(0.01)
    expect(b.v).toBe(0)
  })

  it('floats over a crest and sinks in a dip', () => {
    const over = (sign: number) => {
      const world = road()
      world.at = (s, o) => Object.assign(o, { x: 0, y: 0, z: s, th: 0, k: 0, grade: sign * -0.07 * Math.tanh((s - 240) / 8), bank: 0 })
      const { b } = ready('classic350', 65, world)
      let most = 0
      for (let t = 0; t < 4; t += DT) { b.update(DT, input({ throttle: 0.4 }), world, false, 0); most = Math.abs(b.heave) > Math.abs(most) ? b.heave : most }
      return most
    }
    console.log(`CREST ${(over(1) * 100).toFixed(1)} cm, DIP ${(over(-1) * 100).toFixed(1)} cm`)
    expect(over(1)).toBeGreaterThan(0.01)
    expect(over(-1)).toBeLessThan(-0.01)
  })

  it('gets the rider down out of the wind at speed, and up on the pegs on rough ground', () => {
    const { b, world } = ready('speed400', 95)
    ride(b, world, 3, () => input({ throttle: 1 }), 0)
    expect(b.tuck).toBeGreaterThan(0.7)
    world.broken = () => 1
    ride(b, world, 1.5, () => input({ throttle: 0.3 }), 0)
    expect(b.stand).toBeGreaterThan(0.6)
    expect(b.tuck).toBeLessThan(0.3)
  })
})
