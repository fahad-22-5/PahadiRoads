import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { DRIVE } from '../src/bike/drive.ts'
import { Bike } from '../src/bike/physics.ts'
import { Rider } from '../src/bike/Rider.ts'
import { BIKES, BIKE_IDS, type BikeId } from '../src/bike/spec.ts'
import type { Kit } from '../src/render/assets.ts'

/** Where the nodes of a model stand. The meshes are packed, and the pose does not need them. */
function origins(id: string): Kit {
  const b = readFileSync(new URL(`../public/models/${id}.glb`, import.meta.url))
  const g = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8')) as { nodes: { name: string; translation?: number[]; children?: number[] }[] }
  const kit: Kit = { geo: {}, origin: {} }
  const walk = (i: number, from: THREE.Vector3) => {
    const n = g.nodes[i]
    const at = from.clone().add(new THREE.Vector3(...(n.translation ?? [0, 0, 0])))
    kit.origin[n.name] = at
    for (const c of n.children ?? []) walk(c, at)
  }
  const inside = new Set(g.nodes.flatMap((n) => n.children ?? []))
  g.nodes.forEach((_, i) => inside.has(i) || walk(i, new THREE.Vector3()))
  return kit
}
const body = origins('rider')
for (const n of Object.keys(body.origin)) body.geo[n] = new THREE.BoxGeometry(0.01, 0.01, 0.01)

const seat = (id: BikeId) => {
  const kit = origins(id)
  const head = kit.origin.handlebar_fork
  const m = new THREE.MeshBasicMaterial()
  const rider = new Rider(body, kit, head, m, m)
  const b = new Bike(BIKES[id])
  let t = 1
  const { rake } = BIKES[id]
  /** Settles into the pose for these bars, then measures both arms in degrees. */
  const pose = (bars: number, change: Partial<Bike> = {}) => {
    Object.assign(b, change)
    b.barAngle = bars
    const at = new THREE.Matrix4().makeTranslation(head).multiply(new THREE.Matrix4().makeRotationX(-rake)).multiply(new THREE.Matrix4().makeRotationY(bars)).multiply(new THREE.Matrix4().makeRotationX(rake))
    for (let i = 0; i < 90; i++) rider.pose(b, (t += 1 / 60), at)
    const bone = rider.group.children.filter((o) => o instanceof THREE.Bone).map((o) => o.matrix)
    const axis = (i: number, k: number) => new THREE.Vector3().setFromMatrixColumn(bone[i], k).normalize()
    return [4, 13].map((o) => {
      const fore = axis(o + 1, 1)
      return {
        wrist: THREE.MathUtils.radToDeg(fore.angleTo(axis(o + 8, 2))),
        palm: THREE.MathUtils.radToDeg(axis(o + 2, 2).angleTo(axis(o + 8, 2))),
        elbow: 180 - THREE.MathUtils.radToDeg(fore.angleTo(axis(o, 1))),
        stretch: new THREE.Vector3().setFromMatrixColumn(bone[o], 1).length(),
      }
    })
  }
  return { rider, pose, b }
}

describe('how the rider sits', () => {
  it.each(BIKE_IDS)('holds the bars of %s with straight wrists and soft elbows, seen from outside and from within', (id) => {
    const { rider, pose } = seat(id)
    for (const how of ['all', 'eyes'] as const) {
      rider.show(how)
      for (const v of [0, 12, 25]) for (const throttle of [0, 1]) for (const bars of [-0.06, 0, 0.06]) {
        for (const a of pose(bars, { v, throttle })) {
          expect(a.wrist, `${how} wrist`).toBeLessThan(10)
          expect(a.palm, `${how} palm`).toBeLessThan(36)
          expect(a.elbow, `${how} elbow`).toBeGreaterThan(105)
          expect(a.elbow, `${how} elbow`).toBeLessThan(168)
          expect(a.stretch).toBeLessThan(1.02)
        }
      }
    }
  })
  it.each(BIKE_IDS)('can turn the bars of %s all the way without breaking a wrist', (id) => {
    const { rider, pose } = seat(id)
    for (const how of ['all', 'eyes'] as const) {
      rider.show(how)
      for (const bars of [-0.5, 0.5]) for (const a of pose(bars, { v: 0, throttle: 0 })) {
        expect(a.wrist, `${how} wrist`).toBeLessThan(10)
        expect(a.stretch).toBeLessThan(1.16)
      }
    }
  })
  it('works the clutch, brakes, throttle and gear lever of the Classic as far as the rider asks', () => {
    const { rider, pose, b } = seat('classic350')
    pose(0, { v: 10 })
    b.handOver(DRIVE.classic350)
    const box = b.box!
    pose(0, { v: 10, clutch: 0, braking: 0, rear: 0 })
    expect(rider.clutch).toBeLessThan(0.02)
    pose(0, { clutch: 0.5, braking: 0.3, rear: 1 })
    expect(rider.clutch).toBeCloseTo(0.5, 1)
    expect(rider.brake).toBeCloseTo(0.3, 1)
    expect(rider.press).toBeGreaterThan(0.15)
    for (const throttle of [0, 1]) for (const clutch of [0, 1]) for (const a of pose(0, { throttle, clutch, braking: 1 })) expect(a.wrist).toBeLessThan(10)
    /** The furthest the lever goes in the half second after a kick. */
    const kick = (by: 1 | -1, set: Partial<Bike>) => {
      Object.assign(b, set)
      box.change(by, b.v, 0.335)
      let far = 0
      const at = new THREE.Matrix4()
      for (let i = 0; i < 30; i++) {
        rider.pose(b, (clockwork += 1 / 60), at)
        if (Math.abs(rider.lever) > Math.abs(far)) far = rider.lever
      }
      return far
    }
    let clockwork = 100
    rider.pose(b, clockwork, new THREE.Matrix4())
    box.step(1 / 120, 0, 1, { v: 10, other: 0, push: 5, hold: 3 }, 0.335)
    expect(kick(1, {})).toBeGreaterThan(0.9)
    expect(kick(-1, {})).toBeLessThan(-0.9)
    // Refused, it stops half way.
    box.shifting = 0
    box.step(1 / 120, 0.8, 0, { v: 10, other: 0, push: 5, hold: 3 }, 0.335)
    const stuck = kick(1, {})
    expect(box.said).toBe('crunch')
    expect(Math.abs(stuck)).toBeLessThan(0.85)
  })
})
