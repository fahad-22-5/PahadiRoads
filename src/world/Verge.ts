import * as THREE from 'three'
import type { Kit } from '../render/assets.ts'
import { vergeMaterial } from '../render/foliage.ts'
import { surf } from '../render/surfaces.ts'
import type { TileManager } from './TileManager.ts'
import { VERGE_CHUNK, VERGE_STRIDE } from './vergeBuilder.ts'
import { newRoadPoint, type World } from './World.ts'

const CAP = 30000

/** Every blade, fern and flower beside the road, in one draw. Planted by the worker, gathered here as the rider moves. */
export class Verge {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry>
  /** Metres to the farthest plant. 0 plants nothing. */
  reach = 85
  private far = { value: 85 }
  private material = vergeMaterial(this.far)
  private plots = new Map<number, { ox: number; oz: number; d: Float32Array | null }>()
  private spot = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4)
  private kind = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4)
  private p = newRoadPoint()
  private key = ''
  private fresh = false

  constructor(private world: World, private tiles: TileManager, kit: Kit) {
    const card = kit.geo.tussock
    if (!card) throw new Error('Region models are missing "tussock"')
    const g = new THREE.InstancedBufferGeometry()
    g.index = card.index
    for (const k of ['position', 'normal', 'uv', 'color']) g.setAttribute(k, card.attributes[k])
    this.spot.setUsage(THREE.DynamicDrawUsage)
    this.kind.setUsage(THREE.DynamicDrawUsage)
    g.setAttribute('spot', this.spot)
    g.setAttribute('kind', this.kind)
    g.instanceCount = 0
    this.mesh = new THREE.Mesh(g, this.material)
    this.mesh.frustumCulled = false
    this.mesh.receiveShadow = true
    this.mesh.visible = false
  }

  set smooth(on: boolean) {
    this.material.alphaToCoverage = on
    this.material.needsUpdate = true
  }

  /** `s` is how far along the road the camera is; cx and cz are where it stands. */
  update(s: number, cx: number, cz: number, yaw: number, ox: number, oz: number) {
    if (this.reach === 0) {
      this.mesh.visible = false
      return
    }
    this.far.value = this.reach
    const from = Math.max(0, Math.ceil(this.world.firstS / VERGE_CHUNK), Math.floor((s - 40) / VERGE_CHUNK))
    const to = Math.floor((s + this.reach + 90) / VERGE_CHUNK)
    for (const n of this.plots.keys()) if (n < from - 1 || n > to) this.plots.delete(n)
    for (let n = from; n <= to; n++) {
      if (this.plots.has(n)) continue
      this.world.at((n + 0.5) * VERGE_CHUNK, this.p)
      const plot = { ox: Math.round(this.p.x), oz: Math.round(this.p.z), d: null as Float32Array | null }
      this.plots.set(n, plot)
      this.tiles.verge(n, (d) => {
        plot.d = d
        this.fresh = true
      })
    }
    const key = `${Math.round(cx / 6)}:${Math.round(cz / 6)}:${Math.round(yaw * 4)}:${ox}:${oz}:${this.reach}`
    if (key === this.key && !this.fresh) return
    this.key = key
    this.fresh = false
    const a = this.spot.array as Float32Array
    const b = this.kind.array as Float32Array
    const fx = Math.sin(yaw)
    const fz = Math.cos(yaw)
    const most = this.reach + 7
    let o = 0
    for (const { ox: px, oz: pz, d } of this.plots.values()) {
      if (!d) continue
      for (let i = 0; i < d.length && o < CAP; i += VERGE_STRIDE) {
        const x = d[i] + px
        const z = d[i + 2] + pz
        const dx = x - cx
        const dz = z - cz
        const r2 = dx * dx + dz * dz
        // The second sheet of pictures may still be on its way.
        if (d[i + 5] > 15 && !surf.uVerge2.value) continue
        const own = most * (1 - d[i + 7] * 0.6)
        if (r2 > own * own || (r2 > 200 && dx * fx + dz * fz < 0.3 * Math.sqrt(r2))) continue
        const e = o++ * 4
        a[e] = x - ox
        a[e + 1] = d[i + 1]
        a[e + 2] = z - oz
        a[e + 3] = d[i + 3]
        b[e] = d[i + 4]
        b[e + 1] = d[i + 5]
        b[e + 2] = d[i + 6]
        b[e + 3] = d[i + 7]
      }
    }
    this.mesh.geometry.instanceCount = o
    this.mesh.visible = o > 0
    for (const t of [this.spot, this.kind]) {
      t.clearUpdateRanges()
      t.addUpdateRange(0, o * 4)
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
