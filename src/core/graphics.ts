import type { Quality } from './store.ts'

/** Drawn by the processor, with no graphics card at all. */
const NONE = /swiftshader|llvmpipe|basic render|software/i
/** Graphics that share the processor's memory. Intel's own cards, called Arc with a letter and three figures, do not. */
const SHARED = /intel(?!.*arc.{0,8}\b[ab]\d{3})|\buhd\b|\biris\b|radeon(\(tm\)|™)?\s+(vega\s+\d+\s+)?(graphics|[5-8]\d0m)|\bvega\s+(\d|1[01])\b|apple m[12](?!\d|\s*(pro|max|ultra))|adreno|mali|powervr|videocore/i

/** Where a machine should begin. Automatic quality only ever steps down, so a wrong guess upwards costs a rough first minute. */
export function firstTier(card: string, touch: boolean): Quality {
  if (touch || NONE.test(card)) return 'low'
  return SHARED.test(card) ? 'medium' : 'high'
}

/** What the browser calls the graphics card, or nothing if it will not say. */
export function cardName(): string {
  if (typeof document === 'undefined') return ''
  const gl = document.createElement('canvas').getContext('webgl2', { powerPreference: 'high-performance' })
  if (!gl) return ''
  const more = gl.getExtension('WEBGL_debug_renderer_info')
  const name = String(gl.getParameter(more ? more.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '')
  gl.getExtension('WEBGL_lose_context')?.loseContext()
  return name
}
