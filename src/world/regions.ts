import type { WeatherKind } from '../core/climate.ts'
import { clamp, lerp, smoothstep } from './noise.ts'

/** Yellow, violet, pink and white: buttercups, asters, primulas and anemones. */
const ALPINE: Skin['petals'] = [[0.62, 0.43, 0.035], [0.3, 0.2, 0.52], [0.55, 0.2, 0.33], [0.56, 0.56, 0.52]]

/** Regions in the order the road meets them. After the last it comes round to the first. */
export const REGION_IDS = ['kasol', 'spiti', 'sikkim', 'darjeeling', 'meghalaya', 'munnar'] as const
export type RegionId = (typeof REGION_IDS)[number]

export type SiteKind =
  | 'cafe_deodar' | 'cafe_river' | 'guesthouse' | 'home_brown' | 'home_blue' | 'bridge' | 'prayer_flags' | 'woodpile'
  | 'home_spiti' | 'gompa' | 'chorten' | 'home_sikkim' | 'monastery' | 'darchog'
  | 'cottage' | 'tea_factory' | 'station' | 'home_khasi' | 'root_bridge' | 'home_kerala' | 'stall'
  | Halt
/** Places beside the open road where a rider might stop. */
export type Halt = 'chai_stall' | 'dhaba' | 'temple' | 'viewpoint'
export type TreeKind = 'deodar1' | 'deodar2' | 'pine1' | 'birch1' | 'broad1' | 'euc1' | 'bamboo1' | 'palm1' | 'broad2'

/** Buildings somebody lives or works in: lit after dark, and heard by day. */
export const HOMELY = new Set<string>([
  'cafe_deodar', 'cafe_river', 'guesthouse', 'home_brown', 'home_blue', 'home_spiti', 'gompa', 'home_sikkim', 'monastery',
  'cottage', 'tea_factory', 'station', 'home_khasi', 'home_kerala', 'stall', 'chai_stall', 'dhaba', 'temple',
])

/** The shape of the land. Every value blends smoothly from one region to the next. */
export interface Land {
  /** Rise of the valley wall per metre, and how far from midstream it begins. */
  steep: number
  valley: number
  /** Height at which the wall eases off, and by how much. */
  ridge: number
  ease: number
  /** Size of the big folds and of the small ones. */
  hills: number
  ripples: number
  /** Height of the far mountains, and how far they are sunk. */
  peaks: number
  base: number
  /** Height in metres of the scarp that rims the valley. */
  cliff: number
}

/** What covers the land. These blend too. */
export interface Cover {
  /** Shifts the forest noise: below -1 there is none, above 1 it is unbroken. */
  woods: number
  /** Share of lone trees in open ground, and of trees along the water. */
  stray: number
  bank: number
  treeline: number
  /** Heights above the river where bare rock and then snow take over. */
  crest: number
  snowline: number
  /** Scree and dust instead of turf, 0-1. */
  bare: number
  /** How far greenery climbs onto slopes that would be rock elsewhere, 0-1. */
  lush: number
  /** Tea gardens, 0-1. */
  tea: number
  /** How dry the grass looks. */
  dry: number
  /** How strongly the valley goes by turns from deep wood to open meadow, 0-1. */
  turns: number
}

export interface Colours {
  meadow: number
  grassDry: number
  forestFloor: number
  soil: number
  rock: number
  rockDark: number
  snow: number
  water: number
  pebble: number
  tea: number
}

/** How the region sits in the air: read by the sky, haze, water and rock shaders. */
export interface Air {
  haze: number
  /** How much air lies between here and the mountains on the horizon, for the haze near by. */
  yonder: number
  /** 1 where Kangchenjunga stands over the road. */
  massif: number
  /** How high above the river land more than a few kilometres off may stand: low where the next region's peaks would be out of place. */
  low: number
  moss: number
  /** River colours, deep and shallow. */
  deep: [number, number, number]
  shoal: [number, number, number]
  /** Colour cast of the light on land and haze. */
  cast: [number, number, number]
  /** Cloud lying on the mountainsides on a fair day: metres above the river, depth, and how much. */
  banks: [number, number, number]
}

