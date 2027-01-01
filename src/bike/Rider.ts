import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Kit } from '../render/assets.ts'
import { clamp, damp, lerp, smoothstep } from '../world/noise.ts'
import type { Bike } from './physics.ts'

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

// Joints of the pose the rider is modelled in, left side. blender/rider.py has the same numbers.
const PELVIS = v3(0, 0.85, -0.265)
const WAIST = v3(0, 1, -0.245)
const CHEST = v3(0, 1.17, -0.18)
const SHOULDER = v3(0.186, 1.342, -0.1)
const ELBOW = v3(0.3766, 1.1389, -0.0395)
const WRIST = v3(0.305, 1.135, 0.2)
const HIP = v3(0.092, 0.868, -0.215)
const KNEE = v3(0.205, 0.8, 0.205)
const ANKLE = v3(0.178, 0.392, 0)
const PEG = v3(0.178, 0.338, 0.02)
/** Underside of the boot in that pose. */
const SOLE = 0.332
/** Where the glove meets the sleeve, and the knuckle the lever fingers turn about, as seen from the middle of the grip. */
const CUFF = v3(-0.003, 0.0285, -0.112)
const KNUCKLE = v3(0, 0.037, -0.004)
const UPPER = SHOULDER.distanceTo(ELBOW)
const FORE = ELBOW.distanceTo(WRIST)
const THIGH = HIP.distanceTo(KNEE)
const SHIN = KNEE.distanceTo(ANKLE)
/** Which way the elbows point in the modelled pose, and how they hang when riding. */
const ARM_POLE = v3(0.75, -0.65, -0.25)
const HANG = v3(0.5, -0.85, 0)
/** Arms a little bent, about 130 degrees at the elbow: how far that puts the shoulder from the wrist. */
const EASY = 0.482
/** Riders sit back on the seat, with a rounded back and the shoulders let down. */
const SETTLE = v3(0, 0, -0.045)
const CURL = 0.21
const SLACK = v3(0, -0.014, 0.004)
/** Where a glove bends between the fingers, which stay round the grip, and the wrist. */
const PALM = v3(0, 0.031, -0.02)

/** pelvis, waist, bedroll and chest, then nine for each side: upper arm, forearm, hand, lever fingers, thigh, shin, foot, the top of the sleeve and the palm. */
const EACH = 9
const LEFT = 4
const RIGHT = LEFT + EACH
const BONES = LEFT + EACH * 2

type Weigh = (p: THREE.Vector3, put: (bone: number, w: number) => void) => void

const A = new THREE.Vector3()
const B = new THREE.Vector3()
const C = new THREE.Vector3()
const X = new THREE.Vector3()
const Y = new THREE.Vector3()
const Z = new THREE.Vector3()

/** A bone lying from `a` to `b`, stretched to reach, with `side` as the axis its joint hinges about. */
function along(out: THREE.Matrix4, a: THREE.Vector3, b: THREE.Vector3, side: THREE.Vector3, stretch = 1, girth = 1) {
  Y.copy(b).sub(a).normalize()
  X.copy(side).addScaledVector(Y, -side.dot(Y)).normalize()
  Z.crossVectors(X, Y)
  return out.makeBasis(X.multiplyScalar(girth), Y.multiplyScalar(stretch), Z.multiplyScalar(girth)).setPosition(a)
}

/**
 * Elbow or knee: `la` from `a` and `lb` from `b`, on the side `pole` points to. Limbs that cannot reach are drawn
 * out a little; returns by how much. `side` gets the hinge axis.
 */
function joint(out: THREE.Vector3, side: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, la: number, lb: number, pole: THREE.Vector3) {
  const n = A.copy(b).sub(a)
  const d = n.length()
  n.divideScalar(d)
  const far = Math.max(1, d / ((la + lb) * 0.985))
  const l = la * far
  const m = lb * far
  const x = (l * l - m * m + d * d) / (2 * d)
  const p = B.copy(pole).addScaledVector(n, -pole.dot(n)).normalize()
  side.crossVectors(n, p)
  out.copy(a).addScaledVector(n, x).addScaledVector(p, Math.sqrt(Math.max(0, l * l - x * x)))
  return far
}

