import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Bike } from '../bike/physics.ts'
import { CROWD_ROW, crowdMaterial, crowdShade, paneMaterial, type Kit } from '../render/assets.ts'
import { ATMOS_GLSL, atmos } from '../render/atmosphere.ts'
import { clamp, wrapAngle } from '../world/noise.ts'
import { newRoadPoint, type World } from '../world/World.ts'
import { Herd, swing, type Beast, type Kin } from './herd.ts'
import type { Thing } from './things.ts'
import { BUILD, Traffic, type Car, type Make } from './traffic.ts'

const ROOM = 190
const POOLS = 14
const FEET = 130
/** Wheels are too small to miss beyond this. */
const WHEELS_TO = 190
const FOLK_TO = 330

/** Left-hand wheels: across, along, radius, width. Two-wheelers have theirs in the middle. */
const WHEELS: Record<Make, [number, number, number, number][]> = {
  truck: [[0.95, 2.45, 0.46, 0.26], [0.92, -1.85, 0.46, 0.46]],
  bus: [[1.02, 2.75, 0.48, 0.26], [0.97, -2.35, 0.48, 0.36]],
  hatch: [[0.685, 1.08, 0.29, 0.17], [0.685, -1.12, 0.29, 0.17]],
  jeep: [[0.755, 1.25, 0.36, 0.22], [0.755, -1.25, 0.36, 0.22]],
  scooter: [[0, 0.64, 0.225, 0.11], [0, -0.62, 0.225, 0.12]],
  tourer: [[0, 0.78, 0.335, 0.11], [0, -0.7, 0.325, 0.13]],
}
const ROLLS: Record<Make, string> = { truck: 'wheel_truck', bus: 'wheel_truck', hatch: 'wheel', jeep: 'wheel', scooter: 'wheel_thin', tourer: 'wheel_wire' }
const HIP: Record<Kin, number> = { yak: 0.9, dog: 0.36, goat: 0.43, sheep: 0.43, man: -0.88, shepherd: -0.88, picker: -0.82, monk: -0.88, child: -0.62, chaiwala: -0.88 }
const NAMES = [...Object.keys(WHEELS), 'tourer_wave', 'wheel', 'wheel_truck', 'wheel_thin', 'wheel_wire', ...Object.keys(HIP)].flatMap((n) => [n, `${n}_far`])
/** These have windows to see through, drawn after everything solid. */
const GLAZED = ['truck', 'bus', 'hatch', 'jeep']
const PANES = 24
/** Where the lighter models take over, in metres: vehicles, their wheels, and the living. */
const PLAIN = { car: 62, wheel: 34, folk: 30 }
const TYRE = 0xffffff

/** What the passing world sounds like from the saddle. Counters go up once per event. */
export interface Company {
  /** The nearest engine: loudness, side, how far its pitch is shifted by its speed, and how big it is. */
  near: number
  pan: number
  shift: number
  big: number
  horn: { count: number; near: number; pan: number; make: Make }
  call: { count: number; near: number; pan: number; kin: Kin }
  /** Yak bells and goat bells close by. */
  bells: number
  bellPan: number
}

/** Draws the traffic and the herds, and says what they sound like. */
export class Life {
  readonly group = new THREE.Group()
  readonly traffic: Traffic
  readonly herd: Herd
  readonly sound: Company = { near: 0, pan: 0, shift: 1, big: 0, horn: { count: 0, near: 0, pan: 0, make: 'truck' }, call: { count: 0, near: 0, pan: 0, kin: 'dog' }, bells: 0, bellPan: 0 }
  /** Touring riders greeted with the horn, for the passport. */
  greeted = 0
  private mesh: THREE.BatchedMesh | null = null
  private glass: THREE.BatchedMesh | null = null
  private panes = 0
  /** Scales the distance at which the full models give way to the light ones. */
  fine = 1
  /** Behind the loading screen something too small to see is drawn of each sort, so that no shader is first prepared on the road. */
  rehearsing = true
  private ids = new Map<string, number>()
  private table: THREE.DataTexture
  private pools: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>
  /** Soft dark patches under everything on wheels, for when there are no real shadows. */
  private feet: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>
  /** True where real shadows would cost too much. */
  painted = false
  private stood = 0
  private used = 0
  private last = 0
  private lit = 0
  private p = newRoadPoint()
  private q = newRoadPoint()
  private m = new THREE.Matrix4()
  private body = new THREE.Matrix4()
  private spin = new THREE.Matrix4()
  private x = new THREE.Vector3()
  private y = new THREE.Vector3()
  private z = new THREE.Vector3()
  private a = new THREE.Vector3()
  private b = new THREE.Vector3()
  private paints = new Map<number, THREE.Color>()

