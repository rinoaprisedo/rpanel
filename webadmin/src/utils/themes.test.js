import { describe, it, expect } from 'vitest'
import { colorsFromSettings, findTheme, DEFAULT_THEME } from './themes'

describe('colorsFromSettings', () => {
  it('uses the default package when nothing, or only the default color, is stored', () => {
    const expected = {
      primaryColor: DEFAULT_THEME.primary,
      sidebarColor: DEFAULT_THEME.sidebar,
      primaryColorDark: DEFAULT_THEME.primaryDark,
      sidebarColorDark: DEFAULT_THEME.sidebarDark,
    }
    expect(colorsFromSettings({})).toEqual(expected)
    expect(colorsFromSettings({ primary_color: DEFAULT_THEME.primary.toUpperCase() })).toMatchObject({ primaryColorDark: DEFAULT_THEME.primaryDark })
  })

  it('keeps a custom color saved before sidebar/dark colors existed', () => {
    expect(colorsFromSettings({ primary_color: '#2563eb' })).toEqual({
      primaryColor: '#2563eb', sidebarColor: '', primaryColorDark: null, sidebarColorDark: '',
    })
  })

  it('returns a fully saved theme as is', () => {
    const c = colorsFromSettings({ primary_color: '#de0202', sidebar_color: '#ffffff', primary_color_dark: '#e74949', sidebar_color_dark: '#252524' })
    expect(findTheme({ primary: c.primaryColor, sidebar: c.sidebarColor, primaryDark: c.primaryColorDark, sidebarDark: c.sidebarColorDark })?.id).toBe('rpanel')
  })
})
