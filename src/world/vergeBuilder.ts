import { clamp, noise2, rngFrom, smoothstep } from './noise.ts'
import type { RegionId } from './regions.ts'
import { parched } from './tileBuilder.ts'
import { newRoadPoint, type World } from './World.ts'

/** Plants on one 128 m stretch of road. */
export const VERGE_CHUNK = 128
/** x (from the chunk's middle), y, z, size, yaw, picture, dryness, rank. */
export const VERGE_STRIDE = 8
const TRIES = 13000
const REACH = 40

/** Cells of foliage.webp, counted from the top left. */
const FERN = 7
const DRY = 11
const PINK = 12
const WHITE = 13
const WEEDS = 15
/** Cells of foliage2.webp come after them. */
const JUNGLE = 25
const BROAD = 26
const TREE_FERN = 27
const MARIGOLD = 28
const HYDRANGEA = 29
const HERBS = 31

interface Flora {
  /** Share of plants that are leafy rather than grass: in the open, and added under trees. */
  leafy: number
  shade: number
  /** Leafy plants, commonest first: picture, least and greatest height. */
  leaves: [cell: number, low: number, high: number][]
  grass: number[]
  tall: number
  /** Two kinds of flower, and how easily they come up. */
  flowers: [number, number]
  bloom: number
}
const FLORA: Record<RegionId, Flora> = {
  kasol: { leafy: 0.1, shade: 0.4, leaves: [[WEEDS, 0.26, 0.56], [FERN, 0.45, 0.9]], grass: [8, 9, 10], tall: 1, flowers: [PINK, WHITE], bloom: 0.86 },
  spiti: { leafy: 0.03, shade: 0, leaves: [[WEEDS, 0.16, 0.3]], grass: [8, DRY, DRY], tall: 0.62, flowers: [PINK, WHITE], bloom: 0.97 },
  sikkim: { leafy: 0.3, shade: 0.35, leaves: [[BROAD, 0.5, 1.15], [FERN, 0.45, 1], [TREE_FERN, 0.8, 1.9], [HERBS, 0.35, 0.8]], grass: [JUNGLE, 9, 10], tall: 1.15, flowers: [HYDRANGEA, WHITE], bloom: 0.88 },
  darjeeling: { leafy: 0.24, shade: 0.4, leaves: [[FERN, 0.45, 1], [HERBS, 0.35, 0.75], [TREE_FERN, 0.7, 1.6]], grass: [8, JUNGLE, 10], tall: 1.05, flowers: [HYDRANGEA, HYDRANGEA], bloom: 0.8 },
  meghalaya: { leafy: 0.34, shade: 0.3, leaves: [[BROAD, 0.5, 1.3], [TREE_FERN, 0.8, 2], [HERBS, 0.4, 0.9], [FERN, 0.5, 1]], grass: [JUNGLE, JUNGLE, 9], tall: 1.3, flowers: [WHITE, HYDRANGEA], bloom: 0.92 },
  munnar: { leafy: 0.22, shade: 0.3, leaves: [[HERBS, 0.35, 0.85], [BROAD, 0.4, 0.95], [FERN, 0.4, 0.8]], grass: [JUNGLE, 9, 8], tall: 1.1, flowers: [MARIGOLD, HYDRANGEA], bloom: 0.86 },
}

/** Grass, ferns, weeds and flowers beside the road, thickest at its edge. */
export function buildVerge(world: World, n: number): Float32Array {
  const p = newRoadPoint()
  const rnd = rngFrom(world.seed, n, 57)
  const seed = world.seed
  const s0 = n * VERGE_CHUNK
  world.at(s0 + VERGE_CHUNK / 2, p)
  const ox = Math.round(p.x)
  const oz = Math.round(p.z)
  const out: number[] = []
  for (let i = 0; i < TRIES; i++) {
    const s = s0 + rnd() * VERGE_CHUNK
    const side = rnd() < 0.5 ? -1 : 1
    const t = rnd()
    const pick = rnd()
    const size = rnd()
    const yaw = rnd() * 6.283
    const rank = rnd()
    const q = rnd()
    const away = 5.15 + t ** 1.45 * REACH
    world.at(s, p)
    const x = p.x + Math.cos(p.th) * side * away
    const z = p.z - Math.sin(p.th) * side * away
    // Grass grows in drifts, with bare earth between them near the road.
    const clump = noise2(x / 5.5, z / 5.5, seed + 90) + 0.5 * noise2(x / 1.7, z / 1.7, seed + 91)
    const bare = smoothstep(8.5, 5.2, away) * 0.6
    if (clump < -0.7 + bare) continue
    const h = world.height(x, z)
    if (world.lastDist < 5.1 || world.lastPad < 1.8 || world.lastPath < 1.1) continue
    if (Math.abs(x - world.centre(z)) < 31 + clump * 5 && h - world.floor(z) < 14) continue
    const steep = Math.hypot(world.height(x + 0.8, z) - h, world.height(x, z + 0.8) - h) / 0.8
    if (steep > 1.15 - 0.35 * size) continue
    // The gravel shoulder stands proud of the ground until it tucks in.
    const lip = away < 6.6 ? p.y - p.bank * side * away - 0.1 - Math.max(0, away - 5.1) : -1e9
    const y = Math.max(h, lip) - 0.03 - steep * 0.12
    const wood = world.forest(x, z)
    const dry = clamp(parched(seed, x, z) * 1.5 + (pick - 0.5) * 0.3, 0, 1)
    const flora = FLORA[world.journey.either(z, (size * 7.7) % 1).id]
    const cover = world.journey.coverAt(z)
    // Little finds a hold in the cold desert, and nothing under a snow bank.
    if (cover.bare > 0 && (rank * 3.7) % 1 < cover.bare * 0.72) continue
    if (away < 11 && world.drifts(z) > 0.04) continue
    const rail = world.track(s)
    if (rail !== null && Math.abs(side * away - rail) < 1.55) continue
    const bloom = noise2(x / 14, z / 14, seed + 92)
    let cell: number
    let tall: number
    if (q < flora.leafy + wood * flora.shade) {
      // Drifts of one kind, shading into the next; the later kinds want shelter.
      const n = flora.leaves.length * clamp(0.5 + 0.55 * noise2(x / 9, z / 9, seed + 94) + (pick - 0.5) * 0.7 + (wood - 0.5) * 0.3, 0, 0.999)
      const [c, low, high] = flora.leaves[Math.floor(n)]
      cell = c
      tall = low + size * size * (high - low)
    } else if (bloom > 0.22 && q > flora.bloom) {
      cell = flora.flowers[noise2(x / 40, z / 40, seed + 93) > 0 ? 0 : 1]
      tall = 0.35 + size * 0.3
    } else if (pick < dry * 0.75 * Math.min(1.3, cover.dry)) {
      cell = DRY
      tall = (0.4 + size * 0.5) * flora.tall
    } else {
      cell = flora.grass[Math.floor(pick * 2.999)]
      tall = (0.34 + size * size * 0.6) * flora.tall
    }
    // Trampled and grazed short at the very edge.
    tall *= (0.62 + 0.38 * smoothstep(5.4, 8.5, away)) * (0.8 + 0.35 * clamp(clump, 0, 1))
    out.push(x - ox, y, z - oz, tall, yaw, cell, dry, rank)
  }
  return new Float32Array(out)
}
