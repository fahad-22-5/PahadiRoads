import type { Quality } from './store.ts'

/** Below this many frames a second the picture has to give something up. */
const SLOW = 51
const GOOD = 57
const NOTCH = 0.86
/** No softer than this: on the lowest tier it may go a little further. */
const FLOOR = { ultra: 0.7, high: 0.7, medium: 0.7, low: 0.58 }

/**
 * Keeps the ride smooth, asked once a second. A softer picture is the first thing to go, because nobody notices it
 * coming or going; only when that is not enough does the scenery drop a tier. When there is time to spare again the
 * picture sharpens, but not a second time past the point where that went wrong.
 */
export class Governor {
  /** Share of the tier's usual sharpness. */
  scale = 1
  private slow = 0
  private good = 0
  private ceiling = 1
  private wait = 0
  /** Frame rate before the picture was softened, to see whether it helped at all. */
  private before = 0

  /** Says whether the scenery should drop a tier. */
  step(fps: number, tier: Quality): boolean {
    if (this.wait > 0) {
      this.wait--
      return false
    }
    this.slow = fps < SLOW ? this.slow + 1 : 0
    this.good = fps > GOOD ? this.good + 1 : 0
    if (this.slow >= 3) {
      this.slow = 0
      this.wait = 2
      if (this.scale > FLOOR[tier] + 0.01) {
        if (this.scale === 1) this.before = fps
        this.ceiling = this.scale - 0.01
        this.scale = Math.max(FLOOR[tier], this.scale * NOTCH)
        return false
      }
      const helped = fps > this.before * 1.12
      if (tier === 'low') {
        // Nothing left to drop. If the pixels were never the trouble, at least have them back.
        if (!helped) this.scale = this.ceiling = 1
        this.wait = 120
        return false
      }
      this.settle()
      return true
    }
    if (this.good >= 20 && this.scale < this.ceiling) {
      this.good = 0
      this.scale = Math.min(this.ceiling, this.scale / NOTCH)
      this.wait = 2
    }
    return false
  }

  /** Forgets what it has learnt, for a new tier. */
  settle() {
    this.scale = this.ceiling = 1
    this.slow = this.good = 0
    this.wait = 4
  }

  /** The last second says nothing: a menu was open, or the page was hidden. */
  skip() {
    this.slow = this.good = 0
  }
}