type Hue = [number, number, number]
/** The real colours of the ground (linear), which the scans are brought to, whatever broad colour the hillside is painted. */
export interface Skin {
  stone: Hue
  earth: Hue
  /** Forest seen from across the valley. */
  canopy: Hue
  /** Four kinds of flower that drift through open grass, and how freely. */
  petals: [Hue, Hue, Hue, Hue]
  bloom: number
  /** Beds of old sea floor striping the hills, 0-1. */
  beds: number
}

export interface Region {
  id: RegionId
  name: string
  state: string
  /** Shown on its card and on arrival. */
  line: string
  altitude: number
  land: Land
  cover: Cover
  colours: Colours
  air: Air
  skin: Skin
  /** Share of steep cuttings where the living rock shows, and which kinds, for a high bank. */
  crags: { share: number; kinds: ('ledge' | 'crag' | 'slab')[] }
  weather: Record<WeatherKind, number>
  /** Model files wanted besides the ones that are always loaded. */
  kits: string[]
  /** Needs the second sheet of leaves: broadleaf, eucalyptus, bamboo, palm and tea. */
  south: boolean
  /** `grove` comes up in stands of its own; `tea` is planted to shade the bushes. */
  trees: { wet: TreeKind; low: TreeKind; main: TreeKind[]; grove?: TreeKind; tea?: TreeKind }
  homes: [SiteKind, SiteKind]
  /** Share of hillsides, 128 m square, with a hamlet on them. */
  hamlets: number
  /** What turns up beside the road between villages, commonest first. */
  halts: SiteKind[]
  village: { river: SiteKind[]; hill: SiteKind[]; gate: SiteKind | null; crossing: SiteKind | null }
  road: {
    /** Chances, when a stretch of road is planned: down to the river, a stack of hairpins, a village on the slope. */
    river: number
    stack: number
    terrace: number
    /** The height above the river it likes to keep between. */
    low: number
    high: number
    broken: number
  }
  /** Water beside or across the road, per kilometre. */
  falls: number
  fords: number
  /** Great falls on the far walls, 0-1. */
  plumes: number
  snowWalls: number
  rails: boolean
}

