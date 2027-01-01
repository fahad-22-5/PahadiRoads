import * as THREE from 'three'
import { noise2 } from '../world/noise.ts'
import { hazy } from './atmosphere.ts'
import { detail } from './ground.ts'
import { SURF_GLSL, layer, mean, surf } from './surfaces.ts'

/** A box of so many metres, cut fine enough to be worn round, with `wear` moving each point in or out. */
function worn(w: number, h: number, l: number, nx: number, ny: number, nz: number, round: number, wear: (x: number, y: number, z: number) => number) {
  const g = new THREE.BoxGeometry(w, h, l, nx, ny, nz)
  const p = g.attributes.position as THREE.BufferAttribute
  const n = g.attributes.normal as THREE.BufferAttribute
  const v = new THREE.Vector3()
  const c = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    // Pull the corners in to a rounded edge, and turn the normal with them.
    c.set(THREE.MathUtils.clamp(v.x, round - w / 2, w / 2 - round), THREE.MathUtils.clamp(v.y, round - h / 2, h / 2 - round), THREE.MathUtils.clamp(v.z, round - l / 2, l / 2 - round))
    v.sub(c)
    const long = v.length()
    if (long > round) v.multiplyScalar(round / long)
    const out = v.clone().normalize()
    v.add(c).addScaledVector(out, wear(v.x, v.y, v.z))
    p.setXYZ(i, v.x, v.y, v.z)
    n.setXYZ(i, out.x, out.y, out.z)
  }
  g.deleteAttribute('uv')
  return g
}

/** Concrete kerb block, knocked about by lorries. Its origin is at road level, as in the Blender kit. */
export function parapetGeometry(small = false) {
  const [a, b, c] = small ? [1, 3, 4] : [3, 6, 10]
  const g = worn(0.36, 0.86, 1.56, a, b, c, 0.045, (x, y, z) => {
    const corner = Math.max(0, Math.abs(z) - 0.6) * 5 * Math.max(0, y - 0.2) * 3
    return noise2(z * 3 + x * 5, y * 4, 5) * 0.012 - Math.max(0, noise2(z * 6 + x * 9, y * 7, 9)) * (0.03 + 0.10 * corner)
  })
  g.translate(0, 0.17, 0)
  return g
}

/** Four metres of dry-stone revetment, leaning back a little, with an uneven top course. */
export function wallGeometry(small = false) {
  const [a, b, c] = small ? [12, 5, 1] : [26, 10, 2]
  const g = worn(4.06, 2.3, 0.6, a, b, c, 0.05, (x, y, z) => noise2(x * 2.6, y * 3.4 + z, 31) * 0.05 + (y > 1 ? noise2(x * 1.7, 3, 33) * 0.16 : 0))
  g.translate(0, -0.65, 0)
  return g
}

/** `wall` is dry stone; otherwise whitewashed concrete with painted bands. */
export const masonryMaterial = (wall: boolean) =>
  hazy(new THREE.MeshLambertMaterial(), wall ? 'drystone' : 'kerb', (s) => {
    Object.assign(s.uniforms, surf, detail)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAt; varying vec3 vOut; varying mat3 vTurn; varying float vLot;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vAt = position; vOut = normal; vTurn = mat3(viewMatrix*modelMatrix*instanceMatrix);
        vLot = fract(instanceMatrix[3].x*.137 + instanceMatrix[3].z*.291)*31.;`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vAt; varying vec3 vOut; varying mat3 vTurn; varying float vLot; uniform float uDetail; vec3 grit = vec3(0.);
        ${SURF_GLSL}
        // One picture laid on whichever way this side faces.
        void lay(float l, float per, float on, inout vec3 c, inout vec3 n){
          vec3 a = abs(vOut);
          int k = a.x > a.y && a.x > a.z ? 0 : a.y > a.z ? 1 : 2, u = k == 0 ? 2 : 0, v = k == 1 ? 2 : 1;
          vec3 q = vAt*per, gx = dFdx(q), gy = dFdy(q);
          vec2 p = vec2(q[u], q[v]) + vec2(floor(vLot*7.)*.13, 0.), dx = vec2(gx[u], gx[v]), dy = vec2(gy[u], gy[v]);
          c = mix(c, surfC(p, l, dx, dy), on);
          vec3 t = surfN(p, l, dx, dy); vec3 m = vec3(0.); m[u] = t.x; m[v] = t.y;
          grit = mix(grit, m, on); n = mix(n, vec3(t.z), on);
        }`)
      .replace('#include <color_fragment>', `
        vec3 c = vec3(0.), high = vec3(.5);
        vec2 on = vec2(vAt.x + vAt.z + vLot, vAt.y);
        ${wall ? `
        lay(${layer('stone')}, .5, 1., c, high);
        // The scan is of red sandstone. Kasol builds with grey gneiss.
        c = mix(vec3(dot(c, vec3(.35, .5, .15))), c, .28)*vec3(1.75, 1.72, 1.66);
        c *= .84 + .32*tn(on*.7);
        // Earth washes down through it from above, and moss follows the damp.
        c = mix(c, vec3(.105, .085, .062), .55*smoothstep(.45, .8, tn(vec2(on.x*1.3, on.y*.35)))*smoothstep(.75, .3, high.x));
        c = mix(c, c*vec3(.62, .82, .38), .4*smoothstep(.55, .8, tn(on*1.1 + 9.)));` : `
        lay(${layer('pale')}, .55, 1., c, high);
        c = c/${mean('pale')}*vec3(.205, .195, .178);
        vec3 rough = grit;
        // Limewash: patchy, streaked by rain, gone from every edge and corner that gets knocked.
        float edge = max(max(smoothstep(.62, .78, abs(vAt.z)), smoothstep(.42, .60, vAt.y)), smoothstep(.10, .18, abs(vAt.x))*step(.35, vAt.y));
        float chip = tn(on*3.)*.10 + tn(on*17.)*.20 + tn(on*47.)*.26 + high.x*.30 + edge*.27 + (fract(vLot*3.7) - .5)*.10;
        float coat = 1. - smoothstep(.62, .70, chip);
        float streak = tn(vec2(on.x*9., on.y*.9));
        vec3 lime = vec3(.43, .415, .375)*(.62 + .26*tn(on*2.) + .24*streak);
        // Three black bands, slapped on by hand.
        float band = 1. - smoothstep(.085, .105, abs(fract((vAt.z + .21)/.42) - .5)*.42 + (tn(on*7.) - .5)*.03);
        band *= step(abs(vAt.z), .62)*step(-.05, vAt.y + (tn(on*6. + 4.) - .5)*.05);
        lime = mix(lime, vec3(.035, .034, .036)*(.8 + .6*streak), band*(1. - smoothstep(.50, .60, chip + .05)));
        c = mix(c, lime, coat);
        grit = rough*mix(1., .35, coat);
        // Splashed mud, exhaust soot and algae climb from the ground.
        float up = vAt.y + (tn(on*3.) - .5)*.30;
        c = mix(c, vec3(.175, .145, .108), .78*smoothstep(.16, -.16, up));
        c *= .60 + .40*smoothstep(-.1, .42, up);
        c = mix(c, c*vec3(.55, .66, .40), .55*smoothstep(.58, .78, tn(on*1.6 + 3.))*smoothstep(.55, .1, vAt.y));`}
        diffuseColor = vec4(c, 1.);
        #include <color_fragment>`)
      .replace('#include <normal_fragment_maps>', `
        if (uDetail > .5) normal = normalize(normal + vTurn*grit*1.1);`)
  }, 'ground')
