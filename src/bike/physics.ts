import { clamp, damp, lerp, smoothstep, wrapAngle } from '../world/noise.ts'
import { newRoadPoint, type World } from '../world/World.ts'
import type { Controls } from '../core/input.ts'
import { NO_AIDS, type Aids, type DriveSpec } from './drive.ts'
import { Drivetrain } from './drivetrain.ts'
import type { BikeSpec } from './spec.ts'

const G = 9.81
export const LANE = 1.75
/** The rider can use the whole road and the gravel lip, no further. */
export const EDGE = 4.2
const GRAVEL = 3.55

/** Manual mode runs at this step whatever the screen does. */
const TICK = 1 / 120
/** What is drawn part-way between two of those steps. */
const DRAWN = ['s', 'd', 'psi', 'lean', 'barAngle', 'pitch', 'heave', 'lift', 'slide', 'wheel', 'wheelR'] as const

/** How high a speed breaker lifts a wheel that is `x` metres from the middle of it. */
export const humpAt = (x: number) => (Math.abs(x) < 0.9 ? 0.09 * Math.cos((Math.abs(x) / 0.9) * Math.PI * 0.5) ** 2 : 0)
/** How high the road itself lifts a wheel at `f` metres along it: patches and seams in good tar, stones and potholes where there are any. */
export const grainAt = (f: number, gravel: number, broken: number, rough: number) =>
  (Math.sin(f * 1.7) + Math.sin(f * 0.61 + 2) + 0.6 * Math.sin(f * 3.9)) * 0.0021
  + (gravel * Math.sin(f * 5.3) * 0.02 + broken * (Math.sin(f * 1.13) * 0.024 + Math.sin(f * 2.7 + 1) * 0.018)) * (1 - 0.5 * rough)

/** Rear brake alone: what it can do before the wheel locks, in m/s². */
const REAR = 3.4

/**
 * Arcade motorcycle in road coordinates: s along the road, d to the left of
 * centre, psi the heading relative to the road. The equations are the exact
 * Frenet form of free planar motion, so the bike steers freely, yet can never
 * leave the road or fall through it.
 *
 * On top of that sit an engine with a clutch, a torque curve and real gearing, a tyre at each end with its own share
 * of the weight, and springs under both.
 */
export class Bike {
  s = 0
  d = LANE
  psi = 0
  v = 0
  /** Path curvature actually being ridden, + left. */
  k = 0
  private kv = 0
  lean = 0
  leanRate = 0
  barAngle = 0
  pitch = 0
  private pitchV = 0
  heave = 0
  private heaveV = 0
  wheel = 0
  /** Turn of the back wheel, which can lock or spin on its own. */
  wheelR = 0
  /** The back tyre stepping out, in radians, + when the nose points left of where the bike is going. It always comes back. */
  slide = 0
  private slideV = 0
  /** Back wheel locked under braking, or spinning under power, 0-1. */
  lock = 0
  spin = 0
  /** A wheel off the ground, in radians: + the front, - the back. */
  lift = 0
  private liftV = 0
  /** Revs held against the brake, ready to go. */
  private wound = 0
  /** Labouring in too high a gear, 0-1. */
  lug = 0
  /** The rider down behind the clocks, up on the pegs, and braced on the bars, 0-1. */
  tuck = 0
  stand = 0
  brace = 0
  /** Where the rider is steering for: the curvature being asked of the bike. */
  aim = 0
  /** How hard something was just hit, m/s. Fades. */
  hit = 0
  /** Rain and snow on the road, 0-1, set from the weather. */
  slick = 0
  /** Changes gear only when told to. */
  manual = false
  /** Speed being held by itself, or 0. Any brake lets it go. */
  cruise = 0
  /** How fast it is safe to go for whatever is on the road ahead, and the line around it. */
  clear = Infinity
  /** On the last of the fuel the engine goes easy. */
  starved = false
  line = LANE
  gear = 0
  rpm = 1000
  shift = 0
  throttle = 0
  braking = 0
  rear = 0
  accel = 0
  steer = 0
  gravel = 0
  /** Broken tarmac under the wheels, 0-1. */
  broken = 0
  /** How much of the rough surface gets through the suspension. */
  rattle = 0
  scrape = 0
  crashed = 0
  distance = 0
  // World pose, refreshed every update.
  x = 0
  y = 0
  z = 0
  yaw = 0
  roadPitch = 0
  bank = 0
  /** Height of a speed breaker under the wheels, and how far it tips the bike. */
  private hump = 0
  private tip = 0
  private back = 0
  /** The engine, clutch and gearbox in Manual mode. Missing in the other modes, where the bike sees to them itself. */
  box: Drivetrain | null = null
  /** Help switched on for Manual. */
  aids: Aids = NO_AIDS
  /** Hill hold: the bike is being kept where it was stopped. */
  held = false
  /** How far the clutch is pulled, 0-1. */
  clutch = 0
  /** The brakes letting go and biting again to keep a wheel turning, 0-1. */
  abs = 0
  /** The back wheel skipping after a careless change down, 0-1. */
  hop = 0
  /** The rider's hand going to the clutch by itself, when traffic rather than the rider stops the bike. */
  private cover = 0
  /** Drive from the engine in the last step, m/s². */
  private push = 0
  private beat = 0
  private owed = 0
  private was = DRAWN.map(() => 0)
  private short = DRAWN.map(() => 0)
  private peak: number
  private p = newRoadPoint()
  private q = newRoadPoint()

