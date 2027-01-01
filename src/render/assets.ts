import * as THREE from 'three'
import type { BikeId, Paint } from '../bike/spec.ts'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { download } from '../core/download.ts'
import { atmos, hazy } from './atmosphere.ts'
import { detail } from './ground.ts'
import { REGIONS, type Region } from '../world/regions.ts'
import { SURF_GLSL, horizons, layer, loadHorizon, loadScrub, loadSouthern, loadSurfaces, mean, surf } from './surfaces.ts'

/** Geometry by node name, plus where Blender put each node's origin. */
export interface Kit {
  geo: Record<string, THREE.BufferGeometry>
  origin: Record<string, THREE.Vector3>
}

const files = new Map<string, Promise<Kit>>()
let tools: Promise<GLTFLoader> | null = null

/** The model reader, with its unpacker. */
function reader(): Promise<GLTFLoader> {
  if (!tools) {
    const part = async (file: string) => URL.createObjectURL(await (await download(`${import.meta.env.BASE_URL}draco/${file}`)).blob())
    tools = Promise.all([part('draco_wasm_wrapper.js'), part('draco_decoder.wasm')]).then(([js, wasm]) => new GLTFLoader().setDRACOLoader(new DRACOLoader().setDecoderPath({ js, wasm })))
    tools.catch(() => (tools = null))
  }
  return tools
}

/** Phones get the bikes and the rider with a third of the triangles. Decided by the first ride. */
let light = false
const HEAVY = new Set(['classic350', 'himalayan450', 'jawa42', 'speed400', 'cb350', 'rider'])

/** Fetch a model file once. Regions and bikes load only when something asks for them. */
export function loadKit(file: string): Promise<Kit> {
  let p = files.get(file)
  if (!p) {
    const url = `${import.meta.env.BASE_URL}models/${file}.glb`
    const data = download(url).then((r) => r.arrayBuffer())
    p = Promise.all([reader(), data]).then(([l, d]) => l.parseAsync(d, '')).then(async (g) => {
      const kit: Kit = { geo: {}, origin: {} }
      g.scene.updateMatrixWorld(true)
      g.scene.traverse((o) => {
        // Empty nodes only mark a place.
        if (o.name.startsWith('at_')) kit.origin[o.name] = o.getWorldPosition(new THREE.Vector3())
        if (!(o instanceof THREE.Mesh)) return
        kit.geo[o.name] = o.geometry
        kit.origin[o.name] = o.getWorldPosition(new THREE.Vector3())
        for (const m of [o.material].flat()) m.dispose()
      })
      // Without its helper the bike keeps all its triangles, which is heavier for a phone but better than no bike.
      if (light && HEAVY.has(file)) await import('./lighten.ts').then((m) => m.lighten(Object.values(kit.geo), 0.34, 0.012)).catch((e: unknown) => console.warn(e))
      return kit
    })
    // A dropped connection should not poison the cache for the rest of the visit.
    p.catch(() => files.delete(file))
    files.set(file, p)
  }
  return p
}

export interface Assets {
  bike: Kit
  /** The one rider all the bikes share. */
  rider: Kit
  /** Grows as the journey reaches new regions. */
  world: Kit
}

const world: Kit = { geo: {}, origin: {} }
const adopt = (kits: Kit[]) => {
  for (const k of kits) {
    Object.assign(world.geo, k.geo)
    Object.assign(world.origin, k.origin)
  }
}

/** Files that only some regions use. */
const SOUTH = ['south_trees', 'south_props', 'oak', 'gum', 'gum2']
const BY_REGION = new Set(Object.values(REGIONS).flatMap((r) => [...r.kits, ...SOUTH]))
const settled = new Set<string>()
const asked = new Map<string, Promise<void>>()
/** Fetches a region's own buildings and plants, once. */
export function loadRegion(r: Region, small: boolean): Promise<void> {
  let p = asked.get(r.id)
  if (!p) {
    p = Promise.all([Promise.all(kitsOf(r).map(loadKit)).then(adopt), loadHorizon(r.id, small), r.south ? loadScrub(small) : null, r.south ? loadSouthern(small) : null]).then(() => void settled.add(r.id))
    p.catch(() => asked.delete(r.id))
    asked.set(r.id, p)
  }
  return p
}
export const regionReady = (r: Region) => settled.has(r.id)

const kitsOf = (r: Region) => [...r.kits, ...(r.south ? SOUTH : [])]
const resting = new Set<string>()
/**
 * Takes what only the regions left behind need off the graphics card. It stays in memory, so it is back at once if the
 * road ever returns there: three.js puts anything on the card again that it is asked to draw.
 */
export function rest(wanted: Region[]) {
  const needed = new Set(wanted.flatMap(kitsOf))
  for (const [id, pair] of horizons) {
    if (wanted.some((r) => r.id === id)) resting.delete(id)
    else if (!resting.has(id)) {
      resting.add(id)
      for (const t of pair) t.dispose()
    }
  }
  for (const file of files.keys()) {
    if (needed.has(file) || !BY_REGION.has(file)) {
      resting.delete(file)
      continue
    }
    if (resting.has(file)) continue
    resting.add(file)
    void files.get(file)!.then((k) => Object.values(k.geo).forEach((g) => g.dispose()))
    if (file === 'south_trees') for (const t of [surf.uLeaf2, surf.uTree2, surf.uTree2N, surf.uBough2C, surf.uFar2C, surf.uFar2N]) t.value?.dispose()
  }
}

let all: Promise<Assets> | null = null
/** One stable promise, so React's use() sees the same object on every render. Only the bike being ridden and the regions in sight are fetched. */
export function loadRide(bike: BikeId, regions: Region[], small: boolean): Promise<Assets> {
  light ||= small && !all
  all ??= Promise.all([
    loadKit(bike), loadKit('rider'), Promise.all(['kasol_trees', 'kasol_buildings', 'kasol_props', 'wayside', 'traffic', 'life', 'people', 'rocks', 'fir', 'fir2', 'pine'].map(loadKit)).then(adopt),
    loadSurfaces(small), ...regions.map((r) => loadRegion(r, small)),
  ]).then(([bike, rider]) => ({ bike, rider, world }))
  return all
}

type Patch = Parameters<NonNullable<Parameters<typeof hazy>[2]>>[0]

