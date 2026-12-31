import { useEffect, useRef, type PointerEvent as Point, type ReactNode } from 'react'
import { ride } from '../core/ride.ts'
import { touch, type Action } from '../core/input.ts'
import { startTilt, stopTilt } from '../core/tilt.ts'
import { useUi } from '../core/store.ts'
import { clamp } from '../world/noise.ts'

/** How far a thumb slides for full steering, in CSS pixels. */
const THROW = 62

const act = (code: string) => {
  dispatchEvent(new CustomEvent<Action>('ride-action', { detail: code as Action }))
}
const Icon = ({ children }: { children: ReactNode }) => <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{children}</svg>

/** A thumb anywhere on the left of the screen takes hold of the bars there. */
function Bars() {
  const zone = useRef<HTMLDivElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const held = useRef<{ id: number; x: number } | null>(null)
  const show = (x: number, y: number, lean: number) => {
    const el = bar.current!
    el.style.translate = `${x}px ${y}px`
    el.style.setProperty('--lean', String(lean))
  }
  const down = (e: Point) => {
    if (held.current) return
    zone.current!.setPointerCapture(e.pointerId)
    held.current = { id: e.pointerId, x: e.clientX }
    const r = zone.current!.getBoundingClientRect()
    bar.current!.dataset.held = 'true'
    show(clamp(e.clientX - r.left, 86, r.width - 40) - 86, clamp(e.clientY - r.top, 30, r.height - 30) - r.height + 74, 0)
  }
  const move = (e: Point) => {
    const h = held.current
    if (h?.id !== e.pointerId) return
    const far = clamp((e.clientX - h.x) / THROW, -1, 1)
    // A thumb that slides past the end pulls the middle along, so turning back is felt at once.
    if (Math.abs(e.clientX - h.x) > THROW) h.x = e.clientX - far * THROW
    touch.steer = -Math.sign(far) * Math.abs(far) ** 1.3
    bar.current!.style.setProperty('--lean', far.toFixed(3))
  }
  const up = (e: Point) => {
    if (held.current?.id !== e.pointerId) return
    held.current = null
    touch.steer = 0
    bar.current!.dataset.held = 'false'
    show(0, 0, 0)
  }
  useEffect(() => () => void (touch.steer = 0), [])
  return (
    <div ref={zone} className="touch-steer" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <div ref={bar} className="touch-bar" data-held="false" aria-hidden="true">
        <svg viewBox="-86 -30 172 60"><path d="M-80 8C-62-12-42-14-24-6h48c18-8 38-6 56 14" fill="none" stroke="currentColor" strokeWidth="9" strokeLinecap="round" /><path d="M-80 8l14-10M80 8 66-2" stroke="var(--maroon)" strokeWidth="13" strokeLinecap="round" /><circle r="9" cy="-6" fill="var(--maroon)" stroke="currentColor" strokeWidth="3" /></svg>
      </div>
    </div>
  )
}

/** The pedals share one surface, so a thumb can roll from the throttle to the brake without letting go. */
function Pedals() {
  const box = useRef<HTMLDivElement>(null)
  const on = useRef(new Map<number, string>())
  const tell = () => {
    const now = new Set(on.current.values())
    touch.throttle = now.has('throttle') ? 1 : 0
    touch.brake = now.has('brake') ? 1 : 0
    touch.rear = now.has('rear') ? 1 : 0
    for (const el of box.current?.querySelectorAll<HTMLElement>('[data-pedal]') ?? []) el.dataset.on = String(now.has(el.dataset.pedal!))
  }
  const under = (e: Point) => {
    // The nearest pedal, if the thumb is on it or just beside it.
    let best = ''
    let least = 16
    for (const el of box.current!.querySelectorAll<HTMLElement>('[data-pedal]')) {
      const r = el.getBoundingClientRect()
      const gap = Math.hypot(e.clientX - (r.left + r.right) / 2, e.clientY - (r.top + r.bottom) / 2) - r.width / 2
      if (gap < least) {
        least = gap
        best = el.dataset.pedal!
      }
    }
    return best
  }
  const down = (e: Point) => {
    box.current!.setPointerCapture(e.pointerId)
    on.current.set(e.pointerId, under(e))
    tell()
  }
  const move = (e: Point) => {
    if (!on.current.has(e.pointerId)) return
    // Between two pedals it keeps the one it had.
    const now = under(e)
    if (now) on.current.set(e.pointerId, now)
    tell()
  }
  const up = (e: Point) => {
    on.current.delete(e.pointerId)
    tell()
  }
  useEffect(() => () => void (touch.throttle = touch.brake = touch.rear = 0), [])
  return (
    <div ref={box} className="touch-pedals" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <span className="pedal slide" data-pedal="rear">Slide</span>
      <span className="pedal stop" data-pedal="brake">Brake</span>
      <span className="pedal gas" data-pedal="throttle">Go</span>
    </div>
  )
}

