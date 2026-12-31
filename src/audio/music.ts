import { rngFrom } from '../world/noise.ts'
import type { RegionId } from '../world/regions.ts'
import { FRETS } from './samples.ts'
import { loopNode, type Sounds } from './sounds.ts'

/** A note: start beat, length in beats, semitones above Sa. */
type Phrase = [beat: number, length: number, note: number][]

/** One region's musical character. Phrases are original, and fill eight beats each. */
export interface Mood {
  raag: string
  /** Pitch of Sa in Hz, sitar octave. */
  sa: number
  bpm: number
  /** The raag's notes, in semitones above Sa. */
  scale: number[]
  flute: Phrase[]
  sitar: Phrase[]
  /** Two chords per eight beats, in semitones above Sa. */
  chords: number[][]
  /** Tabla strokes on half-beats; '-' rests. */
  taal: string[][]
}

/** Kasol: raag Pahadi, the hill raag. Open, tender, always coming home to Sa. */
export const PAHADI: Mood = {
  raag: 'Pahadi',
  sa: 138.59,
  bpm: 74,
  scale: [0, 2, 4, 5, 7, 9, 11],
  flute: [
    [[0, 1.5, 4], [1.5, 0.5, 2], [2, 1, 0], [3, 2, -3], [5, 0.5, -5], [5.5, 0.5, -3], [6, 1.8, 0]],
    [[0, 0.5, 0], [0.5, 0.5, 2], [1, 2, 4], [3, 1, 7], [4, 1, 9], [5, 2.7, 7]],
    [[0, 1, 9], [1, 1, 7], [2, 1.5, 4], [3.5, 0.5, 5], [4, 0.5, 4], [4.5, 0.5, 2], [5, 2.6, 0]],
    [[0.5, 0.5, -5], [1, 0.5, -3], [1.5, 1, 0], [2.5, 0.5, 2], [3, 2, 4], [5, 0.5, 2], [5.5, 0.5, 4], [6, 1.8, -3]],
    [[1, 0.5, 7], [1.5, 0.5, 9], [2, 2, 12], [4, 0.5, 11], [4.5, 0.5, 9], [5, 1, 7], [6, 1.8, 4]],
    [[0, 3, 7], [3, 0.5, 5], [3.5, 0.5, 4], [4, 1, 2], [5, 2.7, 4]],
    [[2, 1, 4], [3, 0.5, 2], [3.5, 0.5, 4], [4, 3.6, 0]],
  ],
  sitar: [
    [[0, 1, 0], [1, 0.5, 2], [1.5, 0.5, 4], [2, 1, 7], [3, 0.5, 4], [3.5, 0.5, 2], [4, 1.5, 0], [5.5, 0.5, -3], [6, 2, -5]],
    [[0, 0.5, 4], [0.5, 0.5, 7], [1, 1, 9], [2, 0.5, 7], [2.5, 0.5, 4], [3, 1, 2], [4, 0.5, 4], [4.5, 0.5, 2], [5, 3, 0]],
    [[0, 0.5, -5], [0.5, 0.5, -3], [1, 1, 0], [2, 0.5, -3], [2.5, 0.5, 0], [3, 1, 2], [4, 1, 4], [5, 0.5, 5], [5.5, 0.5, 4], [6, 2, 2]],
    [[0, 1.5, 7], [1.5, 0.5, 9], [2, 0.5, 7], [2.5, 0.5, 5], [3, 1, 4], [4, 0.5, 2], [4.5, 0.5, 0], [5, 0.5, 2], [5.5, 2.5, 4]],
    [[0, 2, 0], [3, 0.5, 4], [3.5, 0.5, 2], [4, 2, 0], [7, 0.5, -5], [7.5, 0.5, -3]],
  ],
  chords: [[0, 7, 12, 16], [-3, 4, 12, 16], [5, 9, 12, 19], [0, 7, 14, 16], [0, 7, 12, 16], [-3, 4, 7, 16], [5, 12, 16, 21], [-5, 7, 14, 17]],
  taal: [
    ['dha', 'ge', 'na', 'ti', 'na', 'ka', 'dhi', 'na', 'dha', 'ge', 'na', 'ti', 'na', 'ka', 'dhi', 'na'],
    ['dha', '-', 'na', 'ti', '-', 'ka', 'dhi', 'na', 'dha', 'ge', 'na', '-', 'na', 'ka', 'dhi', 'ti'],
    ['dha', '-', '-', 'ti', 'na', '-', 'dhi', '-', 'ge', '-', 'na', 'ti', 'na', 'ka', 'dhi', 'na'],
  ],
}

