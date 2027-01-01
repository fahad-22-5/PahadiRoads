import * as THREE from 'three'
import { hazy } from './atmosphere.ts'
import { detail } from './ground.ts'
import { SPAN, SURF_GLSL, layer, mean, surf } from './surfaces.ts'

/** Scanned rocks, in the order of their pictures (blender/scan_rocks.py). */
export const ROCKS = ['crag', 'ledge', 'slab', 'block', 'mossy'] as const
export type Rock = (typeof ROCKS)[number]

/** Tells the shader which picture belongs to this rock. */
export function skinned(g: THREE.BufferGeometry, rock: Rock): THREE.BufferGeometry {
  if (!g.attributes.skin) g.setAttribute('skin', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(ROCKS.indexOf(rock)), 1))
  return g
}

const per = (n: number) => (1 / n).toFixed(5)

/** Photographed rock. Earth and needles lie on its ledges, and its foot sinks into the dust of the verge. */
export const rockMaterial = () =>
  hazy(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), 'rocks', (s) => {
    Object.assign(s.uniforms, surf, detail)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float skin; varying vec3 vRock; varying float vFoot; varying float vTone;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vRock = vec3(uv, skin); vFoot = 9.; vTone = 1.;
        #ifdef USE_INSTANCING
          vFoot = position.y*length(instanceMatrix[1].xyz);
          vTone = .86 + .30*fract(instanceMatrix[3].x*.37 + instanceMatrix[3].z*.53);
        #endif`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vRock; varying float vFoot; varying float vTone; uniform float uDetail; uniform float uMoss; uniform vec3 uGrow; uniform vec3 uStone; uniform vec3 uEarth;
        uniform highp sampler2DArray uRockC; uniform highp sampler2DArray uRockN;
        ${SURF_GLSL}`)
      .replace('#include <color_fragment>', `
        vec3 rockN = texture(uRockN, vRock).xyz*2. - 1.;
        vec3 c = texture(uRockC, vRock).rgb;
        // Bring the scans, from three countries, to the stone of these hills.
        float g = dot(c, vec3(.2126, .7152, .0722));
        c = mix(vec3(g), c, .42)*vec3(1.86, 1.84, 1.80)*vTone*uStone/vec3(.150, .140, .126);
        // This one is all hollows, and its shadows were photographed with it.
        if (vRock.z < .5) c = max(c, c*.6 + vec3(.052, .049, .045));
        // Out in the desert light comes back from every side, and fills the hollows with dust as well.
        c = mix(c, uStone*(.85 + .9*g), .42*uGrow.y);
        vec2 at = vHazeP.xz + uOrigin;
        // Fine grain, for when the wheel is a metre away.
        const float G = ${per(SPAN.rock / 4)};
        vec3 fine = surfC(vHazeP.xy*G + vHazeP.z*.4, ${layer('rock')}, dFdx(vHazeP.xy*G), dFdy(vHazeP.xy*G))/${mean('rock')};
        float nigh = 1. - smoothstep(8., 26., distance(cameraPosition, vHazeP));
        c *= mix(vec3(1.), clamp(fine, .5, 1.7), .55*nigh);
        // Whatever faces up has gathered earth.
        const float F = ${per(SPAN.soil)};
        vec3 earth = surfC(vHazeP.xz*F, ${layer('soil')}, dFdx(vHazeP.xz*F), dFdy(vHazeP.xz*F));
        float lies = smoothstep(.58, .86, vUpN + rockN.y*.12 + (tn(at*1.7) - .5)*.35);
        // In wet hills moss creeps over everything that is not dry overhang, and hangs from the ledges.
        float damp = clamp(uMoss - .7, 0., 1.2);
        float moss = 0.;
        if (damp > .01) {
          const float M = ${per(SPAN.grass / 4)};
          vec2 mp = (vHazeP.xz + vHazeP.y*vec2(.62, .71))*M;
          vec3 tuft = surfC(mp, ${layer('grass')}, dFdx(mp), dFdy(mp))/${mean('grass')};
          float nap = dot(tuft, vec3(.333));
          // It starts in the cracks and on the ledges, and thins out in tufts, not along a painted edge.
          float grip = tn(at*1.1 + vHazeP.y*.9)*.40 + tn(at*4.3 + vHazeP.y*3.1)*.22 + tn(at*13. - vHazeP.y*11.)*.12 + (vUpN + rockN.y*.35)*.34 + (nap - 1.)*.10 + (.16 - g)*.5 + .06;
          moss = damp*smoothstep(.60 - .12*damp, .86 - .10*damp, grip);
          vec3 cushion = mix(vec3(.026, .036, .010), vec3(.058, .066, .017), tn(at*2.7 + vHazeP.y*2.))*clamp(tuft, .25, 2.)*(.55 + 2.6*g);
          c = mix(c, cushion, min(.88, moss));
        }
        c = mix(c, earth*vec3(.9, .95, .85)*uEarth/vec3(.150, .124, .096), lies*.85*(1. - min(.9, moss)));
        c = mix(c, uEarth*1.45, smoothstep(.75, -.1, vFoot + (tn(at*2.3) - .5)*.8)*.62);
        diffuseColor = vec4(c, 1.);
        #include <color_fragment>`)
      .replace('#include <normal_fragment_maps>', `
        if (uDetail > .5) {
          // The scan's own lost detail, laid on along its picture.
          vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
          vec2 st0 = dFdx(vRock.xy), st1 = dFdy(vRock.xy);
          vec3 q1p = cross(q1, normal), q0p = cross(normal, q0);
          vec3 T = q1p*st0.x + q0p*st1.x, B = q1p*st0.y + q0p*st1.y;
          float det = max(dot(T, T), dot(B, B));
          float k = det == 0. ? 0. : inversesqrt(det)*(gl_FrontFacing ? 1. : -1.);
          // Pictures run down, slopes run up.
          normal = normalize(T*(rockN.x*k) - B*(rockN.y*k) + normal*max(rockN.z, .25));
        }`)
  }, 'ground')
