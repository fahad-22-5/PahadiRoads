import * as THREE from 'three'
import { ATMOS_GLSL, atmos } from '../render/atmosphere.ts'
import { damp } from './noise.ts'
import { HOMELY } from './regions.ts'
import { hamlet, TILE_SIZE } from './tileBuilder.ts'
import type { Site, World } from './World.ts'

const MOST = 900
const AHEAD = 2900
const BEHIND = 500
/** Hamlets sit within this distance of the river. */
const ACROSS = 700
const SLOTS = 3
const PER_FRAME = 3

/**
 * Lit windows after dark. Houses are only modelled nearby, so distant hamlets
 * become points of light; the few buildings beside the road light the ground.
 */
export class Lamps {
  readonly group = new THREE.Group()
  private points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>
  private at = new Float32Array(MOST * 3)
  private tint = new Float32Array(MOST)
  /** Lamp positions found so far, by tile: x, y, z, tint. */
  private tiles = new Map<string, number[]>()
  private slots: { light: THREE.PointLight; site: Site | null; level: number }[] = []
  private dirty = false
  private key = ''
  private sites = -1

  constructor(private world: World) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(this.at, 3))
    g.setAttribute('tint', new THREE.BufferAttribute(this.tint, 1))
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { ...atmos, uPixels: { value: 900 }, uNight: { value: 0 } },
      vertexShader: /* glsl */ `
        attribute float tint; uniform float uPixels; uniform float uTime; varying float vTint; varying vec3 vP; varying float vNear;
        void main(){
          vP = position; vTint = tint;
          vec4 v = viewMatrix * vec4(position, 1.);
          vNear = smoothstep(70., 260., -v.z);
          gl_Position = projectionMatrix * v;
          gl_PointSize = clamp(uPixels*3.2/max(1., -v.z), 4.4, 14.);
        }`,
      fragmentShader: /* glsl */ `
        varying float vTint; varying vec3 vP; varying float vNear; uniform float uNight;
        ${ATMOS_GLSL}
        void main(){
          float r = length(gl_PointCoord - .5)*2.;
          float a = smoothstep(1., .0, r); a *= a;
          vec3 c = mix(vec3(1.,.34,.06), vec3(1.,.52,.17), vTint);
          gl_FragColor = vec4(c*1.5*a*uNight*vNear*(1. - hazeAmount(cameraPosition, vP)), 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
    this.points = new THREE.Points(g, m)
    this.points.frustumCulled = false
    this.points.renderOrder = 10
    this.group.add(this.points)
    for (let i = 0; i < SLOTS; i++) {
      const light = new THREE.PointLight(0xffb060, 0, 26, 1.5)
      this.group.add(light)
      this.slots.push({ light, site: null, level: 0 })
    }
  }

  /** Real lights cost every pixel a little, so the lowest quality goes without. */
  set pools(on: boolean) {
    for (const s of this.slots) s.light.visible = on
  }

  /** Puts everything out without removing a light, which would mean recompiling. The next update relights them. */
  douse() {
    this.points.visible = false
    for (const s of this.slots) s.light.intensity = 0
  }

  private survey(ix: number, iz: number) {
    const out: number[] = []
    for (const h of hamlet(this.world, ix, iz)) {
      // Not everyone is home.
      if (h.tint < 0.2) continue
      out.push(ix * TILE_SIZE + h.x + Math.sin(h.yaw) * 4.4, h.y + 2.7, iz * TILE_SIZE + h.z + Math.cos(h.yaw) * 4.4, h.tint)
    }
    return out
  }

  update(dt: number, px: number, pz: number, ahead: { x: number; z: number }, ox: number, oz: number, night: number, height: number) {
    const w = this.world
    const u = this.points.material.uniforms
    u.uNight.value = night
    u.uPixels.value = height
    this.points.visible = night > 0.02

    let budget = PER_FRAME
    const from = Math.floor((pz - BEHIND) / TILE_SIZE)
    const to = Math.floor((pz + AHEAD) / TILE_SIZE)
    for (let iz = Math.floor(pz / TILE_SIZE); iz <= to && budget > 0; iz++) {
      const mid = w.centre(iz * TILE_SIZE)
      for (let ix = Math.floor((mid - ACROSS) / TILE_SIZE); ix <= (mid + ACROSS) / TILE_SIZE && budget > 0; ix++) {
        const k = `${ix}:${iz}`
        if (this.tiles.has(k)) continue
        const found = this.survey(ix, iz)
        this.tiles.set(k, found)
        if (found.length) this.dirty = true
        budget--
      }
    }
    if (this.tiles.size > 420) for (const k of this.tiles.keys()) if (Number(k.split(':')[1]) < from) this.tiles.delete(k)

    const key = `${ox}:${oz}`
    if (this.dirty || key !== this.key || this.sites !== w.sites.length) {
      this.dirty = false
      this.key = key
      this.sites = w.sites.length
      let n = 0
      const put = (x: number, y: number, z: number, t: number) => {
        if (n >= MOST) return
        this.at[n * 3] = x - ox
        this.at[n * 3 + 1] = y
        this.at[n * 3 + 2] = z - oz
        this.tint[n++] = t
      }
      for (const s of w.sites) if (s.kind && HOMELY.has(s.kind)) put(s.x + Math.sin(s.yaw) * 5, s.y + 2.8, s.z + Math.cos(s.yaw) * 5, 0.6)
      for (const l of this.tiles.values()) for (let i = 0; i < l.length; i += 4) put(l[i], l[i + 1], l[i + 2], l[i + 3])
      const g = this.points.geometry
      g.setDrawRange(0, n)
      g.attributes.position.needsUpdate = g.attributes.tint.needsUpdate = true
    }

    // Lend the few real lights to whichever buildings are closest to where the rider is looking.
    const near: { s: Site; d: number }[] = []
    if (night > 0.02 && this.slots[0].light.visible) {
      for (const s of w.sites) {
        if (!s.kind || !HOMELY.has(s.kind)) continue
        const d = Math.hypot(s.x - ahead.x, s.z - ahead.z)
        if (d < 90) near.push({ s, d })
      }
      near.sort((a, b) => a.d - b.d)
      near.length = Math.min(near.length, SLOTS)
    }
    for (const slot of this.slots) {
      const keep = slot.site && near.some((n) => n.s === slot.site)
      slot.level += ((keep ? 1 : 0) - slot.level) * damp(keep ? 3 : 6, dt)
      if (!keep && slot.level < 0.03) {
        const free = near.find((n) => !this.slots.some((q) => q.site === n.s))
        slot.site = free?.s ?? null
        slot.level = 0
      }
      const s = slot.site
      if (s) slot.light.position.set(s.x + Math.sin(s.yaw) * 5.6 - ox, s.y + 2.5, s.z + Math.cos(s.yaw) * 5.6 - oz)
      slot.light.intensity = 30 * slot.level * night
    }
  }

  dispose() {
    this.points.geometry.dispose()
    this.points.material.dispose()
    for (const s of this.slots) s.light.dispose()
  }
}
