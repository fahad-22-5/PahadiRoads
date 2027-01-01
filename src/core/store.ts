import { cardName, firstTier } from './graphics.ts'
import { create } from 'zustand'
import { STILL } from './rush.ts'
import type { RegionId } from '../world/regions.ts'
import type { WeatherChoice } from './climate.ts'
import { KEYS_START, PAD_START, restore, TRIM, validButton, validKey, validTrim, type KeyMap, type PadMap, type Trim } from './binds.ts'
import type { Card } from './lesson.ts'
import type { Riding } from './modes.ts'
import type { PadMake } from './pad.ts'
import type { Mark } from './passport.ts'

export type Quality = 'low' | 'medium' | 'high' | 'ultra'
export type Device = 'keys' | 'pad' | 'touch'
export type CameraMode = 'chase' | 'handlebar' | 'cinematic'
/** Where a ride begins: in the saddle. */
export const HOME_VIEW: CameraMode = 'handlebar'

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
  /** How much of the riding the bike does by itself. */
  riding: Riding
  /** The rev counter and bars of Manual mode. */
  dash: boolean
  /** Help in Manual, each on its own switch. */
  antiStall: boolean
  autoBlip: boolean
  hillHold: boolean
  shiftLight: boolean
  /** What the buttons and keys do in Manual, which stick steers, and what the triggers report. */
  pads: PadMap
  keys: KeyMap
  swapped: boolean
  trims: [left: Trim, right: Trim]
  /** What a camera adds and eyes do not: smearing at speed, and softness away from the bike. */
  blur: boolean
  focus: boolean
  /** How strongly speed is shown, 0-1: a wider view, edges that stream past, wind that tugs at the head. */
  rush: number
  /** Shaking the controller or the phone, and how hard. */
  vibrate: boolean
  shake: number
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
  /** The page of the settings where buttons and keys are changed. */
  controls: boolean
  /** How far the riding lesson has come, when there is one. */
  lesson: Card | null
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
  /** The F3 overlay. */
  debug: boolean
  set: (p: Partial<UiState>) => void
}

const KEY = 'pahadi-roads/settings'
export const mobile = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches
const startQuality: Quality = firstTier(cardName(), mobile)
const defaults: Settings = { qualityChoice: 'auto', quality: startQuality, volume: 0.7, music: 0.6, muted: false, assist: 0.5, weather: 'auto', flow: true, riding: 'easy', dash: true, antiStall: false, autoBlip: false, hillHold: false, shiftLight: true, pads: PAD_START, keys: KEYS_START, swapped: false, trims: [TRIM, TRIM], blur: !STILL, focus: false, rush: 0.8, vibrate: true, shake: 1, steering: 'thumb' }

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

/** Raised when a default changes that should also reach riders from before, whose settings were saved without them ever choosing. */
const EDITION = 2
const saved = readJson<Settings & { gearbox: string; edition: number }>(KEY)
// Motion blur started out switched off.
if ((saved.edition ?? 1) < 2) delete saved.blur
delete saved.edition
// Changing gear by hand used to be a setting of its own.
if (saved.gearbox === 'manual') saved.riding ??= 'semi'
delete saved.gearbox
saved.pads = restore(PAD_START as PadMap, saved.pads, validButton)
saved.keys = restore(KEYS_START as KeyMap, saved.keys, validKey)
if (!Array.isArray(saved.trims) || saved.trims.length !== 2 || !saved.trims.every(validTrim)) delete saved.trims
// Automatic mode measures afresh each visit instead of remembering one bad day.
if ((saved.qualityChoice ?? 'auto') === 'auto') saved.quality = startQuality

export const useUi = create<UiState>((set) => ({
  ...defaults,
  ...saved,
  loading: true,
  failed: false,
  title: true,
  menu: false,
  controls: false,
  lesson: null,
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
  camera: HOME_VIEW,
  debug: false,
  set: (p) => set(p),
}))

useUi.subscribe((s) => {
  const { qualityChoice, quality, volume, music, muted, assist, weather, flow, riding, dash, antiStall, autoBlip, hillHold, shiftLight, pads, keys, swapped, trims, blur, focus, rush, vibrate, shake, steering } = s
  writeJson(KEY, { edition: EDITION, qualityChoice, quality, volume, music, muted, assist, weather, flow, riding, dash, antiStall, autoBlip, hillHold, shiftLight, pads, keys, swapped, trims, blur, focus, rush, vibrate, shake, steering })
})
