import * as THREE from 'three'
import { atmos, hazy } from '../render/atmosphere.ts'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { ADDONS, type AddonId, type Look } from '../core/garage.ts'
import { behind, bikeMaterial, loadKit, type Kit } from '../render/assets.ts'
import { clamp } from '../world/noise.ts'
import type { Bike } from './physics.ts'
import { Rider } from './Rider.ts'
import type { BikeSpec } from './spec.ts'

// A headlamp fades out towards its rim. Three's own falloff draws a hard ellipse on the road.
THREE.ShaderChunk.lights_pars_begin = THREE.ShaderChunk.lights_pars_begin.replace(
  'return smoothstep( coneCosine, penumbraCosine, angleCosine );',
  'float rim = smoothstep( coneCosine, penumbraCosine, angleCosine ); return rim * rim * rim;',
)

export interface BikeModel {
  spec: BikeSpec
  root: THREE.Group
  rider: Rider
  headlight: THREE.SpotLight
  eye: THREE.Object3D
  /** `lamp` is headlight brightness 0-1; `night` how dark it is; `air` how much is in the air to light up. */
  apply: (b: Bike, t: number, lamp: number, night: number, air: number, flash?: number) => void
  dispose: () => void
}

/** The finishes every bike shares, so changing bikes never compiles a shader. */
function bikeFinishes() {
  const paint = bikeMaterial()
  const lamp = hazy(new THREE.MeshStandardMaterial({ vertexColors: true, emissive: 0xffe2a8, roughness: 0.12 }), 'std')
  // Clear glass over the reflector: what shows is mostly what it reflects.
  const glass = hazy(new THREE.MeshStandardMaterial({ vertexColors: true, color: 0xdfe6e8, roughness: 0.03, metalness: 0, transparent: true, opacity: 0.2, depthWrite: false, envMapIntensity: 4 }), 'std')
  // The beam itself, seen when mist, rain or snow hangs in it.
  const shaft = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { uAir: { value: 0 }, uTime: atmos.uTime },
    vertexShader: 'varying vec3 vN; varying vec3 vV; varying float vL; void main(){ vL = position.z/15.; vec4 v = modelViewMatrix*vec4(position,1.); vN = normalMatrix*normal; vV = -v.xyz; gl_Position = projectionMatrix*v; }',
    fragmentShader: `varying vec3 vN; varying vec3 vV; varying float vL; uniform float uAir;
      void main(){
        float soft = pow(abs(dot(normalize(vN), normalize(vV))), 2.2);
        float a = uAir * soft * pow(1. - vL, 2.) * smoothstep(.0, .03, vL);
        gl_FragColor = vec4(vec3(1.,.88,.66)*a, 1.);
      }`,
  })
  return { paint, lamp, glass, shaft }
}
type Finishes = ReturnType<typeof bikeFinishes>

/** Levers, pedals and needle are small and always move, so they share one mesh with a bone each. */
const MOVING = ['lever_left', 'lever_right', 'needle', 'gear_lever', 'brake_pedal'] as const
/** Those the boots work. They stay with the frame instead of turning with the bars. */
const UNDERFOOT = new Set<string>(['gear_lever', 'brake_pedal'])
const controls = new WeakMap<Kit, THREE.BufferGeometry>()
function controlsOf(kit: Kit, name: string) {
  let g = controls.get(kit)
  if (!g) {
    g = mergeGeometries(MOVING.map((n, i) => {
      if (!kit.geo[n]) throw new Error(`The ${name} model is missing the "${n}" node`)
      const one = kit.geo[n].clone()
      const { count } = one.getAttribute('position')
      one.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(count * 4).fill(i), 4))
      one.setAttribute('skinWeight', new THREE.BufferAttribute(new Float32Array(count * 4).map((_, k) => (k % 4 ? 0 : 1)), 4))
      return one
    }))
    controls.set(kit, g)
  }
  return g
}

/**
 * Rigs any bike exported by blender/*.py. Every bike has the same nodes: body,
 * front_wheel, rear_wheel, handlebar_fork, headlight, taillight, two levers,
 * a needle and two foot pedals, each with its origin at the point it moves about, and a rider node
 * that marks where the rider sits, holds on and rests a foot.
 */
