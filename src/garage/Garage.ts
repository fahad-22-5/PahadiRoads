import * as THREE from 'three'
import type { Running } from '../audio/engine.ts'
import type { Place } from '../audio/nature.ts'
import type { BikeStand } from '../bike/bikeModel.ts'
import { Bike } from '../bike/physics.ts'
import type { BikeSpec } from '../bike/spec.ts'
import { behind, bikeMaterial, loadKit } from '../render/assets.ts'
import { atmos } from '../render/atmosphere.ts'
import { visor } from '../render/visor.ts'
import { clamp, damp, lerp } from '../world/noise.ts'

const FOV = 32
/** Space the panel takes beside or below the bike, in CSS pixels. Matches style.css. */
const PANEL = 420
const NARROW = 820
/** Seconds the engine runs after it is started, with two blips of the throttle. */
const RUN = 5.2

/** The shed, its light and the bike on the turntable. It borrows the ride's own lights, so opening it compiles nothing new. */
export class Garage {
  readonly group = new THREE.Group()
  inside = false
  /** The bike standing still, for the model and the engine sound. */
  readonly parked: Bike
  /** How loud its engine is, 0-1. */
  running = 0
  private table: THREE.Mesh | null = null
  private finish = bikeMaterial(false)
  private env: THREE.WebGLRenderTarget | null = null
  private spin = 0
  private turn = 0.3
  private drag: number | null = null
  private since = Infinity
  private away: THREE.Object3D[] = []
  private kept: number[] = []

  constructor(private gl: THREE.WebGLRenderer, private scene: THREE.Scene, private sun: THREE.DirectionalLight, private fill: THREE.HemisphereLight, private stand: BikeStand, spec: BikeSpec) {
    this.parked = new Bike(spec)
    this.group.visible = false
    const el = gl.domElement
    el.addEventListener('pointerdown', this.grab)
    addEventListener('pointermove', this.move)
    addEventListener('pointerup', this.release)
    addEventListener('pointercancel', this.release)
  }

  private grab = (e: PointerEvent) => {
    if (this.inside) this.drag = e.clientX
  }
  private move = (e: PointerEvent) => {
    if (this.drag === null) return
    this.turn = clamp((e.clientX - this.drag) * 0.6, -9, 9)
    this.spin += (e.clientX - this.drag) * 0.0085
    this.drag = e.clientX
  }
  private release = () => {
    this.drag = null
  }

  /** Fetches the shed. Rejects if it cannot be had, and can be tried again. */
  async open() {
    if (this.table) return
    const kit = await loadKit('garage')
    if (this.table) return
    const make = (name: string) => {
      if (!kit.geo[name]) throw new Error(`The garage model is missing the "${name}" node`)
      const m = new THREE.Mesh(kit.geo[name], this.finish.material)
      m.receiveShadow = true
      this.group.add(m)
      return m
    }
    make('shed')
    this.table = make('turntable')
    this.bake()
  }

