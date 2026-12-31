import { create } from 'zustand'
import { REGION_IDS, type RegionId } from '../world/regions.ts'
import { readJson, writeJson } from './store.ts'

/** Each region has a page with room for three stamps. */
export type Mark = 'chai' | 'view' | 'shrine'
export const MARKS: Mark[] = ['chai', 'view', 'shrine']

export interface Tally {
  greeted: number
  herds: number
  photos: number
  chai: number
  fords: number
  /** Things done once. */
  dawn: number
  train: number
  rain: number
  walls: number
  night: number
}
export interface Book extends Tally {
  /** 'kasol/chai' and so on, with the day each was stamped. */
  stamps: Record<string, string>
}

const KEY = 'pahadi-roads/passport'
const empty = (): Book => ({ stamps: {}, greeted: 0, herds: 0, photos: 0, chai: 0, fords: 0, dawn: 0, train: 0, rain: 0, walls: 0, night: 0 })

export interface Wish {
  id: string
  text: string
  need: number
  have: (b: Book) => number
}
const stamped = (b: Book, mark?: Mark) => Object.keys(b.stamps).filter((k) => !mark || k.endsWith(`/${mark}`)).length

/** Small things worth doing. None has a deadline, and none can be failed. */
export const WISHES: Wish[] = [
  { id: 'chai', text: 'Drink chai in every region', need: 6, have: (b) => stamped(b, 'chai') },
  { id: 'dawn', text: 'Photograph Kangchenjunga at sunrise', need: 1, have: (b) => b.dawn },
  { id: 'greet', text: 'Greet ten touring riders with your horn', need: 10, have: (b) => b.greeted },
  { id: 'herd', text: 'Stop for a flock until it has gone by', need: 3, have: (b) => b.herds },
  { id: 'train', text: 'Photograph the toy train', need: 1, have: (b) => b.train },
  { id: 'rain', text: 'Wait out the rain at a chai stall', need: 1, have: (b) => b.rain },
  { id: 'walls', text: 'Ride between the snow walls of Spiti', need: 1, have: (b) => b.walls },
  { id: 'fords', text: 'Cross five streams', need: 5, have: (b) => b.fords },
  { id: 'night', text: 'Ride ten kilometres after dark', need: 10, have: (b) => Math.floor(b.night) },
  { id: 'all', text: 'Fill every page', need: REGION_IDS.length * MARKS.length, have: (b) => stamped(b) },
]
export const granted = (w: Wish, b: Book) => w.have(b) >= w.need

/** Only what can be trusted from an older or damaged save. */
function read(): Book {
  const saved = readJson<Book>(KEY)
  const book = empty()
  for (const k of Object.keys(book) as (keyof Book)[]) {
    if (k === 'stamps') {
      for (const id of REGION_IDS) for (const m of MARKS) {
        const day = saved.stamps?.[`${id}/${m}`]
        if (typeof day === 'string') book.stamps[`${id}/${m}`] = day
      }
    } else {
      const v = saved[k]
      if (typeof v === 'number' && Number.isFinite(v) && v >= 0) book[k] = v
    }
  }
  return book
}

export const usePassport = create<{ book: Book }>(() => ({ book: read() }))

/** Changes the book and returns the wishes that have just come true. */
export function note(change: (b: Book) => Partial<Book>): Wish[] {
  const was = usePassport.getState().book
  const book = { ...was, ...change(was) }
  usePassport.setState({ book })
  writeJson(KEY, book)
  return WISHES.filter((w) => !granted(w, was) && granted(w, book))
}

/** Stamps a page, adding any wishes that grants to the list. Returns false when that stamp is already there. */
export function stamp(region: RegionId, mark: Mark, day: string, wishes: Wish[] = []): boolean {
  const key = `${region}/${mark}`
  if (usePassport.getState().book.stamps[key]) return false
  wishes.push(...note((b) => ({ stamps: { ...b.stamps, [key]: day } })))
  return true
}
