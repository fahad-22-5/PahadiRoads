import { enter, progress, share } from '../core/progress.ts'
import { SIGNS } from '../world/words.ts'

/** The loading screen. It is written into index.html, so that there is something to see before the game itself has arrived. */
const veil = typeof document === 'undefined' ? null : document.getElementById('veil')

const SAYS = { files: 'Fetching the mountains…', light: 'Waiting for the light…', road: 'Laying the road…' }
/** Nothing has come through for this long, ms: time to say that it is the line. */
const QUIET = 5000
/** How long a road sign stays up, ms. */
const READ = 4800

/** Where the road is at `u` of the way along, 0-1, and how high, both as shares of its strip. `points` are an SVG's. */
export function along(points: [number, number][], u: number): [number, number] {
  const x = Math.min(1, Math.max(0, u)) * 1000
  const i = Math.max(1, points.findIndex((p) => p[0] >= x))
  const [a, b] = [points[i - 1], points[i]]
  return [x / 1000, (a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0])) / 200]
}

/** Puts it in the game's own page, where the settings can lie on top of it. */
export function hang(into: HTMLElement) {
  if (veil) into.append(veil)
}

/** Raises the loading screen and keeps it going. What comes back takes it down again. `again` is for a wait in the middle of a ride. */
export function raise(again: boolean): () => void {
  if (!veil) return () => {}
  const find = <T extends Element>(what: string) => veil.querySelector<T & HTMLElement>(what)!
  const strip = find('.road')
  const rider = find('.rider')
  const done = find('.done')
  const number = find('.share')
  const word = find('#start')
  const sign = find('.sign')
  const road = find<SVGPolylineElement>('polyline').getAttribute('points')!.split(' ').map((p) => p.split(',').map(Number) as [number, number])
  veil.dataset.show = 'true'
  delete veil.dataset.stuck
  if (again) enter('light')

  let at = again ? 0.02 : 0.04
  const show = () => {
    // It never rolls back, even when a download has to start again.
    const all = share()
    at = Math.max(at, again ? (all - 0.7) / 0.3 : all)
    // The bike stops short of the edge of the picture.
    const u = 0.04 + at * 0.9
    const [x, y] = along(road, u)
    const [, y2] = along(road, u + 0.012)
    rider.style.transform = `translate(${x * 100}%, ${y * 100}%)`
    rider.style.setProperty('--tip', `${Math.atan2((y2 - y) * strip.clientHeight, 0.012 * strip.clientWidth)}rad`)
    done.style.setProperty('--gone', `${x * 100}%`)
    const percent = Math.round(at * 100)
    number.textContent = `${percent}%`
    strip.setAttribute('aria-valuenow', String(percent))
    const quiet = !again && progress.stage === 'files' && progress.moved > 0 && performance.now() - progress.moved > QUIET
    const says = again ? 'Repainting the hills…' : !quiet ? SAYS[progress.stage] : navigator.onLine ? 'Weak signal in the hills. Still trying…' : 'No network here. Waiting for it to come back…'
    if (word.textContent !== says) word.textContent = says
  }

  let next = Math.floor(Math.random() * SIGNS.length)
  let swap = 0
  const turn = () => {
    sign.style.opacity = '0'
    swap = window.setTimeout(() => {
      next = (next + 1) % SIGNS.length
      ;[sign.children[0].textContent, sign.children[1].textContent] = SIGNS[next]
      sign.style.opacity = '1'
    }, 360)
  }
  show()
  const moving = setInterval(show, 250)
  const reading = setInterval(turn, READ)
  return () => {
    clearInterval(moving)
    clearInterval(reading)
    clearTimeout(swap)
    sign.style.opacity = '1'
    veil.dataset.show = 'false'
  }
}

/** Nothing more will come. The bike stops, and the words say why. */
export function stick(why: string) {
  if (!veil) return
  veil.dataset.show = 'true'
  veil.dataset.stuck = 'true'
  veil.querySelector('#start')!.textContent = why
  veil.querySelector('.share')!.textContent = ''
}
