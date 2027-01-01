import * as THREE from 'three'
import { hazy } from '../render/atmosphere.ts'
import { shopName } from './words.ts'
import type { World } from './World.ts'

/** One lettered face, standing in the world. */
export interface Face {
  /** What it says. Two faces with the same words share a picture. */
  words: ['sign', string, string] | ['hairpin', number, boolean] | ['mile', string, string, number] | ['shop', string, boolean]
  x: number
  y: number
  z: number
  yaw: number
  w: number
  h: number
}

const ROOM = 40
const LAYERS = 22
const REACH = 520
/** How much of its picture each kind fills, across and down. */
const PART: Record<Face['words'][0], [number, number]> = { sign: [1, 0.99], hairpin: [0.5, 1], mile: [0.33, 1], shop: [1, 0.34] }

const HEAD = "'Yatra One', serif"
const BODY = "600 PX Mukta, system-ui, sans-serif"

/** Runs from the top, grime along the foot, and flakes gone to bare metal. */
function grime(seed: number, W: number, H: number) {
  const cv = document.createElement('canvas')
  cv.width = W
  cv.height = H
  const c = cv.getContext('2d', { willReadFrequently: true })!
  let a = (seed * 7919 + 17) >>> 0
  const rnd = () => ((a = (Math.imul(a, 1664525) + 1013904223) >>> 0) / 4294967296)
  for (let i = 0; i < 46; i++) {
    c.fillStyle = `rgba(${rnd() < 0.5 ? '60,48,36' : '214,204,184'},${0.03 + 0.07 * rnd()})`
    c.fillRect(rnd() * W, 0, 1 + rnd() * 5, H * (0.2 + 0.8 * rnd()))
  }
  for (let i = 0; i < 26; i++) {
    const x = rnd() * W, y = rnd() * H, r = 20 + 70 * rnd()
    const g = c.createRadialGradient(x, y, 0, x, y, r)
    const ink = rnd() < 0.6 ? '92,74,54' : '224,216,200'
    g.addColorStop(0, `rgba(${ink},${0.05 + 0.12 * rnd()})`)
    g.addColorStop(1, `rgba(${ink},0)`)
    c.fillStyle = g
    c.fillRect(x - r, y - r, r * 2, r * 2)
  }
  for (let i = 0; i < 60; i++) {
    c.fillStyle = `rgba(${rnd() < 0.7 ? '104,84,64' : '170,164,150'},${0.25 + 0.5 * rnd()})`
    c.beginPath()
    c.ellipse(rnd() * W, rnd() * H, 0.8 + 4 * rnd() * rnd(), 0.6 + 2 * rnd() * rnd(), rnd() * 3, 0, 6.3)
    c.fill()
  }
  return cv
}

/** Every painted board in sight, in one draw. Each is lettered on a canvas the first time it comes near. */
export class Boards {
  readonly mesh: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.Material>
  private tex: THREE.DataArrayTexture
  private pen: CanvasRenderingContext2D
  private grime: HTMLCanvasElement[]
  /** Which words are on which layer, and when they were last wanted. */
  private on = new Map<string, { layer: number; at: number }>()
  private clock = 0
  private rect: THREE.InstancedBufferAttribute
  private ready = false
  private W: number
  private H: number
  /** Set when the letters change shape, so that everything is painted again. */
  stale = true

