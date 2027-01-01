import { clamp, lerp, noise2, rngFrom, smoothstep } from './noise.ts'
import { linear, paintAt, type SiteKind, type TreeKind } from './regions.ts'
import type { World } from './World.ts'

export const TILE_N = 64
export const TILE_SIZE = 128
export const MAX_LEVEL = 5
const V = TILE_N + 1
export const TILE_VERTS = V * V + 4 * V

export interface TileData {
  position: Float32Array
  normal: Int8Array
  /** Alpha is how much of the surface is bare ground rather than snow. */
  color: Uint8Array
  /** Shares of forest floor, soil, rock and cobbles. Whatever is left over is grass. */
  splat: Uint8Array
  /** How surely tea grows here. The other three are spare. */
  extra: Uint8Array
  minY: number
  maxY: number
}

const ASPHALT = linear(0x6b6864)
const BED = linear(0x5e6a62)

const B = TILE_N + 3
const H = new Float32Array(B * B)
const D = new Float32Array(B * B)
const NAT = new Float32Array(B * B)
const PAD = new Float32Array(B * B)
const WET = new Float32Array(B * B)
const col: [number, number, number] = [0, 0, 0]
const enum L { grass, forest, soil, rock, cobble, snow }
const part = [0, 0, 0, 0, 0, 0]
const mix = (c: readonly number[], t: number, layer: L) => {
  for (let i = 0; i < 6; i++) part[i] *= 1 - t
  part[layer] += t
  col[0] += (c[0] - col[0]) * t
  col[1] += (c[1] - col[1]) * t
  col[2] += (c[2] - col[2]) * t
}

/** How parched the grass is here, 0-1. Plants beside the road follow it too. */
export const parched = (seed: number, x: number, z: number) => smoothstep(0, 0.7, noise2(x / 95, z / 95, seed + 70) + noise2(x / 17, z / 17, seed + 71) * 0.35) * 0.6

