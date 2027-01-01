import type { World } from '../world/World.ts'
import { clamp, damp, smoothstep } from '../world/noise.ts'
import { atmos } from './atmosphere.ts'
import { exposure } from './Grade.ts'

const BASE = 1.84
/** How far along the way to the sun to look for a hillside standing in it, in metres. */
const STEPS = [6, 14, 30, 60, 110, 190, 320, 520]
let wait = 0
let shade = 0
let level = 1

/**
 * Slow adaptation, as eyes and cameras have it: riding into the shadow of a cliff it takes a few seconds before the
 * shade opens up, and turning into a low sun the picture closes down. Worked out from the lie of the land and where
 * the camera points, so nothing has to be read back from the graphics card.
 */
export function adapt(dt: number, world: World, at: { x: number; y: number; z: number }, look: { x: number; y: number; z: number }, day: boolean, clear: number) {
  const sun = atmos.uSunDir.value
  if ((wait -= dt) < 0) {
    wait = 0.35
    shade = 0
    if (day) for (const d of STEPS) shade = Math.max(shade, smoothstep(-1, 2.5, world.height(at.x + sun.x * d, at.z + sun.z * d) - (at.y + 1 + sun.y * d)))
  }
  const into = day ? smoothstep(0.45, 0.98, look.x * sun.x + look.y * sun.y + look.z * sun.z) * clear : 0
  const want = clamp(1 + shade * 0.26 * clear - into * 0.2, 0.78, 1.28)
  // Eyes get used to brightness faster than to the dark.
  level += (want - level) * damp(want < level ? 1.1 : 0.45, dt)
  exposure.value = BASE * level
}
