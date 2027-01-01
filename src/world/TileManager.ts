import * as THREE from 'three'
import { groundMaterial } from '../render/ground.ts'
import { MAX_LEVEL, TILE_SIZE, type TileData } from './tileBuilder.ts'
import { TileBatch, type Slot } from './TileBatch.ts'
import type { WorkerRequest } from './terrain.worker.ts'
// Inline, so that it arrives with the rest of the game or not at all.
import TerrainWorker from './terrain.worker.ts?worker&inline'
import { STEP, type GenState, type World } from './World.ts'

interface Tile {
  key: string
  level: number
  ix: number
  iz: number
  /** Where it sits in the batch, or -1 before it has been built. */
  slot: Slot
  /** Lowest and highest ground, for culling. */
  minY: number
  maxY: number
  pending: boolean
  touched: number
}

export interface ScatterTile {
  ix: number
  iz: number
  data: Float32Array | null
  pending: boolean
  touched: number
}

const SPLIT = [0, 45, 150, 390, 920, 2050]
const VIEW = 5200
/** Tiles held at once. About 200 are in use on the busiest stretches. */
const ROOM = 330
const MAX_IN_FLIGHT = 4

/** Quadtree terrain around the rider. Heights are built in a worker; meshes are pooled. */
export class TileManager {
  readonly group = new THREE.Group()
  readonly scatter = new Map<string, ScatterTile>()
  scatterRadius = 700
  /** Below 1, hillsides switch to larger triangles nearer the rider. */
  coarse = 1
  /** Hillsides stop casting shadows when the light is too weak to show them. */
  shadows = true
  scatterVersion = 0
  private tiles = new Map<string, Tile>()
  private worker: Worker
  private jobs = new Map<number, (m: { tile?: TileData; items?: Float32Array; verge?: Float32Array }) => void>()
  private nextId = 1
  private frame = 0
  private roadKeys = new Set<string>()
  private roadMark = -1e9
  private material = groundMaterial()
  private batch = new TileBatch(ROOM, this.material)
  private wants: { cost: number; run: () => void }[] = []
  private shown = new Set<Tile>()
  private seen: { t: Tile; d: number }[] = []
  private frustum = new THREE.Frustum()
  private eye = new THREE.Matrix4()
  private box = new THREE.Box3()
  pendingNear = 1

  constructor(private world: World, resume?: GenState) {
    this.batch.receiveShadow = true
    // After the trees and road, which hide much of it: its shader is the costly one.
    this.batch.renderOrder = 2
    this.group.add(this.batch)
    this.worker = new TerrainWorker()
    this.worker.onmessage = (e) => {
      const job = this.jobs.get(e.data.id)
      this.jobs.delete(e.data.id)
      job?.(e.data)
      this.dispatch()
    }
    this.send({ type: 'init', seed: world.seed, start: world.journey.start, resume })
  }

  /** Feed the worker nearest-first; also called as each job lands, so loading never waits on frames. */
  private dispatch() {
    while (this.jobs.size < MAX_IN_FLIGHT && this.wants.length) this.wants.pop()!.run()
  }

  private send(m: WorkerRequest) {
    this.worker.postMessage(m)
  }

  dispose() {
    this.worker.terminate()
    this.batch.dispose()
    this.material.dispose()
  }

  /** Makes room by letting go of whichever tile has been out of sight longest. */
  private store(d: TileData): Slot {
    let slot = this.batch.put(d)
    if (slot < 0) {
      let old: Tile | null = null
      for (const t of this.tiles.values()) if (t.slot >= 0 && !this.shown.has(t) && (!old || t.touched < old.touched)) old = t
      if (old) this.discard(old)
      slot = this.batch.put(d)
    }
    return slot
  }

  private discard(t: Tile) {
    if (t.slot >= 0) this.batch.drop(t.slot)
    t.slot = -1
    this.tiles.delete(t.key)
  }

  private tile(level: number, ix: number, iz: number): Tile {
    const key = `${level}:${ix}:${iz}`
    let t = this.tiles.get(key)
    if (!t) {
      t = { key, level, ix, iz, slot: -1, minY: 0, maxY: 0, pending: false, touched: 0 }
      this.tiles.set(key, t)
    }
    t.touched = this.frame
    return t
  }

