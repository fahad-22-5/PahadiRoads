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
  uTime: { value: 0 },
  /** Strength of lit windows and lamps. */
  uGlow: { value: 0.35 },
  uWet: { value: 0 },
  uRain: { value: 0 },
  uSnow: { value: 0 },
  uWind: { value: 0.25 },
  /** Floating origin, wrapped, so patterns stay put when the origin moves. */
  uOrigin: { value: new THREE.Vector2() },
  /** The region's own character: far ranges and their snow, Kangchenjunga, moss on rock, river colours. */
  uRange: { value: 1 },
  uAlps: { value: 1 },
  uMassif: { value: 0 },
  uMoss: { value: 1 },
  uDeep: { value: new THREE.Vector3(0.04, 0.098, 0.09) },
  uShoal: { value: new THREE.Vector3(0.155, 0.185, 0.15) },
}

/** Value noise that repeats every 64 units. */
const NOISE_GLSL = /* glsl */ `
float th(vec2 p){ p = mod(p, 64.); p = fract(p*vec2(.1031,.1130)); p += dot(p, p.yx+33.33); return fract((p.x+p.y)*p.x*7.); }
float tn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(th(i),th(i+vec2(1,0)),f.x), mix(th(i+vec2(0,1)),th(i+vec2(1,1)),f.x), f.y); }`

