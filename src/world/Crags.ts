import * as THREE from 'three'
import type { Kit } from '../render/assets.ts'
import { rockMaterial, skinned, type Rock } from '../render/rocks.ts'
import { clamp, lerp, noise2, rngFrom } from './noise.ts'
import { newRoadPoint, STEP, type World } from './World.ts'

const CHUNK = 128
/** Metres to which each level of detail is drawn, and room for each. */
const REACH = [40, 130, 720]
const ROOM: Record<string, number[]> = { crag: [14, 60, 260], ledge: [10, 40, 160], slab: [24, 80, 200], block: [60, 160, 400], mossy: [80, 240, 500] }
const KINDS = Object.keys(ROOM) as Rock[]
/** Nothing of a cliff comes nearer than this to the middle of a road. */
const CLEAR = 4.4
/** How far each cliff leans back of its own accord, in radians from upright. */
const LEAN: Partial<Record<Rock, number>> = { crag: 0.3, ledge: 0.62, slab: 0.72 }

/** Bare rock where the road was blasted out of the hillside, and what has fallen from it. */
export class Crags {
  readonly group = new THREE.Group()
  ahead = 720
  shadows = true
  private material = rockMaterial()
  private chunks = new Map<number, { x: number; z: number; list: Float32Array[] }>()
  private meshes: THREE.InstancedMesh[][] = []
  private p = newRoadPoint()
  private v = new THREE.Vector3()
  private sizes: THREE.Box3[]
  private key = ''

  constructor(private world: World, kit: Kit) {
    this.sizes = KINDS.map((k) => {
      const g = kit.geo[`${k}_LOD0`]
      if (!g.boundingBox) g.computeBoundingBox()
      return g.boundingBox!
    })
    this.meshes = KINDS.map((k) => ROOM[k].map((room, l) => {
      const g = kit.geo[`${k}_LOD${l}`]
      if (!g) throw new Error(`Model file is missing "${k}"`)
      const m = new THREE.InstancedMesh(skinned(g, k), this.material, room)
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      m.frustumCulled = false
      m.receiveShadow = l < 2
      m.count = 0
      this.group.add(m)
      return m
    }))
  }

  /** Would a rock standing like this reach over any stretch of road, this one or the next bend's? */
  private blocks(kind: Rock, at: THREE.Matrix4) {
    const { min, max } = this.sizes[KINDS.indexOf(kind)]
    const v = this.v
    for (const z of [max.z, max.z * 0.5, min.z]) for (let k = 0; k <= 8; k++) {
      v.set(lerp(min.x, max.x, k / 8), 1, z).applyMatrix4(at)
      this.world.height(v.x, v.z)
      if (this.world.lastDist > CLEAR) continue
      // A road well below its foot, or passing over the top, is out of its way.
      const top = at.elements[13] + max.y * Math.hypot(at.elements[4], at.elements[5], at.elements[6])
      if (this.world.lastRoadY > at.elements[13] - 3 && this.world.lastRoadY < top + 1) return true
    }
    return false
  }

