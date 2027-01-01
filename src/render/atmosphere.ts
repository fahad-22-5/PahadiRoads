import * as THREE from 'three'

/** Shared atmosphere: sky, haze, lights and surfaces all read from here, so they always agree. */
export const atmos = {
  uSunDir: { value: new THREE.Vector3(-0.8, 0.36, 0.2).normalize() },
  uMoonDir: { value: new THREE.Vector3(0.5, 0.6, 0.5).normalize() },
  uZenith: { value: new THREE.Color(0x5a8fb5) },
  uHorizon: { value: new THREE.Color(0xe2d6bd) },
  uSunTint: { value: new THREE.Color(0xffc27a) },
  /** Light falling on things painted into the sky: clouds and the farthest ranges. */
  uLit: { value: new THREE.Color(1, 1, 1) },
  uStars: { value: 0 },
  uCover: { value: 0.2 },
  uHaze: { value: 0.00036 },
  uMist: { value: 0 },
  /** Extra mist lying along the river. */
  uPool: { value: 0 },
  uValleyY: { value: 0 },
  /** Cloud on the mountainsides: how high above the river it lies, how deep it is, how much there is, and how much of the sun its shadows take. */
  uBank: { value: new THREE.Vector4(250, 150, 0, 0) },
  uTime: { value: 0 },
  /** Strength of lit windows and lamps. */
  uGlow: { value: 0.35 },
  /** 0 by day, 1 in the dark. */
  uNight: { value: 0 },
  uWet: { value: 0 },
  uRain: { value: 0 },
  uSnow: { value: 0 },
  uWind: { value: 0.25 },
  /** Floating origin, wrapped, so patterns stay put when the origin moves. */
  uOrigin: { value: new THREE.Vector2() },
  /** The region's own character: Kangchenjunga, moss on rock, river colours, and the colours of its ground. */
  uMassif: { value: 0 },
  uMoss: { value: 1 },
  uDeep: { value: new THREE.Vector3(0.04, 0.098, 0.09) },
  uShoal: { value: new THREE.Vector3(0.155, 0.185, 0.15) },
  uStone: { value: new THREE.Vector3() },
  uEarth: { value: new THREE.Vector3() },
  uCanopy: { value: new THREE.Vector3() },
  uPetals: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) },
  /** How freely flowers grow, how strongly the rock is banded, and how surely plants hold on to steep ground. */
  uGrow: { value: new THREE.Vector3(1, 0, 0) },
  /** The real skyline round the region (blender/horizon.py), how far it has risen out of the haze, and how much air is in between. */
  uHillC: { value: null as THREE.Texture | null },
  uHillN: { value: null as THREE.Texture | null },
  uRise: { value: 0 },
  uYonder: { value: 0.27 },
  /** How high above the river land kilometres away may stand, so that one region's peaks do not look in on another. */
  uLow: { value: 1e5 },
}

/** Value noise that repeats every 64 units. */
export const NOISE_GLSL = /* glsl */ `
float th(vec2 p){ p = mod(p, 64.); p = fract(p*vec2(.1031,.1130)); p += dot(p, p.yx+33.33); return fract((p.x+p.y)*p.x*7.); }
float tn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(th(i),th(i+vec2(1,0)),f.x), mix(th(i+vec2(0,1)),th(i+vec2(1,1)),f.x), f.y); }`

/** What the air and the sky look like in any direction. */
export const SKY_GLSL = /* glsl */ `
vec3 hazeColor(vec3 dir){
  float s = max(dot(normalize(vec3(dir.x, dir.y*.5, dir.z)), uSunDir), 0.);
  // Away from the sun the air scatters blue; it only turns gold when looked through towards the light.
  vec3 cool = mix(uHorizon, uZenith, .56);
  vec3 c = mix(cool, uHorizon, smoothstep(-.2, .9, s));
  return mix(c, uSunTint, .42*pow(s, 6.)) * (1. + .5*pow(s, 14.));
}
vec3 skyColor(vec3 dir){
  return mix(hazeColor(dir), uZenith, smoothstep(0., .62, pow(clamp(dir.y, 0., 1.), .72)));
}`

