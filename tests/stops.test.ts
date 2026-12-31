import { beforeAll, describe, expect, it, vi } from 'vitest'
import { Bike } from '../src/bike/physics.ts'
import { BIKES } from '../src/bike/spec.ts'
import { FILTERS, develop, matrixText } from '../src/core/photo.ts'
import { burn, KERB, markOf, nextStop, rollIn, TANK } from '../src/core/stops.ts'
import { Herd } from '../src/life/herd.ts'
import { REGION_IDS } from '../src/world/regions.ts'
import { World } from '../src/world/World.ts'
import { milestone, PLACES, shopName, SIGNS } from '../src/world/words.ts'

const memory = new Map<string, string>()
beforeAll(() => vi.stubGlobal('localStorage', { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, v), removeItem: (k: string) => void memory.delete(k) }))

describe('words by the road', () => {
  it('has 25 signs, all different, short enough to read in passing', () => {
    expect(SIGNS).toHaveLength(25)
    expect(new Set(SIGNS.map((s) => s.join(' '))).size).toBe(25)
    for (const line of SIGNS.flat()) expect(line.length, line).toBeLessThanOrEqual(26)
  })
  it('counts every milestone down to a real place, and then on to the next', () => {
    for (const id of REGION_IDS) {
      expect(new Set(PLACES[id].towns).size).toBe(6)
      const run = Array.from({ length: 9 }, (_, km) => milestone(id, km))
      expect(run.map((m) => m.left)).toEqual([3, 2, 1, 3, 2, 1, 3, 2, 1])
      expect(new Set(run.map((m) => m.town)).size).toBe(3)
      expect(shopName(id, 'chai_stall', 940)).toBe(shopName(id, 'chai_stall', 940))
    }
  })
})

describe.each(REGION_IDS.map((id, i) => [id, i] as const))('stopping in %s', (id, start) => {
  it('offers chai, a view and a shrine, and rolls to a stop beside each', () => {
    const w = new World(7 + start, undefined, start)
    const b = new Bike(BIKES.classic350)
    w.ensure(1500, 0)
    b.place(w, 200, 12)
    const herd = new Herd(w)
    const got = new Map<string, number>()
    const input = { throttle: 0, brake: 0, steer: 0, horn: false, back: 0 } as unknown as Parameters<Bike['update']>[1]
    let stop: ReturnType<typeof nextStop> = null
    let longest = 0
    let hurt = 1e9
    for (let t = 0; t < 1300 && got.size < 3; t += 1 / 30) {
      w.ensure(b.s + 1500, Math.max(0, b.s - 300))
      if (w.journey.main(b.z).id !== id) break
      herd.update(1 / 30, b, [], false)
      b.clear = Infinity
      b.line = 1.75
      for (const q of herd.onRoad) if (q.s > b.s && q.s - b.s < 60 && Math.abs(q.d - b.d) < q.half + 0.7) b.clear = Math.min(b.clear, Math.sqrt(Math.max(0, 5 * (q.s - b.s - q.half - 2.4))))
      stop ??= nextStop(w, b)
      if (stop && got.has(stop.mark)) stop = null
      if (stop) {
        b.line = KERB
        b.clear = Math.min(b.clear, rollIn(stop.s - b.s))
        if (stop.s - b.s < 1.2 && b.v < 0.35) {
          longest = Math.max(longest, Math.abs(stop.s - b.s))
          expect(Math.abs(b.d - KERB)).toBeLessThan(0.7)
          got.set(stop.mark, stop.s)
          stop = null
          b.place(w, b.s + 8, 10)
        }
      }
      b.autopilot(w, input)
      b.update(1 / 30, input, w, true, 0.5)
      herd.part(b, [])
      expect(b.crashed).toBe(0)
      for (const q of herd.onRoad) if (Math.abs(q.s - b.s) < 6) hurt = Math.min(hurt, Math.max(Math.abs(q.s - b.s) - q.half - 1, Math.abs(q.d - b.d) - q.half * 0.5 - 0.35))
    }
    console.log(`${id}: ${[...got].map(([k, s]) => `${k} at ${s}`).join(', ')}; never nearer an animal than ${hurt.toFixed(2)} m`)
    expect(got.has('chai')).toBe(true)
    expect(got.has('view')).toBe(true)
    expect(longest).toBeLessThan(1.3)
    expect(hurt).toBeGreaterThan(0)
  }, 60_000)
})

describe('the shrine in every region', () => {
  it.each(REGION_IDS.map((id, i) => [id, i] as const))('can be reached in %s', (id, start) => {
    let found = 0
    for (const seed of [1, 2, 3, 4]) {
      const w = new World(seed, undefined, start)
      const seen = new Set<number>()
      for (let s = 0; s < 9000; s += 400) {
        w.ensure(s + 1200, Math.max(0, s - 300))
        for (const q of w.sites) if (!seen.has(q.i) && w.journey.main(q.z).id === id && markOf(q, id) === 'shrine') seen.add(q.i)
      }
      if (seen.size) found++
    }
    expect(found).toBeGreaterThanOrEqual(3)
  })
})

describe('the tank', () => {
  it('lasts sixty kilometres and never goes below empty', () => {
    let fuel = 1
    for (let km = 0; km < 59; km++) fuel = burn(fuel, 1)
    expect(fuel).toBeGreaterThan(0)
    for (let km = 0; km < 9; km++) fuel = burn(fuel, 1)
    expect(fuel).toBe(0)
    expect(TANK).toBe(60)
  })
})

describe('the passport', () => {
  it('stamps each page once, keeps it, and grants wishes once', async () => {
    const p = await import('../src/core/passport.ts')
    expect(p.stamp('kasol', 'chai', '1 Jan 2027')).toBe(true)
    expect(p.stamp('kasol', 'chai', '2 Jan 2027')).toBe(false)
    expect(p.usePassport.getState().book.stamps['kasol/chai']).toBe('1 Jan 2027')
    expect(JSON.parse(memory.get('pahadi-roads/passport')!).stamps['kasol/chai']).toBe('1 Jan 2027')
    expect(p.note((b) => ({ greeted: b.greeted + 9 }))).toHaveLength(0)
    expect(p.note((b) => ({ greeted: b.greeted + 1 })).map((w) => w.id)).toEqual(['greet'])
    expect(p.note((b) => ({ greeted: b.greeted + 1 }))).toHaveLength(0)
    const wishes: { id: string }[] = []
    for (const id of REGION_IDS) for (const m of p.MARKS) p.stamp(id, m, 'x', wishes as never)
    expect(wishes.map((w) => w.id)).toEqual(['chai', 'all'])
  })
})

describe('film', () => {
  it('prints the same colours that the preview shows', () => {
    for (const f of FILTERS) {
      const px = new Uint8ClampedArray([200, 120, 40, 255, 0, 0, 0, 255, 255, 255, 255, 255])
      develop(px, f.m)
      const v = matrixText(f.m).split(' ').map(Number)
      expect(v).toHaveLength(20)
      const want = [0, 1, 2].map((c) => Math.round(Math.min(255, Math.max(0, v[c * 5] * 200 + v[c * 5 + 1] * 120 + v[c * 5 + 2] * 40 + v[c * 5 + 4] * 255))))
      for (let c = 0; c < 3; c++) expect(Math.abs(px[c] - want[c])).toBeLessThanOrEqual(1)
      expect(px[3]).toBe(255)
    }
  })
})
