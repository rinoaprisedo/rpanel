// Ready-made color packages: a base (primary) color paired with a sidebar color.
// The first entry is the app default.
export const THEMES = [
  // Paper: ink black on warm paper, green only as a small accent.
  { id: 'paper', name: 'Paper', primary: '#0a0a0a', sidebar: '#fbfbf8', primaryDark: '#f3f2ee', sidebarDark: '#272725' },
  // RPanel's original brand red.
  { id: 'rpanel', name: 'RPanel Red', primary: '#de0202', sidebar: '#ffffff', primaryDark: '#e74949', sidebarDark: '#252524' },
  { id: 'neon', name: 'Neon', primary: '#5f9d0b', sidebar: '#161a19', primaryDark: '#c6f24e', sidebarDark: '#161a19' },
  { id: 'default', name: 'Crimson', primary: '#ec4141', sidebar: '#000000' },
  { id: 'ocean', name: 'Ocean', primary: '#2563eb', sidebar: '#0f172a' },
  { id: 'forest', name: 'Forest', primary: '#059669', sidebar: '#0b2b22' },
  { id: 'violet', name: 'Violet', primary: '#7c3aed', sidebar: '#1e1b4b' },
  { id: 'sunset', name: 'Sunset', primary: '#ea580c', sidebar: '#1c1917' },
  { id: 'teal', name: 'Slate Teal', primary: '#0f766e', sidebar: '#1f2d30' },
  { id: 'rose', name: 'Rose Light', primary: '#e11d48', sidebar: '#ffffff' },
  { id: 'sky', name: 'Sky Light', primary: '#2563eb', sidebar: '#ffffff' },
]

// Each theme carries a light-mode and a dark-mode pair; unless a theme says
// otherwise the dark pair is the same as the light one.
export const withDark = (t) => ({ ...t, primaryDark: t.primaryDark ?? t.primary, sidebarDark: t.sidebarDark ?? t.sidebar })

export const DEFAULT_THEME = withDark(THEMES[0])

const same = (a, b) => (a || '').toLowerCase() === (b || '').toLowerCase()

export const findTheme = (c) =>
  THEMES.map(withDark).find(
    (t) => same(t.primary, c.primary) && same(t.sidebar, c.sidebar) && same(t.primaryDark, c.primaryDark) && same(t.sidebarDark, c.sidebarDark),
  )

// Reads the color settings ({ key: value } map from the API) into the store's shape.
// A panel that only has its own primary_color (saved before sidebar/dark colors existed)
// keeps that color: the sidebar follows the theme and dark mode derives a lighter shade.
export function colorsFromSettings(map) {
  const primaryColor = map.primary_color || DEFAULT_THEME.primary
  const isDefault = same(primaryColor, DEFAULT_THEME.primary)
  return {
    primaryColor,
    sidebarColor: map.sidebar_color ?? (isDefault ? DEFAULT_THEME.sidebar : ''),
    primaryColorDark: map.primary_color_dark || (isDefault ? DEFAULT_THEME.primaryDark : null),
    sidebarColorDark: map.sidebar_color_dark ?? (isDefault ? DEFAULT_THEME.sidebarDark : ''),
  }
}
