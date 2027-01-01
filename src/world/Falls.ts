import * as THREE from 'three'
import { hazy } from '../render/atmosphere.ts'
import { noise2, rngFrom, smoothstep } from './noise.ts'
import { TILE_N, TILE_SIZE } from './tileBuilder.ts'
import { newRoadPoint, STEP, type Site, type World } from './World.ts'

/** How far off a roadside stream is still drawn, and a great fall across the valley. */
const NEAR = 1500
const FAR = 3300
/** Great falls are looked for at one place in every so many metres of valley, on each side. */
const PLUME_GAP = 430
const ACROSS = 5
const ROOM = 26000

interface Piece {
  x: number
  z: number
  pos: number[]
  /** u across (-1 to 1), metres down the stream, steepness, and for spray the size of the puff. */
  flow: number[]
  idx: number[]
}

/** White water: threads that stretch and tear as they fall, glassy where the stream runs level. */
const fallMaterial = () => {
  const m = new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide })
  return hazy(m, 'falls', (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 flow; varying vec4 vFlow;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vFlow = flow;
        if (flow.w > 0.) {
          // Spray: a soft disc that always faces the camera.
          vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          transformed += (r*flow.x + u*(flow.y + .25))*flow.w;
        }`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        {
          // Distant hillsides are drawn with coarser steps, which would swallow the stream. Pull its depth forward a little.
          vec3 here = (modelMatrix*vec4(transformed, 1.)).xyz, toEye = cameraPosition - here;
          float off = length(toEye);
          vec4 nearer = projectionMatrix*viewMatrix*vec4(here + toEye/off*min(off*.04, 34.), 1.);
          gl_Position.z = nearer.z/nearer.w*gl_Position.w;
        }`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vFlow;')
      .replace('#include <color_fragment>', `
        if (vFlow.w > 0.) {
          vec2 at = vHazeP.xy*.35 + vHazeP.z*.21;
          float puff = tn(at + vec2(0., -uTime*.35))*.6 + tn(at*2.3 + vec2(uTime*.2, -uTime*.8))*.4;
          float r = dot(vFlow.xy, vFlow.xy);
          diffuseColor = vec4(vec3(.80,.84,.86), smoothstep(1., .0, r)*(.05 + .6*puff*puff)*.42);
        } else {
          float u = vFlow.x*4.6, v = vFlow.y, steep = vFlow.z;
          float fast = mix(1.6, 6.5, steep);
          // Long threads, then finer ones that move a touch faster.
          float bend = (tn(vec2(v*.125, 3.)) - .5)*1.6;
          float a = tn(vec2(u*2. + bend, v*mix(.75, .30, steep) - uTime*fast*mix(.75, .30, steep)));
          float b = tn(vec2(u*5. + bend*2. + 9., v*mix(1.6, .72, steep) - uTime*fast*mix(1.6, .72, steep)*1.12));
          float c = tn(vec2(u*11. + 4., v*mix(3., 1.5, steep) - uTime*fast*mix(3., 1.5, steep)*1.2));
          float white = a*.45 + b*.33 + c*.22;
          // The stream keeps to the middle of its bed, wandering, and frays into separate strands where it drops.
          float core = abs(vFlow.x + (tn(vec2(v*.31, 7.)) - .5)*.40*steep)/.52;
          float torn = tn(vec2(u*2.6 + bend + 21., v*.23 - uTime*fast*.11));
          float edge = 1. - smoothstep(.30, 1., core + (white - .5)*1.15 + steep*(torn - .42)*1.3);
          // Rock on either side stays wet.
          float wet = (1. - smoothstep(.50, 1., abs(vFlow.x) + (tn(vec2(u*1.7, v*.6)) - .5)*.6))*.62;
          float foam = smoothstep(mix(.52, .22, steep), mix(.74, .62, steep), white);
          diffuseColor.rgb = mix(vec3(.13,.17,.165), vec3(.86,.89,.90)*(.68 + .5*white), foam);
          float water = edge*mix(.60, .94, max(foam, steep*.35));
          diffuseColor.a = water + (1. - water)*wet;
          diffuseColor.rgb = mix(vec3(.035,.04,.035), diffuseColor.rgb, water/max(diffuseColor.a, .001));
        }`)
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(mat3(viewMatrix)*vec3(0., 1., 0.)*.75 + vec3(0., 0., .5)); vec3 nonPerturbedNormal = normal;')
  })
}

