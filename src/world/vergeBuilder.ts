import { clamp, noise2, rngFrom, smoothstep } from './noise.ts'
import type { RegionId } from './regions.ts'
import { parched } from './tileBuilder.ts'
import { newRoadPoint, type World } from './World.ts'

/** Plants on one 128 m stretch of road. */
export const VERGE_CHUNK = 128
/** x (from the chunk's middle), y, z, size, yaw, picture, dryness, rank. */
export const VERGE_STRIDE = 8
const TRIES = 22000
const REACH = 40

/** Cells of the scanned sheet, verge_c, counted from the top left. */
const FERN = 7
const DRY = 11
const PINK = 12
const WHITE = 12
const DOCK = 13
const BUSH = 6
const WEEDS = 15
/** Cells of verge2_c come after them. */
const PLANTAIN = 16
const WIDE = 17
const SORREL = 18
const LILAC = 19
const NETTLE = 20
const TWIGS = 21
const YELLOW = 22
const THORN = 23
const HEATH = 24
const SAGE = 25
const PALMATE = 26
const FERNS = 27
const LONG = 28
const ORANGE = 29
const TALL = 31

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
  kasol: { leafy: 0.2, shade: 0.4, leaves: [[DOCK, 0.16, 0.3], [WEEDS, 0.26, 0.62], [BUSH, 0.4, 1], [FERN, 0.5, 1]], grass: [8, 10, 9], tall: 1, flowers: [PINK, WHITE], bloom: 0.62 },
  spiti: { leafy: 0.4, shade: 0, leaves: [[HEATH, 0.2, 0.5], [SAGE, 0.25, 0.6], [THORN, 0.4, 1.1]], grass: [HEATH, DRY, DRY], tall: 0.62, flowers: [PINK, YELLOW], bloom: 0.97 },
  sikkim: { leafy: 0.3, shade: 0.35, leaves: [[NETTLE, 0.4, 0.9], [FERNS, 0.4, 1], [FERN, 0.6, 1.4], [PLANTAIN, 0.4, 1], [FERNS, 0.6, 1.3], [PALMATE, 0.6, 1.4]], grass: [LONG, TALL, 9], tall: 1.15, flowers: [SORREL, LILAC], bloom: 0.88 },
  darjeeling: { leafy: 0.24, shade: 0.4, leaves: [[FERNS, 0.35, 0.8], [NETTLE, 0.35, 0.8], [WEEDS, 0.3, 0.7], [FERN, 0.6, 1.3], [FERNS, 0.5, 1.1], [PLANTAIN, 0.35, 0.8]], grass: [LONG, 8, TALL], tall: 1.05, flowers: [LILAC, WHITE], bloom: 0.82 },
  meghalaya: { leafy: 0.34, shade: 0.3, leaves: [[PLANTAIN, 0.4, 1.1], [FERNS, 0.45, 1.1], [WIDE, 0.4, 0.9], [PALMATE, 0.6, 1.6], [FERN, 0.7, 1.7]], grass: [LONG, TALL, 9], tall: 1.3, flowers: [WHITE, SORREL], bloom: 0.92 },
  munnar: { leafy: 0.22, shade: 0.3, leaves: [[NETTLE, 0.35, 0.85], [FERNS, 0.35, 0.8], [WIDE, 0.35, 0.8], [PALMATE, 0.5, 1.2], [TWIGS, 0.5, 1.1]], grass: [LONG, TALL, 8], tall: 1.1, flowers: [ORANGE, LILAC], bloom: 0.86 },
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
    const away = 5.15 + t ** 1.7 * REACH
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
    const stretch = world.stretch(z)
    const deep = Math.max(0, stretch)
    const open = Math.max(0, -stretch)
    const steep = Math.hypot(world.height(x + 0.8, z) - h, world.height(x, z + 0.8) - h) / 0.8
    // Under old trees ferns and moss cling to banks that are bare elsewhere.
    const cover = world.journey.coverAt(z)
    const holds = Math.max(deep, cover.lush * 0.95)
    if (steep > 1.15 - 0.35 * size + holds * 0.85) continue
    // The gravel shoulder stands proud of the ground until it tucks in.
    const lip = away < 6.6 ? p.y - p.bank * side * away - 0.1 - Math.max(0, away - 5.1) : -1e9
    const y = Math.max(h, lip) - 0.03 - steep * 0.12
    const wood = world.forest(x, z)
    const dry = clamp(parched(seed, x, z) * 1.5 + (pick - 0.5) * 0.3, 0, 1)
    const flora = FLORA[world.journey.either(z, (size * 7.7) % 1).id]
    // Little finds a hold in the cold desert, and nothing under a snow bank.
    if (cover.bare > 0 && (rank * 3.7) % 1 < cover.bare * 0.72) continue
    if (away < 11 && world.drifts(z) > 0.04) continue
    const rail = world.track(s)
    if (rail !== null && Math.abs(side * away - rail) < 1.55) continue
    const bloom = noise2(x / 14, z / 14, seed + 92)
    let cell: number
    let tall: number
    if (q < flora.leafy + Math.max(wood, deep) * flora.shade + holds * smoothstep(0.6, 1.1, steep) * 0.35) {
      // Drifts of one kind, shading into the next; the later kinds want shelter.
      const n = flora.leaves.length * clamp(0.5 + 0.55 * noise2(x / 9, z / 9, seed + 94) + (pick - 0.5) * 0.7 + (wood - 0.5) * 0.3 + deep * 0.3, 0, 0.999)
      const [c, low, high] = flora.leaves[Math.floor(n)]
      cell = c
      tall = low + size * size * (high - low)
    } else if (bloom > 0.22 - open * 0.45 && q > flora.bloom - open * 0.22) {
      cell = flora.flowers[noise2(x / 40, z / 40, seed + 93) > 0 ? 0 : 1]
      tall = flora.flowers[0] === PINK ? 0.2 + size * 0.2 : 0.35 + size * 0.3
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
