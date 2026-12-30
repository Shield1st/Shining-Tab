import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { applyThemeTokens, type ResolvedThemeTokens } from './theme/themePresets'

const HINT_KEY = 'shining_wallpaper_hint'

try {
  const hint = JSON.parse(localStorage.getItem(HINT_KEY) || 'null') as
    | {
        avgColor?: string
        tone?: string
        isDark?: boolean
        tokens?: Partial<ResolvedThemeTokens>
      }
    | null
  if (hint?.avgColor) {
    document.documentElement.style.backgroundColor = hint.avgColor
  }
  if (hint?.tone === 'light' || hint?.tone === 'dark') {
    document.documentElement.dataset.tone = hint.tone
  }
  document.documentElement.classList.toggle('dark', Boolean(hint?.isDark))
  if (hint?.tokens && typeof hint.tokens === 'object') {
    applyThemeTokens(document.documentElement, hint.tokens)
  }
} catch {
  // Ignore malformed hints; the React tree applies the real tone after hydration.
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
