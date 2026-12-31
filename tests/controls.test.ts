import { beforeAll, describe, expect, it, vi } from 'vitest'
import { CameraRig } from '../src/bike/CameraRig.ts'
import { Bike } from '../src/bike/physics.ts'
import { BIKES } from '../src/bike/spec.ts'
import { Ahead, wayLeft } from '../src/core/ahead.ts'
import { Governor } from '../src/core/governor.ts'
import { makeOf, padName, stick, steerOf } from '../src/core/pad.ts'
import { nearest, type Box } from '../src/core/panels.ts'
import { steerFromTilt } from '../src/core/tilt.ts'
import { covered } from '../src/life/hull.ts'
import { Traffic } from '../src/life/traffic.ts'
import { SPAN } from '../src/world/regions.ts'
import { World } from '../src/world/World.ts'

const memory = new Map<string, string>()
beforeAll(() => vi.stubGlobal('localStorage', { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, v), removeItem: (k: string) => void memory.delete(k) }))

describe('the way to the next region', () => {
  it('finds the border by road, counts down to it, and then names the one after', () => {
    const world = new World(7)
    world.ensure(3600, 0)
    const ahead = new Ahead()
    let slowest = 0
    const look = (s: number) => {
      const p = world.at(s, { x: 0, y: 0, z: 0, th: 0, k: 0, grade: 0, bank: 0 })
      const t = performance.now()
      ahead.update(world, { s, z: p.z })
      slowest = Math.max(slowest, performance.now() - t)
      return p.z
    }
    // Ten looks a second: found within a few seconds of setting off.
    let n = 0
    while (Number.isNaN(ahead.left) && n < 80) look(100 + n++ * 1.5)
    expect(n).toBeLessThan(30)
    const border = 100 + (n - 1) * 1.5 + ahead.left
    expect(border).toBeGreaterThan(SPAN)
    expect(border).toBeLessThan(SPAN * 1.8)
    expect(ahead.next!.id).toBe(world.journey.region(1).id)
    // Ride there. The road laid later must agree with the scout.
    let before = ahead.left
    let s = 200
    for (; s < border - 5; s += 40) {
      world.ensure(s + 3600, s - 700)
      const z = look(s)
      expect(z).toBeLessThan(SPAN)
      expect(ahead.left).toBeLessThan(before)
      expect(Math.abs(s + ahead.left - border)).toBeLessThan(2.5)
      before = ahead.left
    }
    world.ensure(border + 3700, border - 700)
    expect(look(border + 4)).toBeGreaterThanOrEqual(SPAN)
    expect(ahead.next!.id).toBe(world.journey.region(2).id)
    for (let i = 0; i < 25 && Number.isNaN(ahead.left); i++) look(border + 4)
    expect(ahead.left).toBeGreaterThan(SPAN * 0.9)
    expect(slowest).toBeLessThan(60)
  })
  it('reads in kilometres, then metres', () => {
    expect(wayLeft(6420)).toEqual(['6.4', 'km'])
    expect(wayLeft(999)).toEqual(['1.0', 'km'])
    expect(wayLeft(618)).toEqual(['600', 'm'])
    expect(wayLeft(3)).toEqual(['50', 'm'])
  })
})

describe('a controller', () => {
  it('is still in the middle, full at the edge and gentle in between', () => {
    expect(steerOf(0.1)).toBe(0)
    expect(steerOf(-1)).toBe(1)
    expect(steerOf(1)).toBe(-1)
    expect(Math.abs(steerOf(0.5))).toBeLessThan(0.4)
    expect(stick(0.05, -0.08)).toEqual([0, 0])
    const [x, y] = stick(0.7, 0.7)
    expect(Math.hypot(x, y)).toBeCloseTo(1, 1)
  })
  it('is called by the names printed on it', () => {
    expect(padName(makeOf('DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)'), 'a')).toBe('✕')
    expect(padName(makeOf('Xbox 360 Controller (XInput STANDARD GAMEPAD)'), 'rt')).toBe('RT')
    expect(padName(makeOf('Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)'), 'a')).toBe('B')
  })
  it('moves to the button that lies that way', () => {
    const box = (left: number, top: number, w = 100, h = 40): Box => ({ left, top, right: left + w, bottom: top + h })
    // A row of three above one wide button.
    const all = [box(0, 0), box(110, 0), box(220, 0), box(0, 100, 320)]
    const go = (from: number, dx: number, dy: number) => {
      const rest = all.filter((_, i) => i !== from)
      const i = nearest(all[from], rest, dx, dy)
      return i < 0 ? -1 : all.indexOf(rest[i])
    }
    expect(go(0, 1, 0)).toBe(1)
    expect(go(1, 1, 0)).toBe(2)
    expect(go(2, 1, 0)).toBe(-1)
    expect(go(2, 0, 1)).toBe(3)
    expect(go(3, 0, -1)).toBe(1)
    expect(go(0, 0, -1)).toBe(-1)
  })
})

