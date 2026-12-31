import { buildScatter, buildTea, buildTile } from './tileBuilder.ts'
import { buildVerge } from './vergeBuilder.ts'
import { World, type GenState } from './World.ts'

export type WorkerRequest =
  | { type: 'init'; seed: number; start: number; resume?: GenState }
  | { type: 'road'; to: number; keepFrom: number }
  | { type: 'tile'; id: number; level: number; ix: number; iz: number }
  | { type: 'scatter'; id: number; ix: number; iz: number }
  | { type: 'tea'; id: number; ix: number; iz: number }
  | { type: 'verge'; id: number; n: number }

let world: World | null = null
const ctx = self as unknown as { postMessage(m: unknown, t: Transferable[]): void }

self.onmessage = (e: MessageEvent<WorkerRequest>) => {
  const m = e.data
  if (m.type === 'init') world = new World(m.seed, m.resume, m.start)
  else if (!world) return
  else if (m.type === 'road') world.ensure(m.to, m.keepFrom)
  else if (m.type === 'tile') {
    const t = buildTile(world, m.level, m.ix, m.iz)
    ctx.postMessage({ id: m.id, tile: t }, [t.position.buffer, t.normal.buffer, t.color.buffer, t.splat.buffer, t.extra.buffer])
  } else if (m.type === 'verge') {
    const verge = buildVerge(world, m.n)
    ctx.postMessage({ id: m.id, verge }, [verge.buffer])
  } else {
    const items = m.type === 'tea' ? buildTea(world, m.ix, m.iz) : buildScatter(world, m.ix, m.iz)
    ctx.postMessage({ id: m.id, items }, [items.buffer])
  }
}
