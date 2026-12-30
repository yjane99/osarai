import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router-dom'
import './index.css'
import { getSettings } from './lib/db'
import { setHaptics } from './lib/haptics'
import { ensureBaseData } from './lib/seed'
import { dismissSplash } from './lib/splash'
import { countVisits } from './lib/visits'
import { createAppRouter, routerReady } from './router'

/** Everything that happens once per launch lives here, outside React. */
async function start() {
  // Asks the browser not to clear study data when space runs low.
  void navigator.storage?.persist?.()
  // If storage is blocked, still open: the pages then explain what went wrong instead of an endless splash.
  await ensureBaseData().catch(console.error)
  void getSettings().then((settings) => setHaptics(settings.haptics)).catch(console.error)
  const router = createAppRouter()
  await routerReady(router)
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <RouterProvider router={router} />
    </StrictMode>,
  )
  dismissSplash()
  countVisits()
}

void start()
