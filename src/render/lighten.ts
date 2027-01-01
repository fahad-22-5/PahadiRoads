import type * as THREE from 'three'
import { MeshoptSimplifier } from 'meshoptimizer/simplifier'

/** Anything smaller than this is left as it is. */
const SMALL = 300

/** The same models with fewer triangles, for phones. Corners stay where Blender put them; only which of them are joined changes. */
export async function lighten(parts: THREE.BufferGeometry[], share: number, error: number) {
  await MeshoptSimplifier.ready
  for (const g of parts) {
    const { position, normal } = g.attributes as Record<string, THREE.BufferAttribute>
    if (!g.index || g.index.count < SMALL * 3 || !normal) continue
    const at = new Float32Array(position.count * 3)
    const out = new Float32Array(position.count * 3)
    for (let i = 0; i < position.count; i++) {
      at.set([position.getX(i), position.getY(i), position.getZ(i)], i * 3)
      out.set([normal.getX(i), normal.getY(i), normal.getZ(i)], i * 3)
    }
    const [index] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(g.index.array), at, 3, out, 3, [0.4, 0.4, 0.4], null, Math.floor((g.index.count * share) / 3) * 3, error)
    const Three = g.index.constructor as typeof THREE.BufferAttribute
    g.setIndex(new Three(position.count > 65535 ? index : new Uint16Array(index), 1))
  }
}