/** Windows and bulbs. By day a window is dark glass with the sky in it; the lamps inside come on at dusk. */
const PANES = `
  if (vKit.x > 3.5) {
    float on = vKit.x < 4.25 ? smoothstep(.45, 1.3, uGlow) : 1.;
    vec3 lampLight = diffuseColor.rgb*vec3(1.12, .62, .22)*uGlow;
    vec3 eye = normalize(vHazeP - cameraPosition);
    // Old glass: every pane sits a little crooked and ripples.
    vec3 face = normalize(inverseTransformDirection(normal, viewMatrix) + (vec3(tn(vAt.xy*1.7), tn(vAt.yz*2.3 + 5.), tn(vAt.zx*1.9 + 9.)) - .5)*.16);
    vec3 back = reflect(eye, face);
    float edge = .07 + .75*pow(1. - abs(dot(eye, face)), 4.);
    vec3 mirrored = mix(vec3(.05,.06,.045)*uHorizon*2., skyColor(normalize(vec3(back.x, max(back.y, .02), back.z))), smoothstep(-.04, .10, back.y));
    // A pale curtain hangs in some of them.
    float curtain = smoothstep(.5, .62, tn(floor(vAt.xz*.6 + vAt.y*.31)*3.7))*(.7 + .3*sin(vAt.x*38. + vAt.z*38.));
    if (vKit.x < 4.25) {
      // One bulb somewhere in the room: brighter near it, dim in the corners, warm through a curtain.
      float room = smoothstep(.25, .85, tn(vAt.xy*.9 + vAt.z*.7 + 3.));
      lampLight *= mix(.16 + .42*room*room, .34, curtain);
    }
    diffuseColor.rgb = mix(mix(vec3(.018,.019,.020), vec3(.16,.14,.11), curtain), diffuseColor.rgb*.25, on);
    totalEmissiveRadiance += mix(mirrored*edge, lampLight, on);
  }`

/** What mirror glass needs to know to show the road behind. One set, because there is only ever one bike. */
export const behind = {
  /** Sideways place on the road, the bend in it, how far the bike points away from it, and distance along the paint. */
  uWay: { value: new THREE.Vector4(1.85, 0, 0, 0) },
  /** Sine and cosine of the heading, lean, and how much the glass is shaking. */
  uHead: { value: new THREE.Vector4(0, 1, 0, 0) },
  /** How steeply the ground climbs on the left and on the right. */
  uBanks: { value: new THREE.Vector2(0.8, 0.1) },
  /** The nearest thing following: how far back, where across the road, half its width, and its height. */
  uTail: { value: new THREE.Vector4(1e4, 0, 1, 1) },
  uTailHue: { value: new THREE.Vector4(1, 1, 1, 0) },
  /** Where the lit clock is, and how much of its light reaches the hands. */
  uClock: { value: new THREE.Vector4() },
  /** Height of the ground under the wheels. */
  uFoot: { value: 0 },
  /** How near, as a share of the sun's reach, something must be for its shadow on the bike to come from the bike's own sharp picture alone. */
  uShy: { value: 0 },
}
const BEHIND_GLSL = `uniform vec4 uWay; uniform vec4 uHead; uniform vec2 uBanks; uniform vec4 uTail; uniform vec4 uTailHue; uniform vec4 uClock; uniform float uFoot;
  /**
   * What polished things see along a ray: road, verge, the slope on either side, forest, sky. Worked out, not drawn,
   * so it is sharp where the picture in the environment map would be a blur. sunlit is how much light falls on the ground.
   */
  vec3 around(vec3 r, float rough, vec3 sunlit){
    vec2 h = vec2(dot(r.xz, vec2(uHead.y, -uHead.x)), dot(r.xz, uHead.xy));
    float flatly = max(length(h), .001), e = r.y/flatly, across = h.x/flatly, soft = .035 + rough*1.1;
    float bank = across > 0. ? uBanks.x : uBanks.y;
    vec3 c = skyColor(vec3(r.x, max(r.y, .01), r.z));
    float ragged = tn(vec2(atan(h.x, h.y)*3. + 20., 3.)) + .5*tn(vec2(atan(h.x, h.y)*8. + 90., 5.));
    // Ridges far down the valley, then the wooded slope close by, its foot in shade.
    c = mix(c, mix(hazeColor(r), sunlit*vec3(.030,.042,.036), .42), smoothstep(soft, -soft, e - .12 - .10*ragged));
    float ridge = max(bank, 0.)*abs(across)*(1. + .25*ragged) + .03;
    vec3 slope = sunlit*mix(vec3(.030,.040,.024), vec3(.115,.098,.078), smoothstep(.45, 1.25, ragged + .35*tn(vec2(e*6., across*4.))));
    c = mix(c, slope, smoothstep(soft, -soft, e - ridge));
    if (r.y < soft) {
      float s = .55/max(-r.y, .02), off = abs(uWay.x + h.x*s);
      vec3 g = mix(sunlit*vec3(.115,.108,.100), sunlit*vec3(.185,.160,.125), smoothstep(3.3, 4.2, off));
      g = mix(g, sunlit*vec3(.42), smoothstep(.10 + rough, .05, abs(off - 3.3))*.6);
      // The bike stands in its own shadow.
      g *= mix(.34, 1., smoothstep(.35, 1.6, s));
      c = mix(c, g, smoothstep(soft, -soft, r.y));
    }
    return c;
  }
  /** The view back down the road along a ray: x to the left, y up, 1 back. All worked out, nothing drawn twice. */
  vec3 lookBack(vec2 r){
    vec3 light = uHorizon*1.15;
    vec3 dir = normalize(vec3(uHead.y*r.x - uHead.x, r.y, -uHead.x*r.x - uHead.y));
    vec3 c = skyColor(dir);
    // Slopes either side, rising with their distance across the view, and far ridges past them.
    float w = r.x - uWay.z, bank = w > 0. ? uBanks.x : uBanks.y;
    float ragged = tn(vec2(w*70. + uWay.w*.05, 3.)) - .5;
    float far = .045 + .05*tn(vec2(w*9. + 11., 7.));
    c = mix(c, mix(light*vec3(.20,.23,.15), hazeColor(dir), .72), smoothstep(far + .006, far - .006, r.y));
    float t = 7./max(abs(w), .004);
    float ridge = max(bank, 0.)*abs(w)*(1. + ragged*.28);
    vec3 slope = light*mix(vec3(.085,.10,.045), vec3(.19,.165,.115), .75*tn(vec2(log(t)*14. + uWay.w*.12, r.y*90.)) + .35*tn(vec2(log(t)*41., r.y*230.)));
    c = mix(c, mix(slope, hazeColor(dir), 1. - exp(-t*.004)), smoothstep(ridge + .006, ridge - .006, r.y));
    if (r.y < -.004) {
      float s = 1.3/-r.y;
      float at = uWay.x + (r.x - uWay.z)*s - .5*uWay.y*s*s, off = abs(at);
      float soft = .03 + s*.012;
      vec3 g = mix(vec3(.24,.19,.13), vec3(.10,.12,.05), smoothstep(4.8, 7., off))*(.8 + .4*tn(vec2(at*2., (uWay.w - s)*2.)));
      vec3 tar = vec3(.125,.115,.105)*(.86 + .28*tn(vec2(at*3., uWay.w - s)));
      float paint = smoothstep(.07 + soft, .07, abs(off - 3.3)) + smoothstep(.06 + soft, .06, off)*step(fract((uWay.w - s - 1.5)/9.), .38);
      tar = mix(tar, vec3(.55,.53,.48), min(1., paint)*.85);
      g = mix(g, tar, smoothstep(3.65 + soft, 3.55 - soft, off))*(1. - .35*uWet);
      g = mix(g, vec3(.7,.75,.83), uSnow*.8*smoothstep(1.2, 3.6, off));
      vec3 lit = mix(g*light, hazeColor(dir), 1. - exp(-s*.0035));
      // The verge falls away or climbs: past it, only what the slope left of it.
      c = mix(c, lit, off < 7. || bank < .15 ? 1. : 0.);
    }
    if (uTail.x < 200.) {
      // Whoever is following, as a painted box with a windscreen, wheels and lamps.
      float z = uTail.x;
      vec2 p = vec2(uWay.x + (r.x - uWay.z)*z - .5*uWay.y*z*z - uTail.y, r.y*z + 1.3);
      vec2 q = vec2(abs(p.x)/uTail.z, p.y/uTail.w);
      float aa = .004*z;
      float body = smoothstep(uTail.z + aa, uTail.z - aa, abs(p.x))*smoothstep(uTail.w + aa, uTail.w - aa, p.y)*smoothstep(.22 - aa, .22 + aa, p.y);
      body = max(body, smoothstep(.28, .22, p.y)*step(-.02, p.y)*step(.62, q.x)*step(q.x, .95));
      body *= 1. - smoothstep(.75, 1.1, q.y)*smoothstep(.75, 1.05, q.x);
      vec3 paint = uTailHue.rgb*(.55 + .6*q.y);
      paint = mix(paint, vec3(.02,.025,.03), step(.52, q.y)*step(q.y, .84)*step(q.x, .84));
      paint = mix(paint, vec3(.03), step(q.y, .16));
      c = mix(c, mix(paint*light*.75, hazeColor(dir), 1. - exp(-z*.0035)), body);
      float lamps = length(vec2(abs(p.x) - uTail.z*.68, p.y - .82));
      c += vec3(1.,.86,.62)*uTailHue.w*(smoothstep(.17, .09, lamps)*2.5 + .16*exp(-lamps*lamps*3.));
    }
    return c;
  }`
