import type { EngineVoice } from '../bike/spec.ts'
import { clamp, rngFrom } from '../world/noise.ts'
import { draw, noise, normalise, pluck, RATE, type Sample, seamless, valley } from './synth.ts'

const CYCLES = 16
/** Engine loops are drawn at three speeds, so the exhaust note keeps its body instead of being pitched like a toy. */
export const REVS = [1050, 2100, 4200]
/** Sitar notes drawn, in semitones above Sa. The rest are bent from the nearest. */
export const FRETS = [-5, 0, 4, 9]
/** Tanpura strings, as multiples of Sa. */
const DRONE = [0.75, 1, 0.5]
/** The rate the mixer runs at. The valley echo must match it. */
export const MIX_RATE = 44100

/** One loop of firing strokes, never two quite alike. */
function strokes(v: EngineVoice, rpm: number): Sample {
  const period = 120 / rpm
  return draw(period * CYCLES, (d) => {
    const n = d.length
    const rate = n / (period * CYCLES)
    const r = rngFrom(7, rpm)
    const s = () => r() * 2 - 1
    const uneven = v.lope * clamp(2100 / rpm, 0.2, 1.6)
    const twin = Math.round(v.echo * rate)
    let low = 0
    for (let c = 0; c < CYCLES; c++) {
      for (const f of v.fires) {
        const start = Math.round((c + f + s() * 0.009 * uneven) * period * rate)
        const amp = 1 + s() * 0.15 * uneven
        const len = Math.min(n, Math.round(0.16 * rate))
        for (let i = 0; i < len; i++) {
          const t = i / rate
          low += (s() - low) * (0.16 + v.rasp * 0.3)
          const boom = Math.sin(2 * Math.PI * (v.boom * t + 1.6 * (1 - Math.exp(-t * 60)))) * Math.exp(-t * 30 * v.tight)
          const bark = Math.sin(2 * Math.PI * v.bark * t) * Math.exp(-t * 58 * v.tight) * 0.55
          const puff = low * Math.exp(-t * 46 * v.tight) * (0.8 + v.rasp * 1.6)
          const x = (boom + bark + puff) * amp * Math.min(1, t * 900)
          d[(((start + i) % n) + n) % n] += x
          // Two pipes of different lengths: each beat arrives twice, which sounds hollow.
          if (v.echo) d[(((start + i + twin) % n) + n) % n] += x * 0.8
        }
        // Tappets, half a turn later.
        const tap = Math.round(start + period * rate * 0.5)
        for (let i = 0; i < 90; i++) d[(tap + i) % n] += Math.sin((2 * Math.PI * 2300 * i) / rate) * Math.exp(-i / 16) * v.tick * 2.2 * (0.6 + r() * 0.4)
      }
    }
    normalise(d, 1.7)
    for (let i = 0; i < n; i++) d[i] = Math.tanh(d[i]) * 0.8
  })
}

function drums(sa: number): Record<string, Sample> {
  const r = rngFrom(907)
  const strike = (seconds: number, modes: [number, number, number][], slap: number, bend = 0) =>
    draw(seconds, (d) => {
      for (const [hz, a, decay] of modes) {
        let ph = 0
        for (let i = 0; i < d.length; i++) {
          const t = i / RATE
          ph += (2 * Math.PI * hz * (1 + bend * (1 - Math.exp(-t * 14)))) / RATE
          d[i] += Math.sin(ph) * a * Math.exp(-t * decay)
        }
      }
      let low = 0
      for (let i = 0; i < 700 && i < d.length; i++) {
        low += (r() * 2 - 1 - low) * 0.5
        d[i] += low * slap * Math.exp(-i / 70)
      }
      for (let i = 0; i < 20; i++) d[i] *= i / 20
      normalise(d, 0.8)
    })
  // The tabla's loaded skin rings in near-harmonics of Sa; the baya bends up under the palm.
  const k = sa * 2
  const mix = (a: Sample, b: Sample, ga: number, gb: number) =>
    draw(Math.max(a.data[0].length, b.data[0].length) / RATE, (d) => {
      const x = a.data[0]
      const y = b.data[0]
      for (let i = 0; i < d.length; i++) d[i] = (x[i] ?? 0) * ga + (y[i] ?? 0) * gb
    })
  const na = strike(0.5, [[k, 0.35, 15], [k * 2, 1, 11], [k * 3.01, 0.6, 14], [k * 4.03, 0.25, 20], [k * 5.1, 0.12, 28]], 0.9)
  const ti = strike(0.4, [[k, 1, 13], [k * 2, 0.35, 18], [k * 3, 0.15, 26]], 0.45)
  const ge = strike(0.7, [[74, 1, 6.5], [149, 0.25, 12]], 0.5, 0.32)
  const ka = strike(0.12, [[190, 0.4, 60]], 1.6)
  return { na, ti, ge, ka, dha: mix(na, ge, 0.7, 0.8), dhi: mix(ti, ge, 0.7, 0.7) }
}

