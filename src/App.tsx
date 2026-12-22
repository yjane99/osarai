import { NavLink, Outlet, ScrollRestoration } from 'react-router-dom'

const NAV_ITEMS = [
  { to: '/', label: 'Home', icon: 'M3 11c4-1 7-3 9-6 2 3 5 5 9 6M6 11v8h12v-8M12 19v-5' },
  { to: '/library', label: 'Library', icon: 'M12 7c-2-1.6-5-2-8-1.5V18c3-.5 6 0 8 1.500 2-1.500 5-2 8-1.500V5.500C17 5 14 5.400 12 7zM12 7v12.500' },
  { to: '/review', label: 'Review', icon: 'M8 8V4h12v12h-4M4 8h12v12H4z' },
  { to: '/stats', label: 'Stats', icon: 'M5 19v-6M12 19V5M19 19v-9' },
  { to: '/settings', label: 'Settings', icon: 'M4 8h8M16 8h4M14 6v4M4 16h4M12 16h8M10 14v4' },
]

export default function App() {
  return (
    <div className="app-shell">
      <Outlet />
      <nav className="nav">
        {NAV_ITEMS.map((item) => (
          <NavLink key={item.to} to={item.to} end={item.to === '/'}>
            <span className="nav-icon">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d={item.icon} />
              </svg>
            </span>
            {item.label}
          </NavLink>
        ))}
      </nav>
      <ScrollRestoration />
    </div>
  )
}
