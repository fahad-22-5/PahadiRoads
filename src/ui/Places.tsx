import { useState, type ReactNode } from 'react'
import { travel } from '../core/ride.ts'
import { ahead, wayLeft } from '../core/ahead.ts'
import { settle } from './keys.ts'
import { useUi } from '../core/store.ts'
import { REGION_IDS, REGIONS, type RegionId } from '../world/regions.ts'

/** Rows of tea, each a scalloped hedge. */
const hedge = (y: number, fill: string, lean = 0) => {
  let d = `M-10 ${y}`
  for (let x = -10; x < 210; x += 11) d += ` q5.5 -9 11 ${lean}`
  return <path key={y} d={`${d} V260 H-10Z`} fill={fill} />
}
const flags = (d: [number, number][]) => d.map(([x, y], i) => <rect key={i} x={x} y={y} width="8" height="8" fill={['#2f62a8', '#f3ead2', '#c23a2e', '#3a8a4c', '#e8ac34'][i % 5]} />)

/** Flat-colour scenes in the manner of old railway posters. 200 x 230. */
const ART: Record<RegionId, ReactNode> = {
  kasol: <>
    <rect width="200" height="230" fill="#f0b765" />
    <circle cx="142" cy="62" r="24" fill="#f9e3b0" />
    <path d="M0 120 L42 52 L66 84 L98 34 L136 92 L160 70 L200 118 V230 H0Z" fill="#8fa9b8" />
    <path d="M42 52 L54 68 L46 74 L38 68 L30 72Z M98 34 L114 58 L102 66 L94 58 L80 64Z M160 70 L171 83 L160 88 L150 80Z" fill="#fbf3e0" />
    <path d="M0 132 Q50 104 100 134 T200 122 V230 H0Z" fill="#3f6b5a" />
    <path d="M96 128 C130 150 70 168 104 188 S150 214 118 230 H188 C196 206 128 190 134 172 S132 146 104 128Z" fill="#5fa79b" />
    {[[18, 150, 1.3], [44, 168, 1.6], [170, 156, 1.4], [10, 196, 1.9], [186, 190, 1.9], [62, 204, 1.5]].map(([x, y, s], i) => <path key={i} transform={`translate(${x} ${y}) scale(${s})`} d="M0 -34 L9 -16 H5 L13 -2 H7 L16 14 H-16 L-7 -2 H-13 L-5 -16 H-9Z" fill={i > 2 ? '#173f3a' : '#25554a'} />)}
  </>,
  spiti: <>
    <rect width="200" height="230" fill="#3f8bab" />
    <path d="M0 96 L30 58 L58 86 L104 24 L148 82 L176 54 L200 80 V230 H0Z" fill="#d98a4e" />
    <path d="M104 24 L122 48 L108 54 L98 46 L88 50Z M30 58 L40 70 L28 74 L22 68Z M176 54 L188 68 L176 72 L168 64Z" fill="#fdf5e4" />
    <path d="M0 128 L70 96 L132 122 L200 104 V230 H0Z" fill="#b8643c" />
    <path d="M0 170 L58 138 L128 158 L200 146 V230 H0Z" fill="#e2b06a" />
    <g fill="#fdf5e4"><path d="M62 136 h22 v-20 h16 v-14 h22 v12 h20 v22 h14 v22 H62Z" /></g>
    <path d="M62 136 h22 v3 h-22z M84 116 h16 v3 h-16z M100 102 h22 v4 h-22z M122 114 h20 v3 h-20z M142 136 h14 v3 h-14z" fill="#8c2a20" />
    <path d="M68 144 h5 v6 h-5z M90 124 h5 v6 h-5z M106 112 h4 v6 h-4z M114 112 h4 v6 h-4z M128 122 h5 v6 h-5z M106 128 h4 v6 h-4z M114 128 h4 v6 h-4z M90 140 h5 v6 h-5z M128 138 h5 v6 h-5z" fill="#2b1a16" />
    <path d="M0 212 L0 168 Q26 176 60 230Z M200 212 V160 Q160 178 140 230 H200Z" fill="#f7f4ec" />
    <path d="M60 230 Q34 186 14 172 L24 173 Q56 190 82 230Z M140 230 Q158 190 180 170 L172 172 Q136 192 122 230Z" fill="#9fb8c2" />
  </>,
  sikkim: <>
    <rect width="200" height="230" fill="#f3dfae" />
    <path d="M0 90 L46 34 L82 76 L120 44 L200 112 V230 H0Z" fill="#a9c2bd" />
    <path d="M0 62 Q70 90 78 230 H0Z" fill="#1f5a50" /><path d="M200 48 Q128 96 126 230 H200Z" fill="#2d6f5b" />
    <path d="M36 88 q6 60 2 142 h13 q3 -84 -3 -136Z" fill="#f6f7f1" />
    <path d="M78 230 Q92 176 100 150 Q112 180 126 230Z" fill="#3e9c98" />
    <g transform="translate(152 116)"><path d="M-24 40 h48 v-20 h-48z" fill="#f3ead2" /><path d="M-34 22 Q0 8 34 22 L22 8 H-22Z" fill="#d9942e" /><path d="M-15 8 h30 v-12 h-30z" fill="#8c2a20" /><path d="M-24 -2 Q0 -14 24 -2 L13 -14 H-13Z" fill="#d9942e" /><path d="M-2 -14 L0 -28 L2 -14Z" fill="#d9942e" /><path d="M-5 40 v-13 h10 v13z M-18 26 h7 v7 h-7z M11 26 h7 v7 h-7z" fill="#5c1c17" /></g>
    <path d="M0 40 Q100 92 200 24" fill="none" stroke="#2b1a16" strokeWidth="1" />
    {flags([[14, 48], [30, 55], [46, 60], [62, 64], [78, 66], [94, 66], [110, 65], [126, 61], [142, 55], [158, 48], [174, 39]])}
  </>,
  darjeeling: <>
    <rect width="200" height="230" fill="#f2a477" />
    <rect y="66" width="200" height="60" fill="#f8c98d" />
    <path d="M0 104 L34 72 L60 88 L104 28 L142 78 L164 62 L200 96 V140 H0Z" fill="#c96f63" />
    <path d="M104 28 L130 62 L116 70 L106 60 L92 72 L82 60Z M34 72 L48 80 L36 88 L26 80Z M164 62 L178 76 L166 82 L156 70Z" fill="#fff1dc" />
    <path d="M0 122 Q60 104 120 120 T200 112 V230 H0Z" fill="#e9d2b4" />
    {[138, 150].map((y, i) => hedge(y, ['#5b8a45', '#467a3f'][i]))}
    <path d="M0 182 H200 V190 H0Z" fill="#6b4a3a" /><path d="M0 180 H200" stroke="#2b1a16" strokeWidth="2.5" />
    <g transform="translate(24 178)"><path d="M0 -8 h42 v-16 h-10 v-16 h-22 v16 h-10z" fill="#23558a" /><path d="M8 -42 h26 v4 h-26z M44 -24 h22 v16 h-22z" fill="#1c3f66" /><path d="M66 -42 h9 v18 h-9z M64 -46 h13 v5 h-13z" fill="#2b1a16" /><path d="M42 -26 h38 v18 h-38z" fill="#23558a" /><path d="M14 -36 h13 v10 h-13z" fill="#f2c67a" /><path d="M0 -10 h82 v4 h-82z" fill="#b5342b" />{[10, 34, 52, 68].map((x) => <circle key={x} cx={x} cy="-3" r="5.5" fill="#2b1a16" />)}</g>
    <path d="M96 128 q-12 -10 2 -18 q-2 -16 18 -14 q10 -16 28 -6 q20 -6 22 10 q18 4 8 18 q-14 12 -34 6 q-24 12 -44 4Z" fill="#fbf3e4" />
    <path d="M120 182 V150 h74 v32z" fill="#23558a" /><path d="M116 150 h82 v-5 h-82z" fill="#8c8a84" />{[126, 144, 162, 180].map((x) => <rect key={x} x={x} y="156" width="12" height="11" fill="#f2c67a" />)}{[132, 146, 170, 184].map((x) => <circle key={x} cx={x} cy="177" r="4.5" fill="#2b1a16" />)}
    {[206, 218].map((y, i) => hedge(y, ['#2f6238', '#1f4c30'][i]))}
  </>,
  meghalaya: <>
    <rect width="200" height="230" fill="#7fa7a5" />
    <path d="M0 28 q28 -18 52 0 q24 -20 54 0 q22 -16 46 2 q26 -14 48 2 V0 H0Z" fill="#dfe6da" />
    <path d="M0 60 H82 L92 230 H0Z" fill="#2c6750" /><path d="M200 74 H118 L108 230 H200Z" fill="#37785a" />
    <path d="M0 60 H82 V70 Q40 78 0 68Z M118 74 H200 V84 Q160 90 118 82Z" fill="#6fa554" />
    <path d="M36 70 h12 l5 160 h-22z M62 70 h6 l3 160 h-12z M146 84 h9 l4 146 h-16z" fill="#f4f8f3" />
    <path d="M80 230 Q100 186 122 230Z" fill="#bcd8d2" />
    <path d="M58 176 Q100 206 142 176" fill="none" stroke="#4a3425" strokeWidth="6" /><path d="M56 160 Q100 192 144 160" fill="none" stroke="#4a3425" strokeWidth="2.5" />
    {[70, 82, 94, 106, 118, 130].map((x) => <path key={x} d={`M${x} ${160 + 16 * Math.sin(((x - 56) / 88) * Math.PI)} l${x % 24 === 10 ? 3 : -3} 16`} stroke="#4a3425" strokeWidth="1.6" />)}
    <path d="M56 230 q-6 -46 -4 -78 q-26 -4 -22 -24 q16 -22 40 -6 q14 14 -6 28 q-2 40 2 80Z M144 230 q6 -46 4 -78 q26 -4 22 -24 q-16 -22 -40 -6 q-14 14 6 28 q2 40 -2 80Z" fill="#173f31" />
    <g stroke="#eef4ee" strokeWidth="1.3" opacity=".75">{Array.from({ length: 22 }, (_, i) => <path key={i} d={`M${(i * 47) % 210} ${(i * 83) % 200} l-5 17`} />)}</g>
  </>,
  munnar: <>
    <rect width="200" height="230" fill="#f4cf74" />
    <circle cx="56" cy="58" r="22" fill="#fbf0cc" />
    <path d="M0 100 Q42 62 84 88 Q132 44 200 92 V230 H0Z" fill="#8fb08a" />
    <path d="M0 122 Q70 92 130 116 Q170 100 200 112 V230 H0Z" fill="#5f9551" />
    {[132, 144].map((y, i) => hedge(y, ['#7fae4b', '#69a045'][i], -0.6))}
    <g transform="translate(66 150)"><path d="M-26 20 h52 v-15 h-52z" fill="#fbf0d8" /><path d="M-36 6 L-16 -14 H16 L36 6Z" fill="#b5452f" /><path d="M-4 20 v-11 h8 v11z M-18 9 h7 v6 h-7z M11 9 h7 v6 h-7z" fill="#5c1c17" /></g>
    {[174, 189, 205, 219].map((y, i) => hedge(y, ['#4f8c3d', '#3f7a38', '#2f6a34', '#22572e'][i], 0.4))}
    {[[164, 0], [181, 8], [150, 14]].map(([x, o], i) => <g key={i}><path d={`M${x} ${196 + o} L${x + 2} ${58 + o} h2 L${x + 6} ${196 + o}Z`} fill="#e9d9bb" /><path d={`M${x + 3} ${46 + o} q-17 10 -11 30 q-8 18 5 34 q16 4 14 -16 q12 -14 2 -28 q4 -14 -10 -20Z`} fill={['#2d6a55', '#24594a', '#3a7a5e'][i]} /></g>)}
  </>,
}

