import { useEffect } from 'react'
import { Outlet } from 'react-router-dom'
import useSettingsStore from '../../store/settingsStore'
import logoLandscape from '../../assets/logo-landscape-rpanel.webp'
import BackendOffline from '../BackendOffline'

function AuthLayout() {
  const appName = useSettingsStore((s) => s.appName)
  const logo = useSettingsStore((s) => s.logo)
  const backendOnline = useSettingsStore((s) => s.backendOnline)
  const fetchSettings = useSettingsStore((s) => s.fetchSettings)

  useEffect(() => {
    if (backendOnline) return
    const interval = setInterval(fetchSettings, 5000)
    return () => clearInterval(interval)
  }, [backendOnline, fetchSettings])

  if (!backendOnline) return <BackendOffline />

  return (
    <div className="app-bg flex min-h-screen flex-col">
      <div className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="rise w-full max-w-[420px] border border-surface-border bg-surface-card p-8">
          <img src={logo || logoLandscape} alt={appName} className="-ml-2 mb-7 h-12 w-auto max-w-full object-contain" />
          <Outlet />
        </div>
      </div>
    </div>
  )
}

export default AuthLayout