  private request(t: Tile, cost: number) {
    if (t.slot >= 0 || t.pending) return
    this.wants.push({
      cost,
      run: () => {
        t.pending = true
        const id = this.nextId++
        this.jobs.set(id, ({ tile }) => {
          t.pending = false
          t.slot = this.store(tile!)
          t.minY = tile!.minY
          t.maxY = tile!.maxY
        })
        this.send({ type: 'tile', id, level: t.level, ix: t.ix, iz: t.iz })
      },
    })
  }

  private boxDist(level: number, ix: number, iz: number, px: number, pz: number) {
    const size = TILE_SIZE << level
    const dx = Math.max(ix * size - px, 0, px - (ix + 1) * size)
    const dz = Math.max(iz * size - pz, 0, pz - (iz + 1) * size)
    return Math.hypot(dx, dz)
  }

  /** True when this area can be drawn completely from what is loaded. */
  private ready(level: number, ix: number, iz: number, px: number, pz: number): boolean {
    if ((this.tiles.get(`${level}:${ix}:${iz}`)?.slot ?? -1) >= 0) return true
    if (level === 0) return false
    for (let n = 0; n < 4; n++) if (!this.ready(level - 1, ix * 2 + (n & 1), iz * 2 + (n >> 1), px, pz)) return false
    return true
  }

  private visit(level: number, ix: number, iz: number, px: number, pz: number) {
    const dist = this.boxDist(level, ix, iz, px, pz)
    const t = this.tile(level, ix, iz)
    const split = level > 0 && (dist < SPLIT[level] * this.coarse || this.roadKeys.has(t.key))
    if (!split) {
      if (t.slot >= 0) this.shown.add(t)
      else {
        this.request(t, dist + level * 40)
        if (dist < 420) this.pendingNear++
        this.showLoaded(level, ix, iz)
      }
      return
    }
    let all = true
    for (let n = 0; n < 4; n++) {
      if (!this.ready(level - 1, ix * 2 + (n & 1), iz * 2 + (n >> 1), px, pz)) all = false
    }
    if (!all && t.slot >= 0) {
      // Keep the coarse tile up until every child can replace it.
      this.shown.add(t)
      const before = new Set(this.shown)
      for (let n = 0; n < 4; n++) this.visit(level - 1, ix * 2 + (n & 1), iz * 2 + (n >> 1), px, pz)
      this.shown = before
      return
    }
    // Nothing loaded yet at first start: also ask for a quick coarse stand-in far away.
    if (!all && dist > 420) this.request(t, dist)
    for (let n = 0; n < 4; n++) this.visit(level - 1, ix * 2 + (n & 1), iz * 2 + (n >> 1), px, pz)
  }

  private showLoaded(level: number, ix: number, iz: number) {
    if (level === 0) return
    for (let n = 0; n < 4; n++) {
      const cx = ix * 2 + (n & 1)
      const cz = iz * 2 + (n >> 1)
      const c = this.tiles.get(`${level - 1}:${cx}:${cz}`)
      if (c) c.touched = this.frame
      if (c && c.slot >= 0) this.shown.add(c)
      else this.showLoaded(level - 1, cx, cz)
    }
  }

  /** Is terrain fine enough to carry the road loaded and drawn here? 2 m cells, or 4 m far off. */
  detailed(x: number, z: number) {
    for (let l = 0; l < 2; l++) {
      const size = TILE_SIZE << l
      const t = this.tiles.get(`${l}:${Math.floor(x / size)}:${Math.floor(z / size)}`)
      if (t && this.shown.has(t)) return true
    }
    return false
  }

  private markRoad(s: number) {
    if (Math.abs(s - this.roadMark) < 24) return
    this.roadMark = s
    this.roadKeys.clear()
    const w = this.world
    const from = Math.max(0, Math.floor((s - 230) / STEP) - w.base)
    const to = Math.min(w.xs.length, Math.floor((s + 1080) / STEP) - w.base)
    const fine = Math.floor((s + 290) / STEP) - w.base
    for (let i = from; i < to; i += 3) {
      for (let c = 0; c < 4; c++) {
        const x = w.xs[i] + (c & 1 ? 9 : -9)
        const z = w.zs[i] + (c & 2 ? 9 : -9)
        for (let l = i < fine ? 1 : 2; l <= MAX_LEVEL; l++) {
          const size = TILE_SIZE << l
          this.roadKeys.add(`${l}:${Math.floor(x / size)}:${Math.floor(z / size)}`)
        }
      }
    }
  }

