import type { Sample } from './synth.ts'

/** Drawn samples, wrapped for playback. */
export type Sounds = Record<string, { buffer: AudioBuffer; end: number }>

export function wrap(samples: Record<string, Sample>): Sounds {
  return Object.fromEntries(Object.entries(samples).map(([name, s]) => {
    const buffer = new AudioBuffer({ length: s.data[0].length, numberOfChannels: s.data.length, sampleRate: s.rate })
    s.data.forEach((d, c) => buffer.copyToChannel(d, c))
    return [name, { buffer, end: s.end / s.rate }]
  }))
}

export function loopNode(ctx: BaseAudioContext, sounds: Sounds, name: string): AudioBufferSourceNode {
  const { buffer, end } = sounds[name]
  return new AudioBufferSourceNode(ctx, { buffer, loop: true, loopEnd: end })
}
