import { useEffect, useState } from 'react'
import {
  Bell,
  ChartNoAxesColumn,
  ChevronDown,
  CreditCard,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  ReceiptText,
  Search,
  Settings,
  Smartphone,
  Users,
  Wifi,
  X,
} from 'lucide-react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import type { LucideIcon } from 'lucide-react'
import { useAuth } from '../context/AuthContext.tsx'
import { AlertsProvider, useAlerts } from '../context/AlertsContext.tsx'
import '../App.css'

const navigation: { label: string; path: string; icon: LucideIcon }[] = [
  { label: 'Dashboard', path: '/', icon: LayoutDashboard },
  { label: 'Subscribers', path: '/subscribers', icon: Users },
  { label: 'Devices', path: '/devices', icon: Smartphone },
  { label: 'Payments', path: '/payments', icon: CreditCard },
  { label: 'Billing', path: '/billing', icon: ReceiptText },
  { label: 'Alerts', path: '/alerts', icon: Bell },
  { label: 'Reports', path: '/reports', icon: ChartNoAxesColumn },
  { label: 'Settings', path: '/settings', icon: Settings },
]

function getInitialTheme() {
  return localStorage.getItem('konekta-theme') === 'dark'
}

export default function AppShell() {
  return (
    <AlertsProvider>
      <AppShellContent />
    </AlertsProvider>
  )
}

function AppShellContent() {
  const { user, signOut } = useAuth()
  const { activeCount } = useAlerts()
  const navigate = useNavigate()
  const [darkMode, setDarkMode] = useState(getInitialTheme)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const [signOutError, setSignOutError] = useState('')

  useEffect(() => {
    document.documentElement.dataset.theme = darkMode ? 'dark' : 'light'
    localStorage.setItem('konekta-theme', darkMode ? 'dark' : 'light')
  }, [darkMode])

  const displayName =
    (typeof user?.user_metadata.full_name === 'string' && user.user_metadata.full_name) ||
    (user?.email ? user.email.split('@')[0] : 'Admin')
  const initial = displayName.trim().charAt(0).toUpperCase() || 'A'

  async function handleSignOut() {
    setSignOutError('')
    const { error } = await signOut()
    if (error) {
      setSignOutError(error.message)
      return
    }
    navigate('/login', { replace: true })
  }

  return (
    <div className="app-shell">
      {drawerOpen && (
        <button
          aria-label="Close navigation"
          className="drawer-backdrop"
          onClick={() => setDrawerOpen(false)}
          type="button"
        />
      )}
      <aside className={`sidebar${drawerOpen ? ' sidebar-open' : ''}`}>
        <NavLink aria-label="Konekta home" className="brand" to="/">
          <span className="brand-mark"><Wifi aria-hidden="true" size={18} /></span>
          <span>Konekta</span>
        </NavLink>

        <nav aria-label="Main navigation" className="side-nav">
          {navigation.map(({ label, path, icon: Icon }) => (
            <NavLink
              className={({ isActive }) => `nav-link${isActive ? ' nav-link-active' : ''}`}
              end={path === '/'}
              key={path}
              onClick={() => setDrawerOpen(false)}
              to={path}
            >
              <Icon aria-hidden="true" size={16} strokeWidth={1.8} />
              <span>{label}</span>
              {label === 'Alerts' && activeCount > 0 && (
                <span className="nav-badge">{activeCount}</span>
              )}
            </NavLink>
          ))}
        </nav>

        <button
          aria-checked={darkMode}
          className="theme-toggle"
          onClick={() => setDarkMode((enabled) => !enabled)}
          role="switch"
          type="button"
        >
          <Moon aria-hidden="true" size={16} />
          <span>Dark mode</span>
          <span className={`switch-track${darkMode ? ' switch-on' : ''}`}>
            <span className="switch-thumb" />
          </span>
        </button>
        <button className="mobile-close" onClick={() => setDrawerOpen(false)} type="button">
          <X aria-hidden="true" size={18} />
          <span className="sr-only">Close navigation</span>
        </button>
      </aside>

      <div className="shell-main">
        <header className="topbar">
          <button
            aria-label="Open navigation"
            className="menu-button"
            onClick={() => setDrawerOpen(true)}
            type="button"
          >
            <Menu aria-hidden="true" size={20} />
          </button>
          <label className="global-search">
            <Search aria-hidden="true" size={16} />
            <input aria-label="Search" placeholder="Search name or MAC address" type="search" />
          </label>
          <div className="topbar-actions">
            <button
              aria-label={activeCount > 0 ? `Notifications, ${activeCount} active alerts` : 'Notifications'}
              className="notification-button"
              onClick={() => navigate('/alerts')}
              type="button"
            >
              <Bell aria-hidden="true" size={17} />
              {activeCount > 0 && <span className="notification-dot" />}
            </button>
            <div className="user-menu-wrap">
              <button
                aria-expanded={userMenuOpen}
                className="user-menu-button"
                onClick={() => setUserMenuOpen((open) => !open)}
                type="button"
              >
                <span className="user-avatar">{initial}</span>
                <span className="user-copy">
                  <strong>{displayName}</strong>
                  <small>Owner</small>
                </span>
                <ChevronDown aria-hidden="true" size={14} />
              </button>
              {userMenuOpen && (
                <div className="user-menu">
                  <button onClick={handleSignOut} type="button">
                    <LogOut aria-hidden="true" size={15} />
                    Sign out
                  </button>
                  {signOutError && <p role="alert">{signOutError}</p>}
                </div>
              )}
            </div>
          </div>
        </header>
        <main className="main-content"><Outlet /></main>
      </div>
    </div>
  )
}