/** The clock's light on gloves, sleeves and tank after dark. */
const CLOCKLIGHT = `
  totalEmissiveRadiance += seen;
  // Not the clock itself, nor lamps; and bare metal has no colour of its own to light up.
  if (uClock.w > .001 && vKit.x < 3.5) {
    vec3 toClock = uClock.xyz - vHazeP;
    float d2 = dot(toClock, toClock);
    float faces = .4 + .6*max(0., dot(inverseTransformDirection(normal, viewMatrix), toClock/sqrt(d2 + 1e-5)));
    totalEmissiveRadiance += diffuseColor.rgb*vec3(1., .80, .54)*uClock.w*faces*(1. - .88*metalnessFactor)/(1. + d2*16.);
  }`
/** Swaps the blurred reflections for worked-out ones on anything polished. */
const ROUND_ABOUT = `#include <lights_fragment_maps>
  #if NUM_DIR_LIGHTS > 0
  if (vKit.x < 7.5 && (material.roughness < .5 || painted > .5)) {
    vec3 up = normalize(vec3(viewMatrix[1].x, viewMatrix[1].y, viewMatrix[1].z));
    vec3 sunlit = (directionalLights[0].color*max(dot(directionalLights[0].direction, up), 0.) + skyColor(vec3(0., .5, .5))*2.2)*RECIPROCAL_PI;
    vec3 seenR = inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix);
    radiance = mix(around(seenR, material.roughness, sunlit), radiance, smoothstep(.22, .5, material.roughness));
    #ifdef USE_CLEARCOAT
      if (painted > .5) clearcoatRadiance = around(inverseTransformDirection(reflect(-geometryViewDir, geometryClearcoatNormal), viewMatrix), material.clearcoatRoughness, sunlit);
    #endif
  }
  #endif`
const MIRROR = `
        vec3 seen = vec3(0.);
        if (vKit.x > 7.5 && vKit.x < 9.5) {
          vec2 at = vColor.rg*2. - 1.;
          float edge = length(at), side = vAt.x > 0. ? 1. : -1.;
          // The glass leans with the bike; the world in it does not. It bulges a little, so it shows more towards the rim.
          vec2 r = at*(.19 + .05*edge*edge);
          float cl = cos(uHead.z), sl = sin(uHead.z);
          r = vec2(r.x*cl - r.y*sl, r.x*sl + r.y*cl) + vec2(side*.03, -.045) + uHead.w*vec2(.3, 1.);
          seen = lookBack(r)*vec3(.80,.85,.88);
          // The rider's own shoulder at the inside edge.
          float arm = smoothstep(.02, .06, -at.x*side - .60 - at.y*.42 - at.y*at.y*.2);
          seen = mix(seen, uHorizon*vec3(.11,.066,.036)*(1. + at.y*.5), arm);
          seen *= 1. - .55*smoothstep(.90, 1., edge);
          diffuseColor.rgb = vec3(.004);
        }`

/**
 * Reads the surface settings that blender/helpers.py packs into the UVs:
 * x = roughness (+2 flutters, +4 glows, +6 clock face, +8 mirror glass, +10 indicator, left where x > 0), y = metalness (+2 paint, +4 accent colour, +6 leather,
 * +8 denim, +10 waxed canvas, +12 tyre). glTF flips y.
 */
