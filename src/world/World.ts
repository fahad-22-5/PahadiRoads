import { clamp, lerp, mulberry, noise2, smoothstep, wrapAngle } from './noise.ts'
import { Journey, type SiteKind, SPAN } from './regions.ts'

/**
 * The world is a valley that winds forever along +z. The road is a line drawn
 * across the valley wall by a "surveyor" that follows the contour at a chosen
 * grade, so bends, cliffs and drops come from the landform itself. The terrain
 * is then cut and filled around the finished road.
 *
 * Conventions: heading th => forward (sin th, cos th). Positive curvature and
 * positive lateral offset are both to the LEFT of travel.
 */
export const STEP = 2
export const ROAD_HALF = 3.5
export const SHOULDER = 5
export const CORRIDOR = 8
const SINK = 0.5
const CUT_SLOPE = 1.55
const FILL_SLOPE = 1.05
const HASH = 40
const KEEP_APART = 38
/** Half-width of the river ribbon, and how high it stands above the valley floor. */
export const RIVER_HALF = 24
export const RIVER_LEVEL = 2.4
/** The road keeps about this far from midstream when it runs beside the river. */
const RIVERSIDE = 54
const BRIDGE_HALF = 31
/** The railway stays this far from the middle of the road, and may change sides this often. */
export const RAIL_OFF = 6.05
const RAIL_RUN = 620

interface Leg {
  len: number
  grade: number
  hairpin: boolean
  climb: number
  /** 'down' drops to the valley floor; 'run' follows the bank past a village; 'terrace' is a village on the slope. */
  river?: 'down' | 'run' | 'terrace'
}

/** A placed building or landmark. Its pad levels the ground, so terrain and model always agree. */
export interface Site {
  i: number
  kind: SiteKind | null
  x: number
  y: number
  z: number
  yaw: number
  /** Half extents of the levelled pad; 0 when the ground is left alone. */
  hw: number
  hd: number
  /** A trodden path to this point, if any. */
  px?: number
  pz?: number
  /** Running water: 'falls' come down to the roadside, a 'ford' runs across it. */
  water?: 'falls' | 'ford'
  /** The water's course from top to bottom, x and z in turn. */
  course?: number[]
}

const FOOTPRINT: Partial<Record<SiteKind, [number, number]>> = {
  cafe_deodar: [5, 4.8], cafe_river: [4.3, 4.8], guesthouse: [5, 4.5], home_brown: [3.8, 3.7], home_blue: [3.8, 3.7],
  home_spiti: [4.6, 4], gompa: [6.6, 5.6], chorten: [2.2, 2.2], home_sikkim: [4.2, 4], monastery: [6.4, 5.8], darchog: [3.4, 1.2],
  cottage: [4.8, 4.2], tea_factory: [8.6, 5.4], station: [6.2, 3.4], home_khasi: [4.2, 3.8], home_kerala: [4.8, 4.2], stall: [2.6, 2.2],
  chai_stall: [2.9, 2.6], dhaba: [5, 4.2], temple: [2.6, 2.6], viewpoint: [4.4, 3.3],
}

/** The practice road: flat, dead straight and empty, with a hill at the end of every lap. */
export const SCHOOL_LAP = 2200
export const HILL_AT = 1900
export const HILL_LEN = 300
const HILL_GRADE = 0.07
/** How high the practice road has climbed by z. */
function school(z: number) {
  const lap = Math.floor(z / SCHOOL_LAP)
  const t = z - lap * SCHOOL_LAP - HILL_AT
  // The height gained while the slope eases in or out over `w` metres.
  const ease = (x: number, w: number) => {
    const u = clamp(x / w, 0, 1)
    return w * (u * u * u - (u * u * u * u) / 2) + Math.max(0, x - w)
  }
  const top = ease(HILL_LEN, 60) - ease(60, 60)
  return HILL_GRADE * (lap * top + ease(t, 60) - ease(t - HILL_LEN + 60, 60))
}
/** Where the practice road begins. */
export function schoolRoad(seed: number): GenState {
  const g: GenState = {
    i: 0, x: RIVERSIDE, z: 0, y: 0, th: 0, k: 0, grade: 0, dir: 1, bias: 0, biasRate: 0, turning: 0, entryTh: 0, legS: 0,
    legs: [{ len: Infinity, grade: 0, hairpin: false, climb: 1, river: 'run' }], rng: 1, school: true,
  }
  g.y = new World(seed, g).macro(g.x, 0)
  return g
}

/** Everything needed to resume generation from a point. JSON-serialisable. */
export interface GenState {
  i: number
  x: number
  z: number
  y: number
  th: number
  k: number
  grade: number
  dir: number
  bias: number
  biasRate: number
  turning: number
  /** Heading when the current hairpin began. */
  entryTh: number
  legS: number
  legs: Leg[]
  rng: number
  /** Sample at which the last village ended. */
  riverEnd?: number
  /** The last stretch of the journey that had its riverside village. */
  riverIn?: number
  /** Which region the journey began in. */
  start?: number
  /** Sample at which the last wayside stop was built, and how many there have been. */
  halt?: number
  halts?: number
  /** Hairpins counted so far. */
  bends?: number
  /** This is the practice road. */
  school?: boolean
}

export interface RoadPoint {
  x: number
  y: number
  z: number
  th: number
  k: number
  grade: number
  bank: number
}

export const newRoadPoint = (): RoadPoint => ({ x: 0, y: 0, z: 0, th: 0, k: 0, grade: 0, bank: 0 })

