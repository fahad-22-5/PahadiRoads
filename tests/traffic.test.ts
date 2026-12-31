import { describe, expect, it } from 'vitest'
import { Bike } from '../src/bike/physics.ts'
import { BIKES } from '../src/bike/spec.ts'
import type { Controls } from '../src/core/input.ts'
import { HULL, OUTLINE, stand, touching } from '../src/life/hull.ts'
import { Herd } from '../src/life/herd.ts'
import { BUILD, Traffic, type Car, type Make } from '../src/life/traffic.ts'
import { World } from '../src/world/World.ts'

const DT = 1 / 30
const at = { x: 0, z: 0, yaw: 0 }
const hit = { deep: 0, nx: 0, nz: 0 }
type Hand = (t: number, b: Bike, c: Controls) => boolean

/** Rides for a while in company, and keeps account of everything that must never happen. */
function ride(seed: number, region: number, seconds: number, hand: Hand) {
  const world = new World(seed, undefined, region)
  world.ensure(3600, 0)
  const b = new Bike(BIKES.himalayan450)
  b.place(world, 200, 11)
  const traffic = new Traffic(world)
  const herd = new Herd(world)
  const c: Controls = { steer: 0, throttle: 0, brake: 0, horn: false }
  const out = { met: 0, overtook: 0, animals: 0, touched: [] as string[], crossed: [] as string[], wrongSide: 0, wrongTime: 0, cars: 0, stuck: 0, longest: 0, far: 0, harsh: 0, waited: 0 }
  const seen = new Map<object, number>()
  let still = 0
  for (let t = 0; t < seconds; t += DT) {
    if (b.s + 3400 > world.lastS) world.ensure(b.s + 3600, b.s - 700)
    const auto = hand(t, b, c)
    traffic.update(DT, b, herd.onRoad, c.horn, () => Infinity)
    herd.update(DT, b, traffic.cars, c.horn)
    const g = traffic.guide(DT, b, herd.onRoad, auto)
    b.clear = g.clear
    b.line = g.line
    if (auto) b.autopilot(world, c)
    const was = b.v
    b.update(DT, c, world, auto, 0.5)
    if (b.crashed > 0.75) b.place(world, b.s, 6)
    out.harsh = Math.max(out.harsh, (was - b.v) / DT)
    herd.part(b, traffic.cars)
    traffic.part(b)
    if (still > 14.9 && still < 14.95 && !out.stuck++ && auto) console.log('STUCK', t.toFixed(1), JSON.stringify({ d: b.d, clear: b.clear, line: b.line }), JSON.stringify([...traffic.cars, ...herd.onRoad].filter((o) => Math.abs(o.s - b.s) < 40).map((o) => ['make' in o ? o.make + o.dir : o.kin, +(o.s - b.s).toFixed(1), +o.d.toFixed(2), +o.v.toFixed(2), 'held' in o ? o.held : [o.home, o.flee, o.calm, o.flock]])))
    still = b.v < 0.3 ? still + DT : 0
    out.longest = Math.max(out.longest, still)
    if (process.env.AT && Math.abs(t - Number(process.env.AT)) < 2.2 && Math.round(t / DT) % 8 === 0) console.log('AT', t.toFixed(2), `d ${b.d.toFixed(2)} v ${b.v.toFixed(1)} clear ${b.clear.toFixed(1)} line ${b.line.toFixed(2)}`, [...traffic.cars, ...herd.onRoad].filter((o) => Math.abs(o.s - b.s) < 30).map((o) => `${'make' in o ? o.make + o.dir + ' held' + o.held.toFixed(0) + (o.round ? 'R' : '') : o.kin} ${(o.s - b.s).toFixed(1)},${o.d.toFixed(2)} v${o.v.toFixed(1)}`).join(' | '))
    for (const o of [...traffic.cars, ...herd.onRoad]) {
      // Vehicles are measured by their bodywork as it really stands, not by a box.
      const gap = 'make' in o ? (Math.abs(o.s - b.s) < 8 ? -touching(b, o.make, stand(world, o, at), hit).deep : 9) : Math.max(Math.abs(o.s - b.s) - o.half - 0.95, Math.abs(o.d - b.d) - o.wide - 0.32)
      if (gap < -0.02) out.touched.push(`${'make' in o ? o.make : o.kin} at ${t.toFixed(1)}s by ${gap.toFixed(2)}`)
      const side = Math.sign(o.s - b.s)
      const had = seen.get(o)
      if (had !== undefined && had !== side && 'make' in o) {
        if (o.dir < 0) out.met++
        else if (side < 0) out.overtook++
      }
      if (had !== undefined && had !== side && 'kin' in o) out.animals++
      seen.set(o, side)
    }
    for (const o of traffic.cars) {
      out.cars++
      if (o.d * o.dir < 0) out.wrongSide++
      for (const q of traffic.cars) if (q !== o && Math.max(Math.abs(o.s - q.s) - o.half - q.half, Math.abs(o.d - q.d) - o.wide - q.wide) < -0.02) out.crossed.push(`${o.make}${o.dir} ${o.d.toFixed(1)} v${o.pace.toFixed(1)} ${q.make}${q.dir} ${q.d.toFixed(1)} v${q.pace.toFixed(1)} ds ${(o.s - q.s).toFixed(1)} at ${t.toFixed(1)}`)
      for (const q of herd.onRoad) if (Math.max(Math.abs(o.s - q.s) - o.half - q.half, Math.abs(o.d - q.d) - o.wide - q.wide) < -0.05) out.crossed.push(`${o.make}${o.dir} ${o.d.toFixed(1)} v${o.pace.toFixed(1)} ${q.kin} ${q.d.toFixed(1)} w${q.wide.toFixed(1)} h${q.half.toFixed(1)} v${q.v.toFixed(1)} home ${q.home.toFixed(1)} flee ${q.flee} ds ${(o.s - q.s).toFixed(1)} at ${t.toFixed(1)}`)
    }
  }
  out.far = b.s - 200
  out.waited = herd.waited
  return out
}
const steady: Hand = () => true
const tell = (name: string, o: ReturnType<typeof ride>) => console.log(`${name}: ${(o.far / 1000).toFixed(1)} km, met ${o.met}, overtook ${o.overtook}, passed ${o.animals} animals, ${((o.wrongSide / Math.max(1, o.cars)) * 100).toFixed(1)}% of vehicle time on the wrong side, longest halt ${o.longest.toFixed(1)} s, touched ${o.touched.length} ${o.touched.slice(0, 3)}, vehicles into each other or animals ${o.crossed.length} ${o.crossed.slice(0, 3)}`)