  constructor(public spec: BikeSpec) {
    // The strongest pull of the engine in Nm, from its power and the shape of its torque.
    let best = 0
    for (let r = 0.3; r <= 1; r += 0.02) best = Math.max(best, this.torque(r) * r)
    this.peak = spec.power / (best * spec.redline * (Math.PI / 30))
  }

  /** Pull at a fraction of the red line: 1 at its best, softer either side. */
  private torque(revs: number) {
    const x = revs - this.spec.torque
    return x < 0 ? 1 - 0.42 * (x / this.spec.torque) ** 2 : Math.max(0.3, 1 - 2.2 * x * x)
  }

  place(world: World, s: number, v = 0) {
    this.s = s
    this.d = LANE
    this.psi = 0
    this.v = v
    world.at(s, this.p)
    this.k = this.p.k
    this.slideV = this.lock = this.spin = this.lift = this.liftV = this.wound = this.lug = this.hit = this.aim = 0
    this.kv = this.pitch = this.pitchV = this.heave = this.heaveV = this.steer = this.gravel = this.broken = this.rattle = this.slide = this.hump = this.tip = this.back = this.cruise = 0
    this.clear = Infinity
    this.line = LANE
    this.lean = Math.atan((v * v * this.k) / G)
    this.scrape = this.crashed = this.shift = 0
    this.gear = Math.min(this.gear, this.spec.gears.length - 1)
    this.push = this.hop = this.abs = this.cover = this.owed = 0
    this.held = false
    this.short.fill(0)
    this.box?.sync(v, this.gear + 1, this.spec.wheelRadius)
    this.pose(world)
  }

  /** The self-riding line: keep left, slow for what is coming, lean gently. */
  autopilot(world: World, out: Controls, cruise = 15.5) {
    let limit = cruise * (1 - 0.34 * world.broken(this.s + 12) * (1 - this.spec.rough))
    for (let a = 0; a < 110; a += 6) {
      world.at(this.s + a, this.q)
      const corner = Math.sqrt(4.3 / Math.max(1e-4, Math.abs(this.q.k)))
      limit = Math.min(limit, Math.sqrt(corner * corner + 2 * 1.9 * Math.max(0, a - 4)))
    }
    for (const at of world.bumps) {
      const gap = at - this.s
      if (gap > -3 && gap < 90) limit = Math.min(limit, Math.sqrt(27 + 2 * 1.7 * Math.max(0, gap - 3)))
    }
    limit = Math.min(limit, this.clear * 0.97)
    const dv = limit - this.v
    out.throttle = clamp(dv * 0.35 + 0.16, 0, 0.8)
    out.brake = clamp(-dv * 0.22 - 0.06, 0, 0.6)
    if (limit < 0.3) out.throttle = 0
    out.steer = 0
    out.rear = 0
    out.back = false
    out.horn = false
  }

  /** Moves the bike along and across the road, as when something pushes it. */
  nudge(world: World, ds: number, dd: number) {
    this.s += ds
    this.d = clamp(this.d + dd, -EDGE, EDGE)
    this.pose(world)
  }

  /** Runs into something at `into` m/s; vx, vz is the speed that is left, in the world. */
  knock(into: number, vx: number, vz: number) {
    const left = Math.hypot(vx, vz)
    const off = left > 0.6 ? wrapAngle(Math.atan2(vx, vz) - this.yaw) : 0
    // Nose first it stops, or is pushed back. At a glance it is turned along the side.
    this.v = Math.abs(off) > 1.4 ? Math.max(-1, -left * 0.3) : left * Math.cos(off)
    if (Math.abs(off) < 1.4) {
      this.psi = clamp(this.psi + clamp(off, -0.35, 0.35), -1.2, 1.2)
      this.yaw += clamp(off, -0.35, 0.35)
      if (off * this.k < 0) this.k = this.kv = 0
    }
    if (into < 0.25) return
    this.scrape = Math.max(this.scrape, clamp(into / 4, 0.1, 1))
    this.pitchV += clamp(into, 0, 5) * 0.12
    this.hit = Math.max(this.hit, into)
    this.cruise = 0
    if (into > 8) this.crashed = 1e-6
  }

