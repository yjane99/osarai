import { createBrowserRouter, type ShouldRevalidateFunctionArgs } from 'react-router-dom'
import App from './App'
import {
  entryLoader, homeLoader, libraryLoader, listsLoader, notesLoader, quizLoader, reviewLoader, settingsLoader, statsLoader,
} from './lib/loaders'
import { EntryScreen } from './screens/EntryScreen'
import { ErrorScreen } from './screens/ErrorScreen'
import { HomeScreen } from './screens/HomeScreen'
import { LibraryScreen } from './screens/LibraryScreen'
import { ListsScreen } from './screens/ListsScreen'
import { NotesScreen } from './screens/NotesScreen'
import { QuizScreen } from './screens/QuizScreen'
import { ReviewScreen } from './screens/ReviewScreen'
import { SettingsScreen } from './screens/SettingsScreen'
import { SourcesScreen } from './screens/SourcesScreen'
import { StatsScreen } from './screens/StatsScreen'

/** Switching tabs inside a page only changes the address, so there is nothing new to load. */
function unlessOnlySearchChanged({ currentUrl, nextUrl, defaultShouldRevalidate }: ShouldRevalidateFunctionArgs) {
  const sameTab = currentUrl.search === nextUrl.search
  return currentUrl.pathname === nextUrl.pathname && !sameTab ? false : defaultShouldRevalidate
}

export function createAppRouter() {
  return createBrowserRouter([
    {
      Component: App,
      ErrorBoundary: ErrorScreen,
      children: [
        { path: '/', loader: homeLoader, Component: HomeScreen },
        { path: '/library', loader: libraryLoader, Component: LibraryScreen },
        { path: '/entry/:id', loader: entryLoader, Component: EntryScreen },
        { path: '/review', loader: reviewLoader, Component: ReviewScreen },
        { path: '/notes', loader: notesLoader, Component: NotesScreen },
        { path: '/lists', loader: listsLoader, Component: ListsScreen },
        { path: '/stats', loader: statsLoader, shouldRevalidate: unlessOnlySearchChanged, Component: StatsScreen },
        { path: '/stats/quiz/:id', loader: quizLoader, Component: QuizScreen },
        { path: '/settings', loader: settingsLoader, Component: SettingsScreen },
        { path: '/sources', Component: SourcesScreen },
      ],
    },
  ])
}

/** Resolves when the first page has its data, so the app never opens on an empty screen. */
export function routerReady(router: ReturnType<typeof createAppRouter>): Promise<void> {
  if (router.state.initialized) return Promise.resolve()
  return new Promise((resolve) => {
    const stop = router.subscribe((state) => {
      if (!state.initialized) return
      stop()
      resolve()
    })
  })
}
