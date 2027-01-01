// Packs pictures for the graphics card: ETC1S for colour, UASTC for normals.
//   node tools/ktx2.mjs            packs everything in assets_source/baked
//   node tools/ktx2.mjs rock road  packs only the names that start with these
// The Blender scripts leave <name>.rgba (raw pixels) and <name>.json beside it.
import fs from 'node:fs'
import path from 'node:path'
import { fork } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { split } from './ktxsplit.mjs'

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const FROM = path.join(ROOT, 'assets_source', 'baked')
const TO = path.join(ROOT, 'public', 'textures')

/** The bumps whose sharpest level waits in a file of its own, <name>_top.ktx2. It is three quarters of the bytes, and riding can start without it. */
const LATER = /^(rocks_n_\d|horizon_n|(?!far|horizon)[a-z]+_n)$/

async function pack(name) {
  const { encodeToKTX2 } = await import('ktx2-encoder')
  const { width, height, colour, quality = 190, rdo = 1.2 } = JSON.parse(fs.readFileSync(path.join(FROM, `${name}.json`), 'utf8'))
  const data = new Uint8Array(fs.readFileSync(path.join(FROM, `${name}.rgba`)))
  const out = await encodeToKTX2(new Uint8Array(1), {
    imageDecoder: async () => ({ data, width, height }),
    isUASTC: !colour,
    generateMipmap: true,
    isKTX2File: true,
    isPerceptual: colour,
    isSetKTX2SRGBTransferFunc: colour,
    ...(colour ? { qualityLevel: quality, compressionLevel: 2 } : { needSupercompression: true, enableRDO: true, rdoQualityLevel: rdo, uastcLDRQualityLevel: 1, isNormalMap: false }),
  })
  if (LATER.test(name)) {
    const { top, rest } = split(out)
    fs.writeFileSync(path.join(TO, `${name}_top.ktx2`), top)
    fs.writeFileSync(path.join(TO, `${name}.ktx2`), rest)
  } else fs.writeFileSync(path.join(TO, `${name}.ktx2`), out)
  console.log(`${name}: ${width}x${height} ${colour ? 'ETC1S' : 'UASTC'}, ${(out.length / 1024).toFixed(0)} KB`)
}

if (process.send) {
  process.on('message', async (name) => {
    try {
      await pack(name)
    } catch (e) {
      console.error(name, e)
      process.exitCode = 1
    }
    process.send('next')
  })
} else {
  const want = process.argv.slice(2)
  const names = fs.readdirSync(FROM).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).filter((n) => !want.length || want.some((w) => n.startsWith(w)))
  // A few at a time: each one holds its picture several times over.
  for (let i = 0; i < Math.min(5, names.length); i++) {
  
    // The encoder is talkative; only our own lines come through.
    const p = fork(fileURLToPath(import.meta.url), { silent: true })
    p.stdout.on('data', (d) => String(d).split('\n').filter((l) => /KB$/.test(l)).forEach((l) => console.log(l)))
    p.stderr.pipe(process.stderr)
    const feed = () => (names.length ? p.send(names.shift()) : p.disconnect())
    p.on('message', feed)
    feed()
  }
}
