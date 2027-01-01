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
        float face = 1. - smoothstep(.30, .62, vUpN);
        float along = (at.x + at.y)*.75, up = vCut.x;
        float close = 1. - smoothstep(25., 90., distance(cameraPosition, vHazeP));
        // Each fall of the winter is a faint seam that sags and pinches out along the wall.
        float lie = up*1.7 + (tn(vec2(along*.0625, 3.)) - .5)*1.2 + (tn(vec2(along*.5, up*.5)) - .5)*.35;
        float seam = smoothstep(.36, .50, abs(fract(lie) - .5))*smoothstep(.25, .6, tn(vec2(along*.25, floor(lie)*3.7)));
        // Bitten by the blade, then thawed and frozen again: hollows and lumps of every size.
        float lumps = tn(vec2(along*1.1, up*1.3))*.5 + tn(vec2(along*3.1, up*3.4) + 5.)*.3 + tn(vec2(along*8.3, up*8.9) + 9.)*.2;
        float grain = mix(.5, tn(vec2(along*31., up*33. + at.x*17.)), close);
        vec3 clean = vec3(.61,.655,.72), old = vec3(.40,.435,.49), dirt = vec3(.200,.172,.138);
        vec3 c = mix(old, clean, smoothstep(.30, .62, lumps));
        c = mix(c, old*.86, seam*.5);
        c = mix(clean, c, face);
        // Slush and grit thrown up by passing trucks, thickest at the foot and gone by a man's height.
        float spat = smoothstep(1.25, -.15, up + (lumps - .5)*1.5 + (grain - .5)*.5);
        c = mix(c, dirt*(.7 + .6*grain), face*spat*.66);
        c = mix(c, dirt*1.25, face*close*smoothstep(.80, .92, tn(vec2(along*13., up*14.)))*smoothstep(2.6, .4, up)*.6);
        diffuseColor.rgb = c*(.94 + .12*grain);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          vec2 q = vec2((vHazeP.x + uOrigin.x + vHazeP.z + uOrigin.y)*.75, vCut.x);
          #define BITE(o) (tn((q + o)*vec2(1.1, 1.3))*.62 + tn((q + o)*vec2(3.1, 3.4) + 5.)*.26 + tn((q + o)*vec2(8.3, 8.9) + 9.)*.10)
          float a = BITE(vec2(0.)), b = BITE(vec2(0., .09)), e = BITE(vec2(.09, 0.));
          normal = normalize(normal + mat3(viewMatrix)*vec3((a - e)*2.2, (a - b)*2.6, (a - e)*2.2)*face);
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
