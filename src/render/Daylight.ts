import * as THREE from 'three'
import { moonAt, sunAt, type Climate } from '../core/climate.ts'
import { lerp, smoothstep } from '../world/noise.ts'
import type { Air, Journey } from '../world/regions.ts'
import { atmos, createSky } from './atmosphere.ts'
import { horizons } from './surfaces.ts'

interface Key {
  /** Sine of the sun's height. */
  at: number
  zenith: THREE.Color
  horizon: THREE.Color
  tint: THREE.Color
  sun: THREE.Color
  power: number
  sky: THREE.Color
  ground: THREE.Color
  fill: number
  lit: THREE.Color
}
const key = (at: number, zenith: number, horizon: number, tint: number, sun: number, power: number, sky: number, ground: number, fill: number, lit: [number, number, number]): Key => ({
  at, power, fill,
  zenith: new THREE.Color(zenith), horizon: new THREE.Color(horizon), tint: new THREE.Color(tint),
  sun: new THREE.Color(sun), sky: new THREE.Color(sky), ground: new THREE.Color(ground), lit: new THREE.Color(...lit),
})

/** The whole look of the day, from midnight blue to noon, by how high the sun stands. */
const KEYS = [
  key(-0.32, 0x0d162c, 0x27334d, 0x27334d, 0xff7a3c, 0, 0x7f9fdc, 0x2b3650, 0.8, [0.035, 0.05, 0.1]),
  key(-0.15, 0x1a2c5e, 0x57608c, 0x7d6388, 0xff7a3c, 0, 0x8b9cd0, 0x453f58, 0.78, [0.12, 0.14, 0.25]),
  key(-0.03, 0x3a5688, 0x92828f, 0xd98a68, 0xff7a3c, 0, 0xb6aac6, 0x735f62, 1.12, [0.40, 0.32, 0.40]),
  key(0.07, 0x40699f, 0xe0b496, 0xffa565, 0xffac76, 4.0, 0x9db0d2, 0x6a5a50, 0.95, [1.05, 0.72, 0.58]),
  key(0.19, 0x3a6fb2, 0xd2cabd, 0xffc98e, 0xffc085, 7.4, 0x9cb8de, 0x75685a, 1.0, [1.05, 0.93, 0.82]),
  key(0.38, 0x3570ba, 0xbccad4, 0xffe0b6, 0xffdaae, 7.2, 0xa2c0e6, 0x776d5e, 1.05, [1.03, 1, 0.96]),
  key(0.62, 0x3570b8, 0xb4cbdf, 0xfff0d6, 0xffe9cf, 6.3, 0xa8c6ea, 0x7a7262, 1.1, [1.02, 1.04, 1.06]),
  key(0.82, 0x326cb8, 0xb2cbe2, 0xfff6e6, 0xfff2e0, 6.4, 0xacc9ee, 0x7c7565, 1.12, [1.04, 1.07, 1.1]),
]
const MOON = new THREE.Color(0xb6c6f0)
const DAWN = new THREE.Color(0xeccfd2)
const GREY = new THREE.Color()
const lum = (c: THREE.Color) => c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722

/** Turns the climate into light: sun, moon, sky, haze and reflections. */
export class Daylight {
  /** Where the light that casts shadows comes from. Moves in tiny steps so shadow edges stay still. */
  readonly dir = new THREE.Vector3(0, 1, 0)
  /** Too dim to bother with shadows from walls and hillsides. */
  faint = false
  private want = new THREE.Vector3()
  private moon = false
  private pm: THREE.PMREMGenerator
  private box = new THREE.Scene()
  private env: THREE.WebGLRenderTarget | null = null
  private baked = [99, 0, 0, 0]
  private since = 0

  constructor(gl: THREE.WebGLRenderer, private scene: THREE.Scene, private sun: THREE.DirectionalLight, private fill: THREE.HemisphereLight) {
    this.pm = new THREE.PMREMGenerator(gl)
    this.box.add(createSky())
  }

