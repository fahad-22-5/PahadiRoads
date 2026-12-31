import { describe, expect, it } from 'vitest'
import { BLEND, Journey, REGION_IDS, REGIONS, SPAN, paintAt } from '../src/world/regions.ts'
import { TEA_STRIDE, buildTea } from '../src/world/tileBuilder.ts'
import { World, newRoadPoint } from '../src/world/World.ts'

const p = newRoadPoint()

describe('the journey', () => {
  it('visits every region in turn, from wherever it starts, and comes round again', () => {
    REGION_IDS.forEach((_, start) => {
      const j = new Journey(start)
      const seen = REGION_IDS.map((_, n) => j.main((n + 0.5) * SPAN).id)
      expect(seen).toEqual(REGION_IDS.map((_, n) => REGION_IDS[(start + n) % 6]))
      expect(j.main(6.5 * SPAN).id).toBe(seen[0])
    })
  })

  it('never cuts from one region to the next', () => {
    const j = new Journey(0)
    const last: Record<string, number> = {}
    let jump = 0
    for (let z = 0; z < 7 * SPAN; z += 10) {
      const now: Record<string, number> = { altitude: j.mix(z, (r) => r.altitude) / 3000, haze: j.mix(z, (r) => r.air.haze), woods: j.coverAt(z).woods, tea: j.coverAt(z).tea }
      const c = paintAt(j, z)
      c.meadow.forEach((v, i) => { now[`meadow${i}`] = v * 4 })
      for (const k in now) {
        if (k in last) jump = Math.max(jump, Math.abs(now[k] - last[k]))
        last[k] = now[k]
      }
    }
    // Ten metres on, nothing has changed by more than a few hundredths.
    expect(jump).toBeLessThan(0.03)
  })

  it('knows which models to fetch before they come into view', () => {
    const j = new Journey(0)
    expect(j.wanted(2000, 2600).map((r) => r.id)).toEqual(['kasol'])
    expect(j.wanted(SPAN - BLEND / 2 - 2000, 2600).map((r) => r.id)).toContain('spiti')
    expect(j.wanted(SPAN + 300, 2600).map((r) => r.id)).toEqual(expect.arrayContaining(['kasol', 'spiti']))
  })

  it('takes about 8 to 10 km of riding to cross each one', () => {
    const w = new World(2024)
    w.ensure(37000, 0)
    const at = [1, 2, 3].map((n) => w.zs.findIndex((z) => z > n * SPAN) * 2)
    const long = [at[0], at[1] - at[0], at[2] - at[1]]
    console.log(`REGIONS ${long.map((l) => (l / 1000).toFixed(1)).join(', ')} km long`)
    for (const l of long) {
      expect(l).toBeGreaterThan(7000)
      expect(l).toBeLessThan(12500)
    }
  })
})

describe('what each region is known for', () => {
  const worlds = Object.fromEntries(REGION_IDS.map((id, n) => {
    const w = new World(11, undefined, n)
    w.ensure(7000, 0)
    return [id, w]
  }))
  const has = (w: World, kind: string) => w.sites.some((s) => s.kind === kind || s.water === kind)

  it('is there', () => {
    expect(worlds.spiti.xs.some((_, i) => worlds.spiti.drifts(worlds.spiti.zs[i]) > 0.8)).toBe(true)
    expect(has(worlds.spiti, 'ford')).toBe(true)
    expect(has(worlds.spiti, 'gompa')).toBe(true)
    expect(has(worlds.sikkim, 'falls')).toBe(true)
    expect(has(worlds.sikkim, 'monastery')).toBe(true)
    expect(has(worlds.darjeeling, 'station')).toBe(true)
    expect(has(worlds.meghalaya, 'home_khasi')).toBe(true)
    expect(has(worlds.munnar, 'tea_factory')).toBe(true)
  })

  it('grows tea on the slopes of Darjeeling and Munnar, never on the road, and none elsewhere', () => {
    for (const id of REGION_IDS) {
      const w = worlds[id]
      let bushes = 0
      let near = 1e9
      for (let s = 400; s < 3600; s += 400) {
        w.at(s, p)
        const [ix, iz] = [Math.floor(p.x / 128), Math.floor(p.z / 128)]
        const t = buildTea(w, ix, iz)
        bushes += t.length / TEA_STRIDE
        for (let k = 0; k < t.length; k += TEA_STRIDE) {
          w.height(t[k] + ix * 128, t[k + 2] + iz * 128)
          near = Math.min(near, w.lastDist)
        }
      }
      if (REGIONS[id].cover.tea > 0) {
        expect(bushes, id).toBeGreaterThan(4000)
        expect(near, id).toBeGreaterThan(8)
      } else expect(bushes, id).toBe(0)
    }
  })

  it('lays the toy train along the verge, crossing the tar only now and then and never leaping', () => {
    const w = worlds.darjeeling
    let last: number | null = null
    let on = 0
    let across = 0
    let leap = 0
    for (let s = 100; s < 6500; s++) {
      const d = w.track(s)
      if (d !== null) {
        on++
        if (Math.abs(d) < 5) across++
        if (last !== null) leap = Math.max(leap, Math.abs(d - last))
      }
      last = d
    }
    expect(on).toBeGreaterThan(3500)
    expect(across).toBeGreaterThan(20)
    expect(across / on).toBeLessThan(0.15)
    expect(leap).toBeLessThan(0.45)
    for (const id of ['kasol', 'spiti', 'munnar'] as const) expect(worlds[id].track(2000)).toBeNull()
  })
})
