import { hintText, STEPS } from '../core/lesson.ts'
import { endLesson, school } from '../core/ride.ts'
import { useUi } from '../core/store.ts'
import { lessonNames, manualKey, useDevice } from './keys.ts'

/** What to do next, and what went wrong. Clicking is never needed: the lesson moves on by itself. */
export function LessonCard() {
  const card = useUi((s) => s.lesson)
  const hidden = useUi((s) => s.loading || s.menu || s.garage)
  // Read again whenever the rider changes a button.
  useUi((s) => s.pads)
  useUi((s) => s.keys)
  useUi((s) => s.swapped)
  const { device, make } = useDevice()
  if (!card || !school) return null
  const names = lessonNames(device, make)
  const over = card.step >= STEPS.length
  const step = STEPS[card.step]
  // A click must not leave the focus behind, or the next press of the starter would click again.
  const then = (what: () => void) => (e: React.MouseEvent<HTMLElement>) => {
    e.currentTarget.blur()
    what()
  }
  return (
    <section className="lesson" data-hidden={hidden} aria-label="Riding lesson">
      <header>
        <h2>{over ? 'That is riding' : step.title}</h2>
        <ol aria-label={over ? 'All steps done' : `Step ${card.step + 1} of ${STEPS.length}`}>
          {STEPS.map((s, i) => <li key={s.title} data-state={i < card.step ? 'done' : i === card.step ? 'now' : 'next'} />)}
        </ol>
      </header>
      {device === 'touch' ? <p>The lesson needs a controller or a keyboard. Pick one up and press any button.</p>
        : over ? <p>The road is yours for as long as you like. The mountains are waiting when you are ready.</p>
        : card.well ? <p className="lesson-well" role="status">{step.well}</p>
        : <>
          <p>{step.text(names)}</p>
          {card.hint && <p className="lesson-hint" role="status">{hintText(card.hint, names)}</p>}
        </>}
      <footer>
        {over ? <button onClick={then(() => school!.restart())}>Once more</button>
          : <button onClick={then(() => school!.skip())}>Skip this step ({manualKey('places', device, make)})</button>}
        <button onClick={endLesson}>{over ? `Ride on (${manualKey('places', device, make)})` : 'Leave the lesson'}</button>
      </footer>
    </section>
  )
}
