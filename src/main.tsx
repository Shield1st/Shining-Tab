import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

const HINT_KEY = 'shining_wallpaper_hint'

try {
  const hint = JSON.parse(localStorage.getItem(HINT_KEY) || 'null') as
    | { avgColor?: string; tone?: string; isDark?: boolean }
    | null
  if (hint?.avgColor) {
    document.documentElement.style.backgroundColor = hint.avgColor
  }
  if (hint?.tone === 'light' || hint?.tone === 'dark') {
    document.documentElement.dataset.tone = hint.tone
  }
  document.documentElement.classList.toggle('dark', Boolean(hint?.isDark))
} catch {
  // Ignore malformed hints; the React tree applies the real tone after hydration.
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