describe('tilting a phone', () => {
  it('steers the same way however the phone is held', () => {
    // Upright, leant to the right: right is minus.
    expect(steerFromTilt(60, 15, 0)).toBeLessThan(-0.1)
    expect(steerFromTilt(60, -15, 0)).toBeGreaterThan(0.1)
    expect(steerFromTilt(60, 0, 0)).toBe(0)
    // On its side, turned to the left: the phone's top now points left, so dropping the right end lifts the top.
    expect(steerFromTilt(15, -50, 90)).toBeLessThan(-0.1)
    expect(steerFromTilt(-15, -50, 90)).toBeGreaterThan(0.1)
    // On its other side everything is the other way round.
    expect(steerFromTilt(15, 50, 270)).toBeGreaterThan(0.1)
    expect(steerFromTilt(-60, 50, 270)).toBe(-1)
  })
})

describe('looking around', () => {
  const cam = () => ({ position: { x: 0, y: 0, z: 0, set() {} }, up: { copy() {} }, lookAt() {}, updateProjectionMatrix() {}, aspect: 1.6, fov: 60 }) as never
  it('turns only the camera, right round the bike, and stays above the ground', () => {
    const world = new World(3)
    world.ensure(2000, 0)
    const b = new Bike(BIKES.classic350)
    b.place(world, 400, 15)
    const rig = new CameraRig()
    const view = cam()
    for (const yaw of [0, 1.2, -1.2, Math.PI]) {
      const eyes = { yaw, pitch: 0, away: yaw !== 0 }
      const before = [b.x, b.z, b.yaw, b.k]
      for (let i = 0; i < 90; i++) rig.update(1 / 60, view, b, world, 'chase', 0, 0, i / 60, null, eyes)
      expect([b.x, b.z, b.yaw, b.k]).toEqual(before)
      // The camera stands opposite to where it looks.
      const from = Math.atan2(b.x - rig.x, b.z - rig.z)
      const off = Math.atan2(Math.sin(from - b.yaw - yaw), Math.cos(from - b.yaw - yaw))
      expect(Math.abs(off)).toBeLessThan(0.35)
      expect(rig.y).toBeGreaterThan(world.height(rig.x, rig.z) + 0.4)
    }
  })
  it('never looks out from inside a bus', () => {
    const world = new World(3)
    world.ensure(2000, 0)
    const traffic = new Traffic(world)
    const bus = traffic.add('bus', 1, 400)
    const b = new Bike(BIKES.classic350)
    b.place(world, 407, 0)
    b.d = bus.d
    const rig = new CameraRig()
    rig.covered = (x, z, near) => covered(world, traffic.cars, b.s, x, z, near)
    for (let i = 0; i < 60; i++) rig.update(1 / 60, cam(), b, world, 'chase', 0, 0, i / 60, null, { yaw: 0, pitch: 0, away: false })
    expect(rig.covered(rig.x, rig.z, 0)).toBe(false)
  })
})

describe('keeping it smooth', () => {
  it('softens first, then drops a tier, and sharpens again when there is time', () => {
    const g = new Governor()
    let dropped = 0
    for (let i = 0; i < 40 && !dropped; i++) if (g.step(38, 'high')) dropped = i
    expect(dropped).toBeGreaterThan(8)
    expect(g.scale).toBe(1)
    // A short stutter changes nothing.
    const h = new Governor()
    for (const fps of [60, 40, 41, 60, 60]) h.step(fps, 'high')
    expect(h.scale).toBe(1)
    for (let i = 0; i < 4; i++) h.step(44, 'high')
    expect(h.scale).toBeLessThan(0.9)
    const soft = h.scale
    for (let i = 0; i < 200; i++) h.step(60, 'high')
    expect(h.scale).toBeGreaterThanOrEqual(soft)
    // Full sharpness is what went wrong, so it is not tried again.
    expect(h.scale).toBeLessThan(1)
  })
  it('gives the pixels back when they were never the trouble', () => {
    const g = new Governor()
    for (let i = 0; i < 60; i++) expect(g.step(30, 'low')).toBe(false)
    expect(g.scale).toBe(1)
  })
})
