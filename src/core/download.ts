import { weigh } from './progress.ts'

/** Silence for this long, ms, means a download has died, not that the connection is slow. */
const STALLED = 8000
const TRIES = 4

/** When a byte last arrived for anyone. On a slow line files take turns, so one waiting while others move is not stuck. */
let heard = 0

async function attempt(url: string, again: boolean): Promise<Response> {
  const stop = new AbortController()
  heard = performance.now()
  const watch = setInterval(() => {
    if (performance.now() - heard > STALLED) stop.abort()
  }, 500)
  let count: ReturnType<typeof weigh> | null = null
  try {
    // A second try must not wait for the first one's half-written cache entry.
    const r = await fetch(url, { signal: stop.signal, cache: again ? 'reload' : 'default' })
    heard = performance.now()
    if (!r.ok || !r.body) return r
    // A squeezed file says how big it is squeezed, which is not what arrives here.
    count = weigh(r.headers.get('content-encoding') ? 0 : Number(r.headers.get('content-length')) || 0)
    const parts: Uint8Array<ArrayBuffer>[] = []
    const reader = r.body.getReader()
    for (;;) {
      const { done, value } = await reader.read()
      heard = performance.now()
      if (done) break
      parts.push(value)
      count.add(value.length)
    }
    count.end()
    return new Response(new Blob(parts), { headers: { 'content-type': r.headers.get('content-type') ?? '' } })
  } catch (e) {
    count?.drop()
    throw e
  } finally {
    clearInterval(watch)
  }
}

/** Fetches a whole file. A download that stops halfway never fails by itself, so it is dropped and asked for again. */
export async function download(url: string): Promise<Response> {
  for (let n = 1; ; n++) {
    let why: unknown
    try {
      const r = await attempt(url, n > 1)
      if (r.ok) return r
      why = new Error(`${url}: ${r.status}`)
      // Not there, or not allowed: asking again will not change that.
      if (r.status < 500 && r.status !== 429) n = TRIES
    } catch (e) {
      why = e
    }
    if (n >= TRIES) throw why
    await new Promise((r) => setTimeout(r, 300 * n))
  }
}
