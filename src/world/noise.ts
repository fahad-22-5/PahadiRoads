// Deterministic noise shared by the main thread and the terrain worker.

export function mulberry(state: number): [value: number, next: number] {
  const next = (state + 0x6d2b79f5) | 0
  let t = Math.imul(next ^ (next >>> 15), 1 | next)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, next]
}

/** Small stateful RNG for scattering props from a fixed key. */
export function rngFrom(...keys: number[]): () => number {
  let h = 0x9e3779b9
  for (const k of keys) h = Math.imul(h ^ (k | 0), 0x85ebca6b) ^ (h >>> 13)
  let s = h | 0
  return () => {
    const r = mulberry(s)
    s = r[1]
    return r[0]
  }
}

function hash(ix: number, iz: number, seed: number): number {
  let h = Math.imul(ix, 0x27d4eb2d) ^ Math.imul(iz, 0x165667b1) ^ Math.imul(seed, 0x9e3779b1)
  h = Math.imul(h ^ (h >>> 15), 0x85ebca77)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae3d)
  return (h ^ (h >>> 16)) >>> 0
}

const GX = new Float64Array(64)
const GZ = new Float64Array(64)
for (let i = 0; i < 64; i++) {
  GX[i] = Math.cos((i / 64) * Math.PI * 2)
  GZ[i] = Math.sin((i / 64) * Math.PI * 2)
}

/** 2D gradient noise with quintic fade, roughly in [-1, 1]. */
export function noise2(x: number, z: number, seed: number): number {
  const ix = Math.floor(x)
  const iz = Math.floor(z)
  const fx = x - ix
  const fz = z - iz
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10)
  const v = fz * fz * fz * (fz * (fz * 6 - 15) + 10)
  const a = hash(ix, iz, seed) & 63
  const b = hash(ix + 1, iz, seed) & 63
  const c = hash(ix, iz + 1, seed) & 63
  const d = hash(ix + 1, iz + 1, seed) & 63
  const na = GX[a] * fx + GZ[a] * fz
  const nb = GX[b] * (fx - 1) + GZ[b] * fz
  const nc = GX[c] * fx + GZ[c] * (fz - 1)
  const nd = GX[d] * (fx - 1) + GZ[d] * (fz - 1)
  const top = na + (nb - na) * u
  const bot = nc + (nd - nc) * u
  return (top + (bot - top) * v) * 1.5
}

export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v)
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const smoothstep = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
export const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
/** Frame-rate independent smoothing factor. */
export const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt)
