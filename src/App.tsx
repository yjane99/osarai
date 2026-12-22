import { useEffect, useLayoutEffect } from 'react'
import { NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { HomeScreen } from './screens/HomeScreen'
import { LibraryScreen } from './screens/LibraryScreen'
import { EntryScreen } from './screens/EntryScreen'
import { ReviewScreen } from './screens/ReviewScreen'
import { NotesScreen } from './screens/NotesScreen'
import { StatsScreen } from './screens/StatsScreen'
import { QuizScreen } from './screens/QuizScreen'
import { SettingsScreen } from './screens/SettingsScreen'
import { SourcesScreen } from './screens/SourcesScreen'
import { ListsScreen } from './screens/ListsScreen'

const NAV_ITEMS = [
  { to: '/', label: 'Home', icon: 'M3 11c4-1 7-3 9-6 2 3 5 5 9 6M6 11v8h12v-8M12 19v-5' },
  { to: '/library', label: 'Library', icon: 'M12 7c-2-1.6-5-2-8-1.5V18c3-.5 6 0 8 1.500 2-1.500 5-2 8-1.500V5.500C17 5 14 5.400 12 7zM12 7v12.500' },
  { to: '/review', label: 'Review', icon: 'M8 8V4h12v12h-4M4 8h12v12H4z' },
  { to: '/stats', label: 'Stats', icon: 'M5 19v-6M12 19V5M19 19v-9' },
  { to: '/settings', label: 'Settings', icon: 'M4 8h8M16 8h4M14 6v4M4 16h4M12 16h8M10 14v4' },
]

// The launch screen lives in index.html, so it can show before this code loads.
// It leaves as soon as the app is ready, or once the crow has landed. A tap skips the flight.
function dismissSplash() {
  const splash = document.getElementById('splash')
  if (!splash) return
  let removal = 0
  const leave = () => {
    splash.classList.add('done')
    removal = window.setTimeout(() => splash.remove(), 250)
  }
  const crow = splash.querySelector('.crow')
  const flight = splash.classList.contains('fly') ? crow?.getAnimations()[0] : undefined
  const remaining = flight ? Math.max(0, 2500 - Number(flight.currentTime ?? 0)) : 0
  const landing = window.setTimeout(leave, remaining)
  splash.addEventListener('click', leave, { once: true })
  return () => {
    window.clearTimeout(landing)
    window.clearTimeout(removal)
    splash.removeEventListener('click', leave)
  }
}

export default function App() {
  const { pathname } = useLocation()

  // Each screen opens at the top. The library restores its own position on Back.
  useLayoutEffect(() => {
    window.history.scrollRestoration = 'manual'
    window.scrollTo(0, 0)
  }, [pathname])

  useEffect(dismissSplash, [])

  useEffect(() => {
    if ('storage' in navigator && navigator.storage.persist) {
      void navigator.storage.persist()
    }
  }, [])

  return (
    <div className="app-shell">
      <Routes>
        <Route path="/" element={<HomeScreen />} />
        <Route path="/library" element={<LibraryScreen />} />
        <Route path="/entry/:id" element={<EntryScreen />} />
        <Route path="/review" element={<ReviewScreen />} />
        <Route path="/notes" element={<NotesScreen />} />
        <Route path="/lists" element={<ListsScreen />} />
        <Route path="/stats" element={<StatsScreen />} />
        <Route path="/stats/quiz/:id" element={<QuizScreen />} />
        <Route path="/settings" element={<SettingsScreen />} />
        <Route path="/sources" element={<SourcesScreen />} />
      </Routes>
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
    </div>
  )
}
