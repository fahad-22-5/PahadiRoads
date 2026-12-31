export type BikeId = 'classic350' | 'jawa42' | 'cb350' | 'himalayan450' | 'speed400'

/** Handling numbers for one motorcycle, rider included. */
export interface BikeSpec {
  id: BikeId
  name: string
  maker: string
  /** What it is like to live with, in one line. */
  line: string
  /** Kilometres ridden that it costs. */
  price: number
  paints: Paint[]
  mass: number
  power: number
  maxAccel: number
  drag: number
  brake: number
  wheelbase: number
  wheelRadius: number
  /** How quickly the bike answers the bars, rad/s. */
  agility: number
  /** How fast the rider can swing the bars from side to side. 1 is ordinary. */
  flick: number
  /** Cornering limit in m/s². */
  grip: number
  /** 0 hates broken tarmac and gravel, 1 floats over it. */
  rough: number
  /** 0 leaves it all to the rider, 1 helps the most. */
  ease: number
  gears: number[]
  /** Seconds without drive during a gear change. */
  shift: number
  idle: number
  redline: number
  /** Where it pulls hardest, as a fraction of the red line. */
  torque: number
  /** How freely it revs: 0 is a heavy flywheel, 1 a light one. */
  flywheel: number
  /** Suspension softness: pitch per unit of acceleration. */
  dive: number
  /** Fork angle in radians, matching the model. */
  rake: number
  /** What the needle shows: km/h or thousands of revs, and the last number on the dial. */
  clock: { of: 'speed' | 'revs'; top: number }
  /** Height of the rider's eyes. */
  eye: number
  /** How much the engine shakes the bike at idle. */
  thump: number
  voice: EngineVoice
}

export interface Paint {
  name: string
  paint: number
  accent: number
  /** 0.2 is glossy, 0.6 is matt. */
  rough: number
  metal: number
}

/** What makes one engine sound unlike another. */
export interface EngineVoice {
  /** When each cylinder fires, as a fraction of the four-stroke cycle. One entry is a single. */
  fires: number[]
  /** Exhaust resonances in Hz: the chest thump and the bark above it. */
  boom: number
  bark: number
  /** How quickly each thump dies away. 1 is a long, open thud. */
  tight: number
  /** 0 soft and round, 1 raspy. */
  rasp: number
  /** Valve-gear chatter. */
  tick: number
  /** How uneven the beat is at idle. */
  lope: number
  /** Seconds between the two pipes of a twin exhaust; 0 for a single pipe. */
  echo: number
}

const gloss = { rough: 0.22, metal: 0.15 }
const matt = { rough: 0.55, metal: 0.25 }