const kitPatch = (standard: boolean, glass = false) => (s: Patch) => {
  s.vertexShader = s.vertexShader
    .replace('#include <common>', `#include <common>\nvarying vec2 vKit; uniform float uTime;${standard ? ' varying vec3 vAt; varying vec3 vOut; varying mat3 vTurn;' : ''}`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      vKit = vec2(uv.x, 1. - uv.y);${standard ? ' vAt = position; vOut = normal; vTurn = normalMatrix;\n#ifdef USE_SKINNING\nvTurn = normalMatrix*mat3(skinMatrix);\n#endif' : ''}
      if (uv.x > 1.5 && uv.x < 3.5) {
        float ph = position.x*2.1 + position.y*1.7 + uTime*3.4;
        #ifdef USE_INSTANCING
          ph += instanceMatrix[3].x*.3 + instanceMatrix[3].z*.2;
        #endif
        transformed += normal * (sin(ph)*.05 + sin(ph*2.3 + 1.)*.025)${standard ? '*.24' : ''};
      }`)
  if (glass) {
    // The large shadow picture is too coarse for the bike's own shapes: where the sun skims along them it drew rings.
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uShy;')
      .replace('#include <shadowmap_vertex>', `#include <shadowmap_vertex>
        #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1
          vDirectionalShadowCoord[ 0 ].z -= uShy*vDirectionalShadowCoord[ 0 ].w;
        #endif`)
  }
  s.fragmentShader = s.fragmentShader
    .replace('#include <common>', `#include <common>\nvarying vec2 vKit;${standard ? ' uniform vec3 uLamp;' : ''}${glass ? ' uniform vec2 uSignal;' : ''}`)
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${standard ? 'totalEmissiveRadiance += diffuseColor.rgb * step(3.5, vKit.x) * step(vKit.x, 5.5) * uLamp;\ntotalEmissiveRadiance += diffuseColor.rgb / (1. + dot(diffuseColor.rgb, vec3(.6))) * step(5.5, vKit.x) * step(vKit.x, 7.5) * uDial.x;' : PANES}${glass ? '\nif (vKit.x > 9.5) totalEmissiveRadiance += diffuseColor.rgb * (vAt.x > 0. ? uSignal.x : uSignal.y);' : ''}${glass ? CLOCKLIGHT : ''}`)
  if (standard) {
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec3 uPaint; uniform vec3 uAccent; uniform vec2 uFinish; uniform vec2 uDial; varying vec3 vAt; varying vec3 vOut; varying mat3 vTurn;
        ${glass ? BEHIND_GLSL : ''}
        ${SURF_GLSL}
        // A scanned material laid on from whichever sides this point faces.
        void wrap(float l, float per, vec3 n, out vec3 c, out vec3 bump){
          vec3 w = abs(n); w *= w; w *= w; w /= w.x + w.y + w.z;
          vec3 q = vAt*per, gx = dFdx(q), gy = dFdy(q);
          c = vec3(0.); bump = vec3(0.);
          for (int i = 0; i < 3; i++) {
            float k = w[i];
            if (k < .05) continue;
            int a = i == 0 ? 2 : 0, b = i == 1 ? 2 : 1;
            vec2 p = vec2(q[a], q[b]), dx = vec2(gx[a], gx[b]), dy = vec2(gy[a], gy[b]);
            c += surfC(p, l, dx, dy)*k;
            vec2 t = surfN(p, l, dx, dy).xy; bump[a] += t.x*k; bump[b] += t.y*k;
          }
        }
        // Folds in cloth: long creases that bunch and cross.
        float crease(vec3 p){
          float a = tn(vec2(p.y*17. + p.x*5., p.z*9. - p.x*8.) + 20.);
          float b = tn(vec2(p.y*31. - p.z*13., p.x*27. + p.z*11.) + 7.);
          float c = tn(vec2(p.y*74. + p.z*22., p.x*61. - p.z*48.) + 33.);
          return (1. - abs(a*2. - 1.))*.58 + b*.27 + (1. - abs(c*2. - 1.))*.15;
        }
        // Tilts the surface by a height known only at this pixel and its neighbours.
        vec3 emboss(vec3 n, vec3 at, float h){
          vec3 px = dFdx(at), py = dFdy(at), r1 = cross(py, n), r2 = cross(n, px);
          float det = dot(px, r1);
          return normalize(abs(det)*n - sign(det)*(dFdx(h)*r1 + dFdy(h)*r2));
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        // What it is made of: 1 paint, 2 accent, 3 leather, 4 denim, 5 waxed canvas, 6 tyre.
        float stuff = floor(vKit.y*.5);
        float painted = step(.5, stuff)*step(stuff, 1.5), accented = step(1.5, stuff)*step(stuff, 2.5);
        float hide = step(2.5, stuff)*step(stuff, 3.5), jean = step(3.5, stuff)*step(stuff, 4.5), wax = step(4.5, stuff)*step(stuff, 5.5), tyre = step(5.5, stuff);
        float relief = 0.;
        diffuseColor.rgb *= mix(vec3(1.), uPaint, painted) * mix(vec3(1.), uAccent, accented);
        float grain = mod(vKit.x, 2.), shiny = mod(vKit.y, 2.);
        float ink = dot(diffuseColor.rgb, vec3(.333));
        // Rough, unpainted and not nearly black: jacket, jeans, canvas. Black and rough is rubber.
        float cloth = smoothstep(.70, .80, grain)*(1. - painted)*(1. - hide)*(1. - tyre)*(1. - step(.3, shiny))*smoothstep(.006, .02, ink)*step(vKit.x, 1.5)*WORN;
        vec3 folds = vec3(0.);
        float fine = 1. - smoothstep(1.5, 5., distance(cameraPosition, vHazeP));
        if (cloth > .01) {
          float h = crease(vAt);
          const float E = .006;
          folds = -vec3(crease(vAt + vec3(E,0.,0.)) - h, crease(vAt + vec3(0.,E,0.)) - h, crease(vAt + vec3(0.,0.,E)) - h)*mix(1.5, 1.1, jean)*cloth;
          // Faded along the ridges, grubby in the creases, with the weave showing close by.
          diffuseColor.rgb *= mix(1., mix(.80 + .30*h, .88 + .20*h, jean), cloth);
          vec2 thread = vec2(vAt.y + vAt.z*.4, vAt.x + vAt.z)*5200.;
          // Only as long as a pixel is finer than a thread, or it shimmers.
          fine *= 1. - smoothstep(.5, 1.7, max(fwidth(thread.x), fwidth(thread.y)));
          float weave = 0.;
          if (wax < .5) {
            // The jacket is leather too, thinner and softer than the saddle's.
            vec3 real, bump;
            float l = jean > .5 ? ${layer('denim')} : ${layer('leather')};
            wrap(l, jean > .5 ? 2.6 : 1.9, vOut, real, bump);
            vec3 avg = jean > .5 ? ${mean('denim')} : ${mean('leather')};
            vec3 how = clamp(real/avg, .25, 2.4);
            diffuseColor.rgb *= mix(vec3(dot(how, vec3(.333))), how, .5);
            folds += bump*mix(.85, .7, jean)*cloth;
            // Worn shiny over the shoulders and elbows, dull in the folds.
            if (jean < .5) grain = mix(.62, .44, smoothstep(.45, .8, tn(vAt.xy*7. + vAt.z*5.)*.6 + h*.4));
          } else weave = sin(thread.x)*sin(thread.y);
          // Denim: steep twill with pale thread in it, washed out where it is stretched.
          if (jean > .5) {
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.17,.215,.29), smoothstep(.55, 1.15, h)*.14);
          }
          // Waxed canvas: darker where the wax still sits, pale along every crease where it has cracked.
          if (wax > .5) {
            float cracked = smoothstep(.62, .95, h)*tn(vAt.yz*90. + vAt.x*60.);
            float patchy = tn(vAt.xy*9. + vAt.z*7.);
            diffuseColor.rgb *= .80 + .34*patchy;
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*1.7 + .012, cracked*.7);
            grain -= .07*patchy;
          }
          diffuseColor.rgb *= 1. + weave*.13*fine*cloth;
          relief += weave*.00002*fine*cloth;
        }
        if (hide > .5 && WORN > .5) {
          // Leather: pebbled close to, creased where it bends, polished and paler where it rubs.
          vec2 u = vec2(vAt.x + vAt.z*.62, vAt.y - vAt.z*.55);
          vec3 real, bump;
          wrap(${layer('leather')}, 3.2, vOut, real, bump);
          vec3 how = clamp(real/${mean('leather')}, .25, 2.4);
          diffuseColor.rgb *= mix(vec3(dot(how, vec3(.333))), how, .5);
          folds += bump*1.1;
          float rub = tn(u*14. + 8.);
          diffuseColor.rgb *= (.82 + .34*rub);
          grain += .16*(rub < .5 ? .5 - rub : 0.) - .10*smoothstep(.55, .8, rub);
        }
        if (tyre > .5) {
          // Cut tread: a wandering centre groove, slanted sipes to the shoulders. It smears as the wheel turns.
          float round_ = atan(vAt.y, vAt.z)*6.2832;
          float off = abs(vAt.x), centre = abs(vAt.x - (abs(fract(round_*.5)*2. - 1.) - .5)*.009);
          float sipe = smoothstep(.30, .24, abs(fract(round_ + off*21.) - .5)*2.)*smoothstep(.010, .014, off)*smoothstep(.052, .046, off);
          float cut = max(sipe, smoothstep(.0030, .0022, centre))*smoothstep(.0, .012, length(vAt.yz) - .22)*(1. - uDial.y*.85);
          float near = 1. - smoothstep(4., 14., distance(cameraPosition, vHazeP));
          diffuseColor.rgb *= 1. - .72*cut*near;
          relief -= cut*.0016*near;
          // Road-scrubbed grey across the crown.
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.058,.054,.049), smoothstep(.06, .01, off)*.5);
        }
        float bare = (1. - painted)*(1. - accented)*(1. - hide)*(1. - jean)*(1. - wax)*(1. - tyre);
        // Chrome, polished or brushed alloy, and castings, by how rough each was said to be.
        float chrome = bare*step(.8, shiny)*(1. - smoothstep(.16, .24, grain)), sandy = bare*step(.4, shiny)*smoothstep(.36, .44, grain);
        if (chrome > .5) diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(.333))), diffuseColor.rgb, .5)*.92;
        if (sandy > .01) {
          // Sand-cast: the skin is covered in fine pits.
          float sand = tn(vAt.xy*900. + vAt.z*700.)*.6 + tn(vAt.zy*1700. + 9.)*.4;
          relief += sand*.00022*sandy*fine; diffuseColor.rgb *= mix(1., .82 + .36*sand, sandy*fine); grain += .06*sandy;
        }
        // Dirt is thrown up from the road: a film of dust that thickens towards the ground, mud in spots, and more where it can lie.
        float speck = tn(vAt.xz*38. + vAt.y*21.)*.6 + tn(vAt.zy*90. + 5.)*.4;
        float low = WORN > .5 ? 1. - smoothstep(.12, .72, ${glass ? 'vHazeP.y - uFoot' : 'vAt.y'}) : 0.;
        // Spots of every size, few of them large, their edges dried to nothing.
        float spots = tn(vAt.zy*97. + vAt.x*41.)*.38 + tn(vAt.zy*231. + vAt.x*117.)*.36 + tn(vAt.zy*560. + vAt.x*270.)*.26;
        float splash = smoothstep(.66, .90, spots + low*.10 + tn(vAt.zy*9. + vAt.x*6.)*.16 - .08)*low;
        float streaks = tn(vec2(vAt.z*17. + vAt.x*11., vAt.y*6.));
        float dust = ((.03 + .12*smoothstep(.2, .95, vUpN))*smoothstep(.25, .9, speck) + low*low*(.10 + .16*streaks)*(1. - .5*uWet) + splash*.34)*(1. - max(cloth, hide)*.45)*(1. - chrome*.93)*(1. - tyre*.62)*(1. - step(3.5, vKit.x))*WORN;
        dust = clamp(dust, 0., .85);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.205,.176,.140)*(1. - .55*uWet), dust);
        // Rain soaks into cloth and leather and leaves both darker.
        float soaked = uWet*WORN*max(cloth, max(hide, jean));
        diffuseColor.rgb *= 1. - .42*soaked;`)
      .replace('float speck =', `${glass ? MIRROR : ''}
        float speck =`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(mix(grain, uFinish.x, painted) + (speck - .5)*.12*(1. - .85*chrome) - chrome*.08 + dust*(.8 - .5*uWet) - .13*soaked, .04, 1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix(mod(vKit.y, 2.), uFinish.y, painted)*(1. - dust);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize(normal + normalize(vTurn[0])*folds.x + normalize(vTurn[1])*folds.y + normalize(vTurn[2])*folds.z);
        if (relief != 0.) normal = emboss(normal, -vViewPosition, relief);`)
      // Lacquer over the paint only.
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\nmaterial.clearcoat *= painted*max(0., 1. - dust*2.);
        #ifdef USE_CLEARCOAT
          // Deep paint: thick lacquer that mirrors more than glass would, over a colour that darkens as it turns away.
          float glossy = painted*smoothstep(.5, .2, uFinish.x);
          material.clearcoatF0 = vec3(.04 + .045*glossy);
          material.diffuseColor *= mix(1., mix(.50, 1.06, smoothstep(.1, .95, abs(dot(normal, normalize(vViewPosition))))), glossy);
        #endif`)
      .replace('#include <lights_fragment_maps>', glass ? ROUND_ABOUT : '#include <lights_fragment_maps>')
  }
}