export class World {
  readonly seed: number
  readonly journey: Journey
  gen: GenState
  /** Index of the first stored sample; sample n lives at array slot n - base. */
  base: number
  xs: number[] = []
  ys: number[] = []
  zs: number[] = []
  ths: number[] = []
  ks: number[] = []
  gs: number[] = []
  bs: number[] = []
  checkpoints: GenState[] = []
  /** Distance to the nearest road and its level, set by height(). */
  lastDist = 999
  lastRoadY = 0
  lastNatural = 0
  /** Distance outside the nearest building pad, and to the nearest footpath. */
  lastPad = 999
  lastPath = 999
  /** The same for running water, which counts as a path too. */
  lastWater = 999
  sites: Site[] = []
  /** Distances along the road at which a stream crosses it. */
  fords: number[] = []
  /** Speed breakers, as distances along the road. */
  bumps: number[] = []
  /** Where each hairpin begins, and its number. */
  hairpins: { s: number; n: number; left: boolean }[] = []
  private siteCells = new Map<string, Site[]>()
  private cells = new Map<string, number[]>()
  private bank = 0
  private readonly practice: boolean

  constructor(seed: number, resume?: GenState, start = 0) {
    this.practice = !!resume?.school
    this.seed = seed | 0
    this.journey = new Journey(resume ? (resume.start ?? 0) : start)
    if (resume) this.gen = structuredClone(resume)
    else {
      const y = this.floor(0) + 74
      let lo = 60
      let hi = 700
      const c = this.centre(0)
      for (let n = 0; n < 40; n++) {
        const m = (lo + hi) / 2
        if (this.macro(c + m, 0) < y) lo = m
        else hi = m
      }
      this.gen = {
        i: 0, x: c + lo, z: 0, y, th: 0, k: 0, grade: 0, dir: 1, bias: 0, biasRate: 0,
        turning: 0, entryTh: 0, legS: 0, legs: this.journey.region(0).road.terrace > 0.5 ? [
          { len: 200, grade: 0.012, hairpin: false, climb: 1 },
          { len: 420, grade: 0.002, hairpin: false, climb: 1, river: 'terrace' },
          { len: 420, grade: 0.045, hairpin: false, climb: 1 },
        ] : [
          { len: 240, grade: 0.004, hairpin: false, climb: 1 },
          { len: 2600, grade: -0.058, hairpin: false, climb: -1, river: 'down' },
          { len: 720, grade: 0, hairpin: false, climb: 1, river: 'run' },
          { len: 520, grade: 0.055, hairpin: false, climb: 1 },
        ], rng: this.seed ^ 0x51ed27, start,
      }
      this.gen.th = this.wantedHeading(this.gen, 0.012)
    }
    this.base = this.gen.i
  }

  // ---------------------------------------------------------------- landform

  centre(z: number) {
    if (this.practice) return 9 * noise2(z / 260, 0.5, this.seed + 1)
    return 300 * noise2(z / 2600, 0.5, this.seed + 1) + 80 * noise2(z / 880, 7.5, this.seed + 2)
  }

  floor(z: number) {
    if (this.practice) return school(z)
    return 60 * noise2(z / 4200, 3.5, this.seed + 3)
  }

  waterLevel(z: number) {
    return this.floor(z) + RIVER_LEVEL
  }

  /** Mountain shape without fine detail. The road is surveyed on this. */
  macro(x: number, z: number) {
    const s = this.seed
    const u = x - this.centre(z)
    const au = Math.abs(u)
    const side = u > 0 ? 0 : 91.7
    const L = this.journey.landAt(z)
    const t = au - L.valley
    const wall = (t + Math.sqrt(t * t + 2000)) * 0.5
    const steep = L.steep + 0.12 * noise2(z / 1300, side + 0.5, s + 4)
    let h = this.floor(z) + wall * steep
    if (au < 24) h -= 4.4 * (1 - smoothstep(8 + 2.5 * noise2(z / 38, side + 2.5, s + 8), 23, au))
    const over = wall - L.ridge
    if (over > -200) h -= L.ease * (over + Math.sqrt(over * over + 9000)) * 0.5
    if (L.cliff > 1) h += L.cliff * smoothstep(0, 24, wall - this.scarp(z, side))
    const a = smoothstep(40, 230, au)
    if (a > 0) {
      const wild = 0.75 + 0.6 * noise2(z / 950, side + 4.5, s + 5)
      h += a * wild * (L.hills * noise2(z / 270, au / 800 + side, s + 6) + L.ripples * noise2(z / 125, au / 330 + side, s + 7))
    }
    const p = smoothstep(430, 1800, au)
    if (p > 0) {
      let amp = 1
      let f = 1 / 1250
      let r = 0
      for (let o = 0; o < 4; o++) {
        const n = 1 - Math.abs(noise2(x * f + 13.1 * o, z * f - 7.7 * o, s + 20 + o))
        r += n * n * amp
        amp *= 0.48
        f *= 2.07
      }
      h += p * (r * L.peaks - L.base)
    }
    return h
  }

  /** How far up the valley wall the scarp stands. */
  private scarp(z: number, side: number) {
    return 312 + 62 * noise2(z / 310, side + 6.5, this.seed + 9) + 14 * noise2(z / 60, side + 2.5, this.seed + 10)
  }

  /** The lip of the scarp at z, as an offset from midstream. `side` is 1 for the left bank. */
  brink(z: number, side: 1 | -1) {
    const w = this.scarp(z, side > 0 ? 0 : 91.7) + 24
    // Undoes the soft foot of the valley wall.
    return side * (w - 500 / w + this.journey.landAt(z).valley)
  }