export const BIKES: Record<BikeId, BikeSpec> = {
  classic350: {
    id: 'classic350', name: 'Classic 350', maker: 'Royal Enfield', price: 0,
    line: 'Heavy, steady and in no hurry. The thump keeps you company.',
    paints: [
      { name: 'Oxblood', paint: 0x7a1a1f, accent: 0xc9a14a, ...gloss },
      { name: 'Deodar', paint: 0x1d4636, accent: 0xc9a14a, ...gloss },
      { name: 'Lamp Black', paint: 0x141518, accent: 0xc9a14a, ...gloss },
      { name: 'River Stone', paint: 0x71828a, accent: 0xe9dfc6, ...matt },
    ],
    mass: 285, power: 17500, maxAccel: 4.3, drag: 0.0014, brake: 7.8, wheelbase: 1.39, wheelRadius: 0.335,
    agility: 6.2, flick: 0.92, grip: 8.8, rough: 0.45, ease: 0.3,
    gears: [17.2, 11.2, 8.2, 6.5, 5.4], shift: 0.24, idle: 950, redline: 6000, torque: 0.6, flywheel: 0.25,
    dive: 0.0125, rake: 0.4, eye: 1.58, thump: 1, clock: { of: 'speed', top: 160 },
    voice: { fires: [0], boom: 58, bark: 142, tight: 0.9, rasp: 0.28, tick: 0.05, lope: 1, echo: 0 },
  },
  jawa42: {
    id: 'jawa42', name: 'Jawa 42', maker: 'Jawa', price: 10,
    line: 'Light on its feet, with a pipe on each side. Loves a tight bend.',
    paints: [
      { name: 'Glacier Teal', paint: 0x2c6b69, accent: 0xeadfc6, ...gloss },
      { name: 'Marigold', paint: 0xd0801a, accent: 0xf3e6c8, ...gloss },
      { name: 'Kokum', paint: 0x7d1c3a, accent: 0xeadfc6, ...gloss },
      { name: 'Monsoon', paint: 0x4d5a64, accent: 0xb9c4c8, ...matt },
    ],
    mass: 258, power: 19800, maxAccel: 4.9, drag: 0.0013, brake: 8.2, wheelbase: 1.37, wheelRadius: 0.317,
    agility: 8.2, flick: 1.2, grip: 9.3, rough: 0.35, ease: 0.3,
    gears: [21, 13.8, 10.6, 8.7, 7.4, 6.6], shift: 0.19, idle: 1250, redline: 7800, torque: 0.7, flywheel: 0.65,
    dive: 0.0115, rake: 0.42, eye: 1.54, thump: 0.5, clock: { of: 'speed', top: 160 },
    voice: { fires: [0], boom: 96, bark: 262, tight: 1.35, rasp: 0.34, tick: 0.07, lope: 0.55, echo: 0.0085 },
  },
  cb350: {
    id: 'cb350', name: 'CB350', maker: 'Honda', price: 15,
    line: 'Smooth, polite and quietly helpful. The easiest of the five to ride.',
    paints: [
      { name: 'Peacock', paint: 0x28508a, accent: 0xd9dad6, ...gloss },
      { name: 'Red Chilli', paint: 0x8a1a18, accent: 0xe6dcc4, ...gloss },
      { name: 'Olive Grove', paint: 0x4a5330, accent: 0xd8d2bb, ...gloss },
      { name: 'Kohl', paint: 0x17181b, accent: 0xb98d3d, ...gloss },
    ],
    mass: 270, power: 18200, maxAccel: 4.4, drag: 0.0013, brake: 8.0, wheelbase: 1.44, wheelRadius: 0.33,
    agility: 7.0, flick: 1, grip: 9.0, rough: 0.5, ease: 1,
    gears: [16.4, 10.8, 8.1, 6.5, 5.4], shift: 0.13, idle: 1100, redline: 6000, torque: 0.52, flywheel: 0.45,
    dive: 0.0095, rake: 0.44, eye: 1.6, thump: 0.25, clock: { of: 'speed', top: 160 },
    voice: { fires: [0], boom: 70, bark: 118, tight: 1.1, rasp: 0.08, tick: 0.015, lope: 0.2, echo: 0 },
  },
  himalayan450: {
    id: 'himalayan450', name: 'Himalayan 450', maker: 'Royal Enfield', price: 25,
    line: 'Tall and unbothered. Where the tarmac gives up, it carries on.',
    paints: [
      { name: 'Spiti Snow', paint: 0xd6d4ca, accent: 0x2c5d78, ...matt },
      { name: 'Slate Roof', paint: 0x42484f, accent: 0xd97428, ...matt },
      { name: 'Cold Desert', paint: 0xa07a4c, accent: 0xefe4cb, ...matt },
      { name: 'Prayer Red', paint: 0x92281f, accent: 0xefe8d8, ...matt },
    ],
    mass: 288, power: 27500, maxAccel: 5.0, drag: 0.0016, brake: 8.0, wheelbase: 1.51, wheelRadius: 0.337,
    agility: 6.5, flick: 0.95, grip: 8.8, rough: 1, ease: 0.45,
    gears: [23, 15.5, 11.8, 9.5, 8, 7], shift: 0.19, idle: 1300, redline: 8500, torque: 0.68, flywheel: 0.6,
    dive: 0.0165, rake: 0.46, eye: 1.7, thump: 0.55, clock: { of: 'revs', top: 10 },
    voice: { fires: [0], boom: 78, bark: 188, tight: 1.5, rasp: 0.5, tick: 0.03, lope: 0.4, echo: 0 },
  },
  speed400: {
    id: 'speed400', name: 'Speed 400', maker: 'Triumph', price: 40,
    line: 'Sharp, eager and quick out of every hairpin. Keep it on good tarmac.',
    paints: [
      { name: 'Haldi', paint: 0xdba51c, accent: 0x1d1d20, ...gloss },
      { name: 'Sindoor', paint: 0xa81f1a, accent: 0xe9e4da, ...gloss },
      { name: 'Blue Hour', paint: 0x1e2f52, accent: 0xc7ccd2, ...gloss },
      { name: 'Limewash', paint: 0xcfcdc5, accent: 0x9b2a20, ...matt },
    ],
    mass: 254, power: 29500, maxAccel: 6.3, drag: 0.0013, brake: 9.2, wheelbase: 1.377, wheelRadius: 0.307,
    agility: 9.0, flick: 1.3, grip: 10.4, rough: 0.12, ease: 0.15,
    gears: [23.5, 16, 12.4, 10.2, 8.7, 7.7], shift: 0.13, idle: 1450, redline: 9000, torque: 0.74, flywheel: 0.95,
    dive: 0.0085, rake: 0.43, eye: 1.54, thump: 0.3, clock: { of: 'speed', top: 180 },
    voice: { fires: [0], boom: 90, bark: 325, tight: 1.8, rasp: 0.95, tick: 0.02, lope: 0.25, echo: 0 },
  },
}
/** In the order they are bought. */
export const BIKE_IDS = (Object.keys(BIKES) as BikeId[]).sort((a, b) => BIKES[a].price - BIKES[b].price)

const spread = (pick: (b: BikeSpec) => number) => {
  const all = BIKE_IDS.map((id) => pick(BIKES[id]))
  const lo = Math.min(...all)
  const hi = Math.max(...all)
  return (b: BikeSpec) => 0.28 + (0.72 * (pick(b) - lo)) / (hi - lo)
}
/** Garage bars, 0-1, straight from the numbers the physics uses. */
export const STATS: [label: string, value: (b: BikeSpec) => number][] = [
  ['Pull', spread((b) => b.power / b.mass)],
  ['Cornering', spread((b) => b.agility * b.flick * b.grip)],
  ['Steadiness', spread((b) => (b.mass * b.wheelbase) / (b.agility * b.flick))],
  ['Rough roads', spread((b) => b.rough)],
  ['Easy to ride', spread((b) => b.ease)],
]
