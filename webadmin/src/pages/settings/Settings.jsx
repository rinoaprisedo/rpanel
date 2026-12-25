import { Navigate, useSearchParams } from 'react-router-dom'
import Tabs from '../../components/ui/Tabs'
import PanelSsl from './PanelSsl'
import Timezone from './Timezone'
import { useEffect, useState, useMemo } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { Check } from 'lucide-react'
import Input from '../../components/ui/Input'
import Button from '../../components/ui/Button'
import Skeleton from '../../components/ui/Skeleton'
import FileUpload from '../../components/ui/FileUpload'
import { Menubar, MenubarLabel } from '../../components/ui/Menubar'
import { getSettings, updateSettings, uploadSetting } from '../../api/settings'
import { fileURL } from '../../utils/url'
import { cn } from '../../utils/cn'
import { THEMES, findTheme, withDark, DEFAULT_THEME, colorsFromSettings } from '../../utils/themes'
import usePageActions from '../../hooks/usePageActions'
import useSettingsStore from '../../store/settingsStore'

const tabs = ['General', 'Appearance', 'Timezone', 'Panel SSL', 'Maintenance']

const isHex = (v) => /^#[0-9a-f]{6}$/i.test(v)

function ColorInput({ label, hint, value, onChange, placeholder, onReset }) {
  return (
    <div>
      <p className="mb-2 font-mono text-[11px] text-text-tertiary">{label}</p>
      <div className="flex items-center gap-3">
        <input
          type="color"
          value={isHex(value) ? value : '#ffffff'}
          onChange={(e) => onChange(e.target.value)}
          className="h-10 w-14 cursor-pointer rounded-md border border-surface-border bg-transparent p-1"
          aria-label={`${label} picker`}
        />
        <Input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="w-32 uppercase"
          maxLength={7}
        />
        {onReset && (
          <Button variant="secondary" onClick={onReset}>
            Reset
          </Button>
        )}
      </div>
      <p className="mt-1 text-xs text-text-tertiary">{hint}</p>
    </div>
  )
}

function ThemeCard({ theme, active, onSelect }) {
  const light = ['#ffffff', '#fbfbf8'].includes(theme.sidebar.toLowerCase())
  return (
    <button
      type="button"
      onClick={() => onSelect(theme)}
      className={cn(
        'group relative overflow-hidden border bg-surface-card text-left transition-all hover:border-surface-border-hover',
        active ? 'border-primary' : 'border-surface-border',
      )}
    >
      <div className="flex h-20 bg-surface-bg">
        <div
          className={cn('flex w-1/3 flex-col gap-1.5 p-2', light && 'border-r border-surface-border')}
          style={{ backgroundColor: theme.sidebar }}
        >
          <span className="h-1.5 w-8" style={{ backgroundColor: light ? '#cbd5e1' : 'rgba(255,255,255,.35)' }} />
          <span className="h-3 rounded-md" style={{ backgroundColor: theme.primary }} />
          <span className="h-1.5 w-6" style={{ backgroundColor: light ? '#e2e8f0' : 'rgba(255,255,255,.2)' }} />
        </div>
        <div className="flex flex-1 flex-col gap-1.5 p-2">
          <span className="h-1.5 w-10 bg-text-tertiary/40" />
          <span className="h-6 rounded-md border border-surface-border bg-surface-card" />
          <span className="ml-auto h-3 w-8 rounded-md" style={{ backgroundColor: theme.primary }} />
        </div>
      </div>
      <div className="flex items-center justify-between gap-2 px-3 py-2">
        <span className="truncate text-[13px] font-medium text-text-primary">{theme.name}</span>
        <span className="flex shrink-0 -space-x-1">
          <span className="h-4 w-4 border border-surface-card" style={{ backgroundColor: theme.primary }} />
          <span className="h-4 w-4 border border-surface-border" style={{ backgroundColor: theme.sidebar }} />
        </span>
      </div>
      {active && (
        <span className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center bg-primary text-on-primary">
          <Check size={12} />
        </span>
      )}
    </button>
  )
}

