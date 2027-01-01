import * as THREE from 'three'

/**
 * One sun, three shadow pictures: a sharp one of the bike alone, one of everything within sixty metres,
 * and a broad one of the valley side that is only drawn again when the rider has moved on.
 * The two extra lights shine with no strength; three.js draws their shadows and the shader below reads them.
 */
THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replace(
  /#if \( NUM_DIR_LIGHTS > 0 \) && defined\( RE_Direct \)[\s\S]*?#pragma unroll_loop_end\s*#endif/,
  /* glsl */ `#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
  DirectionalLight directionalLight = directionalLights[ 0 ];
  getDirectionalLightInfo( directionalLight, directLight );
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
    if ( receiveShadow ) {
      DirectionalLightShadow sh = directionalLightShadows[ 0 ];
      float open = getShadow( directionalShadowMap[ 0 ], sh.shadowMapSize, sh.shadowIntensity, sh.shadowBias, sh.shadowRadius, vDirectionalShadowCoord[ 0 ] );
      #if NUM_DIR_LIGHT_SHADOWS > 2
        vec2 off = abs( vDirectionalShadowCoord[ 0 ].xy - .5 );
        float rim = smoothstep( .42, .49, max( off.x, off.y ) );
        if ( rim > 0. ) {
          sh = directionalLightShadows[ 2 ];
          open = mix( open, getShadow( directionalShadowMap[ 2 ], sh.shadowMapSize, sh.shadowIntensity, sh.shadowBias, sh.shadowRadius, vDirectionalShadowCoord[ 2 ] ), rim );
        }
      #endif
      #if NUM_DIR_LIGHT_SHADOWS > 1
        vec2 by = abs( vDirectionalShadowCoord[ 1 ].xy - .5 );
        if ( max( by.x, by.y ) < .5 ) {
          sh = directionalLightShadows[ 1 ];
          #ifdef SHADOWMAP_TYPE_PCF
            open = min( open, evenShadow( directionalShadowMap[ 1 ], sh.shadowMapSize, sh.shadowIntensity, sh.shadowBias, vDirectionalShadowCoord[ 1 ] ) );
          #else
            open = min( open, getShadow( directionalShadowMap[ 1 ], sh.shadowMapSize, sh.shadowIntensity, sh.shadowBias, sh.shadowRadius, vDirectionalShadowCoord[ 1 ] ) );
          #endif
        }
      #endif
      directLight.color *= open;
    }
  #endif
  RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif`,
)

/**
 * three.js softens shadows by scattering a few samples at random, which shows as a pattern of dots on smooth paint seen
 * from the saddle. The bike's own picture is read with nine even samples instead (the well-known 5 x 5 tent), free of noise.
 */
THREE.ShaderChunk.shadowmap_pars_fragment += /* glsl */ `
#if defined( USE_SHADOWMAP ) && defined( SHADOWMAP_TYPE_PCF ) && NUM_DIR_LIGHT_SHADOWS > 1
  float evenShadow( sampler2DShadow map, vec2 size, float strength, float bias, vec4 at ) {
    vec3 c = at.xyz / at.w;
    #ifdef USE_REVERSED_DEPTH_BUFFER
      c.z -= bias;
    #else
      c.z += bias;
    #endif
    if ( c.z > 1. ) return 1.;
    vec2 uv = c.xy * size + .5, base = floor( uv ), f = uv - base;
    base -= .5;
    vec2 w0 = 4. - 3. * f, w1 = vec2( 7. ), w2 = 1. + 3. * f;
    vec2 a = ( base + ( 3. - 2. * f ) / w0 - 2. ) / size, b = ( base + ( 3. + f ) / w1 ) / size, d = ( base + f / w2 + 2. ) / size;
    float lit = w0.x * w0.y * texture( map, vec3( a.x, a.y, c.z ) ) + w1.x * w0.y * texture( map, vec3( b.x, a.y, c.z ) ) + w2.x * w0.y * texture( map, vec3( d.x, a.y, c.z ) )
      + w0.x * w1.y * texture( map, vec3( a.x, b.y, c.z ) ) + w1.x * w1.y * texture( map, vec3( b.x, b.y, c.z ) ) + w2.x * w1.y * texture( map, vec3( d.x, b.y, c.z ) )
      + w0.x * w2.y * texture( map, vec3( a.x, d.y, c.z ) ) + w1.x * w2.y * texture( map, vec3( b.x, d.y, c.z ) ) + w2.x * w2.y * texture( map, vec3( d.x, d.y, c.z ) );
    return mix( 1., lit / 144., strength );
  }
#endif`

