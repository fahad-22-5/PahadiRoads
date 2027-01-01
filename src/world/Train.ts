import * as THREE from 'three'
import type { Bike } from '../bike/physics.ts'
import { propMaterial, type Kit } from '../render/assets.ts'
import { hazy } from '../render/atmosphere.ts'
import { SURF_GLSL, layer, surf } from '../render/surfaces.ts'
import { clamp, damp } from './noise.ts'
import { newRoadPoint, STEP, type World } from './World.ts'

const AHEAD = 860
const BEHIND = 160
const ROWS = (AHEAD + BEHIND) / STEP + 1
/** Offsets from the middle of the track and heights: ballast first, then two rails of four points each. */
const BED: [number, number][] = [[-1.15, -0.5], [-0.82, -0.09], [0.82, -0.09], [1.15, -0.5]]
const RAIL: [number, number][] = [[-0.03, -0.09], [-0.03, 0.03], [0.03, 0.03], [0.03, -0.09]]
const GAUGE = 0.305
const COLS = BED.length + RAIL.length * 2
/** Half lengths, and distance from the front of the train to the middle of each part. */
/** Measured along the rail, back from the front of the engine. */
const CARS = [{ half: 2.6, at: 2.6, wheel: 0.75 }, { half: 3.55, at: 8.8, wheel: 2.1 }, { half: 3.55, at: 15.95, wheel: 2.1 }, { half: 3.55, at: 23.1, wheel: 2.1 }]
/** The axles of each car, front to back, then the tail. */
const MARKS = [...CARS.flatMap((c) => [c.at - c.wheel, c.at + c.wheel]), 26.65]
export const TRAIN_LENGTH = 26.65
const CRUISE = 5.6
const PUFFS = 44

