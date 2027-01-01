import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { download } from '../src/core/download.ts'

const bytes = (n: number) => new Uint8Array(n).fill(7)

/** A reply whose bytes arrive every `gap` ms, and which goes silent after `upTo` of them. */
const reply = (signal: AbortSignal, count: number, gap: number, upTo = count) => {
  let timer: ReturnType<typeof setInterval>
  return new Response(new ReadableStream<Uint8Array>({
    start(c) {
      let sent = 0
      timer = setInterval(() => {
        if (sent < upTo) c.enqueue(bytes(10)), sent++
        if (sent === count) c.close(), clearInterval(timer)
      }, gap)
      signal.addEventListener('abort', () => (clearInterval(timer), c.error(new Error('aborted'))))
    },
  }))
}

describe('downloads', () => {
  const calls: { url: string; cache?: string }[] = []
  let answer: (url: string, nth: number, signal: AbortSignal) => Response | Promise<Response>
  beforeEach(() => {
    vi.useFakeTimers()
    calls.length = 0
    vi.stubGlobal('fetch', async (url: string, o: RequestInit) => {
      calls.push({ url, cache: o.cache })
      return answer(url, calls.filter((c) => c.url === url).length, o.signal!)
    })
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })
  const size = async (p: Promise<Response>) => (await (await p).arrayBuffer()).byteLength

  it('asks again when a file stops halfway', async () => {
    answer = (_, nth, signal) => reply(signal, 5, 100, nth === 1 ? 3 : 5)
    const got = size(download('/a'))
    await vi.advanceTimersByTimeAsync(12000)
    expect(await got).toBe(50)
    expect(calls.map((c) => c.cache)).toEqual(['default', 'reload'])
  })

  it('asks again when no answer comes at all', async () => {
    answer = (_, nth, signal) => (nth === 1 ? new Promise((_, no) => signal.addEventListener('abort', () => no(new Error('aborted')))) : reply(signal, 2, 50))
    const got = size(download('/a'))
    await vi.advanceTimersByTimeAsync(12000)
    expect(await got).toBe(20)
  })

  it('leaves a slow file alone, and one waiting its turn behind others', async () => {
    // One crawls for a minute; the other hears nothing until that is over.
    answer = (url, _, signal) => (url === '/slow' ? reply(signal, 12, 5000) : reply(signal, 1, 62000))
    const got = [size(download('/slow')), size(download('/waits'))]
    await vi.advanceTimersByTimeAsync(70000)
    expect(await Promise.all(got)).toEqual([120, 10])
    expect(calls.length).toBe(2)
  })

  it('gives up on a missing file at once, and on a broken server after a few tries', async () => {
    answer = () => new Response('', { status: 404 })
    await expect(download('/gone')).rejects.toThrow('404')
    expect(calls.length).toBe(1)
    answer = () => new Response('', { status: 503 })
    const got = expect(download('/broken')).rejects.toThrow('503')
    await vi.advanceTimersByTimeAsync(12000)
    await got
    expect(calls.length).toBe(5)
  })

  it('waits minutes for a dead line, and gives up in the end', async () => {
    let over = ''
    answer = () => Promise.reject(new Error('offline'))
    download('/dead').catch((e: Error) => (over = e.message))
    await vi.advanceTimersByTimeAsync(140000)
    expect(over).toBe('')
    await vi.advanceTimersByTimeAsync(20000)
    expect(over).toBe('offline')
  })

  it('carries on as soon as the line is back, however long it was gone', async () => {
    let online = false
    answer = (_, __, signal) => (online ? reply(signal, 2, 50) : Promise.reject(new Error('offline')))
    const got = size(download('/a'))
    await vi.advanceTimersByTimeAsync(120000)
    online = true
    await vi.advanceTimersByTimeAsync(4000)
    expect(await got).toBe(20)
  })

  describe('from a server that can send the rest of a file', () => {
    const file = Uint8Array.from({ length: 1000 }, (_, i) => (i * 31) % 251)
    let tag: string
    let ranges: (string | null)[]
    /** Each try brings `per` bytes, and then the line is cut. */
    const serve = (per: number, over: { ranges?: boolean; tagged?: boolean; squeezed?: boolean } = {}) => {
      tag = 'one'
      ranges = []
      vi.stubGlobal('fetch', async (_: string, o: RequestInit) => {
        const range = new Headers(o.headers).get('range')
        ranges.push(range)
        const from = range && over.ranges !== false ? Number(/\d+/.exec(range)![0]) : 0
        if (from >= file.length) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${file.length}` } })
        const rest = file.slice(from, from + per)
        const headers: Record<string, string> = { 'content-type': 'model/gltf-binary', 'content-length': String(file.length - from) }
        // Squeezed answers carry a weak mark, the rest of a file a strong one.
        if (over.tagged !== false) headers.etag = from ? `"${tag}"` : `W/"${tag}"`
        if (from && over.squeezed) headers['content-encoding'] = 'br'
        if (from) headers['content-range'] = `bytes ${from}-${file.length - 1}/${file.length}`
        return new Response(new ReadableStream({
          start(c) {
            c.enqueue(rest)
            if (from + per >= file.length) c.close()
            else setTimeout(() => c.error(new TypeError('network')), 10)
          },
        }), { status: from ? 206 : 200, headers })
      })
    }
    const fetched = async (p: Promise<Response>, ms = 60000) => {
      const r = p.then(async (x) => ({ type: x.headers.get('content-type'), bytes: new Uint8Array(await x.arrayBuffer()) }))
      r.catch(() => {})
      await vi.advanceTimersByTimeAsync(ms)
      return r
    }

    it('keeps what it has and asks only for the rest', async () => {
      serve(150)
      const got = await fetched(download('/a'))
      expect(got.bytes).toEqual(file)
      expect(got.type).toBe('model/gltf-binary')
      expect(ranges).toEqual([null, 150, 300, 450, 600, 750, 900].map((n) => n && `bytes=${n}-`))
    })
    it('never glues two versions of a file together', async () => {
      serve(600)
      const p = download('/a')
      await vi.advanceTimersByTimeAsync(5)
      tag = 'two'
      expect((await fetched(p)).bytes).toEqual(file)
      expect(ranges.slice(0, 3)).toEqual([null, 'bytes=600-', null])
    })
    it('never continues with a squeezed half', async () => {
      serve(600, { squeezed: true })
      const p = download('/a')
      await vi.advanceTimersByTimeAsync(1500)
      expect(ranges.slice(0, 3)).toEqual([null, 'bytes=600-', null])
      serve(1000)
      expect((await fetched(p)).bytes).toEqual(file)
    })
    it('starts again where the server marks nothing or cannot continue', async () => {
      for (const over of [{ tagged: false }, { ranges: false }]) {
        serve(600, over)
        const p = download('/a')
        await vi.advanceTimersByTimeAsync(100)
        const at = ranges.length
        expect(at).toBe(1)
        serve(1000, over)
        expect((await fetched(p)).bytes).toEqual(file)
      }
    })
    it('takes a file as finished when only its ending was lost', async () => {
      serve(1000)
      const plain = fetch
      let first = true
      vi.stubGlobal('fetch', async (u: string, o: RequestInit) => {
        if (!first) return plain(u, o)
        first = false
        await plain(u, o)
        return new Response(new ReadableStream({
          start(c) {
            c.enqueue(file.slice())
            setTimeout(() => c.error(new TypeError('network')), 10)
          },
        }), { headers: { etag: '"one"' } })
      })
      expect((await fetched(download('/a'))).bytes).toEqual(file)
      expect(ranges).toEqual([null, 'bytes=1000-'])
    })
  })
})