  detail(x: number, z: number, cell: number) {
    let d = 0
    if (cell < 20) d += 2.6 * noise2(x / 41, z / 41, this.seed + 40)
    if (cell < 7) d += 1.0 * noise2(x / 13, z / 13, this.seed + 41)
    if (cell < 3) d += 0.35 * noise2(x / 5, z / 5, this.seed + 42)
    // Calmer near the river so banks never dip below the water.
    return d * lerp(0.3, 1, smoothstep(18, 60, Math.abs(x - this.centre(z))))
  }

  /** What sort of stretch this is: 1 where great trees close over the road, -1 where the forest opens on a flower meadow. */
  stretch(z: number) {
    const turns = this.practice ? 0 : this.journey.coverAt(z).turns
    if (turns === 0) return 0
    const n = noise2(z / 600, 31.5, this.seed + 130)
    return turns * (smoothstep(0.1, 0.3, n) - smoothstep(-0.18, -0.4, n))
  }

  /** 0 = open meadow, 1 = dense forest. */
  forest(x: number, z: number) {
    const n = noise2(x / 210, z / 210, this.seed + 50) + 0.45 * noise2(x / 60, z / 60, this.seed + 51)
    const wood = smoothstep(-0.38, 0.3, n + this.journey.coverAt(z).woods + this.stretch(z) * 0.32)
    return wood > 0 ? wood * (1 - this.tea(x, z)) : 0
  }

  // ---------------------------------------------------------------- surveyor

  private rand() {
    const r = mulberry(this.gen.rng)
    this.gen.rng = r[1]
    return r[0]
  }

  private wantedHeading(g: GenState, grade: number) {
    // Look a little ahead so the line settles before the slope changes.
    const lx = g.x + Math.sin(g.th) * 9
    const lz = g.z + Math.cos(g.th) * 9
    const e = 5
    const hx = (this.macro(lx + e, lz) - this.macro(lx - e, lz)) / (2 * e)
    const hz = (this.macro(lx, lz + e) - this.macro(lx, lz - e)) / (2 * e)
    const m = Math.max(0.12, Math.hypot(hx, hz))
    const nx = hx / m
    const nz = hz / m
    // In a hairpin the height error is unavoidable; chasing it would fold the road back.
    const err = g.turning !== 0 ? 0 : g.y - this.macro(g.x, g.z) - g.bias
    const sa = clamp((grade + 0.02 * err) / m, -0.8, 0.8)
    const ca = Math.sqrt(1 - sa * sa)
    let tx = -nz * g.dir * ca + nx * sa
    let tz = nx * g.dir * ca + nz * sa
    // The contour of a knoll is a circle, and following it would bring the road round to meet itself.
    // Whatever the slope does, keep making way up the valley, or down it between two hairpins.
    const way = tz * g.dir
    if (way < 0.62) tz += g.dir * (0.62 - way) * 1.6
    if (g.turning === 0) {
      // Keep switchback legs apart so there is room for a slope between them.
      for (const [ahead, strength] of [[0, 4.5], [17, 3.5]]) {
        const near = this.nearestEarlier(lx + Math.sin(g.th) * ahead, lz + Math.cos(g.th) * ahead, g.i - 30)
        if (near.d < KEEP_APART) {
          const push = strength * (1 - near.d / KEEP_APART)
          tx += (near.dx / near.d) * push
          tz += (near.dz / near.d) * push
        }
      }
    }
    return Math.atan2(tx, tz)
  }

  private steepness(g: GenState) {
    // Sampled across the ground the hairpin will occupy.
    const side = Math.sign(g.legs[0].climb * g.dir) * 28
    const x = g.x + Math.cos(g.th) * side
    const z = g.z - Math.sin(g.th) * side
    return Math.abs(this.macro(x, z) - this.macro(g.x, g.z)) / 28
  }

  /** Before a hairpin: is the ground clear where the road would come back? */
  private roomToTurn(g: GenState) {
    const side = Math.sign(g.legs[0].climb * g.dir) * 31
    const [fx, fz] = [Math.sin(g.th), Math.cos(g.th)]
    for (let t = 0; t <= 130; t += 13) {
      if (this.nearestEarlier(g.x + fz * side - fx * t, g.z - fx * side - fz * t, g.i).d < 21) return false
    }
    return true
  }

  private nearestEarlier(x: number, z: number, before: number) {
    let best = 1e9
    let bx = 0
    let bz = 0
    const cx = Math.floor(x / HASH)
    const cz = Math.floor(z / HASH)
    for (let gx = cx - 1; gx <= cx + 1; gx++) {
      for (let gz = cz - 1; gz <= cz + 1; gz++) {
        const list = this.cells.get(`${gx},${gz}`)
        if (!list) continue
        for (const n of list) {
          // Bounded history, so trimming old road never changes what comes next.
          if (n > before || n < before - 1000) continue
          const dx = x - this.xs[n - this.base]
          const dz = z - this.zs[n - this.base]
          const d = dx * dx + dz * dz
          if (d < best) {
            best = d
            bx = dx
            bz = dz
          }
        }
      }
    }
    return { d: Math.max(0.01, Math.sqrt(best)), dx: bx, dz: bz }
  }

  /** Follow the bank, swinging gently toward and away from the water. */
  private riverHeading(g: GenState) {
    const drift = (this.centre(g.z + 6) - this.centre(g.z - 6)) / 12
    const want = RIVERSIDE + 13 * noise2(g.i / 62, 6.5, this.seed + 61)
    return Math.atan(drift + clamp((want - (g.x - this.centre(g.z))) * 0.02, -0.35, 0.35))
  }

