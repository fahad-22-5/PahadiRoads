import * as THREE from 'three'
import { waterMaterial } from '../render/assets.ts'
import { RIVER_HALF, type World } from './World.ts'

const ROW = 8
const COLS = 15
// Both must be whole numbers of rows.
const AHEAD = 1920
const BEHIND = 480
const ROWS = (AHEAD + BEHIND) / ROW
/** The along-river coordinate wraps here; the water shader repeats at the same length. */
const WRAP = 2048
const PER_FRAME = 10

/** One ribbon of water along the valley's centre line, topped up a few rows per frame. */
export class River {
  readonly mesh: THREE.Mesh
  /** Water depth across each surveyed row. */
  private rows = new Map<number, Float32Array>()
  private pos = new Float32Array(ROWS * COLS * 3)
  private river = new Float32Array(ROWS * COLS * 3)
  private built = 1e9
  private bx = 0
  private bz = 0
  private fresh = 0

  constructor(private world: World) {
    const g = new THREE.BufferGeometry()
    const nor = new Float32Array(ROWS * COLS * 3)
    for (let i = 1; i < nor.length; i += 3) nor[i] = 1
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
    g.setAttribute('river', new THREE.BufferAttribute(this.river, 3))
    const idx: number[] = []
    for (let r = 0; r < ROWS - 1; r++) {
      for (let c = 0; c < COLS - 1; c++) {
        const a = r * COLS + c
        idx.push(a, a + COLS, a + 1, a + 1, a + COLS, a + COLS + 1)
      }
    }
    g.setIndex(idx)
    this.mesh = new THREE.Mesh(g, waterMaterial())
    this.mesh.frustumCulled = false
    this.mesh.receiveShadow = true
  }

  private across(c: number) {
    return ((c / (COLS - 1)) * 2 - 1) * RIVER_HALF
  }

  private survey(r: number) {
    const w = this.world
    const z = r * ROW
    const y = w.waterLevel(z)
    const mid = w.centre(z)
    const out = new Float32Array(COLS)
    for (let c = 0; c < COLS; c++) out[c] = y - w.height(mid + this.across(c), z, 2)
    this.rows.set(r, out)
  }

  update(pz: number, ox: number, oz: number) {
    const here = Math.round(pz / ROW)
    let budget = PER_FRAME
    for (let n = 0; n < AHEAD / ROW && budget > 0; n++) {
      for (const r of n * ROW <= BEHIND ? [here + n, here - n] : [here + n]) {
        if (budget > 0 && !this.rows.has(r)) {
          this.survey(r)
          budget--
          this.fresh++
        }
      }
    }
    if (Math.abs(here - this.built) >= 12 || this.fresh > 40 || (this.fresh > 0 && budget > 0)) this.rebuild(here)
    this.mesh.position.set(this.bx - ox, 0, this.bz - oz)
  }

  private rebuild(here: number) {
    const w = this.world
    this.built = here
    this.fresh = 0
    const from = here - BEHIND / ROW
    this.bz = here * ROW
    this.bx = Math.round(w.centre(this.bz))
    const wrap = Math.floor((from * ROW) / WRAP) * WRAP
    let i = 0
    for (let n = 0; n < ROWS; n++) {
      const z = (from + n) * ROW
      const y = w.waterLevel(z)
      const mid = w.centre(z)
      const depth = this.rows.get(from + n)
      for (let c = 0; c < COLS; c++, i += 3) {
        const u = this.across(c)
        this.pos[i] = mid + u - this.bx
        this.pos[i + 1] = y
        this.pos[i + 2] = z - this.bz
        this.river[i] = u + 32
        this.river[i + 1] = z - wrap
        this.river[i + 2] = depth ? depth[c] : 0
      }
    }
    for (const k of this.rows.keys()) if (k < from - 20 || k > from + ROWS + 20) this.rows.delete(k)
    this.mesh.geometry.attributes.position.needsUpdate = true
    this.mesh.geometry.attributes.river.needsUpdate = true
  }

  dispose() {
    this.mesh.geometry.dispose()
    ;(this.mesh.material as THREE.Material).dispose()
  }
}
