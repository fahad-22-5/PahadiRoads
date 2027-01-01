import { clamp } from '../world/noise.ts'
import { atmos } from '../render/atmosphere.ts'

/** Rows of a colour matrix, in screen colours: red, green and blue from r, g, b and a constant. */
type Matrix = [number, number, number, number, number, number, number, number, number, number, number, number]
export interface Filter {
  id: string
  name: string
  m: Matrix
}
const grey = (r: number, g: number, b: number, lift: number, gain: number): Matrix => {
  const l = [0.3, 0.59, 0.11].map((v) => v * gain)
  return [l[0] * r, l[1] * r, l[2] * r, lift, l[0] * g, l[1] * g, l[2] * g, lift, l[0] * b, l[1] * b, l[2] * b, lift]
}
/** The preview and the saved picture both use these numbers, so they always match. */
export const FILTERS: Filter[] = [
  { id: 'none', name: 'As it is', m: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0] },
  { id: 'postcard', name: '1974 postcard', m: [1.02, 0.06, 0, 0.06, 0.05, 0.92, 0.03, 0.045, 0.04, 0.12, 0.72, 0.07] },
  { id: 'monsoon', name: 'Monsoon', m: [0.8, 0.1, 0.02, 0, 0.04, 0.95, 0.06, 0.005, 0.02, 0.14, 0.98, 0.03] },
  { id: 'marigold', name: 'Marigold', m: [1.16, 0.06, 0, 0, 0.05, 1, 0, 0, 0, 0.06, 0.78, -0.01] },
  { id: 'studio', name: 'Studio print', m: grey(1.02, 1, 0.97, -0.03, 1.1) },
  { id: 'sepia', name: 'Grandfather', m: grey(1.08, 0.92, 0.7, 0.05, 0.98) },
]
export const matrixText = (m: Matrix) => `${m.slice(0, 3).join(' ')} 0 ${m[3]} ${m.slice(4, 7).join(' ')} 0 ${m[7]} ${m.slice(8, 11).join(' ')} 0 ${m[11]} 0 0 0 1 0`

/** Applies a filter in place, to 8-bit RGBA. */
export function develop(px: Uint8ClampedArray, m: Matrix) {
  const [a, b, c, d, e, f, g, h, i, j, k, l] = m
  for (let n = 0; n < px.length; n += 4) {
    const r = px[n]
    const y = px[n + 1]
    const u = px[n + 2]
    px[n] = a * r + b * y + c * u + d * 255
    px[n + 1] = e * r + f * y + g * u + h * 255
    px[n + 2] = i * r + j * y + k * u + l * 255
  }
}

export interface Shot {
  filter: Filter
  frame: boolean
  title: string
  line: string
}

/** Finishes a picture: filter, soft corners, and a printed border with a caption if wanted. */
export async function print(from: HTMLCanvasElement, shot: Shot): Promise<Blob> {
  const { width: w, height: h } = from
  const edge = shot.frame ? Math.round(Math.min(w, h) * 0.035) : 0
  const foot = shot.frame ? Math.round(h * 0.1) : 0
  const cv = document.createElement('canvas')
  cv.width = w + edge * 2
  cv.height = h + edge + (foot || edge)
  const c = cv.getContext('2d')!
  c.fillStyle = '#f6e9cc'
  c.fillRect(0, 0, cv.width, cv.height)
  c.drawImage(from, edge, edge)
  if (shot.filter.id !== 'none') {
    const img = c.getImageData(edge, edge, w, h)
    develop(img.data, shot.filter.m)
    c.putImageData(img, edge, edge)
  }
  if (shot.frame) {
    c.strokeStyle = '#7a2320'
    c.lineWidth = Math.max(2, edge * 0.12)
    c.strokeRect(edge * 0.5, edge * 0.5, cv.width - edge, cv.height - edge)
    await Promise.all([document.fonts.load("40px 'Yatra One'"), document.fonts.load('600 20px Mukta')])
    c.textBaseline = 'middle'
    c.fillStyle = '#7a2320'
    c.font = `${Math.round(foot * 0.46)}px 'Yatra One', serif`
    c.fillText(shot.title, edge * 1.6, h + edge + foot * 0.44)
    c.fillStyle = '#2b1a16'
    c.textAlign = 'right'
    c.font = `600 ${Math.round(foot * 0.25)}px Mukta, sans-serif`
    c.fillText(shot.line, cv.width - edge * 1.6, h + edge + foot * 0.45)
  }
  return new Promise((ok, no) => cv.toBlob((b) => (b ? ok(b) : no(new Error('The picture could not be saved'))), 'image/png'))
}

/** Is Kangchenjunga in this picture, in the first light? `yaw` and `pitch` are where the camera looks. */
export function dawnOnTheMassif(hour: number, yaw: number, pitch: number, fov: number, aspect: number) {
  // It stands up the valley and a little to the left; see blender/horizon.py.
  const wide = Math.atan(Math.tan((fov * Math.PI) / 360) * aspect)
  const off = Math.abs(Math.atan2(Math.sin(yaw - 0.34), Math.cos(yaw - 0.34)))
  return hour > 5 && hour < 7.4 && atmos.uMassif.value > 0.4 && atmos.uMist.value < 0.45 && off < wide * 0.9 && Math.abs(pitch - 0.1) < clamp((fov * Math.PI) / 360, 0.15, 0.6)
}