/** Height grid with normals, colours and skirts. Vertices are tile-local in x/z. */
export function buildTile(world: World, level: number, ix: number, iz: number): TileData {
  const size = TILE_SIZE << level
  const cell = size / TILE_N
  const x0 = ix * size
  const z0 = iz * size
  for (let j = 0; j < B; j++) {
    for (let i = 0; i < B; i++) {
      const k = j * B + i
      H[k] = world.height(x0 + (i - 1) * cell, z0 + (j - 1) * cell, cell)
      D[k] = world.lastDist
      NAT[k] = world.lastNatural
      WET[k] = world.lastWater
      // Along a stream there is wet rock, not swept earth.
      PAD[k] = Math.min(world.lastPad + 1, world.lastPath < world.lastWater ? world.lastPath + 0.4 : 999)
    }
  }
  const position = new Float32Array(TILE_VERTS * 3)
  const normal = new Int8Array(TILE_VERTS * 4)
  const color = new Uint8Array(TILE_VERTS * 4)
  const splat = new Uint8Array(TILE_VERTS * 4)
  const extra = new Uint8Array(TILE_VERTS * 4)
  let minY = 1e9
  let maxY = -1e9
  const roadPaint = Math.max(3.4, cell * 0.62)

  const write = (v: number, i: number, j: number, drop: number) => {
    const k = (j + 1) * B + i + 1
    const h = H[k]
    const nx = H[k - 1] - H[k + 1]
    const nz = H[k - B] - H[k + B]
    const ny = 2 * cell
    const il = 1 / Math.hypot(nx, ny, nz)
    position[v * 3] = i * cell
    position[v * 3 + 1] = h - drop
    position[v * 3 + 2] = j * cell
    normal[v * 4] = nx * il * 127
    normal[v * 4 + 1] = ny * il * 127
    normal[v * 4 + 2] = nz * il * 127
    if (h < minY) minY = h
    if (h > maxY) maxY = h

    const x = x0 + i * cell
    const z = z0 + j * cell
    const up = ny * il
    const floor = world.floor(z)
    const rel = h - floor
    const s = world.seed
    const C = world.journey.coverAt(z)
    const P = paintAt(world.journey, z)
    const broad = noise2(x / 95, z / 95, s + 70)
    // Coarse tiles cannot carry small patterns; they would alias into blotches.
    const fine = cell < 12 ? noise2(x / 17, z / 17, s + 71) : 0.45 * noise2(x / 140, z / 140, s + 71)
    col[0] = P.meadow[0]
    col[1] = P.meadow[1]
    col[2] = P.meadow[2]
    part.fill(0)
    part[L.grass] = 1
    mix(P.grassDry, Math.min(0.92, smoothstep(0, 0.7, broad + fine * 0.35) * 0.6 * C.dry), L.grass)
    if (C.bare > 0.01) {
      // Dust and scree, with the grass keeping to hollows.
      mix(P.soil, C.bare * smoothstep(-0.75, 0.15, fine * 0.7 + broad * 0.6), L.soil)
      mix(P.pebble, C.bare * smoothstep(0.1, 0.62, broad - fine * 0.4) * 0.7, L.cobble)
    }
    const deepWood = Math.max(0, world.stretch(z)) * smoothstep(75, 40, D[k])
    mix(P.forestFloor, Math.max(world.forest(x, z), deepWood * 0.9) * (1 - smoothstep(C.treeline, C.treeline + 140, rel)) * 0.92, L.forest)
    mix(P.grassDry, smoothstep(C.treeline - 30, C.treeline + 150, rel) * 0.55, L.grass)
    mix(P.rock, smoothstep(C.crest, C.crest + 240, rel + broad * 90) * 0.8, L.rock)
    // Moss and roots hold the banks together under old trees.
    const lush = Math.max(C.lush, deepWood * 0.85)
    const held = Math.max(deepWood, lush * 0.9)
    const steep = smoothstep(0.8 - 0.21 * lush, 0.6 - 0.18 * lush, up + fine * 0.06)
    mix(fine > 0.05 ? P.rock : P.rockDark, steep * 0.94, L.rock)
    mix(P.snow, smoothstep(C.snowline, C.snowline + 140, rel + broad * 80 + fine * 40) * smoothstep(0.42, 0.66, up), L.snow)
    const d = D[k]
    if (d < 34) {
      const worked = smoothstep(0.8, 3.5, Math.abs(h - NAT[k])) * smoothstep(34, 20, d)
      // Blasting leaves bare grey rock where it is steep, loose earth where it is not.
      mix(P.soil, worked * (h < NAT[k] ? 0.7 : 0.4) * (0.7 + 0.3 * fine) * (1 - steep * 0.8) * (1 - held * 0.7), L.soil)
      mix(broad + fine * 0.5 > 0 ? P.rock : P.rockDark, worked * steep * 0.9 * (1 - held * 0.45), L.rock)
      mix(P.soil, smoothstep(9.5, 6, d) * 0.75, L.soil)
    }
    let tea = C.tea > 0.01 && rel > 16 && d > 9.5 && PAD[k] > 5 && WET[k] > 5 ? world.tea(x, z) * smoothstep(0.7, 0.78, up) * smoothstep(9.5, 11, d) : 0
    if (Math.abs(x - world.centre(z)) < 40) tea = 0
    mix(P.tea, tea, L.grass)
    extra[v * 4] = tea * 255
    // Where the plough has been through, the whole slope is still under the winter, thinning out far from the road.
    const deep = world.drifts(z)
    if (deep > 0) mix(P.snow, deep * smoothstep(0.42, 0.6, up + fine * 0.05) * smoothstep(-0.95, -0.35, broad * 0.8 + fine * 0.5 + (d < 45 ? 0.5 : 0)) * smoothstep(5, 6.5, d), L.snow)
    if (d < roadPaint) mix(ASPHALT, 0.95, L.soil)
    // Swept earth around buildings and along footpaths.
    if (PAD[k] < 5) mix(P.soil, smoothstep(4.5, 1.2, PAD[k] + fine) * 0.85, L.soil)
    if (WET[k] < 9) mix(P.rockDark, smoothstep(6.5, 2, WET[k] + fine * 2.5) * 0.92, L.rock)
    if (rel < 14) {
      const u = Math.abs(x - world.centre(z)) + fine * 4
      mix(P.pebble, smoothstep(30, 21, u), L.cobble)
      // Up close the bed shows through real water; far tiles are too coarse to hold a channel.
      mix(cell < 6 ? BED : P.water, smoothstep(19, 14, u) * 0.85, L.cobble)
    }
    const shade = 1 + fine * 0.1
    const enc = (c: number) => Math.sqrt(clamp(c * shade, 0, 1)) * 255
    color[v * 4] = enc(col[0])
    color[v * 4 + 1] = enc(col[1])
    color[v * 4 + 2] = enc(col[2])
    color[v * 4 + 3] = (1 - part[L.snow]) * 255
    for (let n = 0; n < 4; n++) splat[v * 4 + n] = part[L.forest + n] * 255
  }

  for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) write(j * V + i, i, j, 0)
  const drop = cell * 2.5
  for (let n = 0; n < V; n++) {
    write(V * V + n, n, 0, drop)
    write(V * V + V + n, n, TILE_N, drop)
    write(V * V + 2 * V + n, 0, n, drop)
    write(V * V + 3 * V + n, TILE_N, n, drop)
  }
  return { position, normal, color, splat, extra, minY: minY - drop, maxY }
}

