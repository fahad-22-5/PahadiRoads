import { BlendFunction, Effect, EffectAttribute } from 'postprocessing'
import * as THREE from 'three'
import { NOISE_GLSL, SKY_GLSL, atmos } from './atmosphere.ts'
import { visor } from './visor.ts'

/**
 * The road says how much of a mirror it is by writing more than 1 into the picture's alpha (road.ts), and has already
 * laid the sky over itself. This finds out where something stands in front of that sky, and shows that instead:
 * trees, cliffs, lorries, lamps. Drops on the visor bend everything drawn here and after.
 */
export class Wet extends Effect {
  private cam: THREE.PerspectiveCamera | null = null

  constructor(steps: number) {
    super('Wet', /* glsl */ `
      uniform mat4 uFwd; uniform mat4 uBack; uniform vec3 uEye; uniform float uOn; uniform vec2 uOrigin; uniform float uWide;
      uniform vec3 uSunDir; uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uSunTint; uniform float uDrops; uniform float uSlide; uniform float uTime;
      ${NOISE_GLSL}
      ${SKY_GLSL}
      vec3 h33(vec2 p){ vec3 q = fract(vec3(p.xyx)*vec3(.1031, .1030, .0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz)*q.zyx); }
      vec3 spot(vec2 uv, float z){ vec4 p = uBack*vec4(vec3(uv, z)*2. - 1., 1.); return p.xyz/p.w; }
      // Beads that sit where they landed until they dry.
      vec2 beads(vec2 p, float n){
        vec2 g = p*n, i = floor(g), f = fract(g) - .5;
        vec3 h = h33(i + n);
        float age = fract(h.z*7. + uTime*(.05 + .06*h.x));
        float r = (.10 + .24*h.y*h.y)*smoothstep(0., .03, age)*smoothstep(1., .5, age)*step(h.x, uDrops*.62);
        vec2 d = f - (h.xy - .5)*.5;
        return d/n*smoothstep(r, r*.35, length(d));
      }
      // Heavier ones run, each down a line of its own, and leave small ones behind.
      vec2 runs(vec2 p){
        float col = floor(p.x*9.), own = h33(vec2(col, 3.)).x;
        vec2 g = vec2(p.x*9., p.y*2.2 + uSlide*(.5 + own) + own*9.);
        vec2 i = vec2(col, floor(g.y)), f = fract(g) - .5;
        vec3 h = h33(i);
        if (h.z > uDrops*.7) return vec2(0.);
        float bend = (tn(vec2(g.y*1.7, col)) - .5)*.5;
        vec2 d = vec2(f.x - bend, (f.y - (h.y - .5)*.5)*4.);
        vec2 off = d/vec2(9., 9.)*smoothstep(.20, .09, length(d));
        vec2 b = vec2(f.x - bend, fract(g.y*7.) - .5);
        off += b/vec2(9., 16.)*smoothstep(.10, .04, length(b*vec2(1.5, .5)))*step(0., d.y);
        return off;
      }
      void mainUv(inout vec2 uv){
        if (uDrops < .01) return;
        vec2 p = vec2(uv.x*uWide, uv.y);
        vec2 off = beads(p, 9.) + beads(p + 3.3, 21.) + runs(p);
        // A drop is a small lens: it shows the view behind it upside down.
        uv = clamp(uv - off*vec2(1.9/uWide, 1.9), .001, .999);
      }
      void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor){
        outputColor = vec4(inputColor.rgb, 1.);
        float k = inputColor.a - 1.;
        if (uOn < .5 || k < .012 || depth > .99999) return;
        vec3 p = spot(uv, depth), look = p - uEye;
        float d = length(look);
        look /= d;
        // Far off the road is seen too flat to work out how it lies, and keeps the sky.
        k *= smoothstep(130., 60., d);
        if (k < .012) return;
        // How the road lies here, from the points around it.
        vec2 e = texelSize*4.;
        vec3 r1 = spot(uv + vec2(e.x, 0.), readDepth(uv + vec2(e.x, 0.))) - p, l1 = p - spot(uv - vec2(e.x, 0.), readDepth(uv - vec2(e.x, 0.)));
        vec3 u1 = spot(uv + vec2(0., e.y), readDepth(uv + vec2(0., e.y))) - p, d1 = p - spot(uv - vec2(0., e.y), readDepth(uv - vec2(0., e.y)));
        vec3 n = normalize(cross(dot(r1, r1) < dot(l1, l1) ? r1 : l1, dot(u1, u1) < dot(d1, d1) ? u1 : d1));
        // A twig in front of a wet road shares its pixels. It neither lies flat nor has any sky on it to take away.
        if (n.y < .86) return;
        vec2 wp = p.xz + uOrigin;
        // Between the stones the film is never quite level.
        n = normalize(n + vec3(tn(wp*3.) - .5, 0., tn(wp*3. + 17.) - .5)*.035);
        vec3 r = reflect(look, n);
        r.y = max(r.y, .003);
        vec3 laid = skyColor(r)*k;
        if (inputColor.r + inputColor.g + inputColor.b < .5*(laid.r + laid.g + laid.b)) return;
        float jitter = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
        float t = (.25 + d*.012)*(1. + .3*jitter), was = 0.;
        vec2 s = uv; bool hit = false;
        for (int i = 0; i < ${steps}; i++) {
          vec4 c = uFwd*vec4(p + r*t, 1.);
          s = c.xy/c.w*.5 + .5;
          if (c.w < .1 || s.x < 0. || s.x > 1. || s.y > 1. || s.y < 0.) break;
          float in_ = c.w + getViewZ(readDepth(s));
          if (in_ > 0. && in_ < (t - was)*1.7 + .5) { hit = true; break; }
          was = t; t *= ${steps > 24 ? '1.30' : '1.42'};
        }
        if (!hit) return;
        float lo = was, hi = t;
        for (int i = 0; i < 6; i++) {
          float mid = (lo + hi)*.5;
          vec4 c = uFwd*vec4(p + r*mid, 1.);
          s = c.xy/c.w*.5 + .5;
          if (c.w + getViewZ(readDepth(s)) > 0.) hi = mid; else lo = mid;
        }
        // Rough stone under the water draws every reflection out towards the eye, the more the further off it is.
        float drawn = .003 + .022*min(1., hi/14.)/(1. + d*.06);
        vec3 seen = vec3(0.);
        for (int i = 0; i < 10; i++) seen += min(texture2D(inputBuffer, clamp(s + vec2((fract(float(i)*.618 + jitter) - .5)*drawn*.35, ((float(i) + jitter)/10. - .5)*drawn*2.), .002, .998)).rgb, 3.);
        seen /= 10.;
        vec2 rim = smoothstep(vec2(0.), vec2(.06), s)*smoothstep(vec2(1.), vec2(.94), s);
        outputColor.rgb = max(inputColor.rgb + (seen*k - laid)*rim.x*rim.y, inputColor.rgb*.25);
      }`, {
      blendFunction: BlendFunction.SRC,
      attributes: EffectAttribute.DEPTH,
      uniforms: new Map<string, THREE.Uniform>([
        ['uFwd', new THREE.Uniform(new THREE.Matrix4())], ['uBack', new THREE.Uniform(new THREE.Matrix4())], ['uEye', new THREE.Uniform(new THREE.Vector3())], ['uOn', new THREE.Uniform(0)], ['uWide', new THREE.Uniform(1.78)],
        ...(['uSunDir', 'uZenith', 'uHorizon', 'uSunTint', 'uOrigin', 'uTime'] as const).map((k) => [k, atmos[k] as THREE.Uniform] as [string, THREE.Uniform]),
        ['uDrops', visor.uDrops as THREE.Uniform], ['uSlide', visor.uSlide as THREE.Uniform],
      ]),
    })
  }

  override set mainCamera(cam: THREE.Camera) {
    this.cam = cam as THREE.PerspectiveCamera
  }

  override update() {
    const { cam } = this
    const on = !!cam && atmos.uWet.value > 0.02
    this.uniforms.get('uOn')!.value = on ? 1 : 0
    if (!cam) return
    this.uniforms.get('uWide')!.value = cam.aspect
    if (!on) return
    const fwd = this.uniforms.get('uFwd')!.value as THREE.Matrix4
    fwd.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
    ;(this.uniforms.get('uBack')!.value as THREE.Matrix4).copy(fwd).invert()
    ;(this.uniforms.get('uEye')!.value as THREE.Vector3).copy(cam.position)
  }
}
