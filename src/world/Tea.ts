import * as THREE from 'three'
import type { Kit } from '../render/assets.ts'
import { teaMaterial } from '../render/foliage.ts'
import { TEA_STRIDE, TILE_SIZE } from './tileBuilder.ts'
import type { TileManager } from './TileManager.ts'
import type { World } from './World.ts'

const CAP = 14000

/**
 * One bush: a dark heart that lets nothing through, and sprays of scanned leaves (the first of `uBough2C`) laid over it,
 * nearly flat across the table where it is plucked and hanging out round the sides. `uv.x` above 1 marks the heart.
 */
function bush(): THREE.BufferGeometry {
  let seed = 11
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
  const pos: number[] = []
  const nor: number[] = []
  const uv: number[] = []
  const col: number[] = []
  const idx: number[] = []
  const add = (p: THREE.Vector3, n: THREE.Vector3, u: number, v: number, light: number, flush: number) => {
    pos.push(p.x, p.y, p.z)
    nor.push(n.x, n.y, n.z)
    uv.push(u, v)
    col.push(light, light, flush)
    return pos.length / 3 - 1
  }
  const RINGS: [number, number, number][] = [[0.34, -0.1, 0.4], [0.62, 0.24, 0.62], [0.66, 0.54, 0.85], [0.42, 0.655, 1]]
  const AROUND = 8
  const p = new THREE.Vector3()
  const n = new THREE.Vector3()
  const first = RINGS.map(([r, y, light], k) => {
    const at = pos.length / 3
    for (let i = 0; i < AROUND; i++) {
      const a = ((i + k * 0.5) / AROUND) * Math.PI * 2
      add(p.set(Math.cos(a) * r, y, Math.sin(a) * r), n.set(Math.cos(a), k * 0.45, Math.sin(a)).normalize(), 2, 0, light, 0)
    }
    return at
  })
  for (let k = 0; k < RINGS.length - 1; k++) for (let i = 0; i < AROUND; i++) {
    const [a, b, c, d] = [first[k] + i, first[k] + ((i + 1) % AROUND), first[k + 1] + i, first[k + 1] + ((i + 1) % AROUND)]
    idx.push(a, c, b, b, c, d)
  }
  const top = add(p.set(0, 0.67, 0), n.set(0, 1, 0), 2, 0, 1, 0)
  for (let i = 0; i < AROUND; i++) idx.push(first[3] + i, top, first[3] + ((i + 1) % AROUND))
  const along = new THREE.Vector3()
  const across = new THREE.Vector3()
  const out = new THREE.Vector3()
  const spray = (x: number, y: number, z: number, long: number, wide: number, light: number, flush: number) => {
    const c = Math.floor(rnd() * 24)
    const u0 = (c % 4) * 0.25
    const v0 = 0.25 + Math.floor(c / 4) * 0.125
    const at = pos.length / 3
    for (const [j, g] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      p.set(x, y, z).addScaledVector(along, (j - 0.5) * long).addScaledVector(across, (g - 0.5) * wide)
      n.copy(out).multiplyScalar(0.8).add(new THREE.Vector3(p.x * 0.5, 0.75, p.z * 0.5)).normalize()
      add(p, n, u0 + 0.004 + j * 0.242, v0 + 0.004 + g * 0.117, light, flush)
    }
    idx.push(at, at + 1, at + 2, at, at + 2, at + 3)
  }
  for (let i = 0; i < 30; i++) {
    const r = Math.sqrt((i + 0.5) / 30) * 0.66
    const a = i * 2.39996
    // Every shoot leans its own way, or the table would vanish when seen from the road.
    out.set((rnd() - 0.5) * 1.3 + Math.cos(a) * r * 0.5, 1, (rnd() - 0.5) * 1.3 + Math.sin(a) * r * 0.5).normalize()
    along.set(rnd() - 0.5, 0, rnd() - 0.5).cross(out).normalize()
    across.crossVectors(out, along)
    spray(Math.cos(a) * r, 0.70 - r * r * 0.12 + rnd() * 0.05, Math.sin(a) * r, 0.52, 0.27, 0.85 + rnd() * 0.3, 0.55 + rnd() * 0.45)
  }
  for (let i = 0; i < 27; i++) {
    const a = (i + rnd() * 0.5) * 2.39996
    const y = 0.1 + (i / 27) * 0.5
    out.set(Math.cos(a), 0.35 + rnd() * 0.5, Math.sin(a)).normalize()
    along.set(-Math.sin(a), (rnd() - 0.5) * 0.9, Math.cos(a)).normalize()
    across.crossVectors(out, along).normalize()
    const r = 0.54 + y * 0.24
    spray(Math.cos(a) * r, y, Math.sin(a) * r, 0.5, 0.27, 0.62 + y * 0.6, rnd() * 0.45)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  return g
}

/** Every tea bush near the camera, in one draw. Beyond them the ground shader carries the same rows on. */
export class Tea {
  readonly group = new THREE.Group()
  /** Metres to the farthest bush. 0 plants none. */
  reach = 70
  private far = { value: 70 }
  private material = teaMaterial(this.far)
  private mesh: THREE.Mesh<THREE.InstancedBufferGeometry>
  private ready = false
  private tiles = new Map<string, { ix: number; iz: number; d: Float32Array | null }>()
  private spot = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4)
  private kind = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 2), 2)
  private key = ''
  private fresh = false

  constructor(private world: World, private manager: TileManager) {
    this.spot.setUsage(THREE.DynamicDrawUsage)
    this.kind.setUsage(THREE.DynamicDrawUsage)
    // In the scene from the start, so that its shader is prepared behind the loading screen.
    const one = bush()
    const g = new THREE.InstancedBufferGeometry()
    g.index = one.index
    for (const k of ['position', 'normal', 'uv', 'color']) g.setAttribute(k, one.attributes[k])
    g.setAttribute('spot', this.spot)
    g.setAttribute('kind', this.kind)
    g.instanceCount = 0
    this.mesh = new THREE.Mesh(g, this.material)
    this.mesh.frustumCulled = false
    this.mesh.receiveShadow = true
    this.mesh.visible = false
    this.group.add(this.mesh)
  }

  set smooth(on: boolean) {
    this.material.alphaToCoverage = on
    this.material.needsUpdate = true
  }

  /** Tea waits for the leaves its bushes are made of. */
  adopt(kit: Kit) {
    this.ready ||= !!kit.geo.oak_LOD0
  }

  update(cx: number, cz: number, yaw: number, ox: number, oz: number) {
    const { mesh, reach } = this
    if (!this.ready) return
    if (reach === 0 || this.world.journey.mix(cz + 60, (r) => r.cover.tea) < 0.05) {
      mesh.visible = false
      return
    }
    this.far.value = reach
    const x0 = Math.floor((cx - reach) / TILE_SIZE)
    const x1 = Math.floor((cx + reach) / TILE_SIZE)
    const z0 = Math.floor((cz - reach) / TILE_SIZE)
    const z1 = Math.floor((cz + reach) / TILE_SIZE)
    for (const [k, t] of this.tiles) if (t.ix < x0 - 1 || t.ix > x1 + 1 || t.iz < z0 - 1 || t.iz > z1 + 1) this.tiles.delete(k)
    // One tile further on is asked for as well, so that its bushes are there before the rider is.
    for (let ix = x0; ix <= x1; ix++) {
      for (let iz = z0; iz <= z1 + 1; iz++) {
        const k = `${ix}:${iz}`
        if (this.tiles.has(k)) continue
        const t = { ix, iz, d: null as Float32Array | null }
        this.tiles.set(k, t)
        this.manager.tea(ix, iz, (d) => {
          t.d = d
          this.fresh = true
        })
      }
    }
    const key = `${Math.round(cx / 6)}:${Math.round(cz / 6)}:${Math.round(yaw * 4)}:${ox}:${oz}:${reach}`
    if (key === this.key && !this.fresh) return
    this.key = key
    this.fresh = false
    const a = this.spot.array as Float32Array
    const b = this.kind.array as Float32Array
    const fx = Math.sin(yaw)
    const fz = Math.cos(yaw)
    const most = (reach + 7) ** 2
    let o = 0
    for (const { ix, iz, d } of this.tiles.values()) {
      if (!d) continue
      const bx = ix * TILE_SIZE
      const bz = iz * TILE_SIZE
      for (let i = 0; i < d.length && o < CAP; i += TEA_STRIDE) {
        const x = d[i] + bx
        const z = d[i + 2] + bz
        const dx = x - cx
        const dz = z - cz
        const r2 = dx * dx + dz * dz
        if (r2 > most || (r2 > 150 && dx * fx + dz * fz < 0)) continue
        a[o * 4] = x - ox
        a[o * 4 + 1] = d[i + 1]
        a[o * 4 + 2] = z - oz
        a[o * 4 + 3] = d[i + 3]
        b[o * 2] = d[i + 4]
        b[o * 2 + 1] = d[i + 5]
        o++
      }
    }
    mesh.geometry.instanceCount = o
    mesh.visible = o > 0
    for (const [t, n] of [[this.spot, 4], [this.kind, 2]] as const) {
      t.clearUpdateRanges()
      t.addUpdateRange(0, o * n)
      t.needsUpdate = true
    }
  }

  get count() {
    return this.mesh.geometry.instanceCount
  }

  dispose() {
    this.mesh.geometry.dispose()
    this.material.dispose()
  }
}