  /** Asks for the plants along one stretch of road. The road must already reach that far. */
  verge(n: number, done: (d: Float32Array) => void) {
    const id = this.nextId++
    this.jobs.set(id, (m) => done(m.verge!))
    this.send({ type: 'verge', id, n })
  }

  extendRoad(to: number, keepFrom: number) {
    this.send({ type: 'road', to, keepFrom })
  }

  update(px: number, pz: number, s: number, originX: number, originZ: number) {
    this.frame++
    this.markRoad(s)
    this.wants.length = 0
    this.pendingNear = 0
    this.shown = new Set()
    const size = TILE_SIZE << MAX_LEVEL
    const r = Math.ceil(VIEW / size)
    const cx = Math.floor(px / size)
    const cz = Math.floor(pz / size)
    for (let x = cx - r; x <= cx + r; x++) {
      for (let z = cz - r; z <= cz + r; z++) {
        if (this.boxDist(MAX_LEVEL, x, z, px, pz) < VIEW) this.visit(MAX_LEVEL, x, z, px, pz)
      }
    }
    this.updateScatter(px, pz)
    this.wants.sort((a, b) => b.cost - a.cost)
    this.dispatch()
    for (const t of this.tiles.values()) {
      if (!t.pending && this.frame - t.touched > 240) this.discard(t)
    }
  }

  /** Lists the tiles that the camera can see, and those that throw shadows into view. */
  cull(camera: THREE.PerspectiveCamera, sun: THREE.Frustum, originX: number, originZ: number) {
    camera.updateMatrixWorld()
    this.frustum.setFromProjectionMatrix(this.eye.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    const b = this.batch
    this.seen.length = b.shading.length = 0
    const { x: cx, z: cz } = camera.position
    for (const t of this.shown) {
      const size = TILE_SIZE << t.level
      const x = t.ix * size - originX
      const z = t.iz * size - originZ
      b.move(t.slot, x, z)
      // Skirts hang below the edges to hide gaps between levels.
      this.box.min.set(x, t.minY - size * 0.1, z)
      this.box.max.set(x + size, t.maxY, z + size)
      if (this.shadows && t.level <= 1 && sun.intersectsBox(this.box)) b.shading.push(t.slot)
      if (this.frustum.intersectsBox(this.box)) this.seen.push({ t, d: Math.max(x - cx, 0, cx - x - size) + Math.max(z - cz, 0, cz - z - size) })
    }
    this.seen.sort((p, q) => p.d - q.d)
    b.seen = this.seen.map((q) => q.t.slot)
    b.castShadow = b.shading.length > 0
  }

  /** Asks for the tea bushes on one 128 m square. */
  tea(ix: number, iz: number, done: (d: Float32Array) => void) {
    const id = this.nextId++
    this.jobs.set(id, (m) => done(m.items!))
    this.send({ type: 'tea', id, ix, iz })
  }

  private updateScatter(px: number, pz: number) {
    const cx = Math.floor(px / TILE_SIZE)
    const cz = Math.floor(pz / TILE_SIZE)
    const r = Math.ceil(this.scatterRadius / TILE_SIZE)
    for (let x = cx - r; x <= cx + r; x++) {
      for (let z = cz - r; z <= cz + r; z++) {
        const d = this.boxDist(0, x, z, px, pz)
        if (d > this.scatterRadius) continue
        const key = `${x}:${z}`
        let t = this.scatter.get(key)
        if (!t) {
          t = { ix: x, iz: z, data: null, pending: false, touched: 0 }
          this.scatter.set(key, t)
        }
        t.touched = this.frame
        if (t.data || t.pending) continue
        const tt = t
        if (d < 250) this.pendingNear++
        this.wants.push({
          cost: d + 60,
          run: () => {
            tt.pending = true
            const id = this.nextId++
            this.jobs.set(id, ({ items }) => {
              tt.pending = false
              tt.data = items!
              this.scatterVersion++
            })
            this.send({ type: 'scatter', id, ix: tt.ix, iz: tt.iz })
          },
        })
      }
    }
    for (const [key, t] of this.scatter) if (!t.pending && this.frame - t.touched > 240) this.scatter.delete(key)
  }

  stats() {
    return { tiles: this.tiles.size, visible: this.batch.seen.length, shading: this.batch.shading.length, queue: this.wants.length, scatter: this.scatter.size }
  }
}
