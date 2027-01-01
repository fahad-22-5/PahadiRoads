import * as THREE from 'three'
import { masonryMaterial, parapetGeometry, wallGeometry } from '../render/masonry.ts'
import { propMaterial, type Kit } from '../render/assets.ts'
import { leafMaterial, leafShadow } from '../render/foliage.ts'
import { HALF_W, TEX_LEN, roadMaterial } from '../render/road.ts'
import { Boards, type Face } from './Boards.ts'
import { noise2, rngFrom } from './noise.ts'
import { milestone, SIGNS } from './words.ts'
import type { TileManager } from './TileManager.ts'
import { STEP, newRoadPoint, type World } from './World.ts'

const CHUNK = 128
const ROWS = CHUNK / STEP + 1
// Lateral offset, drop below the crown. The outer lip tucks into the ground.
const SECTION: [number, number][] = [[6.6, 1.6], [5.1, 0.1], [3.5, 0.02], [0, 0], [-3.5, 0.02], [-5.1, 0.1], [-6.6, 1.6]]
const COLS = SECTION.length

interface Chunk {
  n: number
  mesh: THREE.Mesh
  ox: number
  oz: number
  /** Instance matrices relative to (ox, oz), one array per prop kind. */
  props: Float32Array[]
  faces: Face[]
  ready: boolean
}

/** Roadside props: model, instance room, draw distance, casts a shadow. */
const PROPS = [
  ['parapet', 620, 1000, true],
  ['boulder_a', 700, 420, true],
  ['shrub', 900, 330, true],
  ['milestone', 16, 500, false],
  ['stone_a', 1100, 150, false],
  ['fence', 260, 420, true],
  ['stone_wall', 300, 700, true],
  ['sign', 24, 520, false],
  ['hairpin', 24, 520, false],
  ['breaker', 16, 420, false],
] as const
/** Fewest neighbours a length of dry-stone wall must have. */
const RUN = 3
const [PARAPET, BOULDER, SHRUB, MILESTONE, STONE, FENCE, WALL, SIGN, HAIRPIN, BREAKER] = PROPS.map((_, i) => i)

/** Road surface and everything that stands at its edge, recycled chunk by chunk. */
export class RoadView {
  readonly group = new THREE.Group()
  ahead = 980
  behind = 170
  /** Loose stones are the first thing to go on slow machines. */
  stones = true
  /** Share of the usual draw distance for bushes, boulders, fences and walls. */
  thrift = 1
  shadows = true
  private chunks = new Map<number, Chunk>()
  private free: THREE.Mesh[] = []
  private index: THREE.BufferAttribute
  private material: THREE.MeshStandardMaterial
  private props: THREE.InstancedMesh[]
  private propMat = propMaterial()
  private kerb = masonryMaterial(false)
  private stone = masonryMaterial(true)
  private leaf = leafMaterial()
  private leafDepth = leafShadow()
  private boards: Boards
  private dirty = true
  private lastKey = ''
  private p = newRoadPoint()

  constructor(private world: World, private tiles: TileManager, kit: Kit, aniso: number, small = false) {
    this.boards = new Boards(world, small, Math.min(4, aniso))
    this.group.add(this.boards.mesh)
    const idx: number[] = []
    for (let r = 0; r < ROWS - 1; r++) {
      for (let c = 0; c < COLS - 1; c++) {
        const a = r * COLS + c
        idx.push(a, a + 1, a + COLS, a + 1, a + COLS + 1, a + COLS)
      }
    }
    this.index = new THREE.BufferAttribute(new Uint16Array(idx), 1)
    this.material = roadMaterial(aniso)
    this.props = PROPS.map(([name, cap, , shadow], k) => {
      if (!kit.geo[name]) throw new Error(`Region models are missing "${name}"`)
      const m = new THREE.InstancedMesh(k === PARAPET ? parapetGeometry(small) : k === WALL ? wallGeometry(small) : kit.geo[name], k === SHRUB ? this.leaf : k === PARAPET ? this.kerb : k === WALL ? this.stone : this.propMat, cap)
      if (k === SHRUB) {
        m.customDepthMaterial = this.leafDepth
        // It has one level of detail only, which 9 says to the shader.
        kit.geo[name].setAttribute('skin', new THREE.BufferAttribute(new Float32Array(kit.geo[name].attributes.position.count * 2).fill(9), 2))
      }
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      m.frustumCulled = false
      m.castShadow = shadow
      m.receiveShadow = true
      m.count = 0
      this.group.add(m)
      return m
    })
  }

