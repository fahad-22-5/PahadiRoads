import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { propMaterial, type Kit } from '../render/assets.ts'
import { boughMaterial, boughShadow, farTreeMaterial, handover, leafMaterial, leafShadow } from '../render/foliage.ts'
import { SCANS } from '../render/surfaces.ts'
import { SCATTER, SOUTHERN, STRIDE, TILE_SIZE, TREES } from './tileBuilder.ts'
import type { TileManager } from './TileManager.ts'

interface Level {
  mesh: THREE.InstancedMesh
  matrix: Float32Array
  color: Float32Array | null
  cap: number
  n: number
  casts: boolean
  /** Items inside the shadowed patch. */
  near: number
}
interface Kind {
  levels: Level[]
  tree: boolean
  range: number
}

/** Instance room per level of detail, nearest first. */
const TREE_CAPS: Record<string, number[]> = { deodar1: [420, 4000, 30000], deodar2: [420, 4000, 30000], pine1: [300, 1800, 17000], birch1: [260, 900, 5000], broad1: [300, 2600, 20000], euc1: [240, 1800, 8000], bamboo1: [160, 700, 2000], palm1: [160, 700, 2000], broad2: [300, 2200, 14000] }
/** Trees that were scanned from life, and the scan for each. */
const SCANNED: Record<string, keyof typeof SCANS> = { deodar1: 'fir', deodar2: 'fir2', pine1: 'pine', broad1: 'oak', broad2: 'gum2', euc1: 'gum' }
const LEAFY = new Set(['oak', 'gum', 'gum2'])
/** Shadows are drawn in a patch centred this far ahead of the camera, this wide. */
const SHADOW_AHEAD = 42
const SHADOW = 94
/** Furniture that always comes with a building is drawn as part of it: prop, x, y, z, yaw. */
const WITH: Record<string, [string, number, number, number, number][]> = {
  cafe_deodar: [['table', -2.6, -0.12, 6.5, 0.1], ['table', 2.9, -0.12, 6.7, -0.2]],
  cafe_river: [['table', 3.1, -0.12, 6.4, 0.15]],
}
const RANGE: Record<string, number> = { boulder_b: 420, driftwood: 220, woodpile: 220, prayer_flags: 620, darchog: 620, stall: 700, chai_stall: 700, temple: 900, viewpoint: 700, dhaba: 800 }

