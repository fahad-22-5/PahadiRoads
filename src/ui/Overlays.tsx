import { Fragment, useEffect, useState } from 'react'
import { controlsList, pressFor, useDevice, settle } from './keys.ts'
import { clockText, WEATHER_NAMES, type WeatherChoice } from '../core/climate.ts'
import { ride } from '../core/ride.ts'
import { padName } from '../core/pad.ts'
import { useUi, type Quality } from '../core/store.ts'

export function Title() {
  const title = useUi((s) => s.title && !s.menu && !s.garage && !s.places && !s.photo && !s.passport)
  const loading = useUi((s) => s.loading)
  const failed = useUi((s) => s.failed)
  const { device, make } = useDevice()
  const go = device === 'touch' ? 'Tap to ride' : device === 'pad' ? `Squeeze ${pressFor('go', device, make)} to ride` : 'Press W or ↑ to ride'
  const more = device === 'touch' ? 'The bike rides itself until you take the bars' : device === 'pad' ? `Left stick steer · Right stick look · ${padName(make, 'lt')} brake · ${padName(make, 'a')} back brake · ${padName(make, 'b')} pull over · ${padName(make, 'start')} everything else` : 'W A S D ride · Drag to look around · Space back brake · T auto-ride · F pull over · C camera · P photo · B passport · G garage · J journeys · Esc settings'
  return (
    <div className="title" data-show={title} data-tap={title && !loading && device === 'touch'} aria-hidden={!title} onClick={() => useUi.getState().set({ title: false })}>
      <h1>Pahadi Roads</h1>
      <p>{failed ? 'The bike could not be loaded. Check your connection, then refresh the page.' : loading ? 'Rolling out the bike…' : go}</p>
      <p className="title-keys">{more}</p>
    </div>
  )
}

/** Says something once, then goes away. */
export function Notice() {
  const notice = useUi((s) => s.notice)
  const [last, setLast] = useState('')
  useEffect(() => {
    if (!notice) return
    setLast(notice)
    const id = setTimeout(() => useUi.getState().set({ notice: '' }), 8000)
    return () => clearTimeout(id)
  }, [notice])
  return <p className="notice" role="status" data-show={!!notice}>{notice || last}</p>
}

export function Loading() {
  const loading = useUi((s) => s.loading)
  return <div className="loading" data-show={loading} />
}

/** Time stands still while the settings are open, so the slider can own the clock. */
function TimeOfDay() {
  const [hour, setHour] = useState(ride.climate.hour)
  const move = (h: number) => {
    ride.climate.hour = h
    setHour(h)
  }
  return (
    <div className="menu-time">
      <label>Time of day
        <output>{clockText(hour)}</output>
      </label>
      <input type="range" aria-label="Time of day" aria-valuetext={clockText(hour)} min={0} max={23.75} step={0.25} value={hour} onChange={(e) => move(+e.target.value)} />
    </div>
  )
}

export function Menu() {
  const s = useUi()
  if (!s.menu) return null
  const { device } = s
  const act = (detail: string) => dispatchEvent(new CustomEvent('ride-action', { detail }))
  const pick = (v: string) =>
    s.set(v === 'auto' ? { qualityChoice: 'auto' } : { qualityChoice: v as Quality, quality: v as Quality })
  return (
    <div className="menu-wrap">
      <section className="menu" role="dialog" aria-label="Settings">
        <h2>Rest stop</h2>
        <TimeOfDay />
        <label>Let time pass
          <input type="checkbox" checked={s.flow} onChange={(e) => s.set({ flow: e.target.checked })} />
        </label>
        <label>Weather
          <select value={s.weather} onChange={(e) => s.set({ weather: e.target.value as WeatherChoice })}>
            <option value="auto">As it comes</option>
            {Object.entries(WEATHER_NAMES).map(([k, name]) => <option key={k} value={k}>{name}</option>)}
          </select>
        </label>
        <hr />
        <label>Quality
          <select value={s.qualityChoice} onChange={(e) => pick(e.target.value)}>
            <option value="auto">Automatic ({s.quality})</option>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
          </select>
        </label>
        <label>Sound
          <input type="range" min={0} max={1} step={0.05} value={s.volume} onChange={(e) => s.set({ volume: +e.target.value, muted: false })} />
        </label>
        <label>Music
          <input type="range" min={0} max={1} step={0.05} value={s.music} onChange={(e) => s.set({ music: +e.target.value, muted: false })} />
        </label>
        <label>Cornering help
          <input type="range" min={0} max={0.9} step={0.05} value={s.assist} onChange={(e) => s.set({ assist: +e.target.value })} />
        </label>
        <label>Gearbox
          <select value={s.gearbox} onChange={(e) => s.set({ gearbox: e.target.value as 'auto' | 'manual' })}>
            <option value="auto">Automatic</option>
            <option value="manual">Manual</option>
          </select>
        </label>
        {device === 'touch' && (
          <label>Steering
            <select value={s.steering} onChange={(e) => s.set({ steering: e.target.value as 'thumb' | 'tilt' })}>
              <option value="thumb">Thumb</option>
              <option value="tilt">Tilt the phone</option>
            </select>
          </label>
        )}
        {device !== 'keys' && (
          <label>Vibration
            <input type="checkbox" checked={s.vibrate} onChange={(e) => s.set({ vibrate: e.target.checked })} />
          </label>
        )}
        <dl>
          {controlsList(device, s.padMake).map(([key, what]) => <Fragment key={key}><dt>{key}</dt><dd>{what}</dd></Fragment>)}
        </dl>
        {device === 'touch' && document.fullscreenEnabled && (
          <button className="quiet" onClick={() => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen({ navigationUI: 'hide' })).catch(() => {})}>Full screen on or off</button>
        )}
        <button className="quiet" onClick={() => s.set({ menu: false, places: true })}>Choose another region</button>
        <button className="quiet" onClick={() => s.set({ menu: false, passport: true })}>Open the passport</button>
        <button className="quiet" onClick={() => s.set({ menu: false, garage: true })}>Visit the garage</button>
        {device !== 'keys' && <button className="quiet" onClick={() => s.set({ menu: false, photo: true })}>Take a photo</button>}
        {device !== 'keys' && <button className="quiet" onClick={() => { s.set({ menu: false }); act('reset') }}>Put the bike back in its lane</button>}
        <button onClick={() => s.set({ menu: false })} data-first ref={settle}>Back to the road</button>
      </section>
    </div>
  )
}