  private addSite(site: Site) {
    this.sites.push(site)
    if (site.water === 'ford') this.fords.push(site.i * STEP)
    const reach = Math.max(site.hw, site.hd) + 14
    const ends: [number, number][] = [[site.x, site.z]]
    if (site.px !== undefined) for (let t = 0.25; t <= 1; t += 0.25) ends.push([lerp(site.x, site.px, t), lerp(site.z, site.pz!, t)])
    const keys = new Set<string>()
    if (site.course) for (let k = 0; k < site.course.length; k += 6) ends.push([site.course[k], site.course[k + 1]])
    for (const [x, z] of ends) {
      for (let gx = Math.floor((x - reach) / HASH); gx <= Math.floor((x + reach) / HASH); gx++) {
        for (let gz = Math.floor((z - reach) / HASH); gz <= Math.floor((z + reach) / HASH); gz++) keys.add(`${gx},${gz}`)
      }
    }
    for (const k of keys) {
      const c = this.siteCells.get(k)
      if (c) c.push(site)
      else this.siteCells.set(k, [site])
    }
  }

  /** Lay out a village as the road passes through it: both sides, one plot every 13 m. On a hillside, the uphill side only. */
  private settle(g: GenState, legLen: number, terrace = false) {
    const m = g.legS
    if (m % 4 !== 0 || m < 56 || m > legLen - 150) return
    // Every village slows its traffic down, once at each end.
    if (m === 60 || (m > legLen - 154 && m > 180)) this.bumps.push(g.i * STEP)
    const lx = Math.cos(g.th)
    const lz = -Math.sin(g.th)
    const flat = (kind: SiteKind, d: number, dy: number, yaw: number) =>
      this.addSite({ i: g.i, kind, x: g.x + lx * d, z: g.z + lz * d, y: g.y + dy, yaw, hw: 0, hd: 0 })
    const region = this.journey.main(g.z)
    const { village } = region
    if ((m === 56 || m === 336) && village.gate) flat(village.gate, 0, -0.4, g.th)
    if (m === 200 && !terrace && village.crossing) {
      const c = this.centre(g.z)
      const th = Math.atan((this.centre(g.z + 6) - this.centre(g.z - 6)) / 12)
      const cx = Math.cos(th)
      const cz = -Math.sin(th)
      const ground = (o: number) => this.macro(c + cx * o, g.z + cz * o) + this.detail(c + cx * o, g.z + cz * o, 2)
      const y = Math.max(ground(BRIDGE_HALF + 2), ground(-BRIDGE_HALF - 2), this.waterLevel(g.z) + 4) + 0.2
      for (const o of [BRIDGE_HALF + 3.4, -BRIDGE_HALF - 3.4]) {
        this.addSite({
          i: g.i, kind: null, x: c + cx * o, z: g.z + cz * o, y: y - 0.15, yaw: th, hw: 2.4, hd: 1.8,
          ...(o > 0 ? { px: g.x - lx * 6, pz: g.z - lz * 6 } : {}),
        })
      }
      this.addSite({ i: g.i, kind: village.crossing, x: c, z: g.z, y, yaw: th, hw: 0, hd: 0 })
      return
    }
    const slot = (m - 72) / 16
    if (!Number.isInteger(slot) || slot < 0 || slot > 17) return
    const up = this.macro(g.x + lx * 18, g.z + lz * 18) > this.macro(g.x - lx * 18, g.z - lz * 18) ? 1 : -1
    const side = terrace ? up : slot % 2 ? 1 : -1
    // Leave the riverside open where the footpath meets the road.
    if (side < 0 && !terrace && Math.abs(m - 200) < 14) return
    const pick = mulberry((this.seed ^ Math.imul(g.i, 7919)) | 0)[0]
    const kinds = side < 0 && !terrace ? village.river : village.hill
    if (slot > 3 && pick < 0.16) return
    const built = (n: number): SiteKind => {
      const kind = kinds[(terrace ? n : n >> 1) % 5]
      // One great building to a village is plenty.
      return (kind === 'gompa' || kind === 'monastery' || kind === 'tea_factory' || kind === 'station') && n > (terrace ? 4 : 9) ? region.homes[0] : kind
    }
    const kind = built(slot)
    const [hw, hd] = FOOTPRINT[kind]!
    // On a terrace the plots stand side by side, and a great building needs the ones next to it as well.
    if (terrace) for (const n of [slot - 1, slot + 1]) if (n >= 0) {
      const wide = FOOTPRINT[built(n)]![0]
      if (wide > hw && wide + hw > 11) return
    }
    const d = side * (10.6 + hd + pick * 1.6)
    const yaw = Math.atan2(-side * lx, -side * lz)
    this.addSite({ i: g.i, kind, x: g.x + lx * d, z: g.z + lz * d, y: g.y + (side < 0 ? -0.75 : 0.15), yaw, hw, hd })
    if (kind === 'home_brown' || kind === 'home_blue') flat('woodpile', side * 9.1, -0.5, yaw)
  }

