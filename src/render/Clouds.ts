import { BlendFunction, Effect, EffectAttribute } from 'postprocessing'
import * as THREE from 'three'
import { ATMOS_GLSL, atmos } from './atmosphere.ts'
import { GAP, MIDS, banks } from './banks.ts'

const SIDE = 64
/** Billows that repeat in every direction: large ones in red, the fine curls that fray their edges in green. */
function billows(): THREE.Data3DTexture {
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
  const cells = (n: number) => {
    const at = new Float32Array(n * n * n * 3).map(rnd)
    // Distance to the nearest of a scatter of points: upside down, that is a heap of round heads.
    return (x: number, y: number, z: number) => {
      const [px, py, pz] = [x * n, y * n, z * n]
      const [ix, iy, iz] = [Math.floor(px), Math.floor(py), Math.floor(pz)]
      let best = 9
      for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) {
        const k = (((ix + a + n) % n) * n * n + ((iy + b + n) % n) * n + ((iz + c + n) % n)) * 3
        const dx = ix + a + at[k] - px
        const dy = iy + b + at[k + 1] - py
        const dz = iz + c + at[k + 2] - pz
        const d = dx * dx + dy * dy + dz * dz
        if (d < best) best = d
      }
      return 1 - Math.min(1, Math.sqrt(best))
    }
  }
  const [a, b, c, d] = [cells(4), cells(8), cells(16), cells(28)]
  const data = new Uint8Array(SIDE ** 3 * 2)
  for (let z = 0, i = 0; z < SIDE; z++) for (let y = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++, i += 2) {
    const [u, v, w] = [(x + 0.5) / SIDE, (y + 0.5) / SIDE, (z + 0.5) / SIDE]
    const fine = c(u, v, w)
    data[i] = 255 * (a(u, v, w) * 0.6 + b(u, v, w) * 0.27 + fine * 0.13)
    data[i + 1] = 255 * (b(v, w, u) * 0.3 + fine * 0.4 + d(u, v, w) * 0.3)
  }
  const t = new THREE.Data3DTexture(data, SIDE, SIDE, SIDE)
  t.format = THREE.RGFormat
  t.minFilter = t.magFilter = THREE.LinearFilter
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping
  t.unpackAlignment = 1
  t.needsUpdate = true
  return t
}

const DEPTH_GLSL = /* glsl */ `
uniform sampler2D uDepth; uniform vec2 uLens;
float reach(vec2 uv){ float z = texture2D(uDepth, uv).x; return z >= 1. ? 1e5 : uLens.x*uLens.y/(uLens.y - z*(uLens.y - uLens.x)); }`

/**
 * Cloud that lies against the mountainsides, and mist along the river in the early morning.
 * Marched through at part of the picture's size, stopping at whatever is solid, then laid over the picture.
 */
