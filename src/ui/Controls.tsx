import { useEffect, useRef, useState } from 'react'
import { Calibration, KEY_WORDS, keyName, KEYS_START, PAD_START, PAD_WORDS, rebind, TRIM, type KeyAct, type PadAct } from '../core/binds.ts'
import { padName, type PadButton } from '../core/pad.ts'
import { loop } from '../core/ride.ts'
import { useUi } from '../core/store.ts'
import { settle } from './keys.ts'

/** Teaches the game where a worn or stiff trigger begins and ends. */
function Triggers() {
  const { trims, padMake, set } = useUi()
  const [say, setSay] = useState<Calibration['say'] | ''>('')
  const left = useRef<HTMLElement>(null)
  const right = useRef<HTMLElement>(null)
  const running = say === 'rest' || say === 'squeeze'

  // Shows both triggers all the time, and learns from them while asked to.
  useEffect(() => {
    let raf = 0
    let last = performance.now()
    const c = running ? new Calibration() : null
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick)
      const raw = loop.input?.raw.id ? loop.input.raw.buttons : []
      const at = [raw[6] ?? 0, raw[7] ?? 0]
      left.current!.style.transform = `scaleX(${at[0]})`
      right.current!.style.transform = `scaleX(${at[1]})`
      if (!c) return
      c.step(Math.min(0.1, (now - last) / 1000), at[0], at[1])
      last = now
      if (c.say === 'done') set({ trims: c.trims })
      if (c.say !== 'rest') setSay(c.say)
      if (c.say === 'done' || c.say === 'failed') cancelAnimationFrame(raf)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [running, set])

  const names = [padName(padMake, 'lt'), padName(padMake, 'rt')]
  const changed = trims.some((t) => t[0] !== TRIM[0] || t[1] !== TRIM[1])
  return (
    <div className="triggers">
      <h3>Triggers</h3>
      {[left, right].map((el, i) => (
        <div key={i} className="trigger"><b>{names[i]}</b>
          <span><i ref={el} /><u style={{ left: `${trims[i][0] * 100}%` }} /><u style={{ left: `${trims[i][1] * 100}%` }} /></span>
        </div>
      ))}
      <p role="status">{say === 'rest' ? `Let go of ${names[0]} and ${names[1]}.`
        : say === 'squeeze' ? 'Now squeeze both right in, and hold them there.'
        : say === 'done' ? 'Learned. Let go is nothing, and right in is everything.'
        : say === 'failed' ? 'Both triggers have to move most of the way. Nothing was changed.'
        : 'If the clutch never quite lets go, or the throttle never opens fully, calibrate.'}</p>
      <div className="pair">
        <button className="quiet" disabled={running} onClick={() => setSay('rest')}>Calibrate</button>
        <button className="quiet" disabled={running || !changed} onClick={() => { set({ trims: [TRIM, TRIM] }); setSay('') }}>Forget it</button>
      </div>
    </div>
  )
}

/** Where every button and key of Manual mode can be changed. */
export function Controls() {
  const { device, pads, keys, padMake, swapped, set } = useUi()
  const [page, setPage] = useState<'pad' | 'key'>(device === 'pad' ? 'pad' : 'key')
  const [asked, setAsked] = useState('')
  const stop = useRef<(() => void) | null>(null)
  useEffect(() => () => stop.current?.(), [])

  const ask = (act: string) => {
    setAsked(act)
    stop.current = loop.input!.ask(page, (x) => {
      setAsked('')
      if (!x) return
      const s = useUi.getState()
      if (page === 'pad') s.set({ pads: rebind(s.pads, act as PadAct, x as PadButton) })
      else s.set({ keys: rebind(s.keys, act as KeyAct, x) })
    })
  }
  const turn = (to: 'pad' | 'key') => {
    stop.current?.()
    setAsked('')
    setPage(to)
  }
  const rows: [string, string, string | null][] = page === 'pad'
    ? (Object.keys(PAD_WORDS) as PadAct[]).map((a) => [a, PAD_WORDS[a], pads[a] && padName(padMake, pads[a])])
    : (Object.keys(KEY_WORDS) as KeyAct[]).map((a) => [a, KEY_WORDS[a], keys[a] && keyName(keys[a])])
  return (
    <div className="menu-wrap">
      <section className="menu controls" role="dialog" aria-label="Buttons and keys">
        <h2>Buttons and keys</h2>
        <div className="modes pages" role="group" aria-label="Which controls">
          <button aria-pressed={page === 'pad'} onClick={() => turn('pad')} data-first ref={page === 'pad' ? settle : undefined}>Controller</button>
          <button aria-pressed={page === 'key'} onClick={() => turn('key')} ref={page === 'key' ? settle : undefined}>Keyboard</button>
          <p>For Manual mode. Choose a line, then press the new {page === 'pad' ? 'button' : 'key'}. If something else was using it, the two change places. {page === 'pad' ? padName(padMake, 'start') : 'Esc'} cancels.</p>
        </div>
        <div className="binds">
          {rows.map(([act, what, on]) => (
            <button key={act} onClick={() => ask(act)} data-asked={asked === act} aria-label={`${what}: ${on ?? 'not set'}`}>
              <span>{what}</span><kbd>{asked === act ? 'Press it now' : (on ?? '—')}</kbd>
            </button>
          ))}
        </div>
        {page === 'pad' && (
          <label>Steer with the right stick, shift with the left
            <input type="checkbox" checked={swapped} onChange={(e) => set({ swapped: e.target.checked })} />
          </label>
        )}
        {page === 'pad' && <Triggers />}
        <button className="quiet" onClick={() => set(page === 'pad' ? { pads: PAD_START, swapped: false } : { keys: KEYS_START })}>Put the {page === 'pad' ? 'controller' : 'keyboard'} back as it was</button>
        <button onClick={() => set({ controls: false })}>Back to the settings</button>
      </section>
    </div>
  )
}