  /** Blends the air of the regions around z. Bakes the reflections again once the change adds up. */
  private breathe(j: Journey, z: number) {
    j.at(z)
    const a = j.a.air
    const b = j.b.air
    const n = (k: 'haze' | 'yonder' | 'massif' | 'moss') => lerp(a[k], b[k], j.t)
    const v = (k: 'deep' | 'shoal' | 'cast', i: number) => lerp(a[k][i], b[k][i], j.t)
    atmos.uMassif.value = n('massif')
    atmos.uMoss.value = n('moss')
    const [p, q] = [j.a.skin, j.b.skin]
    for (const [to, k] of [[atmos.uStone.value, 'stone'], [atmos.uEarth.value, 'earth'], [atmos.uCanopy.value, 'canopy']] as const) to.set(lerp(p[k][0], q[k][0], j.t), lerp(p[k][1], q[k][1], j.t), lerp(p[k][2], q[k][2], j.t))
    atmos.uPetals.value.forEach((to, i) => to.set(lerp(p.petals[i][0], q.petals[i][0], j.t), lerp(p.petals[i][1], q.petals[i][1], j.t), lerp(p.petals[i][2], q.petals[i][2], j.t)))
    atmos.uGrow.value.set(lerp(p.bloom, q.bloom, j.t), lerp(p.beds, q.beds, j.t), lerp(j.a.cover.lush, j.b.cover.lush, j.t))
    // Only one skyline is ever drawn; they change places while both are lost in the haze.
    const near = j.t < 0.5 ? j.a : j.b
    const hills = horizons.get(near.id)
    atmos.uRise.value = hills ? (j.a === j.b ? 1 : Math.abs(j.t * 2 - 1)) : 0
    atmos.uYonder.value = near.air.yonder
    atmos.uLow.value = 1 / lerp(1 / a.low, 1 / b.low, j.t)
    if (hills && atmos.uHillC.value !== hills[0]) [atmos.uHillC.value, atmos.uHillN.value] = hills
    atmos.uDeep.value.set(v('deep', 0), v('deep', 1), v('deep', 2))
    atmos.uShoal.value.set(v('shoal', 0), v('shoal', 1), v('shoal', 2))
    this.haze = n('haze')
    for (let i = 0; i < 3; i++) this.banks[i] = lerp(a.banks[i], b.banks[i], j.t)
    for (let i = 0; i < 3; i++) this.cast[i] = v('cast', i)
  }
  private haze = 1
  private banks = [250, 170, 0]
  private cast: Air['cast'] = [1, 1, 1]

