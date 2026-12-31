import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

/** Three's loader brings along its own copies of the Draco decoder. The game serves the small one from public/draco. */
const oneDecoder: Plugin = {
  name: 'one-draco-decoder',
  apply: 'build',
  generateBundle(_, bundle) {
    for (const f in bundle) if (/draco_(decoder|wasm_wrapper)/.test(f)) delete bundle[f]
  },
}

export default defineConfig({
  plugins: [react(), oneDecoder],
  worker: { format: 'es' },
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
})
