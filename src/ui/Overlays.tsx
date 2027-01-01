import { Fragment, useEffect, useState } from 'react'
import { Controls } from './Controls.tsx'
import { endLesson, ride, school, startLesson } from '../core/ride.ts'
import { controlsList, pressFor, useDevice, settle } from './keys.ts'
import { clockText, WEATHER_NAMES, type WeatherChoice } from '../core/climate.ts'
import { padName } from '../core/pad.ts'
import { handsOn, RIDING, type Riding } from '../core/modes.ts'
import { useUi, type Quality } from '../core/store.ts'

export function Title() {
  const title = useUi((s) => (s.title || (!!school && s.loading)) && !s.menu && !s.garage && !s.places && !s.photo && !s.passport)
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

/** In the lesson there is nowhere to go but on, or home. */
function LessonMenu() {
  const s = useUi()
  return (
    <div className="menu-wrap">
      <section className="menu" role="dialog" aria-label="Riding lesson">
        <h2>Riding lesson</h2>
        <label>Sound
          <input type="range" min={0} max={1} step={0.05} value={s.volume} onChange={(e) => s.set({ volume: +e.target.value, muted: false })} />
        </label>
        <label>Music
          <input type="range" min={0} max={1} step={0.05} value={s.music} onChange={(e) => s.set({ music: +e.target.value, muted: false })} />
        </label>
        <ManualSettings />
        <button className="quiet" onClick={() => { s.set({ menu: false }); school!.restart() }}>Start the lesson again</button>
        <button className="quiet" onClick={endLesson}>Leave the lesson</button>
        <button onClick={() => s.set({ menu: false })} data-first ref={settle}>Back to the lesson</button>
      </section>
    </div>
  )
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

/** Easy, Semi or Manual, one press away. */
function Modes() {
  const riding = useUi((s) => s.riding)
  const device = useUi((s) => s.device)
  const manual = riding === 'manual' && device !== 'touch'
  return (
    <div className="modes" role="group" aria-label="Riding mode">
      {(Object.keys(RIDING) as Riding[]).map((m) => <button key={m} aria-pressed={riding === m} onClick={() => useUi.getState().set({ riding: m })}>{RIDING[m][0]}</button>)}
      <p>{riding === 'manual' && !manual ? 'Manual needs a controller or a keyboard. On this screen it rides like Semi.' : RIDING[riding][1]}</p>
      {manual && <button className="learn" onClick={startLesson}>Take the 2-minute riding lesson</button>}
    </div>
  )
}

/** The switches that only matter with a clutch in the hand. */
const AIDS = [
  ['antiStall', 'Anti-stall', 'Slips the clutch before the engine can die.'],
  ['autoBlip', 'Auto-blip', 'Blips the throttle when you change down.'],
  ['hillHold', 'Hill hold', 'Brake to a stop on a hill and it stays until the clutch takes over.'],
  ['shiftLight', 'Shift light', 'An arrow beside the gear says when to change.'],
  ['dash', 'Rev counter and bars', ''],
] as const
function ManualSettings() {
  const s = useUi()
  return (
    <fieldset className="aids">
      <legend>Manual</legend>
      {AIDS.map(([k, name, what]) => (
        <label key={k}><span>{name}{what && <small>{what}</small>}</span>
          <input type="checkbox" checked={s[k]} onChange={(e) => s.set({ [k]: e.target.checked })} />
        </label>
      ))}
      <button className="quiet" onClick={() => s.set({ controls: true })}>Change buttons and keys</button>
    </fieldset>
  )
}

export function Menu() {
  const s = useUi()
  if (!s.menu) return null
  if (s.controls) return <Controls />
  if (school) return <LessonMenu />
  const { device } = s
  const act = (detail: string) => dispatchEvent(new CustomEvent('ride-action', { detail }))
  const pick = (v: string) =>
    s.set(v === 'auto' ? { qualityChoice: 'auto' } : { qualityChoice: v as Quality, quality: v as Quality })
  return (
    <div className="menu-wrap">
      <section className="menu" role="dialog" aria-label="Settings">
        <h2>Rest stop</h2>
        <Modes />
        {s.riding === 'manual' && device !== 'touch' && <ManualSettings />}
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
            <option value="ultra">Ultra, for strong graphics cards</option>
          </select>
        </label>
        {s.quality !== 'low' && <>
          <label>Motion blur
            <input type="checkbox" checked={s.blur} onChange={(e) => s.set({ blur: e.target.checked })} />
          </label>
          <label>Depth of field
            <input type="checkbox" checked={s.focus} onChange={(e) => s.set({ focus: e.target.checked })} />
          </label>
        </>}
        <label>Sound
          <input type="range" min={0} max={1} step={0.05} value={s.volume} onChange={(e) => s.set({ volume: +e.target.value, muted: false })} />
        </label>
        <label>Music
          <input type="range" min={0} max={1} step={0.05} value={s.music} onChange={(e) => s.set({ music: +e.target.value, muted: false })} />
        </label>
        <label>Cornering help
          <input type="range" min={0} max={0.9} step={0.05} value={s.assist} onChange={(e) => s.set({ assist: +e.target.value })} />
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
          {controlsList(device, s.padMake, handsOn(s.riding, ride.bike.spec, device) && s).map(([key, what]) => <Fragment key={key}><dt>{key}</dt><dd>{what}</dd></Fragment>)}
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