export const REGIONS: Record<RegionId, Region> = {
  kasol: {
    id: 'kasol', name: 'Parvati Valley', state: 'Himachal Pradesh', line: 'Deodar forest, a cold green river, and chai at Kasol', altitude: 1640,
    land: { steep: 0.6, valley: 58, ridge: 470, ease: 0.28, hills: 40, ripples: 21, peaks: 620, base: 260, cliff: 0 },
    cover: { woods: 0.1, stray: 0.05, bank: 0, treeline: 470, crest: 520, snowline: 690, bare: 0, lush: 0, tea: 0, dry: 1, turns: 1 },
    colours: { meadow: 0x5f7434, grassDry: 0x8f8253, forestFloor: 0x4c4a31, soil: 0x86705a, rock: 0x8c8883, rockDark: 0x635f60, snow: 0xf4f3f2, water: 0x5d8580, pebble: 0x8d887d, tea: 0x4a6a2c },
    air: { haze: 1, yonder: 0.27, massif: 0, low: 1e5, moss: 1, deep: [0.022, 0.122, 0.122], shoal: [0.115, 0.215, 0.195], cast: [1, 1, 1], banks: [235, 150, 0.52] },
    skin: { stone: [0.15, 0.14, 0.126], earth: [0.15, 0.124, 0.096], canopy: [0.03, 0.04, 0.029], petals: ALPINE, bloom: 1, beds: 0 },
    crags: { share: 0.8, kinds: ['ledge', 'crag', 'slab'] },
    weather: { clear: 0.66, mist: 0.16, rain: 0.12, snow: 0.06, wet: 0 },
    kits: [], south: false,
    trees: { wet: 'birch1', low: 'pine1', main: ['deodar1', 'deodar2'], grove: 'birch1' },
    homes: ['home_brown', 'home_blue'],
    hamlets: 0.16,
    halts: ['chai_stall', 'viewpoint', 'temple', 'chai_stall', 'dhaba'],
    village: {
      river: ['cafe_river', 'cafe_deodar', 'cafe_river', 'home_blue', 'guesthouse'],
      hill: ['guesthouse', 'home_brown', 'cafe_deodar', 'home_blue', 'home_brown'],
      gate: 'prayer_flags', crossing: 'bridge',
    },
    road: { river: 0.72, stack: 0.7, terrace: 0, low: 62, high: 170, broken: 1 },
    falls: 1, fords: 0, plumes: 0, snowWalls: 0, rails: false,
  },
  spiti: {
    id: 'spiti', name: 'Spiti', state: 'Himachal Pradesh', line: 'High cold desert, snow walls, and gompas on bare hills', altitude: 3640,
    land: { steep: 0.56, valley: 68, ridge: 500, ease: 0.2, hills: 54, ripples: 30, peaks: 780, base: 300, cliff: 34 },
    cover: { woods: -2.4, stray: 0, bank: 0.16, treeline: 60, crest: 300, snowline: 520, bare: 0.9, lush: 0, tea: 0, dry: 1.7, turns: 0 },
    colours: { meadow: 0x7c7550, grassDry: 0xa38f65, forestFloor: 0x7d6a4c, soil: 0xa08870, rock: 0xa3917e, rockDark: 0x786c68, snow: 0xf6f5f4, water: 0x6f8f93, pebble: 0xa39c90, tea: 0x4a6a2c },
    air: { haze: 0.5, yonder: 0.2, massif: 0, low: 1e5, moss: 0, deep: [0.05, 0.12, 0.13], shoal: [0.21, 0.23, 0.2], cast: [1.05, 0.99, 0.93], banks: [430, 180, 0.42] },
    skin: { stone: [0.262, 0.211, 0.163], earth: [0.232, 0.178, 0.124], canopy: [0.07, 0.066, 0.034], petals: ALPINE, bloom: 0.15, beds: 1 },
    crags: { share: 0.5, kinds: ['crag', 'ledge', 'slab'] },
    weather: { clear: 0.84, mist: 0.02, rain: 0.02, snow: 0.12, wet: 0 },
    kits: ['spiti'], south: true,
    trees: { wet: 'broad2', low: 'broad2', main: ['broad2'] },
    homes: ['home_spiti', 'home_spiti'],
    hamlets: 0.045,
    halts: ['chai_stall', 'chorten', 'viewpoint', 'dhaba', 'chorten'],
    village: {
      river: ['home_spiti', 'chorten', 'home_spiti', 'home_spiti', 'chorten'],
      hill: ['home_spiti', 'gompa', 'home_spiti', 'home_spiti', 'home_spiti'],
      gate: 'prayer_flags', crossing: 'bridge',
    },
    road: { river: 0.5, stack: 0.72, terrace: 0.12, low: 80, high: 225, broken: 1.8 },
    falls: 0, fords: 0.75, plumes: 0, snowWalls: 1, rails: false,
  },
  sikkim: {
    id: 'sikkim', name: 'North Sikkim', state: 'Sikkim', line: 'The Teesta gorge, waterfalls, and monasteries in the cloud', altitude: 1510,
    land: { steep: 0.73, valley: 56, ridge: 560, ease: 0.3, hills: 36, ripples: 24, peaks: 560, base: 230, cliff: 48 },
    cover: { woods: 0.55, stray: 0.16, bank: 0.1, treeline: 520, crest: 610, snowline: 740, bare: 0, lush: 0.75, tea: 0, dry: 0.3, turns: 0.7 },
    colours: { meadow: 0x4c6630, grassDry: 0x74783f, forestFloor: 0x3b4227, soil: 0x6d5c48, rock: 0x7c7d78, rockDark: 0x53554f, snow: 0xf4f4f5, water: 0x4f8c86, pebble: 0x8a8a84, tea: 0x466a2a },
    air: { haze: 1.5, yonder: 0.13, massif: 0, low: 1e5, moss: 1.5, deep: [0.02, 0.115, 0.112], shoal: [0.12, 0.19, 0.165], cast: [0.95, 1.01, 1.0], banks: [230, 220, 0.74] },
    skin: { stone: [0.112, 0.112, 0.108], earth: [0.108, 0.086, 0.062], canopy: [0.02, 0.036, 0.02], petals: [[0.55, 0.2, 0.33], [0.3, 0.2, 0.52], [0.55, 0.2, 0.33], [0.56, 0.56, 0.52]], bloom: 0.7, beds: 0 },
    crags: { share: 0.85, kinds: ['crag', 'ledge', 'slab'] },
    weather: { clear: 0.42, mist: 0.3, rain: 0.26, snow: 0.02, wet: 0 },
    kits: ['sikkim', 'spiti'], south: true,
    trees: { wet: 'bamboo1', low: 'broad2', main: ['broad1', 'broad2', 'deodar1'], grove: 'bamboo1' },
    homes: ['home_sikkim', 'home_sikkim'],
    hamlets: 0.09,
    halts: ['chai_stall', 'viewpoint', 'chorten', 'chai_stall', 'darchog'],
    village: {
      river: ['home_sikkim', 'stall', 'home_sikkim', 'darchog', 'home_sikkim'],
      hill: ['home_sikkim', 'monastery', 'chorten', 'home_sikkim', 'darchog'],
      gate: 'prayer_flags', crossing: 'bridge',
    },
    road: { river: 0.5, stack: 0.85, terrace: 0.2, low: 90, high: 240, broken: 1.3 },
    falls: 1.1, fords: 0.1, plumes: 0.35, snowWalls: 0, rails: false,
  },
  darjeeling: {
    id: 'darjeeling', name: 'Darjeeling', state: 'West Bengal', line: 'Tea gardens, the toy train, and Kangchenjunga at sunrise', altitude: 1980,
    land: { steep: 0.52, valley: 58, ridge: 300, ease: 0.34, hills: 46, ripples: 12, peaks: 170, base: 95, cliff: 0 },
    cover: { woods: -0.1, stray: 0.05, bank: 0.05, treeline: 700, crest: 5000, snowline: 9000, bare: 0, lush: 0.85, tea: 0.85, dry: 0.35, turns: 0 },
    colours: { meadow: 0x576c36, grassDry: 0x7f8043, forestFloor: 0x3d4428, soil: 0x7d6148, rock: 0x7f7b72, rockDark: 0x57554d, snow: 0xf4f4f5, water: 0x5d8580, pebble: 0x8d887d, tea: 0x4a6532 },
    air: { haze: 1.7, yonder: 0.06, massif: 1, low: 1e5, moss: 1.3, deep: [0.035, 0.1, 0.085], shoal: [0.15, 0.18, 0.14], cast: [1, 1, 1.02], banks: [20, 110, 0.84] },
    skin: { stone: [0.13, 0.122, 0.106], earth: [0.142, 0.104, 0.07], canopy: [0.022, 0.036, 0.02], petals: [[0.56, 0.56, 0.52], [0.3, 0.22, 0.5], [0.4, 0.26, 0.5], [0.56, 0.56, 0.52]], bloom: 0.4, beds: 0 },
    crags: { share: 0.45, kinds: ['ledge', 'slab', 'slab'] },
    weather: { clear: 0.46, mist: 0.4, rain: 0.14, snow: 0, wet: 0 },
    kits: ['darjeeling'], south: true,
    trees: { wet: 'bamboo1', low: 'broad2', main: ['deodar2', 'deodar1', 'broad1'], tea: 'broad2' },
    homes: ['cottage', 'cottage'],
    hamlets: 0.13,
    halts: ['chai_stall', 'viewpoint', 'chai_stall', 'temple', 'viewpoint'],
    village: {
      river: ['cottage', 'stall', 'cottage', 'cottage', 'stall'],
      hill: ['station', 'cottage', 'tea_factory', 'cottage', 'cottage'],
      gate: null, crossing: 'bridge',
    },
    road: { river: 0.16, stack: 0.55, terrace: 0.6, low: 95, high: 230, broken: 0.8 },
    falls: 0.1, fords: 0, plumes: 0, snowWalls: 0, rails: true,
  },
  meghalaya: {
    id: 'meghalaya', name: 'Khasi Hills', state: 'Meghalaya', line: 'Gorges, great falls, and the wettest cloud on earth', altitude: 1290,
    land: { steep: 0.74, valley: 60, ridge: 345, ease: 0.66, hills: 24, ripples: 17, peaks: 70, base: 45, cliff: 105 },
    cover: { woods: 0.15, stray: 0.07, bank: 0.2, treeline: 900, crest: 9000, snowline: 9000, bare: 0, lush: 1, tea: 0, dry: 0.25, turns: 0.5 },
    colours: { meadow: 0x526f34, grassDry: 0x7c8a40, forestFloor: 0x3a4526, soil: 0x7a5a42, rock: 0x6d6b62, rockDark: 0x47463f, snow: 0xf4f4f5, water: 0x557f74, pebble: 0x807d72, tea: 0x466a2a },
    air: { haze: 1.9, yonder: 0.12, massif: 0, low: 1e5, moss: 1.8, deep: [0.02, 0.085, 0.07], shoal: [0.13, 0.165, 0.115], cast: [0.94, 1.01, 0.98], banks: [30, 130, 0.8] },
    skin: { stone: [0.118, 0.112, 0.094], earth: [0.15, 0.092, 0.056], canopy: [0.022, 0.042, 0.018], petals: [[0.56, 0.56, 0.52], [0.3, 0.2, 0.52], [0.55, 0.2, 0.33], [0.56, 0.56, 0.52]], bloom: 0.35, beds: 0 },
    crags: { share: 0.75, kinds: ['ledge', 'ledge', 'slab'] },
    weather: { clear: 0.24, mist: 0.34, rain: 0.42, snow: 0, wet: 0 },
    kits: ['meghalaya'], south: true,
    trees: { wet: 'palm1', low: 'broad2', main: ['broad1', 'pine1', 'broad2'], grove: 'bamboo1' },
    homes: ['home_khasi', 'home_khasi'],
    hamlets: 0.09,
    halts: ['chai_stall', 'viewpoint', 'chai_stall', 'viewpoint', 'dhaba'],
    village: {
      river: ['home_khasi', 'stall', 'home_khasi', 'home_khasi', 'stall'],
      hill: ['home_khasi', 'home_khasi', 'stall', 'home_khasi', 'home_khasi'],
      gate: null, crossing: 'root_bridge',
    },
    road: { river: 0.42, stack: 0.5, terrace: 0.3, low: 95, high: 185, broken: 1.2 },
    falls: 1.0, fords: 0.15, plumes: 1, snowWalls: 0, rails: false,
  },
  munnar: {
    id: 'munnar', name: 'Munnar', state: 'Kerala', line: 'Rolling tea, tall eucalyptus, and the first smell of monsoon', altitude: 1530,
    land: { steep: 0.45, valley: 60, ridge: 240, ease: 0.34, hills: 48, ripples: 9, peaks: 190, base: 105, cliff: 0 },
    cover: { woods: -0.3, stray: 0.05, bank: 0.12, treeline: 700, crest: 420, snowline: 9000, bare: 0, lush: 0.9, tea: 1, dry: 0.4, turns: 0 },
    colours: { meadow: 0x5b7237, grassDry: 0x8a8a44, forestFloor: 0x46492a, soil: 0x99583a, rock: 0x7d766c, rockDark: 0x59524c, snow: 0xf4f4f5, water: 0x627f6c, pebble: 0x8a8375, tea: 0x526c33 },
    air: { haze: 1.35, yonder: 0.13, massif: 0, low: 420, moss: 1.2, deep: [0.04, 0.085, 0.055], shoal: [0.17, 0.165, 0.1], cast: [1.02, 1.02, 0.95], banks: [40, 110, 0.7] },
    skin: { stone: [0.122, 0.11, 0.1], earth: [0.19, 0.092, 0.05], canopy: [0.026, 0.042, 0.018], petals: [[0.62, 0.33, 0.03], [0.26, 0.2, 0.55], [0.26, 0.2, 0.55], [0.56, 0.56, 0.52]], bloom: 0.5, beds: 0 },
    crags: { share: 0.4, kinds: ['slab', 'crag', 'slab'] },
    weather: { clear: 0.5, mist: 0.24, rain: 0.26, snow: 0, wet: 0 },
    kits: ['munnar', 'darjeeling'], south: true,
    trees: { wet: 'palm1', low: 'broad2', main: ['euc1', 'euc1', 'broad1'], tea: 'euc1' },
    homes: ['home_kerala', 'home_kerala'],
    hamlets: 0.09,
    halts: ['chai_stall', 'viewpoint', 'temple', 'chai_stall', 'dhaba'],
    village: {
      river: ['home_kerala', 'stall', 'home_kerala', 'home_kerala', 'stall'],
      hill: ['home_kerala', 'tea_factory', 'stall', 'home_kerala', 'home_kerala'],
      gate: null, crossing: 'bridge',
    },
    road: { river: 0.2, stack: 0.4, terrace: 0.55, low: 85, high: 190, broken: 0.7 },
    falls: 0.3, fords: 0, plumes: 0.12, snowWalls: 0, rails: false,
  },
}

