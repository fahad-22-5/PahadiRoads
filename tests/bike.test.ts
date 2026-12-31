import { describe, expect, it } from 'vitest'
import { Bike, EDGE, LANE } from '../src/bike/physics.ts'
import { BIKES, BIKE_IDS, STATS, type BikeId } from '../src/bike/spec.ts'
import { World, newRoadPoint } from '../src/world/World.ts'

const DT = 1 / 60
const input = () => ({ steer: 0, throttle: 0, brake: 0, horn: false })

function setup(seed = 2024, s = 60, v = 0, id: BikeId = 'classic350') {
  const world = new World(seed)
  world.ensure(26000, 0)
  const bike = new Bike(BIKES[id])
  bike.place(world, s, v)
  return { world, bike }
}

describe('bike', () => {
  it.each([[2024, 'classic350'], [7, 'classic350'], [42, 'classic350'], [2024, 'jawa42'], [7, 'cb350'], [42, 'himalayan450'], [2024, 'speed400'], [7, 'speed400']] as [number, BikeId][])('auto-ride keeps left for 20 km without touching the edge, seed %i on %s', (seed, id) => {
    const { world, bike } = setup(seed, 60, 0, id)
    const c = input()
    let worst = 0, over = 0, t = 0, maxLean = 0, maxV = 0, minV = 99
    while (bike.s < 20000 && t < 4000) {
      bike.autopilot(world, c)
      bike.update(DT, c, world, true, 0.5)
      t += DT
      worst = Math.max(worst, Math.abs(bike.d - LANE))
      if (bike.d < 0.3) over++
      if (t > 10) { maxLean = Math.max(maxLean, Math.abs(bike.lean)); maxV = Math.max(maxV, bike.v); minV = Math.min(minV, bike.v) }
      expect(bike.crashed).toBe(0)
    }
    console.log(`AUTO ${seed} ${id}: ${(20 / (t / 3600)).toFixed(0)} km/h average, ${(minV * 3.6).toFixed(0)}-${(maxV * 3.6).toFixed(0)}, worst drift ${worst.toFixed(2)} m, lean ${(maxLean * 57.3).toFixed(0)} deg`)
    expect(bike.s).toBeGreaterThan(19999)
    expect(worst).toBeLessThan(1.4)
    expect(over).toBe(0)
  })

  it.each(BIKE_IDS)('can be ridden on a keyboard at a lively pace: %s', (id) => {
    // Taps left or right with human delay, brakes for hairpins it can see.
    const { world, bike } = setup(2024, 60, 0, id)
    const c = input()
    const q = newRoadPoint()
    const delay: number[] = []
    let crashes = 0, edge = 0, frames = 0
    while (bike.s < 12000 && frames < 200000) {
      frames++
      world.at(bike.s + bike.v * 0.75, q)
      const err = (LANE - bike.d) * 0.05 - bike.psi * 0.9 + (q.k - bike.k) * 7
      delay.push(Math.abs(err) > 0.075 ? Math.sign(err) : 0)
      c.steer = delay.length > 11 ? delay.shift()! : 0
      let limit = 24
      for (let a = 0; a < 120; a += 8) {
        world.at(bike.s + a, q)
        limit = Math.min(limit, Math.sqrt(6 / Math.max(1e-4, Math.abs(q.k)) + 7 * a))
      }
      c.throttle = bike.v < limit ? 1 : 0
      c.brake = bike.v > limit + 1 ? 0.75 : 0
      bike.update(DT, c, world, false, 0.5)
      if (Math.abs(bike.d) >= EDGE - 0.01) edge++
      if (bike.crashed > 0) { crashes++; bike.place(world, bike.s, 6) }
    }
    console.log(`KEYS ${id}: ${((12000 / (frames * DT)) * 3.6).toFixed(0)} km/h average, ${crashes} crashes, ${((edge / frames) * 100).toFixed(2)}% on the edge`)
    expect(bike.s).toBeGreaterThan(11999)
    expect(crashes).toBeLessThanOrEqual(1)
    expect(edge / frames).toBeLessThan(0.02)
  })

  it('accelerates, stops and forgives like a gentle 350', () => {
    const { world, bike } = setup()
    const c = input()
    c.throttle = 1
    let t = 0
    while (bike.v < 60 / 3.6 && t < 30) { bike.update(DT, c, world, true, 0.5); t += DT }
    const v = bike.v
    c.throttle = 0
    c.brake = 1
    const s = bike.s
    let dive = 0, tb = 0
    while (bike.v > 0.05 && tb < 10) { bike.update(DT, c, world, true, 0.5); tb += DT; dive = Math.max(dive, bike.pitch) }
    console.log(`FEEL: 0-60 in ${t.toFixed(1)} s, stops from ${(v * 3.6).toFixed(0)} in ${(bike.s - s).toFixed(0)} m, dive ${(dive * 57.3).toFixed(1)} deg`)
    expect(t).toBeGreaterThan(3)
    expect(t).toBeLessThan(8)
    expect(dive).toBeGreaterThan(0.03)
    expect(bike.v).toBeLessThan(0.1)
  })

  it.each(BIKE_IDS)('leans into the turn, countersteers first, and stays on the road when held hard over: %s', (id) => {
    const { world, bike } = setup(2024, 60, 16, id)
    const c = input()
    c.steer = 1
    c.throttle = 0.4
    bike.update(DT, c, world, false, 0)
    let counter = 0
    for (let i = 0; i < 10; i++) { bike.update(DT, c, world, false, 0); counter = Math.min(counter, bike.barAngle) }
    expect(bike.lean).toBeGreaterThan(0.02)
    expect(counter).toBeLessThan(-0.005)
    for (let i = 0; i < 2400; i++) {
      bike.update(DT, c, world, false, 0)
      expect(Math.abs(bike.d)).toBeLessThanOrEqual(EDGE + 0.2)
      expect(Number.isFinite(bike.x + bike.y + bike.z + bike.lean)).toBe(true)
      if (bike.crashed > 0) bike.place(world, bike.s, 6)
    }
  })

  it.each(BIKE_IDS.flatMap((id) => [20, 40, 60, 80].map((kmh) => [kmh, id] as const)))('answers the bars promptly and settles without weaving at %i km/h on %s', (kmh, id) => {
    const { world } = setup()
    // Dead straight and level, so this measures the bike and not the road's own wiggles.
    world.at = (at, o) => Object.assign(o, { x: 0, y: 0, z: at, th: 0, k: 0, grade: 0, bank: 0 })
    const start = 200
    const bike = new Bike(BIKES[id])
    bike.place(world, start, kmh / 3.6)
    const c = input()
    c.steer = -1
    c.throttle = 0.4
    let t = 0, tLean = 0, peak = 0
    while (bike.d > LANE - 1 && t < 4) {
      bike.update(DT, c, world, false, 0.5)
      t += DT
      if (!tLean && bike.lean < -0.12) tLean = t
      peak = Math.min(peak, bike.lean)
    }
    c.steer = 0
    let weave = 0, settle = 0
    for (let i = 0; i < 180; i++) {
      bike.update(DT, c, world, false, 0.5)
      weave = Math.max(weave, bike.psi)
      if (Math.abs(bike.psi) > 0.04) settle = i * DT
    }
    const tap = new Bike(BIKES[id])
    tap.place(world, start, kmh / 3.6)
    for (let i = 0; i < 90; i++) { c.steer = i < 9 ? -1 : 0; tap.update(DT, c, world, false, 0.5) }
    console.log(`STEER ${id} ${kmh}: leaning at ${tLean.toFixed(2)} s, 1 m across at ${t.toFixed(2)} s, peak ${(peak * -57.3).toFixed(0)} deg, settles ${settle.toFixed(2)} s, swings back ${(weave * 57.3).toFixed(1)} deg, then d=${bike.d.toFixed(2)}; a tap moves ${(LANE - tap.d).toFixed(2)} m`)
    expect(t).toBeLessThan(1.6)
    expect(settle).toBeLessThan(1.6)
    // Even after a full second of full lock, no further than the other lane.
    expect(bike.d).toBeGreaterThan(-LANE)
    expect(weave).toBeLessThan(0.035)
  })

  it.each(BIKE_IDS)('never steers itself with cornering help off: %s', (id) => {
    // Through real bends with hands off the bars: the bike must hold its compass heading until it meets the edge.
    const { world } = setup(2024, 60, 0, id)
    const c = { ...input(), throttle: 0.3 }
    let rides = 0
    for (let s = 300; s < 12000; s += 170) {
      const bike = new Bike(BIKES[id])
      bike.place(world, s, 14)
      for (let i = 0; i < 20; i++) bike.update(DT, c, world, false, 0)
      // Whatever lean it started the bend with has gone by now.
      for (let i = 0; i < 40; i++) bike.update(DT, c, world, false, 0)
      const heading = bike.yaw
      let hit = bike.scrape > 0
      for (let i = 0; i < 60 && !hit; i++) {
        bike.update(DT, c, world, false, 0)
        hit = bike.scrape > 0 || bike.crashed > 0
        if (!hit) expect(Math.abs(bike.lean)).toBeLessThan(0.03)
      }
      if (hit) continue
      rides++
      expect(Math.abs(Math.atan2(Math.sin(bike.yaw - heading), Math.cos(bike.yaw - heading)))).toBeLessThan(0.02)
    }
    expect(rides).toBeGreaterThan(8)
  })

  it('gives nearly the same ride at 30 and 144 fps', () => {
    const run = (dt: number) => {
      const { world, bike } = setup()
      const c = input()
      for (let t = 0; t < 60; t += dt) { bike.autopilot(world, c); bike.update(dt, c, world, true, 0.5) }
      return bike.s
    }
    expect(Math.abs(run(1 / 30) - run(1 / 144))).toBeLessThan(12)
  })

  // Dead straight and level, so these compare the bikes and not the bends.
  const flat = (broken = 0) => {
    const world = new World(1)
    world.at = (at, o) => Object.assign(o, { x: 0, y: 0, z: at, th: 0, k: 0, grade: 0, bank: 0 })
    world.broken = () => broken
    return world
  }
  const measure = (id: BikeId) => {
    const c = input()
    const sprint = (broken: number) => {
      const world = flat(broken)
      const b = new Bike(BIKES[id])
      b.place(world, 200)
      Object.assign(c, { throttle: 1, steer: 0 })
      let to60 = 0
      for (let i = 0; i < 60 * 40; i++) {
        b.update(DT, c, world, true, 0.5)
        if (!to60 && b.speedKmh >= 60) to60 = i * DT
      }
      return { to60, top: b.speedKmh, rattle: b.rattle }
    }
    const world = flat()
    const b = new Bike(BIKES[id])
    b.place(world, 200, 50 / 3.6)
    Object.assign(c, { throttle: 0.3, steer: -1 })
    let across = 0
    while (b.d > LANE - 1) { b.update(DT, c, world, false, 0.5); across += DT }
    return { smooth: sprint(0), rough: sprint(1), across }
  }
  const all = Object.fromEntries(BIKE_IDS.map((id) => [id, measure(id)])) as Record<BikeId, ReturnType<typeof measure>>
  const best = (f: (id: BikeId) => number) => BIKE_IDS.reduce((a, b) => (f(b) < f(a) ? b : a))

  it('gives each bike the character it is sold on', () => {
    for (const id of BIKE_IDS) {
      const m = all[id]
      console.log(`CHARACTER ${id}: 0-60 ${m.smooth.to60.toFixed(1)} s, top ${m.smooth.top.toFixed(0)}, on broken road ${m.rough.top.toFixed(0)} km/h rattling ${m.rough.rattle.toFixed(2)}, across the lane in ${m.across.toFixed(2)} s, bars ${STATS.map(([n, f]) => `${n} ${f(BIKES[id]).toFixed(2)}`).join(', ')}`)
      expect(m.smooth.top).toBeGreaterThan(95)
      expect(m.smooth.top).toBeLessThan(170)
      expect(m.rough.top).toBeGreaterThan(45)
    }
    // Speed 400: quickest and sharpest. Jawa: next most nimble. Classic: slow and heavy.
    expect(best((id) => all[id].smooth.to60)).toBe('speed400')
    expect(best((id) => all[id].across)).toBe('speed400')
    expect(BIKE_IDS.filter((id) => all[id].across < all.jawa42.across)).toEqual(['speed400'])
    expect(best((id) => -all[id].smooth.to60)).toBe('classic350')
    // Himalayan: best where the road is worst, both faster and calmer.
    expect(best((id) => -all[id].rough.top)).toBe('himalayan450')
    expect(best((id) => all[id].rough.rattle)).toBe('himalayan450')
    expect(best((id) => -BIKES[id].ease)).toBe('cb350')
  })

  it('needs the least steering in a bend on the CB350', () => {
    // Hands off through a steady bend: how far does each one drift wide?
    const drift = (id: BikeId) => {
      const world = flat()
      world.at = (at, o) => Object.assign(o, { x: 0, y: 0, z: at, th: at / 60, k: 1 / 60, grade: 0, bank: 0 })
      const b = new Bike(BIKES[id])
      b.place(world, 200, 12)
      const c = { ...input(), throttle: 0.3 }
      for (let i = 0; i < 150; i++) b.update(DT, c, world, false, 0.5)
      return Math.abs(b.d - LANE)
    }
    const d = Object.fromEntries(BIKE_IDS.map((id) => [id, drift(id)]))
    console.log('DRIFT', Object.entries(d).map(([k, v]) => `${k} ${v.toFixed(2)} m`).join(', '))
    expect(best((id) => d[id])).toBe('cb350')
  })

  it('finds broken road now and then, never near the start', () => {
    for (const seed of [2024, 7, 42]) {
      const { world } = setup(seed)
      let bad = 0
      for (let s = 0; s < 26000; s += 10) if (world.broken(s) > 0.5) bad++
      console.log(`BROKEN ${seed}: ${((bad / 2600) * 100).toFixed(0)}% of 26 km`)
      expect(bad / 2600).toBeGreaterThan(0.05)
      expect(bad / 2600).toBeLessThan(0.3)
      for (let s = 0; s < 500; s += 10) expect(world.broken(s)).toBe(0)
    }
  })
})