  constructor(private world: World, small: boolean, aniso: number) {
    this.W = small ? 256 : 512
    this.H = this.W / 2
    this.tex = new THREE.DataArrayTexture(new Uint8Array(this.W * this.H * 4 * LAYERS), this.W, this.H, LAYERS)
    this.tex.format = THREE.RGBAFormat
    this.tex.colorSpace = THREE.SRGBColorSpace
    this.tex.minFilter = THREE.LinearMipmapLinearFilter
    this.tex.magFilter = THREE.LinearFilter
    this.tex.generateMipmaps = true
    this.tex.anisotropy = aniso
    this.tex.needsUpdate = true
    const cv = document.createElement('canvas')
    cv.width = this.W
    cv.height = this.H
    this.pen = cv.getContext('2d', { willReadFrequently: true })!
    this.grime = [grime(1, this.W, this.H), grime(2, this.W, this.H), grime(3, this.W, this.H)]
    const g = new THREE.PlaneGeometry(1, 1)
    this.rect = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 3), 3)
    this.rect.setUsage(THREE.DynamicDrawUsage)
    g.setAttribute('rect', this.rect)
    const m = hazy(new THREE.MeshLambertMaterial({ polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }), 'board', (s) => {
      s.uniforms.uBoards = { value: this.tex }
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec3 rect; varying vec3 vFace;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFace = vec3(uv.x*rect.x, 1. - (1. - uv.y)*rect.y, rect.z);')
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vFace; uniform highp sampler2DArray uBoards;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec4 paint = texture(uBoards, vFace);
          if (paint.a < .5) discard;
          // Sun and rain have been at it.
          float worn = tn(vFace.xy*vec2(26., 13.) + vFace.z*7.)*.6 + tn(vFace.xy*vec2(90., 50.) + vFace.z*3.)*.4;
          diffuseColor.rgb = paint.rgb/paint.a*(.80 + .24*worn);`)
    })
    this.mesh = new THREE.InstancedMesh(g, m, ROOM)
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.mesh.frustumCulled = false
    this.mesh.count = 0
    this.mesh.receiveShadow = true
    void Promise.all([document.fonts.load(`40px ${HEAD}`), document.fonts.load(BODY.replace('PX', '40px'))]).finally(() => {
      this.ready = this.stale = true
    })
  }

  /** Fits a line into a width, shrinking it if it must. */
  private write(text: string, x: number, y: number, size: number, width: number, font: string) {
    const { pen: c } = this
    let px = size
    const set = () => (c.font = font === HEAD ? `${px}px ${HEAD}` : font.replace('PX', `${px}px`))
    set()
    const w = c.measureText(text).width
    if (w > width) {
      px *= width / w
      set()
    }
    c.fillText(text, x, y)
  }

  private paint(f: Face, layer: number) {
    const { pen: c, W, H, tex } = this
    const k = W / 512
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.clearRect(0, 0, W, H)
    c.setTransform(k, 0, 0, k, 0, 0)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    const w = f.words
    if (w[0] === 'sign') {
      c.fillStyle = '#e9b21f'
      c.fillRect(0, 0, 512, 256)
      c.strokeStyle = '#1d1a17'
      c.lineWidth = 9
      c.strokeRect(13, 13, 486, 228)
      c.fillStyle = '#1d1a17'
      this.write(w[1], 256, 88, 66, 446, BODY)
      this.write(w[2], 256, 170, 66, 446, BODY)
    } else if (w[0] === 'hairpin') {
      c.fillStyle = '#f4efe2'
      c.fillRect(0, 0, 256, 256)
      c.strokeStyle = '#b3261c'
      c.lineWidth = 16
      c.strokeRect(12, 12, 232, 232)
      c.save()
      if (!w[2]) {
        c.translate(256, 0)
        c.scale(-1, 1)
      }
      // The road doubling back on itself.
      c.strokeStyle = '#1d1a17'
      c.lineWidth = 20
      c.beginPath()
      c.moveTo(164, 156)
      c.lineTo(164, 82)
      c.arc(126, 82, 38, 0, Math.PI, true)
      c.lineTo(88, 118)
      c.stroke()
      c.fillStyle = '#1d1a17'
      c.beginPath()
      c.moveTo(56, 114)
      c.lineTo(120, 114)
      c.lineTo(88, 154)
      c.fill()
      c.restore()
      c.fillStyle = '#b3261c'
      this.write(`BEND ${w[1]}`, 128, 202, 50, 200, BODY)
    } else if (w[0] === 'mile') {
      // A round-shouldered stone, yellow above and white below.
      const wide = 169
      c.beginPath()
      c.moveTo(0, 256)
      c.lineTo(0, wide / 2)
      c.arc(wide / 2, wide / 2, wide / 2, Math.PI, 0)
      c.lineTo(wide, 256)
      c.closePath()
      c.save()
      c.clip()
      c.fillStyle = '#f3eee0'
      c.fillRect(0, 0, wide, 256)
      c.fillStyle = '#e9b21f'
      c.fillRect(0, 0, wide, 96)
      c.restore()
      c.fillStyle = '#1d1a17'
      this.write(w[1], wide / 2, 58, 34, 110, BODY)
      this.write(w[2], wide / 2, 134, 40, 146, BODY)
      this.write(`${w[3]} km`, wide / 2, 200, 56, 140, BODY)
    } else {
      const [, name, food] = w
      const h = 256 * PART.shop[1]
      c.fillStyle = food ? '#86291f' : '#28585a'
      c.fillRect(0, 0, 512, h)
      c.strokeStyle = '#d3a242'
      c.lineWidth = 5
      c.strokeRect(5, 5, 502, h - 10)
      c.fillStyle = '#d3a242'
      for (const x of [30, 482]) {
        // Painted marigolds at either end.
        for (let i = 0; i < 8; i++) {
          c.beginPath()
          c.arc(x + Math.cos((i / 8) * 6.283) * 9, h / 2 + Math.sin((i / 8) * 6.283) * 9, 6, 0, 6.3)
          c.fill()
        }
      }
      c.fillStyle = '#ece0c2'
      this.write(name, 256, food ? h * 0.4 : h * 0.42, 46, 410, HEAD)
      this.write(food ? 'PURE VEG · PARKING · CLEAN TOILET' : 'CHAI · MAGGI · BUN OMELETTE · BISCUIT', 256, h * 0.79, 19, 400, BODY)
    }
    this.weather(layer)
    const px = c.getImageData(0, 0, W, H).data
    const out = tex.image.data as Uint8Array
    const at = layer * W * H * 4
    // Rows run up the picture in textures and down it on a canvas.
    for (let y = 0; y < H; y++) out.set(px.subarray(y * W * 4, (y + 1) * W * 4), at + (H - 1 - y) * W * 4)
    tex.addLayerUpdate(layer)
    tex.needsUpdate = true
  }

  /** Sun, rain and road dust get at every board. Two sheets of grime painted once are enough: nobody sees them side by side. */
  private weather(layer: number) {
    const { pen: c, W, H } = this
    c.save()
    c.globalCompositeOperation = 'source-atop'
    c.drawImage(this.grime[layer % this.grime.length], 0, 0, W, H)
    c.restore()
  }

  /** `faces` stand along the road; the names over shops are looked up here. */
  update(faces: Iterable<Face>, px: number, pz: number, ox: number, oz: number) {
    if (!this.ready) return
    if (this.stale) {
      this.stale = false
      this.on.clear()
    }
    const near: { f: Face; d: number }[] = []
    const add = (f: Face) => {
      const d = Math.hypot(f.x - px, f.z - pz)
      if (d < REACH) near.push({ f, d })
    }
    for (const f of faces) add(f)
    for (const s of this.world.sites) {
      if (s.kind !== 'chai_stall' && s.kind !== 'dhaba') continue
      const food = s.kind === 'dhaba'
      const out = food ? 0.386 : 2.456
      add({ words: ['shop', shopName(this.world.journey.main(s.z).id, s.kind, s.i), food], x: s.x + Math.sin(s.yaw) * out, y: s.y + (food ? 3.52 : 2.98), z: s.z + Math.cos(s.yaw) * out, yaw: s.yaw, w: food ? 6.3 : 3.8, h: food ? 0.9 : 0.62 })
    }
    near.sort((a, b) => a.d - b.d)
    this.clock++
    const m = new THREE.Matrix4()
    let n = 0
    for (const { f } of near) {
      if (n >= ROOM) break
      const key = f.words.join('|')
      let slot = this.on.get(key)
      if (!slot) {
        let layer = this.on.size
        if (layer >= LAYERS) {
          // Paint over whatever was wanted longest ago, unless it is in sight right now.
          let old = ''
          let at = this.clock
          for (const [k, v] of this.on) if (v.at < at) [old, at] = [k, v.at]
          if (!old) continue
          layer = this.on.get(old)!.layer
          this.on.delete(old)
        }
        slot = { layer, at: 0 }
        this.on.set(key, slot)
        this.paint(f, layer)
      }
      slot.at = this.clock
      const [u, v] = PART[f.words[0]]
      this.rect.setXYZ(n, u, v, slot.layer)
      m.makeRotationY(f.yaw).scale(new THREE.Vector3(f.w, f.h, 1)).setPosition(f.x - ox, f.y, f.z - oz)
      this.mesh.setMatrixAt(n++, m)
    }
    this.mesh.count = n
    this.mesh.visible = n > 0
    this.rect.needsUpdate = true
    this.mesh.instanceMatrix.needsUpdate = true
  }

  dispose() {
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
    this.mesh.dispose()
    this.tex.dispose()
  }
}
