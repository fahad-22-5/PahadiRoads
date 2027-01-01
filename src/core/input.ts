import { FIXED_BUTTON, FIXED_KEYS, validKey, type KeyAct, type PadAct } from './binds.ts'
import { FEEL, Lever, Press, Squeeze, trigger } from './hands.ts'
import { flip, press, scroll, step } from './panels.ts'
import type { Feel } from './rumble.ts'
import { findPad, makeOf, PAD, padBusy, stick, steerOf, type PadButton } from './pad.ts'
import { useUi } from './store.ts'

export interface Controls {
  steer: number
  throttle: number
  brake: number
  /** The back brake on its own, which locks the wheel. */
  rear?: number
  horn: boolean
  /** Walk the bike backwards once it has stopped. */
  back?: boolean
  /** Steering by a stick, a thumb or by tilting: how far matters, so the bike follows it closely. */
  analog?: boolean
  /** Manual mode only: how far the clutch is pulled, 0-1. There, `brake` is the front brake and `rear` the back one. */
  clutch?: number
  /** High beam, for as long as it is held. */
  beam?: boolean
}
export type Action = 'camera' | 'headlight' | 'reset' | 'auto' | 'mute' | 'menu' | 'garage' | 'places' | 'up' | 'down' | 'cruise' | 'photo' | 'stop' | 'passport' | 'start' | 'back'
  | 'half-up' | 'half-down' | 'neutral' | 'starter' | 'kill' | 'signal-left' | 'signal-right' | 'debug' | 'lost'

const KEYS: Record<string, Action> = { KeyC: 'camera', KeyL: 'headlight', KeyR: 'reset', KeyT: 'auto', KeyM: 'mute', KeyG: 'garage', KeyJ: 'places', KeyE: 'up', KeyQ: 'down', KeyX: 'cruise', KeyP: 'photo', KeyF: 'stop', KeyB: 'passport', KeyN: 'neutral', F3: 'debug', Escape: 'menu' }
/** What a press of a key means in Manual, for those that act once. The rest are held, and read in poll. */
const ONCE: Partial<Record<KeyAct, Action>> = { up: 'up', down: 'down', neutral: 'neutral', left: 'signal-left', right: 'signal-right', light: 'headlight', stop: 'stop', camera: 'camera', auto: 'auto', photo: 'photo', places: 'places', garage: 'garage', passport: 'passport', mute: 'mute', reset: 'reset' }
/** What the buttons do on the road. The settings screen lists these. */
export const ROAD: [PadButton, Action][] = [['y', 'camera'], ['b', 'stop'], ['rb', 'up'], ['lb', 'down'], ['up', 'headlight'], ['down', 'auto'], ['left', 'cruise'], ['right', 'photo'], ['view', 'places'], ['start', 'menu']]

/** Written by the controls on a touch screen, read here once a frame. */
export const touch = {
  steer: 0, throttle: 0, brake: 0, rear: 0, horn: false,
  /** The walking stick of photo mode: right and forward, and up. */
  x: 0, z: 0, y: 0,
}

/** Keyboard, controller and touch, merged into one analogue control state. */
export class Input {
  readonly state: Controls = { steer: 0, throttle: 0, brake: 0, rear: 0, horn: false }
  /** The right stick, + right and + down, and whether the rider wants to see behind. */
  readonly look = { x: 0, y: 0, behind: false }
  /** Where the photo camera is being pushed: right, up, forward, turn, tilt and zoom. */
  readonly studio = { x: 0, y: 0, z: 0, turn: 0, tilt: 0, zoom: 0 }
  /** performance.now() of the last time the rider touched a riding control. */
  lastTouch = 0
  private keys = new Set<string>()
  private was: boolean[] = []
  /** Buttons pressed on a panel do nothing on the road until they have been let go. */
  private spent: boolean[] = []
  private heading = ''
  private nextAt = 0
  private times = 0
  private buzzAt = 0
  /** Set from the ride: whether this bike is being ridden with a clutch, and whether it is only just setting off. */
  byHand = false
  away = false
  private lever = new Lever()
  private starter = new Press(FEEL.hold.kill)
  private ignition = new Press(FEEL.hold.kill)
  private light = new Press(FEEL.hold.beam)
  /** What the hands and feet are doing in Manual: held or not, and how far where it can be told. */
  private hands = { throttle: false, clutch: false, front: false, rear: false }
  private pulls = { throttle: 0, clutch: 0, front: 0, rear: 0 }
  /** Set while the settings wait for a button or a key to be chosen. Told null when the rider thinks better of it. */
  private asking: { of: 'pad' | 'key'; tell: (x: string | null) => void } | null = null
  /** A key just chosen does nothing else until it has been let go. */
  private swallow = ''
  private squeezed = { front: new Squeeze(), rear: new Squeeze(), throttle: new Squeeze(), clutch: new Squeeze() }
  private readAt = 0
  /** What the controller last reported, for the debug overlay. */
  readonly raw = { id: '', axes: [] as readonly number[], buttons: [] as number[] }

