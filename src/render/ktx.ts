import * as THREE from 'three'
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js'
import { download } from '../core/download.ts'

let tools: Promise<KTX2Loader> | null = null

/** Unpacks compressed pictures into whatever this graphics card stores compressed, so they stay small in its memory. */
function reader(): Promise<KTX2Loader> {
  if (!tools) {
    const path = `${import.meta.env.BASE_URL}basis/`
    // The loader would fetch these two itself, and wait for ever on a dead line. It is handed what has already arrived.
    const part = async (file: string) => [path + file, URL.createObjectURL(await (await download(path + file)).blob())] as const
    tools = Promise.all([part('basis_transcoder.js'), part('basis_transcoder.wasm')]).then((parts) => {
      const here = new Map(parts)
      // It only asks which formats are supported, so a throwaway context answers before the real one exists.
      const gl = document.createElement('canvas').getContext('webgl2')
      const has = (n: string) => !!gl?.getExtension(n)
      const l = new KTX2Loader(new THREE.LoadingManager().setURLModifier((url) => here.get(url) ?? url)).setTranscoderPath(path)
      l.detectSupport({ extensions: { has, get: (n: string) => gl?.getExtension(n) }, capabilities: { isWebGL2: true } } as unknown as THREE.WebGLRenderer)
      gl?.getExtension('WEBGL_lose_context')?.loseContext()
      return l
    })
    tools.catch(() => (tools = null))
  }
  return tools
}

async function open(name: string): Promise<THREE.CompressedTexture> {
  const [l, data] = await Promise.all([reader(), download(`${import.meta.env.BASE_URL}textures/${name}.ktx2`).then((r) => r.arrayBuffer())])
  return new Promise((ok, no) => l.parse(data, (t) => ok(t as THREE.CompressedTexture), no))
}

/** Leaves out the largest levels until the picture is no wider than `most`. */
const trim = (t: THREE.CompressedTexture, most: number) => {
  const m = t.mipmaps!
  while (m.length > 1 && m[0].width > most) m.shift()
  return m
}

const settle = (t: THREE.Texture, aniso: number, colour: boolean, wrap: boolean) => {
  t.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace
  t.wrapS = t.wrapT = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.magFilter = THREE.LinearFilter
  t.anisotropy = aniso
  t.needsUpdate = true
  return t
}

/** One compressed picture. */
export async function packed(name: string, aniso: number, colour: boolean, most = 4096, wrap = false): Promise<THREE.Texture> {
  const t = await open(name)
  const m = trim(t, most)
  t.image = { width: m[0].width, height: m[0].height } as unknown as typeof t.image
  return settle(t, aniso, colour, wrap)
}

/** The same layers with a sharper level on top, from the files that hold only that. */
export async function sharper(from: THREE.Texture, names: string[]): Promise<THREE.Texture> {
  const old = from as THREE.CompressedArrayTexture
  const top = (await layers(names, old.anisotropy, old.colorSpace === THREE.SRGBColorSpace, 4096, old.wrapS === THREE.RepeatWrapping)) as THREE.CompressedArrayTexture
  top.mipmaps!.push(...(old.mipmaps as THREE.CompressedTextureMipmap[]))
  return top
}

/** A sharper level on top of a single picture, from the file that holds only that. */
export async function sharperOne(old: THREE.Texture, name: string): Promise<THREE.Texture> {
  const top = (await packed(name, old.anisotropy, old.colorSpace === THREE.SRGBColorSpace, 8192)) as THREE.CompressedTexture
  top.mipmaps!.push(...((old as THREE.CompressedTexture).mipmaps as THREE.CompressedTextureMipmap[]))
  top.wrapS = old.wrapS
  return top
}

/** Several pictures of one size, as the layers of a single texture. */
export async function layers(names: string[], aniso: number, colour: boolean, most: number, wrap = true): Promise<THREE.Texture> {
  const all = await Promise.all(names.map(open))
  const mips = all.map((t) => trim(t, most))
  const joined = mips[0].map((first, i) => {
    const one = first.data.byteLength
    const data = new Uint8Array(one * names.length)
    mips.forEach((m, n) => data.set(new Uint8Array(m[i].data.buffer, m[i].data.byteOffset, one), n * one))
    return { data, width: first.width, height: first.height }
  })
  const [{ width, height }] = joined
  const t = new THREE.CompressedArrayTexture(joined as unknown as ImageData[], width, height, names.length, all[0].format, all[0].type)
  for (const a of all) a.dispose()
  return settle(t, aniso, colour, wrap)
}
