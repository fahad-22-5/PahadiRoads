import { BlendFunction, Effect, EffectAttribute } from 'postprocessing'
import * as THREE from 'three'

/** A jump further than this between two frames is a cut, not a movement. */
const CUT = 6

/**
 * What a real camera does that eyes do not: things that move across the picture while the shutter is open smear,
 * and whatever is nearer or further than the bike goes a little soft. Both are off unless the rider asks for them.
 * The rush of speed uses the same smear, but only towards the edges of the picture and only once the bike is moving fast.
 */
export class Lens extends Effect {
  private cam: THREE.PerspectiveCamera | null = null
  private last = new THREE.Matrix4()
  private now = new THREE.Matrix4()
  private spot = new THREE.Vector3(1e9, 0, 0)

  /** How strongly the edges stream past, 0-1, and from how far away the world begins: nearer than that is the bike, which stays sharp. */
  rush = 0
  saddle = false

  constructor(private blur: boolean, private focus: boolean) {
    super('Lens', /* glsl */ `
      uniform mat4 uBack; uniform vec3 uHow; uniform float uWide; uniform vec3 uRush;
      float far_(vec2 uv){ return -getViewZ(readDepth(uv)); }
      void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor){
        vec4 c = inputColor;
        float d = -getViewZ(depth);
        if (uHow.x + uRush.x > 0.) {
          // Where was this bit of the world one frame ago? The bike travels with the camera, so it stays sharp.
          vec4 was = uBack*vec4(vec3(uv, depth)*2. - 1., 1.);
          vec2 way = (uv - (was.xy/was.w*.5 + .5))*smoothstep(uRush.y, uRush.z, d);
          // Where the rider is looking stays clear; what slips by at the sides and underneath does not.
          float edge = smoothstep(.16, .62, length((uv - vec2(.5, .56))*vec2(min(uWide, 1.78)*.62, 1.)));
          way *= uHow.x + uRush.x*(.28 + .72*edge);
          float len = length(way);
          way *= min(1., mix(.022, .046, min(1., uRush.x))/max(len, 1e-5));
          if (len > .0008) {
            float n = 1., jitter = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5;
            for (int i = 0; i < 10; i++) {
              vec2 q = uv + way*((float(i) + jitter)/9. - .5);
              if (far_(q) < uRush.y) continue;
              c += texture2D(inputBuffer, q); n += 1.;
            }
            c /= n;
          }
        }
        if (uHow.y > 0.) {
          float soft = clamp(abs(1./d - 1./uHow.z)*uHow.y - .0006, 0., .0032);
          if (soft > .0003) {
            vec4 sum = c; float n = 1.;
            for (int i = 1; i < 14; i++) {
              float a = float(i)*2.39996, r = sqrt(float(i)/13.)*soft;
              vec2 q = uv + vec2(cos(a), sin(a)*uWide)*r;
              // Nothing sharp in front may bleed into what is soft behind it.
              float e = far_(q), k = e < d - .5 && abs(1./e - 1./uHow.z)*uHow.y < soft*.5 ? 0. : 1.;
              sum += texture2D(inputBuffer, q)*k; n += k;
            }
            c = sum/n;
          }
        }
        outputColor = c;
      }`, {
      blendFunction: BlendFunction.SRC,
      attributes: EffectAttribute.DEPTH | EffectAttribute.CONVOLUTION,
      uniforms: new Map<string, THREE.Uniform>([['uBack', new THREE.Uniform(new THREE.Matrix4())], ['uHow', new THREE.Uniform(new THREE.Vector3(0, 0, 5))], ['uWide', new THREE.Uniform(1.78)], ['uRush', new THREE.Uniform(new THREE.Vector3(0, 5, 12))]]),
    })
  }

  override set mainCamera(cam: THREE.Camera) {
    this.cam = cam as THREE.PerspectiveCamera
  }

  override update(_r: THREE.WebGLRenderer, _b: THREE.WebGLRenderTarget, dt = 1 / 60) {
    const { cam } = this
    if (!cam) return
    const back = this.uniforms.get('uBack')!.value as THREE.Matrix4
    const how = this.uniforms.get('uHow')!.value as THREE.Vector3
    this.now.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
    const cut = this.spot.distanceTo(cam.position) > CUT
    back.copy(this.now).invert().premultiply(cut ? this.now : this.last)
    this.last.copy(this.now)
    this.spot.copy(cam.position)
    // The shutter stays open for a hundredth of a second, however fast the frames come.
    how.set(this.blur ? Math.min(1, 0.01 / Math.max(dt, 0.004)) : 0, this.focus ? 0.011 : 0, 4.8)
    this.uniforms.get('uWide')!.value = cam.aspect
    ;(this.uniforms.get('uRush')!.value as THREE.Vector3).set(this.rush * Math.min(1.6, 0.024 / Math.max(dt, 0.004)), this.saddle ? 2 : 5, this.saddle ? 3.2 : 12)
  }
}