  /** Now and then a stream meets the road: a fall down the uphill bank, or a ford straight across. */
  private stream(g: GenState) {
    if (g.i % 25 !== 0 || g.i < 120 || g.turning !== 0 || Math.abs(g.k) > 0.03) return
    const j = this.journey
    const luck = mulberry((this.seed ^ Math.imul(g.i, 104729)) | 0)[0]
    // This is asked every 50 m.
    const falls = j.mix(g.z, (r) => r.falls) / 20
    const fords = j.mix(g.z, (r) => r.fords) / 20
    if (luck > falls + fords) return
    const last = this.sites[this.sites.length - 1]
    if (last && g.i - last.i < 60) return
    const lx = Math.cos(g.th)
    const lz = -Math.sin(g.th)
    const rise = (this.macro(g.x + lx * 22, g.z + lz * 22) - this.macro(g.x - lx * 22, g.z - lz * 22)) / 44
    if (Math.abs(rise) < 0.34) return
    const side = Math.sign(rise)
    const ford = luck < fords
    const course: number[] = []
    // Uphill from the road, by the steepest way.
    let x = g.x + lx * side * 7
    let z = g.z + lz * side * 7
    let hx = lx * side
    let hz = lz * side
    course.unshift(x, z)
    for (let n = 0; n < (ford ? 14 : 26); n++) {
      const e = 6
      const gx = this.macro(x + e, z) - this.macro(x - e, z)
      const gz = this.macro(x, z + e) - this.macro(x, z - e)
      const m = Math.max(0.01, Math.hypot(gx, gz))
      hx = lerp(hx, gx / m, 0.35)
      hz = lerp(hz, gz / m, 0.35)
      const w = Math.hypot(hx, hz)
      const bend = 0.35 * noise2(n / 3, g.i, this.seed + 95)
      x += ((hx + hz * bend) / w) * 4
      z += ((hz - hx * bend) / w) * 4
      if (this.nearestEarlier(x, z, g.i - 40).d < 26) break
      course.unshift(x, z)
    }
    if (course.length < 16) return
    // A ford carries on over the road and down the far bank.
    if (ford) for (const d of [3, -1, -5, -9, -13, -17, -21]) course.push(g.x + lx * side * d, g.z + lz * side * d)
    this.addSite({ i: g.i, kind: null, x: g.x, y: g.y, z: g.z, yaw: g.th, hw: 0, hd: 0, water: ford ? 'ford' : 'falls', course })
  }

  /** Every couple of kilometres there is somewhere to stop: chai, a shrine, a view. */
  private halt(g: GenState, leg: Leg) {
    if (g.i % 5 !== 0 || g.i < 260 || g.i - (g.halt ?? -400) < 900 || g.turning !== 0 || leg.hairpin || Math.abs(g.k) > 0.016 || g.legS < 60) return
    const last = this.sites[this.sites.length - 1]
    if ((last && g.i - last.i < 55) || this.drifts(g.z) > 0.02) return
    const { halts } = this.journey.main(g.z)
    const kind = halts[(g.halts ?? 0) % halts.length]
    const [hw, hd] = FOOTPRINT[kind]!
    const lx = Math.cos(g.th)
    const lz = -Math.sin(g.th)
    const rise = (this.macro(g.x + lx * 22, g.z + lz * 22) - this.macro(g.x - lx * 22, g.z - lz * 22)) / 44
    if (kind === 'viewpoint') {
      // It needs something to look at: a good drop, and no trees or road just below.
      if (Math.abs(rise) < 0.3 || g.y - this.floor(g.z) < 55 || !this.open(g, -Math.sign(rise))) {
        // Nobody should wait for ever: after a while the next kind of place gets its turn.
        if (g.i - (g.halt ?? 0) > 2000) g.halts = (g.halts ?? 0) + 1
        return
      }
    } else if (Math.abs(rise) > 0.62) return
    const side = kind === 'viewpoint' ? -Math.sign(rise) : Math.sign(rise) || 1
    const d = side * (kind === 'viewpoint' ? 6.4 + hd : 9.4 + hd)
    const x = g.x + lx * d
    const z = g.z + lz * d
    if (this.nearestEarlier(x, z, g.i - 40).d < 24 + hd) return
    g.halt = g.i
    g.halts = (g.halts ?? 0) + 1
    this.addSite({ i: g.i, kind, x, z, y: g.y + (kind === 'viewpoint' ? -0.35 : -0.1), yaw: Math.atan2(-side * lx, -side * lz), hw, hd })
  }

  /** Does the ground really fall away on this side, with no bank or spur in front of the view? */
  private open(g: GenState, side: number) {
    const lx = Math.cos(g.th) * side
    const lz = -Math.sin(g.th) * side
    for (const [out, drop] of [[17, 2.5], [24, 5], [34, 8], [60, 14]]) for (const along of [-0.55, 0, 0.55]) {
      const x = g.x + lx * out + Math.sin(g.th) * out * along
      const z = g.z + lz * out + Math.cos(g.th) * out * along
      if (this.macro(x, z) + this.detail(x, z, 2) > g.y - drop) return false
    }
    return true
  }

  private planLegs(g: GenState) {
    const rel = g.y - this.floor(g.z)
    const { road, village } = this.journey.main(g.z)
    // Wherever there is a bridge worth seeing, chance alone must not keep the road from ever reaching it.
    const part = Math.floor(g.z / SPAN)
    const due = road.river > 0.3 && !!village.crossing && g.riverIn !== part && g.z / SPAN - part > 0.22 && g.z / SPAN - part < 0.84
    const roll = this.rand()
    const leg = (len: number, grade: number, hairpin = false, climb = 1) => g.legs.push({ len, grade, hairpin, climb })
    const stack = (climb: number) => {
      const n = this.rand() < 0.55 || (climb < 0 && rel < road.high) ? 2 : 4
      const base = 165 + this.rand() * 70
      const lens = Array.from({ length: n }, () => base * (0.92 + this.rand() * 0.16))
      const gr = climb * (0.058 + this.rand() * 0.014)
      leg(base * 1.3 + 130, gr, true, climb)
      for (let n2 = 0; n2 < n - 1; n2++) leg(lens[n2], gr, true, climb)
      leg(base * 1.3 + 150, gr * 0.9)
      leg(260 + this.rand() * 200, climb * 0.012)
    }
    const since = g.i - (g.riverEnd ?? -1e9)
    if (due && rel >= 150) stack(-1)
    else if (due && since <= 500) leg(300, 0)
    else if (!due && road.terrace > 0 && since > 1000 && rel > 60 && this.rand() < road.terrace) {
      g.legs.push({ len: 380 + this.rand() * 160, grade: 0.004, hairpin: false, climb: 1, river: 'terrace' })
      leg(260 + this.rand() * 200, (rel > road.high ? -1 : 1) * 0.05)
    } else if (rel < 150 && (due ? since > 500 : roll < road.river && since > 1300)) {
      g.riverIn = part
      g.legs.push(
        { len: 4000, grade: -0.05 - this.rand() * 0.01, hairpin: false, climb: -1, river: 'down' },
        { len: 560 + this.rand() * 360, grade: 0, hairpin: false, climb: 1, river: 'run' },
      )
      leg(480 + this.rand() * 160, 0.055)
    } else if (rel < road.low) {
      if (roll < road.stack) stack(1)
      else leg(650 + this.rand() * 350, 0.055)
    } else if (rel > road.high) {
      if (roll < road.stack - 0.1) stack(-1)
      else leg(700 + this.rand() * 400, -0.055)
    } else if (roll < 0.3) leg(350 + this.rand() * 450, (this.rand() - 0.5) * 0.04)
    else if (roll < 0.2 + road.stack * 0.5) stack(rel > road.high - 40 ? -1 : 1)
    else if (roll < 0.78) leg(400 + this.rand() * 350, 0.045 + this.rand() * 0.02)
    else leg(400 + this.rand() * 350, -0.045 - this.rand() * 0.02)
  }

