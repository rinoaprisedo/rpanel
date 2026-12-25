import { Menu } from 'lucide-react'
import useSidebarStore from '../../store/sidebarStore'
import usePageActionsStore from '../../store/pageActionsStore'
import UpdateNotice from './UpdateNotice'

function Navbar() {
  const toggleSidebar = useSidebarStore((s) => s.toggle)
  const pageActions = usePageActionsStore((s) => s.actions)
  const tableHosted = usePageActionsStore((s) => s.tableHosted)

  // On desktop the bar only exists to host page actions that no <Table> took over.
  const hasActions = !tableHosted && !!pageActions

  return (
    <header
      className={`sticky top-0 z-20 flex h-[64px] items-center justify-between gap-3 border-b border-surface-border bg-surface-bg/90 px-4 backdrop-blur-[10px] md:px-[28px] ${
        hasActions ? '' : 'lg:hidden'
      }`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <button
          onClick={toggleSidebar}
          aria-label="Open menu"
          className="shrink-0 border border-surface-border p-2 text-text-secondary transition-colors duration-100 hover:bg-surface-hover lg:hidden"
        >
          <Menu size={20} />
        </button>
        {pageActions && <div className={`min-w-0 ${tableHosted ? 'lg:hidden' : ''}`}>{pageActions}</div>}
      </div>
      {/* On desktop the notice sits in the sidebar. */}
      <div className="shrink-0 lg:hidden">
        <UpdateNotice />
      </div>
    </header>
  )
}

export default Navbar
