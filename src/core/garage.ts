import { create } from 'zustand'
import { BIKE_IDS, BIKES, type BikeId, type BikeSpec, type Paint } from '../bike/spec.ts'
import { readJson, writeJson } from './store.ts'

export type AddonId = 'bags' | 'box' | 'flags' | 'guard'
/** `said` is the name in a sentence, `node` is the part's name in every bike model; `on` is the node it moves with. */
export const ADDONS: Record<AddonId, { name: string; said: string; price: number; node: string; on: 'body' | 'handlebar_fork' }> = {
  flags: { name: 'Prayer flags', said: 'prayer flags', price: 1, node: 'add_flags', on: 'handlebar_fork' },
  guard: { name: 'Crash guard', said: 'the crash guard', price: 3, node: 'add_guard', on: 'body' },
  bags: { name: 'Saddlebags', said: 'saddlebags', price: 4, node: 'add_bags', on: 'body' },
  box: { name: 'Tin trunk top box', said: 'the tin trunk', price: 5, node: 'add_box', on: 'body' },
}
export const ADDON_IDS = Object.keys(ADDONS) as AddonId[]
/** Every bike comes in its first colour. Others are bought once each. */
export const PAINT_PRICE = 2

export interface Fit {
  paint: number
  addons: AddonId[]
}
/** What the rider owns. This is exactly what is saved. */
export interface Owned {
  /** Kilometres spent so far. What is left is distance ridden less this. */
  spent: number
  current: BikeId
  bikes: BikeId[]
  paints: Record<BikeId, number[]>
  /** Bought once, they can be fitted to any bike. */
  addons: AddonId[]
  fit: Record<BikeId, Fit>
}
export type Item = { kind: 'bike'; bike: BikeId } | { kind: 'paint'; bike: BikeId; paint: number } | { kind: 'addon'; addon: AddonId }

const each = <T>(make: (id: BikeId) => T) => Object.fromEntries(BIKE_IDS.map((id) => [id, make(id)])) as Record<BikeId, T>

/** Rebuilds a save, dropping anything that is missing, damaged or from another version. */
export function mend(raw: unknown): Owned {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof Owned, unknown>>
  const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
  const table = (v: unknown) => (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  const had = list(r.bikes)
  const bikes = BIKE_IDS.filter((id) => BIKES[id].price === 0 || had.includes(id))
  const addons = ADDON_IDS.filter((a) => list(r.addons).includes(a))
  const paints = each((id) => {
    const got = list(table(r.paints)[id])
    return BIKES[id].paints.map((_, i) => i).filter((i) => i === 0 || got.includes(i))
  })
  const fit = each((id): Fit => {
    const f = table(table(r.fit)[id])
    return { paint: paints[id].includes(f.paint as number) ? (f.paint as number) : 0, addons: addons.filter((a) => list(f.addons).includes(a)) }
  })
  const spent = typeof r.spent === 'number' && Number.isFinite(r.spent) ? Math.max(0, r.spent) : 0
  return { spent, bikes, addons, paints, fit, current: bikes.includes(r.current as BikeId) ? (r.current as BikeId) : 'classic350' }
}

export function priceOf(item: Item): number {
  if (item.kind === 'bike') return BIKES[item.bike].price
  return item.kind === 'paint' ? PAINT_PRICE : ADDONS[item.addon].price
}
export function owns(o: Owned, item: Item): boolean {
  if (item.kind === 'bike') return o.bikes.includes(item.bike)
  return item.kind === 'paint' ? o.paints[item.bike].includes(item.paint) : o.addons.includes(item.addon)
}
/** Kilometres left to spend, rounded down so the shop never promises more than there is. */
export const balance = (o: Owned, metres: number) => Math.max(0, Math.floor((metres / 1000 - o.spent) * 10 + 1e-6) / 10)

/** Pays for something and puts it on. Returns null if it is owned already or costs too much. */
export function buy(o: Owned, item: Item, metres: number, onto: BikeId): Owned | null {
  const price = priceOf(item)
  if (owns(o, item) || balance(o, metres) < price) return null
  if (item.kind !== 'bike' && !o.bikes.includes(onto)) return null
  const next: Owned = { ...o, spent: o.spent + price }
  if (item.kind === 'bike') return { ...next, bikes: BIKE_IDS.filter((id) => o.bikes.includes(id) || id === item.bike) }
  if (item.kind === 'paint') {
    next.paints = { ...o.paints, [item.bike]: [...o.paints[item.bike], item.paint].sort() }
    next.fit = { ...o.fit, [item.bike]: { ...o.fit[item.bike], paint: item.paint } }
    return next
  }
  next.addons = ADDON_IDS.filter((a) => o.addons.includes(a) || a === item.addon)
  return toggle(next, onto, item.addon)
}
export function toggle(o: Owned, bike: BikeId, addon: AddonId): Owned {
  const has = o.fit[bike].addons
  const addons = has.includes(addon) ? has.filter((a) => a !== addon) : ADDON_IDS.filter((a) => has.includes(a) || a === addon)
  return { ...o, fit: { ...o.fit, [bike]: { ...o.fit[bike], addons } } }
}
export const repaint = (o: Owned, bike: BikeId, paint: number): Owned => ({ ...o, fit: { ...o.fit, [bike]: { ...o.fit[bike], paint } } })

/** The bike as it should look: what is fitted, plus whatever is being tried on. */
export interface Look {
  spec: BikeSpec
  paint: Paint
  addons: AddonId[]
}
export function look(o: Owned, bike: BikeId, trying: Item | null = null): Look {
  const spec = BIKES[bike]
  const fit = o.fit[bike]
  const paint = trying?.kind === 'paint' && trying.bike === bike ? trying.paint : fit.paint
  const extra = trying?.kind === 'addon' ? trying.addon : null
  return { spec, paint: spec.paints[paint], addons: ADDON_IDS.filter((a) => fit.addons.includes(a) || a === extra) }
}

const KEY = 'pahadi-roads/garage'
interface GarageState {
  owned: Owned
  /** The bike on the turntable. */
  view: BikeId
  /** Shown on the bike but not paid for. */
  trying: Item | null
  /** Counts presses of the start button. */
  revs: number
}
const first = mend(readJson(KEY))
export const useGarage = create<GarageState>(() => ({ owned: first, view: first.current, trying: null, revs: 0 }))
useGarage.subscribe((s, before) => {
  if (s.owned !== before.owned) writeJson(KEY, s.owned)
})
