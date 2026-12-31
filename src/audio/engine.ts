import type { Bike } from '../bike/physics.ts'
import { clamp, rngFrom } from '../world/noise.ts'
import { loopNode, type Sounds } from './sounds.ts'
import { REVS } from './samples.ts'

/** What an engine needs to know to make its noise. */
export type Running = Pick<Bike, 'throttle' | 'shift' | 'rpm' | 'gear'> & { lug?: number }

export class EngineSound {
  private layers: { src: AudioBufferSourceNode; gain: GainNode }[]
  private tone: BiquadFilterNode
  private out: GainNode
  private gear = -1
  private open = 0
  private popAt = 0
  private r = rngFrom(17)

  constructor(private ctx: BaseAudioContext, to: AudioNode, private sounds: Sounds) {
    this.out = new GainNode(ctx, { gain: 0 })
    this.tone = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 500, Q: 0.6 })
    this.tone.connect(this.out).connect(to)
    this.layers = REVS.map((_, i) => {
      const src = loopNode(ctx, sounds, `engine${i}`)
      const gain = new GainNode(ctx, { gain: 0 })
      src.connect(gain).connect(this.tone)
      // Started together and always scaled together, the three loops stay in step.
      src.start(0)
      return { src, gain }
    })
  }

  private thud(at: number, hz: number, level: number, length: number) {
    const g = new GainNode(this.ctx, { gain: 0 })
    g.gain.setValueAtTime(level, at)
    g.gain.exponentialRampToValueAtTime(0.0001, at + length)
    const n = new AudioBufferSourceNode(this.ctx, { buffer: this.sounds.hiss.buffer })
    n.connect(new BiquadFilterNode(this.ctx, { type: 'bandpass', frequency: hz, Q: 1.1 })).connect(g).connect(this.out)
    n.start(at, this.r() * 3, length)
  }

  /** Fades out and goes quiet for good, when the rider changes bikes. */
  stop(now: number) {
    this.out.gain.cancelScheduledValues(now)
    this.out.gain.setTargetAtTime(0, now, 0.05)
    for (const l of this.layers) l.src.stop(now + 0.4)
    this.layers[0].src.onended = () => this.out.disconnect()
  }

  update(b: Running, now: number, level: number) {
    const load = b.throttle * (b.shift > 0 ? 0.25 : 1)
    const x = clamp(Math.log2(Math.max(500, b.rpm) / REVS[0]), 0, 2)
    this.layers.forEach((l, i) => {
      l.src.playbackRate.setTargetAtTime(b.rpm / REVS[i], now, 0.03)
      const near = Math.max(0, 1 - Math.abs(x - i))
      l.gain.gain.setTargetAtTime(Math.sin(near * Math.PI * 0.5), now, 0.05)
    })
    this.tone.frequency.setTargetAtTime(300 + load * 1700 + b.rpm * 0.15, now, 0.04)
    // Labouring, each stroke is heard by itself.
    const beat = 1 - (b.lug ?? 0) * 0.55 * (0.5 + 0.5 * Math.sin((now * Math.PI * 2 * b.rpm) / 120))
    this.out.gain.setTargetAtTime((0.56 + load * 0.54) * beat * level, now, b.lug ? 0.012 : 0.04)
    if (b.gear !== this.gear) {
      if (this.gear >= 0) {
        this.thud(now, 210, 1.1, 0.09)
        this.thud(now + 0.05, 900, 0.35, 0.04)
      }
      this.gear = b.gear
    }
    // Closing the throttle at speed: a soft burble on the overrun.
    this.open += (b.throttle - this.open) * 0.08
    if (b.throttle < 0.08 && b.rpm > 2500 && this.open > 0.05 && now > this.popAt) {
      this.thud(now + this.r() * 0.05, 160 + this.r() * 130, 0.5 + this.r() * 0.8, 0.07)
      this.popAt = now + 0.07 + this.r() * 0.22
    }
  }
}
