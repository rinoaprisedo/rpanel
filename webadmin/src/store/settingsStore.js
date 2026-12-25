import { create } from 'zustand'
import { getPublicSettings } from '../api/settings'
import { fileURL } from '../utils/url'
import { applyPrimaryColor, applySidebarColor } from '../utils/color'
import { DEFAULT_THEME, colorsFromSettings } from '../utils/themes'

// Paints the brand colors for the mode that is currently on screen. Dark mode
// uses its own picked pair; without one it falls back to a lightened light color.
const paint = ({ primaryColor, sidebarColor, primaryColorDark, sidebarColorDark }) => {
  const dark = document.documentElement.classList.contains('dark')
  if (dark && primaryColorDark) applyPrimaryColor(primaryColorDark, true)
  else applyPrimaryColor(primaryColor)
  applySidebarColor(dark ? sidebarColorDark : sidebarColor)
}

const useSettingsStore = create((set, get) => ({
  appName: 'RPanel',
  logo: null,
  favicon: null,
  // Light-mode pair and dark-mode pair (null dark primary = a lighter shade of the light one,
  // empty sidebar = the theme's own sidebar color).
  primaryColor: DEFAULT_THEME.primary,
  sidebarColor: DEFAULT_THEME.sidebar,
  primaryColorDark: DEFAULT_THEME.primaryDark,
  sidebarColorDark: DEFAULT_THEME.sidebarDark,
  // Assumed reachable until the first check completes, so we don't flash the
  // offline screen before fetchSettings has had a chance to run.
  backendOnline: true,
  // Branding only — uses the unauthenticated /settings/public endpoint so it
  // resolves correctly on the login page too, not just after signing in.
  fetchSettings: async () => {
    try {
      const res = await getPublicSettings()
      // GET /settings/public returns a { key: value } map directly, not an array.
      const map = res.data || {}
      const colors = colorsFromSettings(map)
      paint(colors)
      set({
        appName: map.app_name || 'RPanel',
        logo: fileURL(map.app_logo),
        favicon: fileURL(map.app_favicon),
        ...colors,
        backendOnline: true,
      })
    } catch (err) {
      // No response at all (connection refused/timeout) means the backend is
      // down — an HTTP error response still means the server is reachable.
      if (!err.response) {
        set({ backendOnline: false })
      }
    }
  },
  // Re-applies the stored colors, e.g. after switching light/dark.
  applyBrand: () => paint(get()),
  // Live preview while editing in Settings: store the color, repaint the active mode.
  setColors: (patch) => {
    set(patch)
    paint(get())
  },
}))

export default useSettingsStore
