// Real mountains for each region's horizon. Terrain Tiles on AWS: NASA's SRTM for this part of the world, public domain.
//   node tools/fetch-dem.mjs              every region
//   node tools/fetch-dem.mjs spiti        only the ones named
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const TO = path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), 'assets_source', 'scans', 'dem')
/** Where the eye stands, and how many tiles are wanted on every side of it. */
const PLACES = {
  kasol: [32.01, 77.31, 5],
  // Above Kaza.
  spiti: [32.23, 78.07, 5],
  // Chungthang, where two rivers make the Teesta.
  sikkim: [27.6, 88.65, 6],
  // On the ridge north of Darjeeling, so that Kangchenjunga stands as large as a long lens makes it.
  darjeeling: [27.35, 88.1, 7],
  // The lip of the plateau near Sohra.
  meghalaya: [25.3, 91.72, 5],
  munnar: [10.06, 77.1, 5],
}
const Z = 12
const want = process.argv.slice(2)
for (const [name, [lat, lon, r]] of Object.entries(PLACES)) {
  if (want.length && !want.includes(name)) continue
  const to = path.join(TO, name)
  const n = 2 ** Z
  const x = Math.floor(((lon + 180) / 360) * n)
  const y = Math.floor(((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n)
  fs.mkdirSync(to, { recursive: true })
  const jobs = []
  for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) jobs.push([x + i, y + j])
  const count = jobs.length
  await Promise.all(Array.from({ length: 12 }, async () => {
    for (let job; (job = jobs.pop()); ) {
      const [a, b] = job
      const file = path.join(to, `${a}_${b}.png`)
      if (fs.existsSync(file)) continue
      for (let go = 1; ; go++) {
        try {
          const res = await fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${Z}/${a}/${b}.png`)
          if (!res.ok) throw new Error(`${res.status} for ${a}/${b}`)
          fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()))
          break
        } catch (e) {
          if (go === 5) throw e
          await new Promise((r) => setTimeout(r, 600 * go))
        }
      }
    }
  }))
  fs.writeFileSync(path.join(to, 'where.json'), JSON.stringify({ lat, lon, z: Z, x, y, r }))
  console.log(`${name}: ${count} tiles round ${x}/${y}`)
}
