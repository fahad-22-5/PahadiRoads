import * as THREE from 'three'
import { download } from '../core/download.ts'
import { atmos } from './atmosphere.ts'
import { layers, packed, sharper, sharperOne } from './ktx.ts'
import means from './means.json'
import type { RegionId } from '../world/regions.ts'

/** Scanned from real ground (blender/scan_surfaces.py). The order here is the layer order in the shaders. */
const LAYERS = ['grass', 'forest', 'soil', 'rock', 'cobble', 'asphalt', 'wood', 'bark', 'plaster', 'pale', 'gravel', 'broad', 'stone', 'leather', 'denim', 'tin', 'slate'] as const
export type Layer = (typeof LAYERS)[number]
/** Metres one tile covers. Each must go evenly into 512, by which world coordinates move. */
export const SPAN: Record<Layer, number> = { grass: 2, forest: 2, soil: 3.2, rock: 2.6666667, cobble: 2, asphalt: 3.2, wood: 2, bark: 2, plaster: 2, pale: 4, gravel: 2, broad: 32, stone: 2, leather: 1, denim: 1, tin: 2, slate: 4 }
export const layer = (l: Layer) => `${LAYERS.indexOf(l)}.`
/** Average linear colour of each layer. */
const MEAN = means as unknown as Record<Layer, [number, number, number]>
export const mean = (l: Layer) => `vec3(${MEAN[l].join(', ')})`

const none = () => ({ value: null as unknown as THREE.Texture })
/** Filled in once the pictures arrive, before anything is drawn. */
export const surf = { uSurfC: none(), uSurfN: none(), uLeaf: none(), uTree: none(), uTreeN: none(), uLeaf2: none(), uTree2: none(), uTree2N: none(), uRockC: none(), uRockN: none(), uFarC: none(), uFarN: none(), uVerge: none(), uBoughC: none(), uVerge2: none(), uBough2C: none(), uFar2C: none(), uFar2N: none(), uLivery: none(), uWares: none() }
/** The skyline of each region that has been fetched: colour, and which way it faces. */
export const horizons = new Map<RegionId, [THREE.Texture, THREE.Texture]>()

/**
 * surfC: colour with crevices shaded, and alpha 1. surfN: slope in x and y, and height 0-1.
 * Explicit gradients, so they can be called inside branches.
 */
export const SURF_GLSL = /* glsl */ `
uniform highp sampler2DArray uSurfC; uniform highp sampler2DArray uSurfN;
vec3 surfC(vec2 p, float l, vec2 dx, vec2 dy){ return textureGrad(uSurfC, vec3(p, l), dx, dy).rgb; }
vec3 surfN(vec2 p, float l, vec2 dx, vec2 dy){ vec3 t = textureGrad(uSurfN, vec3(p, l), dx, dy).xyz; return vec3(t.xy*2. - 1., t.z); }
// A second, larger, turned copy breaks up the repeat.
vec3 surfC2(vec2 p, float l, vec2 dx, vec2 dy, vec3 avg){
  const mat2 turn = mat2(.1875, .125, -.125, .1875);
  vec3 a = surfC(p, l, dx, dy), b = surfC(turn*p, l, turn*dx, turn*dy);
  return a * mix(vec3(1.), clamp(b/avg, .3, 2.2), .55);
}`

async function picture(name: string, aniso: number, colour = true): Promise<THREE.Texture> {
  const r = await download(`${import.meta.env.BASE_URL}textures/${name}.webp`)
  const t = new THREE.Texture(await createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }))
  t.flipY = false
  t.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace
  t.anisotropy = aniso
  t.generateMipmaps = true
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.needsUpdate = true
  return t
}

