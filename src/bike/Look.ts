import { clamp, damp } from '../world/noise.ts'

/** Seconds the view waits after being let go, before it swings back behind the bike. */
const LINGER = 0.7

/**
 * Looking around while riding: drag with a mouse or a finger, push the right stick, or hold V to look behind.
 * The bike keeps going where it was going; only the eyes move.
 */
export class Look {
  /** Radians to the left of straight ahead, and down. */
  yaw = 0
  pitch = 0
  private goal = { yaw: 0, pitch: 0 }
  private drag: { id: number; x: number; y: number } | null = null
  private since = 9

  /** `free` says whether a drag on the picture should turn the view just now. */
  constructor(private el: HTMLElement, private free: () => boolean) {
    el.addEventListener('pointerdown', this.down)
    addEventListener('pointermove', this.move)
    addEventListener('pointerup', this.up)
    addEventListener('pointercancel', this.up)
  }

  private down = (e: PointerEvent) => {
    if (this.drag || !this.free()) return
    this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY }
    // Catch the view where it is, even on its way back.
    this.goal.yaw = this.yaw
    this.goal.pitch = this.pitch
  }
  private move = (e: PointerEvent) => {
    const d = this.drag
    if (!d || d.id !== e.pointerId) return
    // A swipe across a phone should turn as far as one across a big screen.
    const k = 3.4 / Math.max(700, Math.min(1500, innerWidth))
    this.goal.yaw = clamp(this.goal.yaw + (e.clientX - d.x) * k, -Math.PI, Math.PI)
    this.goal.pitch = clamp(this.goal.pitch - (e.clientY - d.y) * k * 0.8, -0.5, 0.9)
    d.x = e.clientX
    d.y = e.clientY
    this.since = 0
  }
  private up = (e: PointerEvent) => {
    if (this.drag?.id === e.pointerId) this.drag = null
  }

  /** `x` and `y` are the right stick, + right and + down. `behind` is held to look back. */
  update(dt: number, x: number, y: number, behind: boolean) {
    const stick = Math.hypot(x, y) > 0.01
    if (this.drag) this.since = 0
    else if (behind || stick) {
      this.goal.yaw = behind ? Math.PI : -x * Math.abs(x) * 0.35 - x * 2.3
      this.goal.pitch = behind ? 0 : y * 0.6
      // The stick springs back by itself, so the view may as well.
      this.since = LINGER
    } else if ((this.since += dt) > LINGER) this.goal.yaw = this.goal.pitch = 0
    const home = !this.drag && this.goal.yaw === 0 && this.goal.pitch === 0
    const k = damp(this.drag ? 22 : home ? 3.2 : 7, dt)
    this.yaw += (this.goal.yaw - this.yaw) * k
    this.pitch += (this.goal.pitch - this.pitch) * k
    if (home && Math.abs(this.yaw) + Math.abs(this.pitch) < 0.002) this.yaw = this.pitch = 0
  }

  get away() {
    return this.yaw !== 0 || this.pitch !== 0
  }

  dispose() {
    this.el.removeEventListener('pointerdown', this.down)
    removeEventListener('pointermove', this.move)
    removeEventListener('pointerup', this.up)
    removeEventListener('pointercancel', this.up)
  }
}
