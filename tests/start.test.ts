import { readdirSync, readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const page = readFileSync('index.html', 'utf8')
const script = /<script>([\s\S]*?)<\/script>/.exec(page)![1]

describe('starting on a bad connection', () => {
  let heard: Record<string, ((e: unknown) => void) | undefined>
  let line: { textContent: string }
  let reloads: number
  let store: Map<string, string>
  let asked: string[]
  let online: boolean
  const begin = () => {
    heard = {}
    line = { textContent: '' }
    const on = (name: string, f: (e: unknown) => void) => void (heard[name] = f)
    const off = (name: string) => void (heard[name] = undefined)
    const ask = async (url: string) => {
      asked.push(url)
      if (!online) throw new TypeError('Failed to fetch')
      return new Response('')
    }
    new Function('addEventListener', 'removeEventListener', 'document', 'fetch', 'location', 'sessionStorage', script)(
      on, off, { readyState: 'complete', getElementById: () => line }, ask, { reload: () => reloads++ },
      { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: unknown) => store.set(k, String(v)) },
    )
  }
  const lose = (target: object) => heard.error?.({ target })
  const game = { tagName: 'SCRIPT', src: '/assets/index.js' }
  beforeEach(() => {
    vi.useFakeTimers()
    store = new Map()
    asked = []
    reloads = 0
    online = true
    begin()
  })
  afterEach(() => void vi.useRealTimers())

  it('waits for the connection, says so, and starts again once it is back', async () => {
    online = false
    lose(game)
    await vi.advanceTimersByTimeAsync(9000)
    expect(asked.length).toBeGreaterThan(3)
    expect(line.textContent).toMatch(/Trying again/)
    expect(reloads).toBe(0)
    online = true
    await vi.advanceTimersByTimeAsync(2000)
    expect(reloads).toBe(1)
  })
  it('gives up with a message when the connection never returns', async () => {
    online = false
    lose(game)
    await vi.advanceTimersByTimeAsync(120000)
    expect(asked).toHaveLength(30)
    expect(line.textContent).toMatch(/refresh the page/)
  })
  it('does not reload for ever', async () => {
    for (let i = 0; i < 6; i++) {
      begin()
      lose(game)
      await vi.advanceTimersByTimeAsync(100)
    }
    expect(reloads).toBe(3)
    expect(line.textContent).toMatch(/refresh the page/)
  })
  it('leaves everything that is not the game itself alone', async () => {
    lose({ tagName: 'LINK', rel: 'manifest', href: '/manifest.webmanifest' })
    lose({ tagName: 'IMG', src: '/a.png' })
    lose({})
    await vi.advanceTimersByTimeAsync(100)
    expect(asked).toEqual([])
  })
  it('has something on the page before the game arrives', () => {
    expect(/<div id="root">[\s\S]*id="start"[\s\S]*<script type="module"/.test(page)).toBe(true)
  })
})

it('keeps the game in one file, so no part of it can go missing by itself', () => {
  const late: string[] = []
  for (const f of readdirSync('src', { recursive: true, encoding: 'utf8' })) {
    if (!/\.tsx?$/.test(f)) continue
    for (const m of readFileSync(`src/${f}`, 'utf8').matchAll(/\bimport\('([^']+)'\)|new Worker\(/g)) late.push(m[1] ?? 'worker')
  }
  // Phones do without this one if they must: see loadKit.
  expect(late).toEqual(['./lighten.ts'])
})
