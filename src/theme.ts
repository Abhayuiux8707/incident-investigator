import { useEffect, useState } from 'react'

export type Theme = 'light' | 'dark'

// Light by default. The choice is remembered across reloads.
export function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => (localStorage.getItem('theme') as Theme) || 'light')
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
    localStorage.setItem('theme', theme)
  }, [theme])
  return [theme, setTheme] as const
}