  /** Every rock on one stretch, by kind. Positions are from the middle of the stretch. */
  build(n: number) {
    const { world: w, p } = this
    const rnd = rngFrom(w.seed, n, 71)
    const lists: number[][] = KINDS.map(() => [])
    const s0 = n * CHUNK
    w.at(s0 + CHUNK / 2, p)
    const ox = Math.round(p.x)
    const oz = Math.round(p.z)
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const e = new THREE.Euler()
    const put = (kind: Rock, x: number, y: number, z: number, yaw: number, tilt: number, roll: number, wide: number, high: number) => {
      e.set(tilt, yaw, roll, 'YXZ')
      m.compose(new THREE.Vector3(x - ox, y, z - oz), q.setFromEuler(e), new THREE.Vector3(wide, high, wide))
      for (let i = 0; i < 16; i++) lists[KINDS.indexOf(kind)].push(m.elements[i])
    }
    const open = (off: number) => w.lastPad > 8 && w.lastPath > 5 && w.lastDist > off - 1.2
    for (const side of [-1, 1]) {
      for (let s = s0 + rnd() * 3; s < s0 + CHUNK;) {
        w.at(s, p)
        const lx = Math.cos(p.th) * side
        const lz = -Math.sin(p.th) * side
        const high = w.height(p.x + lx * 14.5, p.z + lz * 14.5)
        const clear = open(14.5)
        const low = w.height(p.x + lx * 8.8, p.z + lz * 8.8)
        const rise = high - p.y
        // The toy train needs its verge to itself, some way before and after too.
        const railed = [s - 12, s, s + 12].some((q) => (w.track(q) ?? -9 * side) * side > -4)
        const steep = Math.atan2(high - low, 5.7)
        if (!clear || !open(8.8) || railed || steep < 0.62 || rise < 2.4 || w.drifts(p.z) > 0.04 || w.wading(s) > 0 || w.sites.some((q) => q.water && Math.abs(q.i * STEP - s) < 8)) {
          s += 4
          continue
        }
        const beds = noise2(s / 60, side * 3.5, w.seed + 120)
        const { crags } = w.journey.either(p.z, 0.5)
        // Weathered stretches have lost their rock under earth and grass, and under deep wood more of it is buried.
        if (noise2(s / 34, side * 5.5, w.seed + 121) < 0.66 - 1.6 * w.journey.mix(p.z, (r) => r.crags.share) + 0.4 * Math.max(0, w.stretch(p.z))) {
          s += 5
          continue
        }
        const best: Rock = rise < 4.6 ? 'slab' : beds > -0.42 ? crags.kinds[0] : beds > -0.7 ? crags.kinds[1] : crags.kinds[2]
        const sized = (kind: Rock) => kind === 'slab' ? clamp(rise / 2.6, 0.9, 1.9) : kind === 'ledge' ? clamp(rise / 7.5, 0.6, 1.15) : clamp(rise / 9.5, 0.55, 1.1)
        const yaw = Math.atan2(-lx, -lz) + (rnd() - 0.5) * 0.3
        const nod = (rnd() - 0.5) * 0.08
        const off = 7.9 + rnd() * 0.5
        const y = p.y - 0.75 - rnd() * 0.5
        const roll = (rnd() - 0.5) * 0.22
        const wide = 0.95 + rnd() * 0.25
        const tall = 0.9 + rnd() * 0.25
        // Where the road bends round it, a broad face would lie across the tar, so a narrower one stands there.
        const [x, z] = [p.x + lx * off, p.z + lz * off]
        const kind = [best, 'crag' as Rock, 'slab' as Rock].slice(best === 'slab' ? 2 : best === 'crag' ? 1 : 0).find((k) => {
          const tilt = -clamp(Math.PI / 2 - steep - LEAN[k]!, -0.1, 0.5) + nod
          e.set(tilt, yaw, roll, 'YXZ')
          m.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e), new THREE.Vector3(sized(k) * wide, sized(k) * tall, sized(k) * wide))
          if (this.blocks(k, m)) return false
          put(k, x, y, z, yaw, tilt, roll, sized(k) * wide, sized(k) * tall)
          return true
        })
        if (!kind) {
          s += 3
          continue
        }
        const size = sized(kind)
        s += (kind === 'ledge' ? 13.5 : kind === 'crag' ? 7.4 : 2.1) * size * (0.85 + rnd() * 0.3)
      }
    }
    // A stream comes down among boulders, some of them standing in the water.
    for (const q of w.sites) {
      if (q.water !== 'falls' || !q.course || q.i * STEP < s0 || q.i * STEP >= s0 + CHUNK) continue
      const c = q.course
      for (let k = 2; k < c.length; k += 2) {
        const l = Math.hypot(c[k] - c[k - 2], c[k + 1] - c[k - 1]) || 1
        const [ax, az] = [(c[k + 1] - c[k - 1]) / l, -(c[k] - c[k - 2]) / l]
        for (let m = 0; m < 5; m++) {
          const mid = m === 0
          const off = mid ? (rnd() - 0.5) * 1.6 : (m % 2 ? 1 : -1) * (1.5 + rnd() ** 1.4 * 4.5)
          const back = rnd()
          const x = c[k] - (c[k] - c[k - 2]) * back + ax * off
          const z = c[k + 1] - (c[k + 1] - c[k - 1]) * back + az * off
          const size = mid ? 0.4 + rnd() * 0.5 : 0.45 + rnd() ** 2 * 1.5
          const kind: Rock = rnd() < 0.45 ? 'mossy' : 'block'
          const turn = rnd() * 6.283
          const roll = (rnd() - 0.5) * 0.8
          const y = w.height(x, z)
          if ((mid && rnd() < 0.4) || w.lastDist < 6.4 + size) continue
          put(kind, x, y - size * 0.3, z, turn, roll * 0.6, roll, size, size * (0.75 + rnd() * 0.4))
        }
      }
    }
    // Fallen pieces: most at the foot of a cut, a few rolled onto the verge.
    for (let i = 0; i < 150; i++) {
      const s = s0 + rnd() * CHUNK
      const side = rnd() < 0.5 ? -1 : 1
      const t = rnd()
      const big = rnd() ** 5
      const kind: Rock = rnd() < 0.5 ? 'block' : 'mossy'
      const turn = rnd() * 6.283
      const roll = (rnd() - 0.5) * 0.9
      const off = 5.2 + t * t * 13 + big * 2.5
      w.at(s, p)
      const x = p.x + Math.cos(p.th) * side * off
      const z = p.z - Math.sin(p.th) * side * off
      const h = w.height(x, z)
      const rail = w.track(s)
      if (!open(off) || (rail !== null && Math.abs(side * off - rail) < 2) || w.drifts(p.z) > 0.04) continue
      const cut = w.height(p.x + Math.cos(p.th) * side * 14.5, p.z - Math.sin(p.th) * side * 14.5) - p.y
      if (cut < 2.5 && rnd() < 0.62) continue
      if (Math.abs(w.height(x + 1, z) - h) + Math.abs(w.height(x, z + 1) - h) > 1.5) continue
      const lip = off < 6.6 ? p.y - p.bank * side * off - 0.1 - Math.max(0, off - 5.1) : -1e9
      const size = 0.09 + 0.16 * rnd() + big * 1.25
      put(kind, x, Math.max(h, lip) - size * 0.14, z, turn, roll * 0.5, roll, size, size * (0.8 + rnd() * 0.4))
    }
    return { x: ox, z: oz, list: lists.map((l) => new Float32Array(l)) }
  }

  update(s: number, px: number, pz: number, ox: number, oz: number) {
    const from = Math.max(0, Math.ceil(this.world.firstS / CHUNK), Math.floor((s - 90) / CHUNK))
    const to = Math.floor((s + this.ahead) / CHUNK)
    let fresh = false
    for (const n of this.chunks.keys()) if (n < from || n > to) this.chunks.delete(n)
    for (let n = from; n <= to; n++) {
      if (this.chunks.has(n)) continue
      this.chunks.set(n, this.build(n))
      fresh = true
      break
    }
    const key = `${Math.round(px / 5)}:${Math.round(pz / 5)}:${ox}:${oz}:${from}:${to}:${this.shadows}`
    if (!fresh && key === this.key) return
    this.key = key
    KINDS.forEach((_, k) => {
      const count = [0, 0, 0]
      const small = k > 2
      for (const c of this.chunks.values()) {
        const a = c.list[k]
        for (let i = 0; i < a.length; i += 16) {
          const d = Math.hypot(a[i + 12] + c.x - px, a[i + 14] + c.z - pz)
          const size = Math.hypot(a[i + 4], a[i + 5], a[i + 6])
          // Small stones are only drawn while they are more than a dot.
          if (small && d > 60 + size * 420) continue
          let l = small ? (d < 5 + size * 8 ? 0 : d < 14 + size * 40 ? 1 : 2) : d < REACH[0] ? 0 : d < REACH[1] ? 1 : 2
          while (l < 2 && count[l] >= ROOM[KINDS[k]][l]) l++
          if (d > REACH[2] || count[l] >= ROOM[KINDS[k]][l]) continue
          const o = count[l]++ * 16
          const out = this.meshes[k][l].instanceMatrix.array as Float32Array
          for (let j = 0; j < 16; j++) out[o + j] = a[i + j]
          out[o + 12] += c.x - ox
          out[o + 14] += c.z - oz
        }
      }
      this.meshes[k].forEach((m, l) => {
        m.count = count[l]
        m.visible = count[l] > 0
        m.castShadow = this.shadows && (l < 1 || (l === 1 && !small) || (l === 2 && k === 4))
        m.instanceMatrix.clearUpdateRanges()
        m.instanceMatrix.addUpdateRange(0, count[l] * 16)
        m.instanceMatrix.needsUpdate = true
      })
    })
  }

  dispose() {
    for (const l of this.meshes) for (const m of l) m.dispose()
    this.material.dispose()
  }
}
