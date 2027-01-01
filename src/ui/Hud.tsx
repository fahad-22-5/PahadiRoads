import { useEffect, useRef } from 'react'
import { BIKE_IDS, BIKES } from '../bike/spec.ts'
import { clockText } from '../core/climate.ts'
import { balance, useGarage } from '../core/garage.ts'
import { loop, ride, school } from '../core/ride.ts'
import { ahead, wayLeft } from '../core/ahead.ts'
import { TANK } from '../core/stops.ts'
import { RIDING } from '../core/modes.ts'
import { HOME_VIEW, useUi } from '../core/store.ts'
import type { Mark } from '../core/passport.ts'
import { REGIONS } from '../world/regions.ts'
import { Dash } from './Dash.tsx'
import { manualKey, pressFor, useDevice } from './keys.ts'

const NEXT: Record<Mark, string> = { chai: 'chai stall', view: 'viewpoint', shrine: 'shrine' }

/** Speaks up when the distance ridden has just become enough for something new. */
function news(before: number, now: number): string {
  const { owned } = useGarage.getState()
  for (const id of BIKE_IDS) {
    const { name, price } = BIKES[id]
    if (!owned.bikes.includes(id) && before < price && now >= price) return `You have ridden far enough for the ${name}. It is waiting in the garage.`
  }
  return before < 1 && now >= 1 && owned.spent === 0 ? 'Your first kilometre is earned. Spend it in the garage.' : ''
}