  update(c: Climate, dt: number, where: { journey: Journey; z: number }, rush = false) {
    this.breathe(where.journey, where.z)
    const [sx, sy, sz] = sunAt(c.hour)
    const [mx, my, mz] = moonAt(c.hour)
    let i = 0
    while (i < KEYS.length - 2 && sy > KEYS[i + 1].at) i++
    const a = KEYS[i]
    const b = KEYS[i + 1]
    const t = smoothstep(a.at, b.at, sy)
    // Fog takes the colour out of the light as surely as cloud does.
    const grey = Math.max(smoothstep(0.35, 1, c.cover), 0.9 * smoothstep(0.1, 0.95, c.mist))
    const A = atmos

    A.uSunDir.value.set(sx, sy, sz).normalize()
    A.uMoonDir.value.set(mx, my, mz).normalize()
    A.uZenith.value.lerpColors(a.zenith, b.zenith, t)
    A.uHorizon.value.lerpColors(a.horizon, b.horizon, t)
    A.uSunTint.value.lerpColors(a.tint, b.tint, t)
    A.uLit.value.lerpColors(a.lit, b.lit, t)
    // Mornings are rosier and cooler than evenings.
    if (c.hour < 12) A.uHorizon.value.lerp(GREY.copy(DAWN).multiplyScalar(lum(A.uHorizon.value) / lum(DAWN)), 0.5 * smoothstep(-0.12, 0.05, sy) * smoothstep(0.45, 0.12, sy))
    // Cloud drains colour from the sky and evens out its brightness.
    const base = lum(A.uHorizon.value)
    const flat = (k: THREE.Color, level: number, amount: number) => k.lerp(GREY.setRGB(level * 0.95, level, level * 1.06), amount)
    flat(A.uZenith.value, base * lerp(0.52, 0.8, c.mist * (1 - c.rain)), grey * 0.88)
    // Haze from the valley greys even a clear sky.
    A.uZenith.value.lerp(GREY.copy(A.uHorizon.value), 0.05)
    flat(A.uHorizon.value, base * lerp(lerp(0.74, 0.86, c.snow), 0.96, c.mist * (1 - c.rain)), grey * 0.85)
    flat(A.uSunTint.value, base * 0.92, grey * 0.88)

    A.uStars.value = smoothstep(-0.05, -0.2, sy) * (1 - smoothstep(0.35, 0.85, c.cover))
    A.uCover.value = c.cover
    A.uMist.value = c.mist
    A.uHaze.value = 0.00015 * this.haze + c.mist * 0.0034 + c.rain * 0.0011 + c.snow * 0.0016
    // Morning mist along the river, burnt off by about nine, and a thin veil of it at dusk.
    A.uPool.value = 0.0032 * smoothstep(3.5, 5.6, c.hour) * smoothstep(9.2, 7, c.hour) + 0.0009 * smoothstep(16.6, 18, c.hour) * smoothstep(20.5, 19.2, c.hour) + c.wet * (1 - c.rain) * 0.0012
    // Cloud gathers in damp weather and lingers on the slopes after rain.
    const morning = smoothstep(4, 6, c.hour) * smoothstep(10.5, 8, c.hour)
    const [low, deep, much] = this.banks
    A.uBank.value.set(low, deep, Math.min(1, much + c.mist * 0.2 + c.rain * 0.3 + c.wet * (1 - c.rain) * 0.16 + morning * 0.08), 0.74 * (1 - grey) * smoothstep(0.02, 0.12, sy))
    A.uGlow.value = lerp(0.3, 1.9, Math.max(c.night, grey * 0.35))
    A.uNight.value = c.night
    A.uWet.value = c.wet
    A.uRain.value = c.rain
    A.uSnow.value = c.lying
    A.uWind.value = c.wind
    this.scene.environmentIntensity = lerp(0.42, 0.34, c.night)

    this.fill.color.lerpColors(a.sky, b.sky, t)
    this.fill.groundColor.lerpColors(a.ground, b.ground, t)
    // A camera set for daylight sees shade as cool grey, not blue.
    flat(this.fill.color, lum(this.fill.color), Math.max(grey * 0.8, 0.55))
    this.fill.intensity = lerp(a.fill, b.fill, t) * (1 + grey * lerp(0.35, 0.75, c.night)) * (1 + c.lying * 0.15)

    const day = lerp(a.power, b.power, t) * smoothstep(0.005, 0.07, sy)
    const moonlight = 1.15 * smoothstep(-0.05, -0.17, sy) * smoothstep(0.02, 0.25, my)
    const wasMoon = this.moon
    this.moon = sy < -0.02
    const shade = 1 - grey * 0.9
    if (this.moon) {
      this.sun.color.copy(MOON)
      this.sun.intensity = moonlight * shade
      this.want.copy(A.uMoonDir.value)
    } else {
      this.sun.color.lerpColors(a.sun, b.sun, t)
      this.sun.intensity = day * shade
      this.want.copy(A.uSunDir.value)
    }
    // Dust, damp air and green hillsides each tint the light a little.
    const [cr, cg, cb] = this.cast
    for (const k of [this.sun.color, this.fill.color, A.uHorizon.value]) {
      k.r *= cr
      k.g *= cg
      k.b *= cb
    }
    this.faint = this.sun.intensity < 1.6
    // Very low light would stretch shadows for hundreds of metres.
    this.want.y = Math.max(this.want.y, 0.13)
    this.want.normalize()
    if (this.moon !== wasMoon || this.want.angleTo(this.dir) > 0.0022) this.dir.copy(this.want)

    this.since += dt
    const now = [c.hour, c.cover, c.mist, c.rain]
    const drift = Math.abs(now[0] - this.baked[0]) * (Math.abs(sy) < 0.35 ? 4 : 1.6) + Math.abs(now[1] - this.baked[1]) * 4 + Math.abs(now[2] - this.baked[2]) * 3 + Math.abs(now[3] - this.baked[3]) * 3
    if (!this.env || (drift > 1 && this.since > (rush ? 0.25 : 4))) {
      this.baked = now
      this.since = 0
      this.bake()
    }
  }

  /** Chrome, paint and water reflect the sky as it is now. */
  private bake() {
    const old = this.env
    this.env = this.pm.fromScene(this.box, 0, 0.1, 10, { size: 128 })
    this.scene.environment = this.env.texture
    old?.dispose()
  }

  /** Puts the sky's reflections back after the garage has used its own. */
  resume() {
    this.scene.environment = this.env?.texture ?? null
  }

  dispose() {
    this.scene.environment = null
    this.env?.dispose()
    this.pm.dispose()
    const sky = this.box.children[0] as THREE.Mesh
    sky.geometry.dispose()
    ;(sky.material as THREE.Material).dispose()
  }
}