/** Eyes and cameras lose colour in the dark, reds first, and what is left looks blue. Lamplight keeps its own. */
export const DARK_GLSL = /* glsl */ `
vec3 darkened(vec3 c, float night){
  float l = dot(c, vec3(.09, .60, .31));
  return mix(c, l*vec3(.70, .92, 1.42), night*.60*(1. - smoothstep(.03, .22, l)));
}`

/** Every fragment shader in the world gets this block, including the noise. */
export const ATMOS_GLSL = /* glsl */ `
uniform vec3 uSunDir; uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uSunTint;
uniform float uHaze; uniform float uMist; uniform float uPool; uniform float uValleyY; uniform float uTime;
uniform float uWet; uniform float uRain; uniform float uSnow; uniform vec2 uOrigin; uniform float uGlow;
${NOISE_GLSL}
// The same noise in steps of 256 m.
float broad(vec2 p){ p /= 256.; vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); vec4 k = mod(vec4(i, i+1.), 16.);
  return mix(mix(th(k.xy),th(k.zy),f.x), mix(th(k.xw),th(k.zw),f.x), f.y); }
${SKY_GLSL}
#ifdef TONE_MAPPING
uniform float uNight;
${DARK_GLSL}
#endif
float hazeAmount(vec3 cam, vec3 p){
  float d = distance(cam, p);
  // Average haze density along the ray; it pools in the valley.
  float hc = max(cam.y - uValleyY, 0.), hp = max(p.y - uValleyY, 0.);
  float dens = uHaze * (.42 + .525 * (exp(-hc*.0035) + exp(-hp*.0035)));
  dens += uPool * .5 * (exp(-hc*.05) + exp(-hp*.05));
  // Drifting banks of mist.
  if (uMist > .01) dens *= 1. + uMist*1.5*(tn((p.xz + uOrigin)*.015625 + vec2(uTime*.025, uTime*.01)) - .5);
  return 1. - exp(-pow(d * dens, 1.18));
}
// Air takes the blue out of what lies behind it first, and puts blue of its own in front.
vec3 through(vec3 c, vec3 dir, float amount){
  vec3 lost = 1. - pow(vec3(1. - amount), vec3(.80, 1., 1.38));
  return mix(c, hazeColor(dir), lost);
}`

type Shader = { vertexShader: string; fragmentShader: string; uniforms: Record<string, THREE.IUniform> }

/**
 * Adds the haze (and an optional extra patch) to a built-in material.
 * `land` surfaces also darken in the rain and gather snow where they face up.
 */
