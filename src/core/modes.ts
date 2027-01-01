import { DRIVE, type DriveSpec } from '../bike/drive.ts'
import type { BikeSpec } from '../bike/spec.ts'
import type { Device } from './store.ts'

/** Easy sees to the gears. Semi leaves the lever to the rider and works the clutch. Manual leaves both. */
export const RIDING = {
  easy: ['Easy', 'The gears change by themselves.'],
  semi: ['Semi', 'You change gear. The clutch looks after itself, and the engine never stalls.'],
  manual: ['Manual', 'Clutch, gears and throttle are all yours. It can stall.'],
} as const
export type Riding = keyof typeof RIDING

/** The engine to hand over to the rider, or null where the bike goes on looking after itself. */
export const handsOn = (riding: Riding, bike: BikeSpec, device: Device): DriveSpec | null =>
  // Two thumbs on a sheet of glass cannot work a clutch as well.
  riding === 'manual' && device !== 'touch' ? DRIVE[bike.id] : null