/** Metres of valley per region: about nine kilometres of road. */
export const SPAN = 7700
/** One region turns into the next over this many metres of valley, about two kilometres of road. */
export const BLEND = 1700

const LAND_KEYS = Object.keys(REGIONS.kasol.land) as (keyof Land)[]
const COVER_KEYS = Object.keys(REGIONS.kasol.cover) as (keyof Cover)[]

/** Where along the valley each region lies. The land, the road, the plants and the sky all ask the same question here. */
export class Journey {
  /** The answer to the last `at`: region a turning into region b, t of the way. */
  a: Region
  b: Region
  t = 0
  private z = NaN
  private lz = NaN
  private cz = NaN
  private land: Land = { ...REGIONS.kasol.land }
  private cover: Cover = { ...REGIONS.kasol.cover }

  constructor(readonly start: number) {
    this.a = this.b = this.region(0)
  }

  region(n: number): Region {
    return REGIONS[REGION_IDS[(((Math.max(0, n) + this.start) % 6) + 6) % 6]]
  }

  at(z: number): this {
    if (z === this.z) return this
    this.z = z
    const k = Math.round(z / SPAN)
    const d = z - k * SPAN
    if (k >= 1 && Math.abs(d) < BLEND / 2) {
      this.a = this.region(k - 1)
      this.b = this.region(k)
      this.t = smoothstep(-BLEND / 2, BLEND / 2, d)
    } else {
      this.a = this.b = this.region(Math.floor(z / SPAN))
      this.t = 0
    }
    return this
  }

