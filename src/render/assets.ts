import * as THREE from 'three'
import type { BikeId, Paint } from '../bike/spec.ts'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { download } from '../core/download.ts'
import { hazy } from './atmosphere.ts'
import { detail } from './ground.ts'
import type { Region } from '../world/regions.ts'
import { SURF_GLSL, layer, loadSouthern, loadSurfaces, mean, surf } from './surfaces.ts'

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

/** Fetch a model file once. Regions and bikes load only when something asks for them. */
export function loadKit(file: string): Promise<Kit> {
  let p = files.get(file)
  if (!p) {
    const url = `${import.meta.env.BASE_URL}models/${file}.glb`
    const data = download(url).then((r) => r.arrayBuffer())
    p = Promise.all([reader(), data]).then(([l, d]) => l.parseAsync(d, '')).then((g) => {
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

const settled = new Set<string>()
const asked = new Map<string, Promise<void>>()
/** Fetches a region's own buildings and plants, once. */
export function loadRegion(r: Region, small: boolean): Promise<void> {
  let p = asked.get(r.id)
  if (!p) {
    const files = [...r.kits, ...(r.south ? ['south_trees', 'south_props'] : [])]
    p = Promise.all([Promise.all(files.map(loadKit)).then(adopt), r.south ? loadSouthern(small) : null]).then(() => void settled.add(r.id))
    p.catch(() => asked.delete(r.id))
    asked.set(r.id, p)
  }
  return p
}
export const regionReady = (r: Region) => settled.has(r.id)

let all: Promise<Assets> | null = null
/** One stable promise, so React's use() sees the same object on every render. Only the bike being ridden and the regions in sight are fetched. */
export function loadRide(bike: BikeId, regions: Region[], small: boolean): Promise<Assets> {
  all ??= Promise.all([
    loadKit(bike), loadKit('rider'), Promise.all(['kasol_trees', 'kasol_buildings', 'kasol_props', 'wayside', 'traffic', 'life'].map(loadKit)).then(adopt),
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
}
const BEHIND_GLSL = `uniform vec4 uWay; uniform vec4 uHead; uniform vec2 uBanks; uniform vec4 uTail; uniform vec4 uTailHue; uniform vec4 uClock;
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
const MIRROR = `
        vec3 seen = vec3(0.);
        if (vKit.x > 7.5) {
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
 * x = roughness (+2 flutters, +4 glows, +6 clock face, +8 mirror glass), y = metalness (+2 paint, +4 accent colour, +6 leather,
 * +8 denim, +10 waxed canvas, +12 tyre). glTF flips y.
 */
const kitPatch = (standard: boolean, glass = false) => (s: Patch) => {
  s.vertexShader = s.vertexShader
    .replace('#include <common>', `#include <common>\nvarying vec2 vKit; uniform float uTime;${standard ? ' varying vec3 vAt; varying mat3 vTurn;' : ''}`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      vKit = vec2(uv.x, 1. - uv.y);${standard ? ' vAt = position; vTurn = normalMatrix;\n#ifdef USE_SKINNING\nvTurn = normalMatrix*mat3(skinMatrix);\n#endif' : ''}
      if (uv.x > 1.5 && uv.x < 3.5) {
        float ph = position.x*2.1 + position.y*1.7 + uTime*3.4;
        #ifdef USE_INSTANCING
          ph += instanceMatrix[3].x*.3 + instanceMatrix[3].z*.2;
        #endif
        transformed += normal * (sin(ph)*.05 + sin(ph*2.3 + 1.)*.025)${standard ? '*.24' : ''};
      }`)
  s.fragmentShader = s.fragmentShader
    .replace('#include <common>', `#include <common>\nvarying vec2 vKit;${standard ? ' uniform vec3 uLamp;' : ''}`)
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${standard ? 'totalEmissiveRadiance += diffuseColor.rgb * step(3.5, vKit.x) * step(vKit.x, 5.5) * uLamp;\ntotalEmissiveRadiance += diffuseColor.rgb / (1. + dot(diffuseColor.rgb, vec3(.6))) * step(5.5, vKit.x) * step(vKit.x, 7.5) * uDial.x;' : PANES}${glass ? CLOCKLIGHT : ''}`)
  if (standard) {
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec3 uPaint; uniform vec3 uAccent; uniform vec2 uFinish; uniform vec2 uDial; varying vec3 vAt; varying mat3 vTurn;
        ${glass ? BEHIND_GLSL : ''}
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
          folds = -vec3(crease(vAt + vec3(E,0.,0.)) - h, crease(vAt + vec3(0.,E,0.)) - h, crease(vAt + vec3(0.,0.,E)) - h)*mix(3.4, 1.7, jean)*cloth;
          // Faded along the ridges, grubby in the creases, with the weave showing close by.
          diffuseColor.rgb *= mix(1., mix(.62 + .62*h, .84 + .26*h, jean)*(.88 + .24*tn(vAt.xy*70. + vAt.z*50.)), cloth);
          vec2 thread = vec2(vAt.y + vAt.z*.4, vAt.x + vAt.z)*5200.;
          // Only as long as a pixel is finer than a thread, or it shimmers.
          fine *= 1. - smoothstep(.5, 1.7, max(fwidth(thread.x), fwidth(thread.y)));
          float weave = sin(thread.x)*sin(thread.y);
          // Denim: steep twill with pale thread in it, washed out where it is stretched.
          if (jean > .5) {
            weave = sin((thread.x + thread.y*.55)*.9)*.7 + (tn(thread*vec2(.02, .16)) - .5)*1.6;
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.17,.215,.29), smoothstep(.55, 1.15, h)*.16);
            diffuseColor.rgb *= .84 + .32*tn(vAt.xy*160. + vAt.z*110.);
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
          float pebble = tn(u*430.) + tn(u.yx*610. + 4.)*.6;
          float line = 1. - abs(tn(u*vec2(46., 120.) + 3.)*2. - 1.);
          float rub = tn(u*14. + 8.);
          diffuseColor.rgb *= (.74 + .42*rub)*(1. - .30*smoothstep(.86, 1., line))*mix(1., .80 + .25*pebble, fine);
          relief += (pebble*.00016 - smoothstep(.80, 1., line)*.00035)*fine;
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
        // Road dust lies on whatever faces up, and thickest low down.
        float speck = tn(vAt.xz*38. + vAt.y*21.)*.6 + tn(vAt.zy*90. + 5.)*.4;
        float dust = smoothstep(.45, 1., speck)*(.05 + .12*smoothstep(-.1, .9, vUpN))*(1. - max(cloth, hide)*.6)*(1. - step(5.5, vKit.x))*WORN;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.24,.19,.14), dust);`)
      .replace('float speck =', `${glass ? MIRROR : ''}
        float speck =`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(mix(grain, uFinish.x, painted) + (speck - .5)*.16*(1. - .6*step(.8, shiny)) + dust*.9, .04, 1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix(mod(vKit.y, 2.), uFinish.y, painted)*(1. - dust);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize(normal + normalize(vTurn[0])*folds.x + normalize(vTurn[1])*folds.y + normalize(vTurn[2])*folds.z);
        if (relief != 0.) normal = emboss(normal, -vViewPosition, relief);`)
      // Lacquer over the paint only.
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= painted*(1. - dust*2.);')
  }
}

/** Metal, rubber, leather and paint in one material. Repainting only changes three uniforms. Only `worn` things have cloth folds and road dust. */
export function bikeMaterial(worn = true) {
  const coat = { uPaint: { value: new THREE.Color(1, 1, 1) }, uAccent: { value: new THREE.Color(1, 1, 1) }, uFinish: { value: new THREE.Vector2(0.3, 0.1) }, uLamp: { value: new THREE.Vector3() }, uDial: { value: new THREE.Vector2() } }
  const make = () => hazy(new THREE.MeshPhysicalMaterial({ vertexColors: true, side: THREE.DoubleSide, clearcoat: 1, clearcoatRoughness: 0.06 }), worn ? 'kit-std' : 'kit-shed', (s) => {
    Object.assign(s.uniforms, coat, behind)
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
    spray(p: Paint) {
      coat.uPaint.value.setHex(p.paint)
      coat.uAccent.value.setHex(p.accent)
      coat.uFinish.value.set(p.rough, p.metal)
    },
  }
}
/** Rows of the table that crowdMaterial reads, four numbers each: paint and headlamp; jacket and tail lamp; step, stride, hip height and how low the head hangs. */
export const CROWD_ROW = 3
/**
 * Every vehicle, animal and passer-by, in one material and one draw. Legs swing below the hip in the vertex shader:
 * a hip height above zero is a four-legged animal, below zero a person. Without a stride, the step waves an arm.
 */
export function crowdMaterial(table: THREE.DataTexture) {
  return hazy(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide }), 'crowd', (s) => {
    s.uniforms.uCrowd = { value: table }
    kitPatch(true)(s)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        uniform highp sampler2D uCrowd; varying vec3 vPaint; varying vec3 vAccent; varying vec2 vShine;`)
      .replace('vTurn = normalMatrix;', 'vTurn = normalMatrix*mat3(batchingMatrix);')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nint who = int(getIndirectIndex(gl_DrawID));')
      .replace(/transformed \+= normal \* \(sin\(ph\)[^;]*;/, `
        float up = max(0., position.y - 1.2);
        transformed.x += sin(uTime*8.5)*.3*up;
        transformed.y -= abs(sin(uTime*8.5))*.06*up;`)
      .replace('#include <project_vertex>', `
        vec4 c0 = texelFetch(uCrowd, ivec2(0, who), 0), c1 = texelFetch(uCrowd, ivec2(1, who), 0), c2 = texelFetch(uCrowd, ivec2(2, who), 0);
        vPaint = c0.rgb; vAccent = c1.rgb; vShine = vec2(c0.a, c1.a);
        float hip = abs(c2.z), stride = c2.y;
        if (stride > .001 && hip > 0.) {
          float below = max(0., hip*(c2.z > 0. ? 1.12 : 1.) - position.y);
          float leg = clamp(position.x*14., -1., 1.)*(c2.z > 0. ? sign(position.z) : 1.);
          float arm = c2.z < 0. ? smoothstep(.17, .20, abs(position.x))*smoothstep(.66, .72, position.y/hip) : 0.;
          if (arm > .5) { below = max(0., hip*1.62 - position.y)*.55; leg = -leg; }
          float swing = sin(c2.x)*leg;
          transformed.z += swing*below*stride;
          if (arm < .5) transformed.y += max(0., cos(c2.x)*leg)*below*stride*.32;
          else transformed.y += abs(swing)*below*stride*.2;
        }
        if (c2.w > .001 && c2.z > 0.) {
          // Head down in the grass: everything ahead of the shoulders turns about the base of the neck.
          vec2 neck = vec2(hip*.72, hip*1.45);
          float part = smoothstep(neck.x, neck.x + hip*.42, position.z)*step(hip*1.02, position.y);
          float a = part*c2.w*1.05;
          vec2 q = transformed.zy - neck;
          transformed.zy = neck + vec2(q.x*cos(a) + q.y*sin(a), q.y*cos(a) - q.x*sin(a));
        }
        #include <project_vertex>`)
    s.fragmentShader = `#define WORN 1.\n${s.fragmentShader}`
      .replace('uniform vec3 uPaint; uniform vec3 uAccent; uniform vec2 uFinish; uniform vec2 uDial;', 'varying vec3 vPaint; varying vec3 vAccent; varying vec2 vShine;\n#define uDial vec2(0.)\n#define uPaint vPaint\n#define uAccent vAccent\n#define uFinish vec2(.36, .04)\n')
      .replace(' uniform vec3 uLamp;', '')
      // Red glass is a tail lamp; anything else that glows is a headlamp.
      .replace('* uLamp;', '* (vColor.r > vColor.g*2.5 ? vShine.y : vShine.x);')
      .replace('\nmaterial.clearcoat *= painted*(1. - dust*2.);', '')
  })
}

/**
 * Buildings, walls and boulders. The UV says what each face is made of (SKINS in blender/helpers.py):
 * 1 stone, 2 plaster, 3-5 timber with its grain along x, y or z, 6 bark, 7 slate.
 */
export const propMaterial = () =>
  hazy(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 'kit', (s) => {
    kitPatch(false)(s)
    Object.assign(s.uniforms, surf, detail)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAt; varying vec3 vOut; varying mat3 vTurn;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vAt = position; vOut = normal; vTurn = mat3(viewMatrix*modelMatrix);
        #ifdef USE_INSTANCING
          float grown = length(instanceMatrix[0].xyz);
          // No two boulders wear the same piece of rock.
          vAt = position*grown + fract(instanceMatrix[3].xyz*.13)*7.;
          vTurn = vTurn*mat3(instanceMatrix)/grown;
        #endif`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vAt; varying vec3 vOut; varying mat3 vTurn; uniform float uDetail; vec3 grit = vec3(0.);
        ${SURF_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (vKit.x > 1.5 && vKit.x < 3.5) {
          // Sun-faded cotton, block-printed with lines of prayer.
          vec2 p = vec2(vAt.x + vAt.z*.2, vAt.y);
          float ink = step(.42, fract(p.y*17.))*step(.40, tn(vec2(p.x*46., floor(p.y*17.)*7.)))*smoothstep(.25, .45, abs(fract(p.x*1.7) - .5) + .28);
          float grey = dot(diffuseColor.rgb, vec3(.3, .5, .2));
          diffuseColor.rgb = mix(vec3(grey), diffuseColor.rgb, .74)*(.62 + .26*tn(p*7.));
          diffuseColor.rgb *= 1. - .42*ink;
        }
        float skin = floor(vKit.y*.5 + .25);
        if (skin > .5) {
          bool timber = skin > 2.5 && skin < 5.5;
          float l = skin < 1.5 ? ${layer('rock')} : skin < 2.5 ? ${layer('plaster')} : timber ? ${layer('wood')} : skin < 6.5 ? ${layer('bark')} : ${layer('rock')};
          float per = skin < 1.5 ? .42 : skin < 2.5 ? .5 : timber ? .8 : skin < 6.5 ? 1.4 : .9;
          vec3 avg = skin < 1.5 || skin > 6.5 ? ${mean('rock')} : skin < 2.5 ? ${mean('plaster')} : timber ? ${mean('wood')} : ${mean('bark')};
          vec3 w = abs(vOut); w *= w; w *= w; w *= w; w /= w.x + w.y + w.z;
          vec3 q = vAt*per, gx = dFdx(q), gy = dFdy(q), c = vec3(0.);
          for (int i = 0; i < 3; i++) {
            float k = i == 0 ? w.x : i == 1 ? w.y : w.z;
            if (k < .04) continue;
            // u and v run along the two axes this face spans; grain follows u.
            int a = i == 0 ? 2 : 0, b = i == 1 ? 2 : 1;
            if (timber && b == int(skin) - 3) { int t = a; a = b; b = t; }
            vec2 p = vec2(q[a], q[b]), dx = vec2(gx[a], gx[b]), dy = vec2(gy[a], gy[b]);
            c += surfC(p, l, dx, dy)*k;
            if (uDetail > .5) { vec3 n = surfN(p, l, dx, dy); grit[a] += n.x*k; grit[b] += n.y*k; }
          }
          vec3 how = clamp(c/avg, .15, 2.6);
          // Painted boards keep their colour; bare ones take on the wood's.
          diffuseColor.rgb *= mix(vec3(dot(how, vec3(.3333))), how, .6);
          // Dirt and damp climb up from the ground on walls.
          if (skin > 1.5 && skin < 2.5) diffuseColor.rgb *= .80 + .20*smoothstep(-.2, 1.2, vAt.y + tn(vAt.xz*1.5 + vAt.y)*.9);
        }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize(normal + vTurn*grit*.9);`)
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
        foam = mix(foam, foam*.6 + .10*rapid, far);
        // Snowmelt milky with ground rock: jade where it runs deep, stone showing through at the edge.
        vec3 glacial = mix(uShoal, uDeep, smoothstep(.1, 2.0, deep));
        diffuseColor.rgb = mix(glacial*(.72 + .55*f0), vec3(.70,.74,.73)*(.74 + .5*bub), foam*.92);
        diffuseColor.a = smoothstep(.02, .3, deep) * mix(.66, 1., max(foam, smoothstep(.15, 1.0, deep)));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.10, .85, max(foam, far*.45));')
      .replace('#include <normal_fragment_maps>', `
        vec2 dn = vec2(flow(rv + vec2(.30, 0.)) - f0, flow(rv + vec2(0., .8)) - f0);
        if (near > 0.) dn += vec2(froth(rv + vec2(.05, 0.)) - bub, froth(rv + vec2(0., .12)) - bub)*near*.5*(.35 + foam);
        dn *= 1. - far*.8;
        normal = normalize(normal - (viewMatrix * vec4(dn.x*2.2, 0., dn.y*1.6, 0.)).xyz);`)
  })
}
