import { useState } from 'react'
import { clockText } from '../core/climate.ts'
import { loop, ride } from '../core/ride.ts'
import { ahead, wayLeft } from '../core/ahead.ts'
import { settle } from './keys.ts'
import { useUi } from '../core/store.ts'
import { usePassport } from '../core/passport.ts'
import { REGIONS } from '../world/regions.ts'
import { Stamp } from './Passport.tsx'

/** Nice things to say about nothing much. */
const WORDS = {
  chai: ['Ginger, cardamom, too much sugar. The tank is full as well.', 'The glass is too hot to hold, so there is no hurry. The tank is full as well.', 'Two minutes for the noodles, twenty for the gossip. The tank is full as well.'],
  view: ['Nothing to do here except look.', 'Everyone lowers their voice at this one.', 'The binoculars stopped working in 1986. You will not need them.'],
  shrine: ['One ring of the bell, for the road ahead.', 'Somebody has left fresh marigolds.', 'Even the trucks turn their music down here.'],
}

/** A card on the table while the bike stands still. The world carries on behind it. */
export function Rest() {
  const rest = useUi((s) => (s.photo || s.passport || s.menu || s.garage || s.places ? null : s.rest))
  const { book } = usePassport()
  const [hour, setHour] = useState(0)
  if (!rest) return null
  const { mark, region, fresh } = rest
  const day = book.stamps[`${region}/${mark}`]
  const title = mark === 'chai' ? 'Chai break' : mark === 'view' ? 'A place to look from' : region === 'meghalaya' ? 'Falling water' : 'A quiet minute'
  const linger = () => {
    ride.climate.hour = (ride.climate.hour + 1) % 24
    loop.fade = 1
    setHour(ride.climate.hour)
  }
  return (
    <section className="rest" aria-label={title}>
      {day && <div className="rest-stamp" data-fresh={fresh}><Stamp region={region} mark={mark} day={day} /></div>}
      <div>
        <h2>{title}</h2>
        <p>{WORDS[mark][Math.floor(ride.bike.s / 100) % 3]}</p>
        {fresh && <p className="rest-new">New stamp for {REGIONS[region].name}</p>}
        {ahead.next && ahead.left >= 0 && <p className="rest-next">{ahead.next.name} is {wayLeft(ahead.left).join(' ')} further on.</p>}
        <div className="rest-acts">
          <button onClick={() => useUi.getState().set({ rest: null })} data-first ref={settle}>Ride on</button>
          <button className="quiet" onClick={linger}>Stay an hour{hour ? ` (${clockText(hour)})` : ''}</button>
          <button className="quiet" onClick={() => useUi.getState().set({ photo: true })}>Photo</button>
          <button className="quiet" onClick={() => useUi.getState().set({ passport: true })}>Passport</button>
        </div>
      </div>
    </section>
  )
}
