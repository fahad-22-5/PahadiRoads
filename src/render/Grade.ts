import { BlendFunction, Effect } from 'postprocessing'
import * as THREE from 'three'
import { DARK_GLSL, atmos } from './atmosphere.ts'

/** Read by the picture on every tier; Eyes.ts moves it as the light changes. */
export const exposure = { value: 1.84 }

/**
 * AgX tone mapping, as three.js has it, with the slope and colour that a camera's own curve adds afterwards.
 * One pass, so nothing can go below black between the steps.
 */
export class Grade extends Effect {
  constructor() {
    super('Grade', /* glsl */ `
      uniform float exposure; uniform float uNight;
      ${DARK_GLSL}
      const mat3 TO_2020 = mat3(vec3(.6274, .0691, .0164), vec3(.3293, .9195, .0880), vec3(.0433, .0113, .8956));
      const mat3 FROM_2020 = mat3(vec3(1.6605, -.1246, -.0182), vec3(-.5876, 1.1329, -.1006), vec3(-.0728, -.0083, 1.1187));
      const mat3 INSET = mat3(vec3(.856627153315983, .137318972929847, .11189821299995), vec3(.0951212405381588, .761241990602591, .0767994186031903), vec3(.0482516061458583, .101439036467562, .811302368396859));
      const mat3 OUTSET = mat3(vec3(1.1271005818144368, -.1413297634984383, -.14132976349843826), vec3(-.11060664309660323, 1.157823702216272, -.11060664309660294), vec3(-.016493938717834573, -.016493938717834257, 1.2519364065950405));
      vec3 curve(vec3 x){ vec3 a = x*x, b = a*a; return 15.5*b*a - 40.14*b*x + 31.96*b - 6.868*a*x + .4298*a + .1191*x - .00232; }
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor){
        vec3 c = INSET*(TO_2020*(darkened(max(inputColor.rgb, 0.), uNight)*exposure));
        c = clamp((log2(max(c, 1e-10)) + 12.47393)/16.5, 0., 1.);
        c = max(curve(c), 0.);
        c = pow(c, vec3(1.20));
        float grey = dot(c, vec3(.2126, .7152, .0722));
        c = max(mix(vec3(grey), c, 1.22), 0.);
        c = pow(max(OUTSET*c, 0.), vec3(2.2));
        outputColor = vec4(clamp(FROM_2020*c, 0., 1.), inputColor.a);
      }`, { blendFunction: BlendFunction.SRC, uniforms: new Map([['exposure', exposure as THREE.Uniform<number>], ['uNight', atmos.uNight as THREE.Uniform<number>]]) })
  }
}
