import { useEffect, useRef } from 'react'
import { BIKE_IDS, BIKES, STATS, type BikeId } from '../bike/spec.ts'
import { ADDON_IDS, ADDONS, balance, buy, type Item, look, owns, PAINT_PRICE, priceOf, repaint, toggle, useGarage } from '../core/garage.ts'
import { ride, saveRide } from '../core/ride.ts'
import { useUi } from '../core/store.ts'

const km = (n: number) => `${n.toLocaleString('en-IN', { maximumFractionDigits: 1 })} km`
const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`
const same = (a: Item | null, b: Item) => JSON.stringify(a) === JSON.stringify(b)
const show = (view: BikeId) => useGarage.setState((g) => (g.view === view ? { revs: g.revs + 1 } : { view, trying: null }))
const close = () => useUi.getState().set({ garage: false })

/** The lotus painted on the back of every truck. */
function Lotus() {
  return (
    <svg className="lotus" viewBox="-30 -26 60 32" aria-hidden="true">
      {[-72, 72, -48, 48, -24, 24, 0].map((a, i) => (
        <path key={a} d="M0 4C-8-4-8-15 0-24C8-15 8-4 0 4Z" transform={`rotate(${a} 0 4)`} fill={i < 2 ? 'var(--teal)' : i < 4 ? 'var(--mustard)' : i < 6 ? '#c2473a' : 'var(--maroon)'} stroke="var(--cream)" strokeWidth="1.4" />
      ))}
    </svg>
  )
}

function Shop() {
  const { owned, view, trying } = useGarage()
  const action = useRef<HTMLButtonElement>(null)
  const metres = ride.bike.distance
  const purse = balance(owned, metres)
  const bike = BIKES[view]
  const mine = owned.bikes.includes(view)
  const shown = look(owned, view, trying)
  const now = BIKES[owned.current]

  useEffect(() => {
    action.current?.focus()
    const walk = (step: number) => {
      const i = BIKE_IDS.indexOf(useGarage.getState().view)
      show(BIKE_IDS[(i + step + BIKE_IDS.length) % BIKE_IDS.length])
    }
    const keys = (e: KeyboardEvent) => {
      const step = e.code === 'ArrowRight' ? 1 : e.code === 'ArrowLeft' ? -1 : 0
      if (step) walk(step)
    }
    const flip = (e: Event) => walk((e as CustomEvent<number>).detail)
    addEventListener('keydown', keys)
    addEventListener('flip', flip)
    return () => {
      removeEventListener('keydown', keys)
      removeEventListener('flip', flip)
    }
  }, [])

  const attempt = (item: Item) => useGarage.setState((g) => ({ trying: same(g.trying, item) ? null : item }))
  const choosePaint = (i: number) => {
    const item: Item = { kind: 'paint', bike: view, paint: i }
    if (mine && owns(owned, item)) useGarage.setState({ owned: repaint(owned, view, i), trying: null })
    // Going back to the colour it already wears ends the trial.
    else if (owned.fit[view].paint === i) useGarage.setState({ trying: null })
    else useGarage.setState({ trying: item })
  }
  const chooseAddon = (addon: (typeof ADDON_IDS)[number]) => {
    const item: Item = { kind: 'addon', addon }
    if (mine && owns(owned, item)) useGarage.setState({ owned: toggle(owned, view, addon), trying: null })
    else attempt(item)
  }

  // ---- one main button, which always says exactly what it will do
  const wanted: Item | null = !mine ? { kind: 'bike', bike: view } : trying
  const wantedName = wanted && (wanted.kind === 'bike' ? `the ${bike.name}` : wanted.kind === 'paint' ? `${bike.paints[wanted.paint].name} paint` : ADDONS[wanted.addon].said)
  const short = wanted ? Math.round((priceOf(wanted) - purse) * 10) / 10 : 0
  const pay = () => {
    const next = wanted && buy(owned, wanted, metres, view)
    if (!next) return
    useGarage.setState({ owned: next, trying: wanted.kind === 'bike' ? trying : null })
    if (wanted.kind === 'bike') useGarage.setState((g) => ({ revs: g.revs + 1 }))
    // Distance and spending are saved apart, so save both together now.
    saveRide()
  }
  const rideIt = () => {
    useGarage.setState({ owned: { ...owned, current: view } })
    close()
  }

  return (
    <div className="garage" role="dialog" aria-label="Garage">
      <nav className="bikes" aria-label="Bikes">
        {BIKE_IDS.map((id) => (
          <button key={id} aria-pressed={id === view} onClick={() => show(id)}>
            {BIKES[id].name}
            <span>{id === owned.current ? 'Riding now' : owned.bikes.includes(id) ? 'Yours' : km(BIKES[id].price)}</span>
          </button>
        ))}
      </nav>

      <section className="card" aria-live="polite">
        <div className="card-body">
          <header>
            <Lotus />
            <h2>{!bike.name.startsWith(bike.maker) && <small>{bike.maker}</small>}{bike.name}</h2>
            <p>{bike.line}</p>
          </header>

          <dl className="stats">
            {STATS.map(([label, value]) => {
              const v = value(bike)
              const mark = value(now)
              return (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd role="img" aria-label={`${Math.round(v * 10)} out of 10`}>
                    <i style={{ width: `${v * 100}%` }} />
                    {view !== now.id && <b style={{ left: `${mark * 100}%` }} />}
                  </dd>
                </div>
              )
            })}
          </dl>
          {view !== now.id && <p className="key"><b /> your {now.name}</p>}

          <h3>Paint <em>{shown.paint.name}</em></h3>
          <div className="paints">
            {bike.paints.map((p, i) => {
              const have = mine && owns(owned, { kind: 'paint', bike: view, paint: i })
              return (
                <button key={p.name} aria-pressed={p === shown.paint} aria-label={have || (!mine && i === 0) ? p.name : `${p.name}, ${km(PAINT_PRICE)}`} onClick={() => choosePaint(i)}>
                  <i style={{ background: `linear-gradient(160deg, ${hex(p.paint)} 62%, ${hex(p.accent)} 63%)` }} />
                  <span>{have || (!mine && i === 0) ? '' : km(PAINT_PRICE)}</span>
                </button>
              )
            })}
          </div>

          <h3>Add-ons <em>fit any bike</em></h3>
          <div className="addons">
            {ADDON_IDS.map((a) => (
              <button key={a} aria-pressed={shown.addons.includes(a)} onClick={() => chooseAddon(a)}>
                {ADDONS[a].name}
                <span>{!owned.addons.includes(a) ? km(ADDONS[a].price) : owned.fit[view].addons.includes(a) ? 'Fitted' : 'Yours'}</span>
              </button>
            ))}
          </div>
        </div>

        <footer>
          <p className="purse"><strong>{km(purse)}</strong> to spend, one for each you ride</p>
          {wanted ? (
            <button ref={action} className="main" aria-disabled={short > 0} onClick={pay}>
              {short > 0 ? `Ride ${km(short)} more for ${wantedName}` : `Buy ${wantedName} for ${km(priceOf(wanted))}`}
            </button>
          ) : (
            <button ref={action} className="main" onClick={rideIt}>{view === owned.current ? 'Back to the road' : `Ride the ${bike.name}`}</button>
          )}
          <div className="also">
            <button onClick={() => useGarage.setState((g) => ({ revs: g.revs + 1 }))}>Start the engine</button>
            {(wanted || view !== owned.current) && <button onClick={close}>{wanted ? 'Leave without it' : `Keep the ${now.name}`}</button>}
          </div>
        </footer>
      </section>
    </div>
  )
}

export function Garage() {
  return useUi((s) => s.garage) ? <Shop /> : null
}
