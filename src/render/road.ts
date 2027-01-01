import * as THREE from 'three'
import { rngFrom } from '../world/noise.ts'
import { hazy } from './atmosphere.ts'
import { detail } from './ground.ts'
import { SPAN, SURF_GLSL, layer, mean, surf, type Layer } from './surfaces.ts'

export const HALF_W = 6.6
/** Metres of road one marking sheet covers. */
export const TEX_LEN = 36

/** What has happened to the road since it was laid. Red: paint. Green: cracks. Blue: newer patches of tar. */
function markings(aniso: number): THREE.CanvasTexture {
  const W = 1024
  const H = 2048
  const cv = document.createElement('canvas')
  cv.width = W
  cv.height = H
  const c = cv.getContext('2d')!
  const rnd = rngFrom(11, 4)
  const px = (m: number) => ((m + HALF_W) / (2 * HALF_W)) * W
  const py = (m: number) => (m / TEX_LEN) * H
  c.fillStyle = '#000'
  c.fillRect(0, 0, W, H)
  c.globalCompositeOperation = 'lighter'
  // Patches, laid square to the road, with ragged rims.
  for (let i = 0; i < 9; i++) {
    const x = px(-2.9 + rnd() * 4.6)
    const y = 60 + rnd() * (H - 420)
    const w = px(0.5 + rnd() * 1.4) - px(0)
    const h = py(0.6 + rnd() * 3.4)
    const ink = Math.round(120 + rnd() * 135)
    c.fillStyle = `rgb(0,0,${ink})`
    c.beginPath()
    for (let k = 0; k < 40; k++) {
      const t = k / 40
      const [u, v] = t < 0.25 ? [t * 4, 0] : t < 0.5 ? [1, (t - 0.25) * 4] : t < 0.75 ? [(0.75 - t) * 4, 1] : [0, (1 - t) * 4]
      c.lineTo(x + u * w + (rnd() - 0.5) * 7, y + v * h + (rnd() - 0.5) * 7)
    }
    c.closePath()
    c.fill()
  }
  // Cracks wander and fork.
  c.lineCap = 'round'
  const crack = (x: number, y: number, dir: number, len: number, w: number) => {
    for (let k = 0; k < len; k++) {
      const nx = x + Math.cos(dir) * 7
      const ny = y + Math.sin(dir) * 7
      c.strokeStyle = `rgba(0,255,0,${0.5 + rnd() * 0.4})`
      c.lineWidth = w * (0.6 + rnd() * 0.8)
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(nx, ny)
      c.stroke()
      x = nx
      y = ny
      dir += (rnd() - 0.5) * 0.9
      if (rnd() < 0.06 && w > 1) crack(x, y, dir + (rnd() < 0.5 ? 1 : -1) * (0.7 + rnd() * 0.6), len * 0.45, w * 0.7)
    }
  }
  for (let i = 0; i < 16; i++) crack(px(-3.2 + rnd() * 6.4), 160 + rnd() * (H - 620), 1.57 + (rnd() - 0.5) * 0.7, 18 + rnd() * 34, 2)
  for (let i = 0; i < 6; i++) crack(px(-3 + rnd() * 3), 200 + rnd() * (H - 500), (rnd() - 0.5) * 0.4, 14 + rnd() * 26, 1.8)
  c.fillStyle = 'rgb(255,0,0)'
  for (const m of [-3.3, 3.3]) c.fillRect(px(m) - 4.5, 0, 9, H)
  for (const m of [1.5, 10.5, 19.5, 28.5]) c.fillRect(px(0) - 5, py(m), 10, py(3.4))
  const t = new THREE.CanvasTexture(cv)
  t.wrapS = THREE.ClampToEdgeWrapping
  t.wrapT = THREE.RepeatWrapping
  t.anisotropy = aniso
  return t
}

const per = (l: Layer) => (1 / SPAN[l]).toFixed(5)

/**
 * Tar worn pale and smooth, crumbling into a gravel shoulder that the grass creeps over.
 * Broken stretches lose their paint and tarmac to potholes. Rain leaves a shining film with
 * puddles in the wheel ruts; snow leaves two dark tracks per lane.
 */
