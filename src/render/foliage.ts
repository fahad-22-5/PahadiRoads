import * as THREE from 'three'
import { NOISE_GLSL, hazy } from './atmosphere.ts'
import { SURF_GLSL, layer, surf } from './surfaces.ts'

type Shader = { vertexShader: string; fragmentShader: string; uniforms: Record<string, THREE.IUniform> }

const WIND = /* glsl */ `
  #ifdef USE_INSTANCING
    vec2 at = instanceMatrix[3].xz + uOrigin;
    float gust = sin(uTime*.9 + at.x*.021 + at.y*.034) + .5*sin(uTime*2.3 + at.x*.13 + at.y*.09);
    transformed.xz += vec2(.8, .6) * gust * uWind * position.y*position.y * .0011;
  #endif`

/** Thin cut-outs vanish as they shrink unless their edge is relaxed with each smaller mip. */
const CUT = /* glsl */ `
float cutout(float a, vec2 uv, float size){
  vec2 dx = dFdx(uv)*size, dy = dFdy(uv)*size;
  float lod = max(0., .5*log2(max(dot(dx, dx), dot(dy, dy))));
  return clamp(a*(1. + lod*.30), 0., 1.);
}`

/**
 * A spray seen from across the road is a blur of needles and gaps, which a cut-out can only show as a solid paddle.
 * So as the picture shrinks its needles are drawn in again, one pixel wide, and stay with the spray.
 */
const NEEDLED = /* glsl */ `
vec4 needled(vec4 c, vec2 uv){
  vec2 dx = dFdx(uv)*2048., dy = dFdy(uv)*2048.;
  float lod = max(0., .5*log2(max(dot(dx, dx), dot(dy, dy))));
  float size = 2048./exp2(floor(lod) + 1.);
  float n = tn(uv*vec2(.6, 1.)*size)*.6 + tn(uv*vec2(.31, .5)*size + 7.)*.4, on = smoothstep(.8, 2.6, lod);
  c.a = clamp(c.a*(1. + lod*.16) + (n - .56)*1.1*on, 0., 1.);
  c.rgb *= mix(1., .42 + 1.16*n, on);
  return c;
}`

/** Leaves let light through: they glow against the sun and never go quite dark on the far side. */
const lit = (through: number, tint = '1.15, 1.12, .7') => THREE.ShaderChunk.lights_lambert_pars_fragment.replace(
  /float dotNL[\s\S]*?BRDF_Lambert\( material\.diffuseColor \);/,
  `float facing = dot(geometryNormal, directLight.direction);
  float dotNL = saturate(facing*.80 + .20);
  float glow = pow(saturate(dot(-geometryViewDir, directLight.direction)), 4.)*${through.toFixed(2)} + ${(through * 0.16).toFixed(3)};
  reflectedLight.directDiffuse += directLight.color * (dotNL * BRDF_Lambert(material.diffuseColor) + glow * BRDF_Lambert(material.diffuseColor * vec3(${tint})));`)

/** Both sides of a leaf share the normal that Blender gave it. */
const ONE_SIDED = 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;'

const cutouts = (mat: THREE.MeshLambertMaterial) => {
  mat.side = THREE.DoubleSide
  mat.alphaTest = 0.42
  mat.alphaToCoverage = true
  // Alpha only decides coverage. If it reached the picture, the colour effects would fade out along every leaf edge.
  mat.blending = THREE.CustomBlending
  mat.blendSrc = THREE.OneFactor
  mat.blendDst = THREE.ZeroFactor
  mat.blendSrcAlpha = THREE.ZeroFactor
  mat.blendDstAlpha = THREE.OneFactor
  return mat
}

