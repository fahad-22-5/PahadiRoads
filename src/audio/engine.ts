import type { Bike } from '../bike/physics.ts'
import type { Drivetrain } from '../bike/drivetrain.ts'
import { clamp, rngFrom } from '../world/noise.ts'
import { loopNode, type Sounds } from './sounds.ts'
import { REVS } from './samples.ts'

/** What an engine needs to know to make its noise. */
export type Running = Pick<Bike, 'throttle' | 'shift' | 'rpm' | 'gear'> & { lug?: number; box?: Pick<Drivetrain, 'on' | 'load' | 'limiting' | 'cranking' | 'kicks' | 'said' | 'stalls' | 'gear'> | null }

export class EngineSound {
  private layers: { src: AudioBufferSourceNode; gain: GainNode }[]
  private tone: BiquadFilterNode
  private out: GainNode
  private gear = -1
  private open = 0
  private popAt = 0
  private r = rngFrom(17)
  /** The gearbox, the starter and the stall, which are heard whether or not the engine is running. */
  private metal: GainNode
  private starter: { src: AudioBufferSourceNode; gain: GainNode } | null = null
  private box: Running['box'] = null
  private kicks = 0
  private stalls = 0
  private cut = false
  /** Power strokes since the rider took over, counted along because the revs never hold still. */
  private strokes = 0
  private at = 0

  constructor(private ctx: BaseAudioContext, to: AudioNode, private sounds: Sounds) {
    this.out = new GainNode(ctx, { gain: 0 })
    this.tone = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 500, Q: 0.6 })
    this.tone.connect(this.out).connect(to)
    this.metal = new GainNode(ctx, { gain: 0 })
    this.metal.connect(to)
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

  private play(name: string, now: number, level: number, rate = 1) {
    const src = new AudioBufferSourceNode(this.ctx, { buffer: this.sounds[name].buffer, playbackRate: rate })
    const gain = new GainNode(this.ctx, { gain: level })
    src.connect(gain).connect(this.metal)
    src.onended = () => gain.disconnect()
    src.start(now)
    return { src, gain }
  }

  /** Relay of the indicators. */
  tick(now: number, high: boolean) {
    this.play('tick', now, 0.22, high ? 1.15 : 0.9)
  }

  /** What only a rider working the clutch and the lever themself can hear. */
  private workshop(b: Running, now: number) {
    const { box } = b
    if (!box) {
      this.box = null
      this.crank(false, now)
      return
    }
    if (box !== this.box) {
      // Just taken over: whatever happened before is not news.
      this.box = box
      this.kicks = box.kicks
      this.stalls = box.stalls
    }
    if (box.kicks !== this.kicks) {
      this.kicks = box.kicks
      if (box.said === 'crunch') this.play('crunch', now, 1.1, 0.95 + this.r() * 0.1)
      else if (box.said === 'clean') this.play('clunk', now, box.gear === 0 ? 0.35 : b.rpm < 1600 ? 1 : 0.7, box.gear === 0 ? 1.4 : 0.95 + this.r() * 0.1)
      else if (box.said === 'rough') this.play('clunk', now, 1.2, 0.85)
      // A lever that will not go has only its own knock.
      else if (box.said === 'overrev') this.play('clunk', now, 0.45, 1.7)
    }
    if (box.stalls !== this.stalls) {
      this.stalls = box.stalls
      this.play('stall', now, 1.3)
    }
    this.crank(box.cranking > 0, now)
    // Each cut of the limiter lets one stroke bang in the pipe.
    if (box.limiting && !this.cut) this.thud(now, 260 + this.r() * 160, 2.4, 0.06)
    this.cut = box.limiting
    // Labouring badly, the engine knocks once a stroke.
    const before = Math.floor(this.strokes)
    this.strokes += (clamp(now - this.at, 0, 0.1) * b.rpm) / 120
    this.at = now
    if (Math.floor(this.strokes) !== before && (b.lug ?? 0) > 0.3 && box.on) this.thud(now, 95 + this.r() * 30, 2.2 * (b.lug ?? 0), 0.09)
  }

  private crank(on: boolean, now: number) {
    if (on && !this.starter) this.starter = this.play('starter', now, 0.6)
    else if (!on && this.starter) {
      this.starter.gain.gain.setTargetAtTime(0, now, 0.03)
      this.starter.src.stop(now + 0.2)
      this.starter = null
    }
  }

  /** Fades out and goes quiet for good, when the rider changes bikes. */
  stop(now: number) {
    this.out.gain.cancelScheduledValues(now)
    this.out.gain.setTargetAtTime(0, now, 0.05)
    this.crank(false, now)
    for (const l of this.layers) l.src.stop(now + 0.4)
    this.layers[0].src.onended = () => {
      this.out.disconnect()
      this.metal.disconnect()
    }
  }

  update(b: Running, now: number, level: number) {
    const { box } = b
    const load = box ? box.load : b.throttle * (b.shift > 0 ? 0.25 : 1)
    this.metal.gain.setTargetAtTime(level, now, 0.04)
    this.workshop(b, now)
    const x = clamp(Math.log2(Math.max(500, b.rpm) / REVS[0]), 0, 2)
    this.layers.forEach((l, i) => {
      l.src.playbackRate.setTargetAtTime(b.rpm / REVS[i], now, 0.03)
      const near = Math.max(0, 1 - Math.abs(x - i))
      l.gain.gain.setTargetAtTime(Math.sin(near * Math.PI * 0.5), now, 0.05)
    })
    this.tone.frequency.setTargetAtTime(300 + load * 1700 + b.rpm * 0.15, now, 0.04)
    // Labouring, each stroke is heard by itself.
    const beat = 1 - (b.lug ?? 0) * (box ? 0.8 : 0.55) * (0.5 + 0.5 * Math.sin(Math.PI * 2 * (box ? this.strokes : (now * b.rpm) / 120)))
    this.out.gain.setTargetAtTime((0.56 + load * 0.54 + (box ? 0.3 * load * clamp((b.rpm - 3500) / 2500, 0, 1) : 0)) * beat * level * clamp((b.rpm - 150) / 300, 0, 1) * (box?.limiting ? 0.3 : 1), now, b.lug || this.cut ? 0.012 : 0.04)
    if (b.gear !== this.gear) {
      // By hand the gearbox makes its own noise.
      if (this.gear >= 0 && !box) {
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
