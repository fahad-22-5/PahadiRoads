import * as THREE from 'three'
import type { Climate } from '../core/climate.ts'
import { ATMOS_GLSL, atmos } from './atmosphere.ts'

const MOST = 3200
const BOX = new THREE.Vector3(30, 18, 30)
const mod = (a: number, n: number) => ((a % n) + n) % n

const HEAD = /* glsl */ `
attribute vec4 seed;
uniform vec3 uBox; uniform vec3 uShift; uniform vec3 uFwd; uniform vec3 uStreak;
uniform vec3 uLampAt; uniform vec3 uLampDir; uniform float uLamp; uniform float uTime;
varying vec2 vQ; varying float vA; varying float vBeam;
// How much of the headlight reaches this drop.
float beam(vec3 p){
  vec3 v = p - uLampAt; float d = length(v);
  return uLamp * smoothstep(.86, .985, dot(v/max(d,.01), uLampDir)) * exp(-d*.07);
}`

/** Specks of dust and insects in the air. Few, because they are only there to be rushed past. */
const MOTES = 420

/**
 * Rain and snow in a box that travels with the camera. Drops wrap around the
 * box in the shader, so there is nothing to update per drop and one draw each.
 */
export class Precipitation {
  readonly group = new THREE.Group()
  /** Share of the full drop count to draw. */
  density = 1
  private rain: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>
  private snow: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>
  private motes: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>
  private hung = new THREE.Vector3()
  private fell = new THREE.Vector3()
  private drift = new THREE.Vector3()
  private lamp = { uLampAt: { value: new THREE.Vector3() }, uLampDir: { value: new THREE.Vector3(0, 0, 1) }, uLamp: { value: 0 } }

