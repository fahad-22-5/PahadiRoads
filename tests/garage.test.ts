import { PerspectiveCamera } from 'three'
import { describe, expect, it } from 'vitest'
import { BIKE_IDS, BIKES } from '../src/bike/spec.ts'
import { ADDON_IDS, ADDONS, balance, buy, look, mend, owns, PAINT_PRICE, repaint, toggle, type Item } from '../src/core/garage.ts'
import { Garage } from '../src/garage/Garage.ts'

const KM = 1000

describe('garage', () => {
  it('leaves the camera alone once it is closed', () => {
    // A controller closes it in the middle of a frame. The rest of that frame used to slide the handlebars to the left for good.
    const cam = new PerspectiveCamera(60, 1.8)
    const was = cam.projectionMatrix.clone()
    Garage.prototype.update.call({ inside: false } as unknown as Garage, 0.016, 1, cam, true)
    expect(cam.view?.enabled ?? false).toBe(false)
    expect(cam.projectionMatrix.equals(was)).toBe(true)
  })

  it('starts everyone on a Classic 350 in its first colour with nothing to spend', () => {
    const o = mend({})
    expect(o.bikes).toEqual(['classic350'])
    expect(o.current).toBe('classic350')
    expect(balance(o, 0)).toBe(0)
    expect(look(o, 'classic350').addons).toEqual([])
  })

  it('sells only what the distance ridden can pay for, once', () => {
    const o = mend({})
    const jawa: Item = { kind: 'bike', bike: 'jawa42' }
    const price = BIKES.jawa42.price
    expect(buy(o, jawa, price * KM - 60, 'classic350')).toBeNull()
    const after = buy(o, jawa, price * KM + 2500, 'classic350')!
    expect(owns(after, jawa)).toBe(true)
    expect(balance(after, price * KM + 2500)).toBe(2.5)
    expect(buy(after, jawa, 1e6, 'classic350')).toBeNull()
    // The old state is left alone.
    expect(o.bikes).toEqual(['classic350'])
  })

  it('never lets the balance shown exceed what can be spent', () => {
    const o = { ...mend({}), spent: 3 }
    expect(balance(o, 3099)).toBe(0)
    expect(balance(o, 3100)).toBe(0.1)
    expect(balance(o, 1000)).toBe(0)
  })

  it('puts new paint and add-ons straight on, and moves add-ons between bikes', () => {
    let o = buy(mend({}), { kind: 'paint', bike: 'classic350', paint: 2 }, 50 * KM, 'classic350')!
    expect(look(o, 'classic350').paint).toBe(BIKES.classic350.paints[2])
    o = buy(o, { kind: 'addon', addon: 'bags' }, 50 * KM, 'classic350')!
    o = buy(o, { kind: 'addon', addon: 'flags' }, 50 * KM, 'classic350')!
    expect(o.fit.classic350.addons).toEqual(['flags', 'bags'])
    expect(o.spent).toBe(PAINT_PRICE + ADDONS.bags.price + ADDONS.flags.price)
    o = toggle(o, 'classic350', 'bags')
    expect(o.fit.classic350.addons).toEqual(['flags'])
    o = buy(o, { kind: 'bike', bike: 'jawa42' }, 50 * KM, 'classic350')!
    expect(toggle(o, 'jawa42', 'bags').fit.jawa42.addons).toEqual(['bags'])
    expect(repaint(o, 'classic350', 0).fit.classic350.paint).toBe(0)
  })

  it('will not fit parts to a bike the rider does not own', () => {
    expect(buy(mend({}), { kind: 'addon', addon: 'box' }, 99 * KM, 'speed400')).toBeNull()
    expect(buy(mend({}), { kind: 'paint', bike: 'speed400', paint: 1 }, 99 * KM, 'speed400')).toBeNull()
  })

  it('shows things being tried on without owning them', () => {
    const o = mend({})
    expect(look(o, 'cb350', { kind: 'paint', bike: 'cb350', paint: 3 }).paint).toBe(BIKES.cb350.paints[3])
    expect(look(o, 'classic350', { kind: 'addon', addon: 'box' }).addons).toEqual(['box'])
    expect(o.fit.classic350.addons).toEqual([])
  })

  it('survives a round trip through storage, and mends damaged saves', () => {
    let o = mend({})
    for (const bike of BIKE_IDS) if (bike !== 'classic350') o = buy(o, { kind: 'bike', bike }, 500 * KM, 'classic350')!
    for (const addon of ADDON_IDS) o = buy(o, { kind: 'addon', addon }, 500 * KM, 'speed400')!
    o = { ...buy(o, { kind: 'paint', bike: 'speed400', paint: 3 }, 500 * KM, 'speed400')!, current: 'speed400' }
    expect(mend(JSON.parse(JSON.stringify(o)))).toEqual(o)

    for (const bad of [null, 4, 'x', [], { bikes: 'jawa42', current: 'speed400', spent: 'lots' }, { fit: { classic350: { paint: 99, addons: ['wings', 'box'] } }, paints: { classic350: [7] } }]) {
      const m = mend(bad)
      expect(m.current).toBe('classic350')
      expect(m.bikes).toEqual(['classic350'])
      expect(m.spent).toBe(0)
      expect(m.fit.classic350).toEqual({ paint: 0, addons: [] })
    }
  })

  it('gives every bike four colours', () => {
    for (const id of BIKE_IDS) {
      expect(BIKES[id].paints).toHaveLength(4)
      expect(new Set(BIKES[id].paints.map((p) => p.name)).size).toBe(4)
    }
  })
})
