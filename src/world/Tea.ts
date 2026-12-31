import * as THREE from 'three'
import type { Kit } from '../render/assets.ts'
import { teaMaterial } from '../render/foliage.ts'
import { TEA_STRIDE, TILE_SIZE } from './tileBuilder.ts'
import type { TileManager } from './TileManager.ts'
import type { World } from './World.ts'

const CAP = 14000

/** Every tea bush near the camera, in one draw. Beyond them the ground shader carries the same rows on. */
export class Tea {
  readonly group = new THREE.Group()
  /** Metres to the farthest bush. 0 plants none. */
  reach = 70
  private far = { value: 70 }
  private material = teaMaterial(this.far)
  private mesh: THREE.Mesh<THREE.InstancedBufferGeometry> | null = null
  private tiles = new Map<string, { ix: number; iz: number; d: Float32Array | null }>()
  private spot = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4)
  private kind = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 2), 2)
  private key = ''
  private fresh = false

  constructor(private world: World, private manager: TileManager) {
    this.spot.setUsage(THREE.DynamicDrawUsage)
    this.kind.setUsage(THREE.DynamicDrawUsage)
  }

  set smooth(on: boolean) {
    this.material.alphaToCoverage = on
    this.material.needsUpdate = true
  }

  adopt(kit: Kit) {
    const bush = kit.geo.tea
    if (this.mesh || !bush) return
    const g = new THREE.InstancedBufferGeometry()
    g.index = bush.index
    for (const k of ['position', 'normal', 'uv', 'color']) g.setAttribute(k, bush.attributes[k])
    g.setAttribute('spot', this.spot)
    g.setAttribute('kind', this.kind)
    g.instanceCount = 0
    this.mesh = new THREE.Mesh(g, this.material)
    this.mesh.frustumCulled = false
    this.mesh.receiveShadow = true
    this.mesh.visible = false
    this.group.add(this.mesh)
  }

  update(cx: number, cz: number, yaw: number, ox: number, oz: number) {
    const { mesh, reach } = this
    if (!mesh) return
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
    return this.mesh?.geometry.instanceCount ?? 0
  }

  dispose() {
    this.mesh?.geometry.dispose()
    this.material.dispose()
  }
}
