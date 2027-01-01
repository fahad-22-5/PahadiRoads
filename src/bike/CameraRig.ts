import * as THREE from 'three'
import { STILL } from '../core/rush.ts'
import type { CameraMode } from '../core/store.ts'
import { clamp, damp, lerp, smoothstep, wrapAngle } from '../world/noise.ts'
import { newRoadPoint, type World } from '../world/World.ts'
import type { Look } from './Look.ts'
import type { Bike } from './physics.ts'

/** About how high the handlebars are, in metres. */
const BARS = 1.05
const AHEAD = { yaw: 0, pitch: 0, away: false }

/** All camera state is in world space (doubles), so origin shifts are invisible. */
export class CameraRig {
  x = 0
  y = 0
  z = 0
  yaw = 0
  private lookYaw = 0
  private roll = 0
  private fov = 62
  private dist = 5
  private by = 0
  private pitch = 0
  private shake = 0
  private lift = 0
  private mode: CameraMode | 'rest' | null = null
  /** How far the bike rests onto the rider's boot while it stands, in radians to the left. */
  tipped = 0
  /** How much of the rush of speed to show, 0-1. */
  rush = 0
  /** Says whether a spot is inside a passing vehicle. */
  covered: (x: number, z: number, near: number) => boolean = () => false
  /** How far back the camera may stand before something is in the way, as a share of where it wants to be. */
  private room = 1
  private shot = -1
  private shotTime = 0
  private shotS = 0
  private shotD = 0
  private shotH = 0
  /** The buzz of the engine as it reaches the camera, up and across. */
  private buzz = [0, 0]
  private p = newRoadPoint()
  private target = new THREE.Vector3()
  private up = new THREE.Vector3()
  private fwd = new THREE.Vector3()

  snap() {
    this.mode = null
  }

  update(dt: number, cam: THREE.PerspectiveCamera, b: Bike, world: World, mode: CameraMode, ox: number, oz: number, t: number, place: { x: number; z: number } | null = null, eyes: Pick<Look, 'yaw' | 'pitch' | 'away'> = AHEAD) {
    // The film crew cannot see through the rider's eyes, so looking around goes back to the bike.
    if (mode === 'cinematic' && eyes.away) mode = 'chase'
    const now = place ? 'rest' : mode
    const fresh = this.mode !== now
    this.mode = now
    // A big single shakes most at idle and again near the top; between them it hums.
    const turning = STILL || b.rpm > 5e4 ? 0 : b.rpm / 60
    const strong = b.spec.thump * (smoothstep(3000, 700, b.rpm) * 0.8 + smoothstep(3200, 6000, b.rpm) * 0.55 + 0.22 + b.throttle * 0.25)
    this.buzz[0] = turning ? Math.sin(t * turning * Math.PI) * strong : 0
    this.buzz[1] = turning ? Math.sin(t * turning * Math.PI * 2 + 1.3) * strong * 0.6 : 0
    if (place) this.rest(cam, b, world, place, ox, oz, fresh, t)
    else if (mode === 'cinematic') this.cinematic(dt, cam, b, world, ox, oz, fresh, t)
    else if (mode === 'handlebar') this.handlebar(dt, cam, b, ox, oz, fresh, eyes, t)
    else this.chase(dt, cam, b, world, ox, oz, fresh, eyes, t)
    this.yaw = Math.atan2(this.fwd.x, this.fwd.z)
  }