describe('company on the road', () => {
  for (const [name, seed, region] of [['Parvati', 7, 0], ['Spiti', 42, 1], ['Sikkim', 5, 2], ['Darjeeling', 11, 3], ['Meghalaya', 99, 4], ['Munnar', 2024, 5]] as const) {
    it(`auto-ride gets along with everyone in ${name}`, () => {
      const o = ride(seed, region, 300, steady)
      tell(name, o)
      expect(o.touched).toEqual([])
      expect(o.crossed).toEqual([])
      expect(o.met).toBeGreaterThan(4)
      expect(o.wrongSide / o.cars).toBeLessThan(0.14)
      expect(o.longest).toBeLessThan(15)
      expect(o.far).toBeGreaterThan(2400)
    }, 60000)
  }

  it('never hits a rider who weaves all over the road at full throttle', () => {
    for (const seed of [3, 17]) {
      const o = ride(seed, seed % 6, 240, (t, _b, c) => {
        c.throttle = 1
        c.brake = 0
        c.horn = Math.sin(t * 0.7) > 0.9
        c.steer = Math.sin(t * 0.9) * 0.8 + Math.sin(t * 0.37) * 0.5
        return false
      })
      tell(`weaving ${seed}`, o)
      expect(o.touched).toEqual([])
    }
  }, 60000)

  it('flows round a rider parked in the lane', () => {
    const o = ride(8, 0, 240, (_t, _b, c) => {
      c.throttle = c.steer = 0
      c.brake = 1
      return false
    })
    tell('parked', o)
    expect(o.touched).toEqual([])
    expect(o.crossed.length).toBeLessThan(5)
    expect(o.met).toBeGreaterThan(5)
  }, 60000)

  it('meets a rider on the wrong side by pulling over and stopping short', () => {
    const o = ride(21, 5, 240, (_t, b, c) => {
      c.throttle = b.v < 11 ? 1 : 0.1
      c.brake = 0
      c.steer = Math.max(-1, Math.min(1, (-1.7 - b.d) * 0.4 - b.psi * 2.5))
      return false
    })
    tell('wrong side', o)
    expect(o.touched).toEqual([])
  }, 60000)

  /** A jam on a straight road: everybody stopped in both lanes, and a rider who can see the gap. */
  const jam = (lanes: [Make, number, number][], bars: (b: Bike, t: number) => number, seconds = 40, v = 0) => {
    const world = new World(1)
    world.at = (s, o) => Object.assign(o, { x: 0, y: 0, z: s, th: 0, k: 0, grade: 0, bank: 0 })
    world.broken = () => 0
    world.bumps = []
    const b = new Bike(BIKES.classic350)
    b.place(world, 200, v)
    const traffic = new Traffic(world)
    traffic.cars.length = 0
    for (const [make, ds, d] of lanes) traffic.cars.push({ ...blank(), make, s: 200 + ds, d, dir: d > 0 ? 1 : -1, half: BUILD[make].half, wide: BUILD[make].wide })
    const spots = traffic.cars.map((c) => c.d)
    let deepest = 0
    let past = 0
    for (let t = 0; t < seconds; t += DT) {
      const { clear } = traffic.guide(DT, b, [], false)
      b.clear = clear
      b.update(DT, { steer: bars(b, t), throttle: 0.6, brake: 0, horn: false }, world, false, 0)
      traffic.part(b)
      for (const c of traffic.cars) deepest = Math.max(deepest, touching(b, c.make, stand(world, c, at), hit).deep)
      if (process.env.WALK && Math.round(t / DT) % 15 === 0 && t < 9) console.log(t.toFixed(1), `s ${(b.s - 200).toFixed(2)} d ${b.d.toFixed(2)} psi ${b.psi.toFixed(2)} v ${b.v.toFixed(2)} clear ${b.clear.toFixed(2)} thr ${b.throttle.toFixed(2)}`)
      if (!past && b.s > 200 + 45) past = t
    }
    const shoved = Math.max(...traffic.cars.map((c, i) => Math.abs(c.d - spots[i])))
    return { past, deepest, shoved, b }
  }
  const blank = (): Car => ({ ...new Traffic(new World(1)).cars[0], v: 0, pace: 0, side: 0, held: 0 })
  const toward = (d: number) => (b: Bike) => Math.max(-1, Math.min(1, (d - b.d) * 0.5 - b.psi * 2.2))

  it('lets the rider through any gap that is really there', () => {
    // Between a bus and a truck standing side by side: 1.1 m, where the bars need 0.64.
    const wide = jam([['bus', 14, 1.76], ['truck', 14, -1.75], ['jeep', 30, 1.76], ['hatch', 32, -1.6]], toward(0))
    // 0.75 m, with paint to spare on neither side.
    const tight = jam([['bus', 14, 1.58], ['truck', 14, -1.58]], toward(0))
    // Down the edge of the road past a truck standing in the lane.
    const edge = jam([['truck', 14, 1.9]], toward(3.7))
    // No gap at all: it stops, and does not go through.
    const none = jam([['bus', 14, 1.4], ['truck', 14, -1.2]], toward(0))
    console.log(`FILTER: between bus and truck in ${wide.past.toFixed(1)} s, tight in ${tight.past.toFixed(1)} s, by the edge in ${edge.past.toFixed(1)} s, shut ${none.past}`)
    for (const o of [wide, tight, edge]) {
      expect(o.past).toBeGreaterThan(0)
      expect(o.past).toBeLessThan(18)
      expect(o.deepest).toBeLessThan(0.03)
      expect(o.shoved).toBeLessThan(0.05)
      expect(o.b.crashed).toBe(0)
    }
    expect(none.past).toBe(0)
    expect(none.b.s).toBeLessThan(200 + 14 - HULL.truck.half)
  })

  it('never holds a rider who is nose to tail with something: a turn of the bars walks the bike round it', () => {
    for (const make of ['truck', 'bus', 'hatch', 'jeep', 'scooter', 'tourer'] as const) {
      const o = jam([[make, HULL[make].half + HULL[make].mid + OUTLINE[0][0] + 0.2, 1.76]], toward(-0.9), 25)
      console.log(`WALK ROUND ${make}: ${o.past.toFixed(1)} s`)
      expect(o.past).toBeGreaterThan(0)
      expect(o.past).toBeLessThan(15)
      expect(o.deepest).toBeLessThan(0.03)
    }
  })

  it('glances off a side instead of stopping dead', () => {
    const o = jam([['bus', 14, 1.76]], (b) => (b.s > 210 && b.s < 214 ? 0.35 : toward(0)(b)), 6, 9)
    console.log(`GLANCE: leaves at ${o.b.speedKmh.toFixed(0)} km/h`)
    expect(o.b.speedKmh).toBeGreaterThan(18)
    expect(o.b.crashed).toBe(0)
    expect(o.deepest).toBeLessThan(0.03)
  })
})
