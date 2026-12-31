import * as THREE from 'three'
import { hazy } from './atmosphere.ts'

const PIECES = 160
/** Seconds before a mark has faded into the road. */
const LASTS = 40

/** The dark line a locked or spinning back tyre leaves on the tarmac, as a ribbon laid down piece by piece. */
export class Marks {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.Material>
  private at = new THREE.BufferAttribute(new Float32Array(PIECES * 4 * 3), 3)
  private ink = new THREE.BufferAttribute(new Float32Array(PIECES * 4 * 2), 2)
  private base = { x: 0, z: 0 }
  private last: { x: number; y: number; z: number; nx: number; nz: number; ink: number } | null = null
  private next = 0
  private newest = -99
  /** Drawn with nothing in it for the first few frames, so that its shader is ready before it is needed. */
  private warm = 8

  constructor() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', this.at)
    g.setAttribute('ink', this.ink)
    const up = new Float32Array(PIECES * 12)
    const index: number[] = []
    for (let i = 0; i < PIECES; i++) {
      for (let v = 0; v < 4; v++) up[i * 12 + v * 3 + 1] = 1
      index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2)
    }
    g.setAttribute('normal', new THREE.BufferAttribute(up, 3))
    g.setIndex(index)
    const m = hazy(new THREE.MeshLambertMaterial({ color: 0x060607, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -10, polygonOffsetUnits: -30 }), 'marks', (s) => {
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 ink; uniform float uTime; varying float vInk;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>\nvInk = ink.x*clamp(1. - (uTime - ink.y)/${LASTS}., 0., 1.);`)
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vInk;')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a = vInk;')
    })
    this.mesh = new THREE.Mesh(g, m)
    this.mesh.frustumCulled = false
    this.mesh.visible = false
    this.mesh.renderOrder = 3
  }

  /** `at` is where the back tyre touches, in the world; `ink` how hard it is dragging, 0-1. */
  update(t: number, at: { x: number; y: number; z: number }, ox: number, oz: number, ink: number) {
    if (ink > 0.06) {
      if (t - this.newest > LASTS) this.base = { x: at.x, z: at.z }
      const { last } = this
      const dx = last ? at.x - last.x : 0
      const dz = last ? at.z - last.z : 0
      const far = Math.hypot(dx, dz)
      if (!last || far > 3) this.last = { ...at, nx: 0, nz: 0, ink: 0 }
      else if (far > 0.14) {
        const nx = (dz / far) * 0.065
        const nz = (-dx / far) * 0.065
        // The first piece has no direction until the second point is known.
        if (!last.nx && !last.nz) { last.nx = nx; last.nz = nz }
        const n = this.next * 4
        this.next = (this.next + 1) % PIECES
        const put = (i: number, p: { x: number; y: number; z: number }, ex: number, ez: number, k: number) => {
          this.at.setXYZ(n + i, p.x + ex - this.base.x, p.y + 0.02, p.z + ez - this.base.z)
          this.ink.setXY(n + i, k * 0.8, t)
        }
        put(0, last, last.nx, last.nz, last.ink)
        put(1, last, -last.nx, -last.nz, last.ink)
        put(2, at, nx, nz, ink)
        put(3, at, -nx, -nz, ink)
        this.at.needsUpdate = this.ink.needsUpdate = true
        this.last = { ...at, nx, nz, ink }
        this.newest = t
      }
    } else this.last = null
    this.mesh.visible = this.warm-- > 0 || t - this.newest < LASTS
    this.mesh.position.set(this.base.x - ox, 0, this.base.z - oz)
  }

  dispose() {
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}