/** Every fragment shader in the world gets this block, including the noise. */
export const ATMOS_GLSL = /* glsl */ `
uniform vec3 uSunDir; uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uSunTint;
uniform float uHaze; uniform float uMist; uniform float uPool; uniform float uValleyY; uniform float uTime;
uniform float uWet; uniform float uRain; uniform float uSnow; uniform vec2 uOrigin; uniform float uGlow;
${NOISE_GLSL}
vec3 hazeColor(vec3 dir){
  float s = max(dot(normalize(vec3(dir.x, dir.y*.5, dir.z)), uSunDir), 0.);
  vec3 cool = mix(uHorizon, uZenith, .34);
  vec3 c = mix(cool, uHorizon, smoothstep(-.2,.7,s));
  return mix(c, uSunTint, .55*pow(s, 5.)) * (1. + .35*pow(s, 14.));
}
vec3 skyColor(vec3 dir){
  return mix(hazeColor(dir), uZenith, smoothstep(0., .62, pow(clamp(dir.y, 0., 1.), .72)));
}
float hazeAmount(vec3 cam, vec3 p){
  float d = distance(cam, p);
  // Average haze density along the ray; it pools in the valley.
  float hc = max(cam.y - uValleyY, 0.), hp = max(p.y - uValleyY, 0.);
  float dens = uHaze * (.42 + .525 * (exp(-hc*.0035) + exp(-hp*.0035)));
  dens += uPool * .5 * (exp(-hc*.05) + exp(-hp*.05));
  // Drifting banks of mist.
  if (uMist > .01) dens *= 1. + uMist*1.5*(tn((p.xz + uOrigin)*.015625 + vec2(uTime*.025, uTime*.01)) - .5);
  return 1. - exp(-pow(d * dens, 1.18));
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
      .replace('#include <common>', `varying vec3 vHazeP;\nvarying float vUpN;\n${ATMOS_GLSL}\n#include <common>`)
      // On triangles smaller than a pixel, multisampling extrapolates vertex colours past their
      // range; unclamped, distant trees sparkle with black and white specks.
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb = clamp(diffuseColor.rgb, 0., 1.5);
        ${land ? `
        diffuseColor.rgb *= 1. - .3*uWet*(1. - uSnow);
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
        {
          // At night, white paint right in front of a lamp would burn out; eyes ease it down instead.
          float glare = max(max(reflectedLight.directDiffuse.r, reflectedLight.directDiffuse.g), reflectedLight.directDiffuse.b);
          reflectedLight.directDiffuse /= 1. + max(0., glare - .55)*.95*smoothstep(1., 1.7, uGlow);
        }`)
      .replace('#include <tonemapping_fragment>', `
        gl_FragColor.rgb = mix(max(gl_FragColor.rgb, 0.), hazeColor(normalize(vHazeP - cameraPosition)), hazeAmount(cameraPosition, vHazeP));
        #include <tonemapping_fragment>`)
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
      uniform vec3 uMoonDir; uniform vec3 uLit; uniform float uStars; uniform float uCover; uniform float uRange; uniform float uAlps; uniform float uMassif;
      ${ATMOS_GLSL}
      float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
      float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
      float fbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<5;i++){ s+=a*vn(p); p=p*2.03+17.1; a*=.5; } return s; }
      float ridge(vec2 c, float f){ float a=.5, s=0.; vec2 p=c*f;
        for(int i=0;i<5;i++){ float n=1.-abs(vn(p)*2.-1.); s+=a*n*n; p=p*2.1+3.7; a*=.47; } return s; }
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
        // Far ranges, painted back to front so they read as layered silhouettes.
        vec2 az = normalize(d.xz);
        if (uMassif > .01 && d.y < .36 && d.z > 0.) {
          // Kangchenjunga: five summits standing clear above everything, up the valley and a little to the left.
          float a = atan(d.x, d.z) - .34;
          float top = max(max(.232 - .60*abs(a), .196 - .50*abs(a + .155)), max(.182 - .46*abs(a - .19), .150 - .34*abs(a + .36)));
          top = max(top, max(.128 - .30*abs(a - .42), .085 - .10*abs(a)));
          top += (ridge(vec2(a*2.2 + 4., 1.3), 7.) - .5)*.030 + (vn(vec2(a*70., 2.)) - .5)*.007;
          top *= mix(.6, 1., uMassif);
          float cover = smoothstep(top + .0011, top - .0011, d.y)*smoothstep(0., .3, uMassif);
          if (cover > 0.) {
            float fall = top - d.y;
            // Ribs lean away from the summits, and break up on the way down.
            float lean = a > -.06 ? a - .02 : a + .155;
            vec2 at = vec2(a*1.25 + lean*fall*2.6, fall*.62 + 3.) + (vec2(vn(vec2(a, fall)*90.), vn(vec2(a, fall)*90. + 9.)) - .5)*.016;
            float east = uSunDir.x > 0. ? 1. : -1.;
            // Large faces, the ribs that cut them, and broken ground on top of both.
            vec2 aside = vec2(east, -.3);
            float face = ridge(at, 9.) - ridge(at + aside*.010, 9.);
            float rib = ridge(at + 1.7, 31.) - ridge(at + 1.7 + aside*.0034, 31.);
            float crag = ridge(at + 5.1, 83.);
            float light = clamp(.55 + face*1.5 + rib*2.3 + (crag - .45)*.35, 0., 1.);
            float rock = smoothstep(.56, .78, vn(at*vec2(64., 40.))*.42 + crag*.45 + abs(rib)*1.3 - .02)*smoothstep(.0, .03, fall);
            vec3 white = mix(vec3(.36,.46,.66), vec3(1.16,1.04,.92), light);
            // First and last light reach the summits before anything below them.
            float early = smoothstep(.20, -.06, uSunDir.y)*smoothstep(-.17, -.05, uSunDir.y);
            vec3 m = mix(white, mix(vec3(.17,.19,.26), vec3(.44,.40,.38), light), rock*.8)*uLit;
            m += early*vec3(1.05,.40,.14)*light*smoothstep(.17, .01, fall)*(1. - rock*.5);
            float air = .20 + .62*smoothstep(.13, .02, d.y);
            c = mix(c, mix(m, hazeColor(d), mix(air, 1., clamp(uMist*1.05 + uRain*.8, 0., 1.))), cover);
          }
        }
        for (int i=0;i<3;i++) {
          float fi = float(i);
          // The southern hills are old and round.
          float sharp = clamp(uAlps, 0., 1.);
          float r = mix(vn(az*(3.1 + fi*1.7) + fi*9.)*.62 + vn(az*(9. + fi*3.) + fi*4.)*.2, ridge(az + fi*5.3, 5. + fi*2.2), sharp);
          float top = (.055 + .165*r*(1.-.26*fi))*uRange - fi*.026 + (ridge(az + fi*2.1, 31.) - .45)*.016*mix(.12, 1., sharp);
          float e = d.y;
          float cover = smoothstep(top+.0012, top-.0012, e);
          if (cover > 0.) {
            // Moving out from the circle of directions is moving down the slope, so gullies run off every peak.
            float fall = top - e;
            vec2 side = vec2(-az.y, az.x)*sign(dot(vec2(-az.y, az.x), uSunDir.xz) + .001);
            vec2 at = az*(1. + fall*1.1) + fi*5.3;
            at += (vec2(vn(at*9.), vn(at*9. + 31.)) - .5)*.05;
            float rel = ridge(at, 13. + fi*5.), lee = ridge(at + side*.010, 13. + fi*5.);
            float crag = ridge(at + 2.7, 61.);
            float light = clamp(.46 + (rel - lee)*3.4 + (crag - .45)*.55, 0., 1.);
            // Snow keeps to the heights and the gentler ground; bare rock shows on ribs and steep faces.
            float steep = abs(rel - lee)*2.6 + crag*.42;
            float snow = uAlps*(1.-fi*.5)*smoothstep(.055, .125, e + (.5 - rel)*.05)*smoothstep(.72, .34, steep - smoothstep(.10, .24, e)*.28);
            vec3 rock = mix(mix(vec3(.10,.17,.15), vec3(.13,.17,.25), min(1., uAlps*1.5)), mix(vec3(.26,.33,.24), vec3(.42,.40,.41), min(1., uAlps*1.5)), light);
            vec3 white = mix(vec3(.40,.51,.70), vec3(1.12,1.0,.86), light);
            vec3 m = mix(rock, white, clamp(snow, 0., 1.)) * uLit;
            float air = mix(.52, .44, fi*.5) + .42*smoothstep(.12, .0, e);
            c = mix(c, mix(m, hazeColor(d), mix(air, 1., clamp(uMist*1.15 + uRain*.7, 0., 1.))), cover);
          }
        }
        // Thick weather swallows the sky from the horizon up.
        c = mix(c, hazeColor(d), clamp(uMist*1.1, 0., 1.) * smoothstep(1., .12, d.y) * .9);
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const sky = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 4), mat)
  sky.frustumCulled = false
  sky.renderOrder = 3
  return sky
}