/** Everything that runs downhill: falls beside the road, fords across it, and great plumes on the far walls. */
export class Falls {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.Material>
  private made = new Map<string, Piece | null>()
  private pos = new THREE.BufferAttribute(new Float32Array(ROOM * 3), 3)
  private flow = new THREE.BufferAttribute(new Float32Array(ROOM * 4), 4)
  private index = new THREE.BufferAttribute(new Uint32Array(ROOM * 5), 1)
  private key = ''
  private p = newRoadPoint()

  constructor(private world: World) {
    const g = new THREE.BufferGeometry()
    const up = new Float32Array(ROOM * 3)
    for (let i = 1; i < up.length; i += 3) up[i] = 1
    g.setAttribute('position', this.pos)
    g.setAttribute('normal', new THREE.BufferAttribute(up, 3))
    g.setAttribute('flow', this.flow)
    g.setIndex(this.index)
    g.setDrawRange(0, 0)
    this.mesh = new THREE.Mesh(g, fallMaterial())
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 6
    this.mesh.visible = false
  }

  /** The ground as the finest terrain tiles draw it, flat triangles and all. */
  private ground(x: number, z: number) {
    const g = TILE_SIZE / TILE_N
    const i = Math.floor(x / g)
    const j = Math.floor(z / g)
    const fx = x / g - i
    const fz = z / g - j
    const h = (a: number, b: number) => this.world.height((i + a) * g, (j + b) * g)
    if ((i + j) & 1) return fx + fz < 1 ? h(0, 0) * (1 - fx - fz) + h(1, 0) * fx + h(0, 1) * fz : h(1, 1) * (fx + fz - 1) + h(0, 1) * (1 - fx) + h(1, 0) * (1 - fz)
    return fx > fz ? h(0, 0) * (1 - fx) + h(1, 0) * (fx - fz) + h(1, 1) * fz : h(0, 0) * (1 - fz) + h(0, 1) * (fz - fx) + h(1, 1) * fx
  }

  private piece(x: number, z: number): Piece {
    return { x: Math.round(x), z: Math.round(z), pos: [], flow: [], idx: [] }
  }