function weathered(marks: THREE.Texture) {
  return (s: { vertexShader: string; fragmentShader: string; uniforms: Record<string, THREE.IUniform> }) => {
    Object.assign(s.uniforms, surf, detail, { uMarks: { value: marks } })
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float broken; attribute vec2 lane; varying float vBroken; varying vec2 vLane;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBroken = broken; vLane = lane;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vBroken; varying vec2 vLane; uniform sampler2D uMarks; uniform float uDetail; vec3 grit = vec3(0.); float gloss = .9;
        ${SURF_GLSL}
        float pit(vec2 p){ return tn(p*.5)*.56 + tn(p*1.5 + 9.)*.30 + tn(p*4.)*.14 + (tn(p*11.) - .5)*.035; }
        // Rings from raindrops: each cell of a drifting grid drops one, over and over.
        vec2 rings(vec2 p, float rate){
          vec2 i = floor(p), f = fract(p) - .5;
          float h = th(i), t = fract(uTime*rate + h);
          f -= (vec2(th(i + 3.7 + floor(uTime*rate + h)), th(i + 9.1)) - .5)*.5;
          float r = length(f), w = r - t*.42;
          return f/max(r, .001) * sin(w*62.) * exp(-w*w*700.) * (1. - t);
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float across = abs(.5 - vLane.x)*${(2 * HALF_W).toFixed(1)};
        vec2 wp = vHazeP.xz + uOrigin;
        vec2 gx = dFdx(vHazeP.xz), gy = dFdy(vHazeP.xz);
        float away = distance(cameraPosition, vHazeP);
        float close = 1. - smoothstep(25., 70., away);
        vec3 mark = texture2D(uMarks, vLane).rgb;
        float rut = max(exp(-pow((across - .95)*2.4, 2.)), exp(-pow((across - 2.6)*2.4, 2.)));
        float cloudy = tn(wp*.25)*.6 + tn(wp*1.)*.4;

        // ---- the shoulder: broken stone and dust, then earth with needles and dead leaves on it, then grass
        const float P = ${per('gravel')}, E = ${per('soil')};
        vec3 stones = surfC2(vHazeP.xz*P, ${layer('gravel')}, gx*P, gy*P, ${mean('gravel')});
        vec3 stonesN = surfN(vHazeP.xz*P, ${layer('gravel')}, gx*P, gy*P);
        vec3 soil = surfC2(vHazeP.xz*E, ${layer('soil')}, gx*E, gy*E, ${mean('soil')});
        vec3 soilN = surfN(vHazeP.xz*E, ${layer('soil')}, gx*E, gy*E);
        // The same dust lies over everything: grey, and paler than the stones it came from.
        vec3 grime = vec3(.218, .204, .176)*(.80 + .4*cloudy);
        float earthy = smoothstep(-.18, .18, (across - 5.0) + (cloudy - .5)*2.2 + (soilN.z - stonesN.z)*.9);
        vec3 c = mix(mix(stones*vec3(.88, .92, .98), grime, .30), soil*vec3(.98, 1.02, 1.02), earthy);
        vec3 sideN = mix(stonesN, soilN, earthy);
        grit = vec3(sideN.x, 0., sideN.y)*1.1;
        // The tar's edge is eaten away in bites, and stones lie loose along it.
        float bites = (tn(wp*.5) - .5)*.62 + (tn(wp*1.7 + 5.) - .5)*.34 + (tn(wp*6.) - .5)*.13;
        float rim = 3.66 + bites*(.75 + .8*vBroken);
        float tar = 1. - smoothstep(rim - .035, rim + .045, across + (stonesN.z - .5)*.22);
        float grown = smoothstep(4.9, 6.3, across + (cloudy - .5)*2.1 + (soilN.z - .5)*.6);
        if (grown > .01) {
          vec3 g = surfC2(vHazeP.xz*${per('grass')}, ${layer('grass')}, gx*${per('grass')}, gy*${per('grass')}, ${mean('grass')});
          c = mix(c, g*vec3(.46, .60, .62), grown*.8);
        }
        float asphaltH = .5;
        if (tar > .001) {
          vec2 q = vHazeP.xz*${per('asphalt')}, dx = gx*${per('asphalt')}, dy = gy*${per('asphalt')};
          vec2 q2 = vHazeP.zx*${per('pale')}, dx2 = gx.yx*${per('pale')}, dy2 = gy.yx*${per('pale')};
          vec3 a = surfC(q, ${layer('asphalt')}, dx, dy), old = surfC(q2, ${layer('pale')}, dx2, dy2);
          vec3 n = surfN(q, ${layer('asphalt')}, dx, dy), n2 = surfN(q2, ${layer('pale')}, dx2, dy2);
          // Where the tar has bleached and lost its binder the pale stones show; which part is which never repeats.
          float bleached = smoothstep(.36, .62, tn(wp*.125 + 3.)*.45 + tn(wp*.5)*.33 + tn(wp*2.)*.22 + (n2.z - n.z)*.25 - rut*.07);
          a = mix(a*1.45, old*.72, bleached);
          n = mix(n, n2.yxz, bleached);
          asphaltH = n.z;
          // Thirty metres of real road seen from the air: tyre tracks, stains and joins that run along it.
          vec2 rq = vec2(vLane.x*${(2 * HALF_W / TEX_LEN).toFixed(4)} + .31, vLane.y), rx = dFdx(rq), ry = dFdy(rq);
          vec3 wide = surfC(rq, ${layer('broad')}, rx, ry)/${mean('broad')};
          a *= mix(vec3(1.), clamp(wide, .45, 1.9), .75);
          // Tyres polish and darken their tracks; new patches are blacker, with a bead of tar round the rim.
          a *= mix(1.05, .84, rut*.8)*(.84 + .32*cloudy);
          a = mix(a, a*vec3(.50, .51, .54), mark.b*.85);
          // Oil down the middle of each lane.
          a *= 1. - .30*exp(-pow((across - 1.75)*2.4, 2.))*smoothstep(.3, .8, tn(wp*.5 + 3.));
          // Dust blown and washed in from the edge settles between the stones first.
          float dust = smoothstep(2.35, 3.75, across + (cloudy - .5)*1.7 + (tn(wp*1.3) - .5)*.7)*.85 + .20*smoothstep(.45, .8, cloudy)*(1. - rut*.7);
          dust *= 1. - .55*uWet;
          a = mix(a, grime, clamp(dust*(1.15 - n.z*.75), 0., .92));
          // Grit collects against the crumbling edge, thinning out towards the wheels.
          float loose = smoothstep(.55, .75, stonesN.z + smoothstep(2.6, 3.7, across + (cloudy - .5)*1.2)*.42 - .28);
          a = mix(a, stones*vec3(.86, .90, .96), loose*.9);
          n = mix(n, stonesN, loose);
          float split = mark.g*(1. - mark.b);
          a *= 1. - .62*split;
          // Paint stays on the high stones and wears off where wheels cross.
          float left = mark.r*smoothstep(.34, .72, n.z*.55 + tn(wp*2.)*.40 + tn(wp*9.)*.22 - .16*rut)*(1. - loose);
          a = mix(a, vec3(.50, .485, .44)*(.70 + .4*n.z), left*.80);
          c = mix(c, a*vec3(.905, 1., .985), tar);
          grit = mix(grit, vec3(n.x, 0., n.y)*mix(1.05, .7, max(left, rut*.5)), tar);
          gloss = mix(.96, mix(.86, .70, rut)*mix(1., 1.1, clamp(dust, 0., 1.)) - .06*mark.b, tar);
          // The broken edge stands a finger's width above the stones, so it has a dark side.
          c *= 1. - .35*smoothstep(.0, .5, tar)*smoothstep(1., .5, tar);
        }
        diffuseColor.rgb = c*vColor.rgb;

        float hole = 0., bumpy = mix(sideN.z, asphaltH, tar);
        if (vBroken*tar > .01) {
          // Worst where wheels run and at the crumbling edge.
          float worn = vBroken*tar*(.86 + .14*max(rut, smoothstep(2.7, 3.5, across)));
          float deep = pit(wp), lip = mix(.86, .585, worn), aa = fwidth(deep)*.8;
          hole = smoothstep(lip - aa, lip + .006 + aa, deep);
          // Around each hole the surface has lost its tar and crazed.
          float crumb = smoothstep(lip - .06, lip, deep + (tn(wp*7.) - .5)*.05);
          // The sides are about 6 cm deep: the lip nearest the sun throws a shadow in, the far wall catches light.
          vec2 lean = uSunDir.xz/max(uSunDir.y, .4)*.06;
          float shade = hole*(1. - smoothstep(lip, lip + .012, pit(wp + lean)));
          float lit = hole*(1. - smoothstep(lip, lip + .012, pit(wp - lean*.6)));
          const float G = 1.6;
          vec3 gravel = surfC(vHazeP.xz*G, ${layer('cobble')}, gx*G, gy*G)*vec3(.62, .54, .44);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*(.55 + .5*tn(wp*22.)), crumb*.75*worn);
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(soil*.8, gravel, .5), hole*.96)*(1. - .62*shade)*(1. + .45*lit*(1. - shade));
          gloss = mix(gloss, .95, hole);
          if (uDetail > .5) grit = mix(grit, vec3(surfN(vHazeP.xz*G, ${layer('cobble')}, gx*G, gy*G).xy, 0.).xzy*1.2, hole);
        }
        float puddle = 0.;
        if (uWet > .01) {
          float low = tn(wp*.25)*.62 + tn(wp*1.)*.28 + rut*.16 + hole*.3;
          puddle = mix(.45, 1., tar)*smoothstep(.80 - .24*uWet, .88 - .24*uWet, low);
          diffuseColor.rgb *= 1. - uWet*mix(.48, mix(.54, .74, puddle), tar);
          grit *= 1. - puddle;
        }
        float white = 0.;
        if (uSnow > .01) {
          float grain = tn(wp*2.)*.42 + tn(wp*.5)*.32 + tn(wp*6.)*.16 + tn(wp*17.)*.10;
          // Snow lies on the cold verge as soon as on the hillside, and last where tyres run.
          // Every wheel took a slightly different line, so the tracks wander, clog and break up.
          float wander = (tn(vec2(across*.6, wp.x*.22 + wp.y*.22)) - .5)*.5;
          float track = max(exp(-pow((across - .95 + wander*.6)*2.1, 2.)), exp(-pow((across - 2.6 + wander*.5)*2.1, 2.)));
          float lying = track*tar*1.05*(.72 + .5*tn(wp*.35)) + (grain - .5)*.85 + (.5 - bumpy)*.35 + (1. - uSnow)*mix(.38, .9, tar) + .17;
          white = smoothstep(.62, .42, lying);
          // Between bare tar and snow: grey slush, half trodden in.
          float slush = smoothstep(.80, .50, lying)*(1. - white)*tar;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.30,.32,.35)*(.7 + .6*grain), slush*.7);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.76,.81,.88)*(.86 + .2*grain)*mix(1., .86, track*tar), white*.95);
          grit += vec3(tn(wp*5.) - .5, 0., tn(wp*5. + 9.) - .5)*.5*white*close;
          grit *= 1. - white*.7;
          gloss = mix(gloss, .9, white);
        }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gloss;')
      .replace('#include <normal_fragment_maps>', `
        normal = normalize(normal + mat3(viewMatrix)*grit);`)
      .replace('#include <opaque_fragment>', `
        float film = uWet*mix(.34, 1., tar)*(1. - white), shine = 0.;
        if (film > .01) {
          vec3 look = normalize(vHazeP - cameraPosition);
          float near = 1. - smoothstep(12., 34., away);
          vec2 tilt = (vec2(tn(wp*3.), tn(wp*3. + 17.)) - .5)*mix(.10, .012, puddle) + grit.xz*.05*close;
          if (uRain*near > .01) tilt += (rings(wp*2.6, .9) + rings(wp*3.7 + 5.3, 1.2))*.16*uRain*near*(.35 + .65*puddle);
          vec3 n = normalize(vec3(tilt.x, 1., tilt.y));
          vec3 r = reflect(look, n);
          r.y = abs(r.y);
          float graze = pow(1. - clamp(dot(-look, n), 0., 1.), 5.);
          vec3 mirror = skyColor(r);
          mirror += uSunTint * 2.2 * pow(max(dot(r, uSunDir), 0.), mix(60., 260., puddle)) * step(0., uSunDir.y) * (1. - uRain);
          shine = clamp((.035 + .9*graze)*mix(.50, 1., puddle), 0., .82)*film;
          outgoingLight = mix(outgoingLight, mirror, shine);
          // Drops burst where they land.
          if (uRain*near > .01) { vec2 g = wp*5.3, i = floor(g); float h = th(i), n = uTime*2.3 + h*7., a = fract(n); vec2 o = fract(g) - .5 - (vec2(th(i + floor(n)), th(i + floor(n) + 5.)) - .5)*.7;
            outgoingLight += uHorizon*.55*uRain*near*smoothstep(.075, .02, length(o))*smoothstep(.16, .0, a); }
        }
        #include <opaque_fragment>
        // More than 1 tells Wet.ts how much of a mirror this is.
        gl_FragColor.a = 1. + shine;`)
  }
}

export function roadMaterial(aniso: number) {
  const marks = markings(aniso)
  const material = hazy(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0 }), 'road', weathered(marks))
  material.addEventListener('dispose', () => marks.dispose())
  return material
}
