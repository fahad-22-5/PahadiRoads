import { rngFrom } from '../world/noise.ts'

/** Sample rate for everything drawn by hand. Nothing here needs more than 11 kHz of bandwidth. */
export const RATE = 22050

/** Sound drawn by hand: plain arrays, so it can be made in a worker and tested without a sound card. */
export interface Sample {
  data: Float32Array<ArrayBuffer>[]
  rate: number
  /** Where a loop should turn back, in samples; 0 for the very end. */
  end: number
}

/** One call to `fill` per channel. It may return the loop point. */
export function draw(seconds: number, fill: (d: Float32Array, ch: number) => number | void, channels = 1, rate = RATE): Sample {
  const s: Sample = { data: [], rate, end: 0 }
  for (let c = 0; c < channels; c++) {
    const d = new Float32Array(Math.max(1, Math.round(seconds * rate)))
    s.end = fill(d, c) || 0
    s.data.push(d)
  }
  return s
}

export function normalise(d: Float32Array, peak: number) {
  let m = 1e-6
  for (const v of d) m = Math.max(m, Math.abs(v))
  for (let i = 0; i < d.length; i++) d[i] *= peak / m
}

/** Blend the tail into the head so the loop has no seam. */
export function seamless(d: Float32Array, fade: number) {
  const n = d.length
  const f = Math.floor(fade * RATE)
  for (let i = 0; i < f; i++) {
    const t = i / f
    d[i] = d[i] * Math.sqrt(t) + d[n - f + i] * Math.sqrt(1 - t)
  }
  return n - f
}

export function noise(): Sample {
  const r = rngFrom(41)
  return draw(4, (d) => {
    for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1
  }, 2)
}

/** Echo of a wide valley: a few late slaps off the far wall, then a soft tail. */
export function valley(rate: number): Sample {
  const r = rngFrom(73)
  return draw(3, (d, c) => {
    let low = 0
    for (let i = 0; i < d.length; i++) {
      const t = i / rate
      // The tail loses its highs as it dies away.
      low += (r() * 2 - 1 - low) * (0.5 * Math.exp(-t * 1.5) + 0.06)
      d[i] = low * Math.exp(-t * 2.3) * Math.min(1, t * 60) * 0.5
    }
    for (const [at, g] of [[0.19, 0.5], [0.33, 0.34], [0.52, 0.2]]) {
      const o = Math.round((at + c * 0.017) * rate)
      for (let i = 0; i < 500; i++) d[o + i] += (r() * 2 - 1) * g * Math.exp(-i / 90) * 0.5
    }
  }, 2, rate)
}

/**
 * A plucked string with a curved bridge, as on a sitar or tanpura: a glint of
 * harmonics that slides downward as the note rings.
 */
export function pluck(hz: number, seconds: number, ring: number, buzz: number): Sample {
  const count = Math.min(26, Math.floor(9500 / hz))
  return draw(seconds, (d) => {
    for (let h = 1; h <= count; h++) {
      const w = (2 * Math.PI * hz * h * Math.sqrt(1 + 0.00009 * h * h)) / RATE
      const k = 2 * Math.cos(w)
      let a = Math.sin(h * 1.7)
      let b = Math.sin(h * 1.7 - w)
      const amp = Math.sin((h * Math.PI) / 7.3) / Math.pow(h, 0.85)
      // The envelope is slow, so step it in blocks.
      for (let i = 0; i < d.length; i += 64) {
        const t = i / RATE
        const glint = (h - (3 + 17 * Math.exp(-t * 1.3))) / 3.2
        const e = amp * Math.exp(-t * (0.55 + h * 0.13) / ring) * (1 + buzz * h * 0.35 * Math.exp(-glint * glint))
        const end = Math.min(d.length, i + 64)
        for (let j = i; j < end; j++) {
          const v = k * a - b
          b = a
          a = v
          d[j] += v * e
        }
      }
    }
    const r = rngFrom(Math.round(hz * 10))
    for (let i = 0; i < 260; i++) d[i] = (d[i] + (r() - 0.5) * 1.5 * Math.exp(-i / 45)) * Math.min(1, i / 12)
    const out = Math.floor(RATE * 0.25)
    for (let i = 0; i < out; i++) d[d.length - 1 - i] *= i / out
    normalise(d, 0.7)
  })
}
