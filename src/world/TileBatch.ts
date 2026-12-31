import * as THREE from 'three'
import { TILE_VERTS, tileIndex, type TileData } from './tileBuilder.ts'

/** Parts of three's BatchedMesh that its types leave out. */
interface Inner {
  _multiDrawStarts: Int32Array
  _multiDrawCounts: Int32Array
  _multiDrawCount: number
  _matricesTexture: THREE.DataTexture
  _indirectTexture: THREE.DataTexture
}

/** A tile's place in the batch, and where its corner stands. */
export type Slot = number

/**
 * Every terrain tile in one draw. three's BatchedMesh supplies the shader side; which tiles are drawn,
 * and in what order, is decided by TileManager, once for the camera and once for the sun.
 */
export class TileBatch extends THREE.BatchedMesh {
  /** Slots to draw, nearest first. */
  seen: Slot[] = []
  shading: Slot[] = []
  private free: Slot[] = []
  private span: number
  private inner = this as unknown as Inner

  constructor(room: number, material: THREE.Material) {
    const one = tileIndex()
    super(room, room * TILE_VERTS, room * one.length, material)
    this.span = one.length
    const g = this.geometry
    const n = room * TILE_VERTS
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3))
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(n * 4), 4, true))
    for (const k of ['color', 'splat', 'extra']) g.setAttribute(k, new THREE.BufferAttribute(new Uint8Array(n * 4), 4, true))
    const index = new Uint32Array(room * one.length)
    for (let s = 0; s < room; s++) for (let i = 0; i < one.length; i++) index[s * one.length + i] = one[i] + s * TILE_VERTS
    g.setIndex(new THREE.BufferAttribute(index, 1))
    const m = this.inner._matricesTexture.image.data as Float32Array
    for (let s = 0; s < room; s++) m[s * 16] = m[s * 16 + 5] = m[s * 16 + 10] = m[s * 16 + 15] = 1
    for (let s = room - 1; s >= 0; s--) this.free.push(s)
    this.frustumCulled = false
  }

  /** Copies a tile in. Returns -1 when the batch is full. */
  put(d: TileData): Slot {
    const slot = this.free.pop()
    if (slot === undefined) return -1
    const a = this.geometry.attributes as Record<string, THREE.BufferAttribute>
    for (const k of ['position', 'normal', 'color', 'splat', 'extra'] as const) {
      const at = slot * d[k].length
      a[k].array.set(d[k], at)
      a[k].addUpdateRange(at, d[k].length)
      a[k].needsUpdate = true
    }
    return slot
  }

  drop(slot: Slot) {
    this.free.push(slot)
  }

  move(slot: Slot, x: number, z: number) {
    const t = this.inner._matricesTexture
    const m = t.image.data as Float32Array
    if (m[slot * 16 + 12] === x && m[slot * 16 + 14] === z) return
    m[slot * 16 + 12] = x
    m[slot * 16 + 14] = z
    t.needsUpdate = true
  }

  private list(slots: Slot[]) {
    const q = this.inner
    const which = q._indirectTexture.image.data as Uint32Array
    let same = q._multiDrawCount === slots.length
    slots.forEach((s, i) => {
      if (which[i] !== s) same = false
      which[i] = s
      q._multiDrawStarts[i] = s * this.span * 4
      q._multiDrawCounts[i] = this.span
    })
    q._multiDrawCount = slots.length
    if (!same) q._indirectTexture.needsUpdate = true
  }

  override onBeforeRender() {
    this.list(this.seen)
  }

  override onBeforeShadow() {
    this.list(this.shading)
  }
}
