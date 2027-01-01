import * as THREE from 'three'
import { hazy } from './atmosphere.ts'

const DROPS = 420

/** What the wheels throw up: water at a ford or on a wet road, dust from loose ground, smoke from a dragging tyre. */
export class Splash {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.Material>
  private born = new THREE.InstancedBufferAttribute(new Float32Array(DROPS * 4).fill(-99), 4)
  private fly = new THREE.InstancedBufferAttribute(new Float32Array(DROPS * 4), 4)
  /** 0 water, 1 dust, 2 tyre smoke, 3 the fine mist that hangs behind a wheel in the wet. */
  private sort = new THREE.InstancedBufferAttribute(new Float32Array(DROPS), 1)
  private next = 0
  private owed = 0
  private due = 0
  private last = -99
  /** Drawn with nothing in it for the first few frames, so that its shader is ready before it is needed. */
  private warm = 8

  constructor() {
    const g = new THREE.InstancedBufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3))
    g.setIndex([0, 1, 2, 0, 2, 3])
    g.setAttribute('born', this.born)
    g.setAttribute('fly', this.fly)
    g.setAttribute('sort', this.sort)
    g.instanceCount = DROPS
    const m = hazy(new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false }), 'splash', (s) => {
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 born; attribute vec4 fly; attribute float sort; uniform float uTime; varying vec4 vDrop; varying float vSort;')
        .replace('#include <begin_vertex>', `
          float dry = min(sort, 1.), span = sort > 2.5 ? 1.1 : mix(.75, 1.5, dry), age = uTime - born.w, life = clamp(age/span, 0., 1.);
          vSort = sort;
          vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          vec3 transformed = born.xyz + fly.xyz*mix(age, (1. - exp(-2.6*age))/2.6, dry) - vec3(0., 4.9*age*age*(1. - dry), 0.);
          if (sort < .5) {
            // A drop in flight, drawn out along its way as a shutter would see it.
            vec3 going = fly.xyz - vec3(0., 9.8*age, 0.), across = normalize(cross(going, transformed - cameraPosition));
            float far = distance(transformed, cameraPosition);
            transformed += (across*position.x*max(fly.w, far*.0008) + going*position.y*(.007 + .1*fly.w))*step(age, span);
          } else transformed += (r*position.x + u*position.y)*fly.w*(.5 + 5.*sqrt(life))*step(age, span);
          vDrop = vec4(position.xy, life, fly.x*3.1 + fly.w*17.);`)
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec4 vDrop; varying float vSort;')
        .replace('#include <color_fragment>', `
          diffuseColor = vec4(vec3(.78,.82,.84), (1. - vDrop.x*vDrop.x)*(1. - vDrop.y*vDrop.y)*(1. - vDrop.z)*.8);
          if (vSort > .5) {
            float puff = tn(vDrop.xy*1.1 + vDrop.w)*.6 + tn(vDrop.xy*2.7 - vDrop.w)*.4;
            float a = smoothstep(1., .25, length(vDrop.xy) + (puff - .5)*.7)*smoothstep(.22, .7, puff)*(1. - vDrop.z)*(1. - vDrop.z);
            if (vSort > 2.5) diffuseColor = vec4(vec3(.72,.76,.79), a*.12);
            else diffuseColor = vec4(vSort > 1.5 ? vec3(.34,.345,.36) : vec3(.41,.37,.31), a*(vSort > 1.5 ? .24 : .26));
          }`)
    })
    this.mesh = new THREE.Mesh(g, m)
    this.mesh.frustumCulled = false
    // Dust in the shade of a cliff must not glow.
    this.mesh.receiveShadow = true
    this.mesh.visible = false
    this.mesh.renderOrder = 8
  }

  /** `at` is where the wheels touch, relative to the floating origin; `deep` is how much water there is. */
  update(dt: number, t: number, at: { x: number; y: number; z: number }, yaw: number, v: number, deep: number, dry = 0, smoke = 0) {
    if (dry + smoke > 0.05 && deep < 0.1) this.puff(dt, t, at, yaw, v, dry, smoke)
    if (deep > 0.02 && v > 1.5) {
      this.last = t
      this.owed += dt * (120 + v * 22) * deep
      const fx = Math.sin(yaw)
      const fz = Math.cos(yaw)
      while (this.owed > 1) {
        this.owed--
        const n = this.next
        this.next = (n + 1) % DROPS
        const side = n % 2 ? 1 : -1
        const back = n % 4 < 2 ? 0.7 : -0.7
        const out = (0.15 + Math.random() * 0.9) * (0.35 + deep * 0.6 + v * (0.03 + deep * 0.09)) * side
        const on = v * (0.25 + Math.random() * 0.35)
        const mist = n % 9 === 0
        this.sort.setX(n, mist ? 3 : 0)
        this.born.setXYZW(n, at.x + fx * back + fz * side * 0.12, at.y + 0.08, at.z + fz * back - fx * side * 0.12, t)
        this.fly.setXYZW(n, fz * out + fx * on, mist ? 0.5 + Math.random() * 0.5 : 0.5 + Math.random() * (0.9 + v * 0.13), -fx * out + fz * on, mist ? 0.1 + Math.random() * 0.12 : (0.005 + Math.random() ** 2 * 0.011) * (1 + deep * 0.8))
      }
      this.born.needsUpdate = this.fly.needsUpdate = this.sort.needsUpdate = true
    }
    this.mesh.visible = this.warm-- > 0 || t - this.last < 1.6
  }

  private puff(dt: number, t: number, at: { x: number; y: number; z: number }, yaw: number, v: number, dry: number, smoke: number) {
    this.last = t
    this.due += dt * (16 + v * 2.6) * Math.min(1.6, dry + smoke)
    const fx = Math.sin(yaw)
    const fz = Math.cos(yaw)
    while (this.due > 1) {
      this.due--
      const n = this.next
      this.next = (n + 1) % DROPS
      const side = (Math.random() - 0.5) * (1.2 + v * 0.08)
      const on = v * 0.35 * Math.random()
      this.sort.setX(n, smoke > dry ? 2 : 1)
      this.born.setXYZW(n, at.x - fx * 0.75, at.y + 0.06, at.z - fz * 0.75, t - Math.random() * dt)
      this.fly.setXYZW(n, fz * side + fx * on, 0.35 + Math.random() * 0.75, -fx * side + fz * on, 0.07 + Math.random() * 0.13)
    }
    this.born.needsUpdate = this.fly.needsUpdate = this.sort.needsUpdate = true
  }

  dispose() {
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}
