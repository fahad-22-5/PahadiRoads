import type { EngineVoice } from '../bike/spec.ts'
import { drawEngine, drawSounds } from './samples.ts'

/** With `sa` it draws everything; without, just one more engine. */
self.onmessage = (e: MessageEvent<{ id: string; voice: EngineVoice; sa?: number }>) => {
  const { id, voice, sa } = e.data
  const out = sa === undefined ? drawEngine(voice) : drawSounds(voice, sa)
  self.postMessage({ id, out }, { transfer: Object.values(out).flatMap((s) => s.data.map((d) => d.buffer)) })
}
