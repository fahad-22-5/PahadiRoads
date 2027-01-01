// Fetches the photographed originals that blender/scan_*.py read. All are CC0, from Poly Haven; CREDITS.md lists them.
//   node tools/fetch-scans.mjs              fetches whatever is missing (about 2.5 GB)
//   node tools/fetch-scans.mjs asphalt_02   fetches only the ones named
import fs from 'node:fs'
import path from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath } from 'node:url'

const TO = path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), 'assets_source', 'scans')
const TEX = 'aerial_asphalt_01 asphalt_02 asphalt_04 brown_leather denim_fabric forest_ground_04 ganges_river_pebbles leafy_grass pine_bark rock_face_03 rocky_trail sparse_grass stacked_stone_wall weathered_brown_planks white_plaster_rough_01 worn_corrugated_iron roof_slates_02 worn_mossy_plasterwall clay_roof_tiles_02 thatch_roof_angled'.split(' ')
const MOD = 'boulder_01 mountainside namaqualand_cliff_02 rock_face_02 rock_moss_set_02 dandelion_01 fern_02 fir_tree_01 pine_tree_01 grass_medium_01 grass_medium_02 nettle_plant shrub_04 weed_plant_02 island_tree_01 tree_small_02 anthurium_botany_01 calathea_orbifolia_01 periwinkle_plant shrub_sorrel_01 shrub_02 shrub_03 searsia_lucida wild_rooibos_bush othonna_cerarioides pachira_aquatica_01 grass_bermuda_01 flower_gazania plastic_monobloc_chair_01 propane_tank plastic_crate_01 plastic_crate_02 wooden_crate_02 Barrel_02 barrel_03 brass_pot_01 brass_pot_02 metal_jug wicker_basket_02 plastic_jerrycan metal_jerrycan old_tyre wooden_stool_02 wooden_bucket_01 cement_bag cardboard_box_01 vintage_suitcase planter_pot_clay potted_plant_02 utility_box_02 plastic_broom painted_wooden_bench oil_tin'.split(' ')
const MAPS = { diff: 'Diffuse', nor: 'nor_gl', rough: 'Rough', disp: 'Displacement', ao: 'AO' }
const WHO = { headers: { 'User-Agent': 'asset-fetch/1.0' } }

const get = async (url) => {
  const r = await fetch(url, WHO)
  if (!r.ok) throw new Error(`${r.status} for ${url}`)
  return r
}
async function save(url, ...at) {
  const file = path.join(TO, ...at)
  // The names come from outside, so make sure none of them leads out of the folder.
  if (!path.resolve(file).startsWith(path.resolve(TO) + path.sep)) throw new Error(`Refusing ${file}`)
  if (fs.existsSync(file)) return
  fs.mkdirSync(path.dirname(file), { recursive: true })
  await pipeline(Readable.fromWeb((await get(url)).body), fs.createWriteStream(`${file}.part`))
  fs.renameSync(`${file}.part`, file)
}

async function surface(name) {
  const list = await (await get(`https://api.polyhaven.com/files/${name}`)).json()
  for (const [key, map] of Object.entries(MAPS)) {
    const found = list[map] ?? (key === 'diff' ? Object.entries(list).find(([k]) => /diff|col/i.test(k))?.[1] : null)
    const one = found?.['2k']?.jpg ?? found?.['2k']?.png
    if (one) await save(one.url, 'tex', name, key + path.extname(one.url))
  }
}

async function model(name) {
  const list = await (await get(`https://api.polyhaven.com/files/${name}`)).json()
  const { gltf } = list.gltf['2k']
  await save(gltf.url, 'mod', name, `${name}.gltf`)
  for (const [file, { url }] of Object.entries(gltf.include)) await save(url, 'mod', name, file)
  // The outlines of leaves are not part of the model file.
  for (const key of Object.keys(list).filter((k) => /alpha$|^dry_diff$/i.test(k))) {
    const { url } = list[key]['2k'].png ?? list[key]['2k'].jpg
    await save(url, 'mod', name, 'textures', `${name}_${key.toLowerCase()}${path.extname(url)}`)
  }
}

const want = process.argv.slice(2)
const jobs = [...TEX.map((n) => [n, surface]), ...MOD.map((n) => [n, model])].filter(([n]) => !want.length || want.includes(n))
await Promise.all([0, 1, 2, 3].map(async () => {
  for (let job; (job = jobs.shift()); ) {
    await job[1](job[0])
    console.log(job[0])
  }
}))
