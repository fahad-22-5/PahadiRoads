import * as THREE from 'three'
import { hazy } from '../render/atmosphere.ts'
import { noise2, smoothstep } from './noise.ts'
import { newRoadPoint, STEP, type World } from './World.ts'

const AHEAD = 900
const BEHIND = 120
const ROWS = (AHEAD + BEHIND) / STEP + 1
/** From the road outwards. */
const COLS = 7

/** Ploughed snow: a cut face showing every fall of the winter as a grey line, and a crust on top. */
const snowMaterial = () =>
  hazy(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), 'snow-wall', (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 cut; varying vec2 vCut;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCut = cut;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vCut;')
      .replace('#include <color_fragment>', `
        vec2 at = vHazeP.xz + uOrigin;
        float face = 1. - smoothstep(.35, .75, vUpN);
        float along = at.x + at.y;
        // Layers sag and pinch out along the wall.
        float lie = vCut.x*3.1 + (tn(vec2(along*.0625, 3.)) - .5)*1.6;
        float seam = tn(vec2(along*.125, lie*2.))*.55 + tn(vec2(along*.5, lie*6.))*.45;
        float grit = tn(vec2(along*2., vCut.x*7.))*.5 + tn(at*8. + vCut.x*13.)*.5;
        vec3 clean = vec3(.53,.57,.63), old = vec3(.27,.29,.325), dirt = vec3(.185,.16,.135);
        vec3 c = mix(clean, old, face*smoothstep(.44, .60, seam)*.85);
        // Slush and grit thrown up by passing trucks.
        c = mix(c, dirt, face*smoothstep(1.1, -.1, vCut.x + (grit - .5)*1.3)*.72);
        c *= .90 + .18*grit;
        c = mix(c, clean*(.93 + .1*tn(at*.5)), 1. - face);
        diffuseColor.rgb = c;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          // The blade leaves grooves, and bits fall out.
          vec2 q = vec2(vHazeP.x + uOrigin.x + vHazeP.z + uOrigin.y, vCut.x);
          float a = tn(q*vec2(1., 5.)) + .5*tn(q*vec2(4., 11.));
          float b = tn(q*vec2(1., 5.) + vec2(0., .4)) + .5*tn(q*vec2(4., 11.) + vec2(0., .8));
          float e = tn(q*vec2(1., 5.) + vec2(.4, 0.)) + .5*tn(q*vec2(4., 11.) + vec2(.8, 0.));
          normal = normalize(normal + mat3(viewMatrix)*vec3((a - e)*.35, (a - b)*.55, (a - e)*.35)*face);
        }`)
  })

/** Walls of ploughed snow where the pass has only just been opened. */
export class SnowWalls {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.Material>
  private pos: THREE.BufferAttribute
  private cut: THREE.BufferAttribute
  private p = newRoadPoint()
  private from = NaN
  private ox = 0
  private oz = 0