const mirrored = (m: THREE.Matrix4) => {
  // The right side is the left seen in a mirror: flip both the way in and the way out.
  const e = m.elements
  for (const i of [1, 2, 4, 8, 12]) e[i] = -e[i]
  return m
}

/** Every bone as it stands in the modelled pose. */
function rest() {
  const list = Array.from({ length: BONES }, () => new THREE.Matrix4())
  list[0].setPosition(PELVIS)
  list[1].setPosition(WAIST)
  list[3].setPosition(CHEST)
  const hinge = v3(0, 0, 0)
  const at = v3(0, 0, 0)
  joint(at, hinge, SHOULDER, WRIST, UPPER, FORE, ARM_POLE)
  along(list[LEFT], SHOULDER, ELBOW, hinge)
  along(list[LEFT + 1], ELBOW, WRIST, hinge)
  hinge.crossVectors(C.copy(ANKLE).sub(HIP), A.copy(KNEE).sub(HIP))
  along(list[LEFT + 4], HIP, KNEE, hinge)
  along(list[LEFT + 5], KNEE, ANKLE, hinge)
  list[LEFT + 6].setPosition(PEG)
  list[LEFT + 7].setPosition(CHEST)
  for (let i = 0; i < EACH; i++) mirrored(list[RIGHT + i].copy(list[LEFT + i]))
  return list
}
const REST = rest()
/** The chest as the resting upper arm sees it. */
const INTO_ARM = REST[LEFT].clone().invert().multiply(REST[LEFT + 7])

const towards = (a: THREE.Vector3, b: THREE.Vector3) => b.clone().sub(a).normalize()
const ELBOW_CUT = towards(SHOULDER, ELBOW).add(towards(ELBOW, WRIST)).normalize()
const KNEE_CUT = towards(HIP, KNEE).add(towards(KNEE, ANKLE)).normalize()
const ARM_WAY = towards(SHOULDER, ELBOW)
const LEG_WAY = towards(HIP, KNEE)
const past = (p: THREE.Vector3, at: THREE.Vector3, way: THREE.Vector3) => (p.x - at.x) * way.x + (p.y - at.y) * way.y + (p.z - at.z) * way.z

/** How each modelled piece hangs on the bones, for the left side. */
const spine: Weigh = (p, put) => {
  const w = smoothstep(0.95, 1.09, p.y)
  const c = smoothstep(1.07, 1.27, p.y)
  put(0, 1 - w)
  put(1, w * (1 - c))
  put(3, w * c)
}
const only = (bone: number): Weigh => (_, put) => put(bone, 1)
const WEIGHTS: Record<string, Weigh> = {
  rider: spine,
  rider_lap: spine,
  // The bag is stiff and hangs from the shoulders; its straps lie on the jacket and bend with it.
  rider_pack(p, put) {
    const bag = 1 - smoothstep(-0.34, -0.24, p.z)
    const c = Math.max(bag, smoothstep(1.07, 1.27, p.y))
    put(3, c)
    put(1, 1 - c)
  },
  rider_roll: only(2),
  rider_arm(p, put) {
    const free = smoothstep(-0.05, 0.035, past(p, SHOULDER, ARM_WAY))
    const bent = smoothstep(-0.055, 0.055, past(p, ELBOW, ELBOW_CUT))
    put(LEFT + 7, 1 - free)
    put(LEFT, free * (1 - bent))
    put(LEFT + 1, free * bent)
  },
  rider_hand(p, put) {
    const w = 1 - smoothstep(-0.09, -0.012, p.z)
    put(LEFT + 8, w)
    put(LEFT + 2, 1 - w)
  },
  rider_pinch: only(LEFT + 3),
  rider_leg(p, put) {
    const free = smoothstep(-0.07, 0.03, past(p, HIP, LEG_WAY))
    const bent = smoothstep(-0.065, 0.065, past(p, KNEE, KNEE_CUT))
    put(0, 1 - free)
    put(LEFT + 4, free * (1 - bent))
    put(LEFT + 5, free * bent)
  },
  rider_boot(p, put) {
    const up = smoothstep(0.42, 0.51, p.y)
    put(LEFT + 6, 1 - up)
    put(LEFT + 5, up)
  },
}

