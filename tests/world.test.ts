import { describe, expect, it } from 'vitest'
import { SCATTER, STRIDE, TILE_SIZE, TREES, buildScatter } from '../src/world/tileBuilder.ts'
import { CORRIDOR, RIVER_HALF, ROAD_HALF, SHOULDER, STEP, World, newRoadPoint } from '../src/world/World.ts'

const seeds = [1, 7, 42, 2024, 99991]
/** 30 km crosses three regions or so, so between them these see all six. */
const START: Record<number, number> = { 1: 0, 7: 1, 42: 3, 2024: 2, 99991: 4 }

describe.each(seeds)('road, seed %i', (seed) => {
  const w = new World(seed, undefined, START[seed])
  const L = 30000
  w.ensure(L, 0)
  const n = w.xs.length
  const passed = [...new Set(w.zs.map((z) => w.journey.main(z)))]

  it('never overlaps itself', () => {
    let min = 1e9
    let at = 0
    const cells = new Map<string, number[]>()
    for (let i = 0; i < n; i++) {
      const cx = Math.floor(w.xs[i] / 30)
      const cz = Math.floor(w.zs[i] / 30)
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        for (const j of cells.get(`${cx + a},${cz + b}`) ?? []) {
          if (i - j < 28) continue
          const d = Math.hypot(w.xs[i] - w.xs[j], w.zs[i] - w.zs[j])
          if (d < min) { min = d; at = i * STEP }
        }
      }
      const key = `${cx},${cz}`
      if (!cells.has(key)) cells.set(key, [])
      cells.get(key)!.push(i)
    }
    console.log(`seed ${seed}: closest legs ${min.toFixed(1)} m at s=${at}`)
    expect(min).toBeGreaterThan(SHOULDER * 2 + 4)
  })

  it('has hill-road grades, bends and earthworks', () => {
    let maxG = 0, maxK = 0, cut = 0, fill = 0, hair = 0, inHair = false, straight = 0, bend = 0
    let lo = 1e9, hi = -1e9
    for (let i = 0; i < n - 1; i++) {
      maxG = Math.max(maxG, Math.abs(w.gs[i]))
      const k = Math.abs(w.ks[i])
      maxK = Math.max(maxK, k)
      if (k > 0.06) { if (!inHair) hair++; inHair = true } else if (k < 0.03) inHair = false
      if (k < 0.003) straight++
      if (k > 0.012) bend++
      const e = w.ys[i] - w.macro(w.xs[i], w.zs[i])
      cut = Math.min(cut, e)
      fill = Math.max(fill, e)
      const rel = w.ys[i] - w.floor(w.zs[i])
      lo = Math.min(lo, rel); hi = Math.max(hi, rel)
      if (i > 0) expect(Math.abs(w.ks[i] - w.ks[i - 1])).toBeLessThan(0.0195)
    }
    console.log(`seed ${seed}: hairpins ${hair}, bends ${((bend / n) * 100) | 0}%, straight ${((straight / n) * 100) | 0}%, maxR^-1 ${maxK.toFixed(3)}, grade ${maxG.toFixed(3)}, cut ${cut.toFixed(1)}, fill ${fill.toFixed(1)}, above river ${lo.toFixed(0)}..${hi.toFixed(0)}, z ${w.zs[n - 1].toFixed(0)}`)
    expect(maxG).toBeLessThan(0.11)
    expect(maxK).toBeLessThan(1 / (SHOULDER + 6))
    expect(hair).toBeGreaterThan(8)
    // Riverside stretches come down close to the water, but never into it or across it.
    if (passed.some((r) => r.road.river > 0.2)) expect(lo).toBeLessThan(26)
    for (let i = 0; i < n; i++) {
      expect(w.ys[i] - w.waterLevel(w.zs[i])).toBeGreaterThan(4)
      // At least 5 m of bank between the gravel and the water at its widest.
      expect(w.xs[i] - w.centre(w.zs[i])).toBeGreaterThan(RIVER_HALF + SHOULDER + 5)
    }
  })

  it('keeps terrain under the road and joins it at the edge', () => {
    let poke = -1e9
    let gap = 0
    const p = newRoadPoint()
    for (let s = 40; s < 9000; s += 7) {
      w.at(s, p)
      const lx = Math.cos(p.th), lz = -Math.sin(p.th)
      // Bilinear 2 m grid, exactly what the near tiles draw.
      for (const d of [-SHOULDER, -ROAD_HALF, 0, ROAD_HALF, SHOULDER]) {
        const x = p.x + lx * d, z = p.z + lz * d
        const gx = Math.floor(x / 2) * 2, gz = Math.floor(z / 2) * 2
        const fx = (x - gx) / 2, fz = (z - gz) / 2
        const a = w.height(gx, gz), b = w.height(gx + 2, gz), c = w.height(gx, gz + 2), e = w.height(gx + 2, gz + 2)
        const h = (a * (1 - fx) + b * fx) * (1 - fz) + (c * (1 - fx) + e * fx) * fz
        const road = p.y - p.bank * d
        poke = Math.max(poke, h - road)
        gap = Math.max(gap, road - h)
      }
    }
    console.log(`seed ${seed}: terrain clearance ${(-poke).toFixed(2)} m, deepest gap at shoulder ${gap.toFixed(2)} m, corridor ${CORRIDOR}`)
    expect(poke).toBeLessThan(-0.03)
    expect(gap).toBeLessThan(1.3)
  })

  it('resumes a saved ride on solid road', () => {
    // What saveRide() stores: a checkpoint at least 200 m behind the rider.
    const s = 9000
    const c = [...w.checkpoints].reverse().find((k) => k.i <= s / STEP - 100) ?? w.checkpoints[0]
    const back = new World(seed, JSON.parse(JSON.stringify(c)))
    back.ensure(Math.max(s, back.firstS + 60) + 3600, 0)
    const p = back.at(Math.max(s, back.firstS + 60), newRoadPoint())
    expect(back.firstS).toBe(c.i * STEP)
    expect(p.y - back.height(p.x, p.z)).toBeGreaterThan(0.03)
    expect(p.y - back.waterLevel(p.z)).toBeGreaterThan(4)
  })

  it('generates the same road in the worker and on the main thread', () => {
    // Both start from one checkpoint but extend and trim on different schedules.
    const c = w.checkpoints[3]
    const start = c.i * STEP
    const a = new World(seed, c)
    const b = new World(seed, c)
    a.ensure(start + 9000, 0)
    for (let s = start; s <= start + 6000; s += 130) b.ensure(s + 3000, s - 700)
    for (let i = b.base; i < b.base + 3000; i += 50) {
      expect(b.xs[i - b.base]).toBe(a.xs[i - a.base])
      expect(b.ys[i - b.base]).toBe(a.ys[i - a.base])
    }
  })

  it('holds the river between its banks', () => {
    let shallow = 1e9
    let spill = -1e9
    for (let z = 0; z < 9000; z += 9) {
      const y = w.waterLevel(z)
      const c = w.centre(z)
      let deep = -1e9
      for (let u = -8; u <= 8; u += 2) deep = Math.max(deep, y - w.height(c + u, z))
      shallow = Math.min(shallow, deep)
      for (const u of [-RIVER_HALF, RIVER_HALF]) spill = Math.max(spill, y - w.height(c + u, z))
    }
    console.log(`seed ${seed}: channel at least ${shallow.toFixed(2)} m deep, banks ${(-spill).toFixed(2)} m clear`)
    expect(shallow).toBeGreaterThan(0.2)
    expect(spill).toBeLessThan(0)
  })

  it('builds villages on level ground, clear of the road and each other', () => {
    const plots = w.sites.filter((q) => q.kind && q.hw > 0)
    expect(plots.length).toBeGreaterThan(30)
    if (passed.some((r) => r.road.river > 0.2 && r.village.crossing)) expect(w.sites.filter((q) => q.kind && passed.some((r) => r.village.crossing === q.kind)).length).toBeGreaterThan(0)
    let tilt = 0
    let near = 1e9
    let gap = 1e9
    const corners = (q: (typeof plots)[number]) => [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 1], [0, -1]].map(([a, b]) => {
      const c = Math.cos(q.yaw), k = Math.sin(q.yaw)
      return [q.x + c * a * q.hw + k * b * q.hd, q.z - k * a * q.hw + c * b * q.hd] as const
    })
    for (const q of plots) {
      for (const [x, z] of corners(q)) {
        tilt = Math.max(tilt, Math.abs(w.height(x, z) - (q.y - 0.12)))
        // Viewpoints hang on the outer edge, past the parapet; everything else keeps well back.
        near = Math.min(near, w.lastDist + (q.kind === 'viewpoint' ? 2.7 : 0))
      }
      for (const o of plots) {
        if (o === q || Math.abs(o.i - q.i) > 60) continue
        // Corners of one footprint, measured in the other's frame.
        for (const [x, z] of corners(o)) {
          const dx = x - q.x, dz = z - q.z
          const lx = Math.abs(dx * Math.cos(q.yaw) - dz * Math.sin(q.yaw)) - q.hw
          const lz = Math.abs(dx * Math.sin(q.yaw) + dz * Math.cos(q.yaw)) - q.hd
          gap = Math.min(gap, Math.max(lx, lz))
        }
      }
    }
    console.log(`seed ${seed}: ${plots.length} buildings, ground off level by ${tilt.toFixed(2)} m, ${near.toFixed(1)} m from road centre, ${gap.toFixed(1)} m apart`)
    expect(tilt).toBeLessThan(0.5)
    expect(near).toBeGreaterThan(SHOULDER + 3)
    expect(gap).toBeGreaterThan(1)
  })

  it('stands trees and homes on the ground, off the road and out of buildings', () => {
    let worst = -1e9
    let near = 1e9
    let trees = 0
    let homes = 0
    const p = newRoadPoint()
    const seen = new Set<string>()
    for (let s = 200; s < 6000; s += 90) {
      w.at(s, p)
      const ix = Math.floor(p.x / TILE_SIZE), iz = Math.floor(p.z / TILE_SIZE)
      if (seen.has(`${ix},${iz}`)) continue
      seen.add(`${ix},${iz}`)
      const d = buildScatter(w, ix, iz)
      expect(d.length % STRIDE).toBe(0)
      for (let i = 0; i < d.length; i += STRIDE) {
        const kind = SCATTER[d[i + 6]]
        if (d[i + 6] >= TREES && !kind.startsWith('home')) continue
        const h = w.height(ix * TILE_SIZE + d[i], iz * TILE_SIZE + d[i + 2])
        near = Math.min(near, w.lastDist)
        if (d[i + 6] < TREES) {
          trees++
          worst = Math.max(worst, d[i + 1] - h)
          // Except the two figs that a living bridge is grown from.
          const x = ix * TILE_SIZE + d[i], z = iz * TILE_SIZE + d[i + 2]
          if (!w.sites.some((q) => q.kind === 'root_bridge' && Math.abs(Math.hypot(q.x - x, q.z - z) - 33.2) < 0.1)) expect(w.lastPad).toBeGreaterThan(5)
        } else homes++
      }
    }
    console.log(`seed ${seed}: ${trees} trees, ${homes} homes near the road, nearest ${near.toFixed(1)} m, highest base ${worst.toFixed(2)} m`)
    // The cold desert has a few poplars by the river; tea country has shade trees.
    expect(trees).toBeGreaterThan({ spiti: 40, darjeeling: 500, munnar: 500 }[w.journey.region(0).id as string] ?? 1000)
    expect(worst).toBeLessThan(0)
    expect(near).toBeGreaterThan(8)
  })
})