  private step() {
    const g = this.gen
    if (g.i % 250 === 0) {
      this.checkpoints.push(structuredClone(g))
      if (this.checkpoints.length > 24) this.checkpoints.shift()
    }
    this.push(g)
    if (this.practice) {
      const y = g.y + school(g.z + STEP) - school(g.z)
      g.grade = (y - g.y) / STEP
      g.y = y
      g.z += STEP
      g.i++
      return
    }

    let leg = g.legs[0]
    let kCmd: number
    let kRate: number
    // Never sink to the river: on the far bank the contour runs the other way.
    const low = 1 - smoothstep(48, 78, g.y - this.floor(g.z))
    let gradeCmd = leg.grade < 0 && !leg.river ? lerp(leg.grade, 0.035, low) : leg.grade
    if (!leg.river) {
      this.stream(g)
      this.halt(g, leg)
    }
    if (g.turning !== 0) {
      const toContour = wrapAngle(this.wantedHeading(g, leg.grade) - g.th) * g.turning
      // Stop short of a full U-turn, or the legs would pinch together.
      const toLimit = Math.PI - 0.24 - (g.th - g.entryTh) * g.turning
      const left = Math.min(toContour < -1 ? 9 : toContour, toLimit)
      // Unwind once the remaining angle equals what easing out will cover.
      const easing = (g.k * g.k) / (2 * 0.0095)
      kCmd = g.turning * 0.071
      kRate = 0.0095
      gradeCmd *= 0.55
      if (left < easing + 0.04 && Math.abs(g.k) > 0.05) {
        g.turning = 0
        g.bias = g.y - this.macro(g.x, g.z)
        g.biasRate = Math.abs(g.bias) / 165
      }
    } else {
      const flow = 0.5 + 0.5 * noise2(g.i / 260, 0.5, this.seed + 60)
      const run = leg.river === 'run'
      if (run) {
        const fall = (this.floor(g.z + 10) - this.floor(g.z - 10)) / 20
        gradeCmd = clamp(fall + (this.macro(g.x, g.z) - g.y) * 0.02, -0.065, 0.065)
        this.settle(g, leg.len)
      }
      const terrace = leg.river === 'terrace'
      if (terrace) this.settle(g, leg.len, true)
      const delta = wrapAngle((run ? this.riverHeading(g) : this.wantedHeading(g, leg.grade)) - g.th)
      const settling = g.biasRate > 0 || g.dir < 0
      const gain = settling ? 0.07 : lerp(0.034, 0.075, flow)
      const kMax = terrace ? 0.014 : settling ? 0.04 : lerp(0.022, 0.046, flow)
      kCmd = clamp(delta * gain, -kMax, kMax)
      kRate = 0.0052
      g.legS += STEP
      const arrived = leg.river === 'down' && g.y - this.floor(g.z) < 30
      const due = arrived || g.legS >= leg.len
      const tight = due && leg.hairpin && !this.roomToTurn(g)
      if (tight && g.dir > 0 && g.legS > leg.len + 260) {
        // No good place for it: forget the hairpins and ride on.
        g.legs = []
        g.legS = 0
        this.planLegs(g)
      } else if (due && !(tight && g.legS < leg.len + 260) && !(leg.hairpin && g.legS < leg.len + 70 && this.steepness(g) > 0.55)) {
        const turn = leg.hairpin
        const climb = leg.climb
        if (run || terrace) g.riverEnd = g.i
        g.legs.shift()
        g.legS = 0
        if (turn) {
          g.dir = -g.dir
          // Always turn into the hill when climbing, away from it when descending.
          g.turning = climb > 0 ? -g.dir : g.dir
          g.entryTh = g.th
          g.bends = (g.bends ?? 0) + 1
          this.hairpins.push({ s: g.i * STEP, n: g.bends, left: g.turning > 0 })
          g.bias = 0
          g.biasRate = 0
        }
        if (g.legs.length === 0) this.planLegs(g)
        leg = g.legs[0]
      }
    }
    g.k += clamp(kCmd - g.k, -kRate * STEP, kRate * STEP)
    g.grade += clamp(gradeCmd - g.grade, -0.0013 * STEP, 0.0013 * STEP)
    const midTh = g.th + g.k * STEP * 0.5
    g.x += Math.sin(midTh) * STEP
    g.z += Math.cos(midTh) * STEP
    g.th += g.k * STEP
    if (g.biasRate > 0) {
      const b = Math.abs(g.bias) - g.biasRate * STEP
      if (b <= 0) {
        g.bias = 0
        g.biasRate = 0
      } else g.bias = Math.sign(g.bias) * b
    }
    const err = this.macro(g.x, g.z) + g.bias - g.y
    const settle = g.turning !== 0 ? 0 : clamp(err * 0.004, -0.025, 0.025)
    g.y += (g.grade + settle) * STEP
    g.i++
  }

