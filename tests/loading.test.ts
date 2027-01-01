import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { download } from '../src/core/download.ts'
import { enter, progress, share, weigh } from '../src/core/progress.ts'
import { along } from '../src/ui/veil.ts'

const page = readFileSync('index.html', 'utf8')
const SITE = 'https://www.fahadeqbalhashmi.in'

describe('the loading screen', () => {
  beforeEach(() => {
    progress.got = progress.known = 0
    enter('files', 0)
  })
  afterEach(() => void vi.unstubAllGlobals())

  it('is in the page before the game, with the road, the bike and who made it', () => {
    const veil = page.slice(page.indexOf('<div id="veil"'), page.indexOf('<script type="module"'))
    for (const part of ['class="rider"', 'class="done"', 'class="sign"', 'class="share"', 'role="progressbar"', 'id="start"']) expect(veil).toContain(part)
    for (const place of [veil, readFileSync('src/ui/Overlays.tsx', 'utf8')]) {
      expect(place.replace('className="folio"', 'class="folio"')).toContain(`Built by Fahad Eqbal Hashmi <a class="folio" href="${SITE}" target="_blank" rel="noopener"`)
    }
  })
  it('follows the bytes, and does not pretend to be done while files are missing', () => {
    expect(share(0)).toBeCloseTo(0.04)
    const [a, b] = [weigh(30e6), weigh(10e6)]
    a.add(20e6)
    const half = share(0)
    expect(half).toBeCloseTo(0.04 + 0.66 * 0.5)
    b.add(10e6)
    b.end()
    expect(share(0)).toBeGreaterThan(half)
    a.add(10e6)
    a.end()
    expect(share(0)).toBeCloseTo(0.7)
  })
  it('only goes forward from one stage to the next, and never says it is ready before it is', () => {
    weigh(30e6).add(30e6)
    const row = [share(0) - 1e-9]
    enter('light', 0)
    for (const t of [0, 2000, 20000]) row.push(share(t))
    enter('road', 20000)
    for (const t of [20000, 21000, 90000]) row.push(share(t))
    expect(row).toEqual([...row].sort((x, y) => x - y))
    expect(row.at(-1)).toBeLessThan(1)
  })
  it('counts files that still wait for an answer, so that it does not stand still at the end', () => {
    const all = Array.from({ length: 70 }, () => weigh())
    for (const one of all.slice(0, 10)) one.size(8e5), one.add(8e5), one.end()
    expect(share(0)).toBeLessThan(0.04 + 0.66 * 0.3)
    for (const one of all.slice(10)) one.add(4.5e5), one.end()
    expect(share(0)).toBeCloseTo(0.7)
  })
  it('leaves no download to a library, which would wait for ever on a dead line', () => {
    const ktx = readFileSync('src/render/ktx.ts', 'utf8')
    expect(ktx).toContain('setURLModifier')
    expect(ktx).toContain("part('basis_transcoder.js'), part('basis_transcoder.wasm')")
  })
  it('counts real downloads, and forgets what was lost on the way', async () => {
    let times = 0
    vi.stubGlobal('fetch', async () => {
      const broken = times++ === 0
      const body = new ReadableStream({
        start(c) {
          c.enqueue(new Uint8Array(600))
          if (broken) return c.error(new TypeError('network'))
          c.enqueue(new Uint8Array(400))
          c.close()
        },
      })
      return new Response(body, { headers: { 'content-length': '1000' } })
    })
    expect((await (await download('/a.glb')).arrayBuffer()).byteLength).toBe(1000)
    expect(times).toBe(2)
    expect([progress.got, progress.known]).toEqual([1000, 1000])
  })
  it('keeps the bike on the road it has drawn', () => {
    const points = /<polyline points="([^"]+)"/.exec(page)![1].split(' ').map((p) => p.split(',').map(Number) as [number, number])
    for (let u = 0; u <= 1; u += 0.01) {
      const [x, y] = along(points, u)
      const i = Math.min(points.length - 2, Math.floor(u * (points.length - 1)))
      expect(x).toBeCloseTo(u)
      expect(y * 200).toBeGreaterThanOrEqual(Math.min(points[i][1], points[i + 1][1]) - 0.01)
      expect(y * 200).toBeLessThanOrEqual(Math.max(points[i][1], points[i + 1][1]) + 0.01)
    }
  })
})

describe('motion blur', () => {
  const visit = async (saved: object | null) => {
    const kept = new Map(saved ? [['pahadi-roads/settings', JSON.stringify(saved)]] : [])
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: () => {} })
    vi.resetModules()
    const { useUi } = await import('../src/core/store.ts')
    return { useUi, kept: () => JSON.parse(kept.get('pahadi-roads/settings')!) }
  }
  afterEach(() => void vi.unstubAllGlobals())
  it('is on for new riders, and comes on once for those from before', async () => {
    expect((await visit(null)).useUi.getState().blur).toBe(true)
    const old = await visit({ blur: false, volume: 0.3 })
    expect(old.useUi.getState()).toMatchObject({ blur: true, volume: 0.3 })
  })
  it('stays off for whoever switches it off', async () => {
    const { useUi, kept } = await visit({ blur: false })
    useUi.getState().set({ blur: false })
    expect((await visit(kept())).useUi.getState().blur).toBe(false)
  })
})
