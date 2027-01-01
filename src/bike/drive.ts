import type { BikeId } from './spec.ts'

/**
 * Everything Manual mode knows about one bike's engine, clutch, gearbox and brakes. Easy and Semi never read this file.
 * Published figures are the starting point; anything marked "feel" was tuned by riding.
 */
export interface DriveSpec {
  // ---- engine
  /** Full-throttle pull at the crank: [rpm, Nm], rising in rpm. */
  torque: [rpm: number, nm: number][]
  idle: number
  /** The limiter cuts in here. */
  redline: number
  /** Below this the engine cannot keep itself turning. */
  stall: number
  /** Crank and flywheel, kg m². Bigger revs slower, and is harder to stall. */
  inertia: number
  /** What the idle control can add on its own to hold off a stall, Nm. Bigger forgives a clumsier clutch. */
  idleHelp: number
  /** Drag of the engine with the throttle shut, Nm: at rest, and what the red line adds. This is the engine braking. */
  braking: [rest: number, atRedline: number]
  /** Too high a gear: it starts to shudder at the second figure and has all but given up at the first. */
  lug: [worst: number, starts: number]
  /** Throttle trigger to throttle opening. 1 is straight, above 1 is gentler at the start. */
  throttleCurve: number

  // ---- clutch
  clutch: {
    /** Trigger travel where it begins to bite, coming back from fully pulled, and where it is fully home. 0 is let go, 1 is pulled. */
    bite: number
    home: number
    /** Shape of the friction zone. 1 is even; higher is softer where it first bites. */
    curve: number
    /** The most it can carry, Nm. Has to be well above the engine's best torque, or it slips under power. */
    capacity: number
    /** How much of that it carries against the engine braking, 0-1. Below 1 is a slipper clutch. */
    slipper: number
  }

  // ---- gearbox
  /** Gear ratios from first up, then crank to clutch, then the chain. */
  gears: number[]
  primary: number
  final: number
  /** Seconds the drive is broken during a change. */
  shift: number

  // ---- chassis
  /** Bike and rider, kg. */
  mass: number
  /** Best braking from each end on dry road, m/s². */
  front: number
  rear: number
  /** Drive, m/s², at which the front wheel starts to come up. */
  light: number
}

export const DRIVE: Record<BikeId, DriveSpec> = {
  // 27 Nm at 4000, 20.2 bhp at 6100, idle 1050: Royal Enfield. Ratios from their Goan Classic, which has the same engine.
  classic350: {
    torque: [[0, 0], [400, 10], [800, 18.5], [1200, 22], [2000, 24.5], [3000, 26.4], [4000, 27], [5000, 25.6], [6100, 23.6], [6800, 19]],
    idle: 1050, redline: 6300, stall: 480, inertia: 0.055, idleHelp: 12, braking: [5, 10], lug: [650, 1500], throttleCurve: 1.65,
    clutch: { bite: 0.67, home: 0.33, curve: 1.4, capacity: 34, slipper: 1 },
    gears: [2.615, 1.706, 1.3, 1.04, 0.875], primary: 2.313, final: 2.8, shift: 0.14,
    mass: 285, front: 5.7, rear: 2.5, light: 4.6,
  },
  // 26.84 Nm and 27 bhp from 295 cc: Jawa. No gearing is published, so the ratios are feel: short, close, and asking for revs.
  jawa42: {
    torque: [[0, 0], [500, 8], [1000, 14.5], [2000, 19], [3000, 21.8], [4000, 24.4], [5200, 26.8], [6500, 26], [7600, 23.5], [8400, 18]],
    idle: 1250, redline: 7900, stall: 600, inertia: 0.03, idleHelp: 7.5, braking: [4.2, 9], lug: [900, 2300], throttleCurve: 1.75,
    clutch: { bite: 0.66, home: 0.33, curve: 1.6, capacity: 31, slipper: 0.9 },
    gears: [2.75, 1.81, 1.39, 1.14, 0.97, 0.865], primary: 2.75, final: 2.78, shift: 0.11,
    mass: 258, front: 6, rear: 2.6, light: 4.8,
  },
  // 30 Nm at 3000 and 20.8 bhp at 5500: Honda. Final drive 2.5; the rest of the gearing is feel, a little taller than the Classic's.
  cb350: {
    torque: [[0, 0], [400, 12], [800, 21.5], [1500, 27], [3000, 30], [4500, 28.8], [5500, 26.8], [6500, 21]],
    idle: 1100, redline: 6300, stall: 480, inertia: 0.05, idleHelp: 14, braking: [4.5, 8.5], lug: [650, 1450], throttleCurve: 1.75,
    clutch: { bite: 0.69, home: 0.29, curve: 1.75, capacity: 36, slipper: 0.7 },
    gears: [2.62, 1.73, 1.3, 1.04, 0.865], primary: 2.5, final: 2.5, shift: 0.12,
    mass: 270, front: 5.8, rear: 2.6, light: 4.8,
  },
  // 40 Nm at 5500, 40 PS at 8000, idle 1300: Royal Enfield. Ratios as listed for the Sherpa engine.
  himalayan450: {
    torque: [[0, 0], [500, 11], [1000, 21], [1500, 26.5], [2500, 32], [3500, 36.5], [5500, 40], [7000, 38], [8000, 35], [9200, 27]],
    idle: 1300, redline: 8600, stall: 600, inertia: 0.042, idleHelp: 11, braking: [6, 14], lug: [850, 1900], throttleCurve: 1.9,
    clutch: { bite: 0.67, home: 0.32, curve: 1.7, capacity: 45, slipper: 0.4 },
    gears: [3.083, 2.059, 1.6, 1.286, 1.087, 0.958], primary: 2.028, final: 3.133, shift: 0.12,
    mass: 288, front: 5.7, rear: 2.7, light: 5.2,
  },
  // 37.5 Nm at 6500, 40 PS at 8000, and every ratio: Triumph's owner's handbook.
  speed400: {
    torque: [[0, 0], [500, 8.5], [1000, 16], [2000, 24], [3000, 29.5], [4500, 34], [6500, 37.5], [8000, 35], [9400, 28]],
    idle: 1450, redline: 9000, stall: 700, inertia: 0.026, idleHelp: 7, braking: [5, 12], lug: [1050, 2400], throttleCurve: 1.75,
    clutch: { bite: 0.66, home: 0.33, curve: 1.8, capacity: 42, slipper: 0.35 },
    gears: [2.833, 1.933, 1.421, 1.143, 0.957, 0.84], primary: 2.839, final: 2.867, shift: 0.09,
    mass: 254, front: 6.6, rear: 2.8, light: 5.6,
  },
}

/** Help that can be switched on for Manual, one by one. */
export interface Aids {
  /** Slips the clutch by itself rather than let the engine die. */
  stall: boolean
  /** A stab of throttle on every change down, to bring the engine up to the lower gear. */
  blip: boolean
  /** Keeps the bike from rolling back once it has been stopped with a brake, until the clutch takes it. */
  hill: boolean
}
export const NO_AIDS: Aids = { stall: false, blip: false, hill: false }