/** Ballast, sleepers and rails in one strip. Where the line crosses the road only the rails show. */
const trackMaterial = () =>
  hazy(new THREE.MeshLambertMaterial(), 'track', (s) => {
    Object.assign(s.uniforms, surf)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 lay; varying vec3 vLay;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLay = lay;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vLay;${SURF_GLSL}`)
      .replace('#include <color_fragment>', `
        vec2 q = vLay.xy, gx = dFdx(q), gy = dFdy(q);
        if (vLay.z > .5) {
          // Polished where the wheels run, rust below.
          diffuseColor.rgb = mix(vec3(.105,.062,.042)*(.75 + .5*tn(q*vec2(9., 2.3))), vec3(.27,.27,.275), smoothstep(.90, .985, vUpN));
        } else {
          vec3 stone = surfC(q*.45, ${layer('cobble')}, gx*.45, gy*.45)*vec3(.62,.60,.58);
          float along = fract(q.y/.64), sharp = 1. - smoothstep(.2, .7, fwidth(q.y/.64));
          float sleeper = mix(.28, step(along, .30), sharp)*step(abs(q.x), .74);
          vec3 wood = surfC(q.yx*vec2(.8, .5), ${layer('wood')}, gx.yx*.8, gy.yx*.8)*vec3(.42,.36,.33);
          diffuseColor.rgb = mix(stone, wood, sleeper);
        }`)
  }, 'ground')

/** Steam and coal smoke. Each puff knows when and where it left the chimney. */
const steamMaterial = () =>
  hazy(new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false }), 'steam', (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 born; attribute float seed; uniform float uTime; uniform float uWind; varying vec3 vPuff;')
      .replace('#include <begin_vertex>', `
        float age = uTime - born.w, life = clamp(age/5.5, 0., 1.);
        float size = mix(.22, 2.3, sqrt(life));
        vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        vec3 transformed = born.xyz + vec3(uWind*1.6 + sin(seed*40. + age)*.25, 0., uWind*1.2)*age + vec3(0., 3.4*(1. - exp(-age*.75)), 0.);
        transformed += (r*position.x + u*position.y)*size*step(age, 5.5);
        vPuff = vec3(position.xy, life + seed);
        vPuff.z = floor(seed*9.) + life*.999;`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPuff;')
      .replace('#include <color_fragment>', `
        float life = fract(vPuff.z), which = floor(vPuff.z);
        float lump = tn(vPuff.xy*1.7 + which*5.3 + life*1.5)*.6 + tn(vPuff.xy*4.3 + which*3.1 - life*2.)*.4;
        float body = smoothstep(1., .15, length(vPuff.xy) + (lump - .5)*.9);
        // Every few strokes brings coal smoke instead of clean steam.
        vec3 tone = mod(which, 3.) < .5 ? vec3(.30,.29,.28) : vec3(.86,.86,.85);
        diffuseColor = vec4(tone*(.72 + .45*lump), body*pow(1. - life, 1.4)*smoothstep(0., .03, life)*.62);`)
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(mat3(viewMatrix)*vec3(0., .8, 0.) + vec3(vPuff.xy*.7, .5)); vec3 nonPerturbedNormal = normal;')
  })

/** What the rest of the game needs to know about the train. */
export interface Whistle {
  /** 0-1 loudness at the rider's ears, and -1 left to 1 right. */
  near: number
  pan: number
  /** Exhaust beats per second. */
  beat: number
  /** Counts up each time the driver pulls the cord. */
  blown: number
}

/** The toy train and its line, which shares the road the whole way up the hill. */
export class Train {
  readonly group = new THREE.Group()
  readonly sound: Whistle = { near: 0, pan: 0, beat: 0, blown: 0 }
  /** Distance along the road of the front of the engine. */
  s = -1
  v = 0
  private track: THREE.Mesh<THREE.BufferGeometry, THREE.Material>
  private steam: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.Material>
  private born = new THREE.InstancedBufferAttribute(new Float32Array(PUFFS * 4), 4)
  private prop = propMaterial()
  private loco: THREE.InstancedMesh | null = null
  private coaches: THREE.InstancedMesh | null = null
  /** Where each of MARKS falls, along the road and in the world. */
  private marks: number[] = MARKS.map(() => 0)
  private axles = MARKS.map(() => new THREE.Vector3())
  private from = NaN
  private ox = 0
  private oz = 0
  private p = newRoadPoint()
  private a = new THREE.Vector3()
  private b = new THREE.Vector3()
  private m = new THREE.Matrix4()
  private x = new THREE.Vector3()
  private y = new THREE.Vector3()
  private zz = new THREE.Vector3()
  private puff = 0
  private puffAt = 0
  private rolled = 0
  private stack = new THREE.Vector3()
  private near = false
  private ax = 0
  private az = 0
  private hailed = false
  private warned = false

  constructor(private world: World) {
    const g = new THREE.BufferGeometry()
    const n = ROWS * COLS
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3))
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3))
    g.setAttribute('lay', new THREE.BufferAttribute(new Float32Array(n * 3), 3))
    g.setIndex(new THREE.BufferAttribute(new Uint32Array((ROWS - 1) * 9 * 6), 1))
    this.track = new THREE.Mesh(g, trackMaterial())
    this.track.frustumCulled = false
    this.track.receiveShadow = true
    this.track.visible = false
    const q = new THREE.InstancedBufferGeometry()
    q.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
    q.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3))
    q.setIndex([0, 1, 2, 0, 2, 3])
    ;(this.born.array as Float32Array).fill(-99)
    q.setAttribute('born', this.born)
    q.setAttribute('seed', new THREE.InstancedBufferAttribute(new Float32Array(PUFFS).map((_, i) => ((i * 0.618) % 1) * 0.99), 1))
    q.instanceCount = PUFFS
    this.steam = new THREE.Mesh(q, steamMaterial())
    this.steam.frustumCulled = false
    this.steam.visible = false
    this.steam.renderOrder = 7
    this.group.add(this.track, this.steam)
  }

  adopt(kit: Kit) {
    if (this.loco || !kit.geo.loco || !kit.geo.coach) return
    const make = (geo: THREE.BufferGeometry, n: number) => {
      const m = new THREE.InstancedMesh(geo, this.prop, n)
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      m.frustumCulled = false
      m.castShadow = m.receiveShadow = true
      m.visible = false
      this.group.add(m)
      return m
    }
    this.loco = make(kit.geo.loco, 1)
    this.coaches = make(kit.geo.coach, 3)
  }

  /** The middle of the track at s, on top of the ballast or the tar. */
  private rail(s: number, out: THREE.Vector3): number {
    const p = this.world.at(s, this.p)
    const d = this.world.track(s) ?? 0
    out.set(p.x + Math.cos(p.th) * d, p.y - p.bank * clamp(d, -5, 5) + (Math.abs(d) < 4.9 ? 0.0 : -0.04), p.z - Math.sin(p.th) * d)
    return d
  }

  private lay(from: number) {
    const { world: w, a, b } = this
    const g = this.track.geometry
    const pos = g.attributes.position.array as Float32Array
    const nor = g.attributes.normal.array as Float32Array
    const lay = g.attributes.lay.array as Float32Array
    const idx = g.index!.array as Uint32Array
    w.at(from + AHEAD / 2, this.p)
    this.ox = Math.round(this.p.x)
    this.oz = Math.round(this.p.z)
    const parts = [...BED.map(([x, y]) => [x, y, 0]), ...[-GAUGE, GAUGE].flatMap((o) => RAIL.map(([x, y]) => [x + o, y, 1]))]
    let i = 0
    let before = false
    let any = false
    for (let r = 0; r < ROWS; r++) {
      const s = from + r * STEP
      const on = w.track(s) !== null
      if (on) {
        any = true
        this.rail(s - 1, a)
        this.rail(s + 1, b)
        b.sub(a).normalize()
        const d = this.rail(s, a)
        const lx = b.z
        const lz = -b.x
        const crossing = Math.abs(d) < 5.6
        parts.forEach(([x, y, kind], c) => {
          const e = (r * COLS + c) * 3
          pos[e] = a.x + lx * x - this.ox
          // The bed sinks out of sight under the tar.
          pos[e + 1] = a.y + (kind ? y : crossing ? y - 0.35 : y)
          pos[e + 2] = a.z + lz * x - this.oz
          const flat = kind ? (c % 4 === 1 || c % 4 === 2 ? 1 : 0) : 1
          const out = kind ? (c % 4 < 2 ? -1 : 1) * (1 - flat) : c === 0 ? -0.7 : c === 3 ? 0.7 : 0
          nor[e] = lx * out
          nor[e + 1] = Math.max(0.1, flat)
          nor[e + 2] = lz * out
          lay[e] = x
          lay[e + 1] = s - from
          lay[e + 2] = kind
        })
        if (before) {
          for (let c = 0; c < COLS - 1; c++) {
            if (c === 3 || c === 7) continue
            const k = (r - 1) * COLS + c
            idx.set([k, k + COLS, k + 1, k + 1, k + COLS, k + COLS + 1], i)
            i += 6
          }
        }
      }
      before = on
    }
    g.setDrawRange(0, i)
    this.track.visible = any
    if (any) g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = g.attributes.lay.needsUpdate = g.index!.needsUpdate = true
  }

  /** Does the line swing across the road somewhere in this stretch? Returns where that begins. */
  private crossing(from: number, to: number): number | null {
    for (let s = from; s < to; s += 6) {
      const d = this.world.track(s)
      if (d !== null && Math.abs(d) < 5.9) return s
    }
    return null
  }

  /** Is there line under every part of a train whose engine stands at s? */
  private fits(s: number) {
    for (let q = 0; q <= TRAIN_LENGTH + 8; q += 8) if (this.world.track(s - q) === null) return false
    return s - TRAIN_LENGTH > this.world.firstS + 10 && s < this.world.lastS - 60
  }

  /**
   * How fast the rider may go without running into a carriage, if one is on the road ahead.
   * Infinity when the way is clear.
   */
  limit(b: { s: number; d: number }, dir: 1 | -1 = 1, half0 = 0, near = 2): number {
    if (this.s < 0) return Infinity
    let most = Infinity
    for (let n = 0; n < CARS.length; n++) {
      // Half its length as the road counts it, which is more on the inside of a bend.
      const mid = (this.marks[n * 2] + this.marks[n * 2 + 1]) / 2
      const half = ((this.marks[n * 2] - this.marks[n * 2 + 1]) / 2) * (CARS[n].half / CARS[n].wheel)
      const gap = (mid - b.s) * dir - half - half0 - 1.6
      if (gap > 60 || gap < -half * 2 - 1) continue
      const off = Math.min(...[-half, 0, half].map((e) => Math.abs((this.world.track(mid + e) ?? 99) - b.d)))
      if (off > near) continue
      most = Math.min(most, this.v * 0.9 + Math.sqrt(2 * 3.4 * Math.max(0, gap)))
    }
    return most
  }

  /**
   * Finds where every axle stands. The rail is a good deal longer than the road on the outside of a bend and
   * shorter on the inside, so the train has to be measured out along the rail.
   */
  private walk() {
    const { marks, axles, a, b } = this
    let s = this.s
    let gone = 0
    this.rail(s, a)
    for (let n = 0; n < MARKS.length; ) {
      this.rail(s - 0.5, b)
      const len = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z)
      while (n < MARKS.length && gone + len >= MARKS[n]) {
        const k = (MARKS[n] - gone) / len
        marks[n] = s - 0.5 * k
        axles[n].lerpVectors(a, b, k)
        n++
      }
      gone += len
      s -= 0.5
      a.copy(b)
    }
  }

  /** Can the train be seen from here, looking this way? `half` is half the width of the view. */
  inView(x: number, z: number, yaw: number, half: number) {
    if (this.s < 0 || !this.near) return false
    const p = this.world.at(this.s - TRAIN_LENGTH / 2, this.p)
    const off = Math.atan2(p.x - x, p.z - z) - yaw
    return Math.hypot(p.x - x, p.z - z) < 160 && Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < half
  }

  update(dt: number, t: number, b: Bike, ox: number, oz: number, cars: readonly { s: number }[] = []) {
    const w = this.world
    const from = Math.max(w.firstS + STEP * 2, Math.floor((b.s - BEHIND) / 64) * 64)
    if (from !== this.from) {
      this.from = from
      this.lay(from)
    }
    this.track.position.set(this.ox - ox, 0, this.oz - oz)

    // ---- where the train is
    const { loco, coaches } = this
    const lost = this.s < 0 || this.s < b.s - 240 || this.s > b.s + 1500 || !this.fits(this.s)
    if (lost) {
      this.s = -1
      this.v = 0
      // Far enough on to come upon it, rather than have it appear.
      for (const ahead of [430, 560, 700]) {
        if (this.fits(b.s + ahead) && this.crossing(b.s + ahead - TRAIN_LENGTH - 6, b.s + ahead + 20) === null) {
          this.s = b.s + ahead
          this.v = CRUISE
          w.at(this.s, this.p)
          this.ax = Math.round(this.p.x)
          this.az = Math.round(this.p.z)
          break
        }
      }
    }
    const on = this.s >= 0 && !!loco && !!coaches
    this.near = on && Math.abs(this.s - b.s) < 640
    for (const m of [loco, coaches]) if (m) m.visible = this.near
    this.steam.visible = this.near
    if (!on) {
      this.sound.near = 0
      return
    }

    // ---- driving: hold back from a crossing while the rider is close, and from the end of the line
    let goal = CRUISE
    const ahead = this.crossing(this.s + 1, this.s + 46)
    const here = this.crossing(this.marks[MARKS.length - 1] || this.s - TRAIN_LENGTH, this.s + 1)
    if (ahead !== null && here === null && ((b.s > ahead - 95 && b.s < ahead + 60) || cars.some((c) => c.s > ahead - 14 && c.s < ahead + 34))) goal = Math.min(CRUISE, Math.max(0, ahead - this.s - 9) * 0.35)
    if (!this.fits(this.s + 70)) goal = 0
    const was = this.v
    this.v += (goal - this.v) * damp(goal < this.v ? 0.9 : 0.35, dt)
    if (this.v < 0.03 && goal === 0) this.v = 0
    this.s += this.v * dt

    // ---- lay the carriages along the rails
    this.walk()
    const place = (mesh: THREE.InstancedMesh, slot: number, n: number) => {
      const { a, b: f, m, x, y, zz } = this
      f.copy(this.axles[n * 2])
      a.copy(this.axles[n * 2 + 1])
      zz.subVectors(f, a).normalize()
      x.set(zz.z, 0, -zz.x).normalize()
      y.crossVectors(zz, x)
      a.add(f).multiplyScalar(0.5)
      // A narrow-gauge coach is never quite still.
      const sway = this.v * 0.0022 * Math.sin(this.s * 0.9 + n * 5)
      x.addScaledVector(y, sway).normalize()
      y.crossVectors(zz, x)
      m.makeBasis(x, y, zz).setPosition(a.x - ox, a.y + 0.03, a.z - oz)
      mesh.setMatrixAt(slot, m)
      if (mesh === loco) this.stack.set(0, 2.55, 1.72).applyMatrix4(m)
    }
    if (this.near) {
      place(loco, 0, 0)
      for (let n = 0; n < 3; n++) place(coaches, n, n + 1)
      loco.instanceMatrix.needsUpdate = coaches.instanceMatrix.needsUpdate = true
    }

    // ---- steam: four beats for every turn of the driving wheels, a lazy wisp when standing
    this.rolled += this.v * dt
    const stroke = 0.95
    if (this.near && (this.rolled > stroke || (this.v < 0.4 && t > this.puffAt + 0.7))) {
      this.rolled = 0
      this.puffAt = t
      const o = this.puff
      this.puff = (o + 1) % PUFFS
      this.born.setXYZW(o, this.stack.x + ox - this.ax, this.stack.y, this.stack.z + oz - this.az, t)
      this.born.needsUpdate = true
    }
    // Puffs are kept relative to where the engine first appeared, so they stay put when the origin moves.
    this.steam.position.set(this.ax - ox, 0, this.az - oz)

    // ---- what it sounds like
    const p = w.at(this.s - 4, this.p)
    const dx = p.x - b.x
    const dz = p.z - b.z
    const d = Math.hypot(dx, dz)
    this.sound.near = 1 / (1 + (d / 26) ** 2)
    this.sound.pan = clamp((-dx * Math.cos(b.yaw) + dz * Math.sin(b.yaw)) / Math.max(8, d), -1, 1)
    this.sound.beat = this.v / stroke
    // One whistle on setting off, one before a crossing, one for a rider coming up behind.
    const close = d < 130
    if ((close && !this.hailed) || (was < 0.5 && this.v >= 0.5) || (ahead !== null && !this.warned)) this.sound.blown++
    this.hailed = d < 190 ? this.hailed || close : false
    this.warned = ahead !== null
  }

  dispose() {
    this.track.geometry.dispose()
    this.track.material.dispose()
    this.steam.geometry.dispose()
    this.steam.material.dispose()
    this.loco?.dispose()
    this.coaches?.dispose()
    this.prop.dispose()
  }
}
