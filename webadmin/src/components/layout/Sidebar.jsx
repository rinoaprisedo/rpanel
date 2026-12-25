import { NavLink, useNavigate } from 'react-router-dom'
import logoLandscape from '../../assets/logo-landscape-rpanel.webp'
import { useQuery } from '@tanstack/react-query'
import * as Icons from 'lucide-react'
import { LayoutGrid, X, Sun, Moon, LogOut, ShieldCheck } from 'lucide-react'
import toast from 'react-hot-toast'
import { getMenus } from '../../api/menus'
import useSidebarStore from '../../store/sidebarStore'
import useSettingsStore from '../../store/settingsStore'
import useAuthStore from '../../store/authStore'
import useThemeStore from '../../store/themeStore'
import { logout as logoutApi } from '../../api/auth'
import usePermission from '../../hooks/usePermission'
import { getInstalled as getFail2banInstalled } from '../../api/fail2ban'
import { getInstalled as getSupervisorInstalled } from '../../api/supervisor'
import UpdateNotice from './UpdateNotice'

function iconFor(name) {
  return Icons[name] || LayoutGrid
}

const footBtn =
  'flex h-8 flex-1 items-center justify-center gap-1.5 border border-[rgb(var(--c-sidebar-border))] text-xs font-medium text-sidebar-text transition-colors'

function Sidebar() {
  const isCollapsed = useSidebarStore((s) => s.isCollapsed)
  const toggle = useSidebarStore((s) => s.toggle)
  const close = useSidebarStore((s) => s.close)
  const appName = useSettingsStore((s) => s.appName)
  const logo = useSettingsStore((s) => s.logo)
  const user = useAuthStore((s) => s.user)
  const logout = useAuthStore((s) => s.logout)
  const theme = useThemeStore((s) => s.theme)
  const toggleTheme = useThemeStore((s) => s.toggle)
  const navigate = useNavigate()
  const { canView } = usePermission()

  const handleLogout = async () => {
    try {
      await logoutApi()
    } catch {
      // ignore network failure on logout
    }
    logout()
    toast.success('Logged out')
    navigate('/login')
  }

  // Menus that only make sense once an App Store app is installed (hidden until then).
  const f2bAllowed = canView('fail2ban')
  const { data: f2b } = useQuery({
    queryKey: ['fail2ban', 'installed'], queryFn: getFail2banInstalled, enabled: f2bAllowed, staleTime: 30 * 1000, refetchInterval: 60 * 1000, retry: false,
  })
  const supAllowed = canView('supervisor')
  const { data: sup } = useQuery({
    queryKey: ['supervisor', 'installed'], queryFn: getSupervisorInstalled, enabled: supAllowed, staleTime: 30 * 1000, refetchInterval: 60 * 1000, retry: false,
  })
  const needsApp = (menu) => {
    if (menu.path === 'fail2ban') return !!f2b?.data?.installed
    if (menu.path === 'supervisor') return !!sup?.data?.installed
    return true
  }

  const { data } = useQuery({
    queryKey: ['menus', 'tree'],
    queryFn: () => getMenus({ is_active: true }),
    staleTime: 5 * 60 * 1000,
  })

  // /menus returns sections with a nested `menus` array already grouped server-side
  const sections = (() => {
    const raw = data?.data
    if (!raw) return []
    if (Array.isArray(raw)) return raw
    return raw.sections || []
  })()

  return (
    <>
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[240px] flex-col border-r border-[rgb(var(--c-sidebar-border))] bg-sidebar-bg transition-transform duration-200 ${
          isCollapsed ? '-translate-x-full lg:translate-x-0' : 'translate-x-0'
        }`}
      >
        <div className="relative flex h-[64px] items-center border-b border-[rgb(var(--c-sidebar-border))] px-4">
          <img src={logo || logoLandscape} alt={appName} className="h-11 max-w-full object-contain" />
          <button onClick={toggle} aria-label="Close menu" className="absolute right-4 text-sidebar-text lg:hidden">
            <X size={20} />
          </button>
        </div>
        <nav className="flex-1 overflow-y-auto px-3 py-3">
          {sections.map((section) => {
            const visibleMenus = (section.menus || []).filter((menu) => (canView(menu.path) || canView(menu.name)) && needsApp(menu))
            if (visibleMenus.length === 0) return null

            return (
              <div key={section.id || section.uuid || section.name} className="mb-4">
                <div className="mb-1 flex items-center gap-2 px-2 py-2 font-mono text-[11px] text-[rgb(var(--c-sidebar-muted))]">
                  {section.name}
                </div>
                {visibleMenus.map((menu) => {
                  const Icon = iconFor(menu.icon)
                  return (
                    <NavLink
                      key={menu.id || menu.uuid}
                      to={menu.path}
                      onClick={close}
                      className={({ isActive }) =>
                        `relative mb-px flex h-[38px] items-center gap-3 px-[10px] text-[14px] transition-colors duration-100 ${
                          isActive
                            ? 'bg-sidebar-active font-medium text-on-primary before:absolute before:inset-y-0 before:left-0 before:w-[3px] before:bg-accent'
                            : 'text-sidebar-text hover:bg-[rgb(var(--c-sidebar-hover))] hover:text-[rgb(var(--c-sidebar-title))]'
                        }`
                      }
                    >
                      <Icon size={16} strokeWidth={1.7} />
                      {menu.name}
                    </NavLink>
                  )
                })}
              </div>
            )
          })}
        </nav>
        <div className="flex flex-col gap-2.5 border-t border-[rgb(var(--c-sidebar-border))] px-4 py-3">
          <div className="hidden lg:block lg:empty:hidden">
            <UpdateNotice block />
          </div>
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center bg-primary font-mono text-[13px] text-on-primary">
              {(user?.name || 'U').charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[13px] font-medium leading-tight text-[rgb(var(--c-sidebar-title))]" title={user?.name}>
                {user?.name || 'User'}
              </div>
              <div className="truncate font-mono text-[11px] leading-snug text-[rgb(var(--c-sidebar-muted))]" title={user?.email}>
                {user?.email}
              </div>
            </div>
            <button
              onClick={() => { close(); navigate('/security') }}
              aria-label="Account security"
              title="Account security"
              className="flex h-8 w-8 shrink-0 items-center justify-center border border-[rgb(var(--c-sidebar-border))] text-sidebar-text transition-colors hover:bg-[rgb(var(--c-sidebar-hover))] hover:text-[rgb(var(--c-sidebar-title))]"
            >
              <ShieldCheck size={15} strokeWidth={1.7} />
            </button>
          </div>
          <div className="flex gap-2">
            <button
              onClick={toggleTheme}
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className={`${footBtn} hover:bg-[rgb(var(--c-sidebar-hover))] hover:text-[rgb(var(--c-sidebar-title))]`}
            >
              {theme === 'dark' ? <Sun size={15} strokeWidth={1.7} /> : <Moon size={15} strokeWidth={1.7} />}
              {theme === 'dark' ? 'Light' : 'Dark'}
            </button>
            <button onClick={handleLogout} className={`${footBtn} hover:bg-danger/15 hover:text-danger`}>
              <LogOut size={15} strokeWidth={1.7} />
              Logout
            </button>
          </div>
          <div className="text-center font-mono text-[10px] text-[rgb(var(--c-sidebar-muted))]">
            Develop by{' '}
            <a href="https://rinoaprisedo.com" target="_blank" rel="noopener noreferrer" className="hover:underline">
              rinoaprisedo.com
            </a>
          </div>
        </div>
      </aside>
      {!isCollapsed && (
        <div className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={toggle} />
      )}
    </>
  )
}

export default Sidebar
