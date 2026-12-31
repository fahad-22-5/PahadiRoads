import * as THREE from 'three'
import { hazy } from './atmosphere.ts'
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

/** Leaves let light through: they glow against the sun and never go quite dark on the far side. */
const lit = (through: number) => THREE.ShaderChunk.lights_lambert_pars_fragment.replace(
  /float dotNL[\s\S]*?BRDF_Lambert\( material\.diffuseColor \);/,
  `float facing = dot(geometryNormal, directLight.direction);
  float dotNL = saturate(facing*.80 + .20);
  float glow = pow(saturate(dot(-geometryViewDir, directLight.direction)), 4.)*${through.toFixed(2)} + ${(through * 0.16).toFixed(3)};
  reflectedLight.directDiffuse += directLight.color * (dotNL * BRDF_Lambert(material.diffuseColor) + glow * BRDF_Lambert(material.diffuseColor * vec3(1.15, 1.12, .7)));`)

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
    Object.assign(s.uniforms, surf)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime; uniform float uWind; uniform vec2 uOrigin; varying vec2 vLeaf;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvLeaf = uv;${WIND}`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vLeaf; uniform sampler2D ${southern ? 'uLeaf2' : 'uLeaf'};${SURF_GLSL}${CUT}`)
      .replace('#include <color_fragment>', `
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
export const farTreeMaterial = (southern = false) =>
  hazy(cutouts(new THREE.MeshLambertMaterial({ vertexColors: true })), southern ? 'far-tree-south' : 'far-tree', (s) => {
    Object.assign(s.uniforms, surf)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vLeaf; varying vec3 vAx; varying vec3 vAz;')
      .replace('#include <begin_vertex>', `
        mat3 turn = mat3(instanceMatrix);
        float wide = length(turn[0]), high = length(turn[1]);
        vec3 ax = turn[0]/wide, az = turn[2]/wide;
        vec3 look = cameraPosition - (modelMatrix*instanceMatrix[3]).xyz;
        vec2 to = normalize(vec2(dot(look, ax), dot(look, az)));
        float side = floor(atan(to.x, to.y)/6.2831853*8. + .5);
        float a = side*.78539816;
        // Face the camera squarely; the picture is from the nearest eighth of a turn.
        vec3 transformed = vec3(to.y*position.x, position.y, -to.x*position.x);
        vLeaf = vec2(uv.x + mod(side, 8.)*.125, uv.y);
        vAx = mat3(modelMatrix)*ax; vAz = mat3(modelMatrix)*az;`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vLeaf; varying vec3 vAx; varying vec3 vAz; uniform sampler2D ${southern ? 'uTree2' : 'uTree'}; uniform sampler2D ${southern ? 'uTree2N' : 'uTreeN'};${CUT}`)
      .replace('#include <color_fragment>', `
        diffuseColor = texture2D(${southern ? 'uTree2' : 'uTree'}, vLeaf);
        diffuseColor.a = cutout(diffuseColor.a, vLeaf, 2048.);
        diffuseColor.rgb *= ${southern ? 'vec3(.92, .90, .82)' : 'vLeaf.y > .75 ? vec3(.62, .70, .70) : vLeaf.y < .5 ? vec3(1.24, 1.02, .78) : vec3(.90)'};
        #include <color_fragment>`)
      .replace('#include <normal_fragment_begin>', `
        vec3 stored = texture2D(${southern ? 'uTree2N' : 'uTreeN'}, vLeaf).xyz*2. - 1.;
        vec3 normal = normalize(mat3(viewMatrix)*(vAx*stored.x + vec3(0., stored.y, 0.) + vAz*stored.z)); vec3 nonPerturbedNormal = normal;`)
      .replace('#include <lights_lambert_pars_fragment>', lit(0.4))
  }, 'leaf')

/** Grass, ferns and flowers beside the road. Each plant picks its own picture. */
export const vergeMaterial = (reach: { value: number }) =>
  hazy(cutouts(new THREE.MeshLambertMaterial({ vertexColors: true })), 'verge', (s) => {
    Object.assign(s.uniforms, surf, { uReach: reach })
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 spot; attribute vec4 kind; uniform float uTime; uniform float uWind; uniform vec2 uOrigin; uniform float uReach;
        varying vec2 vLeaf; varying vec2 vDry; flat varying float vSheet;`)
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
        vDry = vec2(kind.z, position.y);`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vLeaf; varying vec2 vDry; flat varying float vSheet; uniform sampler2D uLeaf; uniform sampler2D uLeaf2;${CUT}`)
      .replace('#include <color_fragment>', `
        vec2 gx = dFdx(vLeaf), gy = dFdy(vLeaf);
        if (vSheet > .5) diffuseColor = textureGrad(uLeaf2, vLeaf, gx, gy); else diffuseColor = textureGrad(uLeaf, vLeaf, gx, gy);
        diffuseColor.a = cutout(diffuseColor.a, vLeaf, 2048.);
        #include <color_fragment>
        diffuseColor.rgb *= mix(vec3(.62, .66, .60), vec3(.74, .63, .49), vDry.x);`)
      .replace('#include <normal_fragment_begin>', ONE_SIDED)
      .replace('#include <lights_lambert_pars_fragment>', lit(0.5))
  }, 'leaf')

/** Tea bushes, plucked flat across the top. Those at the edge of `reach` shrink into the striped hillside. */
export const teaMaterial = (reach: { value: number }) =>
  hazy(cutouts(new THREE.MeshLambertMaterial({ vertexColors: true })), 'tea', (s) => {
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
      .replace('#include <common>', `#include <common>\nvarying vec2 vLeaf; varying float vHue; uniform sampler2D uLeaf2;${CUT}`)
      .replace('#include <color_fragment>', `
        vec2 gx = dFdx(vLeaf), gy = dFdy(vLeaf);
        if (vLeaf.y > .75) {
          // The picture of the plucking table is solid leaf, so it can be laid several times over for smaller leaves.
          vec2 q = fract((vLeaf - vec2(.5, .75))*4.*2.4)*.24 + .005;
          diffuseColor = vec4(textureGrad(uLeaf2, vec2(.5, .75) + q, gx*2.4, gy*2.4).rgb, 1.);
        } else {
          diffuseColor = textureGrad(uLeaf2, vLeaf, gx, gy);
          diffuseColor.a = cutout(diffuseColor.a, vLeaf, 2048.);
        }
        #include <color_fragment>
        diffuseColor.rgb *= mix(vec3(.44, .58, .44), vec3(.66, .72, .46), vHue);`)
      .replace('#include <normal_fragment_begin>', ONE_SIDED)
      .replace('#include <lights_lambert_pars_fragment>', lit(0.3))
  }, 'leaf')
