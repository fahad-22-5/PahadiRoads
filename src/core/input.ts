import { flip, press, scroll, step } from './panels.ts'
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
}
export type Action = 'camera' | 'headlight' | 'reset' | 'auto' | 'mute' | 'menu' | 'garage' | 'places' | 'up' | 'down' | 'cruise' | 'photo' | 'stop' | 'passport' | 'start' | 'back'

const KEYS: Record<string, Action> = { KeyC: 'camera', KeyL: 'headlight', KeyR: 'reset', KeyT: 'auto', KeyM: 'mute', KeyG: 'garage', KeyJ: 'places', KeyE: 'up', KeyQ: 'down', KeyX: 'cruise', KeyP: 'photo', KeyF: 'stop', KeyB: 'passport', Escape: 'menu' }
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

  constructor(private onAction: (a: Action) => void, private onAny: () => void) {
    addEventListener('keydown', this.down)
    addEventListener('keyup', this.up)
    addEventListener('blur', this.clear)
    addEventListener('pointerdown', this.point, true)
    // Phones only allow sound once a finger has been lifted again.
    addEventListener('pointerup', this.onAny)
  }

  dispose() {
    removeEventListener('keydown', this.down)
    removeEventListener('keyup', this.up)
    removeEventListener('blur', this.clear)
    removeEventListener('pointerdown', this.point, true)
    removeEventListener('pointerup', this.onAny)
  }

  private using(device: 'keys' | 'pad' | 'touch') {
    if (useUi.getState().device !== device) useUi.getState().set({ device })
  }
  private point = (e: PointerEvent) => {
    this.using(e.pointerType === 'touch' ? 'touch' : 'keys')
    this.onAny()
  }

  private clear = () => this.keys.clear()
  private up = (e: KeyboardEvent) => this.keys.delete(e.code)

  private down = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    const el = e.target as HTMLElement
    if (el.tagName === 'INPUT' || el.tagName === 'SELECT') {
      if (e.code !== 'Escape') return
    }
    this.using('keys')
    // Space and Enter belong to a button that has the focus.
    if (el.tagName === 'BUTTON' && (e.code === 'Space' || e.code === 'Enter')) return this.onAny()
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault()
    this.keys.add(e.code)
    if (e.repeat) return
    this.onAny()
    const a = KEYS[e.code]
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
    const pad = findPad()
    if (pad) this.read(pad, s)
    if (s.steer || s.throttle || s.brake || s.rear) this.lastTouch = performance.now()
    return s
  }

  private read(pad: Gamepad, s: Controls) {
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