  private build(n: number): Chunk {
    const w = this.world
    const p = this.p
    let mesh = this.free.pop()
    if (!mesh) {
      const g = new THREE.BufferGeometry()
      g.setIndex(this.index)
      for (const [name, size] of [['position', 3], ['normal', 3], ['lane', 2], ['color', 3], ['broken', 1]] as const) {
        g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(ROWS * COLS * size), size))
      }
      g.boundingSphere = new THREE.Sphere()
      mesh = new THREE.Mesh(g, this.material)
      mesh.receiveShadow = true
    }
    const a = mesh.geometry.attributes as Record<string, THREE.BufferAttribute>
    const s0 = n * CHUNK
    w.at(s0 + CHUNK / 2, p)
    const ox = Math.round(p.x)
    const oz = Math.round(p.z)
    mesh.geometry.boundingSphere!.set(new THREE.Vector3(0, p.y, 0), CHUNK / 2 + 14)
    for (let r = 0; r < ROWS; r++) {
      const s = s0 + r * STEP
      w.at(s, p)
      const lx = Math.cos(p.th)
      const lz = -Math.sin(p.th)
      const broken = w.broken(s)
      const wear = 1 + 0.16 * noise2(s / 23, 1.5, 77) + 0.08 * noise2(s / 6, 4.5, 78)
      for (let c = 0; c < COLS; c++) {
        const [d, drop] = SECTION[c]
        const v = r * COLS + c
        a.position.setXYZ(v, p.x + lx * d - ox, p.y - p.bank * d - drop, p.z + lz * d - oz)
        const tilt = p.bank + (c === 0 ? 0.9 : c === COLS - 1 ? -0.9 : 0)
        const nx = lx * tilt - Math.sin(p.th) * p.grade
        const nz = lz * tilt - Math.cos(p.th) * p.grade
        const il = 1 / Math.hypot(nx, 1, nz)
        a.normal.setXYZ(v, nx * il, il, nz * il)
        a.lane.setXY(v, 0.5 - d / (2 * HALF_W), s / TEX_LEN - Math.floor(s0 / TEX_LEN))
        a.color.setXYZ(v, wear, wear, wear)
        a.broken.setX(v, broken)
      }
    }
    for (const k of ['position', 'normal', 'lane', 'color', 'broken']) a[k].needsUpdate = true
    mesh.visible = false
    this.group.add(mesh)
    return { n, mesh, ox, oz, ...this.scatter(n, ox, oz), ready: false }
  }

  private scatter(n: number, ox: number, oz: number): { props: Float32Array[]; faces: Face[] } {
    const w = this.world
    const p = this.p
    const rnd = rngFrom(w.seed, n, 31)
    const faces: Face[] = []
    const lists: number[][] = Array.from({ length: PROPS.length }, () => [])
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const e = new THREE.Euler()
    const put = (kind: number, x: number, y: number, z: number, yaw: number, scale: number, tilt = 0, roll = 0) => {
      e.set(tilt, yaw, roll, 'YXZ')
      m.compose(new THREE.Vector3(x - ox, y, z - oz), q.setFromEuler(e), new THREE.Vector3(scale, scale, scale))
      for (let i = 0; i < 16; i++) lists[kind].push(m.elements[i])
    }
    const s0 = n * CHUNK
    // A parapet belongs wherever the ground falls away.
    const guarded = (s: number, side: number) => {
      w.at(s, p)
      const lx = Math.cos(p.th) * side * 15
      const lz = -Math.sin(p.th) * side * 15
      const drop = p.y - w.height(p.x + lx, p.z + lz)
      // Leave gateways where a building or footpath opens onto the road.
      if (w.lastPad < 9 || w.lastPath < 4) return false
      if (w.drifts(p.z) > 0.04 || w.wading(s) > 0) return false
      const rail = w.track(s)
      if (rail !== null && rail * side > 0.5) return false
      return drop > 2.8 && (Math.abs(p.k) > 0.025 || noise2(s / 90, 2.5, w.seed + 80) > -0.32)
    }
    for (const side of [-1, 1]) {
      let before = guarded(s0 + 1.2 - 2.56, side)
      let here = guarded(s0 + 1.2, side)
      for (let s = s0 + 1.2; s < s0 + CHUNK; s += 2.56) {
        const next = guarded(s + 2.56, side)
        // No lone blocks: every one has a neighbour.
        if (here && (before || next)) {
          w.at(s, p)
          const d = side * 4.86
          put(PARAPET, p.x + Math.cos(p.th) * d, p.y - p.bank * d - 0.1, p.z - Math.sin(p.th) * d, p.th, 1, -Math.atan(p.grade))
        }
        before = here
        here = next
      }
    }
    // The uphill edge: dry-stone revetment under cuts, orchard fences down by the river.
    const edge = (s: number, side: number): { wall: boolean; fence: boolean } | null => {
      w.at(s + 2, p)
      const lx = Math.cos(p.th)
      const lz = -Math.sin(p.th)
      const low = p.y - w.floor(p.z) < 34
      const run = noise2(s / 70, 8.5, w.seed + 81)
      const rise = w.height(p.x + lx * side * 12.5, p.z + lz * side * 12.5) - p.y
      if (w.lastPad < 8 || w.lastPath < 5 || w.lastDist < 9 || w.drifts(p.z) > 0.04) return null
      // It holds a bank up, so there must be a bank behind it and none in front.
      let clear = rise > 1.6 && rise < 4.6 && w.height(p.x + lx * side * 9.6, p.z + lz * side * 9.6) > p.y + 0.5
      // Looked at along the whole face, or the bank swallows some lengths and leaves others poking out.
      for (let k = -1; clear && k <= 1; k++) {
        w.at(s + 2 + k * 2, p)
        clear = w.height(p.x + Math.cos(p.th) * side * 7.2, p.z - Math.sin(p.th) * side * 7.2) < p.y + 0.35
      }
      const wall = clear && run > (low ? -0.1 : 0.12)
      return { wall, fence: low && rise > -1.4 && run > -0.45 && w.journey.either(p.z, 0.5).id === 'kasol' }
    }
    for (const side of [-1, 1]) {
      const kept: ReturnType<typeof edge>[] = []
      for (let s = s0 - RUN * 4; s < s0 + CHUNK + RUN * 4; s += 4) kept.push(edge(s, side))
      for (let i = RUN; i < kept.length - RUN; i++) {
        const here = kept[i]
        if (!here) continue
        const s = s0 + (i - RUN) * 4
        w.at(s + 2, p)
        // Walls stand at the very toe of the bank: ground is drawn in cells too coarse to follow a face cut into it.
        const off = side * (here.wall ? 7.35 : 8.3)
        const x = p.x + Math.cos(p.th) * off
        const z = p.z - Math.sin(p.th) * off
        const slope = Math.atan(p.grade)
        if (here.wall) {
          // A length or two alone is only a lump sticking out of the bank.
          let run = 1
          for (let k = 1; k <= RUN && kept[i - k]?.wall; k++) run++
          for (let k = 1; k <= RUN && kept[i + k]?.wall; k++) run++
          if (run > RUN) put(WALL, x, p.y + 0.3, z, p.th - Math.PI / 2, 1, 0, slope)
        } else if (here.fence) put(FENCE, x, w.height(x, z) - 0.05, z, p.th - Math.PI / 2, 1, 0, slope)
      }
    }
    for (let i = 0; i < 170; i++) {
      const s = s0 + rnd() * CHUNK
      const side = rnd() < 0.5 ? -1 : 1
      const out = rnd()
      const d = side * (5.7 + out * out * 24)
      const kind = rnd()
      const size = rnd()
      const yaw = rnd() * 6.283
      w.at(s, p)
      const x = p.x + Math.cos(p.th) * d
      const z = p.z - Math.sin(p.th) * d
      const h = w.height(x, z)
      // A nearby switchback may own this spot.
      if (w.lastDist < 5.6 || w.lastPad < 1.6 || w.lastPath < 1.1) continue
      if (Math.abs(d) < 12 && w.drifts(z) > 0.04) continue
      const rail = w.track(s)
      if (rail !== null && Math.abs(d - rail) < 1.7) continue
      const lip = Math.abs(d) < 6.6 ? p.y - p.bank * d - 0.1 - (Math.abs(d) - 5.1) : -1e9
      const y = Math.max(h, lip)
      const steep = Math.abs(w.height(x + 1, z) - h) + Math.abs(w.height(x, z + 1) - h)
      if (kind < 0.42) {
        // Nothing loose stays on a cliff.
        if (steep < 1.1) put(STONE, x, y - 0.03, z, yaw, 0.25 + size * size * 0.8)
      } else if (kind < 0.7) {
        if (Math.abs(d) > 10 && steep < 1.1) put(BOULDER, x, y - 0.06, z, yaw, 0.25 + size * size * 1.3)
      } else if (Math.abs(d) > 9.6 && steep < 1.1 && w.journey.either(z, size).id === 'kasol') put(SHRUB, x, y - 0.12, z, yaw, 0.7 + size * 1.0)
    }
    const km = Math.ceil(s0 / 1000) * 1000
    if (km < s0 + CHUNK && km > 0) {
      w.at(km, p)
      const d = 4.45
      put(MILESTONE, p.x + Math.cos(p.th) * d, p.y - p.bank * d - 0.08, p.z - Math.sin(p.th) * d, p.th + Math.PI, 1.15)
      const { road, town, left } = milestone(w.journey.main(p.z).id, km / 1000)
      const yaw = p.th + Math.PI
      const out = 0.121
      faces.push({ words: ['mile', road, town, left], x: p.x + Math.cos(p.th) * d + Math.sin(yaw) * out, y: p.y - p.bank * d - 0.08 + 0.4 * 1.15, z: p.z - Math.sin(p.th) * d + Math.cos(yaw) * out, yaw, w: 0.52 * 1.15, h: 0.74 * 1.15 })
    }
    this.furnish(s0, rnd, put, faces)
    return { props: lists.map((l) => new Float32Array(l)), faces }
  }

  /** Painted boards, hairpin numbers and speed breakers. */
  private furnish(s0: number, rnd: () => number, put: (kind: number, x: number, y: number, z: number, yaw: number, scale: number, tilt?: number, roll?: number) => void, faces: Face[]) {
    const { world: w, p } = this
    /** Somewhere level enough beside the road, on the preferred side if it can be. */
    const spot = (s: number, first: number, d: number) => {
      for (const side of [first, -first]) {
        w.at(s, p)
        const x = p.x + Math.cos(p.th) * side * d
        const z = p.z - Math.sin(p.th) * side * d
        const h = w.height(x, z)
        const rail = w.track(s)
        if (Math.abs(h - p.y) > 0.75 || w.lastDist < d - 0.6 || w.lastPad < 2.5 || w.lastPath < 2.5 || w.drifts(p.z) > 0.04 || w.wading(s) > 0) continue
        if (rail !== null && rail * side > 0) continue
        return { x, y: Math.min(h, p.y) + 0.05, z, yaw: p.th + Math.PI + side * 0.12 }
      }
      return null
    }
    const n = Math.round(s0 / CHUNK)
    if (n > 1 && rnd() < 0.36) {
      const at = spot(s0 + 20 + rnd() * 80, 1, 6)
      if (at) {
        // Go through the whole list before repeating, in an order of its own for every road.
        const k = (Math.imul(n, 7) + (w.seed % 25) + 25) % 25
        const [a, b] = SIGNS[k]
        put(SIGN, at.x, at.y, at.z, at.yaw, 1)
        faces.push({ words: ['sign', a, b], x: at.x + Math.sin(at.yaw) * 0.026, y: at.y + 1.62, z: at.z + Math.cos(at.yaw) * 0.026, yaw: at.yaw, w: 1.68, h: 0.86 })
      }
    }
    for (const h of w.hairpins) {
      const s = h.s - 14
      if (s < s0 || s >= s0 + CHUNK) continue
      const at = spot(s, h.left ? -1 : 1, 5.5)
      if (!at) continue
      put(HAIRPIN, at.x, at.y, at.z, at.yaw, 1)
      faces.push({ words: ['hairpin', h.n, h.left], x: at.x + Math.sin(at.yaw) * 0.026, y: at.y + 1.5, z: at.z + Math.cos(at.yaw) * 0.026, yaw: at.yaw, w: 0.98, h: 0.98 })
    }
    for (const s of w.bumps) if (s >= s0 && s < s0 + CHUNK) {
      w.at(s, p)
      put(BREAKER, p.x, p.y - 0.01, p.z, p.th, 1, -Math.atan(p.grade), -Math.atan(p.bank))
    }
  }

  private *faces() {
    for (const c of this.chunks.values()) if (c.ready) yield* c.faces
  }

  set smooth(on: boolean) {
    this.leaf.alphaToCoverage = on
    this.leaf.needsUpdate = true
  }

  update(s: number, px: number, pz: number, originX: number, originZ: number) {
    const from = Math.max(Math.ceil(this.world.firstS / CHUNK), Math.floor((s - this.behind) / CHUNK), 0)
    const to = Math.floor((s + this.ahead) / CHUNK)
    for (const [n, c] of this.chunks) {
      if (n < from || n > to) {
        this.group.remove(c.mesh)
        this.free.push(c.mesh)
        this.chunks.delete(n)
        this.dirty = true
      }
    }
    // One new chunk per frame keeps the frame time flat.
    for (let n = from; n <= to; n++) {
      if (!this.chunks.has(n)) {
        this.chunks.set(n, this.build(n))
        this.dirty = true
        break
      }
    }
    const p = this.p
    for (const c of this.chunks.values()) {
      if (!c.ready) {
        let ok = true
        for (let r = 0; r <= 4 && ok; r++) {
          this.world.at(c.n * CHUNK + (r / 4) * CHUNK, p)
          ok = this.tiles.detailed(p.x, p.z)
        }
        if (ok) {
          c.ready = true
          c.mesh.visible = true
          this.dirty = true
        }
      }
      c.mesh.position.set(c.ox - originX, 0, c.oz - originZ)
    }
    PROPS.forEach(([, , , casts], k) => (this.props[k].castShadow = casts && this.shadows))
    const key = `${Math.round(s / 20)}:${originX}:${originZ}:${this.thrift}`
    if (this.dirty || this.boards.stale || key !== this.lastKey) {
      this.boards.update(this.faces(), px, pz, originX, originZ)
      this.dirty = false
      this.lastKey = key
      this.gather(px, pz, originX, originZ)
    }
  }

  private gather(px: number, pz: number, originX: number, originZ: number) {
    for (let k = 0; k < PROPS.length; k++) {
      const [, cap, reach] = PROPS[k]
      const mesh = this.props[k]
      const out = mesh.instanceMatrix.array as Float32Array
      let count = 0
      const range = k === BOULDER || k === SHRUB || k === FENCE || k === WALL ? reach * this.thrift : reach
      for (const c of this.chunks.values()) {
        if (!c.ready || (k === STONE && !this.stones)) continue
        const dx = c.ox - originX
        const dz = c.oz - originZ
        const a = c.props[k]
        const ax = c.ox - px
        const az = c.oz - pz
        if (Math.hypot(ax, az) > range + CHUNK) continue
        for (let i = 0; i < a.length && count < cap; i += 16) {
          if ((a[i + 12] + ax) ** 2 + (a[i + 14] + az) ** 2 > range * range) continue
          const o = count++ * 16
          for (let e = 0; e < 16; e++) out[o + e] = a[i + e]
          out[o + 12] += dx
          out[o + 14] += dz
        }
      }
      mesh.count = count
      mesh.visible = count > 0
      mesh.instanceMatrix.clearUpdateRanges()
      mesh.instanceMatrix.addUpdateRange(0, count * 16)
      mesh.instanceMatrix.needsUpdate = true
    }
  }

  get loaded() {
    let n = 0
    for (const c of this.chunks.values()) if (c.ready) n++
    return n
  }

  dispose() {
    for (const c of this.chunks.values()) c.mesh.geometry.dispose()
    for (const m of this.free) m.geometry.dispose()
    for (const m of this.props) m.dispose()
    for (const k of [PARAPET, WALL]) this.props[k].geometry.dispose()
    this.kerb.dispose()
    this.stone.dispose()
    this.boards.dispose()
    this.propMat.dispose()
    this.leaf.dispose()
    this.leafDepth.dispose()
    this.material.dispose()
  }
}
