import { useEffect, useRef, useState } from 'react'
import { DRIVE, type DriveSpec } from '../bike/drive.ts'
import { advice } from '../bike/drivetrain.ts'
import { useUi } from '../core/store.ts'
import { loop, ride } from '../core/ride.ts'

/** The hand sweeps from lower left round to lower right. */
const FROM = -135
const SWEEP = 270
const at = (deg: number, r: number) => {
  const a = ((deg - 90) * Math.PI) / 180
  return [100 + Math.cos(a) * r, 100 + Math.sin(a) * r] as const
}
const BARS = [['clutch', 'Clutch'], ['throttle', 'Gas'], ['front', 'Front'], ['rear', 'Rear']] as const

/** The instruments of Manual mode. Drawn once for each bike; the hand and the bars are moved every frame without React. */
export function Dash() {
  const [spec, setSpec] = useState<DriveSpec>(DRIVE.classic350)
  const root = useRef<HTMLDivElement>(null)
  const top = Math.ceil(spec.redline / 1000) + 1
  const way = (rpm: number) => FROM + (SWEEP * rpm) / (top * 1000)

  useEffect(() => {
    const el = root.current!
    const find = <T extends Element>(q: string) => el.querySelector<T>(q)!
    const hand = find<SVGLineElement>('.dash-hand')
    const gear = find<SVGTextElement>('.dash-gear')
    const speed = find<SVGTextElement>('.dash-speed')
    const lamps = { stall: find<SVGElement>('[data-lamp=stall]'), abs: find<SVGElement>('[data-lamp=abs]'), left: find<SVGElement>('[data-lamp=left]'), right: find<SVGElement>('[data-lamp=right]'), up: find<SVGElement>('[data-lamp=up]'), down: find<SVGElement>('[data-lamp=down]') }
    const bars = Object.fromEntries(BARS.map(([k]) => [k, find<HTMLElement>(`[data-bar=${k}] i`)])) as Record<(typeof BARS)[number][0], HTMLElement>
    let raf = 0
    let shown = 0
    let wrote = ''
    /** Which way the arrow points, and for how long it has wanted to. */
    let arrow = 0
    let wish = 0
    let since = 0
    let last = performance.now()
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick)
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      const b = ride.bike
      const { box } = b
      if (!box) return
      if (box.spec !== spec) return setSpec(box.spec)
      // A real hand has a little weight.
      shown += (Math.min(b.rpm, top * 1000) - shown) * (1 - Math.exp(-22 * dt))
      hand.style.transform = `rotate(${way(shown).toFixed(2)}deg)`
      bars.clutch.style.transform = `scaleY(${b.clutch.toFixed(3)})`
      bars.throttle.style.transform = `scaleY(${b.throttle.toFixed(3)})`
      bars.front.style.transform = `scaleY(${b.braking.toFixed(3)})`
      bars.rear.style.transform = `scaleY(${b.rear.toFixed(3)})`
      const says = useUi.getState().shiftLight ? advice(box, b.throttle) : 0
      if (says !== wish) since = now
      wish = says
      // Not at every flicker of the wrist.
      if (now - since > 220) arrow = wish
      const text = `${arrow} ${box.gear || 'N'} ${Math.abs(Math.round(b.speedKmh))} ${!box.on} ${b.abs > 0.3} ${loop.flash}`
      if (text === wrote) return
      wrote = text
      gear.textContent = String(box.gear || 'N')
      gear.dataset.n = String(box.gear === 0)
      speed.textContent = String(Math.abs(Math.round(b.speedKmh)))
      lamps.stall.dataset.on = String(!box.on)
      lamps.abs.dataset.on = String(b.abs > 0.3)
      lamps.up.dataset.on = String(arrow > 0)
      lamps.down.dataset.on = String(arrow < 0)
      lamps.left.dataset.on = String(loop.flash < 0)
      lamps.right.dataset.on = String(loop.flash > 0)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [spec])

  const { bite, home } = spec.clutch
  const [ax, ay] = at(way(spec.redline), 88)
  const [bx, by] = at(way(top * 1000), 88)
  return (
    <div ref={root} className="dash" aria-hidden>
      <svg className="dash-clock" viewBox="0 0 200 200">
        <circle className="dash-face" cx="100" cy="100" r="97" />
        <path className="dash-red" d={`M ${ax} ${ay} A 88 88 0 0 1 ${bx} ${by}`} />
        {Array.from({ length: top * 2 + 1 }, (_, i) => {
          const deg = way(i * 500)
          const [x1, y1] = at(deg, 91)
          const [x2, y2] = at(deg, i % 2 ? 85 : 80)
          const [x, y] = at(deg, 69)
          return <g key={i}><line className="dash-tick" x1={x1} y1={y1} x2={x2} y2={y2} />{i % 2 === 0 && <text className="dash-num" x={x} y={y}>{i / 2}</text>}</g>
        })}
        <text className="dash-gear" x="100" y="96">N</text>
        <text className="dash-speed" x="100" y="148">0</text>
        <text className="dash-unit" x="100" y="162">km/h</text>
        {/* Short, and out by the numbers, so it never crosses the gear. */}
        <line className="dash-hand" x1="100" y1="50" x2="100" y2="12" style={{ transformOrigin: '100px 100px' }} />
        <path className="dash-lamp shift" data-lamp="up" d="M 134 74 l 8 12 h -16 z" />
        <path className="dash-lamp shift" data-lamp="down" d="M 134 86 l 8 -12 h -16 z" />
        <circle className="dash-lamp" data-lamp="stall" cx="100" cy="180" r="6" />
        <circle className="dash-lamp amber" data-lamp="abs" cx="118" cy="177" r="4.5" />
        <path className="dash-lamp green" data-lamp="left" d="M 62 100 l -11 -7 v 14 z" />
        <path className="dash-lamp green" data-lamp="right" d="M 138 100 l 11 -7 v 14 z" />
      </svg>
      <div className="dash-bars">
        {BARS.map(([k, name]) => (
          <div key={k} data-bar={k}>
            <span>
              {k === 'clutch' && <u style={{ bottom: `${home * 100}%`, height: `${(bite - home) * 100}%` }} />}
              <i />
            </span>
            {name}
          </div>
        ))}
      </div>
    </div>
  )
}