function Settings() {
  const [params] = useSearchParams()
  const [tab, setTab] = useState({ 'panel-ssl': 'Panel SSL' }[params.get('tab')] || 'General')
  const [appName, setAppName] = useState('')
  const [maintenance, setMaintenance] = useState(false)
  const [logoPreview, setLogoPreview] = useState(null)
  const [faviconPreview, setFaviconPreview] = useState(null)
  const [colors, setColorsInput] = useState({
    primary: DEFAULT_THEME.primary,
    sidebar: DEFAULT_THEME.sidebar,
    primaryDark: DEFAULT_THEME.primaryDark,
    sidebarDark: DEFAULT_THEME.sidebarDark,
  })
  const queryClient = useQueryClient()
  const setColorsLive = useSettingsStore((s) => s.setColors)

  const { data, isLoading } = useQuery({ queryKey: ['settings'], queryFn: getSettings })

  useEffect(() => {
    if (data?.data) {
      // GET /settings returns a { key: value } map directly, not an array.
      const map = data.data
      setAppName(map.app_name || '')
      setMaintenance(map.maintenance_mode === 'true' || map.maintenance_mode === true)
      setLogoPreview(fileURL(map.app_logo))
      setFaviconPreview(fileURL(map.app_favicon))
      const c = colorsFromSettings(map)
      setColorsInput({
        primary: c.primaryColor,
        sidebar: c.sidebarColor,
        primaryDark: c.primaryColorDark || c.primaryColor,
        sidebarDark: c.sidebarColorDark,
      })
    }
  }, [data])

  const activeTheme = findTheme(colors)

  // Keeps the typed value in the form; previews it live once it is a valid color.
  const changeColor = (key, storeKey) => (hex) => {
    setColorsInput((c) => ({ ...c, [key]: hex }))
    if (isHex(hex) || (key.startsWith('sidebar') && hex === '')) setColorsLive({ [storeKey]: hex })
  }

  const selectTheme = (t) => {
    const full = withDark(t)
    setColorsInput({ primary: full.primary, sidebar: full.sidebar, primaryDark: full.primaryDark, sidebarDark: full.sidebarDark })
    // live preview across the app before saving
    setColorsLive({
      primaryColor: full.primary,
      sidebarColor: full.sidebar,
      primaryColorDark: full.primaryDark,
      sidebarColorDark: full.sidebarDark,
    })
  }

  const saveColors = () => {
    if (!isHex(colors.primary) || !isHex(colors.primaryDark)) return toast.error('Base colors must be hex values like #0a0a0a')
    if ((colors.sidebar !== '' && !isHex(colors.sidebar)) || (colors.sidebarDark !== '' && !isHex(colors.sidebarDark))) {
      return toast.error('Sidebar colors must be hex values or empty')
    }
    saveMutation.mutate({
      primary_color: colors.primary,
      sidebar_color: colors.sidebar,
      primary_color_dark: colors.primaryDark,
      sidebar_color_dark: colors.sidebarDark,
    })
  }

  const saveMutation = useMutation({
    mutationFn: updateSettings,
    onSuccess: () => {
      toast.success('Settings saved')
      queryClient.invalidateQueries({ queryKey: ['settings'] })
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Save failed'),
  })

  const uploadMutation = useMutation({
    mutationFn: uploadSetting,
    onSuccess: () => {
      toast.success('File uploaded')
      queryClient.invalidateQueries({ queryKey: ['settings'] })
    },
    onError: (err) => toast.error(err.response?.data?.message || 'Upload failed'),
  })

  const handleFileChange = (key) => (file) => {
    const formData = new FormData()
    formData.append('file', file)
    formData.append('target', key)
    uploadMutation.mutate(formData)
    const reader = new FileReader()
    reader.onload = () => (key === 'app_logo' ? setLogoPreview(reader.result) : setFaviconPreview(reader.result))
    reader.readAsDataURL(file)
  }

  usePageActions(
    useMemo(
      () => (
        <Menubar>
          <MenubarLabel>Settings</MenubarLabel>
        </Menubar>
      ),
      [],
    ),
  )

  if (params.get('tab') === 'rpanel-update') return <Navigate to="/updates?tab=rpanel" replace /> // moved to the Updates page
  if (isLoading) return <Skeleton className="h-96 w-full" />

  return (
    <div className="space-y-4">
      <Tabs tabs={tabs} value={tab} onChange={setTab} />

      <div className="rounded-lg border border-surface-border bg-surface-card p-6">
        {tab === 'General' && (
          <div className="max-w-md space-y-4">
            <Input label="App Name" value={appName} onChange={(e) => setAppName(e.target.value)} />
            <Button onClick={() => saveMutation.mutate({ app_name: appName })} disabled={saveMutation.isPending}>
              Save
            </Button>
          </div>
        )}

        {tab === 'Appearance' && (
          <div className="max-w-3xl space-y-6">
            <div className="grid gap-4 sm:grid-cols-2">
            <FileUpload
              label="Logo"
              hint="PNG, JPEG or WebP"
              accept="image/png,image/jpeg,image/webp"
              preview={logoPreview}
              onFileSelect={handleFileChange('app_logo')}
              previewClassName="h-16 w-16"
            />
            <FileUpload
              label="Favicon"
              hint="PNG, JPEG or WebP"
              accept="image/png,image/jpeg,image/webp"
              preview={faviconPreview}
              onFileSelect={handleFileChange('app_favicon')}
              previewClassName="h-16 w-16"
            />
            </div>
            <div className="space-y-5 border-t border-surface-border pt-5">
              <div>
                <p className="mb-1 text-sm font-medium text-text-primary">Theme</p>
                <p className="text-xs text-text-tertiary">Pick a color package or set the colors yourself. Previewed instantly; click Save Theme to keep it.</p>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {THEMES.map((t) => (
                  <ThemeCard key={t.id} theme={t} active={activeTheme?.id === t.id} onSelect={selectTheme} />
                ))}
              </div>
              <div className="border-t border-surface-border pt-5">
                <p className="mb-1 text-sm font-medium text-text-primary">Custom colors</p>
                <p className="mb-4 text-xs text-text-tertiary">Set a separate pair for light and dark mode. The app previews the mode you are currently in.</p>
                <div className="space-y-6">
                  {[
                    { mode: 'Light mode', primary: 'primary', sidebar: 'sidebar', pk: 'primaryColor', sk: 'sidebarColor' },
                    { mode: 'Dark mode', primary: 'primaryDark', sidebar: 'sidebarDark', pk: 'primaryColorDark', sk: 'sidebarColorDark' },
                  ].map((m) => (
                    <div key={m.mode}>
                      <p className="mb-3 font-mono text-[11px] text-text-tertiary">{m.mode}</p>
                      <div className="grid gap-5 sm:grid-cols-2">
                        <ColorInput
                          label="Base color"
                          hint="Buttons, links, highlights and accents."
                          value={colors[m.primary]}
                          onChange={changeColor(m.primary, m.pk)}
                          placeholder="#000000"
                        />
                        <ColorInput
                          label="Sidebar color"
                          hint="Text and hover shades adjust automatically. Empty = theme default."
                          value={colors[m.sidebar]}
                          onChange={changeColor(m.sidebar, m.sk)}
                          placeholder="Default"
                          onReset={() => changeColor(m.sidebar, m.sk)('')}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <Button onClick={saveColors} disabled={saveMutation.isPending}>
                Save Theme
              </Button>
            </div>
          </div>
        )}

        {tab === 'Timezone' && <Timezone />}

        {tab === 'Panel SSL' && <PanelSsl />}

        {tab === 'Maintenance' && (
          <div className="max-w-md space-y-4">
            <label className="flex items-center gap-3">
              <input
                type="checkbox"
                checked={maintenance}
                onChange={(e) => setMaintenance(e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
              <span className="text-sm text-text-primary">Enable maintenance mode</span>
            </label>
            <Button
              onClick={() => saveMutation.mutate({ maintenance_mode: maintenance })}
              disabled={saveMutation.isPending}
            >
              Save
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}

export default Settings