/** One index buffer shared by every tile. */
export function tileIndex(): Uint16Array {
  const out: number[] = []
  for (let j = 0; j < TILE_N; j++) {
    for (let i = 0; i < TILE_N; i++) {
      const a = j * V + i
      const b = a + 1
      const c = a + V
      const d = c + 1
      if ((i + j) & 1) out.push(a, c, b, b, c, d)
      else out.push(a, c, d, a, d, b)
    }
  }
  for (let n = 0; n < TILE_N; n++) {
    const s = V * V
    const quad = (a: number, b: number, sa: number, sb: number) => out.push(a, b, sb, a, sb, sa)
    quad(n, n + 1, s + n, s + n + 1)
    quad(TILE_N * V + n + 1, TILE_N * V + n, s + V + n + 1, s + V + n)
    quad((n + 1) * V, n * V, s + 2 * V + n + 1, s + 2 * V + n)
    quad(n * V + TILE_N, (n + 1) * V + TILE_N, s + 3 * V + n, s + 3 * V + n + 1)
  }
  return new Uint16Array(out)
}

/** Everything instanced over the landscape. The number stored per item indexes this list. */
export const SCATTER = [
  'deodar1', 'deodar2', 'pine1', 'birch1', 'broad1', 'euc1', 'bamboo1', 'palm1', 'broad2', 'boulder_b', 'driftwood', 'home_brown', 'home_blue',
  'cafe_deodar', 'cafe_river', 'guesthouse', 'bridge', 'prayer_flags', 'woodpile',
  'home_spiti', 'gompa', 'chorten', 'home_sikkim', 'monastery', 'darchog', 'cottage', 'tea_factory', 'station', 'home_khasi', 'root_bridge', 'home_kerala', 'stall',
  'chai_stall', 'dhaba', 'temple', 'viewpoint',
] as const satisfies readonly (SiteKind | TreeKind | 'boulder_b' | 'driftwood')[]
export const TREES = 9
/** From this tree on, leaves come from the second sheet. */
export const SOUTHERN = 4
export const STRIDE = 7
const K = Object.fromEntries(SCATTER.map((k, i) => [k, i])) as Record<(typeof SCATTER)[number], number>

export interface Home { x: number; y: number; z: number; yaw: number; size: number; tint: number; kind: SiteKind }