/** Trees and shrubs: boughs from foliage.webp, or foliage2.webp for the `southern` ones, bark from the surface stack. */
export const leafMaterial = (southern = false) =>
  hazy(cutouts(new THREE.MeshLambertMaterial({ vertexColors: true })), southern ? 'leaf-south' : 'leaf', (s) => {
    Object.assign(s.uniforms, surf, handover)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime; uniform float uWind; uniform vec2 uOrigin; varying vec2 vLeaf; varying vec2 vHand; attribute vec2 skin;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvLeaf = uv;${WIND}
        vHand = vec2(9., 0.);
        #ifdef USE_INSTANCING
          vHand = vec2(skin.y, distance(cameraPosition.xz, (modelMatrix*instanceMatrix[3]).xz));
        #endif`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vLeaf; varying vec2 vHand; uniform sampler2D ${southern ? 'uLeaf2' : 'uLeaf'};${SURF_GLSL}${CUT}${FADE}`)
      .replace('#include <color_fragment>', `
        // Shrubs carry 9 here: they have only one level.
        if (vHand.x < 5.) handOver(vHand.x, vHand.y);
        vec2 gx = dFdx(vLeaf), gy = dFdy(vLeaf);
        if (vLeaf.x > 1.5) {
          const vec2 span = vec2(1., -20.);
          diffuseColor = vec4(surfC(vec2(vLeaf.x, 1. - vLeaf.y)*vec2(1., 20.), ${layer('bark')}, gx*span, gy*span), 1.);
        } else {
          diffuseColor = textureGrad(${southern ? 'uLeaf2' : 'uLeaf'}, vLeaf, gx, gy);
          diffuseColor.a = cutout(diffuseColor.a, vLeaf, 2048.);${southern ? '\n          diffuseColor.rgb *= vec3(.80, .78, .74);' : `
          // Shrubs share the sheet; theirs is a duller, older green than the birches'.
          if (vLeaf.y < .25 && vLeaf.x < .5) diffuseColor.rgb *= vec3(1.42, 1.14, .84);
          if (vLeaf.y > .25 && vLeaf.y < .5) diffuseColor.rgb *= vLeaf.x > .5 ? vec3(.60, .58, .62) : vec3(.66, .74, .72);`}
        }
        #include <color_fragment>`)
      .replace('#include <normal_fragment_begin>', ONE_SIDED)
      .replace('#include <lights_lambert_pars_fragment>', lit(0.4))
  }, 'leaf')

/** How far out one level of detail hands over to the next: nearest to middle, middle to photograph. */
export const handover = { uHand: { value: new THREE.Vector2(60, 186) } }
/**
 * A tuft at a time, one level drops out exactly where the next one's boughs appear, so nothing pops and no dots show.
 * `level` is 0, 1 or 2.
 */
const FADE = /* glsl */ `
uniform vec2 uHand;
float speck(){
  vec2 at = vHazeP.xz + uOrigin;
  return smoothstep(.12, .88, tn(at*1.6 + vHazeP.y*1.1)*.65 + tn(at*4.3 - vHazeP.y*3.7)*.35);
}
void handOver(float level, float d){
  float a = smoothstep(uHand.x*.80, uHand.x*.97, d), b = smoothstep(uHand.y*.86, uHand.y*.98, d), k = speck()*.98 + .01;
  if (level < .5 ? k < a : level < 1.5 ? (k >= a || k < b) : k >= b) discard;
}`

/** The scans are of European trees. Himalayan cedar and blue pine are greyer and bluer. */
const NEEDLES = /* glsl */ `
vec3 needles(vec3 c, bool pine){
  float g = dot(c, vec3(.2126, .7152, .0722));
  return pine ? mix(vec3(g), c, .35)*vec3(.80, 1.08, .84) : mix(vec3(g), c, .72)*vec3(.86, 1.04, 1.04);
}`

/** An island oak and a park tree, brought to the deep wet greens of the eastern hills and the greyer one of eucalyptus. */
const LEAVES = /* glsl */ `
vec3 leaves(vec3 c, float which){
  float g = dot(c, vec3(.2126, .7152, .0722));
  vec3 tint = which < .5 ? vec3(.62, .94, .52) : vec3(.72, .92, .74);
  return mix(vec3(g), c, .80)*tint;
}`

