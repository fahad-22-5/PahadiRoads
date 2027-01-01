import type { BikeSpec } from '../bike/spec.ts'
import { damp } from '../world/noise.ts'
import { EngineSound, type Running } from './engine.ts'
import { MOODS, Music, PAHADI } from './music.ts'
import { Nature, type Place } from './nature.ts'
import type { Mood } from './music.ts'
import { MIX_RATE } from './samples.ts'
import { type Sounds, wrap } from './sounds.ts'
import type { Sample } from './synth.ts'
// Inline, so that it arrives with the rest of the game or not at all.
import SoundsWorker from './sounds.worker.ts?worker&inline'

export interface Mix {
  volume: number
  music: number
  /** 0-1; the settings screen quietens the road but not the music. */
  duck: number
  /** 0-1; the engine on its own. */
  engine: number
}

/** The whole soundscape on any audio context, live or offline. */
export class Soundscape {
  private master: GainNode
  private road: GainNode
  private songs: GainNode
  private engine: EngineSound
  private sounds: Sounds
  private nature: Nature
  private music: Music
  private horn: GainNode
  private level = 0

  constructor(private ctx: BaseAudioContext, sounds: Sounds, seed: number, mood: Mood = PAHADI) {
    this.sounds = sounds
    this.master = new GainNode(ctx, { gain: 0 })
    this.master.connect(new DynamicsCompressorNode(ctx, { threshold: -14, ratio: 5 })).connect(ctx.destination)
    this.road = new GainNode(ctx, { gain: 1 })
    this.road.connect(this.master)
    this.songs = new GainNode(ctx, { gain: 0 })
    this.songs.connect(this.master)
    const echo = (to: AudioNode) => {
      const c = new ConvolverNode(ctx, { buffer: sounds.valley.buffer })
      c.connect(to)
      return c
    }
    this.engine = new EngineSound(ctx, this.road, sounds)
    this.nature = new Nature(ctx, this.road, echo(this.road), sounds)
    this.music = new Music(ctx, this.songs, echo(this.songs), sounds, mood, seed)

    this.horn = new GainNode(ctx, { gain: 0 })
    const tone = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 2400 })
    for (const frequency of [392, 494]) {
      const o = new OscillatorNode(ctx, { type: 'sawtooth', frequency })
      o.connect(tone)
      o.start(0)
    }
    tone.connect(this.horn).connect(this.road)
  }

  /** Swaps in another bike's engine without disturbing anything else. */
  revoice(engine: Sounds, now: number) {
    this.engine.stop(now)
    this.engine = new EngineSound(this.ctx, this.road, { ...this.sounds, ...engine })
  }

  tick(now: number, high: boolean) {
    this.engine.tick(now, high)
  }

  update(dt: number, now: number, b: Running, horn: boolean, place: Place, mix: Mix) {
    this.level += (mix.volume - this.level) * damp(6, dt)
    this.master.gain.setTargetAtTime(this.level, now, 0.04)
    this.road.gain.setTargetAtTime(mix.duck, now, 0.15)
    this.songs.gain.setTargetAtTime(mix.music * 1.3, now, 0.15)
    this.engine.update(b, now, mix.engine)
    this.nature.update(dt, now, place)
    this.music.turn(MOODS[place.region])
    this.music.update(now, place.night)
    this.horn.gain.setTargetAtTime(horn ? 0.12 : 0, now, 0.012)
  }
}

/** Live sound for the ride. Everything is synthesised, so it adds nothing to the download. */
export class RideAudio {
  private ctx: AudioContext | null = null
  private scape: Soundscape | null = null
  private sounds: Sounds | null = null
  private engines = new Map<string, Sounds>()
  private asked = new Set<string>()
  /** The bike that should be heard, and the one that is. */
  private want: string
  private playing: string
  private worker: Worker

  constructor(spec: BikeSpec, private seed: number) {
    this.want = this.playing = spec.id
    this.asked.add(spec.id)
    document.addEventListener('visibilitychange', this.seen)
    this.worker = new SoundsWorker()
    this.worker.onmessage = (e: MessageEvent<{ id: string; out: Record<string, Sample> }>) => {
      const got = wrap(e.data.out)
      this.sounds ??= got
      this.engines.set(e.data.id, Object.fromEntries(Object.entries(got).filter(([name]) => name.startsWith('engine'))))
    }
    this.worker.postMessage({ id: spec.id, voice: spec.voice, sa: PAHADI.sa })
  }

  /** Changes to another bike's engine. The old one keeps running until the new one is drawn. */
  tune(spec: BikeSpec) {
    this.want = spec.id
    if (this.asked.has(spec.id)) return
    this.asked.add(spec.id)
    this.worker.postMessage({ id: spec.id, voice: spec.voice })
  }

  /** Is the bike on show the one being heard? */
  get tuned() {
    return this.engines.has(this.want)
  }

  // A hidden page stops riding, so it should stop thumping too.
  private seen = () => {
    if (document.hidden) void this.ctx?.suspend()
    else void this.ctx?.resume()
  }

  /** Browsers only allow sound after a key press or tap. */
  /** Asked to play, but the browser is still waiting for a click or a key. */
  get held() {
    return this.ctx?.state === 'suspended' && !document.hidden
  }

  start() {
    if (!this.ctx) this.ctx = new AudioContext({ sampleRate: MIX_RATE })
    else if (this.ctx.state === 'suspended') void this.ctx.resume()
  }

  /** The relay clicking as the indicators flash. */
  tick(high: boolean) {
    if (this.ctx?.state === 'running') this.scape?.tick(this.ctx.currentTime, high)
  }

  update(dt: number, engine: Running, horn: boolean, place: Place, mix: Mix) {
    if (this.ctx?.state !== 'running' || !this.sounds) return
    const now = this.ctx.currentTime
    this.scape ??= new Soundscape(this.ctx, { ...this.sounds, ...this.engines.get(this.playing) }, this.seed, MOODS[place.region])
    const next = this.engines.get(this.want)
    if (this.want !== this.playing && next) {
      this.scape.revoice(next, now)
      this.playing = this.want
    }
    this.scape.update(dt, now, engine, horn, place, mix)
  }

  dispose() {
    document.removeEventListener('visibilitychange', this.seen)
    this.worker.terminate()
    void this.ctx?.close()
    this.ctx = this.scape = null
  }
}