const KEHERWA = PAHADI.taal
/** Dadra-like lilt laid over sixteen: three, three, two. */
const LILT = [
  ['dha', '-', 'ti', 'na', '-', 'ti', 'ge', '-', 'dha', '-', 'ti', 'na', '-', 'ka', 'dhi', 'na'],
  ['dha', '-', '-', 'na', '-', 'ti', 'na', '-', 'ge', '-', 'ti', 'na', '-', '-', 'dhi', '-'],
  ['dha', 'ti', '-', 'na', 'ka', '-', 'dhi', '-', 'dha', '-', 'ti', 'na', '-', 'ti', 'na', 'ka'],
]
/** Hardly there: a heartbeat for thin air. */
const SPARSE = [
  ['ge', '-', '-', '-', '-', '-', 'na', '-', 'ge', '-', '-', '-', 'na', '-', '-', '-'],
  ['dha', '-', '-', '-', '-', '-', '-', '-', 'ge', '-', '-', 'na', '-', '-', '-', '-'],
  ['ge', '-', '-', 'na', '-', '-', '-', '-', 'ge', '-', '-', '-', '-', '-', 'na', '-'],
]

/** Spiti: raag Durga, five bare notes with no third. Slow, and mostly sky. */
const DURGA: Mood = {
  raag: 'Durga', sa: PAHADI.sa, bpm: 58, scale: [0, 2, 5, 7, 9], taal: SPARSE,
  flute: [
    [[0, 3, 7], [3, 1, 9], [4, 3.6, 5]],
    [[0, 1, 5], [1, 1, 7], [2, 3, 9], [5, 1, 7], [6, 1.8, 5]],
    [[0.5, 0.5, 9], [1, 3, 12], [4, 1, 9], [5, 2.7, 7]],
    [[0, 2, 5], [2, 1, 2], [3, 1, 0], [4, 3.6, 2]],
    [[1, 1, -3], [2, 2, 0], [4, 0.5, 2], [4.5, 0.5, 5], [5, 2.8, 2]],
  ],
  sitar: [
    [[0, 2, 0], [2, 1, 5], [3, 1, 7], [4, 2, 9], [6, 2, 7]],
    [[0, 1.5, 9], [1.5, 0.5, 7], [2, 2, 5], [5, 1, 2], [6, 2, 0]],
    [[0, 1, -5], [1, 1, -3], [2, 3, 0], [6, 0.5, 2], [6.5, 1.5, 5]],
    [[0, 3, 5], [4, 0.5, 7], [4.5, 0.5, 5], [5, 3, 2]],
  ],
  chords: [[0, 7, 12, 14], [0, 5, 9, 14], [-5, 2, 7, 14], [0, 7, 12, 21], [5, 9, 12, 17], [0, 7, 14, 17], [-3, 5, 9, 12], [0, 7, 12, 14]],
}

