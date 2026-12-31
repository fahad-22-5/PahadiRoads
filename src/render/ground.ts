import * as THREE from 'three'
import { hazy } from './atmosphere.ts'
import { SPAN, SURF_GLSL, layer, mean, surf, type Layer } from './surfaces.ts'

/** 1 on Medium and High, 0 on Low, where the small bumps and the anti-repeat sample are left out. */
export const detail = { uDetail: { value: 1 } }

const f = (n: number) => n.toFixed(5)
/** Adds one flat layer to the blend, if it is present at all. */
const flat = (w: string, l: Layer) => `
  if (${w} > .004) {
    vec2 q = lp*${f(1 / SPAN[l])}, dx = lx*${f(1 / SPAN[l])}, dy = ly*${f(1 / SPAN[l])};
    vec3 n = uDetail > .5 ? surfN(q, ${layer(l)}, dx, dy) : vec3(0., 0., .5);
    vec3 c = uDetail > .5 ? surfC2(q, ${layer(l)}, dx, dy, ${mean(l)}) : surfC(q, ${layer(l)}, dx, dy);
    // The higher of two surfaces shows through first: pebbles above soil, grass above both.
    float k = ${w}*exp((n.z - .5)*4.*near)*(.0001 + ${w});
    sum += k; tex += c*k; avg += ${mean(l)}*k; bump += vec3(n.x, 0., n.y)*k;
  }`