/** Metal, rubber, leather and paint in one material. Repainting only changes three uniforms. Only `worn` things have cloth folds and road dust. */
export function bikeMaterial(worn = true) {
  const coat = { uPaint: { value: new THREE.Color(1, 1, 1) }, uAccent: { value: new THREE.Color(1, 1, 1) }, uFinish: { value: new THREE.Vector2(0.3, 0.1) }, uLamp: { value: new THREE.Vector3() }, uSignal: { value: new THREE.Vector2() }, uDial: { value: new THREE.Vector2() } }
  const make = () => hazy(new THREE.MeshPhysicalMaterial({ vertexColors: true, side: THREE.DoubleSide, clearcoat: 1, clearcoatRoughness: 0.06 }), worn ? 'kit-std' : 'kit-shed', (s) => {
    Object.assign(s.uniforms, coat, behind, surf)
    kitPatch(true, worn)(s)
    s.fragmentShader = `#define WORN ${worn ? '1.' : '0.'}\n${s.fragmentShader}`
  })
  return {
    material: make(),
    /** The same finish for things on a skeleton. Sharing one would make three swap programs back and forth all frame. */
    skin: make(),
    /** Light given off by the glowing parts: a tail lamp, or a bulb. */
    lamp: coat.uLamp.value,
    /** How brightly the clock is lit, and how far the turning wheels blur their tread, 0-1. */
    dial: coat.uDial.value,
    /** Light of the indicators, left and right. */
    signal: coat.uSignal.value,
    spray(p: Paint) {
      coat.uPaint.value.setHex(p.paint)
      coat.uAccent.value.setHex(p.accent)
      coat.uFinish.value.set(p.rough, p.metal)
    },
  }
}
/** Rows of the table that crowdMaterial reads, four numbers each: paint and headlamp; jacket and tail lamp; step, stride, hip height and how low or how far round the head is. */
export const CROWD_ROW = 3
/**
 * Bones, without a skeleton. uv1 names the limb a point belongs to and how much of the swing it takes (see blender/folk.py).
 * how = step, stride in radians, hip height (above zero on four legs, below zero a person), head.
 */