/** The rack of posters: pick one, and the journey sets out again from there. */
export function Places() {
  const show = useUi((s) => s.places)
  const here = useUi((s) => s.region)
  const [going, setGoing] = useState<RegionId | null>(null)
  if (!show) return null
  const next = ahead.left >= 0 ? ahead.next?.id : undefined
  const go = (id: RegionId) => {
    setGoing(id)
    travel(id)
  }
  return (
    <div className="places" role="dialog" aria-label="Choose where to ride">
      <header>
        <h2>Where to?</h2>
        <p>Every road leads on to the next region. Your garage and your kilometres come with you.</p>
      </header>
      <ul>
        {REGION_IDS.map((id, i) => {
          const r = REGIONS[id]
          return (
            <li key={id}>
              <button onClick={() => go(id)} aria-disabled={going !== null} ref={i === 0 ? settle : undefined}>
                <svg viewBox="0 0 200 230" preserveAspectRatio="xMidYMid slice" aria-hidden="true">{ART[id]}</svg>
                <strong>{r.name}</strong>
                <span>{going === id ? 'Packing the panniers…' : r.line}</span>
                {here === id ? <em>You are here</em> : next === id && <em>Next, in {wayLeft(ahead.left).join(' ')}</em>}
              </button>
            </li>
          )
        })}
      </ul>
      <button className="stay" onClick={() => useUi.getState().set({ places: false })}>Stay on this road</button>
    </div>
  )
}

/** A signboard at the start of each region. */
export function Arrival() {
  const show = useUi((s) => s.arrived && !s.garage && !s.places && !s.menu && !s.photo && !s.passport && !s.rest)
  const region = useUi((s) => s.region)
  const r = REGIONS[region]
  return (
    <div className="arrival" role="status" data-show={show}>
      <span>{r.state} welcomes you</span>
      <strong>{r.name}</strong>
      <span>{r.line}</span>
    </div>
  )
}