/** North Sikkim: raag Bhupali, the evening pentatonic. Rounded phrases that climb like the road does. */
const BHUPALI: Mood = {
  raag: 'Bhupali', sa: PAHADI.sa, bpm: 70, scale: [0, 2, 4, 7, 9], taal: KEHERWA,
  flute: [
    [[0, 1, 7], [1, 0.5, 9], [1.5, 0.5, 7], [2, 2, 4], [4, 0.5, 2], [4.5, 0.5, 4], [5, 2.7, 2]],
    [[0, 0.5, 0], [0.5, 0.5, 2], [1, 0.5, 4], [1.5, 0.5, 7], [2, 2.5, 9], [5, 1, 7], [6, 1.8, 9]],
    [[0, 2, 12], [2, 0.5, 9], [2.5, 0.5, 7], [3, 1, 9], [4, 1, 7], [5, 1, 4], [6, 1.8, 2]],
    [[0.5, 1, 4], [1.5, 0.5, 2], [2, 2, 0], [4, 0.5, -3], [4.5, 0.5, 0], [5, 2.8, 2]],
    [[0, 0.5, 14], [0.5, 1.5, 12], [2, 1, 9], [3, 0.5, 12], [3.5, 0.5, 9], [4, 3.6, 7]],
  ],
  sitar: [
    [[0, 0.5, 0], [0.5, 0.5, 2], [1, 0.5, 4], [1.5, 0.5, 2], [2, 0.5, 4], [2.5, 0.5, 7], [3, 1, 9], [4, 0.5, 7], [4.5, 0.5, 4], [5, 1, 2], [6, 2, 0]],
    [[0, 1.5, 9], [1.5, 0.5, 12], [2, 1, 9], [3, 0.5, 7], [3.5, 0.5, 4], [4, 1, 7], [5, 0.5, 4], [5.5, 0.5, 2], [6, 2, 4]],
    [[0, 0.5, -3], [0.5, 0.5, 0], [1, 1, 2], [2, 0.5, 0], [2.5, 0.5, 2], [3, 1, 4], [4, 2, 2], [6, 2, -3]],
    [[0, 1, 7], [1, 0.5, 4], [1.5, 0.5, 7], [2, 2, 9], [4.5, 0.5, 7], [5, 0.5, 4], [5.5, 0.5, 2], [6, 2, 0]],
  ],
  chords: [[0, 7, 12, 16], [-3, 4, 12, 19], [-5, 2, 7, 14], [-3, 4, 9, 12], [0, 4, 9, 16], [2, 9, 12, 16], [-5, 2, 9, 14], [0, 7, 14, 16]],
}

/** Darjeeling: raag Khamaj, light and a little wistful, with the flattened seventh leaning home. Rocks like a small train. */
const KHAMAJ: Mood = {
  raag: 'Khamaj', sa: PAHADI.sa, bpm: 82, scale: [0, 2, 4, 5, 7, 9, 10, 11], taal: LILT,
  flute: [
    [[0, 0.5, 4], [0.5, 0.5, 5], [1, 1.5, 7], [2.5, 0.5, 9], [3, 1, 10], [4, 1, 9], [5, 2.7, 7]],
    [[0, 1, 9], [1, 0.5, 7], [1.5, 0.5, 5], [2, 2, 4], [4, 0.5, 5], [4.5, 0.5, 4], [5, 1, 2], [6, 1.8, 0]],
    [[0, 0.5, 7], [0.5, 0.5, 9], [1, 0.5, 11], [1.5, 2, 12], [3.5, 0.5, 10], [4, 1, 9], [5, 0.5, 10], [5.5, 0.5, 9], [6, 1.8, 7]],
    [[0.5, 0.5, 0], [1, 0.5, 4], [1.5, 0.5, 5], [2, 1.5, 9], [3.5, 0.5, 7], [4, 0.5, 5], [4.5, 3, 4]],
    [[0, 1.5, 10], [1.5, 0.5, 9], [2, 1, 7], [3, 1, 5], [4, 1, 4], [5, 0.5, 2], [5.5, 2.2, 4]],
  ],
  sitar: [
    [[0, 0.5, 0], [0.5, 0.5, 4], [1, 0.5, 5], [1.5, 0.5, 7], [2, 1, 9], [3, 0.5, 10], [3.5, 0.5, 9], [4, 1, 7], [5, 0.5, 5], [5.5, 0.5, 4], [6, 2, 5]],
    [[0, 1, 7], [1, 0.5, 5], [1.5, 0.5, 4], [2, 0.5, 2], [2.5, 0.5, 4], [3, 1, 0], [4, 0.5, -1], [4.5, 0.5, 0], [5, 3, 4]],
    [[0, 0.5, 9], [0.5, 0.5, 10], [1, 0.5, 9], [1.5, 0.5, 7], [2, 2, 5], [4, 0.5, 4], [4.5, 0.5, 5], [5, 0.5, 4], [5.5, 0.5, 2], [6, 2, 0]],
    [[0, 0.5, -5], [0.5, 0.5, -3], [1, 0.5, -2], [1.5, 0.5, -3], [2, 1, 0], [3, 1, 2], [4, 1.5, 4], [5.5, 0.5, 5], [6, 2, 4]],
  ],
  chords: [[0, 7, 12, 16], [5, 12, 16, 21], [0, 10, 14, 16], [5, 9, 12, 19], [-3, 4, 12, 16], [2, 9, 12, 17], [-5, 5, 11, 14], [0, 7, 12, 16]],
}

