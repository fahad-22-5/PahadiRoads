import { progress, weigh } from './progress.ts'

/** Silence for this long, ms, means the line has died, not that it is slow. */
const STALLED = 8000
/** It is only given up after this long without a byte for anyone, ms, and after this many tries in a row that brought nothing. */
const PATIENCE = 150_000
const TRIES = 6
/** A server that answers, but with an error of its own, is asked this often. */
const ERRORS = 4
/** The longest pause between two tries, ms. */
const PAUSE = 3000

/** When a byte last arrived for anyone, or the last try began. On a slow line files take turns, so one waiting while others move is not stuck. */
let heard = 0

/** What has arrived of a file so far. */
interface Piece {
  parts: Uint8Array<ArrayBuffer>[]
  got: number
  /** The server's own mark of this version of the file. Without one, two halves cannot be trusted to belong together. */
  tag: string
  type: string
  count: ReturnType<typeof weigh>
}

const nothing = () => ({ parts: [], got: 0, tag: '', type: '' })
/** The same file squeezed and not squeezed has the same mark but for this. */
const mark = (r: Response) => (r.headers.get('etag') ?? '').replace(/^W\//, '')
const whole = (p: Piece) => {
  p.count.end()
  return new Response(new Blob(p.parts), { headers: { 'content-type': p.type } })
}
const forget = (p: Piece) => {
  p.count.again()
  Object.assign(p, nothing())
}

/** One try, which goes on from where the last one ended. Whatever arrives stays in `piece`, also when the line goes dead. */
async function attempt(url: string, piece: Piece, again: boolean): Promise<Response> {
  const stop = new AbortController()
  heard = performance.now()
  const watch = setInterval(() => {
    if (performance.now() - heard > STALLED) stop.abort()
  }, 500)
  const alive = () => (heard = progress.moved = performance.now())
  try {
    const on = piece.got > 0 && piece.tag !== ''
    if (!on) forget(piece)
    // A second try must not wait for the first one's half-written cache entry.
    const r = await fetch(url, { signal: stop.signal, cache: again ? (on ? 'no-store' : 'reload') : 'default', ...(on && { headers: { range: `bytes=${piece.got}-` } }) })
    alive()
    const [, from, size] = /^bytes (?:(\d+)-\d+|\*)\/(\d+)$/.exec(r.headers.get('content-range') ?? '') ?? []
    if (on && r.status === 416 && Number(size) === piece.got) return whole(piece)
    if (on && (r.status === 416 || (r.status === 206 && (Number(from) !== piece.got || mark(r) !== piece.tag || r.headers.has('content-encoding'))))) {
      // A newer version has come out in the meantime, or the rest comes squeezed, and a squeezed half fits nothing.
      forget(piece)
      void r.body?.cancel()
      throw new Error(`${url}: changed on the way`)
    }
    if (!r.ok || !r.body) return r
    // The server would rather start again.
    if (r.status !== 206) {
      forget(piece)
      // A squeezed file says how big it is squeezed, which is not what arrives here.
      const bytes = r.headers.has('content-encoding') ? 0 : Number(r.headers.get('content-length'))
      if (bytes) piece.count.size(bytes)
      piece.tag = mark(r)
      piece.type = r.headers.get('content-type') ?? ''
    }
    const reader = r.body.getReader()
    for (;;) {
      const { done, value } = await reader.read()
      alive()
      if (done) break
      piece.parts.push(value)
      piece.got += value.length
      piece.count.add(value.length)
    }
    if (size && Number(size) !== piece.got) {
      forget(piece)
      throw new Error(`${url}: came in the wrong size`)
    }
    return whole(piece)
  } finally {
    clearInterval(watch)
  }
}

/** Waits a while, or until the device says that it is connected again. */
const pause = (ms: number) =>
  new Promise<void>((go) => {
    const done = () => {
      clearTimeout(timer)
      globalThis.removeEventListener?.('online', done)
      go()
    }
    const timer = setTimeout(done, ms)
    globalThis.addEventListener?.('online', done)
  })

/**
 * Fetches a whole file. A download that stops halfway never fails by itself, so silence counts as the end of it. What has
 * arrived by then is kept, and the rest is asked for again, for as long as anything at all still comes through.
 */
export async function download(url: string): Promise<Response> {
  const piece: Piece = { ...nothing(), count: weigh() }
  if (!progress.moved) progress.moved = performance.now()
  const began = performance.now()
  let dull = 0
  let errors = 0
  for (let n = 1; ; n++) {
    const had = piece.got
    let why: unknown
    let over = false
    try {
      const r = await attempt(url, piece, n > 1)
      if (r.ok) return r
      why = new Error(`${url}: ${r.status}`)
      // Not there, or not allowed: asking again will not change that.
      over = (r.status < 500 && r.status !== 429 && r.status !== 408) || ++errors >= ERRORS
    } catch (e) {
      why = e
    }
    dull = piece.got > had ? 0 : dull + 1
    if (over || (dull >= TRIES && performance.now() - Math.max(progress.moved, began) > PATIENCE)) {
      piece.count.drop()
      throw why
    }
    await pause(Math.min(PAUSE, 300 * Math.max(1, dull)))
  }
}