function hang(kit: Kit, node: string, flip = false) {
  const src = kit.geo[node]
  if (!src) throw new Error(`The rider model is missing the "${node}" node`)
  const g = src.clone()
  const o = kit.origin[node]
  g.translate(o.x, o.y, o.z)
  const pos = g.getAttribute('position')
  const n = pos.count
  const who = new Uint16Array(n * 4)
  const how = new Float32Array(n * 4)
  const p = new THREE.Vector3()
  for (let i = 0; i < n; i++) {
    p.fromBufferAttribute(pos, i)
    let k = 0
    WEIGHTS[node](p, (bone, w) => {
      if (w <= 0) return
      who[i * 4 + k] = flip && bone >= LEFT ? bone - LEFT + RIGHT : bone
      how[i * 4 + k++] = w
    })
  }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(who, 4))
  g.setAttribute('skinWeight', new THREE.BufferAttribute(how, 4))
  if (flip) {
    g.applyMatrix4(new THREE.Matrix4().makeScale(-1, 1, 1))
    const ix = g.index!
    for (let i = 0; i < ix.count; i += 3) {
      const a = ix.getX(i)
      ix.setX(i, ix.getX(i + 1))
      ix.setX(i + 1, a)
    }
  }
  return g
}

const PAIRS = ['rider_arm', 'rider_hand', 'rider_pinch', 'rider_leg', 'rider_boot']
interface Cut { limbs: THREE.BufferGeometry; trunk: THREE.BufferGeometry; head: THREE.BufferGeometry; neck: THREE.Vector3 }
const cuts = new WeakMap<Kit, Cut>()
/** Two meshes: everything a rider sees of themselves, and everything they do not. */
function tailor(kit: Kit): Cut {
  let c = cuts.get(kit)
  if (!c) {
    const limbs = mergeGeometries([hang(kit, 'rider_lap'), ...PAIRS.flatMap((n) => [hang(kit, n), hang(kit, n, true)])])
    const trunk = mergeGeometries([hang(kit, 'rider'), hang(kit, 'rider_pack'), hang(kit, 'rider_roll')])
    if (!limbs || !trunk || !kit.geo.rider_head) throw new Error('The rider could not be put together')
    c = { limbs, trunk, head: kit.geo.rider_head, neck: kit.origin.rider_head }
    cuts.set(kit, c)
  }
  return c
}

/** Draws nothing itself, but still throws a shadow: a rider's own back, in first person. */
const ghost = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })

export type Showing = 'all' | 'eyes' | 'none'

/**
 * The rider, on a skeleton that is worked out afresh every frame: hands stay on the grips as the bars turn, two fingers
 * work each lever, boots stay on the pegs until the bike stops, and the elbows and knees go wherever that puts them.
 * `bike` holds the places the two touch, which each motorcycle's model marks with at_seat, at_grip, at_peg and so on.
 */