/** Khasi Hills: raag Megh, sung to bring the rain. No third again, but the flattened seventh is all cloud. */
const MEGH: Mood = {
  raag: 'Megh', sa: PAHADI.sa, bpm: 64, scale: [0, 2, 5, 7, 10], taal: SPARSE.concat(KEHERWA.slice(1)),
  flute: [
    [[0, 0.5, 5], [0.5, 2.5, 2], [3, 0.5, 5], [3.5, 0.5, 2], [4, 1, 0], [5, 2.7, 2]],
    [[0, 2, 7], [2, 0.5, 5], [2.5, 0.5, 7], [3, 1, 10], [4, 1, 7], [5, 2.7, 5]],
    [[0, 1, 10], [1, 2.5, 12], [3.5, 0.5, 10], [4, 1, 7], [5, 0.5, 5], [5.5, 2.3, 7]],
    [[0.5, 0.5, -2], [1, 2, 0], [3, 1, 2], [4, 0.5, 5], [4.5, 1, 2], [5.5, 2.2, 0]],
    [[0, 1, 14], [1, 1, 12], [2, 1.5, 10], [3.5, 0.5, 7], [4, 3.6, 5]],
  ],
  sitar: [
    [[0, 1, 0], [1, 0.5, 2], [1.5, 0.5, 5], [2, 1.5, 7], [3.5, 0.5, 5], [4, 1, 2], [5, 0.5, 5], [5.5, 0.5, 2], [6, 2, 0]],
    [[0, 0.5, 10], [0.5, 0.5, 7], [1, 1, 5], [2, 0.5, 7], [2.5, 0.5, 5], [3, 2, 2], [6, 0.5, 0], [6.5, 1.5, -2]],
    [[0, 2, -5], [2, 0.5, -2], [2.5, 0.5, 0], [3, 2, 2], [5, 1, 5], [6, 2, 2]],
    [[0, 0.5, 7], [0.5, 0.5, 10], [1, 2, 12], [3, 0.5, 10], [3.5, 0.5, 7], [4, 0.5, 5], [4.5, 0.5, 7], [5, 3, 5]],
  ],
  chords: [[0, 7, 14, 17], [-2, 5, 12, 14], [-5, 2, 10, 14], [-7, 5, 12, 14], [0, 5, 10, 14], [-2, 5, 10, 17], [2, 7, 12, 17], [-5, 2, 7, 14]],
}