/** Scanned trees: every spray is a photograph of a real one. How open to the sky it is comes with the mesh. */
export const boughMaterial = (leafy = false) =>
  hazy(cutouts(new THREE.MeshLambertMaterial({ vertexColors: true })), leafy ? 'bough-leafy' : 'bough', (s) => {
    const sheet = leafy ? 'uBough2C' : 'uBoughC'
    Object.assign(s.uniforms, surf, handover)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 skin; uniform float uTime; uniform float uWind; uniform vec2 uOrigin; varying vec3 vLeaf; varying vec2 vHand;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vLeaf = vec3(uv, skin.x);${WIND}
        vHand = vec2(skin.y, distance(cameraPosition.xz, (modelMatrix*instanceMatrix[3]).xz));`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vLeaf; varying vec2 vHand;
        uniform highp sampler2DArray ${sheet};${SURF_GLSL}${NEEDLED}${FADE}${leafy ? LEAVES : NEEDLES}`)
      .replace('#include <color_fragment>', `
        handOver(vHand.x, vHand.y);
        vec2 gx = dFdx(vLeaf.xy), gy = dFdy(vLeaf.xy);
        bool trunk = vLeaf.x > 1.5;
        if (trunk) {
          const vec2 span = vec2(1., 10.);
          diffuseColor = vec4(surfC(vLeaf.xy*span, ${layer('bark')}, gx*span, gy*span)*1.1, 1.);
        } else {
          diffuseColor = needled(textureGrad(${sheet}, vLeaf, gx, gy), vLeaf.xy);
          diffuseColor.rgb = ${leafy ? 'leaves(diffuseColor.rgb, vLeaf.z)' : 'needles(diffuseColor.rgb, vLeaf.z > .5)'};
        }
        #include <color_fragment>`)
      .replace('#include <normal_fragment_begin>', `
        // The whole crown catches the light as one rounded thing, with each spray tipped a little its own way.
        vec3 normal = normalize(vNormal);
        if (!trunk) normal = normalize(normal + mat3(viewMatrix)*(diffuseColor.g - .06)*vec3(0., 4., 0.));
        vec3 nonPerturbedNormal = normal;`)
      .replace('#include <lights_lambert_pars_fragment>', lit(0.42, '1.0, 1.06, .78'))
  }, 'leaf')

/** Their cut-outs in the shadow map. */
export function boughShadow(leafy = false) {
  const sheet = leafy ? 'uBough2C' : 'uBoughC'
  const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide, alphaTest: 0.42 })
  m.onBeforeCompile = (s: Shader) => {
    Object.assign(s.uniforms, surf)
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 skin; varying vec3 vLeaf;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLeaf = vec3(uv, skin.x);')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vLeaf; uniform highp sampler2DArray ${sheet};`)
      .replace('#include <map_fragment>', `float cut = texture(${sheet}, vLeaf).a; diffuseColor.a = vLeaf.x > 1.5 ? 1. : cut;`)
  }
  m.customProgramCacheKey = () => `bough-shadow-${sheet}`
  return m
}

