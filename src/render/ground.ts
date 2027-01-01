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
      .replace('#include <common>', '#include <common>\nattribute vec4 splat; attribute vec4 extra; uniform float uLow; uniform float uValleyY; varying vec4 vSplat; varying vec3 vFace; varying float vTea;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        if (uLow < 9e4) {
          vec4 stood = vec4(transformed, 1.);
          #ifdef USE_BATCHING
            stood = batchingMatrix*stood;
          #endif
          stood = modelMatrix*stood;
          float over = max(0., stood.y - uValleyY - uLow);
          transformed.y -= over*.94*smoothstep(2300., 4300., distance(stood.xz, cameraPosition.xz));
        }`)
      .replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb *= vColor.rgb;\nvFace = normal; vSplat = splat; vTea = extra.x;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vFace; varying vec4 vSplat; varying float vTea; uniform float uDetail; uniform float uMoss; uniform vec3 uStone; uniform vec3 uEarth; uniform vec3 uCanopy; uniform vec3 uPetals[4]; uniform vec3 uGrow; vec3 grit = vec3(0.);
        ${SURF_GLSL}
        // One side of a rock face: colour from two scales, so there is something to see near and far.
        void crag(vec2 q, vec2 dx, vec2 dy, float w, vec3 ax, vec3 ay, float near, inout vec3 c, inout vec3 b){
          const float A = ${f(1 / SPAN.rock)}, B = ${f(1 / 21.3333)}, C = ${f(1 / 170.6667)};
          // Up close the enlarged picture is only a stain under the sharp one.
          vec3 big = mix(surfC(q*B, ${layer('rock')}, dx*B, dy*B), ${mean('rock')}, near*.6);
          vec3 small = near > 0. ? surfC(q*A, ${layer('rock')}, dx*A, dy*A) : ${mean('rock')};
          // Whole buttresses, for mountainsides a kilometre off.
          vec3 huge = mix(${mean('rock')}, surfC(q.yx*C, ${layer('rock')}, dx.yx*C, dy.yx*C), .45 + .55*(1. - near));
          c += big*small/${mean('rock')}*clamp(huge/${mean('rock')}, .3, 2.)*w;
          if (uDetail < .5) return;
          vec2 n = surfN(q*B, ${layer('rock')}, dx*B, dy*B).xy*1.1;
          n += surfN(q.yx*C, ${layer('rock')}, dx.yx*C, dy.yx*C).yx*1.5*(1. - near*.7);
          if (near > 0.) n = n*(1. - near*.5) + surfN(q*A, ${layer('rock')}, dx*A, dy*A).xy*near*1.7;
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
          float sum = 0., bare = 0.;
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
            // Water has run down it from above for years, and left it dark; earth has washed out over the rest.
            float run = tn(vec2(at.x + at.y*.7, P.y*.06)*1.4)*.6 + tn(vec2(at.x*.8 - at.y, P.y*.11)*3.7)*.4;
            c *= mix(1., mix(1.10, .70, smoothstep(.40, .72, run)), near);
            // Moss and lichen hold on wherever a ledge catches soil.
            float moss = smoothstep(.50 - .16*max(0., uMoss - 1.), .78 - .12*max(0., uMoss - 1.), tn(at*.25 + P.y*.21)*.6 + tn(vec2(at.x - at.y, lie*2.)*.5)*.4)*smoothstep(-.1, .55, face.y + b.y*.5);
            c = mix(c, c*vec3(.55,.72,.30), min(1., moss*.75*uMoss));
            bare = w.z*(1. - moss*.6);
            float k = w.z*(.0001 + w.z)*1.1;
            sum += k; tex += c*k; avg += ${mean('rock')}*k; bump += b*k;
          }
          // Rock and bare earth shine in the rain; grass only darkens.
          sleek = min(1., bare*.8 + w.y*.35 + w.w*.5);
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
            how = mix(how, mix(vec3(.62, .70, .56)*(.62 + .7*bush), vec3(.40, .32, .30), lane), grown);
            bump = mix(bump, vec3(0.), grown*.7);
          }
          // Rock and earth have the colours they really have here, whatever colour the hillside around them is painted.
          vec3 stone = uStone, earth = uEarth;
          if (uGrow.y > .01) {
            // Old sea floor, tilted: ochre, grey, violet and rust, bed upon bed right across the hills.
            float lie = P.y + (at.x*.5 - at.y*.25)*.25 + tn(at*.015625)*46. + tn(at*.0625)*9.;
            float wide = tn(vec2(lie*.03125, 2.5)), thin = tn(vec2(lie*.125, 7.5));
            vec3 hue = mix(vec3(.80, .82, .92), vec3(1.16, 1.0, .80), smoothstep(.25, .75, wide));
            hue = mix(hue, vec3(1.02, .84, .82), smoothstep(.60, .85, thin)*.8)*(.84 + .34*thin);
            stone *= mix(vec3(1.), hue, uGrow.y); earth *= mix(vec3(1.), mix(vec3(1.), hue, .55), uGrow.y);
          }
          diffuseColor.rgb = mix(diffuseColor.rgb, stone, bare*.85);
          diffuseColor.rgb = mix(diffuseColor.rgb, earth, w.y*.75);
          // Between the trees across the valley there are more trees, too many to draw.
          diffuseColor.rgb = mix(diffuseColor.rgb, uCanopy, w.x*smoothstep(110., 420., away)*.8);
          // The scanned cliff was pink and orange in places; these are not.
          how = mix(how, vec3(dot(how, vec3(.3, .6, .1))), bare*.65);
          // Flowers in the open grass, drawn as specks close by and as a flush of colour further off.
          float drift = smoothstep(.56, .74, tn(at*.03125 + 5.)*.65 + tn(at*.125)*.35)*green*smoothstep(.62, .82, face.y)*uGrow.x*(1. - vTea)*(1. - uSnow);
          if (drift > .01) {
            float kind = tn(at*.0625)*.8 + .1;
            vec3 hue = kind < .38 ? uPetals[0] : kind < .50 ? uPetals[1] : kind < .62 ? uPetals[2] : uPetals[3];
            float speck = near > 0. ? smoothstep(.70, .84, tn(at*7.)*.55 + tn(at*3. + 3.)*.45) : 0.;
            diffuseColor.rgb = mix(diffuseColor.rgb, hue, drift*mix(kind < .38 ? .13 : .04, speck*.85, near));
          }
          diffuseColor.rgb *= mix(vec3(1.), how, vColor.a);
          grit = bump*vColor.a;
          float high = (1. - vColor.a)*smoothstep(150., 600., away);
          if (high > .02) {
            // The snowfields are modelled coarsely. Ribs, gullies and bare faces are worked out for each pixel.
            const float H = ${f(1 / 256)}, I = ${f(1 / 64)};
            vec3 a = abs(face); a *= a; a /= a.x + a.y + a.z;
            vec3 r = vec3(0.), b = vec3(0.);
            for (int i = 0; i < 3; i++) {
              if (a[i] < .08) continue;
              int u = i == 0 ? 2 : 0, v = i == 1 ? 2 : 1;
              vec2 q = vec2(P[u], P[v]), dx = vec2(gx[u], gx[v]), dy = vec2(gy[u], gy[v]);
              r += (surfC(q*H, ${layer('rock')}, dx*H, dy*H)*.55 + surfC(q*I, ${layer('rock')}, dx*I, dy*I)*.45)*a[i];
              if (uDetail > .5) { vec2 n = surfN(q*H, ${layer('rock')}, dx*H, dy*H).xy*3.4 + surfN(q*I, ${layer('rock')}, dx*I, dy*I).xy*1.8; b[u] += n.x*a[i]; b[v] += n.y*a[i]; }
            }
            r /= ${mean('rock')};
            float l = dot(r, vec3(.3, .6, .1));
            // Snow slides off whatever is steep and lies in the hollows.
            float bareUp = smoothstep(.27, .39, (1. - face.y)*.85 + (l - 1.)*.30 + (tn(at*.015625)*.6 + tn(at*.0625)*.4 - .5)*.55 - b.y*.35);
            diffuseColor.rgb = mix(diffuseColor.rgb, uStone*.87*clamp(l, .35, 1.9), bareUp*high*.92);
            grit += b*high*mix(.55, 1.25, bareUp);
          }
        }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize(normal + mat3(viewMatrix)*grit*(1. - uSnow*.6));`)
  }, 'ground')