  private push(g: GenState) {
    const n = this.xs.length
    if (n > 0) this.gs[n - 1] = (g.y - this.ys[n - 1]) / STEP
    this.xs.push(g.x)
    this.ys.push(g.y)
    this.zs.push(g.z)
    this.ths.push(g.th)
    this.ks.push(g.k)
    this.gs.push(g.grade)
    this.bank += (clamp(g.k * 1.5, -0.075, 0.075) - this.bank) * 0.2
    this.bs.push(this.bank)
    const key = `${Math.floor(g.x / HASH)},${Math.floor(g.z / HASH)}`
    const cell = this.cells.get(key)
    if (cell) cell.push(g.i)
    else this.cells.set(key, [g.i])
  }

  /** Make sure the road exists up to s, and forget what is before keepFrom. */
  ensure(s: number, keepFrom: number) {
    const target = Math.ceil(s / STEP) + 2
    while (this.gen.i < target) this.step()
    const drop = Math.floor(keepFrom / STEP) - this.base
    if (drop > 256) {
      for (const a of [this.xs, this.ys, this.zs, this.ths, this.ks, this.gs, this.bs]) a.splice(0, drop)
      this.base += drop
      for (const [key, cell] of this.cells) {
        const kept = cell.filter((i) => i >= this.base)
        if (kept.length === 0) this.cells.delete(key)
        else if (kept.length !== cell.length) this.cells.set(key, kept)
      }
      this.sites = this.sites.filter((q) => q.i >= this.base)
      this.fords = this.fords.filter((f) => f >= this.base * STEP)
      this.bumps = this.bumps.filter((f) => f >= this.base * STEP)
      this.hairpins = this.hairpins.filter((f) => f.s >= this.base * STEP)
      for (const [key, cell] of this.siteCells) {
        const kept = cell.filter((q) => q.i >= this.base)
        if (kept.length === 0) this.siteCells.delete(key)
        else if (kept.length !== cell.length) this.siteCells.set(key, kept)
      }
    }
  }

  get firstS() {
    return this.base * STEP
  }

  get lastS() {
    return (this.base + this.xs.length - 1) * STEP
  }

  /** Where the monsoon has had the tarmac: 0 sound, 1 potholes from edge to edge. */
  broken(s: number) {
    if (this.practice) return 0
    for (const f of this.fords) if (Math.abs(s - f) < 9) return smoothstep(9, 5, Math.abs(s - f))
    const n = noise2(s / 210, 14.5, this.seed + 90)
    if (n < 0) return 0
    // Rough regions break up more easily. Asking the road where s is would be slow here, so this is close enough.
    const i = clamp(Math.round(s / STEP) - this.base, 0, this.zs.length - 1)
    const worse = this.zs.length ? this.journey.mix(this.zs[i], (r) => r.road.broken) - 1 : 0
    return smoothstep(0.3 - worse * 0.16, 0.46 - worse * 0.16, n) * smoothstep(500, 700, s)
  }

  /** How far s is past the nearest speed breaker. */
  bumpAt(s: number) {
    let best = 1e9
    for (const b of this.bumps) if (Math.abs(s - b) < Math.abs(best)) best = s - b
    return best
  }

  /** Deep snow cleared from the road, standing in walls on both sides, 0-1. */
  drifts(z: number) {
    const w = this.journey.mix(z, (r) => r.snowWalls)
    return w === 0 ? 0 : w * smoothstep(0.3, 0.44, noise2(z / 520, 3.5, this.seed + 96))
  }

  /** Is there a stream over the road here? 0-1. */
  wading(s: number) {
    for (const f of this.fords) if (Math.abs(s - f) < 4) return smoothstep(4, 2.6, Math.abs(s - f))
    return 0
  }

  /**
   * The toy train's line, as an offset from the middle of the road, or null where there is none.
   * It keeps to one verge, then every so often swings across the tar to the other.
   */
  track(s: number): number | null {
    const i = clamp(Math.round(s / STEP) - this.base, 0, this.zs.length - 1)
    if (this.journey.mix(this.zs[i], (r) => (r.rails ? 1 : 0)) < 0.5) return null
    const side = (k: number) => (mulberry((this.seed ^ Math.imul(k, 60493)) | 0)[0] < 0.5 ? -1 : 1)
    const k = Math.round(s / RAIL_RUN)
    return lerp(side(k - 1), side(k), smoothstep(-40, 40, s - k * RAIL_RUN)) * RAIL_OFF
  }

  /** How surely a slope is planted with tea, 0-1. The road and buildings are the caller's business. */
  tea(x: number, z: number) {
    const amount = this.journey.coverAt(z).tea
    if (amount === 0) return 0
    const n = noise2(x / 260, z / 260, this.seed + 97) + 0.35 * noise2(x / 70, z / 70, this.seed + 98)
    return smoothstep(0.62, 0.7, amount * 0.62 + n * 0.55 + amount * 0.3)
  }