/** A hamlet on the slope, on some tiles: homes dug into the hill, looking down the valley. x and z are tile-local. */
export function hamlet(world: World, ix: number, iz: number): Home[] {
  const homes: Home[] = []
  const luck = rngFrom(world.seed, ix, iz, 6)
  if (luck() >= world.journey.mix((iz + 0.5) * TILE_SIZE, (r) => r.hamlets)) return homes
  const count = 5 + Math.floor(luck() * 6)
  for (let n = 0; n < count * 3 && homes.length < count; n++) {
    const lx = 10 + luck() * 108
    const lz = 10 + luck() * 108
    const x = ix * TILE_SIZE + lx
    const z = iz * TILE_SIZE + lz
    const h = world.height(x, z)
    const rel = h - world.floor(z)
    if (rel < 22 || rel > 330 || world.lastDist < 26 || world.lastPad < 12) continue
    const gx = (world.height(x + 4, z) - world.height(x - 4, z)) / 8
    const gz = (world.height(x, z + 4) - world.height(x, z - 4)) / 8
    if (Math.hypot(gx, gz) > 0.72 || homes.some((q) => Math.hypot(q.x - lx, q.z - lz) < 13)) continue
    const size = 0.92 + luck() * 0.16
    const yaw = Math.atan2(-gx, -gz) + (luck() - 0.5) * 0.3
    homes.push({ x: lx, y: h + 0.35, z: lz, yaw, size, tint: (size - 0.92) / 0.16, kind: world.journey.either(z, luck()).homes[luck() >= 0.6 ? 1 : 0] })
  }
  return homes
}

/** Items on one 128 m tile: x, y, z (x/z tile-local), scale, yaw, tint, kind. */
export function buildScatter(world: World, ix: number, iz: number): Float32Array {
  const rnd = rngFrom(world.seed, ix, iz, 5)
  const out: number[] = []
  const x0 = ix * TILE_SIZE
  const z0 = iz * TILE_SIZE

  for (const s of world.sites) {
    if (s.kind && Math.floor(s.x / TILE_SIZE) === ix && Math.floor(s.z / TILE_SIZE) === iz) out.push(s.x - x0, s.y, s.z - z0, 1, s.yaw, 0.5, K[s.kind])
    if (s.kind !== 'root_bridge') continue
    // The figs at either end that the bridge is grown from.
    for (const e of [-1, 1]) {
      const x = s.x + Math.cos(s.yaw) * 33.2 * e
      const z = s.z - Math.sin(s.yaw) * 33.2 * e
      if (Math.floor(x / TILE_SIZE) === ix && Math.floor(z / TILE_SIZE) === iz) out.push(x - x0, s.y - 1.5, z - z0, 1.35, e, 0.3, K.broad1)
    }
  }

  const homes = hamlet(world, ix, iz)
  for (const h of homes) out.push(h.x, h.y, h.z, h.size, h.yaw, 0.5, K[h.kind])

  // River boulders, driftwood and shingle banks.
  for (let n = 0; n < 70; n++) {
    const z = z0 + rnd() * TILE_SIZE
    const u = (rnd() < 0.5 ? -1 : 1) * (4 + rnd() * 25)
    const x = world.centre(z) + u
    const a = rnd()
    const b = rnd()
    const yaw = rnd() * 6.283
    if (Math.floor(x / TILE_SIZE) !== ix) continue
    const h = world.height(x, z)
    if (world.lastPad < 5 || world.lastPath < 3) continue
    const wood = a > 0.95 && Math.abs(u) > 17
    // Only big ones break the surface out in the current.
    const size = Math.abs(u) < 17 ? 1.5 + b * b * 1.9 : 0.35 + b * b * b * 2.6
    out.push(x - x0, h - (wood ? 0.05 : size * 0.12), z - z0, wood ? 0.8 + b * 0.5 : size, yaw, a, wood ? K.driftwood : K.boulder_b)
  }

  const n = 17
  const g = TILE_SIZE / n
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const lx = (i + 0.1 + rnd() * 0.8) * g
      const lz = (j + 0.1 + rnd() * 0.8) * g
      const pick = rnd()
      const size = rnd()
      const yaw = rnd() * Math.PI * 2
      const tint = rnd()
      const sort = rnd()
      const x = x0 + lx
      const z = z0 + lz
      const u = Math.abs(x - world.centre(z))
      if (u < 27) continue
      const cover = world.journey.coverAt(z)
      const stretch = world.stretch(z)
      const deep = Math.max(0, stretch)
      let chance = cover.stray + world.forest(x, z) * 0.8 + cover.bank * smoothstep(95, 45, u)
      if (pick > Math.max(chance, deep * 0.9)) continue
      const h = world.height(x, z)
      const d = world.lastDist
      const roadY = world.lastRoadY
      if (deep > 0) chance = Math.max(chance, deep * 0.9 * smoothstep(75, 40, d))
      else if (stretch < 0) chance *= 1 + stretch * 0.8 * smoothstep(110, 60, d)
      if (pick > chance) continue
      if (d < 11.5 - 2.3 * deep || world.lastPad < 5.5 || world.lastPath < 3.5) continue
      if (homes.some((q) => Math.hypot(q.x - lx, q.z - lz) < 8.5)) continue
      const floor = world.floor(z)
      // Keep the view open on the valley side of the road, most of all beside the river.
      if (d < 60 && h < roadY - 1.5 && pick > chance * lerp(roadY - floor < 32 ? 0.14 : 0.3, 0.85, deep)) continue
      const rel = h - floor
      if (rel > cover.treeline + size * 130) continue
      const slope = Math.abs(world.height(x + 2, z) - h) + Math.abs(world.height(x, z + 2) - h)
      // Nothing with leaves on grows where the road is dug out of the snow.
      if (slope > 3 || (d < 160 && world.drifts(z) > 0.02)) continue
      const alt = 1 - 0.45 * smoothstep(250, 560, rel)
      // One sort by the water, another on the lower slopes, the forest proper above.
      const wet = smoothstep(80, 34, u) * 0.75
      const piney = 0.12 + 0.34 * smoothstep(230, 60, rel)
      const { trees } = world.journey.either(z, (sort * 7.3) % 1)
      // Here and there a whole stand has turned gold among the evergreens.
      const gold = trees.grove && noise2(x / 74, z / 74, world.seed + 76) > 0.42 && tint < 0.8
      const shade = trees.tea && cover.tea > 0.01 && world.tea(x, z) > 0.5
      const kind = shade ? trees.tea! : gold ? trees.grove! : sort < wet ? trees.wet : sort < wet + (1 - wet) * piney ? trees.low : trees.main[tint < 0.45 ? 1 : tint > 0.8 ? 2 : 0] ?? trees.main[0]
      out.push(lx, h - 0.3 - slope * 0.15, lz, (0.55 + size * size * 0.66) * alt, yaw, tint, K[kind])
    }
  }
  return new Float32Array(out)
}

