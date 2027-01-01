import { clamp, lerp, rngFrom, smoothstep } from '../world/noise.ts'
import { rushOf } from '../core/rush.ts'
import type { Company } from '../life/Life.ts'
import type { RegionId } from '../world/regions.ts'
import { loopNode, type Sounds } from './sounds.ts'

/** What the rider would hear from here. */
export interface Place {
  speed: number
  gravel: number
  scrape: number
  /** A tyre dragging on hard road, and how hard something was just hit, m/s. */
  skid: number
  hit: number
  hour: number
  night: number
  wind: number
  rain: number
  snow: number
  wet: number
  /** 0-1 loudness, and -1 left to 1 right. */
  river: number
  riverPan: number
  village: number
  villagePan: number
  forest: number
  /** The toy train: loudness, side, exhaust beats per second, and how many times it has whistled. */
  train: number
  trainPan: number
  beat: number
  whistles: number
  region: RegionId
  /** Other people and animals on the road. */
  company: Company
  /** How many times a temple bell has been rung by hand. */
  rung: number
}

type Note = [at: number, length: number, from: number, to: number, level?: number]
/** Hill birds, written as whistles: start, length, pitch from and to. */
const BIRDS: { name: string; night?: boolean; level: number; song: (r: () => number) => Note[] }[] = [
  // Indian cuckoo. In these hills its four notes are heard as "kafal pakyo".
  { name: 'cuckoo', level: 0.5, song: () => [0, 1.9].flatMap((o): Note[] => [[o, 0.17, 760, 740], [o + 0.25, 0.17, 730, 715], [o + 0.5, 0.17, 670, 655], [o + 0.78, 0.26, 560, 535]]) },
  // Great barbet, a far-off wail over and over.
  { name: 'barbet', level: 0.32, song: (r) => Array.from({ length: 5 + Math.floor(r() * 4) }, (_, i): Note => [i * 0.72, 0.42, 1180, 1420]) },
  // Whistling thrush: long unhurried human-like whistling.
  { name: 'thrush', level: 0.42, song: (r) => {
    let f = 1900 + r() * 400
    let at = 0
    return Array.from({ length: 7 + Math.floor(r() * 5) }, (): Note => {
      const to = clamp(f * (0.78 + r() * 0.5), 1500, 3300)
      const length = 0.13 + r() * 0.3
      const n: Note = [at, length, f, to, 0.6 + r() * 0.4]
      at += length + 0.02 + r() * 0.12
      f = to
      return n
    })
  } },
  // Leaf warblers, thin and quick in the canopy.
  { name: 'warbler', level: 0.16, song: (r) => Array.from({ length: 9 + Math.floor(r() * 8) }, (_, i): Note => [i * 0.085, 0.05, 5200 - i * 70, 4300 - i * 60, 0.5 + r() * 0.5]) },
  // Collared owlet.
  { name: 'owlet', night: true, level: 0.36, song: () => [0, 0.32, 0.5, 0.82].map((o): Note => [o, 0.15, 880, 850]) },
]

/** Seconds until the next occurrence, given an average gap. */
const wait = (r: () => number, mean: number) => mean * (0.45 + r() * 1.1)

export class Nature {
  private bed: Record<'wind' | 'roar' | 'gust' | 'gravel' | 'skid' | 'howl' | 'rain' | 'patter' | 'tyres' | 'river' | 'crickets', GainNode>
  private windTone: BiquadFilterNode
  private gustTone: BiquadFilterNode
  private riverPan: StereoPannerNode
  private r = rngFrom(503)
  private birdAt = 2.5
  private bellAt = 14
  private thunderAt = 22
  private hornAt = 55
  private chuffAt = 0
  private whistled = -1
  private tooted = -1
  private called = -1
  private rang = -1
  private clankAt = 0
  private motor: OscillatorNode[] = []
  private motorTone: BiquadFilterNode
  private motorPan: StereoPannerNode
  private motorOut: GainNode
  private time = 0
  private struck = 0

