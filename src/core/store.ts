import { create } from 'zustand'
import type { RegionId } from '../world/regions.ts'
import type { WeatherChoice } from './climate.ts'
import type { PadMake } from './pad.ts'
import type { Mark } from './passport.ts'

export type Quality = 'low' | 'medium' | 'high'
export type Device = 'keys' | 'pad' | 'touch'
export type CameraMode = 'chase' | 'handlebar' | 'cinematic'

interface Settings {
  qualityChoice: 'auto' | Quality
  quality: Quality
  volume: number
  music: number
  muted: boolean
  assist: number
  weather: WeatherChoice
  /** Does time pass on its own? */
  flow: boolean
  gearbox: 'auto' | 'manual'
  /** Shaking the controller or the phone. */
  vibrate: boolean
  /** On a touch screen: a thumb on the glass, or tilting the phone. */
  steering: 'thumb' | 'tilt'
}
/** What is on the table while the bike stands at a stall, a view or a shrine. */
export interface Rest {
  mark: Mark
  region: RegionId
  /** Whether this visit was the one that stamped the passport. */
  fresh: boolean
}
interface UiState extends Settings {
  loading: boolean
  failed: boolean
  title: boolean
  menu: boolean
  garage: boolean
  /** The rack of travel posters, for choosing where to ride. */
  places: boolean
  /** Photo mode, the passport, and the place where the bike has pulled over. */
  photo: boolean
  passport: boolean
  rest: Rest | null
  /** The region the rider is in, and whether it was only just reached. */
  region: RegionId
  arrived: boolean
  /** A short message at the top of the screen. It clears itself. */
  notice: string
  /** Share of the tier's usual sharpness, lowered by itself when the machine cannot keep up. */
  scale: number
  /** What the rider last used, which decides the hints on the screen and whether there are buttons on it. */
  device: Device
  padMake: PadMake
  auto: boolean
  /** 'auto' comes on at dusk and in bad weather. */
  headlight: 'auto' | 'on' | 'off'
  camera: CameraMode
  set: (p: Partial<UiState>) => void
}

const KEY = 'pahadi-roads/settings'
export const mobile = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches
const startQuality: Quality = mobile ? 'low' : 'high'
const defaults: Settings = { qualityChoice: 'auto', quality: startQuality, volume: 0.7, music: 0.6, muted: false, assist: 0.5, weather: 'auto', flow: true, gearbox: 'auto', vibrate: true, steering: 'thumb' }

export function readJson<T>(key: string): Partial<T> {
  try {
    return JSON.parse(localStorage.getItem(key) ?? '{}') as Partial<T>
  } catch {
    return {}
  }
}
export function writeJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Private browsing or a full disk: riding still works, it just isn't remembered.
  }
}

const saved = readJson<Settings>(KEY)
// Automatic mode measures afresh each visit instead of remembering one bad day.
if ((saved.qualityChoice ?? 'auto') === 'auto') saved.quality = startQuality

export const useUi = create<UiState>((set) => ({
  ...defaults,
  ...saved,
  loading: true,
  failed: false,
  title: true,
  menu: false,
  garage: false,
  places: false,
  photo: false,
  passport: false,
  rest: null,
  region: 'kasol',
  arrived: false,
  notice: '',
  scale: 1,
  device: mobile ? 'touch' : 'keys',
  padMake: 'xbox',
  auto: true,
  headlight: 'auto',
  camera: 'chase',
  set: (p) => set(p),
}))

useUi.subscribe((s) => {
  const { qualityChoice, quality, volume, music, muted, assist, weather, flow, gearbox, vibrate, steering } = s
  writeJson(KEY, { qualityChoice, quality, volume, music, muted, assist, weather, flow, gearbox, vibrate, steering })
})