function createBikeModel(kit: Kit, person: Kit, spec: BikeSpec, addons: AddonId[], finish: Finishes): BikeModel {
  const { rake } = spec
  const paint = finish.paint.material
  const lampMat = finish.lamp
  const merged: THREE.BufferGeometry[] = []
  const zero = new THREE.Vector3()
  /** Adds a node to a parent whose own origin sits at `base` in bike space. */
  const part = (name: string, parent: THREE.Object3D, base = zero, m: THREE.Material = paint) => {
    // Add-ons and the tail lamp become part of whatever they are bolted to, so they cost no extra draw call.
    const pieces = [name, ...(name === 'body' ? ['taillight'] : []), ...addons.filter((a) => ADDONS[a].on === name).map((a) => ADDONS[a].node)].map((n) => {
      if (!kit.geo[n]) throw new Error(`The ${spec.name} model is missing the "${n}" node`)
      return kit.geo[n]
    })
    let geo = pieces[0]
    if (pieces.length > 1) {
      // The lamp is modelled about its own centre, so move a copy to where it belongs on the body.
      const lamp = kit.geo.taillight
      const at = kit.origin.taillight
      const moved = pieces.includes(lamp) ? lamp.clone().translate(at.x - kit.origin.body.x, at.y - kit.origin.body.y, at.z - kit.origin.body.z) : null
      geo = mergeGeometries(pieces.map((g) => (g === lamp && moved ? moved : g)))
      if (!geo) throw new Error(`The parts of the ${spec.name} could not be joined`)
      merged.push(geo)
    }
    const o = new THREE.Mesh(geo, m)
    o.name = name
    o.position.copy(kit.origin[name]).sub(base)
    o.castShadow = m === paint
    o.receiveShadow = true
    parent.add(o)
    return o
  }

  const head = kit.origin.handlebar_fork
  const axleF = kit.origin.front_wheel
  const axleR = kit.origin.rear_wheel
  const root = new THREE.Group()
  const leaner = new THREE.Group()
  const sprung = new THREE.Group()
  const chassis = new THREE.Group()
  root.add(leaner)
  leaner.add(sprung)
  sprung.position.y = axleR.y
  sprung.add(chassis)
  chassis.position.y = -axleR.y
  part('body', chassis)

  // Steering turns about the raked head axis; everything on it is modelled upright.
  const steer = new THREE.Group()
  steer.position.copy(head)
  steer.rotation.x = -rake
  const turn = new THREE.Group()
  const upright = new THREE.Group()
  upright.rotation.x = rake
  chassis.add(steer)
  steer.add(turn)
  turn.add(upright)
  part('handlebar_fork', upright, head)
  part('headlight', upright, head, lampMat)
  if (kit.geo.glass) part('glass', upright, head, finish.glass)
  const front = part('front_wheel', upright, head)
  const restY = front.position.y
  const rear = part('rear_wheel', leaner)

  // Fingers pull the levers, and the needle goes round.
  const moving = MOVING.map((n) => {
    const o = new THREE.Bone()
    o.position.copy(kit.origin[n])
    if (UNDERFOOT.has(n)) chassis.add(o)
    else {
      o.position.sub(head)
      upright.add(o)
    }
    return o
  })
  const hands = new THREE.SkinnedMesh(controlsOf(kit, spec.name), finish.paint.skin)
  hands.name = 'controls'
  hands.bind(new THREE.Skeleton(moving, moving.map(() => new THREE.Matrix4())), new THREE.Matrix4())
  hands.frustumCulled = false
  hands.receiveShadow = true
  upright.add(hands)
  const spindle = kit.origin.at_dial_up.clone().sub(kit.origin.at_dial).normalize()
  const clockAt = kit.origin.at_dial.clone().sub(head)
  const glowAt = new THREE.Vector3()
  let dial = 0

  const rider = new Rider(person, kit, head, finish.paint.skin, paint)
  chassis.add(rider.group)
  const bars = new THREE.Matrix4()

  const lampAt = kit.origin.headlight
  const beam = new THREE.SpotLight(0xffe6c2, 0, 150, 0.7, 1, 0.5)
  // A little higher than the real lamp, so the light carries along the road instead of skimming it.
  beam.position.set(0, lampAt.y + 0.55, lampAt.z + 0.12)
  beam.target.position.set(0, 0.1, 21)
  chassis.add(beam, beam.target)

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 0.09, 15, 28, 1, true).translate(0, 7.5, 0).rotateX(Math.PI / 2), finish.shaft)
  shaft.position.set(0, lampAt.y, lampAt.z + 0.12)
  shaft.rotation.x = 0.045
  shaft.renderOrder = 15
  chassis.add(shaft)
  const eye = new THREE.Object3D()
  eye.position.set(0, 1.5, 0)
  chassis.add(eye)

  return {
    spec,
    root,
    rider,
    headlight: beam,
    eye,
    apply(b, t, lamp, night, air, flash = 0) {
      root.rotation.set(-b.roadPitch, b.yaw + b.slide, 0, 'YXZ')
      // Positive lean is left, which is a negative roll about +z.
      // Standing still it rests a little onto the left boot.
      leaner.rotation.z = -b.lean - rider.down * REST
      // Back wheel in the air under hard braking: the whole bike tips about the front tyre.
      const tip = Math.max(0, -b.lift)
      leaner.rotation.x = tip
      leaner.position.y = axleF.z * Math.sin(tip)
      // A big single shakes the whole bike at idle and smooths out as it spins up.
      const shiver = spec.thump * (clamp((spec.idle * 2.2 - b.rpm) / (spec.idle * 1.2), 0, 1) + b.lug * 4) * Math.sin(t * (b.rpm / 120) * Math.PI * 2)
      sprung.position.y = axleR.y + b.heave + shiver * 0.0011
      sprung.rotation.x = b.pitch - Math.max(0, b.lift)
      turn.rotation.y = b.barAngle + shiver * 0.004
      // The fork compresses so the tyre stays on the road when the bike dives.
      front.position.y = restY + Math.sin(b.pitch) * axleF.z - b.heave
      front.rotation.x = b.wheel
      rear.rotation.x = b.wheelR
      // Where the bars have got to, for the hands on them.
      steer.updateMatrix()
      turn.updateMatrix()
      upright.updateMatrix()
      bars.multiplyMatrices(steer.matrix, turn.matrix).multiply(upright.matrix)
      rider.pose(b, t, bars)
      moving[0].rotation.y = rider.clutch * 0.13
      moving[1].rotation.y = -rider.brake * 0.13
      moving[3].rotation.x = -rider.lever * 0.2
      moving[4].rotation.x = rider.press
      finish.paint.signal.set(flash < 0 ? 2.6 : 0, flash > 0 ? 2.6 : 0)
      behind.uHead.value.set(Math.sin(b.yaw), Math.cos(b.yaw), b.lean, shiver * 0.004 + b.heave * 0.12)
      upright.updateWorldMatrix(true, false)
      glowAt.copy(clockAt).applyMatrix4(upright.matrixWorld)
      behind.uFoot.value = root.matrixWorld.elements[13]
      behind.uClock.value.set(glowAt.x, glowAt.y + 0.06, glowAt.z, lamp * night * 1.5)
      const { of, top } = spec.clock
      const shown = clamp((of === 'speed' ? b.v * 3.6 : b.rpm > 5e4 ? 0 : b.rpm / 1000) / top, 0, 1.02)
      dial += (shown - dial) * 0.25
      moving[2].quaternion.setFromAxisAngle(spindle, -dial * THREE.MathUtils.degToRad(250) + shiver * 0.006)
      finish.paint.dial.set(lamp * (0.25 + night * 0.5), clamp(b.v / 5, 0, 1))
      lampMat.emissiveIntensity = 0.12 + lamp * 5
      beam.intensity = lamp * (10 + night * 56)
      finish.shaft.uniforms.uAir.value = lamp * night * (0.008 + air * 0.3)
      shaft.visible = finish.shaft.uniforms.uAir.value > 0.004
      // Deep red glass, brighter under braking.
      finish.paint.lamp.set(2.7, 2.3, 0.8).multiplyScalar(b.braking > 0.08 ? 4.5 : 0.25 + lamp * 1.5)
    },
    dispose() {
      for (const g of merged) g.dispose()
      shaft.geometry.dispose()
      beam.dispose()
    },
  }
}

