import { useEffect, useRef, useState } from 'react'
import { DRIVE } from '../bike/drive.ts'
import { loop, ride } from '../core/ride.ts'
import { useUi } from '../core/store.ts'

const n = (x: number, d = 0) => x.toFixed(d).padStart(7)

/** F3: what the engine, the clutch and the controller are doing, every frame. */
export function Debug() {
  const show = useUi((s) => s.debug && !s.menu && !s.garage && !s.places && !s.photo && !s.passport)
  const text = useRef<HTMLPreElement>(null)
  const pull = useRef<HTMLElement>(null)
  const carry = useRef<HTMLElement>(null)
  const [zone, setZone] = useState([0, 0])

  useEffect(() => {
    if (!show) return
    let raf = 0
    let was = ''
    const tick = () => {
      raf = requestAnimationFrame(tick)
      const b = ride.bike
      const { box } = b
      const raw = loop.input?.raw
      const c = box?.spec.clutch ?? DRIVE.classic350.clutch
      if (was !== `${c.home} ${c.bite}`) {
        was = `${c.home} ${c.bite}`
        setZone([c.home, c.bite])
      }
      pull.current!.style.left = `${b.clutch * 100}%`
      carry.current!.style.width = `${(box?.engaged ?? 0) * 100}%`
      text.current!.textContent = [
        `mode      ${useUi.getState().riding}${box ? '' : '  (drivetrain idle)'}`,
        `engine    ${n(b.rpm)} rpm${box?.limiting ? '  LIMITER' : ''}${box && !box.on ? '  OFF' : ''}${box?.cranking ? '  STARTER' : ''}`,
        `gearbox   ${n(box?.gearboxRpm ?? 0)} rpm`,
        `slip      ${n(box?.slip ?? 0)} rpm${box?.locked ? '  locked' : ''}`,
        `torque    ${n(box?.torque ?? 0, 1)} Nm through the clutch`,
        `clutch    ${n(b.clutch, 2)} pulled ${n(box?.engaged ?? 0, 2)} engaged`,
        `gear      ${box ? (box.gear || 'N').toString().padStart(7) : n(b.gear + 1)}`,
        `speed     ${n(b.speedKmh, 1)} km/h ${n(b.accel, 1)} m/s²`,
        `throttle  ${n(b.throttle, 2)}  front ${b.braking.toFixed(2)}  rear ${b.rear.toFixed(2)}${b.abs > 0.3 ? '  ABS' : ''}`,
        `lug ${b.lug.toFixed(2)}  hop ${b.hop.toFixed(2)}  spin ${b.spin.toFixed(2)}  lift ${((b.lift * 180) / Math.PI).toFixed(1)}°  slope ${(Math.tan(b.roadPitch) * 100).toFixed(1)}%`,
        '',
        raw?.id ? raw.id.slice(0, 46) : 'no controller seen yet: press a button on it',
        `sticks    ${(raw?.axes ?? []).slice(0, 4).map((a) => a.toFixed(2).padStart(6)).join('')}`,
        `LT ${(raw?.buttons[6] ?? 0).toFixed(3)}  RT ${(raw?.buttons[7] ?? 0).toFixed(3)}`,
        `pressed   ${(raw?.buttons ?? []).map((v, i) => (v > 0.04 ? i : -1)).filter((i) => i >= 0).join(' ')}`,
      ].join('\n')
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [show])

  if (!show) return null
  return (
    <div className="debug" aria-hidden>
      <pre ref={text} />
      {/* Let go on the left, fully pulled on the right, the friction zone in between. */}
      <div className="debug-clutch">
        <u style={{ left: `${zone[0] * 100}%`, width: `${(zone[1] - zone[0]) * 100}%` }} />
        <i ref={pull} />
      </div>
      <div className="debug-clutch"><b ref={carry} /></div>
    </div>
  )
}
