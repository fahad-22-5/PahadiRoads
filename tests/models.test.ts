import { readFileSync, readdirSync, statSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { BIKE_IDS, BIKES } from '../src/bike/spec.ts'
import { ADDONS } from '../src/core/garage.ts'
import { REGIONS } from '../src/world/regions.ts'
import { SCATTER } from '../src/world/tileBuilder.ts'

const DIR = new URL('../public/models/', import.meta.url)

interface Gltf {
  nodes: { name: string; mesh?: number; translation?: number[]; children?: number[] }[]
  meshes: { primitives: { indices: number; attributes: Record<string, number>; extensions?: Record<string, unknown> }[] }[]
  accessors: { count: number; min?: number[]; max?: number[] }[]
}
function read(file: string) {
  const b = readFileSync(new URL(file, DIR))
  const g = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8')) as Gltf
  // Nodes without a mesh only mark a place.
  return Object.fromEntries(g.nodes.filter((n) => n.mesh !== undefined).map((n) => {
    const prims = g.meshes[n.mesh!].primitives
    const box = g.accessors[prims[0].attributes.POSITION]
    return [n.name, { tris: prims.reduce((t, p) => t + g.accessors[p.indices].count / 3, 0), draws: prims.length, prims, at: n.translation ?? [0, 0, 0], min: box.min!, max: box.max! }]
  }))
}

/** The places a bike marks for its rider. */
const marks = (file: string) => {
  const b = readFileSync(new URL(file, DIR))
  const g = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8')) as Gltf
  const seat = g.nodes.find((n) => n.name === 'rider')!.translation!
  // Every mark hangs on the rider's own, so add where that one is.
  return Object.fromEntries(g.nodes.filter((n) => n.mesh === undefined).map((n) => [n.name, n.name === 'rider' ? seat : (n.translation ?? [0, 0, 0]).map((v, i) => v + seat[i])]))
}

describe('exported models', () => {
  it.each(BIKE_IDS)('gives %s every node the rig needs, under budget, with pivots at the axles', (id) => {
    const m = read(`${id}.glb`)
    const rig = ['body', 'front_wheel', 'rear_wheel', 'handlebar_fork', 'headlight', 'taillight', 'needle', 'lever_left', 'lever_right']
    for (const n of rig) {
      expect(m[n], n).toBeDefined()
      expect(m[n].draws).toBe(1)
    }
    expect(rig.reduce((t, n) => t + m[n].tris, 0)).toBeLessThanOrEqual(15000)
    for (const n of ['front_wheel', 'rear_wheel']) {
      // Centred on its own origin, so it spins without wobbling, and it touches the ground.
      expect(m[n].min[1] + m[n].max[1]).toBeCloseTo(0, 2)
      expect(m[n].min[2] + m[n].max[2]).toBeCloseTo(0, 2)
      expect(m[n].max[1]).toBeGreaterThan(0.29)
    }
    const { front_wheel: f, rear_wheel: r, handlebar_fork: k } = m
    expect(Math.abs(r.at[1] + r.min[1])).toBeLessThan(0.01)
    // The front wheel and lamp hang on the fork, so their positions are relative to it.
    expect(Math.abs(k.at[1] + f.at[1] + f.min[1])).toBeLessThan(0.01)
    // The physics uses the same wheelbase and tyre size as the model.
    expect(Math.abs(k.at[2] + f.at[2] - r.at[2] - BIKES[id].wheelbase)).toBeLessThan(0.03)
    expect(Math.abs((f.max[1] + r.max[1]) / 2 - BIKES[id].wheelRadius)).toBeLessThan(0.02)
  })

  it.each(BIKE_IDS)('marks where the rider of %s sits, holds on and rests a foot', (id) => {
    const at = marks(`${id}.glb`)
    for (const n of ['rider', 'at_seat', 'at_roll', 'at_grip', 'at_grip_end', 'at_peg', 'at_knee', 'at_dial', 'at_dial_up']) expect(at[n], n).toBeDefined()
    expect(at.at_grip[0]).toBeGreaterThan(0.2)
    expect(at.at_grip_end[0]).toBeGreaterThan(at.at_grip[0])
    expect(at.at_seat[1]).toBeGreaterThan(0.6)
    expect(at.at_peg[1]).toBeLessThan(0.5)
  })

  it('has one rider for every bike, light enough with both sides counted', () => {
    const m = read('rider.glb')
    const once = ['rider', 'rider_pack', 'rider_roll', 'rider_lap', 'rider_head']
    const twice = ['rider_arm', 'rider_leg', 'rider_boot', 'rider_hand', 'rider_pinch']
    expect(Object.keys(m).sort()).toEqual([...once, ...twice].sort())
    const tris = (names: string[]) => names.reduce((t, n) => t + m[n].tris, 0)
    expect(tris(once) + tris(twice) * 2).toBeLessThan(17500)
  })

  it.each(BIKE_IDS)('has every add-on for %s, ready to merge into the part it is bolted to', (id) => {
    const m = read(`${id}.glb`)
    for (const { node, on } of Object.values(ADDONS)) {
      expect(m[node], node).toBeDefined()
      expect(m[node].tris).toBeLessThan(900)
      // Merging ignores origins, so both must share one.
      expect(m[node].at.map((v) => v.toFixed(4))).toEqual(m[on].at.map((v) => v.toFixed(4)))
      expect(Object.keys(m[node].prims[0].attributes).sort()).toEqual(Object.keys(m[on].prims[0].attributes).sort())
      // Nothing digs into the road.
      expect(m[node].at[1] + m[node].min[1]).toBeGreaterThan(0.15)
    }
  })

  it('keeps the garage light', () => {
    const m = read('garage.glb')
    expect(Object.keys(m).sort()).toEqual(['shed', 'turntable'])
    expect(m.shed.tris + m.turntable.tris).toBeLessThan(24000)
    // The bikes stand on it, so its top is the ground.
    expect(Math.abs(m.turntable.max[1])).toBeLessThan(0.006)
  })

  it('has every model the region places, each lighter level of detail cheaper than the last', () => {
    const all = Object.assign({}, ...['kasol_trees', 'kasol_buildings', 'kasol_props', 'south_trees', 'south_props', 'spiti', 'sikkim', 'darjeeling', 'meghalaya', 'munnar', 'wayside'].map((f) => read(`${f}.glb`))) as ReturnType<typeof read>
    for (const name of SCATTER) {
      if (all[name]) continue
      const lods = [0, 1, 2].map((l) => all[`${name}_LOD${l}`]?.tris).filter((t) => t !== undefined)
      expect(lods.length, name).toBeGreaterThan(1)
      // A palm is so light already that there is little to take away.
      for (let i = 1; i < lods.length; i++) expect(lods[i], name).toBeLessThan(lods[i - 1] * (lods[i - 1] < 250 ? 0.8 : 0.45))
    }
    for (const { village, homes, kits } of Object.values(REGIONS)) {
      for (const kind of [...village.hill, ...village.river, ...homes, village.gate, village.crossing]) if (kind) expect(SCATTER).toContain(kind)
      for (const k of kits) expect(readdirSync(DIR)).toContain(`${k}.glb`)
    }
    // The toy train is pulled along rather than scattered, and counts as traffic.
    const road = read('traffic.glb')
    for (const name of ['truck', 'bus', 'hatch', 'jeep', 'scooter', 'tourer', 'tourer_wave']) expect(road[name].tris, name).toBeLessThan(4000)
    const life = read('life.glb')
    for (const name of ['yak', 'dog', 'goat', 'sheep', 'man', 'shepherd', 'picker', 'monk', 'child', 'chaiwala']) expect(life[name].tris, name).toBeLessThan(1500)
    const way = read('wayside.glb')
    for (const name of ['sign', 'hairpin', 'breaker']) expect(way[name].tris, name).toBeLessThan(400)
    for (const name of ['chai_stall', 'dhaba', 'temple', 'viewpoint']) expect(way[name].tris, name).toBeLessThan(2500)
    for (const name of ['loco', 'coach']) expect(all[name].tris).toBeLessThan(4000)
    expect(all.tea.tris).toBeLessThan(100)
    for (const name of ['parapet', 'boulder_a', 'shrub', 'tussock', 'milestone', 'stone_a', 'fence', 'stone_wall', 'table']) {
      expect(all[name], name).toBeDefined()
      expect(all[name].tris).toBeLessThan(1500)
    }
  })

  it('is Draco-compressed and small', () => {
    let bytes = 0
    let start = 0
    for (const f of readdirSync(DIR)) {
      const { size } = statSync(new URL(f, DIR))
      bytes += size
      if (f.startsWith('kasol') || f === 'classic350.glb' || f === 'rider.glb') start += size
      if (!f.startsWith('kasol')) expect(size, f).toBeLessThan(250_000)
      for (const n of Object.values(read(f))) for (const p of n.prims) expect(p.extensions).toHaveProperty('KHR_draco_mesh_compression')
    }
    // Only one bike and one region load at the start, along with every surface picture.
    const pics = new URL('../public/textures/', import.meta.url)
    const art = readdirSync(pics).reduce((t, f) => t + statSync(new URL(f, pics)).size, 0)
    console.log(`MODELS ${(bytes / 1e6).toFixed(2)} MB in all, ${(start / 1e6).toFixed(2)} MB to start riding, ${(art / 1e6).toFixed(2)} MB of textures`)
    expect(start).toBeLessThan(1_000_000)
    expect(start + art).toBeLessThan(11_000_000)
    expect(bytes).toBeLessThan(3_500_000)
  })
})