export function hazy<T extends THREE.Material>(mat: T, key = '', patch?: (s: Shader) => void, land: false | 'ground' | 'leaf' = false): T {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, atmos)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vHazeP;\nvarying float vUpN;')
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        vec3 upN = objectNormal;
        #ifdef USE_INSTANCING
          upN = mat3(instanceMatrix) * upN;
        #endif
        vUpN = normalize(mat3(modelMatrix) * upN).y;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 hazeP = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
          hazeP = instanceMatrix * hazeP;
        #endif
        #ifdef USE_BATCHING
          hazeP = batchingMatrix * hazeP;
        #endif
        vHazeP = (modelMatrix * hazeP).xyz;`)
    s.fragmentShader = s.fragmentShader
      // Ahead of <common>, so that patches adding code after it can use the noise and sky.
      .replace('#include <common>', `varying vec3 vHazeP;\nvarying float vUpN; uniform vec4 uBank; float sleek = 1.;\n${ATMOS_GLSL}\n#include <common>`)
      // On triangles smaller than a pixel, multisampling extrapolates vertex colours past their
      // range; unclamped, distant trees sparkle with black and white specks.
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb = clamp(diffuseColor.rgb, 0., 1.5);
        ${land ? `
        diffuseColor.rgb *= 1. - ${land === 'ground' ? '.44' : '.3'}*uWet*(1. - uSnow);
        if (uSnow > .01) {
          // Snow settles on the heights first, and on level ground before slopes.
          float lies = clamp(uSnow*(1. + max(vHazeP.y - uValleyY, 0.)*.006), 0., 1.);
          vec2 at = vHazeP.xz + uOrigin;
          ${land === 'leaf' ? `
          // Boughs hold it in clumps, with the green showing between.
          float patchy = (tn(at*1.5 + vHazeP.y*1.1) - .5)*1.1;
          lies *= smoothstep(mix(1.2, .52, lies), mix(1.4, 1.02, lies), vUpN + patchy) * .8;` : `
          float patchy = (tn(at*.5)*.46 + tn(at*.125)*.30 + tn(at*2. + vHazeP.y)*.16 + tn(at*7. + vHazeP.y*3.)*.08 - .5)*.95;
          lies *= smoothstep(mix(1.0, .48, lies), mix(1.10, .66, lies), vUpN + patchy) * .96;`}
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.74,.79,.87), lies);
        }` : ''}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        float yonder = distance(cameraPosition, vHazeP);
        if (uBank.w > .01 && yonder > 130.) {
          // Shadows of clouds wander over the slopes. The road near the rider is left in the light.
          vec2 cs = vHazeP.xz + uOrigin + uTime*vec2(2.6, 1.4);
          float dark = smoothstep(.50, .66, broad(cs)*.72 + tn(cs*.015625)*.28)*uBank.w*smoothstep(130., 620., yonder);
          reflectedLight.directDiffuse *= 1. - dark; reflectedLight.directSpecular *= 1. - dark;
        }
        {
          // At night, white paint right in front of a lamp would burn out; eyes ease it down instead.
          float glare = max(max(reflectedLight.directDiffuse.r, reflectedLight.directDiffuse.g), reflectedLight.directDiffuse.b);
          reflectedLight.directDiffuse /= 1. + max(0., glare - .55)*.95*smoothstep(1., 1.7, uGlow);
        }`)
      .replace('#include <tonemapping_fragment>', `
        gl_FragColor.rgb = through(max(gl_FragColor.rgb, 0.), normalize(vHazeP - cameraPosition), hazeAmount(cameraPosition, vHazeP));
        #ifdef TONE_MAPPING
          gl_FragColor.rgb = darkened(gl_FragColor.rgb, uNight);
        #endif
        #include <tonemapping_fragment>`)
    if (land === 'ground') s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
        if (uWet > .05 && uSnow < .9 && yonder < 90.) {
          // Wet stone and mud catch the sky where they are seen at a slant.
          vec3 look = normalize(vHazeP - cameraPosition), wn = normalize((vec4(normal, 0.)*viewMatrix).xyz), r = reflect(look, wn);
          float slant = pow(1. - clamp(dot(-look, wn), 0., 1.), 4.);
          outgoingLight = mix(outgoingLight, skyColor(r)*smoothstep(-.15, .35, r.y), (.035 + .42*slant)*uWet*(1. - uSnow)*smoothstep(90., 40., yonder)*.75*sleek);
        }
        #include <opaque_fragment>`)
    patch?.(s)
  }
  mat.customProgramCacheKey = () => `hazy-${key}${land ? `-${land}` : ''}`
  return mat
}