/** The same cut-outs in the shadow map. */
export function leafShadow(southern = false) {
  const sheet = southern ? 'uLeaf2' : 'uLeaf'
  const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide, alphaTest: 0.42 })
  m.onBeforeCompile = (s: Shader) => {
    Object.assign(s.uniforms, surf)
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vLeaf;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLeaf = uv;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vLeaf; uniform sampler2D ${sheet};`)
      .replace('#include <map_fragment>', `float cut = texture2D(${sheet}, vLeaf).a; diffuseColor.a = vLeaf.x > 1.5 ? 1. : cut;`)
  }
  m.customProgramCacheKey = () => `leaf-shadow-${sheet}`
  return m
}

/** Far trees: one card each, showing whichever of eight photographs matches the side in view. */
export const farTreeMaterial = (sheet: 'north' | 'south' | 'scan' | 'leafy' = 'north') => {
  const [pic, nor] = { north: ['uTree', 'uTreeN'], south: ['uTree2', 'uTree2N'], scan: ['uFarC', 'uFarN'], leafy: ['uFar2C', 'uFar2N'] }[sheet]
  const tint = { north: 'vLeaf.y > .75 ? vec3(.62, .70, .70) : vLeaf.y < .5 ? vec3(1.24, 1.02, .78) : vec3(.90)', south: 'vec3(.92, .90, .82)', scan: 'vec3(1.)', leafy: 'vec3(1.)' }[sheet]
  return hazy(cutouts(new THREE.MeshLambertMaterial({ vertexColors: true })), `far-tree-${sheet}`, (s) => {
    Object.assign(s.uniforms, surf, handover)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vLeaf; varying vec3 vAx; varying vec3 vAz; varying float vHand; varying float vUp;')
      .replace('#include <begin_vertex>', `
        vUp = position.y;
        mat3 turn = mat3(instanceMatrix);
        float wide = length(turn[0]), high = length(turn[1]);
        vec3 ax = turn[0]/wide, az = turn[2]/wide;
        vec3 look = cameraPosition - (modelMatrix*instanceMatrix[3]).xyz;
        vHand = length(look.xz);
        vec2 to = normalize(vec2(dot(look, ax), dot(look, az)));
        float side = floor(atan(to.x, to.y)/6.2831853*8. + .5);
        float a = side*.78539816;
        // Face the camera squarely; the picture is from the nearest eighth of a turn.
        vec3 transformed = vec3(to.y*position.x, position.y, -to.x*position.x);
        vLeaf = vec2(uv.x + mod(side, 8.)*.125, uv.y);
        vAx = mat3(modelMatrix)*ax; vAz = mat3(modelMatrix)*az;`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vLeaf; varying vec3 vAx; varying vec3 vAz; varying float vHand; varying float vUp; uniform sampler2D ${pic}; uniform sampler2D ${nor};${CUT}${FADE}${NEEDLES}${LEAVES}`)
      .replace('#include <color_fragment>', `
        handOver(2., vHand);
        diffuseColor = texture2D(${pic}, vLeaf);
        diffuseColor.a = cutout(diffuseColor.a, vLeaf, 2048.);
        ${sheet === 'scan' ? `diffuseColor.rgb = needles(diffuseColor.rgb, vLeaf.y < .5);
        // Low boughs in a forest stand in the shade of the next tree.
        diffuseColor.rgb *= mix(.30, .86, smoothstep(1., 11., vUp));` : sheet === 'leafy' ? `diffuseColor.rgb = leaves(diffuseColor.rgb, vLeaf.y > .75 ? 0. : 1.);
        diffuseColor.rgb *= mix(.42, .92, smoothstep(1., 9., vUp));` : `diffuseColor.rgb *= ${tint};`}
        #include <color_fragment>`)
      .replace('#include <normal_fragment_begin>', `
        vec3 stored = texture2D(${nor}, vLeaf).xyz*2. - 1.;
        vec3 normal = normalize(mat3(viewMatrix)*(vAx*stored.x + vec3(0., stored.y, 0.) + vAz*stored.z)); vec3 nonPerturbedNormal = normal;`)
      .replace('#include <lights_lambert_pars_fragment>', lit(0.4))
  }, 'leaf')
}

/** Grass, ferns and flowers beside the road. Each plant picks its own picture. */
export const vergeMaterial = (reach: { value: number }) =>
  hazy(cutouts(new THREE.MeshLambertMaterial({ vertexColors: true })), 'verge', (s) => {
    Object.assign(s.uniforms, surf, { uReach: reach })
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 spot; attribute vec4 kind; uniform float uTime; uniform float uWind; uniform vec2 uOrigin; uniform float uReach;
        varying vec2 vLeaf; varying vec2 vDry; flat varying float vSheet; flat varying float vPetal;
        ${NOISE_GLSL}`)
      .replace('#include <begin_vertex>', `
        // spot: x, y, z, size. kind: turn, picture, dryness, rank. Low ranks are the last to fade with distance.
        float gone = uReach*(1. - kind.w*.6);
        float size = spot.w*smoothstep(gone, gone*.72, distance(cameraPosition.xz, (modelMatrix*vec4(spot.xyz, 1.)).xz));
        float cs = cos(kind.x), sn = sin(kind.x);
        vec3 transformed = vec3(position.x*cs + position.z*sn, position.y, position.z*cs - position.x*sn)*size;
        vec2 at = spot.xz + (modelMatrix*vec4(0., 0., 0., 1.)).xz + uOrigin;
        float gust = sin(uTime*1.3 + at.x*.11 + at.y*.07) + .5*sin(uTime*3.1 + at.x*.7 + at.y*.45) + .25*sin(uTime*5.3 + at.x*2.1);
        transformed.xz += vec2(.8, .6)*gust*(.03 + uWind*.14)*position.y*position.y*size;
        transformed += spot.xyz;
        vSheet = step(15.5, kind.y);
        float cell = kind.y - vSheet*16.;
        vLeaf = vec2((mod(cell, 4.) + uv.x)*.25, (floor(cell*.25) + uv.y)*.25);
        vDry = vec2(kind.z, position.y);
        // Flowers of one colour grow together.
        vPetal = abs(kind.y - 12.) < .5 ? tn(at*.0625)*.8 + tn(at*.5 + 9.)*.2 : -1.;`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vLeaf; varying vec2 vDry; flat varying float vSheet; flat varying float vPetal; uniform sampler2D uVerge; uniform sampler2D uVerge2; uniform vec3 uGrow;${CUT}`)
      .replace('#include <color_fragment>', `
        vec2 gx = dFdx(vLeaf), gy = dFdy(vLeaf);
        if (vSheet > .5) {
          diffuseColor = textureGrad(uVerge2, vLeaf, gx, gy);
          // Garden plants are paler than what grows by itself under a hill's trees; desert scrub is as pale as this.
          float pale = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722))*(1. - uGrow.y)*step(max(diffuseColor.r, diffuseColor.b), diffuseColor.g*1.25);
          diffuseColor.rgb *= pow(min(1., .075/max(pale, .075)), .75);
        } else diffuseColor = textureGrad(uVerge, vLeaf, gx, gy);
        diffuseColor.a = cutout(diffuseColor.a, vLeaf, 2048.);
        #include <color_fragment>
        // Scanned plants, at the brightness they were measured at, yellowing where the ground is parched.
        { float g = dot(diffuseColor.rgb, vec3(.3, .6, .1)); diffuseColor.rgb = mix(diffuseColor.rgb, g*vec3(1.35, 1.0, .52), vDry.x*.6)*1.25;
          if (vPetal >= 0.) {
            // Buttercups, asters, primulas and anemones, all from one scanned flower.
            float petal = smoothstep(.0, .06, max(diffuseColor.r, diffuseColor.b) - diffuseColor.g*1.04);
            vec3 hue = vPetal < .38 ? vec3(1.0, .72, .06) : vPetal < .50 ? vec3(.50, .30, .92) : vPetal < .62 ? vec3(.95, .32, .56) : vec3(.96, .95, .90);
            diffuseColor.rgb = mix(diffuseColor.rgb*vec3(.8, 1.05, .7), hue*(.35 + 1.1*g), petal);
          } }`)
      .replace('#include <normal_fragment_begin>', ONE_SIDED)
      .replace('#include <lights_lambert_pars_fragment>', lit(0.5))
  }, 'leaf')

