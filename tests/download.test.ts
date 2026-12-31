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

  it('gives up on a missing file at once, and on a dead line in the end', async () => {
    answer = () => new Response('', { status: 404 })
    await expect(download('/gone')).rejects.toThrow('404')
    expect(calls.length).toBe(1)
    answer = () => Promise.reject(new Error('offline'))
    const got = expect(download('/dead')).rejects.toThrow('offline')
    await vi.advanceTimersByTimeAsync(5000)
    await got
    expect(calls.length).toBe(5)
  })
})