/** Everything a phone needs to ride with, out of the way of the view. */
export function Touch() {
  const show = useUi((s) => s.device === 'touch' && !s.title && !s.loading && !s.menu && !s.garage && !s.places && !s.photo && !s.passport && !s.rest)
  const tilting = useUi((s) => s.steering === 'tilt')
  const manual = useUi((s) => s.gearbox === 'manual')
  const auto = useUi((s) => s.auto)
  const touching = useUi((s) => s.device === 'touch')

  // The choice is remembered from last time, but phones want to be asked again, and only from a tap.
  useEffect(() => {
    if (!touching || !tilting) return
    let over = false
    const begin = () => {
      removeEventListener('pointerup', begin)
      startTilt().then((ok) => {
        if (over) return stopTilt()
        if (!ok) useUi.getState().set({ steering: 'thumb', notice: 'This phone does not say how it is tilted, so steering stays under your thumb.' })
      })
    }
    addEventListener('pointerup', begin)
    return () => {
      over = true
      removeEventListener('pointerup', begin)
      stopTilt()
    }
  }, [touching, tilting])

  if (!show) return null
  const honk = (on: boolean) => () => void (touch.horn = on)
  return (
    <div className="touch">
      {!tilting && <Bars />}
      <Pedals />
      {manual && (
        <div className="touch-gears">
          <button onClick={() => ride.bike.change(1)} aria-label="Gear up">+</button>
          <button onClick={() => ride.bike.change(-1)} aria-label="Gear down">−</button>
        </div>
      )}
      <div className="touch-top">
        <button aria-label="Horn" onPointerDown={honk(true)} onPointerUp={honk(false)} onPointerCancel={honk(false)} onPointerLeave={honk(false)}><Icon><path d="M4 10v4h3l8 4V6l-8 4zM18 9q2 3 0 6M20.5 6.5q3.5 5.5 0 11" /></Icon></button>
        <button aria-label="Auto-ride" aria-pressed={auto} onClick={() => act('auto')}><Icon><circle cx="5.5" cy="16" r="3.5" /><circle cx="18.5" cy="16" r="3.5" /><path d="M5.5 16 10 9h5l3.5 7M10 16h4l2-7M14 5h3l1 4" /></Icon></button>
        <button aria-label="Change camera" onClick={() => act('camera')}><Icon><path d="M3 8h4l2-3h6l2 3h4v11H3z" /><circle cx="12" cy="13" r="3.5" /></Icon></button>
        <button aria-label="Settings" onClick={() => act('menu')}><Icon><path d="M4 7h16M4 12h16M4 17h16" /></Icon></button>
      </div>
    </div>
  )
}

/** Walking about in photo mode: one thumb to go, two arrows to rise and sink. Dragging the picture looks round. */
export function Stroll() {
  const show = useUi((s) => s.device === 'touch')
  const knob = useRef<HTMLElement>(null)
  useEffect(() => () => void (touch.x = touch.y = touch.z = 0), [])
  if (!show) return null
  const go = (e: Point) => {
    const el = e.currentTarget as HTMLElement
    if (e.type === 'pointerdown') el.setPointerCapture(e.pointerId)
    else if (!el.hasPointerCapture(e.pointerId)) return
    const r = el.getBoundingClientRect()
    let x = (e.clientX - r.left) / (r.width / 2) - 1
    let y = (e.clientY - r.top) / (r.height / 2) - 1
    const m = Math.max(1, Math.hypot(x, y))
    x /= m
    y /= m
    touch.x = x
    touch.z = -y
    knob.current!.style.translate = `${x * 30}px ${y * 30}px`
  }
  const rest = () => {
    touch.x = touch.z = 0
    knob.current!.style.translate = ''
  }
  const lift = (y: number) => () => void (touch.y = y)
  return (
    <>
      <div className="stroll" aria-label="Walk about" onPointerDown={go} onPointerMove={go} onPointerUp={rest} onPointerCancel={rest}><i ref={knob} /></div>
      <div className="stroll-lift">
        {([[1, 'Rise', '↑'], [-1, 'Sink', '↓']] as const).map(([y, name, sign]) => <button key={name} aria-label={name} onPointerDown={lift(y)} onPointerUp={lift(0)} onPointerCancel={lift(0)} onPointerLeave={lift(0)}>{sign}</button>)}
      </div>
    </>
  )
}