  /** Up or down one gear by hand. Refuses anything that would burst the engine. */
  change(by: 1 | -1) {
    const to = clamp(this.gear + by, 0, this.spec.gears.length - 1)
    if (to === this.gear || (this.v / (2 * Math.PI * this.spec.wheelRadius)) * 60 * this.spec.gears[to] > this.spec.redline * 1.04) return
    this.gear = to
    this.shift = this.spec.shift * (by > 0 ? 1 : 0.67)
  }

  /** Gives the engine over to the rider's own clutch and gear lever, or with null takes it back. Smooth at any speed. */
  handOver(to: DriveSpec | null) {
    if ((this.box?.spec ?? null) === to) return
    if (this.box) {
      this.gear = clamp(this.box.gear - 1, 0, this.spec.gears.length - 1)
      this.shift = this.clutch = this.abs = this.hop = this.push = this.cover = 0
      this.short.fill(0)
    }
    this.box = to && new Drivetrain(to)
    this.box?.sync(this.v, this.gear + 1, this.spec.wheelRadius)
    this.held = false
    this.cruise = this.wound = this.owed = 0
  }

  /** Holds this speed, or lets go of it. */
  hold() {
    this.cruise = this.cruise ? 0 : Math.max(5, this.v)
  }

  update(dt: number, input: Controls, world: World, auto: boolean, assist: number) {
    if (this.crashed > 0) {
      this.crashed += dt
      this.v *= Math.exp(-4 * dt)
      this.lean += (Math.sign(this.lean || 1) * 1.15 - this.lean) * damp(5, dt)
      this.s += this.v * dt
      this.pose(world)
      return
    }
    if (this.box && !auto) {
      // Take back what was held over for the picture. Anything that moved the bike in between still counts.
      DRAWN.forEach((f, i) => (this[f] += this.short[i]))
      this.owed += dt
      while (this.owed >= TICK) {
        this.owed -= TICK
        DRAWN.forEach((f, i) => (this.was[i] = this[f]))
        this.step(TICK, input, world, false, assist)
      }
      const late = 1 - this.owed / TICK
      DRAWN.forEach((f, i) => {
        const moved = this[f] - this.was[i]
        // A wheel that has just come round again is left where it is.
        this.short[i] = Math.abs(moved) > 3 ? 0 : moved * late
        this[f] -= this.short[i]
      })
      this.pose(world)
      return
    }
    const n = Math.max(1, Math.ceil(dt * 120))
    const h = dt / n
    for (let i = 0; i < n; i++) this.step(h, input, world, auto, assist)
    this.pose(world)
  }