const LIMBS = /* glsl */ `
  void bend(inout vec3 p, inout vec3 n, vec2 at, float a){
    float c = cos(a), s = sin(a);
    vec2 q = p.zy - at;
    p.zy = at + vec2(q.x*c - q.y*s, q.x*s + q.y*c);
    n.zy = vec2(n.z*c - n.y*s, n.z*s + n.y*c);
  }
  void pose(inout vec3 p, inout vec3 n, vec4 how, vec2 limb, float mine){
    float hip = abs(how.z), which = floor(limb.x + .5), much = limb.y, stride = how.y;
    vec3 at = p;
    if (how.z < 0.) {
      if (which > .5 && which < 2.5 && stride > .001) {
        float ph = how.x + (which < 1.5 ? 0. : PI);
        // The knee folds while the foot comes forward, and gives a little as the weight lands on it.
        float knee = (1.75*max(0., cos(ph))*max(0., cos(ph)) + .22*max(0., sin(ph + .5)))*stride*much;
        bend(p, n, vec2(.02, hip*.54), -knee*smoothstep(hip*.60, hip*.48, at.y));
        bend(p, n, vec2(0., hip), sin(ph)*stride*much*smoothstep(hip*1.06, hip*.80, at.y));
      } else if (which > 2.5 && which < 4.5) {
        float ph = how.x + (which < 3.5 ? PI : 0.), a = sin(ph)*stride*.85;
        bend(p, n, vec2(-.03, hip*1.25), (stride*.6 + max(0., a)*.7)*much*smoothstep(hip*1.30, hip*1.18, at.y));
        bend(p, n, vec2(-.012, hip*1.575), a*much*smoothstep(hip*1.62, hip*1.42, at.y));
      } else if (which > 4.5) {
        float a = how.w*smoothstep(hip*1.60, hip*1.72, at.y), c = cos(a), s = sin(a);
        p.xz = vec2(p.x*c + p.z*s, p.z*c - p.x*s); n.xz = vec2(n.x*c + n.z*s, n.z*c - n.x*s);
      }
      // The body sinks as the legs part, and rolls over whichever foot is down. Standing, it is never quite still.
      float busy = smoothstep(0., .12, stride);
      p.y -= hip*(1. - cos(sin(how.x)*stride))*1.0;
      p.x += (cos(how.x)*.05*stride*busy + sin(uTime*.55 + mine)*.014*(1. - busy))*smoothstep(0., hip, at.y);
      p.z += stride*.10*max(0., at.y - hip)*1.2;
    } else if (which > .5 && which < 4.5) {
      float fore = step(which, 2.5);
      // A heavy animal moves one foot at a time; a light one trots, two and two.
      float turn = hip > .6 ? (which < 1.5 ? .25 : which < 2.5 ? .75 : which < 3.5 ? 0. : .5) : (which < 1.5 || which > 3.5 ? 0. : .5);
      float ph = how.x + turn*PI2, z = fore > .5 ? hip*.40 : -hip*.52;
      float low = smoothstep(hip*.62, hip*.50, at.y);
      bend(p, n, vec2(z, hip*.54), -1.9*max(0., cos(ph))*stride*low);
      bend(p, n, vec2(z, hip*1.02), sin(ph)*stride*smoothstep(hip*1.10, hip*.72, at.y));
    } else if (which > 4.5) {
      // Head down in the grass, or nodding along with the walk.
      bend(p, n, vec2(hip*.50, hip*1.10), -(how.w*1.05 + sin(how.x*2.)*stride*.14)*much);
    } else p.y += abs(sin(how.x))*stride*.03*smoothstep(hip*.6, hip, at.y);
  }`
/** Every vehicle, animal and passer-by, in one material and one draw. */
export function crowdMaterial(table: THREE.DataTexture) {
  return hazy(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide }), 'crowd', (s) => {
    s.uniforms.uCrowd = { value: table }
    Object.assign(s.uniforms, surf, behind)
    kitPatch(true)(s)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec2 uv1; uniform highp sampler2D uCrowd; varying vec3 vPaint; varying vec3 vAccent; varying vec2 vShine; varying vec2 vPage;`)
      .replace('void main() {', `${LIMBS}\nvoid main() {`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        int who = int(getIndirectIndex(gl_DrawID));
        vec4 c0 = texelFetch(uCrowd, ivec2(0, who), 0), c1 = texelFetch(uCrowd, ivec2(1, who), 0), how = texelFetch(uCrowd, ivec2(2, who), 0);
        vPaint = c0.rgb; vAccent = c1.rgb; vShine = vec2(c0.a, c1.a);
        vec3 posed = position;
        vPage = how.z == 0. ? uv1 : vec2(-1., 0.);
        if (how.z != 0.) pose(posed, objectNormal, how, vec2(uv1.x, 1. - uv1.y), c0.r*50. + c1.g*30.);`)
      .replace('vTurn = normalMatrix;', 'vTurn = normalMatrix*mat3(batchingMatrix); transformed = posed;')
    s.fragmentShader = `#define WORN 1.\n${s.fragmentShader}`
      .replace('uniform vec3 uPaint; uniform vec3 uAccent; uniform vec2 uFinish; uniform vec2 uDial;', `varying vec3 vPaint; varying vec3 vAccent; varying vec2 vShine; varying vec2 vPage; uniform sampler2D uLivery;\n#define uDial vec2(0.)\n#define uPaint vPaint\n#define uAccent vAccent\n#define uFinish vec2(.34, .04)\n
        ${BEHIND_GLSL}`)
      .replace(' uniform vec3 uLamp;', '')
      // Signwriting, over the paint but under the dust.
      .replace('float grain = mod(vKit.x, 2.)', `if (vPage.x > .0002) { vec4 art = texture2D(uLivery, vPage); diffuseColor.rgb = mix(diffuseColor.rgb, art.rgb*.92, art.a); }
        // Wool and cotton take a colour as paint does, but never shine like it.
        bool living = vPage.x < -.5; if (living) painted = accented = 0.;
        float grain = mod(vKit.x, 2.)`)
      .replace('float cloth = smoothstep(.70, .80, grain)', `if (living) {
          // Wool and hair close to: flecked, never one flat colour.
          float fleck = tn(vAt.xy*210. + vAt.z*160.)*.6 + tn(vAt.zy*vec2(520., 300.) + vAt.x*410.)*.4;
          diffuseColor.rgb *= 1. + (fleck - .5)*.5*(1. - smoothstep(2., 11., distance(cameraPosition, vHazeP)))*smoothstep(.55, .8, grain);
        }
        float cloth = (living ? 0. : 1.)*smoothstep(.70, .80, grain)`)
      // Red glass is a tail lamp; anything else that glows is a headlamp.
      .replace('* uLamp;', '* (vColor.r > vColor.g*2.5 ? vShine.y : vShine.x);')
      .replace('\nmaterial.clearcoat *= painted*max(0., 1. - dust*2.);', '')
      .replace('#include <lights_fragment_maps>', `${ROUND_ABOUT}
        #if NUM_DIR_LIGHTS > 0
        if (painted > .5 || accented > .5) {
          // Lacquer: what is around it, faintly head on and brightly at a glance.
          vec3 top = normalize(vec3(viewMatrix[1].x, viewMatrix[1].y, viewMatrix[1].z));
          vec3 ground = (directionalLights[0].color*max(dot(directionalLights[0].direction, top), 0.) + skyColor(vec3(0., .5, .5))*2.2)*RECIPROCAL_PI;
          float glance = pow(1. - clamp(dot(geometryViewDir, geometryNormal), 0., 1.), 5.);
          reflectedLight.indirectSpecular += around(inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix), .10, ground)*(.045 + .6*glance)*(1. - dust)*(1. - dust);
        }
        #endif`)
  })
}

