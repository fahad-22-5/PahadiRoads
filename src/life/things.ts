import { clamp } from '../world/noise.ts'

/**
 * Everything that shares the road, seen as a box in road coordinates: s along it, d to the left of the middle,
 * half its length and half its width, and how fast it moves along s (negative when it comes the other way).
 */
export interface Thing {
  s: number
  d: number
  half: number
  wide: number
  v: number
}

/** Room left beside something before it counts as being in the way. */
const ASIDE = 0.28

/** Would `me`, keeping to the line d, touch `o`? */
export const inLine = (d: number, wide: number, o: Thing, aside = ASIDE) => Math.abs(o.d - d) < wide + o.wide + aside

/**
 * The most speed that still lets `me` stop, or fall in behind, before reaching `o`. Infinity when it is not in the way.
 * Two that meet head on each keep to their own half of the gap, so they stop face to face with room to spare.
 */
export function headway(me: Thing, dir: 1 | -1, o: Thing, keep = 1.8, brake = 3, aside = ASIDE): number {
  const ahead = (o.s - me.s) * dir
  if (ahead <= 0 || ahead > 110 || !inLine(me.d, me.wide, o, aside)) return Infinity
  const gap = ahead - me.half - o.half - keep
  const along = o.v * dir
  if (along < -0.2) return Math.sqrt(2 * brake * Math.max(0, gap / 2 - 0.5))
  return gap > 0 ? Math.max(0, along) + Math.sqrt(2 * brake * gap) : Math.max(0, along * 0.8 - 0.4)
}

/** Half the length and width of the rider as the road counts them. */
export const RIDER = { half: 1, wide: 0.34 }

/**
 * The same for somebody with their own hands on the bars. Only what the bike is really about to run into counts,
 * judged by where it is being steered, and only when there is just enough room left to brake.
 */
export function threat(b: { s: number; d: number; v: number; psi: number; aim: number }, roadK: number, o: Thing, margin: number, brake: number): number {
  const ahead = o.s - b.s - o.half - RIDER.half
  // Nose right up against it: next to nothing, until the front wheel points past it.
  if (ahead < 0.1 && ahead > -0.4 && b.v - o.v > 0 && o.v > -0.2) return Math.abs(b.d + Math.sin(b.psi) * 0.72 - o.d) < o.wide + 0.14 ? Math.max(0.2, o.v) : Infinity
  if (ahead < 0.1 || ahead > 110) return Infinity
  const on = b.v * Math.cos(b.psi)
  const closing = on - o.v
  if (closing < 0.05) return Infinity
  const t = Math.min(1.8, Math.max(0, ahead) / closing)
  const turn = Math.max(0, t - 0.12)
  const d = clamp(b.d + b.v * Math.sin(b.psi) * t + 0.5 * b.v * b.v * (b.aim - roadK) * turn * turn, -4.2, 4.2)
  if (Math.abs(d - o.d) > RIDER.wide + o.wide + margin) return Infinity
  const room = Math.max(0, ahead - 0.3)
  // Always enough to creep up to it; the bodywork itself is what stops the bike then.
  return Math.max(Math.min(0.9, 0.2 + room), o.v < -0.2 ? Math.sqrt(brake * room) : o.v + Math.sqrt(2 * brake * room))
}