  constructor(private world: World) {
    const g = new THREE.BufferGeometry()
    const n = ROWS * COLS * 2
    this.pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3)
    this.cut = new THREE.BufferAttribute(new Float32Array(n * 2), 2)
    g.setAttribute('position', this.pos)
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3))
    g.setAttribute('cut', this.cut)
    g.setIndex(new THREE.BufferAttribute(new Uint32Array((ROWS - 1) * (COLS - 1) * 12), 1))
    this.mesh = new THREE.Mesh(g, snowMaterial())
    this.mesh.frustumCulled = false
    this.mesh.receiveShadow = true
    this.mesh.castShadow = true
    this.mesh.visible = false
  }

  /** Height of the snow bank at s on one side, in metres. */
  private tall(s: number, z: number, side: number, drop: number) {
    const depth = this.world.drifts(z)
    if (depth < 0.02) return 0
    const n = noise2(s / 46, side * 3 + 7, this.world.seed + 104) + 0.35 * noise2(s / 9, side * 3 + 7, this.world.seed + 105)
    const h = (3.3 + 1.9 * n) * smoothstep(0, 1, depth)
    // The plough pushes most of it against the hill; the open side keeps a low bank.
    return h * (1 - 0.62 * smoothstep(1, 5, drop))
  }

  update(s: number, ox: number, oz: number) {
    const from = Math.max(this.world.firstS + STEP, Math.floor((s - BEHIND) / 64) * 64)
    if (from !== this.from) {
      this.from = from
      this.build(from)
    }
    this.mesh.position.set(this.ox - ox, 0, this.oz - oz)
  }

  private build(from: number) {
    const { world: w, p } = this
    const g = this.mesh.geometry
    const pos = this.pos.array as Float32Array
    const cut = this.cut.array as Float32Array
    const idx = g.index!.array as Uint32Array
    let any = false
    let i = 0
    w.at(from + AHEAD / 2, p)
    this.ox = Math.round(p.x)
    this.oz = Math.round(p.z)
    for (let sideN = 0; sideN < 2; sideN++) {
      const side = sideN ? 1 : -1
      let before = false
      for (let r = 0; r < ROWS; r++) {
        const s = from + r * STEP
        w.at(s, p)
        const lx = Math.cos(p.th) * side
        const lz = -Math.sin(p.th) * side
        const on = w.drifts(p.z) > 0.02
        const v0 = (sideN * ROWS + r) * COLS
        let h = 0
        let g9 = 0
        let g14 = 0
        if (on) {
          any = true
          g9 = w.height(p.x + lx * 9.5, p.z + lz * 9.5)
          g14 = w.height(p.x + lx * 13.5, p.z + lz * 13.5)
          h = this.tall(s, p.z, side, p.y - g14)
          // Gaps for buildings, fords and other loops of the road.
          if (w.lastPad < 10 || w.wading(s) > 0 || w.lastDist < 11) h = 0
          h *= 1 - smoothstep(0.5, 1, w.wading(s + 6) + w.wading(s - 6))
        }
        const lean = 0.12 * noise2(s / 5, side * 5, w.seed + 106)
        const base = p.y - p.bank * side * 5.2 - 0.22
        const row: [number, number][] = [
          [5.2, base], [5.42 + lean, base + h * 0.4], [5.5 + lean, base + h * 0.78], [5.72 + lean, base + h],
          [6.9, base + h * 1.07], // Against a cliff the bank stops where the rock begins, rather than climbing it.
          [9.5, Math.min(Math.max(g9 + 0.35 * Math.min(1, h), h > 0 ? base + h * 0.72 : -1e9), base + h * 1.3 + 0.3)], [13.5, Math.min(g14 - 0.4, base + h * 1.35 + 0.3)],
        ]
        row.forEach(([d, y], c) => {
          const e = (v0 + c) * 3
          pos[e] = p.x + lx * d - this.ox
          pos[e + 1] = h > 0.05 ? y : Math.min(y, base - 1.2)
          pos[e + 2] = p.z + lz * d - this.oz
          cut[(v0 + c) * 2] = pos[e + 1] - base
          cut[(v0 + c) * 2 + 1] = h
        })
        if (r > 0 && on && before) {
          for (let c = 0; c < COLS - 1; c++) {
            const a = v0 - COLS + c
            if (side > 0) idx.set([a, a + COLS, a + 1, a + 1, a + COLS, a + COLS + 1], i)
            else idx.set([a, a + 1, a + COLS, a + 1, a + COLS + 1, a + COLS], i)
            i += 6
          }
        }
        before = on
      }
    }
    this.mesh.visible = any
    g.setDrawRange(0, i)
    if (!any) return
    this.pos.needsUpdate = this.cut.needsUpdate = g.index!.needsUpdate = true
    idx.fill(0, i)
    g.computeVertexNormals()
  }

  dispose() {
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}
