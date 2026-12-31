import { useEffect, useState, type ReactNode } from 'react'
import { granted, MARKS, usePassport, WISHES, type Mark } from '../core/passport.ts'
import { settle } from './keys.ts'
import { useUi } from '../core/store.ts'
import { REGION_IDS, REGIONS, type RegionId } from '../world/regions.ts'

const INK: Record<RegionId, string> = { kasol: '#1f6b55', spiti: '#a8472a', sikkim: '#6a3d8a', darjeeling: '#24558f', meghalaya: '#12706c', munnar: '#4c7a22' }
const PLACE: Record<RegionId, string> = { kasol: 'PARVATI VALLEY', spiti: 'SPITI', sikkim: 'NORTH SIKKIM', darjeeling: 'DARJEELING', meghalaya: 'MEGHALAYA', munnar: 'MUNNAR' }
export const MARK_NAMES: Record<Mark, string> = { chai: 'Chai stop', view: 'Viewpoint', shrine: 'Shrine' }
export const markName = (m: Mark, r: RegionId) => (m === 'shrine' && r === 'meghalaya' ? 'Waterfall' : m === 'shrine' && (r === 'spiti' || r === 'sikkim') ? 'Stupa' : MARK_NAMES[m])

/** The picture in the middle of each stamp, on a 40 x 40 field. */
const art = (m: Mark, r: RegionId): ReactNode => {
  if (m === 'chai') return <><path d="M9 14h18v9a8 8 0 0 1-8 8h-2a8 8 0 0 1-8-8z" /><path d="M27 17h3a4 4 0 0 1 0 8h-3.4M6 34h24M14 10q-2-3 0-5t0-4M21 10q-2-3 0-5t0-4" fill="none" strokeWidth="2.2" /></>
  if (m === 'view') return <><path d="M2 32 14 11l7 11 5-7 12 17z" /><circle cx="31" cy="8" r="4" /></>
  if (r === 'meghalaya') return <><path d="M3 8h13v24H3zM25 5h12v27H25z" /><path d="M18.5 8v20M22 9v20M14 34q3-4 6 0t6 0" fill="none" strokeWidth="2.2" /></>
  if (r === 'spiti' || r === 'sikkim') return <><path d="M6 34h28v-4H6zM9 29h22l-2-4H11zM12 24a8 8 0 0 1 16 0zM17 15h6v-3h-6zM18 11h4L20 0z" /></>
  return <><path d="M8 34h24v-4H8zM11 29h18V19H11zM12 18q1-10 8-13 7 3 8 13zM19 4h2V-2h-2z" /><path d="M17.5 29v-6h5v6z" fill="var(--paper)" stroke="none" /></>
}

export function Stamp({ region, mark, day }: { region: RegionId; mark: Mark; day: string }) {
  const id = `ring-${region}-${mark}`
  // Nobody stamps a passport straight.
  const tilt = ((REGION_IDS.indexOf(region) * 7 + MARKS.indexOf(mark) * 11) % 23) - 11
  return (
    <svg className="stamp" viewBox="-60 -60 120 120" role="img" aria-label={`${markName(mark, region)}, ${REGIONS[region].name}, ${day}`} style={{ color: INK[region], rotate: `${tilt}deg` }}>
      <defs><path id={id} d="M-42.5 0a42.5 42.5 0 1 1 85 0a42.5 42.5 0 1 1-85 0" /></defs>
      <g fill="none" stroke="currentColor"><circle r="56" strokeWidth="3.5" /><circle r="51.5" strokeWidth="1.2" /><circle r="33" strokeWidth="1.6" /></g>
      <text fill="currentColor" fontSize="12.5" fontWeight="600" letterSpacing="1.2" textAnchor="middle"><textPath href={`#${id}`} startOffset="25%" dy="0">{PLACE[region]}</textPath></text>
      <g transform="translate(-20 -23)" fill="currentColor" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">{art(mark, region)}</g>
      <text y="26" fill="currentColor" fontSize="8.5" fontWeight="600" textAnchor="middle">{day}</text>
    </svg>
  )
}

export function Passport() {
  const show = useUi((s) => s.passport)
  const here = useUi((s) => s.region)
  const { book } = usePassport()
  const [page, setPage] = useState<RegionId | null>(null)
  const at = page ?? here
  const i = REGION_IDS.indexOf(at)
  const turn = (by: number) => setPage(REGION_IDS[(i + by + REGION_IDS.length) % REGION_IDS.length])
  useEffect(() => {
    if (!show) return
    const flip = (e: Event) => turn((e as CustomEvent<number>).detail)
    addEventListener('flip', flip)
    return () => removeEventListener('flip', flip)
  })
  if (!show) return null
  const close = () => {
    setPage(null)
    useUi.getState().set({ passport: false })
  }
  return (
    <div className="menu-wrap">
      <section className="passport" role="dialog" aria-label="Passport">
        <div className="leaf">
          <h2>{REGIONS[at].name}</h2>
          <p>{REGIONS[at].state}</p>
          <ul className="stamps">
            {MARKS.map((m) => {
              const day = book.stamps[`${at}/${m}`]
              return <li key={m}>{day ? <Stamp region={at} mark={m} day={day} /> : <span className="blank">{markName(m, at)}</span>}</li>
            })}
          </ul>
          <nav>
            <button onClick={() => turn(-1)} aria-label="Previous region">←</button>
            <span>Page {i + 1} of {REGION_IDS.length}</span>
            <button onClick={() => turn(1)} aria-label="Next region">→</button>
          </nav>
        </div>
        <div className="leaf">
          <h2>Along the way</h2>
          <p>Only if you feel like it</p>
          <ul className="wishes">
            {WISHES.map((w) => {
              const have = Math.min(w.need, w.have(book))
              return (
                <li key={w.id} data-done={granted(w, book)}>
                  <span>{w.text}</span>
                  <b>{granted(w, book) ? 'Done' : w.need > 1 ? `${have} of ${w.need}` : ''}</b>
                </li>
              )
            })}
          </ul>
          <button className="shut" onClick={close} data-first ref={settle}>Back to the road</button>
        </div>
      </section>
    </div>
  )
}