  /** The region that has the upper hand here. */
  main(z: number): Region {
    this.at(z)
    return this.t > 0.5 ? this.b : this.a
  }

  /** For things that are either one or the other: `pick` from 0 to 1 decides, so both mix along the border. */
  either(z: number, pick: number): Region {
    this.at(z)
    return pick < this.t ? this.b : this.a
  }

  /** How strongly a number from the region tables applies here. */
  mix(z: number, f: (r: Region) => number): number {
    this.at(z)
    return this.t === 0 ? f(this.a) : lerp(f(this.a), f(this.b), this.t)
  }

  landAt(z: number): Land {
    if (z === this.lz) return this.land
    this.lz = z
    this.at(z)
    for (const k of LAND_KEYS) this.land[k] = this.t === 0 ? this.a.land[k] : lerp(this.a.land[k], this.b.land[k], this.t)
    return this.land
  }

  coverAt(z: number): Cover {
    if (z === this.cz) return this.cover
    this.cz = z
    this.at(z)
    for (const k of COVER_KEYS) {
      // Lines set out of reach would otherwise sweep down through the hills in the first few metres.
      this.cover[k] = this.t === 0 ? this.a.cover[k] : lerp(Math.min(this.a.cover[k], 1500), Math.min(this.b.cover[k], 1500), this.t)
    }
    return this.cover
  }