/** The landscape: grass, forest floor, earth, rock and river cobbles, blended by what lies on top. */
export const groundMaterial = () =>
  hazy(new THREE.MeshLambertMaterial({ vertexColors: true }), 'terrain', (s) => {
    Object.assign(s.uniforms, surf, detail)
    // Colours are stored square-rooted to keep dark greens smooth in 8 bits.
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 splat; attribute vec4 extra; varying vec4 vSplat; varying vec3 vFace; varying float vTea;')
      .replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb *= vColor.rgb;\nvFace = normal; vSplat = splat; vTea = extra.x;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vFace; varying vec4 vSplat; varying float vTea; uniform float uDetail; uniform float uMoss; vec3 grit = vec3(0.);
        ${SURF_GLSL}
        // One side of a rock face: colour from two scales, so there is something to see near and far.
        void crag(vec2 q, vec2 dx, vec2 dy, float w, vec3 ax, vec3 ay, float near, inout vec3 c, inout vec3 b){
          const float A = ${f(1 / SPAN.rock)}, B = ${f(1 / 21.3333)}, C = ${f(1 / 170.6667)};
          vec3 big = surfC(q*B, ${layer('rock')}, dx*B, dy*B);
          vec3 small = near > 0. ? surfC(q*A, ${layer('rock')}, dx*A, dy*A) : ${mean('rock')};
          // Whole buttresses, for mountainsides a kilometre off.
          vec3 huge = mix(${mean('rock')}, surfC(q.yx*C, ${layer('rock')}, dx.yx*C, dy.yx*C), .45 + .55*(1. - near));
          c += big*small/${mean('rock')}*clamp(huge/${mean('rock')}, .3, 2.)*w;
          if (uDetail < .5) return;
          vec2 n = surfN(q*B, ${layer('rock')}, dx*B, dy*B).xy*1.1;
          n += surfN(q.yx*C, ${layer('rock')}, dx.yx*C, dy.yx*C).yx*1.5*(1. - near*.7);
          if (near > 0.) n += surfN(q*A, ${layer('rock')}, dx*A, dy*A).xy*near;
          b += (ax*n.x + ay*n.y)*w;
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          // This stays put when the floating origin moves; every scale used on it repeats within 4096 m.
          vec2 at = vHazeP.xz + uOrigin;
          vec3 P = vHazeP, face = normalize(vFace);
          vec3 gx = dFdx(P), gy = dFdy(P);
          vec2 px = gx.xz, py = gy.xz;
          float away = distance(cameraPosition, P);
          float near = 1. - smoothstep(60., 240., away);
          // Ragged borders between one kind of ground and the next.
          float frayed = near > 0. ? tn(at*2.)*.6 + tn(at*.5)*.4 - .5 : 0.;
          vec4 w = clamp(vSplat + frayed*.55*vSplat*(1. - vSplat)*4., 0., 1.);
          float green = max(0., 1. - (w.x + w.y + w.z + w.w));
          vec3 tex = vec3(0.), avg = vec3(0.), bump = vec3(0.);
          float sum = 0.;
          // On steep banks the pictures are laid on from the side, or they would smear down the slope.
          vec2 lp = P.xz, lx = px, ly = py;
          vec3 fa = abs(face);
          if (max(fa.x, fa.z) > fa.y*(1. + frayed*.5)) {
            if (fa.x > fa.z) { lp = P.zy; lx = gx.zy; ly = gy.zy; } else { lp = P.xy; lx = gx.xy; ly = gy.xy; }
          }
          if (away < 420.) {
            ${flat('green', 'grass')}
            ${flat('w.x', 'forest')}
            ${flat('w.y', 'soil')}
            ${flat('w.w', 'cobble')}
          } else {
            sum = green + w.x + w.y + w.w;
            tex = avg = vec3(.2)*sum;
          }
          if (w.z > .004) {
            vec3 a = abs(face); a *= a; a *= a; a /= a.x + a.y + a.z;
            vec3 c = vec3(0.), b = vec3(0.);
            if (a.y > .06) crag(P.xz, px, py, a.y, vec3(1.,0.,0.), vec3(0.,0.,1.), near, c, b);
            if (a.x > .06) crag(P.zy, gx.zy, gy.zy, a.x, vec3(0.,0.,1.), vec3(0.,1.,0.), near, c, b);
            if (a.z > .06) crag(P.xy, gx.xy, gy.xy, a.z, vec3(1.,0.,0.), vec3(0.,1.,0.), near, c, b);
            // Beds of rock tilt across the whole hillside, stained lighter and darker.
            float lie = P.y + (at.x - at.y)*.125 + tn(at*.125)*2.6;
            float beds = tn(vec2(lie*1.25, 3.5))*.6 + tn(vec2(lie*3., 9.5))*.4;
            c *= mix(vec3(.66,.66,.69), vec3(1.30,1.25,1.16), beds);
            // Moss and lichen hold on wherever a ledge catches soil.
            float moss = smoothstep(.50 - .16*max(0., uMoss - 1.), .78 - .12*max(0., uMoss - 1.), tn(at*.25 + P.y*.21)*.6 + tn(vec2(at.x - at.y, lie*2.)*.5)*.4)*smoothstep(-.1, .55, face.y + b.y*.5);
            c = mix(c, c*vec3(.55,.72,.30), min(1., moss*.75*uMoss));
            float k = w.z*(.0001 + w.z)*1.1;
            sum += k; tex += c*k; avg += ${mean('rock')}*k; bump += b*k;
          }
          tex /= sum; avg /= sum; bump /= sum;
          vec3 how = clamp(tex/avg, .12, 3.2);
          // Broad stains and worn patches keep hillsides from looking like one swatch.
          float broad = tn(at*.0625)*.5 + tn(at*.015625 + 7.)*.5;
          how *= .84 + .32*broad;
          // Gullies and folds, seen from across the valley.
          if (near < 1.) {
            const float F = ${f(1 / 128)};
            vec2 q = P.xz*F;
            float fold = surfC(q, ${layer('rock')}, px*F, py*F).g/${mean('rock')}.g;
            how *= mix(1., clamp(fold, .45, 1.5), (1. - near)*.55*(1. - w.z));
            if (uDetail > .5) { vec2 n = surfN(q, ${layer('rock')}, px*F, py*F).xy; bump += vec3(n.x, 0., n.y)*(1. - near)*.8*(1. - w.z); }
          }
          if (vTea > .01) {
            // Hedges of tea along the contours, at the heights where buildTea plants the bushes.
            float row = P.y/.7, blur = fwidth(row);
            float lane = mix(smoothstep(.24, .46, abs(fract(row) - .5)), .30, smoothstep(.30, .85, blur));
            // Every few rows there is a wider path for the pluckers, which still shows from across the valley.
            float path = row/7. + tn(at*.0625)*1.5, pb = fwidth(path);
            lane = max(lane, mix(smoothstep(.42, .48, abs(fract(path) - .5)), .1, smoothstep(.12, .4, pb))*.8);
            float bush = tn(at*2.)*.6 + tn(at*.5 + 3.)*.4;
            float grown = smoothstep(.25, .75, vTea + (bush - .5)*.5);
            how = mix(how, mix(vec3(.92, .95, .80)*(.72 + .6*bush), vec3(.42, .40, .38), lane), grown);
            bump = mix(bump, vec3(0.), grown*.7);
          }
          diffuseColor.rgb *= mix(vec3(1.), how, vColor.a);
          grit = bump*vColor.a;
        }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize(normal + mat3(viewMatrix)*grit*(1. - uSnow*.6));`)
  }, 'ground')
