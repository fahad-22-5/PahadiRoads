import { useEffect, useRef, useState } from 'react'
import { clockText } from '../core/climate.ts'
import { note } from '../core/passport.ts'
import { dawnOnTheMassif, FILTERS, matrixText, print } from '../core/photo.ts'
import { loop, ride } from '../core/ride.ts'
import { useUi } from '../core/store.ts'
import { padName } from '../core/pad.ts'
import { useDevice } from './keys.ts'
import { Stroll } from './Touch.tsx'
import { REGIONS } from '../world/regions.ts'

export function Photo() {
  const show = useUi((s) => s.photo && !s.garage)
  return show ? <Studio /> : null
}

function Studio() {
  const region = useUi((s) => s.region)
  const { device, make } = useDevice()
  const help = device === 'touch' ? 'Drag to look · pinch to zoom · left thumb to walk' : device === 'pad' ? `Sticks to move and look · ${padName(make, 'lt')} ${padName(make, 'rt')} down and up · ${padName(make, 'lb')} ${padName(make, 'rb')} zoom · ${padName(make, 'x')} takes it` : 'Drag to look · W A S D to move · E Q up and down · scroll to zoom'
  const [filter, setFilter] = useState(FILTERS[0])
  const [frame, setFrame] = useState(true)
  const [hour, setHour] = useState(ride.climate.hour)
  const [said, setSaid] = useState('')
  const [busy, setBusy] = useState(false)
  const shine = useRef<HTMLDivElement>(null)

  // The preview is the same colour matrix that the saved picture gets.
  useEffect(() => {
    const cv = document.querySelector('canvas')!
    cv.style.filter = filter.id === 'none' ? '' : 'url(#film)'
    return () => void (cv.style.filter = '')
  }, [filter])

  const take = async () => {
    if (busy) return
    setBusy(true)
    try {
      const { yaw, pitch, fov, aspect, train } = loop.view
      const picture = await new Promise<HTMLCanvasElement>((ok) => (loop.shoot = ok))
      shine.current?.animate([{ opacity: 0.9 }, { opacity: 0 }], { duration: 420, easing: 'ease-out' })
      const height = Math.round(ride.world.journey.mix(ride.bike.z, (r) => r.altitude) + ride.bike.y)
      const blob = await print(picture, { filter, frame, title: REGIONS[region].name, line: `${clockText(hour)} · ${height.toLocaleString('en-IN')} m · Pahadi Roads` })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `pahadi-roads-${region}-${new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-')}.png`
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 20000)
      const dawn = dawnOnTheMassif(ride.climate.hour, yaw, pitch, fov, aspect)
      const done = note((b) => ({ photos: b.photos + 1, dawn: dawn ? 1 : b.dawn, train: train ? 1 : b.train }))
      setSaid(done.length ? `Saved to your downloads. ${done.map((w) => `${w.text}: done.`).join(' ')}` : 'Saved to your downloads.')
    } catch (e) {
      console.error(e)
      setSaid('The picture could not be saved. Try again.')
    }
    setBusy(false)
  }

  return (
    <div className="photo">
      <svg width="0" height="0" aria-hidden="true"><filter id="film" colorInterpolationFilters="sRGB"><feColorMatrix type="matrix" values={matrixText(filter.m)} /></filter></svg>
      {frame && <div className="photo-frame" aria-hidden="true" />}
      <div ref={shine} className="photo-shine" />
      <Stroll />
      <section className="photo-bar" aria-label="Photo mode">
        <p className="photo-help">{said || help}</p>
        <div className="photo-row">
          <label className="photo-time">
            <span>{clockText(hour)}</span>
            <input type="range" aria-label="Time of day" aria-valuetext={clockText(hour)} min={0} max={23.95} step={0.05} value={hour} onChange={(e) => {
              ride.climate.hour = +e.target.value
              setHour(+e.target.value)
            }} />
          </label>
          <div className="photo-films" role="group" aria-label="Film">
            {FILTERS.map((f) => <button key={f.id} aria-pressed={f === filter} onClick={() => setFilter(f)}>{f.name}</button>)}
            <button aria-pressed={frame} onClick={() => setFrame(!frame)}>Border</button>
          </div>
          <div className="photo-acts">
            <button className="take" data-first onClick={take} aria-disabled={busy}>Take photo</button>
            <button onClick={() => useUi.getState().set({ photo: false })}>Done</button>
          </div>
        </div>
      </section>
    </div>
  )
}
