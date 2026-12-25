import { create } from 'zustand'
import useSettingsStore from './settingsStore'

const KEY = 'rpanel-theme'

// An explicit choice wins; otherwise light (ink on paper).
const initial = () => {
  try {
    const saved = localStorage.getItem(KEY)
    if (saved === 'dark' || saved === 'light') return saved
  } catch {
    // storage can be blocked; fall back to the default
  }
  return 'light'
}

// The brand color is recomputed on every switch because dark mode uses a lighter shade of it.
const apply = (theme) => {
  document.documentElement.classList.toggle('dark', theme === 'dark')
  useSettingsStore.getState().applyBrand()
}

const useThemeStore = create((set, get) => ({
  theme: initial(),
  setTheme: (theme) => {
    try {
      localStorage.setItem(KEY, theme)
    } catch {
      // the theme then lasts for this session only
    }
    apply(theme)
    set({ theme })
  },
  toggle: () => get().setTheme(get().theme === 'dark' ? 'light' : 'dark'),
}))

// Applied at import time, before React renders, so a reload does not flash the light theme.
apply(useThemeStore.getState().theme)

export default useThemeStore
