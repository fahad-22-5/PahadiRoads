import { clamp } from '../world/noise.ts'
import { touch } from './input.ts'

/** Lean this far for full steering, and this little counts as holding it straight. */
const FULL = 24
const STILL = 1.6
const RAD = Math.PI / 180

/**
 * Steering, + left, from how the phone is held. Works from which way is down, seen on the screen, so it does not matter
 * whether the phone lies flat, stands up, or is turned to landscape either way round.
 */
export function steerFromTilt(beta: number, gamma: number, screenAngle: number) {
  // Down, along the phone's own right and top edges.
  const x = Math.cos(beta * RAD) * Math.sin(gamma * RAD)
  const y = -Math.sin(beta * RAD)
  const right = x * Math.cos(screenAngle * RAD) - y * Math.sin(screenAngle * RAD)
  const lean = Math.asin(clamp(right, -1, 1)) / RAD
  const m = Math.abs(lean)
  return m < STILL ? 0 : -Math.sign(lean) * Math.min(1, (m - STILL) / (FULL - STILL)) ** 1.15
}

let heard = false
const turn = (e: DeviceOrientationEvent) => {
  if (e.beta === null || e.gamma === null) return
  heard = true
  touch.steer = steerFromTilt(e.beta, e.gamma, screen.orientation?.angle ?? 0)
}

/** Starts listening. Must be called from a tap: iPhones ask the rider first. Says whether the phone can do it. */
export async function startTilt(): Promise<boolean> {
  const D = (globalThis as { DeviceOrientationEvent?: { requestPermission?: () => Promise<string> } }).DeviceOrientationEvent
  if (!D) return false
  try {
    if (D.requestPermission && (await D.requestPermission()) !== 'granted') return false
  } catch {
    return false
  }
  heard = false
  addEventListener('deviceorientation', turn)
  await new Promise((ok) => setTimeout(ok, 700))
  if (!heard) stopTilt()
  return heard
}
export function stopTilt() {
  removeEventListener('deviceorientation', turn)
  touch.steer = 0
}