export function createSky(): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    // Sits exactly at the far plane and is drawn last, so clouds are only worked out where they can be seen.
    depthWrite: false,
    uniforms: atmos,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main(){
        vDir = position;
        vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      uniform vec3 uMoonDir; uniform vec3 uLit; uniform float uStars; uniform float uCover; uniform float uMassif; uniform float uRise; uniform float uYonder;
      uniform sampler2D uHillC; uniform sampler2D uHillN;
      ${ATMOS_GLSL}
      float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
      float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
      float fbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<5;i++){ s+=a*vn(p); p=p*2.03+17.1; a*=.5; } return s; }
      vec3 h33(vec3 p){ p = fract(p*vec3(.1031,.1030,.0973)); p += dot(p, p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
      vec3 stars(vec3 d, float n, float rare){
        vec3 q = d*n, c = floor(q), h = h33(c + 7.);
        float m = smoothstep(rare, 1., h.x);
        float r = length(fract(q) - (.25 + .5*h33(c + 31.)));
        float tw = .75 + .25*sin(uTime*(1.5 + 3.*h.y) + h.z*40.);
        return mix(vec3(.72,.82,1.), vec3(1.,.86,.68), h.z) * smoothstep(.17, .0, r) * m * tw;
      }
      void main(){
        vec3 d = normalize(vDir);
        float s = max(dot(d, uSunDir), 0.);
        vec3 c = skyColor(d);
        if (uStars > .001 && d.y > 0.) {
          float rise = smoothstep(.02, .3, d.y);
          vec3 st = stars(d, 85., .90)*1.6 + stars(d, 150., .86)*.7;
          // The Milky Way, leaning across the valley.
          const vec3 pole = vec3(.738,-.453,.500), east = vec3(.561,0.,-.828);
          float off = dot(d, pole), along = atan(dot(d, cross(pole, east)), dot(d, east));
          float dust = fbm(vec2(along*5., off*9.) + 20.);
          float lane = smoothstep(.0, .10, abs(off + (dust - .5)*.34));
          float band = exp(-off*off*16.) * (.25 + 1.2*dust) * mix(.62, 1., lane);
          st += vec3(.040,.047,.076) * band + stars(d, 230., .74)*.55*band;
          c += st * uStars * rise;
          float mo = dot(d, uMoonDir);
          float disc = smoothstep(.99982, .99987, mo);
          float maria = .72 + .28*vn(d.xy*160. + 3.);
          c = mix(c, vec3(1.9,1.85,1.65)*maria, disc*uStars);
          c += vec3(.30,.38,.55) * (.10*pow(max(mo, 0.), 24.) + .35*pow(max(mo, 0.), 900.)) * uStars;
        }
        float clearing = 1. - smoothstep(.45, .95, uCover);
        c += uSunTint * (.30*pow(s, 10.) + .55*pow(s, 90.)) * clearing * smoothstep(-.12, .05, uSunDir.y);
        c += vec3(1., .86, .62) * 9. * smoothstep(.99955, .9998, s) * clearing;
        if (d.y > .015) {
          // Clouds on a curved sheet: billows warped by a slower wind, thin wisps higher up.
          vec2 q = d.xz / (d.y + .13);
          vec2 drift = vec2(uTime*.0035, uTime*.0012);
          vec2 warp = vec2(fbm(q*.9 + drift + 3.1), fbm(q*.9 - drift + 8.7)) - .5;
          vec2 p = q*.85 + warp*.9 + drift;
          float body = fbm(p);
          float n = body*.80 + fbm(p*4.1 + warp*2.)*.26;
          float from = mix(.60, .16, uCover);
          float edge = mix(.13, .30, uCover);
          float m = smoothstep(from, from + edge, n) * smoothstep(.02, .17, d.y);
          // Sampled again towards the sun: thick there means shaded here.
          vec2 to = normalize(uSunDir.xz + 1e-4)*.22;
          float ahead = fbm(p + to)*.80 + fbm((p + to)*4.1 + warp*2.)*.26;
          float thick = smoothstep(from, from + .34, n);
          float lit = clamp(.62 + (n - ahead)*3.2 - thick*.30, 0., 1.);
          vec3 cloud = mix(mix(vec3(.46,.50,.58), uZenith*1.1, .22), vec3(1.16,1.10,1.02), lit);
          // Thin edges glow around the sun.
          cloud += uSunTint*pow(s, 6.)*(1. - thick)*.9*clearing;
          cloud = mix(cloud, vec3(.50,.53,.58)*(.62 + .62*n), smoothstep(.45, 1., uCover));
          c = mix(c, mix(cloud*uLit, hazeColor(d), smoothstep(.30, .03, d.y)*.55), m*mix(.94, .96, uCover));
          float wisp = smoothstep(.50, .86, fbm(vec2(q.x*.35 + q.y*.15, q.y*1.1 - q.x*.25)*1.6 + warp*.5 + 40.))*smoothstep(.08, .35, d.y);
          c = mix(c, vec3(1.02,1.0,.98)*uLit, wisp*.30*(1. - m)*(1. - uCover));
        }
        if (uRise > .001 && d.y < .31) {
          // Mountains surveyed from orbit, lit here so that they follow the sun.
          vec2 q = vec2(atan(d.x, d.z)/6.2831853, (d.y + .05)/.35);
          vec2 gx = dFdx(q), gy = dFdy(q);
          // Where the picture meets its own far edge the slope would be infinite.
          gx.x = fract(gx.x + .5) - .5; gy.x = fract(gy.x + .5) - .5;
          vec4 hill = textureGrad(uHillC, q, gx, gy);
          vec3 lie = textureGrad(uHillN, q, gx, gy).xyz;
          float cover = smoothstep(.35, .65, hill.a)*smoothstep(0., .2, uRise)*step(q.y, .995);
          vec3 n = vec3(lie.x*2. - 1., 0., lie.y*2. - 1.);
          n.y = sqrt(max(.02, 1. - dot(n, n)));
          float sun = max(dot(n, uSunDir), 0.)*smoothstep(-.03, .06, uSunDir.y);
          vec3 lit = hill.rgb*(uLit*uSunTint*sun*3.1 + mix(uZenith, uHorizon, .30)*(.62 + .38*n.y)*.80);
          // First and last light reach the great summits before anything below them.
          float early = smoothstep(.20, -.06, uSunDir.y)*smoothstep(-.17, -.05, uSunDir.y);
          lit += uMassif*early*vec3(1.05,.40,.14)*smoothstep(.25, .6, hill.g)*smoothstep(.05, .13, d.y)*(.35 + .65*max(dot(n, normalize(vec3(uSunDir.x, .25, uSunDir.z))), 0.));
          float far = 5500.*exp(lie.z*2.2463);
          // High snow stands clear of the haze that fills the valleys.
          float air = 1. - exp(-pow(far*uHaze*uYonder*mix(1., .45, smoothstep(.03, .14, d.y)), .95));
          // Never clearer than the last of the real land in front of it, or the distance would read back to front.
          // Only Kangchenjunga stands up out of the haze.
          float land = 1. - exp(-pow(5600.*uHaze*mix(1., .6, smoothstep(.03, .22, d.y)), 1.18));
          air = max(air, land*(1. - uMassif*smoothstep(.025, .065, d.y)));
          // On the border one region's mountains sink into the haze before the next one's rise out of it.
          c = mix(c, through(lit, d, clamp(max(max(air, 1. - uRise), max(uMist*1.1, uRain*.85)), 0., 1.)), cover);
        }
        // Thick weather swallows the sky from the horizon up.
        c = mix(c, hazeColor(d), clamp(uMist*1.1, 0., 1.) * smoothstep(1., .12, d.y) * .9);
        gl_FragColor = vec4(c, 1.);
        #ifdef TONE_MAPPING
          gl_FragColor.rgb = darkened(gl_FragColor.rgb, uNight);
        #endif
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const sky = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 4), mat)
  sky.frustumCulled = false
  sky.renderOrder = 3
  return sky
}
