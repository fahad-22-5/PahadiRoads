import '@fontsource/mukta/latin-400.css'
import '@fontsource/mukta/latin-600.css'
import '@fontsource/yatra-one/latin-400.css'
import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import { Stumble } from './ui/Stumble.tsx'
import './style.css'

createRoot(document.getElementById('root')!).render(<Stumble><App /></Stumble>)
try {
  // It got here, so the next lost connection starts counting from nothing. See index.html.
  sessionStorage.removeItem('pahadi-start')
} catch {
  // Storage is switched off.
}