  constructor() {
    const seeds = new Float32Array(MOST * 4)
    for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random()
    const make = (vertex: string, fragment: string) => {
      const g = new THREE.InstancedBufferGeometry()
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3))
      g.setIndex([0, 1, 2, 0, 2, 3])
      g.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds, 4))
      const m = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
        uniforms: {
          ...atmos, ...this.lamp,
          uBox: { value: BOX }, uShift: { value: new THREE.Vector3() }, uFwd: { value: new THREE.Vector3() }, uStreak: { value: new THREE.Vector3() }, uShow: { value: 0 },
        },
        vertexShader: HEAD + vertex,
        fragmentShader: `varying vec2 vQ; varying float vA; varying float vBeam;\n${ATMOS_GLSL}\n${fragment}`,
      })
      const mesh = new THREE.Mesh(g, m)
      mesh.frustumCulled = false
      mesh.visible = false
      mesh.renderOrder = 20
      this.group.add(mesh)
      return mesh
    }
    this.rain = make(/* glsl */ `
      void main(){
        vec3 b = vec3(uBox.x, uBox.y, uBox.z);
        vec3 rel = mod(seed.xyz*b + uShift, b) - b*.5 + uFwd*11.;
        vec3 p = cameraPosition + rel;
        float d = length(rel);
        vec3 along = uStreak*(.75 + .5*seed.w);
        vec3 side = normalize(cross(along, rel));
        vQ = vec2(position.x, position.y);
        // Never thinner than about a pixel, or it would shimmer.
        p += along*position.y + side*position.x*max(.0035, d*.00085);
        vA = smoothstep(.7, 2.2, d) * (1. - smoothstep(16., 25., d));
        vBeam = beam(p);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
      }`, /* glsl */ `
      void main(){
        vec3 c = mix(uHorizon*1.12, uZenith, .15) + vec3(1.,.90,.70)*vBeam*1.1;
        float a = (1. - vQ.x*vQ.x) * smoothstep(0., .25, vQ.y) * smoothstep(1., .5, vQ.y);
        gl_FragColor = vec4(c, a*vA*min(1., .30 + vBeam*.32));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`)
    this.snow = make(/* glsl */ `
      void main(){
        vec3 b = vec3(uBox.x, uBox.y, uBox.z);
        float ph = seed.w*40.;
        vec3 sway = vec3(sin(uTime*(.7+seed.w) + ph), 0., cos(uTime*(.6+seed.w*.8) + ph*1.7))*.45;
        vec3 rel = mod(seed.xyz*b + uShift, b) - b*.5 + uFwd*11. + sway;
        vec3 p = cameraPosition + rel;
        float d = length(rel);
        float size = max(.013 + .017*seed.w, d*.0013);
        vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        vQ = vec2(position.x, position.y*2. - 1.);
        p += right*vQ.x*size + up*vQ.y*size + uStreak*(position.y - .5);
        vA = smoothstep(.6, 1.8, d) * (1. - smoothstep(16., 25., d));
        vBeam = beam(p);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
      }`, /* glsl */ `
      void main(){
        float r = length(vQ);
        vec3 c = uHorizon*1.3 + vec3(1.,.93,.80)*vBeam*1.5;
        gl_FragColor = vec4(c, smoothstep(1., .35, r)*vA*.9);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`)
    this.motes = make(/* glsl */ `
      void main(){
        // The rain's box, squeezed: nearly all of them pass within a few metres.
        vec3 b = uBox;
        vec3 rel = (mod(seed.xyz*b + uShift, b) - b*.5)*vec3(1., .5, 1.) + uFwd*12.;
        vec3 p = cameraPosition + rel;
        float d = length(rel);
        vec3 along = uStreak*(.6 + .8*seed.w);
        vec3 side = normalize(cross(along, rel));
        vQ = position.xy;
        p += along*position.y + side*position.x*max(.0028, d*.0009)*(.7 + .8*seed.w);
        vA = smoothstep(1.1, 3., d) * (1. - smoothstep(14., 24., d));
        vBeam = beam(p);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
      }`, /* glsl */ `
      uniform float uShow;
      void main(){
        vec3 c = mix(uHorizon*1.35, vec3(1.,.95,.85)*max(uHorizon.r, uHorizon.g), .4) + vec3(1.,.90,.70)*vBeam*1.3;
        float a = (1. - vQ.x*vQ.x) * smoothstep(0., .3, vQ.y) * smoothstep(1., .45, vQ.y);
        gl_FragColor = vec4(c, a*vA*uShow*(.42 + min(.4, vBeam*.5)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`)
  }

  /** `cam` is the camera in world space; `fwd` where it looks; the bike's velocity makes drops slant. */
  update(dt: number, c: Climate, cam: { x: number; y: number; z: number }, fwd: THREE.Vector3, vx: number, vz: number, lampAt: THREE.Vector3, lampDir: THREE.Vector3, lamp: number, rush = 0) {
    this.lamp.uLampAt.value.copy(lampAt)
    this.lamp.uLampDir.value.copy(lampDir)
    this.lamp.uLamp.value = lamp
    const wx = 2.6 * c.wind
    const wz = 1.4 * c.wind
    const run = (mesh: typeof this.rain, level: number, fall: number, pos: THREE.Vector3, exposure: number) => {
      mesh.visible = level > 0.02
      if (!mesh.visible) return
      pos.set(mod(pos.x + wx * dt, BOX.x), mod(pos.y - fall * dt, BOX.y), mod(pos.z + wz * dt, BOX.z))
      mesh.geometry.instanceCount = Math.max(1, Math.round(MOST * this.density * Math.min(1, level)))
      const u = mesh.material.uniforms
      u.uShift.value.set(mod(pos.x - cam.x, BOX.x), mod(pos.y - cam.y, BOX.y), mod(pos.z - cam.z, BOX.z))
      u.uFwd.value.copy(fwd)
      // What a camera shutter would record: the drop's motion relative to the rider.
      u.uStreak.value.set((wx - vx) * exposure, -fall * exposure, (wz - vz) * exposure)
    }
    run(this.rain, c.rain, 9.5, this.fell, 0.034)
    run(this.snow, c.snow, 1.25, this.drift, 0.006)
    // Rain washes the air clean, and snow is streak enough by itself.
    const show = rush * (1 - Math.min(1, c.rain * 3)) * (1 - Math.min(1, c.snow * 3))
    run(this.motes, show > 0.02 ? MOTES / MOST / Math.max(0.2, this.density) : 0, 0.05, this.hung, 0.026)
    this.motes.material.uniforms.uShow.value = show
  }

  dispose() {
    for (const m of [this.rain, this.snow, this.motes]) {
      m.geometry.dispose()
      m.material.dispose()
    }
  }
}