const loop = (seconds: number, fade: number, fill: (d: Float32Array, ch: number) => void) =>
  draw(seconds, (d, c) => {
    fill(d, c)
    return seamless(d, fade)
  }, 2)

/** One engine at three speeds. */
export const drawEngine = (voice: EngineVoice): Record<string, Sample> =>
  Object.fromEntries(REVS.map((rpm, i) => [`engine${i}`, strokes(voice, rpm)]))

/** Draws every sound in the game. Takes a few hundred milliseconds, so it runs in a worker. */
export function drawSounds(voice: EngineVoice, sa: number): Record<string, Sample> {
  // Single drops on the helmet and tank.
  const patter = loop(5, 0.3, (d, c) => {
    const r = rngFrom(61, c)
    for (let k = 0; k < 420; k++) {
      const o = Math.floor(r() * d.length)
      const f = 700 + r() * r() * 3600
      const a = 0.15 + r() * r() * 0.85
      const len = 160 + Math.floor(r() * 260)
      for (let i = 0; i < len && o + i < d.length; i++) d[o + i] += Math.sin((2 * Math.PI * f * i) / RATE) * Math.exp((-i * 5) / len) * a
    }
    normalise(d, 0.7)
  })

  // Fast water: a broad rush with countless small bubbles gliding upward in it.
  const river = loop(8, 0.8, (d, c) => {
    const r = rngFrom(67, c)
    let a = 0
    let b = 0
    for (let i = 0; i < d.length; i++) {
      const t = i / RATE
      const w = r() * 2 - 1
      a += (w - a) * 0.16
      b += (w - b) * 0.02
      const swell = 1 + 0.3 * Math.sin(t * 2.1 + c) + 0.2 * Math.sin(t * 5.3 + c * 2)
      d[i] = (a * 0.9 + b * 2.6) * swell
    }
    for (let k = 0; k < 900; k++) {
      const o = Math.floor(r() * d.length)
      const f = 380 + r() * 900
      const up = 1.1 + r() * 0.9
      const len = 300 + Math.floor(r() * 900)
      const g = 0.05 + r() * r() * 0.3
      let ph = 0
      for (let i = 0; i < len && o + i < d.length; i++) {
        ph += (2 * Math.PI * f * (1 + ((up - 1) * i) / len)) / RATE
        d[o + i] += Math.sin(ph) * Math.sin((Math.PI * i) / len) * g
      }
    }
    normalise(d, 0.8)
  })
  const crickets = loop(6, 0.2, (d, c) => {
    const r = rngFrom(71, c)
    for (let k = 0; k < 5; k++) {
      const f = 3900 + r() * 1300
      const beat = 0.42 + r() * 0.5
      const a = 0.2 + r() * 0.5
      const start = r() * beat
      for (let i = 0; i < d.length; i++) {
        const t = i / RATE + start
        const p = t % beat
        if (p < 0.16) d[i] += Math.sin(2 * Math.PI * f * t) * Math.max(0, Math.sin(2 * Math.PI * 38 * p)) * Math.sin((Math.PI * p) / 0.16) * a
      }
    }
    normalise(d, 0.6)
  })

  // A temple bell: struck bronze, partials slightly out of true so they beat.
  const bell = draw(6, (d) => {
    const partials: [number, number, number][] = [[0.5, 0.5, 0.55], [1, 1, 0.7], [1.003, 0.6, 0.75], [1.19, 0.55, 1.1], [1.51, 0.4, 1.5], [2.0, 0.6, 1.7], [2.52, 0.3, 2.6], [3.02, 0.22, 3.4], [4.17, 0.16, 5.5], [5.4, 0.1, 8]]
    for (const [ratio, a, decay] of partials) {
      for (let i = 0; i < d.length; i++) {
        const t = i / RATE
        d[i] += Math.sin(2 * Math.PI * 587 * ratio * t) * a * Math.exp(-t * decay) * Math.min(1, t * 1500)
      }
    }
    normalise(d, 0.7)
  })

  const out: Record<string, Sample> = { hiss: noise(), valley: valley(MIX_RATE), patter, river, crickets, bell, ...drums(sa), ...drawEngine(voice) }
  FRETS.forEach((note, i) => (out[`sitar${i}`] = pluck(sa * 2 ** (note / 12), 2.6, 1, 0.9)))
  DRONE.forEach((k, i) => (out[`drone${i}`] = pluck(sa * k, 5, 2.6, 1.5)))
  return out
}