/** Tea grows in hedges along the contours, this many metres of height apart. The ground shader draws the same lines. */
export const TEA_STEP = 0.7
export const TEA_STRIDE = 6

/** Every tea bush on one 128 m tile: x, y, z (x/z tile-local), size, yaw, tint. */
export function buildTea(world: World, ix: number, iz: number): Float32Array {
  const out: number[] = []
  const x0 = ix * TILE_SIZE
  const z0 = iz * TILE_SIZE
  if (world.journey.coverAt(z0 + TILE_SIZE / 2).tea < 0.05) return new Float32Array(0)
  const rnd = rngFrom(world.seed, ix, iz, 8)
  const n = 100
  const g = TILE_SIZE / n
  const e = 1.2
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      let x = x0 + (i + 0.2 + rnd() * 0.6) * g
      let z = z0 + (j + 0.2 + rnd() * 0.6) * g
      const size = rnd()
      const tint = rnd()
      if (world.tea(x, z) < 0.55 || Math.abs(x - world.centre(z)) < 42) continue
      let h = world.height(x, z)
      if (world.lastDist < 10.8 || world.lastPad < 6 || world.lastPath < 3 || h - world.floor(z) < 17) continue
      const gx = (world.height(x + e, z) - h) / e
      const gz = (world.height(x, z + e) - h) / e
      const slope = Math.hypot(gx, gz)
      if (slope > 0.95) continue
      // Slide up or down the slope on to the nearest row.
      const row = (Math.floor(h / TEA_STEP) + 0.5) * TEA_STEP
      const move = clamp((row - h) / Math.max(slope, 0.12), -1.6, 1.6)
      x += (gx / Math.max(slope, 0.01)) * move
      z += (gz / Math.max(slope, 0.01)) * move
      h = world.height(x, z)
      const room = clamp(TEA_STEP / Math.max(slope, 0.2) / 1.3, 0.72, 1.25)
      out.push(x - x0, h - 0.06, z - z0, room * (0.72 + size * 0.2), rnd() * 6.283, tint)
    }
  }
  return new Float32Array(out)
}