  constructor(private onAction: (a: Action) => void, private onAny: () => void) {
    addEventListener('keydown', this.down)
    addEventListener('keyup', this.up)
    addEventListener('blur', this.clear)
    addEventListener('pointerdown', this.point, true)
    // Phones only allow sound once a finger has been lifted again.
    addEventListener('pointerup', this.onAny)
    addEventListener('gamepaddisconnected', this.gone)
  }

  dispose() {
    removeEventListener('keydown', this.down)
    removeEventListener('keyup', this.up)
    removeEventListener('blur', this.clear)
    removeEventListener('pointerdown', this.point, true)
    removeEventListener('pointerup', this.onAny)
    removeEventListener('gamepaddisconnected', this.gone)
  }

  /** The controller went away, by its battery or its cable. The ride waits for it. */
  private gone = () => {
    if (useUi.getState().device === 'pad') this.onAction('lost')
  }

  private using(device: 'keys' | 'pad' | 'touch') {
    if (useUi.getState().device !== device) useUi.getState().set({ device })
  }
  private point = (e: PointerEvent) => {
    this.using(e.pointerType === 'touch' ? 'touch' : 'keys')
    this.onAny()
  }

  private clear = () => this.keys.clear()
  private up = (e: KeyboardEvent) => {
    this.keys.delete(e.code)
    if (e.code !== this.swallow) return
    this.swallow = ''
    e.preventDefault()
  }

  /** Waits for the next button or key and hands it over. Returns a way to stop waiting. */
  ask(of: 'pad' | 'key', tell: (x: string | null) => void) {
    this.asking?.tell(null)
    const mine = { of, tell }
    this.asking = mine
    return () => {
      if (this.asking === mine) this.asking = null
    }
  }
  private answer(x: string | null) {
    const { asking } = this
    this.asking = null
    asking?.tell(x)
  }

  /** In Manual the rider chooses what each key does. */
  private actionOf(code: string): Action | undefined {
    if (!this.byHand || FIXED_KEYS.includes(code)) return KEYS[code]
    const { keys } = useUi.getState()
    const act = (Object.keys(keys) as KeyAct[]).find((k) => keys[k] === code)
    return act && ONCE[act]
  }
  private holds(act: KeyAct, spare = '') {
    const { keys } = useUi.getState()
    const code = keys[act]
    // The arrows go on working for as long as they have no other job.
    return (code !== null && this.keys.has(code)) || (spare !== '' && this.keys.has(spare) && !Object.values(keys).includes(spare))
  }