/** Munnar: Hamsadhwani, from the south. Bright, open and quick on its feet. */
const HAMSADHWANI: Mood = {
  raag: 'Hamsadhwani', sa: PAHADI.sa, bpm: 88, scale: [0, 2, 4, 7, 11], taal: LILT.concat(KEHERWA.slice(0, 2)),
  flute: [
    [[0, 0.5, 0], [0.5, 0.5, 2], [1, 0.5, 4], [1.5, 1.5, 7], [3, 0.5, 4], [3.5, 0.5, 7], [4, 1, 11], [5, 2.7, 12]],
    [[0, 1.5, 12], [1.5, 0.5, 11], [2, 1, 7], [3, 0.5, 4], [3.5, 0.5, 7], [4, 0.5, 4], [4.5, 0.5, 2], [5, 2.7, 0]],
    [[0, 0.5, 7], [0.5, 0.5, 11], [1, 1, 14], [2, 0.5, 12], [2.5, 0.5, 11], [3, 1, 12], [4, 0.5, 11], [4.5, 0.5, 7], [5, 2.7, 4]],
    [[0.5, 0.5, -1], [1, 1.5, 0], [2.5, 0.5, 2], [3, 1.5, 4], [4.5, 0.5, 2], [5, 0.5, 4], [5.5, 2.2, 7]],
    [[0, 2, 11], [2, 0.5, 7], [2.5, 0.5, 4], [3, 1, 2], [4, 0.5, 4], [4.5, 0.5, 2], [5, 0.5, -1], [5.5, 2.2, 0]],
  ],
  sitar: [
    [[0, 0.5, 0], [0.5, 0.5, 4], [1, 0.5, 2], [1.5, 0.5, 4], [2, 1, 7], [3, 0.5, 4], [3.5, 0.5, 2], [4, 0.5, 0], [4.5, 0.5, -1], [5, 1, 0], [6, 2, 2]],
    [[0, 0.5, 11], [0.5, 0.5, 12], [1, 0.5, 11], [1.5, 0.5, 7], [2, 1, 4], [3, 0.5, 7], [3.5, 0.5, 4], [4, 1, 2], [5, 3, 0]],
    [[0, 0.5, -5], [0.5, 0.5, -1], [1, 1, 0], [2, 0.5, 2], [2.5, 0.5, 4], [3, 0.5, 7], [3.5, 0.5, 4], [4, 1.5, 2], [5.5, 0.5, 4], [6, 2, 0]],
    [[0, 1, 4], [1, 0.5, 7], [1.5, 0.5, 11], [2, 1.5, 12], [3.5, 0.5, 11], [4, 0.5, 7], [4.5, 0.5, 4], [5, 1, 7], [6, 2, 4]],
  ],
  chords: [[0, 7, 11, 16], [-5, 2, 11, 14], [0, 4, 11, 14], [4, 7, 11, 14], [0, 7, 12, 16], [-5, 2, 7, 11], [4, 11, 14, 19], [-5, 7, 11, 14]],
}

export const MOODS: Record<RegionId, Mood> = { kasol: PAHADI, spiti: DURGA, sikkim: BHUPALI, darjeeling: KHAMAJ, meghalaya: MEGH, munnar: HAMSADHWANI }

/** What plays in each eight-beat round. Twenty-four rounds, then the valley has the stage to itself. */
interface Round { flute?: boolean; sitar?: boolean; tabla?: boolean; keys?: boolean }
const FORM: Round[] = [
  {}, { sitar: true }, { keys: true }, { keys: true, sitar: true },
  ...Array.from({ length: 6 }, (_, i): Round => ({ keys: true, tabla: true, flute: i % 2 === 0, sitar: i % 2 === 1 })),
  { keys: true, tabla: true }, { keys: true, tabla: true, flute: true }, { keys: true, tabla: true, flute: true }, { keys: true, tabla: true, sitar: true },
  { keys: true }, { keys: true, flute: true }, { keys: true, sitar: true }, { keys: true, flute: true },
  { keys: true, tabla: true, sitar: true }, { keys: true, tabla: true, flute: true }, { keys: true, tabla: true, sitar: true }, { keys: true, tabla: true, flute: true },
  { keys: true, sitar: true }, { flute: true },
]
const REST = 34

/** Plays a mood, improvising the order of its phrases. Everything is scheduled a little ahead of the clock. */
export class Music {
  private bus: GainNode
  private wet: GainNode
  private flute: OscillatorNode
  private fluteGain: GainNode
  private breath: BiquadFilterNode
  private vibrato: GainNode
  private r: () => number
  private round = 0
  private next = -1
  private lastFlute = -1
  private lastSitar = -1