export class Rider {
  readonly group = new THREE.Group()
  private bones: THREE.Bone[] = []
  private trunk: THREE.Object3D[]
  private shade: THREE.Object3D[]
  private helmet: THREE.Mesh[]
  private neck: THREE.Vector3
  private grip: THREE.Vector3
  private out: THREE.Vector3
  private peg: THREE.Vector3
  private roll: THREE.Vector3
  private drop: THREE.Vector3
  private knee: number
  /** How far this bike tips the rider towards its bars, radians. */
  private reach = 0
  private how: Showing = 'all'
  private last = 0
  /** Left boot on the ground, and how far each lever is pulled, 0-1. */
  down = 0
  clutch = 0
  brake = 0
  private tap = 0
  /** How far the left boot has moved the gear lever, + up, and how far the right one has tipped the brake pedal, in radians. */
  lever = 0
  press = 0
  /** The last kick at the lever in Manual: when, which way, and how far it went before something stopped it. */
  private box: Bike['box'] = null
  private kicks = 0
  private kicked = Infinity
  private kick = 0
  private jam = 0
  private glance = 0
  /** The body is not bolted on: it nods with the throttle and brakes, and sinks and rises after the bike does. */
  private nod = 0
  private nodV = 0
  private sag = 0
  private sagV = 0

  constructor(kit: Kit, bike: Kit, private head: THREE.Vector3, skin: THREE.Material, hard: THREE.Material) {
    const at = (n: string) => {
      const p = bike.origin[`at_${n}`]
      if (!p) throw new Error(`The motorcycle does not say where its ${n} is`)
      return p
    }
    this.grip = at('grip')
    this.out = at('grip_end').clone().sub(this.grip).normalize()
    this.peg = at('peg')
    this.roll = at('roll').clone().add(v3(0, 0, -0.03))
    this.knee = at('knee').x
    this.drop = at('seat').clone().sub(v3(0, 0.812, -0.25)).add(SETTLE)
    const cut = tailor(kit)
    this.neck = cut.neck
    for (let i = 0; i < BONES; i++) {
      const b = new THREE.Bone()
      b.matrixAutoUpdate = false
      this.bones.push(b)
      this.group.add(b)
    }
    const skeleton = new THREE.Skeleton(this.bones, REST.map((m) => m.clone().invert()))
    const mesh = (g: THREE.BufferGeometry, m: THREE.Material) => {
      const o = new THREE.SkinnedMesh(g, m)
      o.bind(skeleton, new THREE.Matrix4())
      // Always beside the camera, and measuring a bent body costs more than drawing it.
      o.frustumCulled = false
      return o
    }
    const head_ = (m: THREE.Material) => new THREE.Mesh(cut.head, m)
    const limbs = mesh(cut.limbs, skin)
    limbs.name = 'rider'
    this.helmet = [head_(hard), head_(ghost)]
    this.helmet[0].name = 'rider_head'
    this.trunk = [mesh(cut.trunk, skin), this.helmet[0]]
    this.shade = [mesh(cut.trunk, ghost), this.helmet[1]]
    for (const o of [limbs, ...this.trunk]) o.receiveShadow = true
    for (const o of [limbs, ...this.trunk, ...this.shade]) {
      o.castShadow = true
      this.group.add(o)
    }
    this.show('all')
    // Upright or stretched out: tip the back until the arms are comfortably bent.
    const s = new THREE.Vector3()
    const wrist = this.grip.clone().add(v3(-0.03, 0.02, -0.108))
    const tip = v3(1, 0, 0)
    for (let i = 0; i < 40; i++) {
      s.copy(SHOULDER).add(SLACK).sub(CHEST).applyAxisAngle(tip, CURL * 2).add(CHEST).sub(WAIST).applyAxisAngle(tip, this.reach - CURL).add(WAIST).add(this.drop)
      this.reach = clamp(this.reach + (s.distanceTo(wrist) - EASY) * 0.8, -0.45, 0.4)
    }
  }

  /** All of the rider, only what they see of themselves, or nobody. */
  show(how: Showing) {
    this.how = how
    this.group.visible = how !== 'none'
    for (const o of this.trunk) o.visible = how === 'all'
    for (const o of this.shade) o.visible = how === 'eyes'
  }