  private chase(dt: number, cam: THREE.PerspectiveCamera, b: Bike, world: World, ox: number, oz: number, fresh: boolean, eyes: Pick<Look, 'yaw' | 'pitch'>, t: number) {
    // Look toward where the road is going, not just where the bike points.
    world.at(b.s + 9 + b.v * 0.75, this.p)
    const ahead = wrapAngle(this.p.th - b.yaw)
    // The view stays with the way the bike is going, so a slide is seen from behind.
    const goal = b.yaw + clamp(ahead, -0.9, 0.9) * 0.3 - b.slide * 0.15
    const speed = smoothstep(2, 30, b.v)
    if (fresh) {
      this.lookYaw = goal
      this.by = b.y
      this.pitch = b.roadPitch
      this.dist = 5
      this.roll = 0
    }
    this.lookYaw += wrapAngle(goal - this.lookYaw) * damp(lerp(2.6, 4.4, speed), dt)
    this.by += (b.y - this.by) * damp(13, dt)
    this.pitch += (b.roadPitch - this.pitch) * damp(2.4, dt)
    this.dist += (4.9 + speed * 1.2 + clamp(b.accel, -8, 5) * 0.16 - this.dist) * damp(3.2, dt)
    this.roll += (b.lean * 0.27 - this.roll) * damp(5, dt)
    this.shake += (b.rattle * smoothstep(3, 12, b.v) * 1.05 + b.scrape + Math.min(1.5, b.hit * 0.6) + b.spin * 0.25 - this.shake) * damp(12, dt)
    if (STILL) this.shake = this.roll = 0

    // Swung round the bike when the rider looks about; 0 when not.
    const turned = Math.min(1, Math.abs(eyes.yaw))
    const sx = Math.sin(this.lookYaw + eyes.yaw)
    const sz = Math.cos(this.lookYaw + eyes.yaw)
    const slope = this.pitch * Math.cos(eyes.yaw)
    // Drift slightly to the outside of the bend so the bike leans into frame.
    const side = -b.lean * 0.42 * (1 - turned)
    // With a bus where the camera would be, it comes in closer to the bike.
    let room = 1
    while (room > 0.4 && this.covered(b.x - sx * this.dist * room, b.z - sz * this.dist * room, 0.35)) room -= 0.12
    this.room = fresh || room < this.room ? room : this.room + (room - this.room) * damp(2.5, dt)
    const back = this.dist * this.room * Math.cos(slope * 0.8) * Math.cos(eyes.pitch * 0.8)
    // A chase camera floats on a mount of its own: the road reaches it, the engine hardly.
    const { rush } = this
    const drift = STILL ? 0 : 0.012 * speed * (1 + rush * 0.8)
    const jx = Math.sin(b.s * 7.1) * 0.02 * this.shake + (Math.sin(t * 1.7) + Math.sin(t * 2.9 + 1)) * drift
    const jy = Math.sin(b.s * 9.7 + 1) * 0.03 * this.shake + (Math.sin(t * 2.3 + 2) + Math.sin(t * 3.7)) * drift * 0.7 + this.buzz[0] * 0.0008
    const x = b.x - sx * back + sz * side + sz * jx
    const z = b.z - sz * back - sx * side - sx * jx
    let y = this.by + 1.92 + speed * 0.12 - b.tuck * 0.22 + b.heave * 0.4 - Math.sin(slope * 0.8) * this.dist + jy + Math.sin(eyes.pitch * 0.8) * this.dist
    // Slide forward off hillsides, then lift if still too low.
    const ground = Math.max(world.height(x, z), world.height(x + sz * 0.7, z - sx * 0.7), world.height(x - sz * 0.7, z + sx * 0.7))
    const need = Math.max(0, ground + 0.75 - y)
    this.lift += (need - this.lift) * damp(need > this.lift ? 14 : 3, dt)
    y += this.lift
    this.x = x
    this.y = y
    this.z = z
    cam.position.set(x - ox, y, z - oz)
    // Looking sideways the bike itself is the middle of the picture, not the road beyond it.
    const reach = 7 - 4.5 * turned
    this.target.set(b.x + sx * reach + sz * side * 0.4 - ox, this.by + 1.18 + Math.sin(slope) * reach - Math.min(0, eyes.pitch) * 5, b.z + sz * reach - sx * side * 0.4 - oz)
    this.aim(cam, this.roll * Math.cos(eyes.yaw))
    this.lens(cam, lerp(50, 64, speed) + clamp(b.accel, -5, 5) * 0.7 + b.tuck * 3 + rush * 8, dt, fresh)
  }