  /** Regions whose models should be at hand for somebody at z who can see `ahead` metres on. */
  wanted(z: number, ahead: number): Region[] {
    const out: Region[] = []
    for (const q of [z - 900, z, z + ahead / 2, z + ahead]) {
      this.at(q)
      for (const r of [this.a, this.b]) if (!out.includes(r)) out.push(r)
    }
    return out
  }
}

const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4))
export type RGB = [number, number, number]
export const linear = (hex: number): RGB => [lin(((hex >> 16) & 255) / 255), lin(((hex >> 8) & 255) / 255), lin((hex & 255) / 255)]

type Paint = Record<keyof Colours, RGB>
const PAINTS = Object.fromEntries(REGION_IDS.map((id) => [id, Object.fromEntries(Object.entries(REGIONS[id].colours).map(([k, v]) => [k, linear(v)])) as Paint])) as Record<RegionId, Paint>
const COLOUR_KEYS = Object.keys(REGIONS.kasol.colours) as (keyof Colours)[]
const blended = Object.fromEntries(COLOUR_KEYS.map((k) => [k, [0, 0, 0]])) as unknown as Paint

/** Linear colours for the ground at z. The object is reused by the next call. */
export function paintAt(j: Journey, z: number): Paint {
  j.at(z)
  if (j.t === 0) return PAINTS[j.a.id]
  const a = PAINTS[j.a.id]
  const b = PAINTS[j.b.id]
  const t = clamp(j.t, 0, 1)
  for (const k of COLOUR_KEYS) for (let i = 0; i < 3; i++) blended[k][i] = lerp(a[k][i], b[k][i], t)
  return blended
}
