import { Bloom, EffectComposer, HueSaturation, N8AO, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'

/** Fetched on its own, because the lowest tier does without and phones should not have to download it. */
export default function Effects({ high }: { high: boolean }) {
  return (
    <EffectComposer multisampling={high ? 4 : 0} enableNormalPass={false}>
      {high ? <N8AO halfRes quality="medium" aoRadius={1.6} distanceFalloff={0.6} intensity={2} color="#1a1712" /> : <></>}
      <Bloom intensity={0.45} luminanceThreshold={1.05} luminanceSmoothing={0.35} mipmapBlur levels={4} radius={0.82} />
      <HueSaturation saturation={0.02} hue={0} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <Vignette offset={0.28} darkness={0.42} />
      {high ? <></> : <SMAA />}
    </EffectComposer>
  )
}