/** How far a standing bike rests onto the left boot, in radians. */
export const REST = 0.03

/** Holds the one bike on show. Changing to another keeps the old one until the new one has arrived. */
export class BikeStand {
  readonly root = new THREE.Group()
  model: BikeModel
  private finish = bikeFinishes()
  private want: Look
  private made = ''

  constructor(kit: Kit, private person: Kit, look: Look, private onArrive: (id: string, ok: boolean) => void) {
    this.want = look
    this.model = this.build(kit, look)
  }

  private build(kit: Kit, look: Look) {
    this.made = `${look.spec.id}:${look.addons}`
    const m = createBikeModel(kit, this.person, look.spec, look.addons, this.finish)
    this.finish.paint.spray(look.paint)
    this.root.add(m.root)
    return m
  }

  show(look: Look) {
    this.want = look
    if (this.made === `${look.spec.id}:${look.addons}`) return this.finish.paint.spray(look.paint)
    const { id } = look.spec
    loadKit(id).then((kit) => {
      // The rider may have moved on to another bike while this one was loading.
      if (this.want !== look) return
      const old = this.model
      this.model = this.build(kit, look)
      // Whoever stood with a foot down still does, or the new bike would tip over onto it before the rider's eyes.
      this.model.rider.down = old.rider.down
      this.root.remove(old.root)
      old.dispose()
      this.onArrive(id, true)
    }).catch((e: unknown) => {
      console.error(e)
      if (this.want === look) this.onArrive(id, false)
    })
  }

  dispose() {
    this.model.dispose()
    const { paint, lamp, glass, shaft } = this.finish
    for (const m of [paint.material, paint.skin, lamp, glass, shaft]) m.dispose()
  }
}
