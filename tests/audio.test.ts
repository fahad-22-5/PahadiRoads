import { describe, expect, it } from 'vitest'
import { MOODS, PAHADI } from '../src/audio/music.ts'
import { drawEngine, drawSounds, FRETS } from '../src/audio/samples.ts'
import type { Sample } from '../src/audio/synth.ts'
import { BIKE_IDS, BIKES } from '../src/bike/spec.ts'
import { REGION_IDS } from '../src/world/regions.ts'

const t0 = performance.now()
const sounds = drawSounds(BIKES.classic350.voice, PAHADI.sa)
console.log(`SOUNDS ${Object.keys(sounds).length} drawn in ${(performance.now() - t0).toFixed(0)} ms, ${(Object.values(sounds).reduce((a, s) => a + s.data.length * s.data[0].length * 4, 0) / 1e6).toFixed(1)} MB`)

/** Strength of one frequency in part of a sample. */
function power(s: Sample, hz: number, from = 0.1, len = 0.4) {
  const d = s.data[0]
  const a = Math.floor(from * s.rate)
  const n = Math.min(d.length - a, Math.floor(len * s.rate))
  let re = 0
  let im = 0
  for (let i = 0; i < n; i++) {
    const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n)
    re += d[a + i] * w * Math.cos((2 * Math.PI * hz * i) / s.rate)
    im += d[a + i] * w * Math.sin((2 * Math.PI * hz * i) / s.rate)
  }
  return Math.hypot(re, im) / n
}

describe('sounds', () => {
  it('are all finite, audible and free of clipping', () => {
    for (const [name, s] of Object.entries(sounds)) {
      for (const d of s.data) {
        let peak = 0
        for (const v of d) peak = Math.max(peak, Math.abs(v))
        expect(Number.isFinite(peak), name).toBe(true)
        expect(peak, name).toBeGreaterThan(0.05)
        expect(peak, name).toBeLessThanOrEqual(1.4)
      }
    }
  })

  it('loop without a click', () => {
    for (const name of ['patter', 'river', 'crickets', 'engine0', 'engine1', 'engine2']) {
      for (const d of sounds[name].data) {
        const end = sounds[name].end || d.length
        const steps = Array.from({ length: 4000 }, (_, i) => Math.abs(d[i + 1] - d[i])).sort((a, b) => a - b)
        const seam = Math.abs(d[0] - d[end - 1])
        expect(seam, name).toBeLessThanOrEqual(steps.at(-1)! * 1.3 + 0.02)
      }
    }
  })

  it('keeps the three engine loops exactly in step', () => {
    const [a, b, c] = [0, 1, 2].map((i) => sounds[`engine${i}`].data[0].length)
    expect(a).toBe(b * 2)
    expect(b).toBe(c * 2)
  })

  it('tunes the sitar strings to the raag', () => {
    FRETS.forEach((note, i) => {
      const hz = PAHADI.sa * 2 ** (note / 12)
      const here = power(sounds[`sitar${i}`], hz)
      for (const off of [-1, 1]) expect(here, `string ${i}`).toBeGreaterThan(power(sounds[`sitar${i}`], hz * 2 ** (off / 12)) * 3)
    })
  })
})

describe('engines', () => {
  /** Share of the sound between two pitches, sampled at the engine's own firing harmonics. */
  const tone = (s: Sample) => {
    const beat = 1050 / 120
    let low = 0
    let mid = 0
    let high = 0
    for (let h = 2; h * beat < 1600; h++) {
      const p = power(s, h * beat, 0, 0.9) ** 2
      if (h * beat < 110) low += p
      else if (h * beat < 420) mid += p
      else high += p
    }
    const all = low + mid + high
    return { low: low / all, mid: mid / all, high: high / all }
  }
  const tones = BIKE_IDS.map((id) => ({ id, sounds: drawEngine(BIKES[id].voice) })).map((e) => ({ ...e, ...tone(e.sounds.engine0) }))

  it('all loop cleanly, without clipping', () => {
    for (const { id, sounds: e } of tones) {
      for (const s of Object.values(e)) {
        const d = s.data[0]
        let peak = 0
        for (const v of d) peak = Math.max(peak, Math.abs(v))
        expect(peak, id).toBeGreaterThan(0.3)
        expect(peak, id).toBeLessThanOrEqual(1)
      }
      expect(e.engine0.data[0].length).toBe(e.engine2.data[0].length * 4)
    }
  })

  it('sound clearly different from one another', () => {
    for (const t of tones) console.log(`TONE ${t.id}: low ${t.low.toFixed(2)} mid ${t.mid.toFixed(2)} high ${t.high.toFixed(3)}`)
    for (let i = 0; i < tones.length; i++) {
      for (let j = 0; j < i; j++) {
        const [a, b] = [tones[i], tones[j]]
        expect(Math.hypot(a.low - b.low, a.mid - b.mid, (a.high - b.high) * 3), `${a.id} and ${b.id}`).toBeGreaterThan(0.05)
      }
    }
    // The Classic has the deepest voice of the thumpers' pair, and the Speed 400 the raspiest.
    const of = (id: string) => tones.find((t) => t.id === id)!
    expect(of('classic350').low).toBeGreaterThan(of('himalayan450').low)
    expect(Math.max(...tones.map((t) => t.high))).toBe(of('speed400').high)
  })
})

describe('music', () => {
  it('has a raag of its own for every region', () => {
    expect(new Set(REGION_IDS.map((id) => MOODS[id].raag)).size).toBe(REGION_IDS.length)
    // The strings are drawn once, so every region must share one tonic.
    expect(new Set(REGION_IDS.map((id) => MOODS[id].sa)).size).toBe(1)
  })

  it.each(REGION_IDS)('stays in its raag, and in time: %s', (id) => {
    const mood = MOODS[id]
    const scale = new Set(mood.scale)
    const degree = (n: number) => ((n % 12) + 12) % 12
    for (const p of [...mood.flute, ...mood.sitar]) {
      let end = 0
      for (const [beat, len, note] of p) {
        expect(scale.has(degree(note)), `note ${note}`).toBe(true)
        // Raag Pahadi leans on five notes; ma and Ni only pass by.
        if (id === 'kasol' && (degree(note) === 5 || degree(note) === 11)) expect(len).toBeLessThanOrEqual(0.5)
        expect(beat).toBeGreaterThanOrEqual(end - 1e-9)
        end = beat + len
      }
      expect(end).toBeLessThanOrEqual(8)
    }
    for (const t of mood.taal) expect(t).toHaveLength(16)
    for (const t of mood.taal.flat()) if (t !== '-') expect(sounds[t], t).toBeDefined()
    for (const c of mood.chords) for (const n of c) expect(scale.has(degree(n)), `chord note ${n}`).toBe(true)
  })
})