  private puff(q: Piece, x: number, y: number, z: number, size: number) {
    const v = q.pos.length / 3
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      q.pos.push(x - q.x, y, z - q.z)
      q.flow.push(a, b, 0, size)
    }
    q.idx.push(v, v + 1, v + 2, v, v + 2, v + 3)
  }

  /** Lays a ribbon of water along points spaced about a metre apart. */
  private ribbon(q: Piece, pts: { x: number; z: number; y: number; wide: number }[], lift: number, rest: (x: number, z: number, y: number) => number) {
    const v0 = q.pos.length / 3
    let run = 0
    for (let n = 0; n < pts.length; n++) {
      const a = pts[Math.max(0, n - 1)]
      const b = pts[Math.min(pts.length - 1, n + 1)]
      const p = pts[n]
      const l = Math.hypot(b.x - a.x, b.z - a.z) || 1
      const nx = (b.z - a.z) / l
      const nz = -(b.x - a.x) / l
      if (n > 0) run += Math.hypot(p.x - pts[n - 1].x, p.z - pts[n - 1].z, p.y - pts[n - 1].y)
      const steep = smoothstep(0.35, 1.5, (a.y - b.y) / l)
      for (let c = 0; c < ACROSS; c++) {
        const u = (c / (ACROSS - 1)) * 2 - 1
        const x = p.x + nx * u * p.wide
        const z = p.z + nz * u * p.wide
        q.pos.push(x - q.x, rest(x, z, p.y) + lift * (1 - 0.5 * u * u), z - q.z)
        q.flow.push(u, run, steep, 0)
      }
      if (n === 0) continue
      for (let c = 0; c < ACROSS - 1; c++) {
        const k = v0 + (n - 1) * ACROSS + c
        q.idx.push(k, k + ACROSS, k + 1, k + 1, k + ACROSS, k + ACROSS + 1)
      }
    }
  }

  private roadside(s: Site): Piece {
    const w = this.world
    const q = this.piece(s.x, s.z)
    const at = w.at(s.i * STEP, this.p)
    const lx = Math.cos(at.th)
    const lz = -Math.sin(at.th)
    const ford = s.water === 'ford'
    // Over the tar the water follows the road, not the bed cut under it.
    const rest = (x: number, z: number) => {
      const g = this.ground(x, z)
      const d = (x - at.x) * lx + (z - at.z) * lz
      const along = -(x - at.x) * lz + (z - at.z) * lx
      const a = Math.abs(d)
      if (a > 7.4 || Math.abs(along) > 12) return g
      const road = at.y + at.grade * along - at.bank * d - (a < 3.5 ? 0 : a < 5.1 ? 0.08 : 0.08 + (a - 5.1))
      return Math.max(g, road - 0.02)
    }
    const c = s.course!
    const pts: { x: number; z: number; y: number; wide: number }[] = []
    const total = c.length / 2 - 1
    // Where the plateaus shed great falls, what comes down beside the road is a proper torrent as well.
    const full = w.journey.mix(s.z, (r) => r.plumes)
    const wide = ford ? 2.4 : (4.7 + 1.5 * noise2(s.i, 2.5, w.seed + 101)) * (1 + 0.75 * full)
    for (let k = 0; k < total; k++) {
      const steps = Math.max(1, Math.round(Math.hypot(c[k * 2 + 2] - c[k * 2], c[k * 2 + 3] - c[k * 2 + 1]) / 1.05))
      for (let n = 0; n < steps; n++) {
        const t = n / steps
        const x = c[k * 2] + (c[k * 2 + 2] - c[k * 2]) * t
        const z = c[k * 2 + 1] + (c[k * 2 + 3] - c[k * 2 + 1]) * t
        const d = Math.abs((x - at.x) * lx + (z - at.z) * lz)
        const near = smoothstep(16, 5, Math.hypot(x - at.x, z - at.z))
        pts.push({ x, z, y: rest(x, z), wide: wide * (0.75 + 0.35 * noise2(pts.length / 7, s.i, w.seed + 102)) * Math.min(1, 0.25 + pts.length / 6) + near * (ford ? 2.6 : 1.1) + (ford && d < 5 ? 0.7 : 0) })
      }
    }
    // Falling water jumps clear of the rock instead of hugging every step.
    for (let n = 1; n < pts.length; n++) pts[n].y = Math.max(pts[n].y, Math.min(pts[n - 1].y - 0.02, pts[n - 1].y - 1.5))
    this.ribbon(q, pts, 0.2, (x, z, y) => (Math.hypot(x - at.x, z - at.z) < 9 ? rest(x, z) - 0.12 : Math.max(rest(x, z), y - 0.2)))
    // Spray hangs wherever a drop ends.
    for (let n = 6; n < pts.length - 2; n++) {
      const before = pts[n - 4].y - pts[n].y
      const after = pts[n].y - pts[Math.min(pts.length - 1, n + 3)].y
      if (before > 3.6 && after < 1.6) {
        this.puff(q, pts[n].x, pts[n].y + 0.4, pts[n].z, 1.6 + before * 0.3)
        this.puff(q, pts[n].x + 0.8, pts[n].y + 1.4, pts[n].z - 0.5, 1.2 + before * 0.24)
        n += 4
      }
    }
    if (!ford) {
      // Where it lands, a step from the road.
      const foot = pts.find((p) => Math.hypot(p.x - at.x, p.z - at.z) < 10) ?? pts[pts.length - 1]
      const top = pts[Math.max(0, pts.indexOf(foot) - 9)].y - foot.y
      if (top > 2.5) for (let k = 0; k < 4; k++) this.puff(q, foot.x + noise2(k, s.i, 3) * 1.6, foot.y + 0.5 + k * 0.7, foot.z + noise2(k, s.i, 4) * 1.6, 1.5 + k * 0.45)
    }
    return q
  }

  private plume(n: number, side: 1 | -1): Piece | null {
    const w = this.world
    const r = rngFrom(w.seed, n, side, 41)
    const z = (n + 0.15 + r() * 0.7) * PLUME_GAP
    if (r() > w.journey.mix(z, (q) => q.plumes)) return null
    const h = (x: number, zz: number) => w.macro(x, zz) + w.detail(x, zz, 4)
    const mid = w.centre(z)
    const from = w.brink(z, side) + side * 6
    const wide = 5.5 + r() * 8
    const q = this.piece(mid + from, z)
    const pts: { x: number; z: number; y: number; wide: number }[] = []
    let y = h(mid + from, z)
    let fell = 0
    for (let k = 0; k < 130; k++) {
      const u = from - side * k * 1.6
      const x = mid + u
      const ground = h(x, z)
      const next = Math.max(ground, y - 5.5)
      fell += Math.max(0, y - next)
      y = next
      pts.push({ x, z: z + noise2(k / 9, n, w.seed + 103) * 2, y, wide: wide * (0.55 + Math.min(1, fell / 60) * 0.65) })
      if (fell > 60 && k > 24 && y - h(x - side * 14, z) < 8) break
      if (Math.abs(u) < 90) break
    }
    if (fell < 45) return null
    this.ribbon(q, pts, 1, (_x, _z, yy) => yy)
    const end = pts[pts.length - 1]
    for (let k = 0; k < 4; k++) this.puff(q, end.x + (r() - 0.5) * wide * 2, end.y + 3 + k * 4, end.z + (r() - 0.5) * wide * 3, 9 + r() * 9)
    return q
  }

  update(px: number, pz: number, ox: number, oz: number) {
    const w = this.world
    const show: Piece[] = []
    // A piece at a time: each takes a few milliseconds to survey.
    let budget = 1
    const want = (key: string, make: () => Piece | null) => {
      let q = this.made.get(key)
      if (q === undefined) {
        if (budget === 0) return
        budget--
        q = make()
        this.made.set(key, q)
      }
      if (q) show.push(q)
    }
    for (const s of w.sites) if (s.course && Math.hypot(s.x - px, s.z - pz) < NEAR) want(`s${s.i}`, () => this.roadside(s))
    if (w.journey.mix(pz, (r) => r.plumes) + w.journey.mix(pz + FAR, (r) => r.plumes) > 0) {
      for (let n = Math.floor((pz - 700) / PLUME_GAP); n <= (pz + FAR) / PLUME_GAP; n++) for (const side of [1, -1] as const) want(`p${n}:${side}`, () => this.plume(n, side))
    }
    if (this.made.size > 160) for (const [k, q] of this.made) if (!q || Math.abs(q.z - pz) > FAR + 900) this.made.delete(k)
    const key = `${ox}:${oz}:${show.map((q) => `${q.x},${q.z}`).join(' ')}`
    if (key === this.key) return
    this.key = key
    const pos = this.pos.array as Float32Array
    const flow = this.flow.array as Float32Array
    const idx = this.index.array as Uint32Array
    let v = 0
    let i = 0
    for (const q of show) {
      const n = q.pos.length / 3
      if (v + n > ROOM || i + q.idx.length > idx.length) break
      for (let k = 0; k < n; k++) {
        pos[(v + k) * 3] = q.pos[k * 3] + q.x - ox
        pos[(v + k) * 3 + 1] = q.pos[k * 3 + 1]
        pos[(v + k) * 3 + 2] = q.pos[k * 3 + 2] + q.z - oz
      }
      flow.set(q.flow, v * 4)
      for (const k of q.idx) idx[i++] = k + v
      v += n
    }
    for (const [a, n] of [[this.pos, v * 3], [this.flow, v * 4], [this.index, i]] as const) {
      a.clearUpdateRanges()
      a.addUpdateRange(0, n)
      a.needsUpdate = true
    }
    this.mesh.geometry.setDrawRange(0, i)
    this.mesh.visible = i > 0
  }

  dispose() {
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}
