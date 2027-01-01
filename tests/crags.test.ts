import * as THREE from 'three'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Kit } from '../src/render/assets.ts'
import { Crags } from '../src/world/Crags.ts'
import { newRoadPoint, World } from '../src/world/World.ts'

/** Boxes as large as the scanned rocks, read from the model file. */
const kit = (): Kit => {
  const b = readFileSync(new URL('../public/models/rocks.glb', import.meta.url))
  const g = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8'))
  const geo: Kit['geo'] = {}
  for (const n of g.nodes) {
    if (n.mesh === undefined) continue
    const { min, max } = g.accessors[g.meshes[n.mesh].primitives[0].attributes.POSITION]
    geo[n.name] = new THREE.BufferGeometry()
    geo[n.name].setAttribute('position', new THREE.BufferAttribute(new Float32Array([...min, ...max]), 3))
  }
  return { geo, origin: {} }
}

describe('cliffs beside the road', () => {
  it.each([[2024, 0], [77, 0], [5, 0], [31, 0], [2024, 1], [77, 2], [2024, 3], [77, 4], [5, 5]])('never lie across it on road %i from region %i', (seed, start) => {
    const w = new World(seed, undefined, start)
    w.ensure(8000, 0)
    const k = kit()
    const crags = new Crags(w, k)
    const p = newRoadPoint()
    const m = new THREE.Matrix4()
    const inside = new THREE.Vector3()
    const boxes = ['crag', 'ledge', 'slab'].map((n) => {
      k.geo[`${n}_LOD0`].computeBoundingBox()
      return k.geo[`${n}_LOD0`].boundingBox!
    })
    let cliffs = 0
    const hit: number[] = []
    for (let n = 1; n < 60; n++) {
      const { x, z, list } = crags.build(n)
      const back = boxes.flatMap((box, kind) => Array.from({ length: list[kind].length / 16 }, (_, i) => ({ box, to: m.clone().fromArray(list[kind], i * 16).invert() })))
      cliffs += back.length
      // The next bend of a hairpin can pass close by, so look along more than this stretch.
      for (let s = Math.max(0, (n - 4) * 128); s < (n + 5) * 128; s += 1.5) {
        w.at(s, p)
        for (const d of [-3.6, 0, 3.6]) {
          inside.set(p.x + Math.cos(p.th) * d - x, p.y + 1, p.z - Math.sin(p.th) * d - z)
          for (const { box, to } of back) if (box.containsPoint(inside.clone().applyMatrix4(to))) hit.push(Math.round(s))
        }
      }
    }
    expect(cliffs).toBeGreaterThan(start === 0 ? 200 : 60)
    expect([...new Set(hit)]).toEqual([])
  })
})