  /** Smooth (C1) road frame at distance s. */
  at(s: number, out: RoadPoint): RoadPoint {
    const n = this.xs.length
    const f = clamp(s / STEP - this.base, 0, n - 1.001)
    const i = Math.floor(f)
    const t = f - i
    const j = i + 1
    const t2 = t * t
    const t3 = t2 * t
    const a = 2 * t3 - 3 * t2 + 1
    const b = (t3 - 2 * t2 + t) * STEP
    const c = 3 * t2 - 2 * t3
    const d = (t3 - t2) * STEP
    out.x = a * this.xs[i] + b * Math.sin(this.ths[i]) + c * this.xs[j] + d * Math.sin(this.ths[j])
    out.z = a * this.zs[i] + b * Math.cos(this.ths[i]) + c * this.zs[j] + d * Math.cos(this.ths[j])
    out.y = lerp(this.ys[i], this.ys[j], t)
    out.th = lerp(this.ths[i], this.ths[j], t)
    out.k = lerp(this.ks[i], this.ks[j], t)
    out.grade = lerp(this.gs[Math.max(0, i - 1)], this.gs[i], t)
    out.bank = lerp(this.bs[i], this.bs[j], t)
    return out
  }

  // ---------------------------------------------------------------- terrain

  /** Cut and fill the ground around building pads, the same way as around the road. */
  private level(plots: Site[], x: number, z: number, h: number) {
    for (const q of plots) {
      const dx = x - q.x
      const dz = z - q.z
      if (q.px !== undefined) {
        const ex = q.px - q.x
        const ez = q.pz! - q.z
        const t = clamp((dx * ex + dz * ez) / (ex * ex + ez * ez), 0, 1)
        this.lastPath = Math.min(this.lastPath, Math.hypot(dx - ex * t, dz - ez * t))
      }
      if (q.course) {
        // Rock steps for the water to come down, wearing off into the ordinary slope on either side.
        let near = 1e9
        for (let k = 0; k + 3 < q.course.length; k += 2) {
          const ax = q.course[k]
          const az = q.course[k + 1]
          const ex = q.course[k + 2] - ax
          const ez = q.course[k + 3] - az
          const t = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez), 0, 1)
          near = Math.min(near, Math.hypot(x - ax - ex * t, z - az - ez * t))
        }
        this.lastPath = Math.min(this.lastPath, near)
        this.lastWater = Math.min(this.lastWater, near)
        if (near < 17) {
          const H = q.water === 'ford' ? 3 : 9 + 5 * noise2(q.i, 0.5, this.seed + 99)
          const f = (h - q.y) / H
          const stair = f <= 0 ? h : q.y + (Math.floor(f) + smoothstep(0, 0.3, f - Math.floor(f))) * H
          h = lerp(stair, h, smoothstep(5, 17, near)) - 0.55 * (1 - smoothstep(1, 4.5, near))
        }
        continue
      }
      if (q.hw === 0) continue
      const c = Math.cos(q.yaw)
      const s = Math.sin(q.yaw)
      const ox = Math.max(0, Math.abs(dx * c - dz * s) - q.hw)
      // The forecourt runs on to the verge, so no bank is left standing between house and road.
      const lz = dx * s + dz * c
      const oz = Math.max(0, lz - q.hd - 3.2, -lz - q.hd)
      const out = Math.hypot(ox, oz)
      if (out < this.lastPad) this.lastPad = out
      if (out > 12) continue
      // One 2 m cell of margin, so the mesh is level right up to the walls.
      const o = Math.max(0, out - 1.6)
      h = lerp(clamp(h, q.y - 0.12 - o * FILL_SLOPE, q.y - 0.12 + o * CUT_SLOPE), h, smoothstep(7, 12, out))
    }
    return h
  }

  /** Final ground height: natural shape, cut and filled around every road leg. */
  height(x: number, z: number, cell = 2): number {
    let natural = this.macro(x, z) + this.detail(x, z, cell)
    this.lastNatural = natural
    this.lastPad = this.lastPath = this.lastWater = 999
    const cx = Math.floor(x / HASH)
    const cz = Math.floor(z / HASH)
    const plots = this.siteCells.size ? this.siteCells.get(`${cx},${cz}`) : undefined
    if (plots) natural = this.level(plots, x, z, natural)
    let sw = 0
    let sy = 0
    let best = 1e9
    for (let gx = cx - 1; gx <= cx + 1; gx++) {
      for (let gz = cz - 1; gz <= cz + 1; gz++) {
        const list = this.cells.get(`${gx},${gz}`)
        if (!list) continue
        for (let n = 0; n < list.length; n++) {
          const i = list[n] - this.base
          const dx = this.xs[i] - x
          const dz = this.zs[i] - z
          const d2 = dx * dx + dz * dz
          if (d2 < best) best = d2
          const q = d2 + 0.5
          const w = 1 / (q * q * q)
          sw += w
          sy += w * this.ys[i]
        }
      }
    }
    if (best > HASH * HASH) {
      this.lastDist = 999
      return natural
    }
    const dist = Math.sqrt(best)
    const y = sy / sw
    this.lastDist = dist
    this.lastRoadY = y
    const out = Math.max(0, dist - CORRIDOR)
    const lvl = y - SINK
    let up = CUT_SLOPE
    let rough = 0
    if (natural > lvl && out > 0) {
      // Blasted rock, not a graded bank: the cut steepens and breaks into buttresses.
      const n = noise2(x / 15, z / 15, this.seed + 45) + (cell < 5 ? 0.55 * noise2(x / 5.5, z / 5.5, this.seed + 46) : 0)
      up += 0.95 * n
      rough = n * Math.min(1, out / 3) * 0.7
    }
    const h = clamp(natural, lvl - out * FILL_SLOPE, lvl + out * up + rough)
    // Let the cut fade out so the search radius never leaves a step.
    return lerp(h, natural, smoothstep(HASH * 0.72, HASH, dist))
  }
}