/** Tea bushes, plucked flat across the top. Those at the edge of `reach` shrink into the striped hillside. */
export const teaMaterial = (reach: { value: number }) =>
  hazy(cutouts(new THREE.MeshLambertMaterial({ vertexColors: true })), 'tea-leaf', (s) => {
    Object.assign(s.uniforms, surf, { uReach: reach })
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 spot; attribute vec2 kind; uniform float uReach; varying vec2 vLeaf; varying float vHue;')
      .replace('#include <beginnormal_vertex>', `
        float cs = cos(kind.x), sn = sin(kind.x);
        mat3 turned = mat3(cs, 0., -sn, 0., 1., 0., sn, 0., cs);
        vec3 objectNormal = turned*normal;`)
      .replace('#include <begin_vertex>', `
        float size = spot.w*smoothstep(uReach, uReach*.8, distance(cameraPosition.xz, (modelMatrix*vec4(spot.xyz, 1.)).xz));
        vec3 transformed = turned*position*size + spot.xyz;
        vLeaf = uv; vHue = kind.y;`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vLeaf; varying float vHue; uniform highp sampler2DArray uBough2C;${CUT}${LEAVES}`)
      .replace('#include <color_fragment>', `
        vec2 gx = dFdx(vLeaf), gy = dFdy(vLeaf);
        diffuseColor = vec4(vec3(.026, .042, .012)*(.6 + .8*tn(vHazeP.xz*9. + vHazeP.y*7.)), 1.);
        if (vLeaf.x < 1.) {
          diffuseColor = textureGrad(uBough2C, vec3(vLeaf, 0.), gx, gy);
          diffuseColor.a = cutout(diffuseColor.a, vLeaf, 2048.);
          diffuseColor.rgb = leaves(diffuseColor.rgb, 0.)*1.5;
        }
        // Two leaves and a bud: the shoots worth plucking are paler than the old leaf under them.
        diffuseColor.rgb *= vColor.r*mix(vec3(1.), vec3(1.55, 1.42, .95), vColor.b*(.35 + .65*vHue));`)
      .replace('#include <normal_fragment_begin>', ONE_SIDED)
      .replace('#include <lights_lambert_pars_fragment>', lit(0.3))
  }, 'leaf')
