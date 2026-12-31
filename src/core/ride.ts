import * as THREE from 'three'
import { Bike } from '../bike/physics.ts'
import { BIKES } from '../bike/spec.ts'
import { World, type GenState } from '../world/World.ts'
import { REGION_IDS, type RegionId } from '../world/regions.ts'
import { Climate, FIRST_HOUR } from './climate.ts'
import { useGarage } from './garage.ts'
import type { Input } from './input.ts'
import type { Stop } from './stops.ts'
import { readJson, writeJson } from './store.ts'

const KEY = 'pahadi-roads/ride'
interface Saved {
  seed: number
  s: number
  total: number
  /** Missing when a journey is just setting out. */
  checkpoint?: GenState
  /** Which region the journey begins in. */
  start?: number
  hour?: number
  /** How full the tank is, 0-1. */
  fuel?: number
}

/**
 * The live ride. Plain mutable objects, read by the frame loop and the HUD.
 * Nothing in here is React state.
 */
function begin() {
  const saved = readJson<Saved>(KEY)
  const query = new URLSearchParams(location.search)
  const forced = query.get('seed')
  const resume = forced === null && saved.checkpoint && saved.seed !== undefined ? saved.checkpoint : undefined
  const seed = forced !== null ? Number(forced) || 0 : (saved.seed ?? 2024)
  const asked = REGION_IDS.indexOf(query.get('region') as RegionId)
  const world = new World(seed, resume, forced !== null && asked >= 0 ? asked : (saved.start ?? 0))
  const bike = new Bike(BIKES[useGarage.getState().owned.current])
  const start = resume ? Math.max(saved.s ?? 0, world.firstS + 60) : 60
  world.ensure(start + LOOKAHEAD, 0)
  bike.place(world, start, 11)
  bike.distance = saved.total ?? 0
  const climate = new Climate(seed, world.journey.main(bike.z).weather, forced === null && typeof saved.hour === 'number' ? saved.hour : FIRST_HOUR)
  return { world, bike, resume, climate, fuel: typeof saved.fuel === 'number' && saved.fuel >= 0 && saved.fuel <= 1 ? saved.fuel : 1 }
}

/** Road is surveyed this far ahead so terrain is final before anyone sees it. */
export const LOOKAHEAD = 3600
export const KEEP_BEHIND = 700

export const ride = begin()
export const origin = { x: Math.round(ride.bike.x / 512) * 512, z: Math.round(ride.bike.z / 512) * 512 }
export const perf = { fps: 60, ms: 16, calls: 0, triangles: 0 }

let leaving = false
/** Opened by a link to one particular road, to look at it. That must never write over the rider's own journey. */
const visiting = new URLSearchParams(location.search).has('seed')
/** Sets out afresh from another region. The garage and every kilometre ridden come along. */
export function travel(id: RegionId) {
  leaving = true
  const { bike, climate } = ride
  writeJson(KEY, { seed: Math.floor(Math.random() * 1e6), s: 0, total: bike.distance, start: REGION_IDS.indexOf(id), hour: climate.hour, fuel: 1 } satisfies Saved)
  location.reload()
}

export function saveRide() {
  if (leaving || visiting) return
  const { world, bike, climate } = ride
  const i = bike.s / 2 - 100
  const c = [...world.checkpoints].reverse().find((k) => k.i <= i) ?? world.checkpoints[0]
  if (c) writeJson(KEY, { seed: world.seed, s: bike.s, total: bike.distance, checkpoint: c, start: world.journey.start, hour: climate.hour, fuel: ride.fuel } satisfies Saved)
}

/** Frame-loop scratch space. Never triggers a render. */
export const loop = {
  input: null as Input | null,
  time: 0,
  fade: 0,
  /** When to look again for regions that need fetching. */
  askAt: 0,
  /** Headlight brightness, eased. */
  lamp: 0,
  focus: new THREE.Vector3(),
  right: new THREE.Vector3(),
  upv: new THREE.Vector3(),
  look: new THREE.Vector3(),
  lampAt: new THREE.Vector3(),
  lampDir: new THREE.Vector3(),
  /** The place the bike is pulling over for, and the next one it could. */
  stop: null as Stop | null,
  next: null as Stop | null,
  /** Where the bike has stopped, for the camera. */
  place: null as { x: number; z: number } | null,
  /** Temple bells rung by hand. */
  rung: 0,
  /** Handed the finished frame, once, when a photograph is taken. */
  shoot: null as ((picture: HTMLCanvasElement) => void) | null,
  /** What the photo camera sees, for the passport. */
  view: { yaw: 0, pitch: 0, fov: 50, aspect: 1, train: false },
}
