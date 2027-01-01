import { smoothstep } from '../world/noise.ts'

/** For riders whose system asks for less movement. */
export const STILL = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** How fast this speed feels, 0-1. Nothing below about 36 km/h, so that an easy ride stays a quiet one. */
export const rushOf = (v: number) => smoothstep(10, 28, v)

/** Things begin to smear a good while before that, only a little at first. */
export const smearOf = (v: number) => smoothstep(4, 27, v)

/** This frame's share of it, after the rider's own setting, and whether it is seen from the saddle. */
export const speed = { rush: 0, smear: 0, saddle: false }
