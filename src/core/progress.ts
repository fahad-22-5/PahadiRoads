import { clamp } from '../world/noise.ts'

/** What the ride is waiting for: its files, then the graphics driver, then the first stretch of road. */
export type Stage = 'files' | 'light' | 'road'

/** Before the server has said how big everything is, a first ride is taken to be at least this many bytes. */
const LEAST = 24e6
/** For a file that does not say how big it is. */
const GUESS = 2e5

export const progress = {
  stage: 'files' as Stage,
  /** When that began, ms. */
  since: 0,
  got: 0,
  known: 0,
}

export function enter(stage: Stage, now = performance.now()) {
  progress.stage = stage
  progress.since = now
}

/** Keeps count of one download. */
export function weigh(size: number) {
  let guess = size || GUESS
  let got = 0
  progress.known += guess
  return {
    add(bytes: number) {
      got += bytes
      progress.got += bytes
      if (got > guess) {
        progress.known += got - guess
        guess = got
      }
    },
    /** It is all here. */
    end() {
      progress.known += got - guess
      guess = got
    },
    /** It was lost on the way and starts again, or never will. */
    drop() {
      progress.got -= got
      progress.known -= guess
    },
  }
}

/**
 * How much of the waiting is over, 0-1. Files are counted byte by byte. The graphics driver never says how far it is, so there
 * the bike rides on ever more slowly towards the end of that stretch.
 */
export function share(now = performance.now()) {
  const t = Math.max(0, now - progress.since) / 1000
  if (progress.stage === 'files') return 0.04 + 0.66 * clamp(progress.got / Math.max(progress.known, LEAST), 0, 1)
  if (progress.stage === 'light') return 0.7 + 0.24 * (1 - Math.exp(-t / 3.5))
  return 0.94 + 0.05 * (1 - Math.exp(-t / 1.5))
}
