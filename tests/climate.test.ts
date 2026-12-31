import { describe, expect, it } from 'vitest'
import { Climate, clockText, moonAt, pace, sunAt, type WeatherKind } from '../src/core/climate.ts'
import { REGIONS } from '../src/world/regions.ts'

const KASOL = REGIONS.kasol

const settle = (c: Climate, kind: WeatherKind, seconds: number) => {
  for (let t = 0; t < seconds; t += 0.1) c.update(0.1, kind, false)
}

describe('climate', () => {
  it('has the sun up by day, down by night, and the moon out in between', () => {
    expect(sunAt(12)[1]).toBeGreaterThan(0.8)
    expect(sunAt(0)[1]).toBeLessThan(-0.8)
    expect(sunAt(8)[0]).toBeGreaterThan(0)
    expect(sunAt(16)[0]).toBeLessThan(0)
    for (let h = 19.2; h < 29; h += 0.25) expect(moonAt(h % 24)[1], `moon at ${h % 24}`).toBeGreaterThan(0.2)
  })

  it('passes a full day in 25 to 60 minutes, without jumping', () => {
    const c = new Climate(1, KASOL.weather, 0)
    let t = 0
    let turned = 0
    let widest = 0
    while (turned < 24 && t < 9000) {
      const before = c.hour
      c.update(0.1, 'clear', true)
      const step = (c.hour - before + 24) % 24
      widest = Math.max(widest, step)
      turned += step
      t += 0.1
    }
    expect(widest).toBeLessThan(0.01)
    console.log(`DAY ${(t / 60).toFixed(0)} minutes`)
    expect(t / 60).toBeGreaterThan(25)
    expect(t / 60).toBeLessThan(60)
    for (let h = 0; h < 24; h += 0.1) expect(pace(h)).toBeGreaterThan(0)
  })

  it('stands still when time is stopped', () => {
    const c = new Climate(1, KASOL.weather, 17)
    settle(c, 'clear', 60)
    expect(c.hour).toBe(17)
  })

  it('brings every kind of weather in proportion, and always a wet road after rain', () => {
    const c = new Climate(5, KASOL.weather, 12)
    const spent: Record<string, number> = {}
    let last = c.kind
    let low = 1
    let high = 0
    for (let t = 0; t < 3600 * 40; t += 0.5) {
      c.update(0.5, 'auto', true)
      spent[c.kind] = (spent[c.kind] ?? 0) + 0.5
      if (last === 'rain' && c.kind !== 'rain') expect(c.kind).toBe('wet')
      last = c.kind
      for (const k of ['cover', 'mist', 'rain', 'snow', 'wet', 'lying', 'wind'] as const) {
        low = Math.min(low, c[k])
        high = Math.max(high, c[k])
      }
    }
    expect(low).toBeGreaterThanOrEqual(0)
    expect(high).toBeLessThanOrEqual(1)
    console.log('WEATHER', Object.entries(spent).map(([k, v]) => `${k} ${((v / 1440)).toFixed(0)}%`).join(', '))
    for (const k of ['clear', 'mist', 'rain', 'snow', 'wet']) expect(spent[k]).toBeGreaterThan(2000)
    expect(spent.clear).toBeGreaterThan(Math.max(spent.mist, spent.rain, spent.snow))
  })

  it('opens clear, so the first minutes show the valley', () => {
    for (let seed = 0; seed < 20; seed++) {
      const c = new Climate(seed, KASOL.weather)
      for (let t = 0; t < 180; t += 0.5) c.update(0.5, 'auto', true)
      expect(c.kind).toBe('clear')
    }
  })

  it('leaves the road wet for minutes after rain, then dries it', () => {
    const c = new Climate(1, KASOL.weather, 12)
    settle(c, 'rain', 60)
    expect(c.wet).toBeGreaterThan(0.85)
    settle(c, 'clear', 60)
    expect(c.rain).toBeLessThan(0.05)
    expect(c.wet).toBeGreaterThan(0.4)
    settle(c, 'clear', 400)
    expect(c.wet).toBeLessThan(0.05)
  })

  it('previews a pick in the settings within two seconds', () => {
    const c = new Climate(1, KASOL.weather, 12)
    for (let t = 0; t < 2; t += 0.1) c.update(0.1, 'snow', true, true)
    expect(c.lying).toBeGreaterThan(0.85)
    expect(c.hour).toBe(12)
  })

  it('wants the headlight at night and in rain, not in sunshine', () => {
    expect(new Climate(1, KASOL.weather, 12).dim).toBe(false)
    expect(new Climate(1, KASOL.weather, 22).dim).toBe(true)
    const c = new Climate(1, KASOL.weather, 12)
    settle(c, 'rain', 60)
    expect(c.dim).toBe(true)
  })

  it('tells the time', () => {
    expect([0, 6.5, 12, 16.76, 23.99].map(clockText)).toEqual(['12:00 am', '6:30 am', '12:00 pm', '4:45 pm', '11:55 pm'])
  })
})