/** Reads the live ride ten times a second and writes straight to the DOM. */
export function Hud() {
  const root = useRef<HTMLDivElement>(null)
  const speed = useRef<HTMLSpanElement>(null)
  const gear = useRef<HTMLSpanElement>(null)
  const dist = useRef<HTMLSpanElement>(null)
  const alt = useRef<HTMLSpanElement>(null)
  const clock = useRef<HTMLSpanElement>(null)
  const fade = useRef<HTMLDivElement>(null)
  const state = useRef<HTMLSpanElement>(null)
  const stall = useRef<HTMLDivElement>(null)
  const hint = useRef<HTMLButtonElement>(null)
  const board = useRef<HTMLSpanElement>(null)
  const title = useUi((s) => s.title || s.loading || s.garage || s.places || s.photo || s.passport || !!s.rest)
  const stone = useRef<HTMLDivElement>(null)
  const place = useRef<HTMLSpanElement>(null)
  const left = useRef<HTMLElement>(null)
  const unit = useRef<HTMLElement>(null)
  const { device, make } = useDevice()
  const region = useUi((s) => s.region)

  useEffect(() => {
    let raf = 0
    let last = 0
    let refV = 0
    let purse = -1
    let leaveAt = 0
    let shownAt = performance.now()
    const bump = () => (shownAt = performance.now())
    const off = useUi.subscribe(bump)
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick)
      if (fade.current) fade.current.style.opacity = loop.fade < 0.01 ? '0' : loop.fade.toFixed(3)
      if (now - last < 100) return
      last = now
      const b = ride.bike
      speed.current!.textContent = String(Math.round(b.speedKmh))
      const { box } = b
      root.current!.dataset.dash = String(!!box && useUi.getState().dash)
      gear.current!.textContent = box ? String(box.gear || 'N') : b.v < 0.6 && b.throttle < 0.1 ? 'N' : String(b.gear + 1)
      dist.current!.textContent = (b.distance / 1000).toFixed(1)
      const have = balance(useGarage.getState().owned, b.distance)
      if (have !== purse) {
        const text = !school && purse >= 0 && have > purse ? news(purse, have) : ''
        if (text) useUi.getState().set({ notice: text })
        purse = have
      }
      // The heights of two regions run into one another as the land does.
      const { journey } = ride.world
      const here = journey.main(b.z).id
      const height = journey.mix(b.z, (r) => r.altitude)
      const ui = useUi.getState()
      if (here !== ui.region) {
        // Setting out does not count as arriving.
        ui.set({ region: here, arrived: !ui.loading && !ui.title })
        leaveAt = now + 7000
      } else if (ui.arrived && now > leaveAt) ui.set({ arrived: false })
      alt.current!.textContent = Math.round(height + b.y).toLocaleString('en-IN')
      clock.current!.textContent = clockText(ride.climate.hour)
      ahead.update(ride.world, b)
      const known = !school && ahead.next !== null && ahead.left >= 0
      stone.current!.dataset.show = String(known)
      if (known) {
        const [n, u] = wayLeft(ahead.left)
        place.current!.textContent = ahead.next!.name
        left.current!.textContent = n
        unit.current!.textContent = u
      }
      const low = ride.fuel < 0.25
      state.current!.textContent = [
        ui.auto ? 'Auto-ride' : b.cruise > 0 && `Holding ${Math.round(b.cruise * 3.6)} km/h`, !ui.auto && ui.riding !== 'easy' && RIDING[ui.riding === 'manual' && !box ? 'semi' : ui.riding][0],
        loop.time < loop.wordUntil && loop.word, b.held && !school?.hold && 'Hill hold', loop.signal !== 0 && loop.flash !== 0 && !(box && ui.dash) && (loop.signal < 0 ? '◀ left' : 'right ▶'),
        low && `Fuel for ${Math.round(ride.fuel * TANK)} km`, ui.camera !== HOME_VIEW && `${ui.camera} camera`, ui.muted && 'Muted',
      ].filter(Boolean).join(' · ')
      // The lesson begins with a cold engine, and says so itself.
      const dead = !!box && !box.on && box.cranking === 0 && !(school && !box.stalled)
      stall.current!.dataset.show = String(dead)
      if (dead) {
        const key = manualKey('starter', ui.device, ui.padMake)
        stall.current!.textContent = `${box.stalled ? 'Stalled. ' : ''}${box.gear ? `Clutch in + ${key}` : `Press ${key}`} to ${box.stalled ? 'restart' : 'start'}`
      }
      const { next, stop } = loop
      const quietly = ui.title || ui.menu || ui.garage || ui.places || ui.photo || ui.passport || !!ui.rest || b.crashed > 0
      if (hint.current!.tabIndex !== (quietly || !(next || stop) ? -1 : 0)) hint.current!.tabIndex = quietly || !(next || stop) ? -1 : 0
      if (stop) board.current!.textContent = `Pulling over for the ${NEXT[stop.mark]}`
      else if (next) board.current!.textContent = `${NEXT[next.mark][0].toUpperCase()}${NEXT[next.mark].slice(1)} in ${Math.max(10, Math.round((next.s - b.s) / 10) * 10)} m`
      hint.current!.dataset.show = String(!quietly && !!(next || stop))
      hint.current!.dataset.stopping = String(!!stop)
      // Cruising steadily needs no instruments.
      if (Math.abs(b.speedKmh - refV) > 14 || b.v < 3 || b.gravel > 0.5 || (ui.riding !== 'easy' && !ui.auto && (!box || ui.dash))) {
        refV = b.speedKmh
        shownAt = now
      }
      root.current!.dataset.quiet = String(now - shownAt > 6000)
    }
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      off()
    }
  }, [])

  return (
    <>
      <div ref={root} className="hud" data-title={title} data-device={device}>
        <Dash />
        <div className="hud-dial">
          <span ref={speed} className="hud-speed">0</span>
          <span className="hud-unit">km/h</span>
          <span ref={gear} className="hud-gear" aria-label="Gear">N</span>
        </div>
        <div className="hud-place">
          <strong>{REGIONS[region].name}</strong>
          <span><span ref={alt}>0</span> m · <span ref={dist}>0</span> km ridden · <span ref={clock} /></span>
          <span ref={state} className="hud-state" />
        </div>
      </div>
      <div ref={stone} className="stone" data-title={title} data-device={device} data-show="false" aria-label="Distance to the next region">
        <span ref={place} />
        <strong><b ref={left} /> <i ref={unit} /></strong>
      </div>
      <button ref={hint} className="hint" data-device={device} tabIndex={-1} onClick={() => dispatchEvent(new CustomEvent('ride-action', { detail: 'stop' }))}>
        <span ref={board} /> · {device === 'touch' ? 'tap' : <kbd>{pressFor('stop', device, make)}</kbd>} <span className="hint-go">to pull over</span><span className="hint-no">to ride on</span>
      </button>
      <div ref={stall} className="stall" data-school={!!school} data-title={title} data-show="false" role="status" />
      <div ref={fade} className="crash-fade" />
    </>
  )
}
