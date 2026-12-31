import type * as THREE from 'three'
import { clamp, damp } from '../world/noise.ts'
import type { World } from '../world/World.ts'

const LEASH = 45

/** A camera that goes where it is pushed: drag to look, W A S D to walk, E and Q to rise and sink, wheel to zoom. */
export class PhotoRig {
  x = 0
  y = 0
  z = 0
  yaw = 0
  pitch = 0
  fov = 50
  private vx = 0
  private vy = 0
  private vz = 0
  private want = 50
  private fresh = true
  /** A second finger on the picture, for pinching. */
  private pinch: { id: number; x: number; y: number } | null = null
  private drag: { id: number; x: number; y: number } | null = null

  constructor(private el: HTMLElement) {
    el.addEventListener('pointerdown', this.down)
    addEventListener('pointermove', this.move)
    addEventListener('pointerup', this.up)
    addEventListener('pointercancel', this.up)
    el.addEventListener('wheel', this.wheel, { passive: true })
  }
  /** Only listens while photographs are being taken. */
  active = false

  private down = (e: PointerEvent) => {
    if (!this.active) return
    const at = { id: e.pointerId, x: e.clientX, y: e.clientY }
    if (this.drag && e.pointerType === 'touch') this.pinch = at
    else this.drag = at
  }
  private move = (e: PointerEvent) => {
    const d = this.drag
    const q = this.pinch
    if (d && q && (e.pointerId === d.id || e.pointerId === q.id)) {
      const one = e.pointerId === d.id ? d : q
      const was = Math.hypot(d.x - q.x, d.y - q.y)
      one.x = e.clientX
      one.y = e.clientY
      return this.zoom(was / Math.max(20, Math.hypot(d.x - q.x, d.y - q.y)))
    }
    if (!d || d.id !== e.pointerId) return
    const k = (this.fov / 60) * 0.0032
    this.yaw += (e.clientX - d.x) * k
    this.pitch = clamp(this.pitch + (e.clientY - d.y) * k, -1.35, 1.35)
    d.x = e.clientX
    d.y = e.clientY
  }
  private up = (e: PointerEvent) => {
    if (e.pointerId === this.drag?.id) {
      this.drag = this.pinch
      this.pinch = null
    } else if (e.pointerId === this.pinch?.id) this.pinch = null
  }
  private wheel = (e: WheelEvent) => {
    if (this.active) this.want = clamp(this.want * Math.exp(e.deltaY * 0.0011), 12, 88)
  }
  zoom(by: number) {
    this.want = clamp(this.want * by, 12, 88)
  }

  /** Starts from wherever the riding camera was, or, if that was the rider's own eyes, from in front with the bike in the picture. */
  enter(cam: THREE.PerspectiveCamera, ox: number, oz: number, bike: { x: number; y: number; z: number; yaw: number }) {
    const e = cam.matrixWorld.elements
    this.x = cam.position.x + ox
    this.y = cam.position.y
    this.z = cam.position.z + oz
    this.yaw = Math.atan2(-e[8], -e[10])
    this.pitch = Math.asin(clamp(-e[9], -1, 1))
    this.fov = this.want = clamp(cam.fov, 12, 88)
    if (Math.hypot(this.x - bike.x, this.z - bike.z) < 1.5) {
      // Out over the road, ahead and to the right.
      const fx = Math.sin(bike.yaw)
      const fz = Math.cos(bike.yaw)
      const [ahead, right] = [2.7, 2.3]
      this.x = bike.x + fx * ahead - fz * right
      this.y = bike.y + 1.3
      this.z = bike.z + fz * ahead + fx * right
      this.yaw = Math.atan2(bike.x - this.x, bike.z - this.z)
      this.pitch = -0.1
      this.fov = this.want = 46
    }
    this.vx = this.vy = this.vz = 0
    this.active = this.fresh = true
  }
  leave() {
    this.active = false
    this.drag = this.pinch = null
  }

  /** `push` is right, up and forward, -1 to 1. */
  update(dt: number, cam: THREE.PerspectiveCamera, world: World, push: { x: number; y: number; z: number; turn: number; tilt: number }, at: { x: number; y: number; z: number }, ox: number, oz: number) {
    const k = damp(7, dt)
    const speed = 4.5 * Math.min(1, this.fov / 45)
    const sx = Math.sin(this.yaw)
    const sz = Math.cos(this.yaw)
    this.yaw -= push.turn * dt * 1.1 * (this.fov / 60)
    this.pitch = clamp(this.pitch + push.tilt * dt * 0.8 * (this.fov / 60), -1.35, 1.35)
    // The rider's right is (-cos, sin) of the heading.
    this.vx += ((sx * push.z - sz * push.x) * speed - this.vx) * k
    this.vz += ((sz * push.z + sx * push.x) * speed - this.vz) * k
    this.vy += (push.y * speed * 0.7 - this.vy) * k
    this.x += this.vx * dt
    this.y += this.vy * dt
    this.z += this.vz * dt
    const away = Math.hypot(this.x - at.x, this.z - at.z)
    if (away > LEASH) {
      this.x = at.x + ((this.x - at.x) / away) * LEASH
      this.z = at.z + ((this.z - at.z) / away) * LEASH
    }
    this.y = clamp(this.y, world.height(this.x, this.z) + 0.35, at.y + 26)
    this.fov += (this.want - this.fov) * (this.fresh ? 1 : damp(8, dt))
    this.fresh = false
    cam.up.set(0, 1, 0)
    cam.position.set(this.x - ox, this.y, this.z - oz)
    const c = Math.cos(this.pitch)
    cam.lookAt(cam.position.x + Math.sin(this.yaw) * c, cam.position.y + Math.sin(this.pitch), cam.position.z + Math.cos(this.yaw) * c)
    if (Math.abs(cam.fov - this.fov) > 0.01) {
      cam.fov = this.fov
      cam.updateProjectionMatrix()
    }
  }

  dispose() {
    this.el.removeEventListener('pointerdown', this.down)
    removeEventListener('pointermove', this.move)
    removeEventListener('pointerup', this.up)
    removeEventListener('pointercancel', this.up)
    this.el.removeEventListener('wheel', this.wheel)
  }
}