  private down = (e: KeyboardEvent) => {
    if (this.asking || e.code === this.swallow) {
      e.preventDefault()
      e.stopPropagation()
      if (e.repeat || !this.asking) return
      if (e.code === 'Escape') this.answer(null)
      else if (this.asking.of === 'key' && validKey(e.code)) {
        this.swallow = e.code
        this.answer(e.code)
      }
      return
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return
    const el = e.target as HTMLElement
    if (el.tagName === 'INPUT' || el.tagName === 'SELECT') {
      if (e.code !== 'Escape') return
    }
    this.using('keys')
    // Space and Enter belong to a button that has the focus.
    if (el.tagName === 'BUTTON' && (e.code === 'Space' || e.code === 'Enter')) return this.onAny()
    if (e.code.startsWith('Arrow') || e.code === 'Space' || e.code === 'F3' || (this.byHand && e.code === 'Quote')) e.preventDefault()
    this.keys.add(e.code)
    if (e.repeat) return
    this.onAny()
    const a = this.actionOf(e.code)
    if (a) this.onAction(a)
  }

  private any(...codes: string[]) {
    return codes.some((c) => this.keys.has(c)) ? 1 : 0
  }

  /** Shakes whatever is in the rider's hands, if it can. `low` is the heavy motor, `high` the light one. */
  rumble(low: number, high: number) {
    const now = performance.now()
    const { device, vibrate } = useUi.getState()
    if (now < this.buzzAt || low + high < 0.03 || !vibrate) return
    this.buzzAt = now + 90
    if (device === 'pad') void findPad()?.vibrationActuator?.playEffect?.('dual-rumble', { duration: 110, strongMagnitude: Math.min(1, low), weakMagnitude: Math.min(1, high) }).catch(() => {})
    // A phone has one motor and only on or off, so only for real knocks.
    else if (device === 'touch' && low > 0.3) navigator.vibrate?.(Math.min(60, low * 60))
  }

  /** Manual mode: finer and faster, and in the clutch trigger itself where the controller can. */
  feel({ low, high, clutch }: Feel) {
    const now = performance.now()
    const { device, vibrate } = useUi.getState()
    if (now < this.buzzAt || low + high + clutch < 0.03 || !vibrate || device !== 'pad') return
    const motor = findPad()?.vibrationActuator as (GamepadHapticActuator & { effects?: string[] }) | null | undefined
    if (!motor?.playEffect) return
    this.buzzAt = now + 45
    const both = { duration: 75, strongMagnitude: low, weakMagnitude: high }
    // Some browsers refuse by throwing, some by a promise that fails. Riding goes on either way.
    try {
      const done = motor.effects?.includes('trigger-rumble')
        ? motor.playEffect('trigger-rumble' as GamepadHapticEffectType, { ...both, leftTrigger: clutch, rightTrigger: 0 } as GamepadEffectParameters)
        : motor.playEffect('dual-rumble', both)
      void done?.catch(() => {})
    } catch {
      this.buzzAt = now + 5000
    }
  }

  poll(): Controls {
    const ui = useUi.getState()
    const s = this.state
    const { look, studio } = this
    s.steer = this.any('KeyA', 'ArrowLeft') - this.any('KeyD', 'ArrowRight')
    s.throttle = this.any('KeyW', 'ArrowUp')
    s.brake = this.any('KeyS', 'ArrowDown')
    s.rear = this.any('Space')
    s.back = s.brake > 0
    s.horn = this.keys.has('KeyH')
    s.analog = false
    look.x = look.y = 0
    look.behind = this.keys.has('KeyV')
    studio.x = this.any('KeyD') - this.any('KeyA') + touch.x
    studio.y = this.any('KeyE') - this.any('KeyQ') + touch.y
    studio.z = this.any('KeyW') - this.any('KeyS') + touch.z
    studio.turn = this.any('ArrowRight') - this.any('ArrowLeft')
    studio.tilt = this.any('ArrowUp') - this.any('ArrowDown')
    studio.zoom = 0
    if (ui.device === 'touch') {
      if (Math.abs(touch.steer) > Math.abs(s.steer)) {
        s.steer = touch.steer
        s.analog = true
      }
      s.throttle = Math.max(s.throttle, touch.throttle)
      s.brake = Math.max(s.brake, touch.brake)
      s.rear = Math.max(s.rear, touch.rear)
      s.back ||= touch.brake > 0
      s.horn ||= touch.horn
    }
    const now = performance.now()
    const dt = Math.min(0.1, Math.max(0, (now - this.readAt) / 1000))
    this.readAt = now
    s.clutch = 0
    s.beam = false
    if (this.byHand) this.keysByHand(s, dt)
    this.pulls.throttle = this.pulls.clutch = this.pulls.front = this.pulls.rear = 0
    const pad = findPad()
    this.raw.id = pad?.id ?? ''
    if (pad) {
      this.raw.axes = pad.axes
      this.raw.buttons = pad.buttons.map((b) => b.value)
      this.read(pad, s, dt)
    }
    if (this.byHand && ui.device !== 'touch') {
      // Whatever is only on or off is squeezed the way a hand would, and a real trigger is taken at its word.
      const { hands, pulls, squeezed } = this
      s.throttle = Math.max(s.throttle, pulls.throttle, squeezed.throttle.step(hands.throttle, dt, ...FEEL.keyThrottle))
      s.clutch = Math.max(pulls.clutch, squeezed.clutch.step(hands.clutch, dt, FEEL.keyClutch[0], this.away ? FEEL.keyClutchAway : FEEL.keyClutch[1]))
      s.brake = Math.max(s.brake, pulls.front, squeezed.front.step(hands.front, dt))
      s.rear = Math.max(s.rear ?? 0, pulls.rear, squeezed.rear.step(hands.rear, dt))
    }
    if (s.steer || s.throttle || s.brake || s.rear) this.lastTouch = performance.now()
    return s
  }

  /** The keys in Manual, smoothed into something a clutch can work with. */
  private keysByHand(s: Controls, dt: number) {
    const { hands } = this
    hands.throttle = this.holds('throttle', 'ArrowUp')
    hands.clutch = this.holds('clutch')
    hands.front = this.holds('front', 'ArrowDown')
    hands.rear = this.holds('rear')
    s.throttle = s.brake = s.rear = 0
    s.steer = +this.holds('leanLeft', 'ArrowLeft') - +this.holds('leanRight', 'ArrowRight')
    s.horn = this.holds('horn')
    s.back = this.holds('walk')
    this.look.behind = this.holds('behind')
    const ignition = this.ignition.step(this.holds('starter'), dt)
    if (ignition === 'down') this.onAction('starter')
    if (ignition === 'hold') this.onAction('kill')
  }

  /** The controller in Manual: a clutch on the left, a gear lever under the right thumb. */
  private padByHand(pad: Gamepad, s: Controls, dt: number, fresh: (b: PadButton) => boolean) {
    const { pads, trims, swapped } = useUi.getState()
    const [ax = 0, ay = 0, bx = 0, by = 0] = pad.axes
    const [lx, ly, rx, ry] = swapped ? [bx, by, ax, ay] : [ax, ay, bx, by]
    /** How far whatever does this is pressed, and whether it is one of the triggers. */
    const read = (act: PadAct): [far: number, real: boolean] => {
      const b = pads[act]
      if (!b || this.spent[PAD[b]]) return [0, false]
      const { value, pressed } = pad.buttons[PAD[b]] ?? { value: 0, pressed: false }
      return b === 'lt' || b === 'rt' ? [trigger(value, trims[b === 'lt' ? 0 : 1]), true] : [+pressed, false]
    }
    const on = (act: PadAct) => read(act)[0] > 0.3
    const once = (act: PadAct) => {
      const b = pads[act]
      return !!b && fresh(b)
    }
    const steer = steerOf(lx, FEEL.stickDead, FEEL.steerCurve)
    if (Math.abs(steer) > Math.abs(s.steer)) {
      s.steer = steer
      s.analog = true
    }
    for (const act of ['throttle', 'clutch', 'front', 'rear'] as const) {
      const [far, real] = read(act)
      if (real) this.pulls[act] = far
      else this.hands[act] ||= far > 0
    }
    s.horn ||= on('horn')
    s.back ||= ly > 0.75 && Math.abs(lx) < 0.6
    const kicked = this.lever.read(rx, ry)
    if (kicked) this.onAction(kicked.half ? (kicked.by > 0 ? 'half-up' : 'half-down') : kicked.by > 0 ? 'up' : 'down')
    const starter = this.starter.step(on('starter'), dt)
    if (starter === 'down') this.onAction('starter')
    if (starter === 'hold') this.onAction('kill')
    if (this.light.step(on('light'), dt) === 'tap') this.onAction('headlight')
    s.beam ||= this.light.held
    if (once('up')) this.onAction('up')
    if (once('down')) this.onAction('down')
    if (once('neutral')) this.onAction('neutral')
    if (once('camera')) this.onAction('camera')
    if (once('left')) this.onAction('signal-left')
    if (once('right')) this.onAction('signal-right')
    if (once('photo')) this.onAction('photo')
    if (once('stop')) this.onAction('stop')
    if (once('places')) this.onAction('places')
    if (fresh(FIXED_BUTTON)) this.onAction('menu')
    // Sideways still looks around; up and down belong to the gears.
    this.look.x = Math.abs(rx) > Math.abs(ry) * 1.4 ? stick(rx, 0)[0] : 0
    this.look.behind ||= on('behind')
  }

  private read(pad: Gamepad, s: Controls, dt: number) {
    if (padBusy(pad)) {
      this.using('pad')
      const make = makeOf(pad.id)
      if (useUi.getState().padMake !== make) useUi.getState().set({ padMake: make })
    }
    const ui = useUi.getState()
    const held = (b: PadButton) => !!pad.buttons[PAD[b]]?.pressed
    const fresh = (b: PadButton) => held(b) && !this.was[PAD[b]]
    /** How far something is pressed, unless that press was meant for a panel. */
    const value = (b: PadButton) => (this.spent[PAD[b]] ? 0 : (pad.buttons[PAD[b]]?.value ?? 0))
    if (pad.buttons.some((b, i) => b.pressed && !this.was[i])) this.onAny()
    this.spent = pad.buttons.map((b, i) => !!this.spent[i] && b.pressed)
    if (this.asking) {
      // Choosing a button: nothing else hears it.
      const i = pad.buttons.findIndex((b, k) => (b.pressed || b.value > 0.5) && !this.was[k])
      this.was = pad.buttons.map((b) => b.pressed)
      if (i < 0) return
      this.spent[i] = true
      const name = (Object.keys(PAD) as PadButton[]).find((b) => PAD[b] === i)
      if (name === FIXED_BUTTON) this.answer(null)
      else if (name && this.asking.of === 'pad') this.answer(name)
      return
    }
    const [lx = 0, ly = 0, rx = 0, ry = 0] = pad.axes
    const right = stick(rx, ry)
    const panel = ui.menu || ui.garage || ui.places || ui.passport || ui.photo || !!ui.rest

    if (panel) {
      const { studio } = this
      const roll = !ui.photo && Math.max(Math.abs(lx), Math.abs(ly)) > 0.55
      const dx = held('right') ? 1 : held('left') ? -1 : roll && Math.abs(lx) > Math.abs(ly) ? Math.sign(lx) : 0
      const dy = dx ? 0 : held('down') ? 1 : held('up') ? -1 : roll ? Math.sign(ly) : 0
      this.walk(dx, dy)
      if (ui.photo) {
        const [mx, my] = stick(lx, ly, 1.3)
        studio.x += mx
        studio.z -= my
        studio.y += value('rt') - value('lt')
        studio.turn += right[0] * 1.6
        studio.tilt -= right[1] * 1.6
        studio.zoom = +held('rb') - +held('lb')
        if (fresh('x')) document.querySelector<HTMLElement>('.photo .take')?.click()
      } else {
        if (right[1]) scroll(right[1] * 14)
        if (fresh('rb')) flip(1)
        if (fresh('lb')) flip(-1)
      }
      if (fresh('a')) press()
      if (fresh('b') || fresh('start')) this.onAction('back')
      if (ui.rest && !ui.photo && !ui.menu && !ui.passport) {
        s.throttle = Math.max(s.throttle, value('rt'))
        s.brake = Math.max(s.brake, value('lt'))
      }
      pad.buttons.forEach((b, i) => {
        if (b.pressed && i !== PAD.rt && i !== PAD.lt) this.spent[i] = true
      })
    } else {
      this.heading = ''
      if (ui.title && fresh('a')) {
        this.spent[PAD.a] = true
        this.onAction('start')
      }
      if (this.byHand) {
        this.padByHand(pad, s, dt, fresh)
        this.was = pad.buttons.map((b) => b.pressed)
        return
      }
      for (const [b, a] of ROAD) if (fresh(b)) this.onAction(a)
      const steer = steerOf(lx)
      if (Math.abs(steer) > Math.abs(s.steer)) {
        s.steer = steer
        s.analog = true
      }
      const [gas, brake] = [value('rt'), value('lt')]
      s.throttle = Math.max(s.throttle, gas > 0.04 ? gas : 0)
      s.brake = Math.max(s.brake, brake > 0.04 ? brake : 0)
      s.rear = Math.max(s.rear ?? 0, value('a'))
      s.back ||= brake > 0.5
      s.horn ||= held('x') && !this.spent[PAD.x]
      this.look.x = right[0]
      this.look.y = right[1]
      this.look.behind ||= held('r3')
    }
    this.was = pad.buttons.map((b) => b.pressed)
  }

  /** One step at once, then after a pause a steady run while the direction is held. */
  private walk(dx: number, dy: number) {
    const to = dx || dy ? `${dx},${dy}` : ''
    const now = performance.now()
    if (to !== this.heading) {
      this.heading = to
      this.times = 0
      this.nextAt = now + 380
      if (to) step(dx, dy)
    } else if (to && now > this.nextAt) {
      this.nextAt = now + 95
      step(dx, dy, ++this.times)
    }
  }
}