const ROCKS = [0, 1, 2, 3, 4]
/** Pictures of the scanned trees' sprays. Both firs share theirs. */
const BOUGHS = ['fir', 'pine']
/** The broadleaved ones wait until a region needs them. */
const SOUTH = ['oak', 'gum']
export const SCANS = { fir: 0, fir2: 0, pine: 1, oak: 0, gum: 1, gum2: 1 } as const
let all: Promise<void> | null = null
/** Phones leave out the largest sizes. */
export function loadSurfaces(small: boolean): Promise<void> {
  const names = (s: string) => LAYERS.map((l) => `${l}_${s}`)
  all ??= Promise.all([layers(names('c'), small ? 2 : 8, true, small ? 512 : 2048), layers(names('n'), small ? 1 : 8, false, small ? 512 : 1024), picture('foliage', small ? 1 : 4), picture('trees', 2), picture('trees_n', 1, false),
    layers(ROCKS.map((i) => `rocks_c_${i}`), small ? 2 : 8, true, small ? 512 : 2048), layers(ROCKS.map((i) => `rocks_n_${i}`), small ? 1 : 4, false, small ? 512 : 1024),
    layers(BOUGHS.map((k) => `${k}_c`), small ? 1 : 4, true, small ? 1024 : 2048, false), packed('far_c', 2, true, small ? 1024 : 2048), packed('far_n', 1, false, 1024),
    packed('verge_c', small ? 1 : 4, true, small ? 1024 : 2048), packed('livery_c', small ? 1 : 8, true, small ? 1024 : 2048), packed('wares_c', small ? 1 : 8, true, small ? 1024 : 2048)])
    .then(([c, n, leaf, tree, treeN, rockC, rockN, boughC, farC, farN, verge, livery, wares]) => {
      surf.uLivery.value = livery
      surf.uWares.value = wares
      surf.uSurfC.value = c
      surf.uSurfN.value = n
      surf.uLeaf.value = leaf
      surf.uVerge.value = verge
      surf.uTree.value = tree
      surf.uTreeN.value = treeN
      surf.uRockC.value = rockC
      surf.uRockN.value = rockN
      surf.uBoughC.value = boughC
      surf.uFarC.value = farC
      surf.uFarN.value = farN
    })
  return all
}

let sharp = false
const rest = () => new Promise((r) => setTimeout(r, 200))
/** Riding starts on bumps of half the sharpness, which are a quarter of the wait. The rest follows here, once the road is moving. */
export async function sharpen(gl: THREE.WebGLRenderer) {
  if (sharp) return
  sharp = true
  try {
    for (const [slot, names] of [[surf.uSurfN, LAYERS.map((l) => `${l}_n_top`)], [surf.uRockN, ROCKS.map((i) => `rocks_n_${i}_top`)]] as const) {
      const old = slot.value
      const t = await sharper(old, names)
      // Joining the layers and handing them to the card are both work enough for one frame.
      await rest()
      gl.initTexture(t)
      await rest()
      slot.value = t
      old.dispose()
    }
    // The mountains the very first ride sets out under.
    const hills = horizons.get('kasol')
    // A ride that began on Low holds them smaller still, and the sharpest level would not join on.
    if (hills && (hills[1] as THREE.CompressedTexture).mipmaps![0].width === 4096) {
      const old = hills[1]
      const t = await sharperOne(old, 'horizon_n_top')
      gl.initTexture(t)
      hills[1] = t
      if (atmos.uHillN.value === old) atmos.uHillN.value = t
      old.dispose()
    }
  } catch (e) {
    // The ride looks a little softer without it. The next one asks again.
    console.error(e)
  }
}

let south: Promise<void> | null = null
/** Broadleaved trees, eucalyptus, bamboo, palm and tea. Fetched the first time a region needs them. */
export function loadSouthern(small: boolean): Promise<void> {
  south ??= Promise.all([picture('foliage2', small ? 1 : 4), picture('trees2', 2), picture('trees2_n', 1, false),
    layers(SOUTH.map((k) => `${k}_c`), small ? 1 : 4, true, small ? 1024 : 2048, false), packed('far2_c', 2, true, small ? 1024 : 2048), packed('far2_n', 1, false, 1024)]).then(([leaf, tree, treeN, bough, farC, farN]) => {
    surf.uLeaf2.value = leaf
    surf.uTree2.value = tree
    surf.uTree2N.value = treeN
    surf.uBough2C.value = bough
    surf.uFar2C.value = farC
    surf.uFar2N.value = farN
  })
  south.catch(() => (south = null))
  return south
}

let scrub: Promise<void> | null = null
/** What grows beside the road everywhere but in Kasol. */
export function loadScrub(small: boolean): Promise<void> {
  scrub ??= packed('verge2_c', small ? 1 : 4, true, small ? 1024 : 2048).then((t) => void (surf.uVerge2.value = t))
  scrub.catch(() => (scrub = null))
  return scrub
}

/** The mountains round a region. */
export async function loadHorizon(id: RegionId, small: boolean): Promise<void> {
  const name = id === 'kasol' ? 'horizon' : `horizon_${id}`
  const [c, n] = await Promise.all([packed(`${name}_c`, 2, true, small ? 2048 : 8192), packed(`${name}_n`, 1, false, small ? 2048 : 8192)])
  c.wrapS = n.wrapS = THREE.RepeatWrapping
  horizons.set(id, [c, n])
}
