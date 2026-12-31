import { clamp, damp, rngFrom, smoothstep } from '../world/noise.ts'

export type WeatherKind = 'clear' | 'mist' | 'rain' | 'snow' | 'wet'
export type WeatherChoice = 'auto' | WeatherKind

export const WEATHER_NAMES: Record<WeatherKind, string> = {
  clear: 'Clear', mist: 'Mist', rain: 'Rain', snow: 'Snow', wet: 'After the rain',
}

/** How each kind of weather looks once it has settled in, 0 to 1. */
const SETTLED: Record<WeatherKind, { cover: number; mist: number; rain: number; snow: number; wind: number }> = {
  clear: { cover: 0.2, mist: 0, rain: 0, snow: 0, wind: 0.25 },
  mist: { cover: 0.62, mist: 1, rain: 0, snow: 0, wind: 0.12 },
  rain: { cover: 1, mist: 0.34, rain: 1, snow: 0, wind: 0.8 },
  snow: { cover: 0.88, mist: 0.36, rain: 0, snow: 1, wind: 0.35 },
  wet: { cover: 0.42, mist: 0.1, rain: 0, snow: 0, wind: 0.2 },
}
const FADING = ['cover', 'mist', 'rain', 'snow', 'wind'] as const

/** A new ride opens in late-afternoon sun. */
export const FIRST_HOUR = 16.1

/** Unit vector to the sun. Heading up the valley, it rises on the left and sets on the right. */
export function sunAt(hour: number): [number, number, number] {
  const a = ((hour - 6) / 12) * Math.PI
  return [Math.cos(a), Math.sin(a) * 0.82, Math.sin(a) * 0.572]
}

/** The moon is always near full, and crosses the sky while the sun is down. */
export function moonAt(hour: number): [number, number, number] {
  const a = ((((hour - 17.4 + 24) % 24) / 13.2) * Math.PI)
  return [Math.cos(a), Math.sin(a) * 0.72, Math.sin(a) * 0.694]
}

/** Game hours per real second. Golden hours linger; the dead of night does not. */
export function pace(hour: number) {
  const golden = Math.max(smoothstep(5, 5.8, hour) * smoothstep(8.6, 7.4, hour), smoothstep(15.4, 16.4, hour) * smoothstep(19.2, 18.6, hour))
  const night = Math.max(smoothstep(19, 20.5, hour), smoothstep(5, 4, hour))
  const minutesPerHour = 1.7 + golden * 1.7 - night * 0.6
  return 1 / (minutesPerHour * 60)
}

export function clockText(hour: number) {
  const m = Math.floor(((hour % 24) * 60) / 5) * 5
  const h = Math.floor(m / 60)
  return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`
}

/** Time of day and weather. Pure numbers: rendering and sound both read from here. */
export class Climate {
  hour: number
  kind: WeatherKind = 'clear'
  cover = 0.2
  mist = 0
  rain = 0
  snow = 0
  wind = 0.25
  /** Water lying on the road, and snow lying on the ground. Both outlast the weather that brought them. */
  wet = 0
  lying = 0
  private left = 210
  private rnd: () => number

  constructor(seed: number, public weights: Record<WeatherKind, number>, hour = FIRST_HOUR) {
    this.hour = clamp(hour, 0, 23.999)
    this.rnd = rngFrom(seed, 977, Math.floor(hour * 60))
  }

  private next(): WeatherKind {
    // Rain clears to a shining wet road before anything else happens.
    if (this.kind === 'rain') return 'wet'
    const kinds = (Object.keys(this.weights) as WeatherKind[]).filter((k) => k !== this.kind)
    let pick = this.rnd() * kinds.reduce((a, k) => a + this.weights[k], 0)
    for (const k of kinds) if ((pick -= this.weights[k]) <= 0) return k
    return 'clear'
  }

  /** Crossing into another region: weather that never happens there soon moves on. */
  enter(weights: Record<WeatherKind, number>) {
    if (weights === this.weights) return
    this.weights = weights
    if (this.kind !== 'wet' && weights[this.kind] === 0) this.left = Math.min(this.left, 12)
  }

  /** `quick` settles at once, so the settings screen previews what was picked. */
  update(dt: number, choice: WeatherChoice, flow: boolean, quick = false) {
    if (flow && !quick) this.hour = (this.hour + dt * pace(this.hour)) % 24
    if (choice !== 'auto') {
      this.kind = choice
      this.left = 90
    } else if (!quick && (this.left -= dt) <= 0) {
      this.kind = this.next()
      this.left = (this.kind === 'clear' ? 200 : this.kind === 'wet' ? 80 : 130) + this.rnd() * 130
    }
    const goal = SETTLED[this.kind]
    const k = damp(quick ? 3 : 0.075, dt)
    for (const f of FADING) this[f] += (goal[f] - this[f]) * k
    const wetGoal = this.kind === 'wet' ? Math.max(0.92, this.rain) : Math.max(smoothstep(0.1, 0.6, this.rain), this.snow * 0.35, this.lying * 0.5)
    this.wet += (wetGoal - this.wet) * damp(quick ? 3 : wetGoal > this.wet ? 0.09 : 0.011, dt)
    this.lying += (smoothstep(0.25, 0.9, this.snow) - this.lying) * damp(quick ? 3 : this.snow > 0.4 ? 0.028 : 0.012, dt)
  }

  get sunHeight() {
    return sunAt(this.hour)[1]
  }

  /** 0 in daylight, 1 in full darkness. */
  get night() {
    return smoothstep(0.06, -0.16, this.sunHeight)
  }

  /** When a sensible rider would have the headlight on. */
  get dim() {
    return this.sunHeight < 0.07 || this.rain > 0.4 || this.mist > 0.6 || this.snow > 0.5
  }
}
