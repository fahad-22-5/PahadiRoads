import { useEffect } from 'react'
import { Governor } from './governor.ts'
import { perf } from './ride.ts'
import { useUi, type Quality } from './store.ts'

const DOWN: Record<Quality, Quality> = { ultra: 'high', high: 'medium', medium: 'low', low: 'low' }

/** Watches the frame rate and softens the picture or drops a tier when it stays low. Runs on a timer, not per frame. */
export function useAutoQuality() {
  useEffect(() => {
    const governor = new Governor()
    let tier = useUi.getState().quality
    const id = setInterval(() => {
      const s = useUi.getState()
      if (s.quality !== tier || s.qualityChoice !== 'auto') {
        tier = s.quality
        governor.settle()
        // Someone who picks a tier gets all of it.
        if (s.scale !== 1) s.set({ scale: 1 })
      }
      // Browsers slow down pages that are covered or in the background, which says nothing
      // about the GPU, so only judge while the player is actually in the game.
      const watching = !document.hidden && document.hasFocus()
      // Under 12 fps means the browser is throttling a background tab, not a weak GPU.
      if (s.qualityChoice !== 'auto' || s.loading || s.menu || s.garage || s.places || s.photo || s.passport || !watching || perf.fps < 12) return governor.skip()
      if (governor.step(perf.fps, tier)) s.set({ quality: (tier = DOWN[tier]), scale: 1 })
      else if (governor.scale !== s.scale) s.set({ scale: governor.scale })
    }, 1000)
    return () => clearInterval(id)
  }, [])
}