  private handlebar(dt: number, cam: THREE.PerspectiveCamera, b: Bike, ox: number, oz: number, fresh: boolean, eyes: Pick<Look, 'yaw' | 'pitch'>, t: number) {
    if (fresh) this.roll = b.lean
    // The wind takes hold of the helmet: slow shoves, and a quick flutter on top of them.
    const { rush } = this
    const gale = STILL ? 0 : rush * (0.7 + 0.3 * Math.sin(t * 0.9) * Math.sin(t * 2.3 + 1))
    const tug = gale * (Math.sin(t * 5.3) * 0.5 + Math.sin(t * 8.9 + 1.7) * 0.3 + Math.sin(t * 23.1) * 0.2)
    const lash = gale * (Math.sin(t * 6.7 + 0.6) * 0.45 + Math.sin(t * 11.9) * 0.3 + Math.sin(t * 29.3 + 2) * 0.25)
    const a = b.lean
    // Far enough back that both hands are in the picture, further still on a tall phone. Looking down or
    // aside brings the head forward over the tank, where there is more of the bike to see.
    const over = Math.max(smoothstep(0.1, 0.75, eyes.pitch), smoothstep(0.7, 2, Math.abs(eyes.yaw)) * 0.8)
    const tall = cam.aspect < 1
    const h = b.spec.eye - (tall ? 0.03 : 0.085) + b.heave * 0.9 - b.tuck * 0.09 + b.stand * 0.1 + over * 0.05
    const into = clamp(b.lean * 0.11, -0.08, 0.08)
    const lx = Math.cos(b.yaw)
    const lz = -Math.sin(b.yaw)
    const fx = Math.sin(b.yaw)
    const fz = Math.cos(b.yaw)
    // Standing, the eyes stay level but go over with the handlebars, so these stay in the middle of the picture.
    const off = Math.sin(a) * h + into + Math.sin(this.tipped) * BARS + this.buzz[1] * 0.0009 + tug * 0.006
    const back = lerp(tall ? 0.46 : 0.3, 0.1, over) - b.tuck * 0.1 + b.brace * 0.05 - rush * 0.08
    this.x = b.x + lx * off - fx * back
    this.y = b.y + Math.cos(a) * h + this.buzz[0] * 0.0013 + lash * 0.005
    this.z = b.z + lz * off - fz * back
    cam.position.set(this.x - ox, this.y, this.z - oz)
    this.roll = STILL ? 0 : this.roll + (b.lean * 0.8 - this.roll) * damp(10, dt)
    // The rider's eyes lead into the corner.
    const look = b.yaw + clamp(b.k * 2.4, -0.15, 0.15)
    this.lookYaw = fresh ? look : this.lookYaw + wrapAngle(look - this.lookYaw) * damp(9, dt)
    const dip = Math.tan(b.roadPitch) * 10 - (tall ? 1.5 : 2.4) - b.pitch * 6 + b.lift * 6 + this.buzz[0] * 0.006 + lash * 0.035 + (STILL ? 0 : Math.sin(b.s * 8.3) * 0.02 * b.rattle * smoothstep(3, 12, b.v))
    // Nobody's neck goes all the way round.
    const turn = clamp(eyes.yaw, -2.5, 2.5)
    const eye = this.lookYaw + turn + tug * 0.0028
    const level = Math.cos(turn)
    this.target.set(cam.position.x + Math.sin(eye) * 10, cam.position.y + dip * Math.max(0.15, level) - eyes.pitch * 9, cam.position.z + Math.cos(eye) * 10)
    this.aim(cam, this.roll * level + tug * 0.0035)
    this.lens(cam, lerp(54, 64, smoothstep(2, 30, b.v)) + b.tuck * 3 + rush * 9 + (STILL ? 0 : clamp(b.accel, -5, 5) * 0.35) + (tall ? 13 : 0), dt, fresh)
  }