  constructor(private ctx: BaseAudioContext, private to: AudioNode, private echo: AudioNode, private sounds: Sounds) {
    const air = loopNode(ctx, sounds, 'hiss')
    air.start(0)
    const gain = (node: AudioNode, end: AudioNode = to) => {
      const g = new GainNode(ctx, { gain: 0 })
      node.connect(g).connect(end)
      return g
    }
    const band = (type: BiquadFilterType, frequency: number, Q: number) => {
      const f = new BiquadFilterNode(ctx, { type, frequency, Q })
      air.connect(f)
      return f
    }
    const loop = (name: string) => {
      const s = loopNode(ctx, sounds, name)
      s.start(0)
      return s
    }
    this.windTone = band('bandpass', 300, 0.5)
    this.gustTone = band('bandpass', 700, 2.2)
    const rainTone = band('highpass', 1100, 0.3)
    const rainSoft = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 6500 })
    rainTone.connect(rainSoft)

    // One engine going by at a time is all that can be told apart.
    this.motorTone = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 420, Q: 0.8 })
    this.motorPan = new StereoPannerNode(ctx)
    this.motorOut = new GainNode(ctx, { gain: 0 })
    this.motor = [1, 1.503, 2.01].map((k, i) => {
      const o = new OscillatorNode(ctx, { type: i === 1 ? 'square' : 'sawtooth', frequency: 42 * k })
      o.connect(new GainNode(ctx, { gain: [0.5, 0.2, 0.3][i] })).connect(this.motorTone)
      o.start(0)
      return o
    })
    // Its tyres and the air it pushes.
    air.connect(new GainNode(ctx, { gain: 0.5 })).connect(new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 700, Q: 0.4 })).connect(this.motorOut)
    this.motorTone.connect(this.motorOut).connect(this.motorPan).connect(to)
    this.riverPan = new StereoPannerNode(ctx)
    this.riverPan.connect(to)

    this.bed = {
      wind: gain(this.windTone),
      roar: gain(band('lowpass', 150, 0.6)),
      gust: gain(this.gustTone),
      gravel: gain(band('bandpass', 1500, 0.8)),
      skid: gain(band('bandpass', 1150, 7)),
      howl: gain(band('bandpass', 1720, 12)),
      rain: gain(rainSoft),
      patter: gain(loop('patter')),
      tyres: gain(band('bandpass', 2700, 0.7)),
      river: gain(loop('river'), this.riverPan),
      crickets: gain(loop('crickets')),
    }

  }

  /** The bike knocking against something. */
  private thump(at: number, level: number) {
    const g = new GainNode(this.ctx, { gain: 0 })
    g.gain.setValueAtTime(level * 0.8, at)
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.22)
    const o = new OscillatorNode(this.ctx, { frequency: 130 })
    o.frequency.exponentialRampToValueAtTime(48, at + 0.16)
    o.connect(g).connect(this.to)
    o.start(at)
    o.stop(at + 0.24)
  }

  /** One voice somewhere in the valley: mostly echo when far away. */
  private spot(pan: number, level: number, far: number) {
    const g = new GainNode(this.ctx, { gain: level })
    const p = new StereoPannerNode(this.ctx, { pan: clamp(pan, -1, 1) })
    g.connect(p)
    p.connect(new GainNode(this.ctx, { gain: 1 - far * 0.7 })).connect(this.to)
    p.connect(new GainNode(this.ctx, { gain: 0.25 + far * 0.75 })).connect(this.echo)
    return g
  }

  private sing(at: number, w: Place) {
    const r = this.r
    const choir = BIRDS.filter((b) => (b.night ? w.night > 0.6 : w.night < 0.4))
    if (!choir.length) return
    const bird = choir[Math.floor(r() * choir.length)]
    const far = r()
    const out = this.spot(r() * 1.8 - 0.9, bird.level * lerp(0.36, 0.12, far), far)
    for (const [o, len, from, to, level = 1] of bird.song(r)) {
      const s = at + o
      const osc = new OscillatorNode(this.ctx, { frequency: from })
      osc.frequency.setValueAtTime(from, s)
      osc.frequency.linearRampToValueAtTime(to, s + len)
      const g = new GainNode(this.ctx, { gain: 0 })
      g.gain.setValueAtTime(0, s)
      g.gain.linearRampToValueAtTime(level, s + Math.min(0.03, len * 0.3))
      g.gain.setTargetAtTime(0, s + len * 0.7, len * 0.14)
      osc.connect(g).connect(out)
      osc.start(s)
      osc.stop(s + len * 1.6)
    }
  }

  private ring(at: number, w: Place) {
    const far = 1 - w.village
    const out = this.spot(w.villagePan * 0.8, lerp(0.05, 0.26, w.village), far)
    const times = 1 + Math.floor(this.r() * 3)
    for (let i = 0; i < times; i++) {
      const s = new AudioBufferSourceNode(this.ctx, { buffer: this.sounds.bell.buffer, playbackRate: 1 })
      const g = new GainNode(this.ctx, { gain: 1 - i * 0.22 })
      s.connect(g).connect(out)
      s.start(at + i * (1.25 + this.r() * 0.1))
    }
  }

  private thunder(at: number) {
    const r = this.r
    const out = this.spot(r() * 1.4 - 0.7, 0.75, 0.6)
    const f = new BiquadFilterNode(this.ctx, { type: 'lowpass', frequency: 220, Q: 0.4 })
    f.frequency.setValueAtTime(240, at)
    f.frequency.exponentialRampToValueAtTime(55, at + 5)
    const g = new GainNode(this.ctx, { gain: 0 })
    g.gain.setValueAtTime(0, at)
    let t = at
    for (let i = 0; i < 6; i++) {
      t += 0.2 + r() * 0.5
      g.gain.linearRampToValueAtTime((0.35 + r() * 0.65) * Math.exp(-i * 0.28), t)
    }
    g.gain.setTargetAtTime(0, t, 0.9)
    const n = new AudioBufferSourceNode(this.ctx, { buffer: this.sounds.hiss.buffer, loop: true })
    n.connect(f).connect(g).connect(out)
    n.start(at, r() * 3)
    n.stop(t + 5)
  }

  /** A truck somewhere down the valley, playing its musical horn at a blind bend. */
  private truck(at: number) {
    const r = this.r
    const out = this.spot(r() * 1.6 - 0.8, 0.035, 1)
    const tone = new BiquadFilterNode(this.ctx, { type: 'lowpass', frequency: 1300 })
    tone.connect(out)
    const tune = r() < 0.5 ? [392, 494, 587, 494, 392, 587] : [440, 554, 440, 554, 659]
    tune.forEach((hz, i) => {
      const s = at + i * 0.17
      for (const k of [1, 1.26]) {
        const o = new OscillatorNode(this.ctx, { type: 'sawtooth', frequency: hz * k })
        const g = new GainNode(this.ctx, { gain: 0 })
        g.gain.setValueAtTime(0, s)
        g.gain.linearRampToValueAtTime(0.5, s + 0.015)
        g.gain.setTargetAtTime(0, s + 0.12, 0.02)
        o.connect(g).connect(tone)
        o.start(s)
        o.stop(s + 0.3)
      }
    })
  }

  /** One beat of the engine: a short bark of steam, every fourth a little stronger. */
  private chuffs = 0
  private chuff(at: number, w: Place) {
    const loud = Math.min(1, w.train * 1.4) * (this.chuffs++ % 4 === 0 ? 0.42 : 0.3)
    const g = new GainNode(this.ctx, { gain: 0 })
    g.gain.setValueAtTime(0, at)
    g.gain.linearRampToValueAtTime(loud, at + 0.012)
    g.gain.setTargetAtTime(0, at + 0.03, 0.055)
    const f = new BiquadFilterNode(this.ctx, { type: 'bandpass', frequency: 620 + (this.chuffs % 4) * 60, Q: 0.7 })
    const n = new AudioBufferSourceNode(this.ctx, { buffer: this.sounds.hiss.buffer })
    n.connect(f).connect(g).connect(new StereoPannerNode(this.ctx, { pan: w.trainPan * 0.8 })).connect(this.to)
    n.start(at, this.r() * 2, 0.4)
  }

  /** Three steam pipes a little out of tune, sliding up as the pressure comes on. */
  private whistle(at: number, w: Place) {
    const near = smoothstep(0, 0.5, w.train)
    const out = this.spot(w.trainPan * 0.8, lerp(0.05, 0.15, near), 1 - near)
    for (const [from, length] of [[0, 0.32], [0.5, 1.15]]) {
      const s = at + from
      const g = new GainNode(this.ctx, { gain: 0 })
      g.gain.setValueAtTime(0, s)
      g.gain.linearRampToValueAtTime(0.3, s + 0.05)
      g.gain.setTargetAtTime(0, s + length, 0.07)
      g.connect(out)
      for (const hz of [698, 880, 1109]) {
        const o = new OscillatorNode(this.ctx, { type: 'triangle', frequency: hz * 0.93 })
        o.frequency.setValueAtTime(hz * 0.93, s)
        o.frequency.setTargetAtTime(hz, s, 0.05)
        o.frequency.setTargetAtTime(hz * 0.95, s + length, 0.09)
        o.connect(g)
        o.start(s)
        o.stop(s + length + 0.6)
      }
      const air = new AudioBufferSourceNode(this.ctx, { buffer: this.sounds.hiss.buffer })
      air.connect(new BiquadFilterNode(this.ctx, { type: 'bandpass', frequency: 2400, Q: 0.8 })).connect(new GainNode(this.ctx, { gain: 0.35 })).connect(g)
      air.start(s, this.r() * 2, length + 0.5)
    }
  }

  /** A horn on the road: a truck's two-note blare, a bus's long one, a jeep's, a scooter's beep. */
  private toot(at: number, c: Company['horn']) {
    const big = c.make === 'truck' || c.make === 'bus'
    const out = this.spot(c.pan * 0.8, lerp(0.03, big ? 0.27 : 0.22, smoothstep(0.02, 0.7, c.near)), 1 - smoothstep(0, 0.5, c.near))
    const tone = new BiquadFilterNode(this.ctx, { type: 'lowpass', frequency: big ? 1500 : 2600 })
    tone.connect(out)
    const notes: [number, number, number[]][] = c.make === 'truck' ? [[0, 0.16, [311, 392]], [0.2, 0.16, [392, 494]], [0.4, 0.34, [311, 392]]]
      : c.make === 'bus' ? [[0, 0.62, [277, 349]]] : c.make === 'scooter' ? [[0, 0.12, [620]], [0.19, 0.12, [620]]] : [[0, 0.13, [415, 523]], [0.2, 0.13, [415, 523]]]
    for (const [from, length, tones] of notes) for (const hz of tones) {
      const s = at + from
      const o = new OscillatorNode(this.ctx, { type: 'sawtooth', frequency: hz })
      const g = new GainNode(this.ctx, { gain: 0 })
      g.gain.setValueAtTime(0, s)
      g.gain.linearRampToValueAtTime(0.5, s + 0.012)
      g.gain.setTargetAtTime(0, s + length, 0.02)
      o.connect(g).connect(tone)
      o.start(s)
      o.stop(s + length + 0.2)
    }
  }

  /** A grunt, a bleat or a bark. */
  private voice(at: number, c: Company['call']) {
    const r = this.r
    const out = this.spot(c.pan * 0.8, lerp(0.05, 0.3, c.near), 1 - c.near)
    const say = (from: number, length: number, pitch: [number, number, number], mouth: [number, number], level: number, shake = 0) => {
      const s = at + from
      const o = new OscillatorNode(this.ctx, { type: 'sawtooth', frequency: pitch[0] })
      o.frequency.setValueAtTime(pitch[0], s)
      o.frequency.linearRampToValueAtTime(pitch[1], s + length * 0.35)
      o.frequency.linearRampToValueAtTime(pitch[2], s + length)
      const f = new BiquadFilterNode(this.ctx, { type: 'bandpass', Q: 1.6, frequency: mouth[0] })
      f.frequency.setValueAtTime(mouth[0], s)
      f.frequency.linearRampToValueAtTime(mouth[1], s + length * 0.5)
      f.frequency.linearRampToValueAtTime(mouth[0], s + length)
      const g = new GainNode(this.ctx, { gain: 0 })
      g.gain.setValueAtTime(0, s)
      g.gain.linearRampToValueAtTime(level, s + Math.min(0.12, length * 0.2))
      g.gain.setTargetAtTime(0, s + length * 0.8, length * 0.08)
      if (shake) {
        const wave = new OscillatorNode(this.ctx, { frequency: shake })
        wave.connect(new GainNode(this.ctx, { gain: level * 0.45 })).connect(g.gain)
        wave.start(s)
        wave.stop(s + length)
      }
      o.connect(f).connect(g).connect(out)
      o.start(s)
      o.stop(s + length * 1.5)
    }
    if (c.kin === 'dog') for (let i = 0, n = 2 + Math.floor(r() * 3); i < n; i++) say(i * (0.24 + r() * 0.1), 0.11, [430, 560, 260], [700, 1300], 1)
    else if (c.kin === 'goat' || c.kin === 'sheep') say(0, 0.6 + r() * 0.3, c.kin === 'goat' ? [420, 460, 380] : [300, 330, 270], [900, 1500], 0.8, 11 + r() * 3)
    else say(0, 1.3 + r() * 0.8, [70, 82, 62], [260, 620], 1.5)
  }

  /** The dull clank of a hand-beaten bell on a rope. */
  private clank(at: number, pan: number, level: number) {
    const out = this.spot(pan * 0.8, level, 0.5)
    const pitch = 0.9 + this.r() * 0.35
    for (const [hz, a, tail] of [[1180, 0.5, 0.09], [1790, 0.3, 0.05], [2630, 0.2, 0.03]]) {
      const o = new OscillatorNode(this.ctx, { type: 'triangle', frequency: hz * pitch })
      const g = new GainNode(this.ctx, { gain: 0 })
      g.gain.setValueAtTime(a, at)
      g.gain.setTargetAtTime(0, at + 0.004, tail)
      o.connect(g).connect(out)
      o.start(at)
      o.stop(at + 0.5)
    }
  }

  private company(now: number, w: Place) {
    const { company: c } = w
    const set = (p: AudioParam, v: number, tc = 0.08) => p.setTargetAtTime(v, now, tc)
    set(this.motorOut.gain, c.near < 0.01 ? 0 : c.near * lerp(0.10, 0.2, c.big))
    set(this.motorPan.pan, c.pan * 0.85)
    set(this.motorTone.frequency, lerp(900, 340, c.big) * (0.6 + c.near))
    const base = lerp(78, 38, c.big) * c.shift
    this.motor.forEach((o, i) => set(o.frequency, base * [1, 1.503, 2.01][i]))
    if (this.tooted < 0) {
      this.tooted = c.horn.count
      this.called = c.call.count
      this.rang = w.rung
    }
    if (c.horn.count !== this.tooted) {
      this.tooted = c.horn.count
      this.toot(now + 0.05, c.horn)
    }
    if (c.call.count !== this.called) {
      this.called = c.call.count
      this.voice(now + 0.05, c.call)
    }
    if (c.bells > 0.06 && this.time > this.clankAt) {
      this.clank(now + 0.03, c.bellPan, c.bells * 0.12)
      this.clankAt = this.time + 0.25 + this.r() * 1.1
    }
    if (w.rung !== this.rang) {
      this.rang = w.rung
      this.ring(now + 0.1, { ...w, village: 1, villagePan: 0.3 })
    }
  }

  update(dt: number, now: number, w: Place) {
    this.time += dt
    const t = this.time
    const set = (p: AudioParam, v: number, tc = 0.15) => p.setTargetAtTime(v, now, tc)
    const rush = smoothstep(3, 32, w.speed)
    const gust = 0.5 + 0.3 * Math.sin(t * 0.37) + 0.2 * Math.sin(t * 0.91 + 2)
    // Past walking pace the air only hisses; at speed it roars in the helmet and comes in buffets.
    const fast = rushOf(w.speed)
    const buffet = 0.82 + 0.12 * Math.sin(t * 7.3) * Math.sin(t * 1.9) + 0.06 * Math.sin(t * 13.7 + 1)
    set(this.bed.wind.gain, (rush * 0.4 + fast * 0.16) * lerp(1, buffet, fast) + w.wind * 0.05, lerp(0.15, 0.05, fast))
    set(this.bed.roar.gain, fast * fast * 0.5 * buffet, 0.06)
    set(this.windTone.frequency, 240 + w.speed * 26)
    set(this.bed.gust.gain, w.wind * gust * 0.1)
    set(this.gustTone.frequency, 420 + gust * 420)
    set(this.bed.gravel.gain, (w.gravel * smoothstep(1, 10, w.speed) * 0.3 + w.scrape * 0.4) * 0.8, 0.04)
    // A dragging tyre is two rough notes close together, which waver as it bites.
    const bite = w.skid * smoothstep(1, 8, w.speed) * (0.75 + 0.25 * Math.sin(t * 31))
    set(this.bed.skid.gain, bite * 0.85, 0.03)
    set(this.bed.howl.gain, bite * bite * 0.8, 0.03)
    if (w.hit > this.struck + 0.3) this.thump(now, Math.min(1, w.hit / 5))
    this.struck = w.hit
    set(this.bed.rain.gain, w.rain * 0.13)
    set(this.bed.patter.gain, w.rain * 0.2)
    // Water thrown off the tyres.
    set(this.bed.tyres.gain, w.wet * (1 - w.snow) * smoothstep(3, 18, w.speed) * 0.12)
    set(this.bed.river.gain, w.river * 0.24)
    set(this.riverPan.pan, w.riverPan * 0.75)
    if (w.train > 0.03 && w.beat > 0.2 && t > this.chuffAt) {
      this.chuff(now + 0.03, w)
      this.chuffAt = t + 1 / w.beat
    }
    if (this.whistled < 0) this.whistled = w.whistles
    if (w.whistles !== this.whistled) {
      this.whistled = w.whistles
      if (w.train > 0.004) this.whistle(now + 0.05, w)
    }
    this.company(now, w)
    const quiet = (1 - w.rain) * (1 - w.snow)
    set(this.bed.crickets.gain, smoothstep(0.4, 1, w.night) * quiet * 0.05)

    // Most birds at dawn, few at noon, none in heavy weather.
    const chorus = 1 + 2.2 * smoothstep(4.8, 5.8, w.hour) * smoothstep(9, 7, w.hour) + 0.8 * smoothstep(16, 17, w.hour) * smoothstep(19, 18.2, w.hour)
    if (t > this.birdAt) {
      if (this.r() < quiet * (0.35 + w.forest * 0.65)) this.sing(now + 0.05, w)
      this.birdAt = t + wait(this.r, (w.night > 0.5 ? 16 : 6.5) / (w.night > 0.5 ? 1 : chorus))
    }
    // Bells carry up from villages, mostly at morning and evening prayers.
    if (t > this.bellAt) {
      const prayers = Math.max(smoothstep(5, 6, w.hour) * smoothstep(9, 8, w.hour), smoothstep(17, 18, w.hour) * smoothstep(20.5, 19.5, w.hour))
      if (w.village > 0.05 || prayers > 0.3) this.ring(now + 0.05, w)
      this.bellAt = t + wait(this.r, w.village > 0.3 ? 28 : lerp(110, 55, prayers))
    }
    if (t > this.thunderAt) {
      if (w.rain > 0.55) this.thunder(now + 0.05)
      this.thunderAt = t + wait(this.r, 48)
    }
    if (t > this.hornAt) {
      if (w.night < 0.7) this.truck(now + 0.05)
      this.hornAt = t + wait(this.r, 150)
    }
  }
}