/** Shadows of the same, walking as they walk. Thin legs are drawn stouter, or the shadow picture would lose them and the body float free. */
export function crowdShade(table: THREE.DataTexture) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide })
  m.onBeforeCompile = (s) => {
    s.uniforms.uCrowd = { value: table }
    s.uniforms.uTime = atmos.uTime
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec2 uv1; uniform highp sampler2D uCrowd; uniform float uTime;
        ${LIMBS}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        {
          int who = int(getIndirectIndex(gl_DrawID));
          vec4 c0 = texelFetch(uCrowd, ivec2(0, who), 0), c1 = texelFetch(uCrowd, ivec2(1, who), 0), how = texelFetch(uCrowd, ivec2(2, who), 0);
          if (how.z != 0.) {
            vec3 n = normal;
            pose(transformed, n, how, vec2(uv1.x, 1. - uv1.y), c0.r*50. + c1.g*30.);
            transformed += n*.03;
          }
        }`)
  }
  m.customProgramCacheKey = () => 'crowd-shade'
  return m
}

/** Car windows: nearly black glass that shows the sky and slopes at a glance and the people inside head on. */
export function paneMaterial() {
  return hazy(new THREE.MeshStandardMaterial({ color: 0x0b1110, roughness: 0.06, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide }), 'pane', (s) => {
    Object.assign(s.uniforms, behind)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${BEHIND_GLSL}`)
      .replace('#include <opaque_fragment>', `
        vec3 eye = normalize(vViewPosition), face = normal*sign(dot(normal, eye) + 1e-4);
        float glance = pow(1. - clamp(dot(eye, face), 0., 1.), 4.), mirrored = .07 + .75*glance;
        #if NUM_DIR_LIGHTS > 0
          vec3 top = normalize(vec3(viewMatrix[1].x, viewMatrix[1].y, viewMatrix[1].z));
          vec3 ground = (directionalLights[0].color*max(dot(directionalLights[0].direction, top), 0.) + skyColor(vec3(0., .5, .5))*2.2)*RECIPROCAL_PI;
          outgoingLight = around(inverseTransformDirection(reflect(-eye, face), viewMatrix), .03, ground)*mirrored + reflectedLight.directSpecular;
        #endif
        // A film of road dust catches the light, thickest in the corners the wipers never reach.
        outgoingLight += uHorizon*vec3(.10,.09,.075)*.5;
        diffuseColor.a = clamp(.30 + mirrored*.8, 0., .96);
        outgoingLight /= max(diffuseColor.a, .3);
        #include <opaque_fragment>`)
  })
}

/**
 * Buildings, walls and boulders. The UV says what each face is made of (SKINS in blender/helpers.py):
 * 1 rock, 2 plaster, 3-5 timber with its grain along x, y or z, 6 bark, 7-8 slate and 9-10 tin whose slope runs along z or x,
 * 11 rubble walling, 12 something off the printed sheet (tools/wares.json), where uv1 says, 13 concrete.
 */
