'use client'

import { useEffect, useState } from 'react'
import { Moon, Sun } from 'lucide-react'

type Theme = 'dark' | 'light'

const COOKIE = 'sentinel-theme'

function readTheme(): Theme {
  if (typeof document === 'undefined') return 'dark'
  const match = document.cookie.match(/(?:^|; )sentinel-theme=(light|dark)/)
  if (match) return match[1] as Theme
  try {
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
  } catch {
    return 'dark'
  }
}

export function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme
  document.documentElement.style.colorScheme = theme
}

/** Applies the persisted theme on first paint (render-safe, no hydration mismatch). */
export function ThemeScript() {
  const script = `
    (function(){
      try {
        var m = document.cookie.match(/(?:^|; )sentinel-theme=(light|dark)/);
        var theme = m ? m[1] : (window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
        document.documentElement.dataset.theme = theme;
        document.documentElement.style.colorScheme = theme;
      } catch (e) {}
    })();
  `
  return <script dangerouslySetInnerHTML={{ __html: script }} />
}

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const [theme, setTheme] = useState<Theme>('dark')

  useEffect(() => {
    const next = readTheme()
    setTheme(next)
    applyTheme(next)
  }, [])

  function toggle() {
    const next: Theme = theme === 'dark' ? 'light' : 'dark'
    setTheme(next)
    applyTheme(next)
    document.cookie = `${COOKIE}=${next}; Max-Age=31536000; Path=/; SameSite=Lax`
  }

  const label = theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'

  return (
    <button type="button" className={compact ? 'icon-btn' : 'btn ghost sm'} onClick={toggle} aria-label={label} title={label}>
      {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
      {!compact && <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>}
    </button>
  )
}
