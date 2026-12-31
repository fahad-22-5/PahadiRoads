import * as THREE from 'three'

/** Photographed by blender/surfaces.py. The order here is the layer order in the shaders. */
const LAYERS = ['grass', 'forest', 'soil', 'rock', 'cobble', 'asphalt', 'wood', 'bark', 'plaster'] as const
export type Layer = (typeof LAYERS)[number]
/** Metres one tile covers. Each must divide 4096, where world coordinates wrap. */
export const SPAN: Record<Layer, number> = { grass: 2, forest: 2, soil: 2, rock: 4, cobble: 3.2, asphalt: 1.28, wood: 1, bark: 1, plaster: 2 }
export const layer = (l: Layer) => `${LAYERS.indexOf(l)}.`
/** Average linear colour of each layer, printed by surfaces.py. */
const MEAN: Record<Layer, [number, number, number]> = {
  grass: [0.1036, 0.1384, 0.0323], forest: [0.0976, 0.0551, 0.0252], soil: [0.2011, 0.1262, 0.0676], rock: [0.2289, 0.2065, 0.1789],
  cobble: [0.3041, 0.2814, 0.2384], asphalt: [0.1041, 0.0994, 0.0931], wood: [0.2638, 0.1717, 0.101], bark: [0.1326, 0.0938, 0.0664], plaster: [0.6211, 0.5694, 0.468],
}
export const mean = (l: Layer) => `vec3(${MEAN[l].join(', ')})`

const none = () => ({ value: null as unknown as THREE.Texture })
/** Filled in once the pictures arrive, before anything is drawn. */
export const surf = { uSurfC: none(), uSurfN: none(), uLeaf: none(), uTree: none(), uTreeN: none(), uLeaf2: none(), uTree2: none(), uTree2N: none() }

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

async function pixels(url: string, size: number): Promise<Uint8ClampedArray> {
  const r = await fetch(url)
  if (!r.ok) throw new Error(`${url}: ${r.status}`)
  // Flipped, so v runs up the picture as it does in the shaders.
  const bmp = await createImageBitmap(await r.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none', resizeWidth: size, resizeHeight: size, resizeQuality: 'high' })
  const cv = new OffscreenCanvas(size, size)
  const c = cv.getContext('2d', { willReadFrequently: true })!
  c.drawImage(bmp, 0, 0)
  bmp.close()
  return c.getImageData(0, 0, size, size).data
}

async function stack(suffix: 'c' | 'n', size: number, aniso: number): Promise<THREE.DataArrayTexture> {
  const all = new Uint8Array(size * size * 4 * LAYERS.length)
  await Promise.all(LAYERS.map(async (l, i) => all.set(await pixels(`${import.meta.env.BASE_URL}textures/${l}_${suffix}.webp`, size), i * size * size * 4)))
  const t = new THREE.DataArrayTexture(all, size, size, LAYERS.length)
  t.format = THREE.RGBAFormat
  t.type = THREE.UnsignedByteType
  t.colorSpace = suffix === 'c' ? THREE.SRGBColorSpace : THREE.NoColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.magFilter = THREE.LinearFilter
  t.generateMipmaps = true
  t.anisotropy = aniso
  t.needsUpdate = true
  return t
}

async function picture(name: string, aniso: number, colour = true): Promise<THREE.Texture> {
  const r = await fetch(`${import.meta.env.BASE_URL}textures/${name}.webp`)
  if (!r.ok) throw new Error(`${name}: ${r.status}`)
  const t = new THREE.Texture(await createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }))
  t.flipY = false
  t.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace
  t.anisotropy = aniso
  t.generateMipmaps = true
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.needsUpdate = true
  return t
}

let all: Promise<void> | null = null
/** Phones get half-size ground textures: a quarter of the memory. */
export function loadSurfaces(small: boolean): Promise<void> {
  const size = small ? 512 : 1024
  const aniso = small ? 2 : 8
  all ??= Promise.all([stack('c', size, aniso), stack('n', size, small ? 1 : 4), picture('foliage', small ? 1 : 4), picture('trees', 2), picture('trees_n', 1, false)])
    .then(([c, n, leaf, tree, treeN]) => {
      surf.uSurfC.value = c
      surf.uSurfN.value = n
      surf.uLeaf.value = leaf
      surf.uTree.value = tree
      surf.uTreeN.value = treeN
    })
  return all
}

let south: Promise<void> | null = null
/** Broadleaf, eucalyptus, bamboo, palm, tea and what grows under them. Fetched the first time a region needs them. */
export function loadSouthern(small: boolean): Promise<void> {
  south ??= Promise.all([picture('foliage2', small ? 1 : 4), picture('trees2', 2), picture('trees2_n', 1, false)]).then(([leaf, tree, treeN]) => {
    surf.uLeaf2.value = leaf
    surf.uTree2.value = tree
    surf.uTree2N.value = treeN
  })
  south.catch(() => (south = null))
  return south
}
