import { clamp, damp } from '../world/noise.ts'

/** Rain on the helmet's visor: how much of it there is, and how far the runs have slid. Read by Wet.ts. */
export const visor = { uDrops: { value: 0 }, uSlide: { value: 0 } }

/** `under` is whether the rider's own eyes are open to the rain. Above a walking pace the wind drives drops up and off. */
export function drip(dt: number, rain: number, v: number, under: boolean) {
  const { uDrops, uSlide } = visor
  if (!under) {
    // Another camera has no visor in front of it.
    uDrops.value = 0
    return
  }
  const want = clamp(rain * 1.15, 0, 1)
  uDrops.value += (want - uDrops.value) * damp(want > uDrops.value ? 0.5 : 0.3, dt)
  uSlide.value = (uSlide.value + dt * (0.16 - clamp((v - 5) / 15, 0, 1) * 0.5)) % 64
}
