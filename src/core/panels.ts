import { useUi } from './store.ts'

/** The panels that can be on the screen, topmost first. */
const PANELS = ['.garage', '.places', '.passport', '.menu', '.photo-bar', '.rest']
const REACH = 'button:not([disabled]), select, input'

export const panel = () => {
  for (const p of PANELS) {
    const el = document.querySelector<HTMLElement>(p)
    if (el) return el
  }
  return null
}

export interface Box {
  left: number
  right: number
  top: number
  bottom: number
}
/** Which of `boxes` lies nearest to `from` when going (dx, dy), or -1. */
export function nearest(from: Box, boxes: Box[], dx: number, dy: number): number {
  let best = -1
  let least = Infinity
  boxes.forEach((b, i) => {
    // From edge to facing edge, with a little overlap forgiven.
    const along = dx > 0 ? b.left - from.right : dx < 0 ? from.left - b.right : dy > 0 ? b.top - from.bottom : from.top - b.bottom
    if (along < -6) return
    const [lo, hi, a, z] = dx ? [from.top, from.bottom, b.top, b.bottom] : [from.left, from.right, b.left, b.right]
    const apart = Math.max(0, a - hi, lo - z)
    const middle = Math.abs((lo + hi) / 2 - (a + z) / 2)
    const cost = Math.max(0, along) + apart * 3 + middle * 0.25
    if (cost < least) {
      least = cost
      best = i
    }
  })
  return best
}

/** React only notices a value that was set behind its back when it goes through the element's own setter. */
function put(el: HTMLInputElement | HTMLSelectElement, value: string) {
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value)
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }))
}

/** Sideways on a slider or a list changes it. Says whether it did. */
function adjust(el: Element | null, by: number, times: number) {
  if (el instanceof HTMLSelectElement) {
    const n = el.options.length
    put(el, el.options[(el.selectedIndex + by + n) % n].value)
    return true
  }
  if (el instanceof HTMLInputElement && el.type === 'range') {
    const [min, max, step] = [+el.min, +el.max, +el.step || 1]
    // Held down, a long slider moves faster.
    const jump = step * Math.max(1, Math.round((max - min) / step / 60)) * (times > 8 ? 3 : 1)
    put(el, String(Math.min(max, Math.max(min, +(+el.value + by * jump).toFixed(4)))))
    return true
  }
  return false
}

/** Moves the focus round a panel, the way a controller expects. */
export function step(dx: number, dy: number, times = 0) {
  const root = panel()
  if (!root) return
  const all = [...root.querySelectorAll<HTMLElement>(REACH)].filter((e) => e.offsetParent !== null || e.getClientRects().length > 0)
  if (!all.length) return
  const now = document.activeElement as HTMLElement | null
  if (!now || !root.contains(now) || now === root) return focus(all.find((e) => e.dataset.first !== undefined) ?? all[0])
  if (dx && adjust(now, dx, times)) return
  const rest = all.filter((e) => e !== now)
  const i = nearest(now.getBoundingClientRect(), rest.map((e) => e.getBoundingClientRect()), dx, dy)
  if (i >= 0) focus(rest[i])
}

function focus(el: HTMLElement) {
  el.focus({ preventScroll: true })
  el.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}

/** Presses whatever has the focus. */
export function press() {
  const root = panel()
  const now = document.activeElement
  if (!root) return
  if (!(now instanceof HTMLElement) || !root.contains(now)) return step(0, 1)
  if (!adjustOnPress(now)) now.click()
}
const adjustOnPress = (el: HTMLElement) => el instanceof HTMLSelectElement ? adjust(el, 1, 0) : el instanceof HTMLInputElement && el.type === 'range'

export function scroll(by: number) {
  const root = panel()
  if (!root) return
  const el = [root, root.parentElement, ...root.querySelectorAll<HTMLElement>('.card-body')].find((e) => e && e.scrollHeight > e.clientHeight + 4 && getComputedStyle(e).overflowY !== 'visible')
  el?.scrollBy(0, by)
}

/** Shoulder buttons turn the pages of the passport and walk along the bikes in the garage. */
export function flip(by: 1 | -1) {
  const s = useUi.getState()
  if (s.garage || s.passport) dispatchEvent(new CustomEvent('flip', { detail: by }))
}