  /** What chrome and paint reflect in here: a wide bright doorway, tube lights and warm walls. */
  private bake() {
    const box = new THREE.Scene()
    const flat = (r: number, g: number, b: number) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), side: THREE.DoubleSide })
    const room = new THREE.Mesh(new THREE.BoxGeometry(12, 5, 12), flat(0.2, 0.19, 0.17))
    room.position.y = 1.6
    box.add(room)
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 12).rotateX(-Math.PI / 2), flat(0.16, 0.13, 0.1))
    floor.position.y = -0.88
    box.add(floor)
    const panel = (w: number, h: number, x: number, y: number, z: number, c: [number, number, number]) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), flat(...c))
      m.position.set(x, y, z)
      m.lookAt(0, 0.4, 0)
      box.add(m)
    }
    panel(7, 2.6, -1, 1.3, 5.6, [2.6, 2.45, 2.2])
    panel(4.5, 0.5, -2, 3.9, 0.6, [5.5, 5, 4.2])
    panel(4.5, 0.5, 2.4, 3.9, -0.8, [5.5, 5, 4.2])
    panel(1.6, 1.2, 1.7, 1.9, -5.4, [1.5, 1.4, 1.4])
    const pm = new THREE.PMREMGenerator(this.gl)
    this.env = pm.fromScene(box, 0.02, 0.1, 20, { size: 128 })
    pm.dispose()
    box.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      o.geometry.dispose()
      ;(o.material as THREE.Material).dispose()
    })
  }

  /** `world` is everything outside, hidden while the shutters are down. */
  enter(world: THREE.Object3D[]) {
    if (this.inside || !this.table) return
    this.inside = true
    this.spin = -0.95
    this.turn = 0.3
    this.away = world.filter((o) => o.visible)
    for (const o of this.away) o.visible = false
    this.group.visible = true
    const s = this.sun.shadow
    const c = s.camera
    behind.uShy.value = 0
    this.kept = [c.right, s.bias, s.normalBias, s.radius]
    c.left = c.bottom = -2.4
    c.right = c.top = 2.4
    c.updateProjectionMatrix()
    s.bias = -0.0002
    s.normalBias = 0.006
    s.radius = 3
  }

  leave(cam: THREE.PerspectiveCamera) {
    if (!this.inside) return
    this.inside = false
    this.running = 0
    this.since = Infinity
    this.drag = null
    for (const o of this.away) o.visible = true
    this.away = []
    this.group.visible = false
    const s = this.sun.shadow
    const c = s.camera
    const [reach, bias, normalBias, radius] = this.kept
    c.left = c.bottom = -reach
    c.right = c.top = reach
    c.updateProjectionMatrix()
    Object.assign(s, { bias, normalBias, radius })
    cam.clearViewOffset()
  }

  /** Puts another bike's engine under the throttle and starts it. */
  start(spec: BikeSpec) {
    this.parked.spec = spec
    this.parked.rpm = spec.idle * 0.5
    this.since = 0
  }

  /** Rain can still be heard on the tin roof; the rest of the valley is outside. */
  indoors(p: Place): Place {
    return { ...p, speed: 0, gravel: 0, scrape: 0, wind: p.wind * 0.2, river: p.river * 0.15, forest: p.forest * 0.3, train: p.train * 0.25 }
  }

  get engine(): Running {
    return this.parked
  }

  update(dt: number, t: number, cam: THREE.PerspectiveCamera, ready: boolean) {
    // Once left, its light and its shifted picture must not reach the ride.
    if (!this.inside) return
    // ---- light
    const { sun, fill, scene } = this
    scene.environment = this.env!.texture
    scene.environmentIntensity = 0.62
    sun.color.setRGB(1, 0.86, 0.66)
    sun.intensity = 4.1
    sun.position.set(-3.4, 6.2, 5.2)
    sun.target.position.set(0, 0.3, 0)
    fill.color.setRGB(1, 0.93, 0.82)
    fill.groundColor.setRGB(0.42, 0.3, 0.22)
    fill.intensity = 1.55
    for (const u of [atmos.uHaze, atmos.uMist, atmos.uPool, atmos.uRain, atmos.uSnow, atmos.uWet, atmos.uNight, visor.uDrops]) u.value = 0
    this.finish.lamp.set(2.9, 1.6, 0.57)
    atmos.uTime.value = t

    // ---- engine: a start, two blips, then a spell of idling
    const b = this.parked
    if (ready) this.since += dt
    const s = this.since
    const blip = (s > 0.75 && s < 1.15) || (s > 1.75 && s < 2.35)
    const on = s < RUN ? 1 : 0
    b.throttle += ((blip ? 1 : 0) - b.throttle) * damp(14, dt)
    const goal = lerp(b.spec.idle, b.spec.redline * 0.72, b.throttle)
    b.rpm += (goal - b.rpm) * damp(goal > b.rpm ? 6.5 : 3.2, dt)
    this.running += (on - this.running) * damp(on ? 9 : 2.2, dt)

    // ---- turntable
    if (this.drag === null) {
      this.turn += (0.3 - this.turn) * damp(1.6, dt)
      this.spin += this.turn * dt
    } else this.turn *= 1 - damp(12, dt)
    b.yaw = this.spin
    this.table!.rotation.y = this.spin
    const { model } = this.stand
    model.root.position.set(0, 0, 0)
    model.rider.show('none')
    // With the engine off nothing shivers.
    const rpm = b.rpm
    if (this.running < 0.02) b.rpm = 1e5
    // Lit, but dim enough that the shape of the lamp still shows.
    model.apply(b, t, this.running * 0.14, 0, 0)
    b.rpm = rpm

    // ---- camera: far enough back that the whole bike fits beside the panel
    const w = this.gl.domElement.clientWidth
    const h = this.gl.domElement.clientHeight
    const side = w > NARROW
    const free = side ? w - PANEL : w
    const tall = side ? h : h * 0.44
    const half = Math.tan(THREE.MathUtils.degToRad(FOV / 2))
    const far = clamp(Math.max((1.5 * h) / (half * free), (1.1 * h) / (half * tall)), 3.4, 11)
    cam.fov = FOV
    cam.up.set(0, 1, 0)
    cam.position.set(0, 0.62 + far * 0.13, far)
    cam.lookAt(0, side ? 0.68 : 0.6, 0)
    // Slide the picture over so the turntable sits in the middle of the space that is left.
    cam.setViewOffset(w, h, side ? PANEL / 2 : 0, side ? 0 : h * 0.28, w, h)
  }

  dispose() {
    this.gl.domElement.removeEventListener('pointerdown', this.grab)
    removeEventListener('pointermove', this.move)
    removeEventListener('pointerup', this.release)
    removeEventListener('pointercancel', this.release)
    this.finish.material.dispose()
    this.env?.dispose()
  }
}