  /**
   * Manual mode: the engine through the clutch, both brakes, and the slope as it really is.
   * `mu` is the grip there is, `share` what the bend leaves of it, `hold` what the back tyre can push with, all m/s².
   */
  private byHand(h: number, box: Drivetrain, input: Controls, world: World, mu: number, share: number, loose: number, hold: number) {
    const sp = this.spec
    const { spec } = box
    const v = this.v
    this.beat = (this.beat + h) % 1

    // ---- brakes: most of it from the front, and both let go for a moment rather than lock
    const firm = 1 - 0.35 * loose
    const wanted = [spec.front * this.braking, spec.rear * this.rear]
    // Weight goes forward under the brakes, so the back has less to hold with.
    const most = [mu * 0.7 * share * firm, Math.max(0.5, mu * 0.37 * share * firm - 0.1 * wanted[0])]
    const pulse = 0.86 + 0.1 * Math.sin(this.beat * 2 * Math.PI * 13)
    const moving = Math.abs(v) > 1.5
    const over = moving && (wanted[0] > most[0] || wanted[1] > most[1])
    const [front, rear] = wanted.map((x, i) => (moving && x > most[i] ? most[i] * pulse : x))
    this.abs += ((over ? 1 : 0) - this.abs) * damp(over ? 30 : 10, h)
    const brakes = front + rear

    // ---- everything that pushes, and everything that only holds back
    const road = this.p
    const slope = -G * (road.grade / Math.hypot(1, road.grade)) * Math.cos(this.psi) - sp.drag * v * Math.abs(v) * (1 - 0.22 * this.tuck)
    let grip = 0.14 + brakes + this.rattle * (0.6 + v * v * 0.011) + world.wading(this.s) * (0.4 + Math.abs(v) * 0.16) + Math.abs(this.k) * v * v * 0.055
    // Hill hold takes over from the brake, and lets go as soon as the clutch can carry the bike.
    if (Math.abs(v) < 0.04 && brakes > 0.4 && slope < -0.15) this.held = this.aids.hill
    if (this.held && (this.push > -slope || Math.abs(v) > 0.3 || input.back)) this.held = false
    if (this.held) grip += 4
    // Rolling backwards, the rider's boots come down.
    if (v < -1.2) grip += (-1.2 - v) * 1.6
    const stop = Math.abs(v) > 0.01 ? -Math.sign(v) * grip : -clamp(v / h + slope, -grip, grip)

    // ---- the engine
    const minded = v > this.clear - 0.3 && this.clear < 4 && Math.abs(box.gearboxRpm) < spec.idle * 1.5
    // It stays there until the rider moves off or takes the lever back.
    if (minded) this.cover = Math.min(1, this.cover + h * 8)
    else if ((input.clutch ?? 0) > 0.9) this.cover = 0
    else if (this.throttle > 0.05 || Math.abs(v) > 1) this.cover = Math.max(0, this.cover - h / 1.6)
    this.clutch = Math.max(input.clutch ?? 0, this.cover)
    box.aids = this.aids
    const drive = box.step(h, this.throttle, this.clutch, { v, other: slope + stop, push: Math.max(0.5, hold), hold: Math.max(0.4, mu * 0.41 * share * firm - 0.6 * rear) }, sp.wheelRadius)
    this.push = drive
    // The fingers go with it.
    this.clutch = Math.max(this.clutch, box.saving)
    this.rpm = box.rpm
    this.gear = Math.max(0, box.gear - 1)
    this.shift = box.shifting
    this.lug = box.lug
    this.spin += (Math.max(0, box.skid) - this.spin) * damp(box.skid > this.spin ? 12 : 7, h)
    this.hop += (Math.max(0, -box.skid) - this.hop) * damp(-box.skid > this.hop ? 25 : 9, h)
    this.lock = this.hop * 0.75
    // The skipping wheel is felt through the seat.
    this.heaveV += this.hop * Math.sin(this.beat * 2 * Math.PI * 8) * 55 * h
    this.pitchV -= this.hop * Math.sin(this.beat * 2 * Math.PI * 8) * 45 * h

    const free = v + (slope + drive) * h
    let next = Math.abs(free) <= grip * h ? 0 : free - Math.sign(free) * grip * h
    // Something is in the way: the rider's own good sense, in every mode.
    if (v > this.clear) next = Math.min(next, Math.max(0, v - 9 * h, v + (this.clear - v) * 8 * h))
    else if (next > this.clear) next = Math.max(0, v, this.clear)
    // Walking it backwards, once it has stood still for a moment with nothing driving it.
    this.back = input.back && box.free && v < 0.05 && v > -1 && this.throttle < 0.04 && brakes < 0.3 ? this.back + h : 0
    if (this.back > 0.35) next = v - (v + 0.9) * damp(3, h)
    this.accel += ((next - v) / h - this.accel) * damp(20, h)
    this.v = next
    return { drive, brakes }
  }

