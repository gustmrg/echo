import {
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router'
import AuthGate from './components/AuthGate'
import HomePage from './routes/index'
import RecordPage from './routes/record'
import ReviewPage from './routes/recordings.$recordingId'
import RefinePage from './routes/recordings.$recordingId.refine'
import OutputsPage from './routes/outputs'
import SettingsPage from './routes/settings'
import type { OutputFormat } from './lib/formats'

const VALID_FORMATS: OutputFormat[] = ['blog', 'interview', 'notes', 'news']

const rootRoute = createRootRoute({
  component: AuthGate,
})

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: HomePage,
})

const recordRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/record',
  validateSearch: (search: Record<string, unknown>): { mode?: 'record' | 'upload' } => {
    if (search.mode === 'upload' || search.mode === 'record') {
      return { mode: search.mode }
    }
    return {}
  },
  component: RecordPage,
})

const reviewRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/recordings/$recordingId',
  component: ReviewPage,
})

const refineRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/recordings/$recordingId/refine',
  validateSearch: (search: Record<string, unknown>): { format?: OutputFormat } => {
    const raw = search.format
    if (typeof raw === 'string' && VALID_FORMATS.includes(raw as OutputFormat)) {
      return { format: raw as OutputFormat }
    }
    return {}
  },
  component: RefinePage,
})

const outputsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/outputs',
  component: OutputsPage,
})

const settingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/settings',
  component: SettingsPage,
})

const routeTree = rootRoute.addChildren([
  indexRoute,
  recordRoute,
  reviewRoute,
  refineRoute,
  outputsRoute,
  settingsRoute,
])

export const router = createRouter({ routeTree })

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}