  /** `bars` takes points on the handlebar, as modelled about the steering head, into the space the rider sits in. */
  pose(b: Bike, t: number, bars: THREE.Matrix4) {
    if (this.how === 'none') return
    const dt = clamp(t - this.last, 0, 0.1)
    this.last = t
    const eyes = this.how === 'eyes'
    const { box } = b
    const still = 1 - smoothstep(0.25, 1.4, b.v)
    if (box) {
      if (box !== this.box) this.kicks = box.kicks
      if (box.kicks !== this.kicks) {
        this.kicks = box.kicks
        const { said } = box
        // Standing, the boot has to come up off the road first.
        this.kicked = -0.13 * this.down
        this.kick = box.way * (said === 'none' ? 0.3 : said === 'crunch' || said === 'overrev' ? 0.55 : 1)
        this.jam = said === 'crunch' ? 1 : 0
      }
      this.kicked += dt
      const up = this.kicked < 0.55 ? 0 : still
      this.down += (up - this.down) * damp(up > this.down ? 7 : 22, dt)
      // The fingers are the rider's own: exactly as far as the trigger and the buttons say.
      this.clutch += (b.clutch - this.clutch) * damp(45, dt)
      this.brake += (b.braking - this.brake) * damp(45, dt)
      const x = this.kicked
      this.tap = smoothstep(0, 0.06, x) * (1 - smoothstep(0.13 + this.jam * 0.14, 0.27 + this.jam * 0.16, x))
      this.lever = this.tap * (this.kick + this.jam * 0.22 * Math.sin(t * 95))
      this.press = b.rear * 0.2
    } else {
      this.down += (still - this.down) * damp(still > this.down ? 7 : 10, dt)
      this.clutch += (Math.max(b.shift > 0 ? 1 : 0, still) - this.clutch) * damp(20, dt)
      this.brake += (Math.max(b.braking, still * 0.4) - this.brake) * damp(16, dt)
      this.tap += ((b.shift > 0 ? 1 : 0) - this.tap) * damp(18, dt)
      this.lever = this.tap * (1 - this.down)
      this.press = Math.max(b.braking * 0.16, b.lock * 0.2)
    }
    this.box = box

    // Shoulders and hips go to the inside of the bend, down out of the wind, up on rough ground, back under the brakes.
    const side = clamp(b.lean * 1.25 - b.leanRate * 0.12, -1, 1)
    const low = b.tuck - 0.5 * b.brace
    const tall = b.stand
    const idle = 1 - clamp(b.v / 3, 0, 1)
    // Two loose springs, stepped finely enough to stay calm at any frame rate.
    for (let left = dt; left > 1e-5; left -= 0.012) {
      const h = Math.min(left, 0.012)
      this.nodV += ((clamp(-b.accel * 0.011, -0.05, 0.075) - this.nod) * 70 - this.nodV * 9) * h
      this.nod += this.nodV * h
      this.sagV += ((b.heave - this.sag) * 160 - this.sagV * 11) * h
      this.sag += this.sagV * h
    }
    const float = clamp(this.sag - b.heave, -0.022, 0.022)
    const m = this.bones.map((o) => o.matrix)
    const pelvis = m[0].makeRotationFromEuler(E.set(-0.07 + low * 0.08, 0, -side * 0.09)).setPosition(PELVIS.x + this.drop.x + side * 0.05 + this.down * 0.015, PELVIS.y + this.drop.y + tall * 0.11 - Math.abs(side) * 0.006 + float * 0.35, PELVIS.z + this.drop.z + tall * 0.04 - b.brace * 0.02)
    const breath = Math.sin(t * 1.7) * 0.006
    const bend = this.reach + low * 0.3 + tall * 0.2 - b.pitch * 0.45 + clamp(b.v / 32, 0, 1) * 0.03 + breath + this.nod - float * 2 + Math.max(0, Math.abs(b.barAngle) - 0.12) * 0.35
    // The back rounds: the waist tips back and the chest comes forward over it. Up on the pegs it straightens.
    const curl = CURL * (1 - tall * 0.5) + low * 0.05 + breath
    const turn = b.barAngle * 0.7 + b.lean * 0.12
    const over = -side * 0.24 + Math.sin(t * 1.3) * 0.006 * idle
    const waist = m[1].makeRotationFromEuler(E.set(bend - curl, turn * 0.4, over * 0.55, 'YXZ'))
    waist.setPosition(A.copy(WAIST).sub(PELVIS).applyMatrix4(pelvis))
    const chest = m[3].makeRotationFromEuler(E.set(bend + curl, turn, over, 'YXZ'))
    chest.setPosition(A.copy(CHEST).sub(WAIST).applyMatrix4(waist))
    m[2].makeTranslation(this.roll)

    for (let k = 0; k < 2; k++) {
      const s = k ? -1 : 1
      const o = k ? RIGHT : LEFT
      // ---- the hand, closed round the grip wherever the bars have taken it
      const g = P.set(this.grip.x * s, this.grip.y, this.grip.z).sub(this.head).applyMatrix4(bars)
      const e = Q.set((this.grip.x + this.out.x) * s, this.grip.y + this.out.y, this.grip.z + this.out.z).sub(this.head).applyMatrix4(bars).sub(g)
      // Work in the mirror for the right hand, so both are left hands.
      g.x *= s
      e.x *= s
      U.set(0, 1, 0).addScaledVector(e, -e.y).normalize()
      const held = GRIP.makeBasis(e, U, V.crossVectors(e, U)).setPosition(g)
      // Opening the throttle rolls the wrist down; braking and the clutch lift it a touch.
      const twist = k ? b.throttle * (box ? 0.34 : 0.2) - this.brake * 0.05 : -this.clutch * 0.04
      // ---- the shoulder
      const shoulder = P
      if (eyes) shoulder.set(0.2 + side * s * 0.03, 1.11 + this.drop.y + tall * 0.1 - low * 0.05, -0.265 + this.drop.z + low * 0.1 - s * turn * 0.3)
      else {
        shoulder.copy(SHOULDER).add(SLACK).sub(CHEST)
        shoulder.x *= s
        shoulder.applyMatrix4(chest)
        shoulder.x *= s
      }
      // ---- hand and forearm fall into line. Bars sweep back, so nobody holds them square: the grip lies across
      // the palm, the fingers stay round it, and the hand bends towards the arm between knuckles and wrist.
      const hand = m[o + 2]
      const palm = m[o + 8]
      const wrist = W.copy(CUFF).applyMatrix4(held)
      // With the bars hard over, the near elbow tucks in and that hand turns further on its grip.
      C.copy(wrist).sub(shoulder)
      const hard = clamp(-Math.atan2(C.dot(e), C.dot(V)) - 0.5, 0, 0.8)
      const pole = HANGS.copy(HANG)
      pole.x -= hard * 1.3
      let far = 1
      for (let i = 0; i < 4; i++) {
        far = joint(J, H, shoulder, wrist, UPPER, FORE, pole)
        if (i === 3) break
        const f = C.copy(wrist).sub(J).normalize()
        const fx = f.x * e.x + f.y * e.y + f.z * e.z
        const fy = f.dot(U)
        const fz = f.dot(V)
        const yaw = Math.atan2(fx, fz)
        const dip = -Math.atan2(fy, Math.hypot(fx, fz))
        const yawed = clamp(yaw * 0.4, -0.18 - hard * 0.5, 0.18)
        const dipped = clamp(dip * 0.6, -0.24, 0.16)
        hand.copy(held).multiply(T.makeRotationY(yawed)).multiply(T.makeRotationX(dipped - twist))
        palm.copy(hand).multiply(T.makeTranslation(PALM)).multiply(T.makeRotationFromEuler(E.set(clamp(dip - dipped + twist * 0.5, -0.4, 0.4), clamp(yaw - yawed, -0.62, 0.5), 0, 'YXZ'))).multiply(T.makeTranslation(-PALM.x, -PALM.y, -PALM.z))
        wrist.copy(CUFF).applyMatrix4(palm)
      }
      const pull = k ? this.brake : this.clutch
      m[o + 3].copy(hand).multiply(T.makeTranslation(KNUCKLE)).multiply(T.makeRotationX(pull * 0.3 + twist * 0.7)).multiply(T.makeTranslation(-KNUCKLE.x, -KNUCKLE.y, -KNUCKLE.z))
      along(m[o], shoulder, J, H, far, eyes ? 0.8 : 1)
      along(m[o + 1], J, wrist, H, far, eyes ? 0.86 : 1)
      // The top of the sleeve is sewn to the jacket. With no jacket in sight it follows the arm.
      if (eyes) m[o + 7].multiplyMatrices(m[o], INTO_ARM)
      else {
        m[o + 7].copy(chest)
        if (k) mirrored(m[o + 7])
      }
      // ---- the leg
      const hip = P.copy(HIP).sub(PELVIS)
      hip.x *= s
      hip.applyMatrix4(pelvis)
      hip.x *= s
      const foot = k ? 0 : this.down
      const lift = Math.sin(foot * Math.PI) * 0.05
      const px = this.peg.x + foot * 0.165
      const py = lerp(this.peg.y, PEG.y - SOLE + foot * 0.014 - b.heave, foot) + lift
      const pz = this.peg.z - foot * 0.05
      const toe = k ? this.press : -(box ? this.lever : this.tap) * 0.28 * (1 - foot)
      m[o + 6].makeRotationX(toe).setPosition(px, py, pz)
      const ankle = W.copy(ANKLE).sub(PEG).applyMatrix4(m[o + 6])
      // Knees hold the tank; the inside one opens towards the bend.
      const want = this.knee + side * s * 0.05 + foot * 0.09 + tall * 0.01
      const way = C.copy(ankle).sub(hip).normalize()
      const reach = Math.min(hip.distanceTo(ankle), (THIGH + SHIN) * 0.985)
      const x = (THIGH * THIGH - SHIN * SHIN + reach * reach) / (2 * reach)
      const h = Math.sqrt(Math.max(1e-4, THIGH * THIGH - x * x))
      U.set(0, 0.3, 1).addScaledVector(way, -(0.3 * way.y + way.z)).normalize()
      V.crossVectors(way, U)
      if (V.x < 0) V.negate()
      const swing = clamp((want - hip.x - way.x * x - U.x * h * 0.9) / (h * Math.max(0.2, V.x)), -0.85, 0.85)
      U.multiplyScalar(Math.sqrt(1 - swing * swing)).addScaledVector(V, swing)
      const long = joint(J, H, hip, ankle, THIGH, SHIN, V.copy(U))
      along(m[o + 4], hip, J, H, long)
      along(m[o + 5], J, ankle, H, long)
      if (k) for (let i = 0; i < EACH; i++) mirrored(m[o + i])
    }
    for (const o of this.bones) o.matrixWorldNeedsUpdate = true

    // The head stays level and looks into the bend. Waiting, it looks about.
    this.glance += (this.down * Math.sin(t * 0.37) * Math.sin(t * 0.23 + 1) * 0.7 - this.glance) * damp(2, dt)
    for (const o of this.helmet) {
      o.position.copy(this.neck).sub(CHEST).applyMatrix4(chest)
      o.rotation.set(0.07 - b.pitch * 0.6 - b.tuck * 0.1 + this.nod * 0.5 - float * 1.5, clamp(b.k * 9, -0.5, 0.5) + this.glance, b.lean * 0.42, 'YXZ')
    }
  }
}
const E = new THREE.Euler()
const P = new THREE.Vector3()
const Q = new THREE.Vector3()
const U = new THREE.Vector3()
const V = new THREE.Vector3()
const W = new THREE.Vector3()
const J = new THREE.Vector3()
const H = new THREE.Vector3()
const T = new THREE.Matrix4()
const GRIP = new THREE.Matrix4()
const HANGS = new THREE.Vector3()