export const propMaterial = () =>
  hazy(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 'kit', (s) => {
    kitPatch(false)(s)
    Object.assign(s.uniforms, surf, detail)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 uv1; varying vec2 vPage; varying float vUp; varying vec3 vAt; varying vec3 vOut; varying mat3 vTurn;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vAt = position; vOut = normal; vTurn = mat3(viewMatrix*modelMatrix); vPage = uv1; vUp = position.y;
        #ifdef USE_INSTANCING
          float grown = length(instanceMatrix[0].xyz);
          // No two boulders wear the same piece of rock.
          vAt = position*grown + fract(instanceMatrix[3].xyz*.13)*7.;
          vTurn = vTurn*mat3(instanceMatrix)/grown;
        #endif`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec2 vPage; varying float vUp; varying vec3 vAt; varying vec3 vOut; varying mat3 vTurn; uniform float uDetail; uniform sampler2D uWares; vec3 grit = vec3(0.);
        ${SURF_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float skin = floor(vKit.y*.5 + .25);
        if (vKit.x > 1.5 && vKit.x < 3.5 && skin < .5) {
          // Sun-faded cotton, block-printed with lines of prayer.
          vec2 p = vec2(vAt.x + vAt.z*.2, vAt.y);
          float ink = smoothstep(.34, .5, fract(p.y*31.))*smoothstep(.36, .5, tn(vec2(p.x*95., floor(p.y*31.)*7.)))*smoothstep(.25, .45, abs(fract(p.x*1.7) - .5) + .28);
          float grey = dot(diffuseColor.rgb, vec3(.3, .5, .2));
          diffuseColor.rgb = mix(vec3(grey), diffuseColor.rgb, .74)*(.62 + .26*tn(p*7.));
          diffuseColor.rgb *= 1. - .34*ink;
        }
        bool ware = skin > 11.5 && skin < 12.5, iron = skin > 8.5 && skin < 10.5;
        if (ware) diffuseColor.rgb *= texture2D(uWares, vPage).rgb;
        else if (skin > .5 && skin < 13.5) {
          bool timber = skin > 2.5 && skin < 5.5, lime = skin > 1.5 && skin < 2.5, roof = skin > 6.5 && skin < 10.5;
          float l, per; vec3 avg;
          if (skin < 1.5) { l = ${layer('rock')}; per = .42; avg = ${mean('rock')}; }
          else if (lime) { l = ${layer('plaster')}; per = .31; avg = ${mean('plaster')}; }
          else if (timber) { l = ${layer('wood')}; per = .8; avg = ${mean('wood')}; }
          else if (skin < 6.5) { l = ${layer('bark')}; per = 1.4; avg = ${mean('bark')}; }
          else if (skin < 8.5) { l = ${layer('slate')}; per = .25; avg = ${mean('slate')}; }
          else if (iron) { l = ${layer('tin')}; per = .5; avg = ${mean('tin')}; }
          else if (skin < 11.5) { l = ${layer('stone')}; per = .46; avg = ${mean('stone')}; }
          else { l = ${layer('pale')}; per = .5; avg = ${mean('pale')}; }
          vec3 w = abs(vOut); w *= w; w *= w; w *= w; w /= w.x + w.y + w.z;
          // A roof is looked at from above however steep it is.
          if (roof && abs(vOut.y) > .25) w = vec3(0., 1., 0.);
          vec3 q = vAt*per, gx = dFdx(q), gy = dFdy(q), c = vec3(0.);
          for (int i = 0; i < 3; i++) {
            float k = i == 0 ? w.x : i == 1 ? w.y : w.z;
            if (k < .04) continue;
            // u and v run along the two axes this face spans; grain follows u.
            int a = i == 0 ? 2 : 0, b = i == 1 ? 2 : 1;
            if ((timber && b == int(skin) - 3) || (roof && i == 1 && (skin > 9.5 || (skin > 7.5 && skin < 8.5)))) { int t = a; a = b; b = t; }
            vec2 p = vec2(q[a], q[b]), dx = vec2(gx[a], gx[b]), dy = vec2(gy[a], gy[b]);
            c += surfC(p, l, dx, dy)*k;
            if (uDetail > .5) { vec3 n = surfN(p, l, dx, dy); grit[a] += n.x*k; grit[b] += n.y*k; }
          }
          vec3 how = clamp(c/avg, .15, 2.6);
          if (timber) {
            how = mix(vec3(1.), min(how, vec3(1.9)), .72);
            // Painted boards keep their colour until the weather has it off them; bare ones take on the wood's.
            vec3 d = diffuseColor.rgb; d = mix(vec3(dot(d, vec3(.3, .55, .15))), d, .84)*1.08; float top = max(d.r, max(d.g, d.b)), low = min(d.r, min(d.g, d.b));
            float coat = clamp(smoothstep(.96, 1.06, max(d.g, d.b)/max(d.r, .004)) + smoothstep(.77, .83, 1. - low/max(top, .004)), 0., 1.);
            vec3 stretch = skin < 3.5 ? vec3(3., 22., 22.) : skin < 4.5 ? vec3(22., 3., 22.) : vec3(22., 22., 3.);
            vec3 at = vAt*stretch;
            float worn = tn(at.xy + at.z)*.5 + tn(at.zy*.37 + at.x*.5 + 7.)*.5;
            float chip = coat*smoothstep(.60, .68, worn)*.85;
            diffuseColor.rgb = mix(d*mix(vec3(dot(how, vec3(.3333))), how, .4*(1. - coat)), vec3(.135, .105, .080)*how*min(1., top*9.), chip);
          } else if (lime) {
            // Lichen and damp climb from the ground and run down from the eaves; the middle of a wall stays cleanest.
            float damp = clamp(.30 + .75*(1. - smoothstep(-.2, 1.5, vUp + tn(vAt.xz*1.5 + vAt.y)*1.1)), 0., 1.);
            diffuseColor.rgb *= mix(vec3(1.), how, damp)*(.80 + .20*smoothstep(-.2, 1.2, vUp));
            grit *= .5 + .5*damp;
          } else diffuseColor.rgb *= mix(vec3(dot(how, vec3(.3333))), how, iron ? .8 : .6);
        }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize(normal + vTurn*grit*.9);
        bool brass = skin > 14.5;
        if (iron || brass) {
          // Old tin still catches the sky at a slant; brass and steel show it everywhere.
          vec3 eye = normalize(vHazeP - cameraPosition), up = inverseTransformDirection(normal, viewMatrix);
          vec3 back = reflect(eye, up);
          vec3 above = skyColor(normalize(vec3(back.x, abs(back.y) + .03, back.z)));
          float rim = pow(1. - abs(dot(eye, up)), 4.);
          if (brass) {
            above *= mix(.16, 1., smoothstep(-.12, .2, back.y));
            totalEmissiveRadiance += above*mix(diffuseColor.rgb*1.5, vec3(1.), rim)*.42;
            diffuseColor.rgb *= .5;
          } else totalEmissiveRadiance += above*vec3(1., .9, .78)*(.02 + .32*rim)*clamp(dot(diffuseColor.rgb, vec3(1.6)), .2, 1.);
          diffuseColor.rgb *= .92;
        }`)
  }, 'ground')

export function waterMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.12, metalness: 0, transparent: true, depthWrite: false })
  return hazy(m, 'water', (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 river; varying vec3 vRiver;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRiver = river;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vRiver; uniform vec3 uDeep; uniform vec3 uShoal; float foam = 0.;
        // Ripples stretched along the current. Every scale repeats within 2048 m.
        float flow(vec2 q){
          return tn(vec2(q.x*.5, q.y*.125 + uTime*.5))*.42
            + tn(vec2(q.x*1. + 7., q.y*.25 + uTime*1.05))*.28
            + tn(vec2(q.x*2. + 3., q.y*.75 + uTime*2.1))*.18
            + tn(vec2(q.x*4. + 1., q.y*1.5 + uTime*3.4))*.12;
        }
        // Froth: small bubbles gathered into streaks and torn apart again.
        float froth(vec2 q){
          float a = tn(vec2(q.x*5., q.y*2. + uTime*3.1)), b = tn(vec2(q.x*11. + 4., q.y*5. + uTime*4.7)), c = tn(vec2(q.x*23., q.y*12. + uTime*6.));
          return a*.45 + b*.33 + c*.22;
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float deep = max(vRiver.z, 0.);
        float away = distance(cameraPosition, vHazeP);
        float far = smoothstep(120., 700., away), near = 1. - smoothstep(50., 160., away);
        // The current wanders, so its streaks do too.
        vec2 rv = vRiver.xy + vec2((tn(vRiver.xy*vec2(.25, .0625)) - .5)*5., 0.);
        float f0 = flow(rv);
        // Rapids come and go down the river; shallows and edges break white.
        float rapid = tn(vRiver.xy*vec2(.125, .03125) + 11.);
        float white = f0 + (rapid - .5)*.44 + .16*smoothstep(1., .15, deep);
        float bub = near > 0. ? mix(.5, froth(rv), near) : .5;
        foam = smoothstep(.52, .78, white + (bub - .5)*.42);
        foam = mix(foam, foam*foam*.55, far);
        // Snowmelt milky with ground rock: jade where it runs deep, stone showing through at the edge.
        vec3 glacial = mix(uShoal, uDeep, smoothstep(.1, 2.0, deep));
        diffuseColor.rgb = mix(glacial*(.72 + .55*f0), vec3(.70,.74,.73)*(.74 + .5*bub), foam*.92);
        diffuseColor.a = smoothstep(.02, .3, deep) * mix(.66, 1., max(foam, smoothstep(.15, 1.0, deep)));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.10, .85, max(foam, far*.30));')
      .replace('#include <normal_fragment_maps>', `
        vec2 dn = vec2(flow(rv + vec2(.30, 0.)) - f0, flow(rv + vec2(0., .8)) - f0);
        if (near > 0.) dn += vec2(froth(rv + vec2(.05, 0.)) - bub, froth(rv + vec2(0., .12)) - bub)*near*.5*(.35 + foam);
        dn *= 1. - far*.8;
        normal = normalize(normal - (viewMatrix * vec4(dn.x*2.2, 0., dn.y*1.6, 0.)).xyz);`)
  })
}