/** How deep the picture of the nearer sixty metres is, in metres. */
export const SUN_REACH = 420
const NEAR = 5
const FAR = 250

export class Shade {
  readonly near = new THREE.DirectionalLight(0xffffff, 0)
  readonly far = new THREE.DirectionalLight(0xffffff, 0)
  private right = new THREE.Vector3()
  private up = new THREE.Vector3()
  private at = new THREE.Vector3(1e9, 0, 0)
  private dir = new THREE.Vector3()
  private stale = true

  constructor() {
    const { near } = this
    // Forests and walls stay out of the bike's own picture: they would cost as much there as in the large one.
    const before = THREE.InstancedMesh.prototype.onBeforeShadow
    const kept = new WeakMap<THREE.InstancedMesh, number>()
    THREE.InstancedMesh.prototype.onBeforeShadow = function (this: THREE.InstancedMesh, ...a) {
      before?.apply(this, a)
      if (a[3] !== near.shadow.camera) return
      kept.set(this, this.count)
      this.count = 0
    }
    THREE.InstancedMesh.prototype.onAfterShadow = function (this: THREE.InstancedMesh, ...a) {
      if (a[3] === near.shadow.camera) this.count = kept.get(this) ?? this.count
    }
    for (const [l, r, size, bias] of [[near, NEAR, 1024, 0.004], [this.far, FAR, 2048, 0.22]] as const) {
      const c = l.shadow.camera
      c.left = c.bottom = -r
      c.right = c.top = r
      c.near = 1
      c.far = r === NEAR ? 60 : 900
      l.shadow.mapSize.set(size, size)
      l.shadow.bias = r === NEAR ? -0.001 : -0.0003
      l.shadow.normalBias = bias
      l.shadow.radius = r === NEAR ? 1.6 : 1
    }
    this.far.shadow.autoUpdate = false
  }

  /** How many shadow pictures: none, two or three. */
  set tier(n: 0 | 2 | 3) {
    const { shadow } = this.near
    // Fine enough on a fast machine that nothing on the bike has steps in its shadow from the saddle.
    const size = n > 2 ? 2048 : 1024
    if (shadow.mapSize.x !== size) {
      shadow.mapSize.set(size, size)
      shadow.map?.dispose()
      shadow.map = null
    }
    this.near.visible = this.near.castShadow = n > 1
    this.far.visible = this.far.castShadow = n > 2
    this.stale = true
  }

  /** Inside the garage only the lamp there matters. */
  set outdoors(on: boolean) {
    this.near.shadow.intensity = this.far.shadow.intensity = on ? 1 : 0
    this.stale = true
  }

  /** Call when the world has shifted under the picture. */
  spoil() {
    this.stale = true
  }

  private aim(l: THREE.DirectionalLight, x: number, y: number, z: number, dir: THREE.Vector3, back: number) {
    const { right, up } = this
    const r = l.shadow.camera.right
    const texel = (r * 2) / l.shadow.mapSize.x
    const t = l.target.position.set(x, y, z)
    right.set(dir.z, 0, -dir.x).normalize()
    up.crossVectors(dir, right)
    const a = t.dot(right)
    const u = t.dot(up)
    t.addScaledVector(right, Math.round(a / texel) * texel - a).addScaledVector(up, Math.round(u / texel) * texel - u)
    l.position.copy(t).addScaledVector(dir, back)
    l.updateMatrixWorld()
    l.target.updateMatrixWorld()
  }

  /** The bike and the camera, in drawn coordinates. Returns true when the broad picture is to be drawn again this frame. */
  update(bike: THREE.Vector3, eye: THREE.Vector3, ahead: THREE.Vector3, dir: THREE.Vector3): boolean {
    this.aim(this.near, bike.x, bike.y + 0.6, bike.z, dir, 25)
    if (!this.far.visible) return false
    const x = eye.x + ahead.x * FAR * 0.62
    const z = eye.z + ahead.z * FAR * 0.62
    const due = this.stale || Math.hypot(x - this.at.x, z - this.at.z) > 34 || this.dir.angleTo(dir) > 0.006
    if (due) {
      this.stale = false
      this.at.set(x, 0, z)
      this.dir.copy(dir)
      this.aim(this.far, x, bike.y, z, dir, 430)
      this.far.shadow.camera.updateMatrixWorld()
      this.far.shadow.needsUpdate = true
      this.far.shadow.updateMatrices(this.far)
    }
    return due
  }

  dispose() {
    this.near.dispose()
    this.far.dispose()
  }
}