  private cinematic(dt: number, cam: THREE.PerspectiveCamera, b: Bike, world: World, ox: number, oz: number, fresh: boolean, t: number): void {
    this.shotTime += dt
    const kind = ((this.shot % 4) + 4) % 4
    const passed = b.s - this.shotS
    const over = kind === 0 && b.v > 0.5 ? passed > 34 : this.shotTime > 9
    let cut = fresh
    if (fresh || over) {
      cut = true
      this.shot++
      this.shotTime = 0
      const k = this.shot % 4
      this.shotS = b.s + (k === 0 ? 46 + b.v * 1.6 : k === 2 ? 45 : 0)
      world.at(this.shotS, this.p)
      // Stand on whichever side the ground falls away, for the view behind.
      const lx = Math.cos(this.p.th)
      const lz = -Math.sin(this.p.th)
      const left = world.height(this.p.x + lx * 16, this.p.z + lz * 16)
      const right = world.height(this.p.x - lx * 16, this.p.z - lz * 16)
      const low = left < right ? 1 : -1
      this.shotD = k === 0 ? -low * 5.3 : low * (k === 2 ? 34 : 1)
      this.shotH = k === 0 ? 1.1 : k === 2 ? 11 : 0
    }
    const k = this.shot % 4
    let x: number
    let y: number
    let z: number
    let fov = 50
    if (k === 0 || k === 2) {
      world.at(this.shotS, this.p)
      x = this.p.x + Math.cos(this.p.th) * this.shotD
      z = this.p.z - Math.sin(this.p.th) * this.shotD
      y = this.p.y + this.shotH
      const d = Math.hypot(b.x - x, b.z - z)
      fov = clamp((k === 0 ? 420 : 900) / Math.max(8, d), k === 0 ? 14 : 20, k === 0 ? 58 : 46)
    } else {
      const a = b.yaw + (k === 1 ? 2.5 - this.shotTime * 0.09 : -0.75 + this.shotTime * 0.07)
      const r = k === 1 ? 13 : 5.6
      x = b.x + Math.sin(a) * r
      z = b.z + Math.cos(a) * r
      y = b.y + (k === 1 ? 5.2 + Math.sin(t * 0.3) : 0.95)
      fov = k === 1 ? 52 : 44
    }
    // A bus has driven into the picture: on to the next shot.
    if (k === 3 && this.shotTime > 0 && this.covered(x, z, 0.5)) return this.cinematic(0, cam, b, world, ox, oz, true, t)
    y = Math.max(y, world.height(x, z) + 0.9)
    if (cut) {
      this.x = x
      this.y = y
      this.z = z
    } else {
      this.x = x
      this.z = z
      this.y += (y - this.y) * damp(4, dt)
    }
    cam.position.set(this.x - ox, this.y, this.z - oz)
    this.target.set(b.x - ox, b.y + 0.95, b.z - oz)
    this.aim(cam, 0)
    this.lens(cam, fov, dt, cut)
  }

  /** From across the road, with the parked bike in front of the place it has stopped at. */
  private rest(cam: THREE.PerspectiveCamera, b: Bike, world: World, place: { x: number; z: number }, ox: number, oz: number, fresh: boolean, t: number) {
    if (fresh) this.shotTime = t
    const fx = Math.sin(b.yaw)
    const fz = Math.cos(b.yaw)
    const across = Math.sign((place.x - b.x) * fz - (place.z - b.z) * fx) || 1
    const back = across > 0 ? 8 : 5.5
    const along = -3.6 + Math.sin((t - this.shotTime) * 0.07) * 1.6
    const x = b.x - fz * across * back + fx * along
    const z = b.z + fx * across * back + fz * along
    this.x = x
    this.z = z
    this.y = Math.max(b.y + 2, world.height(x, z) + 1.2)
    cam.position.set(x - ox, this.y, z - oz)
    const tx = lerp(b.x, place.x, 0.4) - x
    const tz = lerp(b.z, place.z, 0.4) - z
    const far = Math.hypot(tx, tz)
    // Look a little to the left, so that the card on the table hides nothing.
    this.target.set(cam.position.x + tx + (tz / far) * 2, b.y + 1.5, cam.position.z + tz - (tx / far) * 2)
    this.aim(cam, 0)
    this.lens(cam, 52, 0, fresh)
  }

  private aim(cam: THREE.PerspectiveCamera, roll: number) {
    this.fwd.copy(this.target).sub(cam.position).normalize()
    // Tip the up vector toward the inside of the bend (left is +).
    this.up.set(this.fwd.z, 0, -this.fwd.x).normalize().multiplyScalar(Math.sin(roll))
    this.up.y = Math.cos(roll)
    cam.up.copy(this.up)
    cam.lookAt(this.target)
  }

  private lens(cam: THREE.PerspectiveCamera, fov: number, dt: number, cut: boolean) {
    // Portrait screens need a taller field of view to keep the road in frame.
    const wide = cam.aspect < 1 ? fov + 14 : fov
    this.fov = cut ? wide : this.fov + (wide - this.fov) * damp(2.6, dt)
    if (Math.abs(cam.fov - this.fov) > 0.01) {
      cam.fov = this.fov
      cam.updateProjectionMatrix()
    }
  }
}
