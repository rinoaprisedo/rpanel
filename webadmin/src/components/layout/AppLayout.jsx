import { Outlet, useLocation } from 'react-router-dom'
import Sidebar from './Sidebar'
import Navbar from './Navbar'
import Footer from './Footer'
import PanelSslBanner from './PanelSslBanner'

function AppLayout() {
  const { pathname } = useLocation()
  return (
    <div className="app-bg min-h-screen">
      <Sidebar />
      <div className="flex min-h-screen flex-col lg:pl-[240px]">
        <Navbar />
        <PanelSslBanner />
        <main key={pathname} className="rise flex-1 p-4 pb-16 md:px-[28px] md:pb-16 md:pt-5">
          <Outlet />
        </main>
        <Footer />
      </div>
    </div>
  )
}

export default AppLayout