/** Forest, villages and river rocks. Only what the camera can plausibly see is uploaded. */
export class Scatter {
  readonly group = new THREE.Group()
  /** Trees nearer than this get every bough; about three times further, fewer and larger ones; then a photograph. */
  nearDist = 60
  /** Empty until the region a thing belongs to has been fetched. */
  private kinds: (Kind | null)[] = SCATTER.map(() => null)
  /** One of each for the first sheet of leaves, for the second, for the scanned conifers, and for the scanned broadleaves. */
  private leaf = [leafMaterial(), leafMaterial(true), boughMaterial(), boughMaterial(true)]
  private far = [farTreeMaterial(), farTreeMaterial('south'), farTreeMaterial('scan'), farTreeMaterial('leafy')]
  private leafDepth = [leafShadow(), leafShadow(true), boughShadow(), boughShadow(true)]
  private prop = propMaterial()
  private plain = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })
  private own: THREE.BufferGeometry[] = []
  private understudies: THREE.InstancedMesh[] = []
  private lastX = 1e9
  private lastZ = 1e9
  private lastYaw = 9
  private lastVersion = -1
  /** Kinds that came along during the ride, kept out of sight until their shaders are ready. */
  private waiting = new Set<Kind>()
  private lastOrigin = ''

  constructor(private tiles: TileManager, kit: Kit) {
    this.adopt(kit)
    // Leaves that only later regions bring get their shaders behind the loading screen too: prepared during the ride they
    // freeze the picture for over half a second. Trees at hand, shrunk to nothing, stand in for the ones not fetched yet.
    for (const [sheet, like] of [[1, 'birch1'], [3, 'deodar1']] as const) {
      const levels = this.kinds[SCATTER.indexOf(like)]?.levels
      for (const l of [0, 2]) {
        const from = levels?.[l]?.mesh
        if (!from) continue
        const mesh = new THREE.InstancedMesh(from.geometry, (l === 2 ? this.far : this.leaf)[sheet], 1)
        mesh.setMatrixAt(0, new THREE.Matrix4().makeScale(0, 0, 0))
        mesh.setColorAt(0, new THREE.Color(1, 1, 1))
        mesh.customDepthMaterial = this.leafDepth[sheet]
        mesh.frustumCulled = false
        mesh.castShadow = l === 0
        mesh.receiveShadow = l === 0
        this.understudies.push(mesh)
        this.group.add(mesh)
      }
    }
    // The shadows of houses and of roadside rock (the same, but untinted) each have a shader too, and neither may be near at the start.
    const house = this.kinds.find((k, i) => k && i >= TREES && k.levels[0].mesh.geometry.attributes.uv1)?.levels[0].mesh
    if (house) for (const tinted of [true, false]) {
      const mesh = new THREE.InstancedMesh(house.geometry, tinted ? this.prop : this.plain, 1)
      if (tinted) mesh.setColorAt(0, new THREE.Color(1, 1, 1))
      mesh.setMatrixAt(0, new THREE.Matrix4().makeScale(0, 0, 0))
      mesh.frustumCulled = false
      mesh.castShadow = true
      mesh.receiveShadow = tinted
      this.understudies.push(mesh)
      this.group.add(mesh)
    }
  }

  /** Whether the stand-ins are drawn. Only while the loading screen is up. */
  set rehearsing(on: boolean) {
    for (const m of this.understudies) m.visible = on
  }

  /** Makes room for whatever new kinds the kit has gained. Returns true if there were any. With `hold` they stay hidden until `release`. */
  adopt(kit: Kit, hold = false): boolean {
    let any = false
    SCATTER.forEach((name, k) => {
      if (this.kinds[k]) return
      const tree = k < TREES
      const geos = kit.geo[name] ? [kit.geo[name]] : [0, 1, 2].map((l) => kit.geo[`${SCANNED[name] ?? name}_LOD${l}`]).filter(Boolean)
      if (geos.length === 0) return
      any = true
      const sheet = LEAFY.has(SCANNED[name]) ? 3 : SCANNED[name] ? 2 : k < SOUTHERN ? 0 : 1
      // Which scan it is, and which level of detail.
      if (tree) geos.forEach((g, l) => {
        const skin = new Float32Array(g.attributes.position.count * 2)
        for (let i = 0; i < skin.length; i += 2) {
          skin[i] = SCANS[SCANNED[name]] ?? 0
          skin[i + 1] = l
        }
        g.setAttribute('skin', new THREE.BufferAttribute(skin, 2))
      })
      for (const [prop, x, y, z, yaw] of WITH[name] ?? []) {
        const extra = kit.geo[prop].clone().rotateY(yaw).translate(x, y, z)
        const whole = mergeGeometries([geos[0], extra])
        extra.dispose()
        if (geos[0] !== kit.geo[`${name}_LOD0`]) geos[0].dispose()
        else this.own.push(whole)
        this.own[this.own.length - 1] = whole
        geos[0] = whole
      }
      const rock = name.startsWith('boulder')
      const casts = (l: number) => (tree ? l < 2 : l === 0)
      const levels = geos.map((g, l): Level => {
        const cap = tree ? TREE_CAPS[name][l] : rock ? 700 : 90
        const mesh = new THREE.InstancedMesh(g, tree ? (l === 2 ? this.far : this.leaf)[sheet] : this.prop, cap)
        if (tree) mesh.customDepthMaterial = this.leafDepth[sheet]
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
        mesh.frustumCulled = false
        mesh.count = 0
        mesh.receiveShadow = !tree || l === 0
        if (tree || rock) mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3)
        this.group.add(mesh)
        return { mesh, matrix: mesh.instanceMatrix.array as Float32Array, color: (mesh.instanceColor?.array as Float32Array) ?? null, cap, n: 0, casts: casts(l), near: 0 }
      })
      this.kinds[k] = { levels, tree, range: RANGE[name] ?? 1e9 }
      if (hold) this.waiting.add(this.kinds[k]!)
    })
    if (any) this.lastVersion = -1
    return any
  }

  release() {
    this.waiting.clear()
    this.lastVersion = -1
  }

  /** With multisampling, leaf edges can be partly covered instead of all or nothing. */
  set smooth(on: boolean) {
    for (const m of [...this.leaf, ...this.far]) {
      m.alphaToCoverage = on
      m.needsUpdate = true
    }
  }

  /** `zoom` is above 1 when a long lens brings distant trees closer. */
  update(cx: number, cz: number, yaw: number, ox: number, oz: number, zoom = 1) {
    const turned = Math.abs(Math.atan2(Math.sin(yaw - this.lastYaw), Math.cos(yaw - this.lastYaw))) > 0.22
    const moved = Math.hypot(cx - this.lastX, cz - this.lastZ) > 10
    const crisp = this.nearDist * zoom
    const key = `${ox}:${oz}:${Math.round(crisp / 6)}`
    if (!turned && !moved && this.lastVersion === this.tiles.scatterVersion && this.lastOrigin === key) return
    this.lastX = cx
    this.lastZ = cz
    this.lastYaw = yaw
    this.lastVersion = this.tiles.scatterVersion
    this.lastOrigin = key
    const fx = Math.sin(yaw)
    const fz = Math.cos(yaw)
    const sx = cx + fx * SHADOW_AHEAD
    const sz = cz + fz * SHADOW_AHEAD
    const far = crisp * 3.1
    handover.uHand.value.set(crisp, far)
    const house2 = (crisp * 1.6) ** 2
    for (const k of this.kinds) for (const l of k?.levels ?? []) l.n = l.near = 0

    for (const t of this.tiles.scatter.values()) {
      const d = t.data
      if (!d) continue
      const bx = t.ix * TILE_SIZE
      const bz = t.iz * TILE_SIZE
      const mx = bx + 64 - cx
      const mz = bz + 64 - cz
      const dist = Math.hypot(mx, mz)
      // Wide wedge ahead of the camera, plus everything close enough to cast shadows into view.
      if (dist > 200 && (mx * fx + mz * fz) / dist < 0.3) continue
      for (let i = 0; i < d.length; i += STRIDE) {
        const x = bx + d[i]
        const z = bz + d[i + 2]
        const r2 = (x - cx) ** 2 + (z - cz) ** 2
        const kind = this.kinds[d[i + 6]]
        if (!kind || r2 > kind.range * kind.range) continue
        const last = kind.levels.length - 1
        // A tree about to change its level of detail is drawn at both, and the shader dissolves one into the other.
        const from = kind.tree ? (r2 < (crisp + 10) ** 2 ? 0 : r2 < (far + 10) ** 2 ? 1 : 2) : Math.min(last, r2 < house2 ? 0 : 1)
        const to = kind.tree ? (r2 > (far * 0.86 - 10) ** 2 ? 2 : r2 > (crisp * 0.8 - 10) ** 2 ? 1 : 0) : from
        for (let lod = from; lod <= to; lod++) {
          const l = kind.levels[lod]
          if (!l || l.n >= l.cap) continue
          const o = l.n++
          if ((x - sx) ** 2 + (z - sz) ** 2 < SHADOW * SHADOW) l.near++
          const s = d[i + 3]
          const v = d[i + 5]
          const cs = Math.cos(d[i + 4]) * s
          const sn = Math.sin(d[i + 4]) * s
          const m = l.matrix
          const e = o * 16
          m[e] = cs; m[e + 1] = 0; m[e + 2] = -sn; m[e + 3] = 0
          m[e + 4] = 0; m[e + 5] = (kind.tree || l.color ? s * (0.9 + v * 0.3) : s); m[e + 6] = 0; m[e + 7] = 0
          m[e + 8] = sn; m[e + 9] = 0; m[e + 10] = cs; m[e + 11] = 0
          m[e + 12] = x - ox; m[e + 13] = d[i + 1]; m[e + 14] = z - oz; m[e + 15] = 1
          if (l.color) {
            l.color[o * 3] = 0.78 + v * 0.30
            l.color[o * 3 + 1] = 0.84 + v * 0.24
            l.color[o * 3 + 2] = 0.90 + v * 0.04
          }
          // From afar a forest is a closed canopy, so each tree there brings a smaller neighbour.
          if (lod === 2 && kind.tree && SCANNED[SCATTER[d[i + 6]]] && l.n < l.cap) {
            const o2 = l.n++
            const q = o2 * 16
            const small = 0.62 + ((v * 7.3) % 1) * 0.42
            const way = v * 40
            for (let n = 0; n < 16; n++) m[q + n] = m[e + n] * (n < 12 ? small : 1)
            m[q + 12] += Math.cos(way) * 4.6
            m[q + 13] -= 1.1
            m[q + 14] += Math.sin(way) * 4.6
            if (l.color) for (let n = 0; n < 3; n++) l.color[o2 * 3 + n] = l.color[o * 3 + n] * (0.80 + ((v * 13.7) % 1) * 0.25)
          }
        }
      }
    }
    for (const k of this.kinds) {
      if (!k) continue
      for (const { mesh, n, casts, near } of k.levels) {
        mesh.count = n
        // Skips the draw call as well, not just the triangles.
        mesh.visible = n > 0 && !this.waiting.has(k)
        mesh.castShadow = casts && near > 0
        if (n === 0) continue
        for (const [a, size] of [[mesh.instanceMatrix, 16], [mesh.instanceColor, 3]] as const) {
          if (!a) continue
          a.clearUpdateRanges()
          a.addUpdateRange(0, n * size)
          a.needsUpdate = true
        }
      }
    }
  }

  counts() {
    return Object.fromEntries(SCATTER.map((k, i) => [k, this.kinds[i]?.levels.map((l) => l.n)]))
  }

  dispose() {
    for (const k of this.kinds) for (const l of k?.levels ?? []) l.mesh.dispose()
    for (const g of this.own) g.dispose()
    for (const m of this.understudies) m.dispose()
    for (const m of [...this.leaf, ...this.far, ...this.leafDepth]) m.dispose()
    this.prop.dispose()
    this.plain.dispose()
  }
}
