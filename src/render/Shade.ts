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
          open = min( open, getShadow( directionalShadowMap[ 1 ], sh.shadowMapSize, sh.shadowIntensity, sh.shadowBias, sh.shadowRadius, vDirectionalShadowCoord[ 1 ] ) );
        }
      #endif
      directLight.color *= open;
    }
  #endif
  RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif`,
)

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
    for (const [l, r, size, bias] of [[near, NEAR, 1024, 0.006], [this.far, FAR, 2048, 0.22]] as const) {
      const c = l.shadow.camera
      c.left = c.bottom = -r
      c.right = c.top = r
      c.near = 1
      c.far = r === NEAR ? 60 : 900
      l.shadow.mapSize.set(size, size)
      l.shadow.bias = r === NEAR ? -0.0006 : -0.0003
      l.shadow.normalBias = bias
      l.shadow.radius = r === NEAR ? 1.6 : 1
    }
    this.far.shadow.autoUpdate = false
  }

  /** How many shadow pictures: none, two or three. */
  set tier(n: 0 | 2 | 3) {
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