  constructor(private ctx: BaseAudioContext, to: AudioNode, echo: AudioNode, private sounds: Sounds, private mood: Mood, seed: number) {
    this.r = rngFrom(seed, 811)
    const { sa } = mood
    // The lo-fi chain: rolled-off top, a touch of tape saturation, a slow wobble.
    this.bus = new GainNode(ctx, { gain: 1 })
    const curve = new Float32Array(257)
    for (let i = 0; i < 257; i++) curve[i] = Math.tanh((i / 128 - 1) * 1.5) / Math.tanh(1.5)
    const wobble = new DelayNode(ctx, { delayTime: 0.02, maxDelayTime: 0.1 })
    const lfo = new OscillatorNode(ctx, { frequency: 0.55 })
    lfo.connect(new GainNode(ctx, { gain: 0.0005 })).connect(wobble.delayTime)
    lfo.start(0)
    this.bus.connect(new WaveShaperNode(ctx, { curve })).connect(new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 4600, Q: 0.4 })).connect(wobble).connect(to)
    this.wet = new GainNode(ctx, { gain: 0.55 })
    this.wet.connect(echo)

    // Bansuri: a soft tone, breath over the top, vibrato that arrives late.
    this.flute = new OscillatorNode(ctx, { frequency: sa * 4, periodicWave: new PeriodicWave(ctx, { real: [0, 0, 0, 0, 0, 0], imag: [0, 1, 0.3, 0.13, 0.05, 0.02] }) })
    this.fluteGain = new GainNode(ctx, { gain: 0 })
    this.vibrato = new GainNode(ctx, { gain: 0 })
    const shake = new OscillatorNode(ctx, { frequency: 5.1 })
    shake.connect(this.vibrato).connect(this.flute.detune)
    this.breath = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: sa * 8, Q: 1.6 })
    const air = loopNode(ctx, sounds, 'hiss')
    air.connect(this.breath).connect(new GainNode(ctx, { gain: 0.16 })).connect(this.fluteGain)
    this.flute.connect(this.fluteGain)
    const mouth = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 2600 })
    this.fluteGain.connect(mouth).connect(this.bus)
    mouth.connect(this.wet)
    for (const n of [this.flute, shake, air]) n.start(0)
  }

  private play(name: string, at: number, level: number, rate = 1, pan = 0, echo = 0, stop = 0): AudioBufferSourceNode {
    const s = new AudioBufferSourceNode(this.ctx, { buffer: this.sounds[name].buffer, playbackRate: rate })
    const g = new GainNode(this.ctx, { gain: level })
    s.connect(g)
    const p = new StereoPannerNode(this.ctx, { pan })
    g.connect(p).connect(this.bus)
    if (echo > 0) p.connect(new GainNode(this.ctx, { gain: echo })).connect(this.wet)
    s.start(at)
    if (stop > 0) {
      g.gain.setTargetAtTime(0, at + stop, 0.12)
      s.stop(at + stop + 0.8)
    }
    return s
  }

  private pick(n: number, last: number) {
    const i = Math.floor(this.r() * (last < 0 ? n : n - 1))
    return last >= 0 && i >= last ? i + 1 : i
  }

  private sitar(at: number, beat: number, phrase: Phrase, level: number) {
    const { r } = this
    for (const [b, len, note] of phrase) {
      const k = FRETS.reduce((a, f, i) => (Math.abs(f - note) < Math.abs(FRETS[a] - note) ? i : a), 0)
      const rate = 2 ** ((note - FRETS[k]) / 12)
      const t = at + b * beat + (r() - 0.35) * 0.016
      const s = this.play(`sitar${k}`, t, level * (0.75 + r() * 0.35), rate, -0.22, 0.3, len * beat + 0.5)
      // Now and then the string is pulled up into the note.
      if (len >= 1 && r() < 0.4) {
        s.playbackRate.setValueAtTime(rate * 2 ** (-2 / 12), t)
        s.playbackRate.setTargetAtTime(rate, t + 0.07, 0.05)
      }
    }
  }

  private blow(at: number, beat: number, phrase: Phrase, octave: number, level: number) {
    const f = this.flute.frequency
    const g = this.fluteGain.gain
    phrase.forEach(([b, len, note], i) => {
      const t = at + b * beat + 0.012
      const hz = this.mood.sa * 2 ** (octave + note / 12)
      const legato = i > 0 && phrase[i - 1][0] + phrase[i - 1][1] >= b - 0.01
      f.setTargetAtTime(hz, t, legato ? 0.035 : 0.004)
      this.breath.frequency.setTargetAtTime(hz * 2, t, 0.03)
      if (legato) g.setTargetAtTime(level * 0.55, t - 0.02, 0.02)
      g.setTargetAtTime(level * (0.85 + this.r() * 0.2), t + 0.02, len > 1 ? 0.09 : 0.04)
      this.vibrato.gain.setTargetAtTime(0, t, 0.02)
      if (len >= 1) this.vibrato.gain.setTargetAtTime(17, t + 0.35, 0.25)
      const next = phrase[i + 1]
      if (!next || next[0] > b + len + 0.01) g.setTargetAtTime(0, t + len * beat - 0.08, 0.1)
    })
  }

  /** Felt-soft electric keys, two chords to a round. */
  private keys(at: number, beat: number, chord: number[], level: number) {
    chord.forEach((n, i) => {
      const t = at + i * 0.035
      const hz = this.mood.sa * 2 ** (n / 12)
      const g = new GainNode(this.ctx, { gain: 0 })
      g.gain.setValueAtTime(0, t)
      g.gain.linearRampToValueAtTime(level, t + 0.03)
      g.gain.setTargetAtTime(level * 0.3, t + 0.03, 0.9)
      g.gain.setTargetAtTime(0, t + beat * 3.7, 0.25)
      const p = new StereoPannerNode(this.ctx, { pan: (i - 1.5) * 0.25 })
      g.connect(p).connect(this.bus)
      for (const [k, a, cents] of [[1, 1, -4], [1, 0.6, 5], [2, 0.16, 0]]) {
        const o = new OscillatorNode(this.ctx, { type: k === 1 ? 'triangle' : 'sine', frequency: hz * k, detune: cents })
        o.connect(new GainNode(this.ctx, { gain: a })).connect(g)
        o.start(t)
        o.stop(t + beat * 3.7 + 1.5)
      }
    })
  }

  /** Another region, another raag. The one being played gets to finish its round; then a bare drone leads into the next. */
  turn(mood: Mood) {
    if (mood === this.mood) return
    this.mood = mood
    this.round = 0
    this.lastFlute = this.lastSitar = -1
  }

  private schedule(at: number, night: number): number {
    const m = this.mood
    const { r } = this
    const beat = 60 / (m.bpm * (night > 0.6 ? 0.9 : 1))
    const now = FORM[this.round]
    // Tanpura: Pa, Sa, Sa, low Sa, forever.
    ;[0, 1, 1, 2].forEach((k, i) => this.play(`drone${k}`, at + i * 2 * beat, k === 2 ? 0.13 : 0.1, 1, 0.25 - i * 0.1, 0.15))
    if (now.keys) for (const h of [0, 1]) this.keys(at + h * 4 * beat, beat, m.chords[(this.round * 2 + h) % m.chords.length], 0.05)
    if (now.sitar) {
      this.lastSitar = this.pick(m.sitar.length, this.lastSitar)
      this.sitar(at, beat, m.sitar[this.lastSitar], 0.3)
    }
    if (now.flute) {
      this.lastFlute = this.pick(m.flute.length, this.lastFlute)
      this.blow(at, beat, m.flute[this.lastFlute], night > 0.6 ? 1 : 2, 0.15)
    }
    // After dark the drums stay home.
    if (now.tabla && night < 0.6) {
      const t = m.taal[r() < 0.5 ? 0 : 1 + Math.floor(r() * (m.taal.length - 1))]
      t.forEach((bol, i) => {
        if (bol === '-') return
        const swing = i % 2 ? 0.07 : 0
        const accent = i % 8 === 0 ? 1 : i % 4 === 0 ? 0.8 : 0.58
        this.play(bol, at + (i / 2 + swing) * beat + (r() - 0.5) * 0.012, 0.32 * accent * (0.85 + r() * 0.3), 1, 0.15, 0.08)
      })
    }
    this.round = (this.round + 1) % FORM.length
    return at + 8 * beat + (this.round === 0 ? REST : 0)
  }

  update(now: number, night: number) {
    if (this.next < 0) this.next = now + 1.2
    // If the page slept, pick up from here rather than rushing to catch up.
    if (this.next < now) this.next = now + 0.1
    if (this.next - now < 0.7) this.next = this.schedule(this.next, night)
  }
}