export class Clouds extends Effect {
  private cam: THREE.PerspectiveCamera | null = null
  private target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false })
  private noise = billows()
  private scene = new THREE.Scene()
  private flat = new THREE.Camera()
  private mat: THREE.ShaderMaterial
  private quad: THREE.Mesh

  constructor(private share: number, steps: number) {
    super('Clouds', /* glsl */ `
      uniform sampler2D uLaid; uniform vec2 uCell; uniform float uOn;
      void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor){
        outputColor = inputColor;
        float d = -getViewZ(depth);
        // Most of the picture has no cloud in front of it, and is done with after one look.
        if (uOn < .5 || d < 110. || texture2D(uLaid, uv).a > .9995) return;
        vec4 sum = vec4(0.); float n = 1e-4;
        vec2 mid = (floor(uv/uCell) + .5)*uCell;
        for (int i = -1; i < 2; i++) for (int j = -1; j < 2; j++) {
          vec2 q = mid + vec2(float(i), float(j))*uCell;
          vec2 off = (q - uv)/uCell;
          // Only from places as far away as this one, or cloud would bleed over the edges of what stands before it.
          float e = -getViewZ(readDepth(q));
          float w = exp(-dot(off, off)*.4)/(1. + 60.*abs(e - d)/min(e, d));
          sum += texture2D(uLaid, q)*w; n += w;
        }
        sum /= n;
        outputColor.rgb = inputColor.rgb*sum.a + sum.rgb;
      }`, {
      blendFunction: BlendFunction.SRC,
      attributes: EffectAttribute.DEPTH,
      uniforms: new Map<string, THREE.Uniform>([['uLaid', new THREE.Uniform(null)], ['uCell', new THREE.Uniform(new THREE.Vector2())], ['uOn', new THREE.Uniform(0)]]),
    })
    this.uniforms.get('uLaid')!.value = this.target.texture
    this.mat = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: { ...atmos, uMid: banks.uMid, uMidZ: banks.uMidZ, uDepth: { value: null }, uLens: { value: new THREE.Vector2() }, uNoise: { value: this.noise }, uBack: { value: new THREE.Matrix4() }, uEye: { value: new THREE.Vector3() }, uAhead: { value: new THREE.Vector3() } } as unknown as Record<string, THREE.IUniform>,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: /* glsl */ `
      precision highp sampler3D;
      varying vec2 vUv;
      uniform sampler3D uNoise; uniform mat4 uBack; uniform vec3 uEye; uniform vec3 uAhead; uniform vec4 uBank; uniform vec3 uLit;
      uniform float uMid[${MIDS}]; uniform float uMidZ;
      ${ATMOS_GLSL}
      ${DEPTH_GLSL}
      float aside(vec3 p){
        float k = clamp((p.z - uMidZ)/${GAP}., 0., ${MIDS - 1}.001 - .01); int i = int(k);
        return abs(p.x - mix(uMid[i], uMid[min(i + 1, ${MIDS - 1})], k - float(i)));
      }
      // How thick the cloud is here, 0 to 1. y of the answer says how much of that is river mist.
      vec2 thick(vec3 p, float t, bool fine){
        float y = p.y - uValleyY, u = aside(p);
        vec2 w = p.xz + uOrigin + uTime*vec2(1.7, .9);
        float n = texture(uNoise, vec3(w.x/2048., p.y/1100. + uTime*.0004, w.y/2048.)).r;
        float roll = texture(uNoise, vec3(w.y/4096., .37, w.x/4096.)).r;
        float h = (y - uBank.x - (roll - .5)*130.)/uBank.y;
        // The middle of the valley stays open; far off, a bank may lie right across.
        float room = mix(smoothstep(90., 380., u), 1., smoothstep(2200., 4200., t));
        float over = uBank.z*room;
        float d = n*smoothstep(0., .22, h)*smoothstep(1., .40, h);
        d = clamp((d - (1. - over)*.62)/.17, 0., 1.);
        float low = 0.;
        if (uPool > .0001 && y < 70.) {
          float m = texture(uNoise, vec3(w.x/1024., y/300., w.y/1024. + uTime*.0006)).r;
          low = clamp((m*smoothstep(62., 14., y) - .30)*3.4, 0., 1.)*min(uPool*320., 1.)*smoothstep(330., 90., u);
        }
        if (fine && d + low > .001) {
          float f = texture(uNoise, vec3(w.x/256., p.y/210., w.y/256.) + uTime*vec3(.0012, -.002, 0.)).g;
          // Far off a step is longer than a curl is wide, and curls would only show as grain.
          f = mix(f, .52, smoothstep(500., 2200., t));
          d = clamp(d - (1. - f)*.86*(1. - d*.62), 0., 1.);
          low = clamp(low - (1. - f)*.40*(1. - low), 0., 1.);
        }
        return vec2(d + low*.42, low)*smoothstep(100., 300., t);
      }
      void main(){
        vec4 far = uBack*vec4(vUv*2. - 1., 1., 1.);
        vec3 dir = normalize(far.xyz/far.w - uEye);
        gl_FragColor = vec4(0., 0., 0., 1.);
        float end = min(reach(vUv)/max(dot(dir, uAhead), .05), 6500.);
        float top = uValleyY + uBank.x + uBank.y + 70., low = uValleyY + (uPool > .0001 ? 0. : uBank.x - 70.);
        float a = (low - uEye.y)/dir.y, b = (top - uEye.y)/dir.y;
        float t0 = max(100., min(a, b)), t1 = min(end, max(a, b));
        if (abs(dir.y) < 1e-4) { t0 = 100.; t1 = uEye.y > low && uEye.y < top ? end : 0.; }
        if (t1 <= t0) return;
        // Long strides through clear air and short ones in cloud. They grow with distance, and start at a different
        // place in every pixel so that no layers show.
        float jitter = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
        float grow = pow(t1/t0, 1./${steps}.) - 1., t = t0*(1. + grow*jitter), pace = 1.3;
        float s = max(dot(dir, uSunDir), 0.);
        float up = smoothstep(-.06, .10, uSunDir.y);
        vec3 sun = uLit*mix(vec3(1.), uSunTint, .35)*(1.16 + 1.5*pow(s, 7.) + .5*pow(s, 40.))*up;
        vec3 sky = mix(uHorizon, uZenith, .42);
        vec3 light = vec3(0.); float clear_ = 1., mean = 0., mass = 0.;
        for (int i = 0; i < ${steps + 8}; i++) {
          vec3 p = uEye + dir*t;
          vec2 d = thick(p, t, true);
          float dt = t*grow*pace;
          pace = d.x > .004 ? .5 : 1.3;
          if (d.x > .004) {
            float tau = d.x*dt*.021;
            float hid = (thick(p + uSunDir*42., 999., true).x*78. + thick(p + uSunDir*150., 999., false).x*130.)*.012;
            float open = .74*exp(-hid*1.25) + .26*exp(-hid*.22);
            float h = clamp((p.y - uValleyY - uBank.x)/uBank.y, 0., 1.);
            vec3 c = sky*(.44 + .44*max(h, d.y)) + sun*open*(.45 + .55*d.x);
            float take = 1. - exp(-tau);
            light += c*take*clear_; mean += t*take*clear_; mass += take*clear_;
            clear_ *= 1. - take;
            if (clear_ < .02) break;
          }
          t += t*grow*pace;
          if (t > t1) break;
        }
        if (mass < .002) return;
        vec3 body = through(light/mass, dir, hazeAmount(uEye, uEye + dir*(mean/mass)));
        gl_FragColor = vec4(body*mass, 1. - mass);
      }`,
    })
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat)
    this.quad.frustumCulled = false
    this.scene.add(this.quad)
  }

  override set mainCamera(cam: THREE.Camera) {
    this.cam = cam as THREE.PerspectiveCamera
  }

  override setDepthTexture(depth: THREE.Texture) {
    this.mat.uniforms.uDepth.value = depth
  }

  override setSize(w: number, h: number) {
    const [a, b] = [Math.max(1, Math.round(w * this.share)), Math.max(1, Math.round(h * this.share))]
    this.target.setSize(a, b)
    ;(this.uniforms.get('uCell')!.value as THREE.Vector2).set(1 / a, 1 / b)
  }

  override update(gl: THREE.WebGLRenderer) {
    const { cam, mat } = this
    const on = banks.on && !!cam && (atmos.uBank.value.z > 0.02 || atmos.uPool.value > 0.0001)
    this.uniforms.get('uOn')!.value = on ? 1 : 0
    if (!on || !cam) return
    mat.uniforms.uLens.value.set(cam.near, cam.far)
    ;(mat.uniforms.uBack.value as THREE.Matrix4).multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).invert()
    ;(mat.uniforms.uEye.value as THREE.Vector3).copy(cam.position)
    cam.getWorldDirection(mat.uniforms.uAhead.value)
    const was = gl.getRenderTarget()
    gl.setRenderTarget(this.target)
    gl.render(this.scene, this.flat)
    gl.setRenderTarget(was)
  }

  override dispose() {
    super.dispose()
    this.target.dispose()
    this.noise.dispose()
    this.mat.dispose()
    this.quad.geometry.dispose()
  }
}