  constructor(private world: World) {
    this.traffic = new Traffic(world)
    this.herd = new Herd(world)
    this.table = new THREE.DataTexture(new Float32Array(ROOM * CROWD_ROW * 4), CROWD_ROW, ROOM, THREE.RGBAFormat, THREE.FloatType)
    this.table.needsUpdate = true
    // Headlamps on the road ahead of each vehicle. Real lights would cost every pixel on screen.
    const g = new THREE.PlaneGeometry(1, 1, 1, 6).rotateX(-Math.PI / 2)
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
      uniforms: { ...atmos, uNight: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec2 vAt; varying vec3 vP;
        void main(){
          vAt = uv; vec4 p = instanceMatrix*vec4(position, 1.); vP = p.xyz;
          gl_Position = projectionMatrix*viewMatrix*p;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vAt; varying vec3 vP; uniform float uNight;
        ${ATMOS_GLSL}
        void main(){
          // Bright just ahead of the bumper, spreading and fading with distance.
          float along = vAt.y, wide = mix(.34, 1., smoothstep(.0, .8, along));
          float side = abs(vAt.x - .5)*2./wide;
          float beam = smoothstep(1., .1, side)*smoothstep(0., .10, along)*pow(max(0., 1. - along), 1.5);
          vec3 ground = vec3(.5 + .5*tn(vP.xz*3.)) ;
          gl_FragColor = vec4(vec3(1., .80, .52)*ground*beam*.34*uNight*(1. - hazeAmount(cameraPosition, vP)), 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
    this.pools = new THREE.InstancedMesh(g, m, POOLS)
    this.pools.frustumCulled = false
    this.pools.visible = false
    this.pools.renderOrder = 6
    this.group.add(this.pools)
    this.feet = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { ...atmos },
      vertexShader: /* glsl */ `
        varying vec2 vAt; varying vec3 vP; varying float vDark;
        void main(){
          vDark = length(instanceMatrix[1].xyz); vAt = uv*2. - 1.; vec4 p = instanceMatrix*vec4(position, 1.); vP = p.xyz;
          // Drawn a hand's breadth nearer than it is, or the camber of the road would swallow one side.
          vec4 v = viewMatrix*p; v.xyz *= 1. - .07/length(v.xyz);
          gl_Position = projectionMatrix*v;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vAt; varying vec3 vP; varying float vDark;
        ${ATMOS_GLSL}
        void main(){
          vec2 q = max(abs(vAt) - .30, 0.)/.70;
          float under = 1. - smoothstep(0., 1., length(q));
          gl_FragColor = vec4(vec3(.012, .013, .016), under*vDark*(1. - hazeAmount(cameraPosition, vP)));
        }`,
    }), FEET)
    this.feet.frustumCulled = false
    this.feet.visible = false
    this.feet.renderOrder = 5
    this.group.add(this.feet)
  }

  adopt(kit: Kit) {
    if (this.mesh || !kit.geo.truck || !kit.geo.dog || !kit.geo.man) return
    // Both travellers ride the same loaded motorcycle, which comes as a file of its own.
    for (const far of ['', '_far']) for (const who of ['tourer', 'tourer_wave']) {
      kit.geo[who + far] = mergeGeometries([kit.geo[`tourer_bike${far}`], kit.geo[who + far]])
    }
    let v = 0
    let i = 0
    for (const n of NAMES) {
      v += kit.geo[n].attributes.position.count
      i += kit.geo[n].index!.count
    }
    const mesh = new THREE.BatchedMesh(ROOM, v, i, crowdMaterial(this.table))
    for (const n of NAMES) this.ids.set(n, mesh.addGeometry(kit.geo[n]))
    for (let k = 0; k < ROOM; k++) mesh.setVisibleAt(mesh.addInstance(0), false)
    mesh.frustumCulled = false
    mesh.sortObjects = false
    mesh.receiveShadow = true
    mesh.customDepthMaterial = crowdShade(this.table)
    this.group.add(mesh)
    this.mesh = mesh
    const geo = GLAZED.map((n) => kit.geo[`${n}_glass`])
    const glass = new THREE.BatchedMesh(PANES, geo.reduce((a, g) => a + g.attributes.position.count, 0), geo.reduce((a, g) => a + g.index!.count, 0), paneMaterial())
    GLAZED.forEach((n, k) => this.ids.set(`${n}_glass`, glass.addGeometry(geo[k])))
    for (let k = 0; k < PANES; k++) glass.setVisibleAt(glass.addInstance(0), false)
    glass.frustumCulled = false
    glass.renderOrder = 4
    this.group.add(glass)
    this.glass = glass
  }

  set shadows(on: boolean) {
    if (this.mesh) this.mesh.castShadow = on
  }

  private color(hex: number) {
    let c = this.paints.get(hex)
    if (!c) this.paints.set(hex, (c = new THREE.Color(hex)))
    return c
  }

  private put(name: string, m: THREE.Matrix4, paint: number, accent: number, lamp = 0, tail = 0, step = 0, stride = 0, hip = 0, graze = 0) {
    const mesh = this.mesh!
    if (this.used >= ROOM) return
    const n = this.used++
    mesh.setGeometryIdAt(n, this.ids.get(name)!)
    mesh.setMatrixAt(n, m)
    mesh.setVisibleAt(n, true)
    const t = this.table.image.data as Float32Array
    const a = this.color(paint)
    const b = this.color(accent)
    t.set([a.r, a.g, a.b, lamp, b.r, b.g, b.b, tail, step, stride, hip, graze], n * CROWD_ROW * 4)
  }

  /** How something at (x, z) sounds from the saddle: loudness and side. */
  private hear(b: Bike, x: number, z: number, reach: number): [number, number] {
    const dx = x - b.x
    const dz = z - b.z
    const d = Math.hypot(dx, dz)
    return [1 / (1 + (d / reach) ** 2), clamp((-dx * Math.cos(b.yaw) + dz * Math.sin(b.yaw)) / Math.max(6, d), -1, 1)]
  }

  /** `blocked` says how fast something may go for the toy train. */
  think(dt: number, b: Bike, horn: boolean, auto: boolean, blocked: (at: Thing, dir: 1 | -1) => number) {
    const { traffic, herd, sound } = this
    traffic.update(dt, b, herd.onRoad, horn, blocked)
    herd.update(dt, b, traffic.cars, horn)
    const g = traffic.guide(dt, b, herd.onRoad, auto)
    b.clear = Math.min(g.clear, blocked({ s: b.s, d: b.d, half: 1, wide: auto ? 0.8 : 0.34, v: b.v }, 1))
    b.line = g.line

    for (const h of traffic.hails) {
      const p = this.world.at(h.car.s, this.p)
      const [near, pan] = this.hear(b, p.x + Math.cos(p.th) * h.car.d, p.z - Math.sin(p.th) * h.car.d, 55)
      Object.assign(sound.horn, { near, pan, make: h.car.make })
      sound.horn.count++
      if (h.what === 'greet') this.greeted++
    }
    for (const c of herd.calls) {
      const [near, pan] = this.hear(b, c.x, c.z, 22)
      Object.assign(sound.call, { near, pan, kin: c.kin })
      sound.call.count++
    }
    sound.bells = 0
    for (const c of herd.beasts) {
      if (c.kin !== 'goat' && c.kin !== 'yak') continue
      const [near, pan] = this.hear(b, c.x, c.z, 16)
      const loud = near * (0.25 + c.gait)
      if (loud > sound.bells) {
        sound.bells = loud
        sound.bellPan = pan
      }
    }
    sound.near = 0
    for (const c of traffic.cars) {
      const p = this.world.at(c.s, this.p)
      const x = p.x + Math.cos(p.th) * c.d
      const z = p.z - Math.sin(p.th) * c.d
      const [near, pan] = this.hear(b, x, z, 20)
      if (near <= sound.near) continue
      sound.near = near
      sound.pan = pan
      sound.big = c.make === 'truck' || c.make === 'bus' ? 1 : c.make === 'hatch' || c.make === 'jeep' ? 0.5 : 0.15
      // Closing speed along the line between them.
      const gap = Math.hypot(x - b.x, z - b.z) || 1
      const away = ((x - b.x) * (Math.sin(p.th) * c.v - Math.sin(b.yaw) * b.v) + (z - b.z) * (Math.cos(p.th) * c.v - Math.cos(b.yaw) * b.v)) / gap
      sound.shift = 343 / (343 + clamp(away, -60, 60))
    }
  }

  /** After the bike has moved. */
  settle(b: Bike) {
    this.herd.part(b, this.traffic.cars)
    this.traffic.part(b)
  }

  /** `dim` is 1 when everyone has their lights on. */
  draw(b: Bike, ox: number, oz: number, night: number, dim: boolean, cx: number, cz: number) {
    const { mesh, pools } = this
    if (!mesh) return
    this.used = this.panes = 0
    this.lit = this.stood = 0
    if (this.painted) this.stand(b, ox, oz)
    for (const c of this.traffic.cars) this.vehicle(c, b, ox, oz, night, dim, cx, cz)
    for (const c of this.herd.beasts) if ((c.x - cx) ** 2 + (c.z - cz) ** 2 < FOLK_TO ** 2) this.beast(c, b, ox, oz, cx, cz)
    if (this.rehearsing) this.rehearse(b, ox, oz)
    for (let k = this.used; k < this.last; k++) mesh.setVisibleAt(k, false)
    for (let k = this.panes; k < PANES; k++) this.glass!.setVisibleAt(k, false)
    this.last = this.used
    this.table.needsUpdate = true
    pools.count = this.lit
    pools.visible = this.lit > 0
    pools.material.uniforms.uNight.value = night
    if (this.lit) pools.instanceMatrix.needsUpdate = true
    this.feet.count = this.stood
    this.feet.visible = this.stood > 0
    if (this.stood) this.feet.instanceMatrix.needsUpdate = true
  }

  private rehearse(b: Bike, ox: number, oz: number) {
    const m = this.m.makeScale(1e-3, 1e-3, 1e-3).setPosition(b.x - ox, this.world.at(b.s, this.p).y + 0.6, b.z - oz)
    this.put('goat', m, 0xffffff, 0xffffff)
    const glass = this.glass!
    if (this.panes < PANES) {
      glass.setMatrixAt(this.panes, m)
      glass.setVisibleAt(this.panes++, true)
    }
    if (this.lit < POOLS) this.pools.setMatrixAt(this.lit++, m)
    if (this.stood < FEET) this.feet.setMatrixAt(this.stood++, m)
  }

  /** The patch under the rider's own bike. */
  private stand(b: Bike, ox: number, oz: number) {
    const { x, y, z, a, m } = this
    const { half, wide } = BUILD.tourer
    const fx = Math.sin(b.yaw)
    const fz = Math.cos(b.yaw)
    const slope = (at: number) => this.world.at(b.s + at, this.p).y
    z.set(fx, (slope(1) - slope(-1)) / 2, fz).normalize()
    this.world.at(b.s, this.p)
    x.set(z.z, -this.p.bank, -z.x).normalize()
    y.crossVectors(z, x)
    this.patch(m.makeBasis(x, y, z).setPosition(a.set(b.x - ox, this.p.y - this.p.bank * b.d, b.z - oz)), half, wide)
  }

  /**
   * Where the sun draws real shadows this is only the gloom right underneath, where no sky reaches;
   * without it everything seems to hover. Where it does not, it stands in for the shadow.
   */
  private patch(at: THREE.Matrix4, half: number, wide: number, dark = this.painted ? 0.62 : 0.85) {
    if (this.stood >= FEET) return
    const k = this.painted ? 1 : 1.12
    this.spin.copy(at).scale(this.a.set(wide * 1.9 * k, dark, half * 2.2 * k))
    this.spin.elements[13] += this.painted ? 0.03 : 0.012
    this.feet.setMatrixAt(this.stood++, this.spin)
  }

  private vehicle(c: Car, b: Bike, ox: number, oz: number, night: number, dim: boolean, cx: number, cz: number) {
    const { world: w, p, q, x, y, z, a, m, body, spin } = this
    const [fore, aft] = BUILD[c.make].axles
    // Each end stands on its own piece of road, the back end following the line of the front.
    const lag = c.pace > 0.3 ? (c.side * (fore - aft)) / Math.max(4, c.pace) : 0
    const on = (at: number, d: number, out: THREE.Vector3, r = p) => {
      w.at(c.s + at * c.dir, r)
      return out.set(r.x + Math.cos(r.th) * d - ox, r.y - r.bank * d, r.z - Math.sin(r.th) * d - oz)
    }
    on(fore, c.d, this.b)
    on(aft, c.d - lag, a, q)
    z.subVectors(this.b, a).normalize()
    x.set(z.z, 0, -z.x).normalize()
    const two = c.make === 'scooter' || c.make === 'tourer'
    x.y = -p.bank * c.dir - (two ? Math.tan(clamp(c.lean, -0.7, 0.7)) : -c.lean * 0.10)
    x.normalize()
    y.crossVectors(z, x).normalize()
    a.lerp(this.b, -aft / (fore - aft))
    body.makeBasis(x, y, z).setPosition(a)
    const far = Math.hypot(a.x + ox - cx, a.z + oz - cz)
    const lamp = c.flash > 0 ? (Math.sin(c.flash * 22) > 0 ? 7 : 0.4) : dim ? 5.5 : two ? 1.6 : 0.12
    const tail = c.braking ? 6 : dim ? 2.6 : 0.15
    const name = c.make === 'tourer' && c.waving > 0.5 ? 'tourer_wave' : c.make
    const close = far < PLAIN.car * this.fine
    if (close && GLAZED.includes(c.make) && this.panes < PANES) {
      const glass = this.glass!
      glass.setGeometryIdAt(this.panes, this.ids.get(`${c.make}_glass`)!)
      glass.setMatrixAt(this.panes, body)
      glass.setVisibleAt(this.panes++, true)
    }
    this.put(close ? name : `${name}_far`, body, c.paint, c.accent, lamp, tail)
    if (far < (this.painted ? 300 : 90)) {
      // Flat on the road, however far a bike leans over it.
      m.copy(body)
      if (two) {
        x.set(z.z, -p.bank * c.dir, -z.x).normalize()
        m.makeBasis(x, y.crossVectors(z, x), z).setPosition(a)
      }
      this.patch(m, BUILD[c.make].half, BUILD[c.make].wide)
    }
    if (far < WHEELS_TO) {
      const k = q.k * c.dir
      for (const [wx, wz, r, wide] of WHEELS[c.make]) for (const side of wx ? [1, -1] : [1]) {
        m.copy(body).multiply(spin.makeTranslation(wx * side, r, wz))
        if (wz > 0) m.multiply(spin.makeRotationY(clamp((fore - aft) * k + c.side * 0.12, -0.6, 0.6)))
        m.multiply(spin.makeRotationX((c.rolled / r) % (Math.PI * 2))).multiply(spin.makeScale(wide, r, r))
        this.put(far < PLAIN.wheel * this.fine ? ROLLS[c.make] : `${ROLLS[c.make]}_far`, m, TYRE, TYRE)
      }
    }
    if (night > 0.05 && this.lit < POOLS && far < 420 && Math.abs(c.s - b.s) < 420) {
      const long = 15
      on(fore + 0.9 + long / 2, c.d, a)
      on(fore + 0.9, c.d, this.b, q)
      z.subVectors(a, this.b).normalize()
      x.set(z.z, -p.bank * c.dir, -z.x).normalize()
      y.crossVectors(z, x)
      // The plane's own v runs towards -z.
      m.makeBasis(x.negate(), y, z.negate()).scale(this.a.set(two ? 3.4 : 5.6, 1, long))
      on(fore + 0.9 + long / 2, c.d, a)
      m.setPosition(a.x, a.y + 0.07, a.z)
      this.pools.setMatrixAt(this.lit++, m)
    }
  }

  private beast(c: Beast, b: Bike, ox: number, oz: number, cx: number, cz: number) {
    this.m.makeRotationY(c.yaw).scale(this.a.setScalar(c.size)).setPosition(c.x - ox, c.y, c.z - oz)
    const person = HIP[c.kin] < 0
    let head = c.graze
    if (person) {
      // A passing motorcycle is something to look at, as far as a neck will turn.
      const dx = b.x - c.x
      const dz = b.z - c.z
      const d = Math.hypot(dx, dz)
      const to = wrapAngle(Math.atan2(dx, dz) - c.yaw)
      head = clamp(to, -1.1, 1.1) * clamp((24 - d) / 10, 0, 1) * clamp((2.7 - Math.abs(to)) / 0.8, 0, 1) * (c.kin === 'chaiwala' ? 0.5 : 1)
    }
    const big = Math.abs(HIP[c.kin]) * c.size
    if ((c.x - cx) ** 2 + (c.z - cz) ** 2 < 50 * 50) this.patch(this.m, person ? 0.3 : big * 1.05, person ? 0.34 : big * 0.72, person ? 0.8 : 0.8)
    const near = (c.x - cx) ** 2 + (c.z - cz) ** 2 < (PLAIN.folk * this.fine) ** 2
    this.put(near ? c.kin : `${c.kin}_far`, this.m, c.coat, c.second, 0, 0, c.step, swing(c), HIP[c.kin], head)
  }

  /** The touring rider or animal nearest the given point, for photographs. */
  get cars(): readonly Car[] {
    return this.traffic.cars
  }

  dispose() {
    this.mesh?.dispose()
    ;(this.mesh?.material as THREE.Material | undefined)?.dispose()
    this.glass?.dispose()
    ;(this.glass?.material as THREE.Material | undefined)?.dispose()
    this.table.dispose()
    this.pools.geometry.dispose()
    this.pools.material.dispose()
    this.pools.dispose()
    this.feet.geometry.dispose()
    this.feet.material.dispose()
    this.feet.dispose()
  }
}
