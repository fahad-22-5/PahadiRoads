/** What both painted sheets are painted with. The page names its table of places in <body data-at>. */
const at = await (await fetch(document.body.dataset.at)).json()
const g = document.getElementById('c').getContext('2d')
let seed = 7
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
const HI = '"Nirmala UI", "Mangal", sans-serif'
const SIGN = '"Rockwell Extra Bold", "Rockwell", "Georgia", serif'
const Y = '#d6a021', R = '#9c1f1a', G = '#14603a', B = '#1b4480', P = '#b8446a', W = '#ece2c6', K = '#1a1512', T = '#1b7a7a', O = '#cf5f1c'
const box = (n, fn) => { const [x, y, w, h] = at[n]; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); fn(w, h); g.restore() }
const fill = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h) }
/** Lettering by brush: a dark shadow, a lighter outline, the letter itself. */
function word(t, x, y, size, c, { font = SIGN, edge = K, drop = K, w = 0, bold = 700, squeeze = 0 } = {}) {
  g.save(); g.translate(x, y)
  g.font = `${bold} ${size}px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle'
  const m = g.measureText(t).width
  if (w && m > w) g.scale(w / m, 1)
  if (squeeze) g.scale(squeeze, 1)
  if (drop) { g.fillStyle = drop; for (let i = 1; i <= size * 0.07; i++) g.fillText(t, i, i) }
  if (edge) { g.strokeStyle = edge; g.lineWidth = size * 0.10; g.lineJoin = 'round'; g.strokeText(t, 0, 0) }
  g.fillStyle = c; g.fillText(t, 0, 0); g.restore()
}
/** A brushed petal: dark at the root, a pale lick of paint down the middle. */
function petal(a, r0, r1, wide, c, tip) {
  g.save(); g.rotate(a)
  const gr = g.createLinearGradient(0, -r0, 0, -r1); gr.addColorStop(0, c); gr.addColorStop(1, tip)
  g.fillStyle = gr; g.beginPath(); g.moveTo(0, -r0); g.bezierCurveTo(wide, -r0 - (r1 - r0) * 0.4, wide * 0.8, -r1 * 0.95, 0, -r1); g.bezierCurveTo(-wide * 0.8, -r1 * 0.95, -wide, -r0 - (r1 - r0) * 0.4, 0, -r0); g.fill()
  g.strokeStyle = 'rgba(20,10,8,.55)'; g.lineWidth = Math.max(1, r1 * 0.018); g.stroke()
  g.strokeStyle = 'rgba(255,245,225,.55)'; g.lineWidth = Math.max(1, r1 * 0.03); g.beginPath(); g.moveTo(-wide * 0.18, -r0 - (r1 - r0) * 0.25); g.quadraticCurveTo(-wide * 0.3, -r0 - (r1 - r0) * 0.6, -wide * 0.05, -r1 * 0.9); g.stroke()
  g.restore()
}
function rose(x, y, r, c, tip, n = 10, core = Y) {
  g.save(); g.translate(x, y)
  for (let i = 0; i < n; i++) petal((i / n) * 6.283, r * 0.25, r, r * 2.6 / n, c, tip)
  for (let i = 0; i < n; i++) petal(((i + 0.5) / n) * 6.283, r * 0.15, r * 0.64, r * 1.9 / n, tip, c)
  g.fillStyle = core; g.beginPath(); g.arc(0, 0, r * 0.2, 0, 7); g.fill(); g.strokeStyle = K; g.lineWidth = r * 0.03; g.stroke()
  for (let i = 0; i < 9; i++) { g.fillStyle = R; g.beginPath(); g.arc(Math.cos(i * 0.7) * r * 0.12, Math.sin(i * 0.7) * r * 0.12, r * 0.025, 0, 7); g.fill() }
  g.restore()
}
function leaf(x, y, L, a, c = G) {
  g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = c; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(L * 0.5, -L * 0.3, L, 0); g.quadraticCurveTo(L * 0.5, L * 0.3, 0, 0); g.fill()
  g.strokeStyle = 'rgba(240,235,190,.7)'; g.lineWidth = L * 0.04; g.beginPath(); g.moveTo(L * 0.08, 0); g.lineTo(L * 0.9, 0); g.stroke(); g.restore()
}
function lotus(x, y, r) { g.save(); g.translate(x, y); for (const a of [-1.25, 1.25, -0.85, 0.85, -0.42, 0.42, 0]) petal(a, 0, r, r * 0.34, P, W); g.restore() }
/** A border of diamonds and dots, as on every tailboard. */
function border(w, h, t, a, b, c) {
  fill(a, 0, 0, w, t); fill(a, 0, h - t, w, t); fill(a, 0, 0, t, h); fill(a, w - t, 0, t, h)
  const run = (n, L, f) => { const k = Math.round(L / (t * 1.1)); for (let i = 0; i < k; i++) f(((i + 0.5) * L) / k, i) }
  const gem = (x, y, i) => { g.fillStyle = i % 2 ? b : c; g.beginPath(); g.moveTo(x, y - t * 0.38); g.lineTo(x + t * 0.38, y); g.lineTo(x, y + t * 0.38); g.lineTo(x - t * 0.38, y); g.fill() }
  run(0, w, (x, i) => { gem(x, t / 2, i); gem(x, h - t / 2, i) }); run(0, h, (y, i) => { gem(t / 2, y, i); gem(w - t / 2, y, i) })
  g.strokeStyle = W; g.lineWidth = t * 0.09; g.strokeRect(t * 1.05, t * 1.05, w - t * 2.1, h - t * 2.1); g.strokeStyle = K; g.lineWidth = t * 0.05; g.strokeRect(t * 1.2, t * 1.2, w - t * 2.4, h - t * 2.4)
}
function hills(x, y, w, h) {
  const s = g.createLinearGradient(0, y, 0, y + h); s.addColorStop(0, '#3b78a8'); s.addColorStop(0.55, '#e9c98a'); s.addColorStop(1, '#d98a4a'); g.fillStyle = s; g.fillRect(x, y, w, h)
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip()
  g.fillStyle = '#f2d27a'; g.beginPath(); g.arc(x + w * 0.68, y + h * 0.36, w * 0.09, 0, 7); g.fill()
  for (const [c, b, a, n] of [['#8fa6b8', 0.55, 0.30, 5], ['#4f7d6a', 0.68, 0.18, 7], ['#2c5a3a', 0.80, 0.10, 9]]) {
    g.fillStyle = c; g.beginPath(); g.moveTo(x, y + h); for (let i = 0; i <= n; i++) g.lineTo(x + (w * i) / n, y + h * (b - (i % 2 ? a : 0) * (0.7 + rnd() * 0.6))); g.lineTo(x + w, y + h); g.fill()
    if (n === 5) { g.fillStyle = '#f4f1e6'; }
  }
  g.fillStyle = '#2f6d94'; g.beginPath(); g.moveTo(x + w * 0.42, y + h * 0.78); g.quadraticCurveTo(x + w * 0.62, y + h * 0.88, x + w * 0.30, y + h); g.lineTo(x + w * 0.72, y + h); g.quadraticCurveTo(x + w * 0.70, y + h * 0.86, x + w * 0.46, y + h * 0.78); g.fill()
  fill('#8a3b22', x + w * 0.12, y + h * 0.70, w * 0.16, h * 0.12); g.fillStyle = '#5a2214'; g.beginPath(); g.moveTo(x + w * 0.09, y + h * 0.71); g.lineTo(x + w * 0.20, y + h * 0.60); g.lineTo(x + w * 0.31, y + h * 0.71); g.fill()
  for (let i = 0; i < 9; i++) { const px = x + w * (0.05 + rnd() * 0.9), py = y + h * (0.84 + rnd() * 0.1); g.fillStyle = '#173d25'; for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(px, py - h * (0.20 - k * 0.04)); g.lineTo(px + h * (0.03 + k * 0.014), py - h * (0.10 - k * 0.045)); g.lineTo(px - h * (0.03 + k * 0.014), py - h * (0.10 - k * 0.045)); g.fill() } }
  g.restore()
}
/** A peacock, tail spread behind it. */
function peacock(x, y, r) {
  g.save(); g.translate(x, y)
  for (let k = 0; k < 3; k++) for (let i = -7; i <= 7; i++) {
    const a = i * 0.17 + (k % 2) * 0.08, q = r * (1 - k * 0.2)
    petal(a, r * 0.1, q, r * 0.10, k % 2 ? '#0f6a52' : '#157a8a', '#2aa06a')
    g.fillStyle = Y; g.beginPath(); g.arc(Math.sin(a) * q * 0.88, -Math.cos(a) * q * 0.88, r * 0.055, 0, 7); g.fill(); g.fillStyle = '#123c8a'; g.beginPath(); g.arc(Math.sin(a) * q * 0.88, -Math.cos(a) * q * 0.88, r * 0.03, 0, 7); g.fill()
  }
  g.fillStyle = '#1552a0'; g.strokeStyle = K; g.lineWidth = r * 0.02
  g.beginPath(); g.ellipse(0, r * 0.06, r * 0.17, r * 0.24, 0, 0, 7); g.fill(); g.stroke()
  g.beginPath(); g.moveTo(-r * 0.09, -r * 0.04); g.quadraticCurveTo(-r * 0.12, -r * 0.34, r * 0.0, -r * 0.44); g.quadraticCurveTo(r * 0.11, -r * 0.42, r * 0.06, -r * 0.30); g.quadraticCurveTo(r * 0.02, -r * 0.18, r * 0.11, 0); g.fill(); g.stroke()
  g.fillStyle = Y; g.beginPath(); g.moveTo(r * 0.08, -r * 0.40); g.lineTo(r * 0.19, -r * 0.35); g.lineTo(r * 0.07, -r * 0.34); g.fill()
  g.fillStyle = W; g.beginPath(); g.arc(r * 0.035, -r * 0.385, r * 0.018, 0, 7); g.fill()
  for (let i = -1; i < 2; i++) { g.strokeStyle = '#1552a0'; g.beginPath(); g.moveTo(0, -r * 0.43); g.lineTo(i * r * 0.06, -r * 0.54); g.stroke(); g.fillStyle = Y; g.beginPath(); g.arc(i * r * 0.06, -r * 0.55, r * 0.018, 0, 7); g.fill() }
  g.strokeStyle = O; g.lineWidth = r * 0.025; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * r * 0.05, r * 0.28); g.lineTo(s * r * 0.06, r * 0.42); g.stroke() }
  g.restore()
}
window.save = async (url) => { const b = await new Promise((r) => document.getElementById('c').toBlob(r, 'image/png')); return (await fetch(url, { method: 'POST', body: b })).status }
export { word, petal, rose, leaf, lotus, border, hills, peacock, at, g, rnd, HI, SIGN, Y, R, G, B, P, W, K, T, O, box, fill }