  private step(h: number, input: Controls, world: World, auto: boolean, assist: number) {
    const sp = this.spec
    const v = this.v
    world.at(this.s, this.p)
    const road = this.p

    // ---- engine and gearbox
    const box = auto ? null : this.box
    const rearInput = input.rear ?? 0
    if (auto || input.brake > 0.1 || rearInput > 0.1) this.cruise = 0
    let twist = this.cruise ? Math.max(input.throttle, clamp((this.cruise - v) * 0.5 + 0.2 + road.grade * 4, 0, 1)) : input.throttle
    if (this.starved) twist *= 0.55
    // Rolling on by hand sets a new speed to hold.
    if (this.cruise && input.throttle > 0.3) this.cruise = Math.max(this.cruise, v)
    // By hand the controls are already a hand's movement, so they reach the engine at once.
    this.throttle += (twist - this.throttle) * damp(box ? 28 : twist > this.throttle ? 7 : 11, h)
    this.braking += (input.brake - this.braking) * damp(box ? 30 : 9, h)
    this.rear += (rearInput - this.rear) * damp(box ? 30 : 16, h)
    let drive = box ? this.push : 0
    let clutch = 1
    let revs = 0
    let held = false
    if (!box) {
      const cornered = Math.min(1, (Math.abs(this.k) * v * v) / sp.grip)
      const wheelRpm = ((Math.abs(v) * (1 + 0.5 * this.spin)) / (2 * Math.PI * sp.wheelRadius)) * 60
      const rpmIn = (g: number) => wheelRpm * sp.gears[g]
      if (this.shift > 0) this.shift = Math.max(0, this.shift - h)
      else if (!this.manual || auto) {
        // A good rider does not change up in the middle of a bend.
        const up = lerp(0.52, 0.86, Math.max(this.throttle, cornered > 0.45 && this.throttle > 0.3 ? 0.9 : 0)) * sp.redline
        // Going down through the box for a bend keeps the engine helping the brakes.
        const down = lerp(0.27, 0.48, Math.max(this.throttle, this.braking * 0.9)) * sp.redline
        if (this.gear < sp.gears.length - 1 && rpmIn(this.gear) > up) {
          this.gear++
          this.shift = sp.shift
        } else if (this.gear > 0 && rpmIn(this.gear) < down && rpmIn(this.gear - 1) < up * 0.94) {
          this.gear--
          this.shift = sp.shift * 0.67
        }
      }
      // Below walking pace in the low gears the clutch slips, and the revs answer the hand instead of the road.
      held = !auto && Math.abs(v) < 0.5 && this.throttle > 0.3 && Math.max(this.braking, this.rear) > 0.4
      this.wound = held ? Math.min(1, this.wound + h * 1.8) : Math.max(0, this.wound - h * 1.5)
      const bite = (this.gear < 2 ? 1 - this.gear * 0.45 : 0) * lerp(sp.idle, (0.46 + 0.2 * this.wound) * sp.redline, this.throttle)
      const rpmGoal = Math.max(sp.idle, rpmIn(this.gear), bite)
      this.rpm += (rpmGoal - this.rpm) * damp(this.shift > 0 ? 10 : 7 + 15 * sp.flywheel, h)
      clutch = this.shift > 0 ? 0.08 : 1
      revs = this.rpm / sp.redline
      // Too high a gear and it shudders and barely pulls; too low a one and it runs into the limiter.
      const lugged = this.gear > 0 && !auto ? (1 - smoothstep(sp.idle * 1.05, sp.idle * 1.75, rpmIn(this.gear))) * this.throttle : 0
      this.lug += (lugged - this.lug) * damp(8, h)
      const limiter = this.manual ? smoothstep(1.05, 0.99, revs) : 1
      const newton = this.peak * this.torque(revs) * (sp.gears[this.gear] / (sp.wheelRadius * sp.mass)) * 1.06
      drive = this.throttle * clutch * limiter * (1 - 0.6 * lugged) * Math.min(sp.maxAccel, newton)
      if (held) drive = 0
      else drive *= 1 + 0.5 * this.wound
    }

    // ---- what each tyre can hold
    world.at(this.s + 4, this.q)
    const crest = this.q.grade
    world.at(this.s - 4, this.q)
    // Light over a crest, heavy through a dip.
    const load = clamp(1 + (v * v * (crest - this.q.grade)) / (8 * G), 0.6, 1.35)
    const surface = (1 - 0.3 * this.rattle) * (1 - 0.24 * this.slick) * Math.sqrt(load)
    const mu = sp.grip * surface
    const cornering = Math.min(1, (Math.abs(this.k) * v * v) / mu)
    const loose = Math.max(this.gravel * 0.9, this.broken * 0.45, this.slick * 0.6) * (1 - 0.45 * sp.rough)
    const share = Math.sqrt(1 - 0.62 * cornering * cornering)
    // Power moves the weight back onto the driven wheel, but a loose road gives it little to push on.
    const hold = mu * (1 - 0.5 * loose) * (0.62 + (0.4 * drive) / G) * Math.sqrt(1 - 0.45 * cornering * cornering)
    if (!box) {
      const spun = clamp((drive - hold) / 1.6, 0, 1) * smoothstep(0.02, 0.2, loose)
      this.spin += (spun - this.spin) * damp(spun > this.spin ? 9 : 6, h)
      if (loose > 0.02) drive = Math.min(drive, hold)
    }
    let brakes: number
    if (box) {
      const done = this.byHand(h, box, input, world, mu, share, loose, hold)
      drive = done.drive
      brakes = done.brakes
    } else {
      // Tyres hold only so much: what a bend is using, the brakes cannot have.
      brakes = Math.min(sp.brake, mu * 0.95) * share * this.braking
      // The back brake alone is weaker, and locks the wheel.
      const locked = smoothstep(0.45, 0.85, this.rear) * smoothstep(1, 2.5, v)
      this.lock += (locked - this.lock) * damp(locked > this.lock ? 14 : 9, h)
      const drag = REAR * Math.min(1, surface) * this.rear * (1 - 0.8 * Math.min(1, brakes / 7))
      let a = drive
      a -= sp.drag * v * v * (1 - 0.22 * this.tuck)
      a -= G * road.grade * 0.55
      if (v > 0.05) {
        // Shut the throttle and the engine holds the bike back, most in a low gear.
        a -= 0.14 + (1 - this.throttle) * clutch * (0.12 + 0.26 * this.peak * revs * revs * (sp.gears[this.gear] / (sp.wheelRadius * sp.mass)) + 0.008 * v)
        a -= brakes + drag
        a -= this.rattle * (1.5 + v * v * 0.011)
        // A stream over the road drags at the wheels.
        a -= world.wading(this.s) * (0.4 + v * 0.16)
        // Tyres scrub speed when leaned hard.
        a -= Math.abs(this.k) * v * v * 0.055
      }
      // Something is in the way: the rider's own good sense, in every mode.
      if (v > this.clear) a = Math.min(a, Math.max(-9, (this.clear - v) * 8))
      let v1 = Math.max(0, v + a * h)
      // A foot on the brake: a parked bike does not wander off down the hill.
      if (v < 0.25 && (this.throttle < 0.04 || held)) v1 = 0
      // Walking it backwards, once it has stood still for a moment.
      this.back = input.back && !auto && v < 0.05 && this.throttle < 0.04 ? this.back + h : 0
      if (this.back > 0.35) v1 = v - (v + 0.9) * damp(3, h)
      else if (v < 0) v1 = v > -0.03 ? 0 : v - v * damp(8, h)
      const felt = (v1 - v) / h
      this.accel += (felt - this.accel) * damp(14, h)
      this.v = v1
    }

    // ---- steering
    const ahead = 0.16 * v
    world.at(this.s + ahead, this.q)
    const roadK = this.q.k / Math.max(0.4, 1 - this.q.k * this.d)
    const attack = lerp(4.2, 2.3, smoothstep(5, 24, v)) * sp.flick
    // A touch of a key tips the bike in at once; holding it leans further and further over.
    const easing = Math.sign(input.steer) !== Math.sign(this.steer) || Math.abs(input.steer) < Math.abs(this.steer)
    // From one side straight to the other the rider throws the bike across.
    // A stick or a thumb says exactly how far, so there is nothing to guess: the bike goes there at once.
    const rate = input.analog ? 6.5 * sp.flick : easing ? 5.4 + 2.4 * sp.flick * Math.min(1, Math.abs(input.steer)) : Math.abs(this.steer) < 0.36 ? attack * 1.9 : attack * (0.46 - 0.12 * sp.flick)
    this.steer += clamp(input.steer - this.steer, -rate * h, rate * h)
    // Hard braking uses up grip too, so the bike stands up and runs wide until the brakes come off.
    const spare = Math.sqrt(1 - Math.min(0.62, ((brakes / mu) * 0.95) ** 2))
    // At walking pace the bars go all the way round.
    const cap = Math.min(lerp(1 / 3, 1 / 5.5, smoothstep(2, 7, v)), (mu * spare) / Math.max(9, v * v))
    // With cornering help switched off nothing but the rider steers: no friendly bike,
    // no straightening up along the road, no nudge back from the edge.
    const guided = auto ? 1 : smoothstep(0, 0.15, assist)
    // A friendly bike quietly does more of the cornering.
    const help = Math.min(0.92, assist + sp.ease * 0.2 * guided)
    let want: number
    if (auto) {
      const line = this.line + clamp(this.q.k * 14, -0.55, 0.45)
      want = roadK - 0.013 * (this.d - line) - 0.225 * this.psi
    } else {
      const s = this.steer
      const press = Math.sign(s) * Math.abs(s) ** 1.15
      const hands = 1 - Math.min(1, Math.abs(s) * 1.4)
      // Hands off, the bike stands up and lines itself with the road.
      // Rolling backwards the bars work the other way about.
      const upright = Math.min(0.26, (1.05 + 1.3 * help) / Math.max(4, v)) * guided * (box && v < 0 ? -1 : 1)
      // Steering softens as the bike starts to cross the road quickly. In a bend the
      // heading stays near the road's, so full lean is always there when needed.
      const across = v * Math.sin(this.psi) * Math.sign(s)
      const most = lerp(5.2, 2.2, help)
      const give = 1 - smoothstep(most * 0.35, most, across) * guided
      // The help follows the road only as far as the rider goes along with it.
      const along = smoothstep(-0.1, 0.5, s * Math.sign(roadK)) * Math.min(1, Math.abs(roadK) * 60)
      const follow = roadK * help * lerp(0.72, 1, along)
      // A steady hand on the throttle holds the line. Opening it hard runs wide; easing the brakes in pulls it tighter.
      const line = 1 - 0.2 * cornering * Math.max(0, this.throttle - 0.55) / 0.45 + 0.17 * cornering * (this.braking > 0.05 ? 1 - this.braking : 0)
      // With the back wheel locked or spinning the bike pivots into the turn.
      const pivot = 1 + Math.min(0.45, 1.3 * Math.max(0, this.slide * Math.sign(s)))
      want = press * give * cap * 0.92 * line * pivot + follow - this.psi * upright * Math.max(hands, 1 - give)
    }
    // Lean the rider back in before the shoulder rather than bouncing off it.
    const over = Math.abs(this.d) - 3.2
    if (over > 0) want -= (Math.sign(this.d) * over * 0.022 + this.psi * over * 0.09) * guided
    want = clamp(want, -cap * 1.15, cap * 1.15)
    this.aim = want
    const w = sp.agility * lerp(1.06, 0.86, smoothstep(8, 28, v)) * (auto ? 1.25 : lerp(1.3, 1, Math.abs(this.steer)))
    this.kv += (w * w * (want - this.k) - 2 * 0.92 * w * this.kv) * h
    this.k += this.kv * h

    // Barely moving, with something in the way, the rider paddles the bike round it.
    const toward = auto ? (Math.abs(this.line - this.d) > 0.15 ? clamp((this.line - this.d) * 1.5, -1, 1) : 0) : input.steer
    if (Math.abs(this.v) < 1.6 && this.clear < 2 && (this.throttle > 0.04 || input.back) && (Math.abs(toward) > 0.1 || (this.clear < 1 && Math.abs(this.psi) > 0.1))) {
      const push = toward * (1 - Math.abs(this.v) / 1.6) * h
      // Pushed along the way the front wheel points as well.
      const walk = auto ? 0 : 0.8 * Math.sin(this.psi) * (input.back ? 0 : 1) * h
      this.d = clamp(this.d + 0.6 * push + walk, -EDGE, EDGE)
      if (!auto) this.psi = clamp(this.psi + (input.back ? -0.5 : 1.2) * push, -0.8, 0.8)
    }

    // ---- motion in road coordinates
    const denom = Math.max(0.3, 1 - road.k * this.d)
    const ds = (this.v * Math.cos(this.psi)) / denom
    this.s += ds * h
    this.d += this.v * Math.sin(this.psi) * h
    // Against how far the road really turned under the wheels. Its curvature is stored half a sample
    // out of step with its heading, enough to swing the bike four degrees at every hairpin.
    const turned = world.at(this.s, this.q).th - road.th
    this.psi = clamp(wrapAngle(this.psi + this.k * this.v * h - turned), -1.2, 1.2)
    this.distance += Math.max(0, this.v) * h

    // ---- edges
    this.gravel = smoothstep(GRAVEL, GRAVEL + 0.4, Math.abs(this.d))
    this.broken = world.broken(this.s) * (1 - this.gravel)
    this.rattle = Math.max(this.gravel, this.broken * 0.8) * (1 - 0.85 * sp.rough)
    this.scrape *= Math.exp(-5 * h)
    // Asking too much of the back tyre swings it out: too much power on a loose road, or the wheel locked by the brake.
    const bend = Math.abs(this.k) > 0.003 ? Math.sign(this.k) : Math.sign(this.psi) || 1
    const asked = Math.hypot(Math.abs(this.k) * this.v * this.v, Math.max(brakes, drive)) / Math.max(1, mu * (1 - 0.35 * loose))
    const power = (smoothstep(0.62, 1.15, asked) * loose * 0.3 + this.spin * 0.22) * smoothstep(0.004, 0.02, Math.abs(this.k))
    const skid = this.lock * (0.05 + 0.42 * Math.min(1, Math.abs(this.steer) + Math.abs(this.k) * 6)) * (1 - 0.25 * sp.rough * loose)
    const out = clamp(bend * Math.max(power, skid) * smoothstep(2, 7, this.v), -0.5, 0.5)
    // It swings, overshoots a little and settles, like the weight it is.
    this.slideV += (56 * (out - this.slide) - 9.5 * this.slideV) * h
    this.slide += this.slideV * h
    this.v *= Math.exp(-Math.abs(this.slide) * 1.1 * h)
    // Pegs touch down at the limit.
    const peg = smoothstep(0.7, 0.8, Math.abs(this.lean) - (sp.grip - 8.8) * 0.05) * smoothstep(5, 9, this.v)
    this.scrape = Math.max(this.scrape, peg * 0.3)
    this.hit *= Math.exp(-6 * h)
    if (Math.abs(this.d) > EDGE) {
      const side = Math.sign(this.d)
      const into = this.v * Math.sin(this.psi) * side
      this.d = side * EDGE
      if (into > 7.5) {
        this.crashed = 1e-6
        return
      }
      if (into > 0) {
        this.psi *= -0.12
        this.v *= 1 - clamp(into * 0.05, 0, 0.3)
        this.scrape = Math.max(this.scrape, clamp(into / 3, 0.15, 1))
        this.k += -side * 0.012
      }
      this.v *= Math.exp(-0.5 * h)
    }

    // ---- body language
    const leanGoal = Math.atan((this.v * this.v * this.k) / G) * 1.06
    const before = this.lean
    this.lean += (leanGoal - this.lean) * damp(15, h)
    this.leanRate += ((this.lean - before) / h - this.leanRate) * damp(18, h)
    // At speed the bars push the opposite way as the bike tips in.
    const geometric = Math.atan(sp.wheelbase * this.k) * 1.35
    const counter = -this.leanRate * 0.13 * smoothstep(5, 14, this.v) - this.slide * 0.9
    // At a walk the bars are never quite still.
    const teeter = Math.sin(this.distance * 2.3) * 0.05 * smoothstep(0.3, 1, Math.abs(this.v)) * (1 - smoothstep(1.5, 4, Math.abs(this.v)))
    this.barAngle += (clamp(geometric + counter + teeter, -0.6, 0.6) - this.barAngle) * damp(16, h)

    // Hard on the power from a standing start the front goes light; hard on the brakes the back does.
    const rise = box ? drive - box.spec.light : drive - 6.1 + 0.8 * this.wound
    const dip = brakes - 7.3 * (1 - 0.3 * smoothstep(18, 8, this.v))
    const upright2 = 1 - Math.min(1, Math.abs(this.lean) * 2.5)
    const lifted = (rise > 0 && (box || this.wound > 0.02) ? Math.min(box ? 0.15 : 0.2, rise * 0.06) : dip > 0 && this.v > 2 ? -Math.min(0.085, dip * 0.05) : 0) * upright2
    this.liftV += (60 * (lifted - this.lift) - 13 * this.liftV) * h
    this.lift += this.liftV * h

    // ---- springs: each wheel follows its own piece of road, and the weight above is slow to follow
    const pitchGoal = clamp(-this.accel * sp.dive * 1.2, -0.085, 0.125)
    const up = (at: number) => humpAt(world.bumpAt(at))
    const coarse = (f: number) => grainAt(f, this.gravel, this.broken, sp.rough)
    const ahead2 = this.s + sp.wheelbase / 2
    const behind = this.s - sp.wheelbase / 2
    const hf = up(ahead2)
    const hr = up(behind)
    const rf = coarse(ahead2)
    const rr = coarse(behind)
    this.pitchV += (130 * (pitchGoal - ((rf - rr) / sp.wheelbase) * 0.7 - this.pitch) - 12 * this.pitchV) * h
    this.pitch += this.pitchV * h
    const hump = (hf + hr) / 2
    const tip = (hf - hr) / sp.wheelbase
    const soak = 0.45 + 0.4 * sp.rough
    this.heave -= (hump - this.hump) * soak
    this.pitch += (tip - this.tip) * soak
    this.hump = hump
    this.tip = tip
    // Pressed down by a bend or a dip, floating over a crest.
    const press2 = -Math.abs(this.k) * this.v * this.v * 0.0036 - (load - 1) * 0.05
    this.heaveV += (240 * ((rf + rr) / 2 + press2 - this.heave) - 15 * this.heaveV) * h
    this.heave += this.heaveV * h

    // ---- the rider
    const calm = this.throttle > 0.75 && !auto && Math.abs(this.lean) < 0.3
    this.tuck += ((calm ? smoothstep(17, 25, this.v) : 0) - this.tuck) * damp(2.2, h)
    this.stand += (Math.max(this.broken, this.gravel * 0.7, hump > 0.01 ? 1 : 0) * smoothstep(3, 7, this.v) - this.stand) * damp(4, h)
    this.brace += (Math.min(1, brakes / 8) - this.brace) * damp(7, h)
    this.wheel = (this.wheel + (this.v / sp.wheelRadius) * h) % (Math.PI * 2)
    this.wheelR = (this.wheelR + (this.v / sp.wheelRadius) * (1 - this.lock) * (1 + 1.4 * this.spin) * h + (this.v < 1 ? this.spin * 20 * h : 0)) % (Math.PI * 2)
  }

  private pose(world: World) {
    const p = world.at(this.s, this.p)
    this.x = p.x + Math.cos(p.th) * this.d
    this.z = p.z - Math.sin(p.th) * this.d
    this.y = p.y - p.bank * this.d - Math.max(0, Math.abs(this.d) - 3.5) * 0.05 + this.hump
    this.yaw = p.th + this.psi
    this.roadPitch = Math.atan(p.grade * Math.cos(this.psi) + p.bank * Math.sin(this.psi) + this.tip)
    this.bank = p.bank
  }

  get speedKmh() {
    return this.v * 3.6
  }
}
