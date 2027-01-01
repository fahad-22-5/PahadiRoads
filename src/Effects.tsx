import { Bloom, EffectComposer, N8AO, SMAA, Vignette } from '@react-three/postprocessing'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import { useUi, type Quality } from './core/store.ts'
import { Clouds } from './render/Clouds.ts'
import { Grade } from './render/Grade.ts'
import { Lens } from './render/Lens.ts'
import { speed, STILL } from './core/rush.ts'
import { Wet } from './render/Wet.ts'

/** Part of the main file although the lowest tier does without: fetched on its own, it left a blank page whenever it got lost on the way. */
export default function Effects({ tier }: { tier: Quality }) {
  const high = tier !== 'medium'
  const ultra = tier === 'ultra'
  const camera = useThree((s) => s.camera)
  const grade = useMemo(() => new Grade(), [])
  const clouds = useMemo(() => new Clouds(ultra ? 0.6 : high ? 0.45 : 0.4, ultra ? 40 : 24), [high, ultra])
  useEffect(() => () => clouds.dispose(), [clouds])
  const wet = useMemo(() => new Wet(ultra ? 32 : high ? 26 : 18), [high, ultra])
  useEffect(() => () => wet.dispose(), [wet])
  const blur = useUi((s) => s.blur)
  const focus = useUi((s) => s.focus)
  const rushing = useUi((s) => s.rush > 0) && !STILL
  const lens = useMemo(() => (blur || focus || rushing ? new Lens(blur, focus) : null), [blur, focus, rushing])
  useEffect(() => () => lens?.dispose(), [lens])
  useFrame(() => {
    if (!lens) return
    lens.rush = rushing ? speed.smear : 0
    lens.saddle = speed.saddle
  })
  // The composer does not hand its camera to single effects.
  useEffect(() => {
    clouds.mainCamera = wet.mainCamera = camera
    if (lens) lens.mainCamera = camera
  }, [camera, clouds, wet, lens])
  return (
    <EffectComposer multisampling={high ? 4 : 0} enableNormalPass={false}>
      {high ? <N8AO halfRes={!ultra} quality={ultra ? 'high' : 'medium'} aoRadius={1.3} distanceFalloff={0.6} intensity={2.4} color="#0b0c10" /> : <></>}
      <primitive object={wet} />
      <primitive object={clouds} />
      {lens ? <primitive object={lens} /> : <></>}
      <Bloom intensity={0.16} luminanceThreshold={1.4} luminanceSmoothing={0.5} mipmapBlur levels={5} radius={0.78} />
      <primitive object={grade} />
      <Vignette offset={0.3} darkness={0.2} />
      {high ? <></> : <SMAA />}
    </EffectComposer>
  )
}
