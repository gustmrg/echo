import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from '@tanstack/react-router'
import { router } from './router'
import { ApiError } from './api/client'
import { meQueryKey } from './api/auth'
import { OfflineOutboxProvider } from './pwa/useOfflineOutbox'
import { registerServiceWorker } from './pwa/register-sw'
import './styles/breeze.css'

registerServiceWorker()

// An expired or revoked session surfaces as a 401 anywhere; dropping "me" shows the sign-in page.
const onError = (error: Error) => {
  if (error instanceof ApiError && error.status === 401) queryClient.setQueryData(meQueryKey, null)
}

const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError }),
  mutationCache: new MutationCache({ onError }),
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      retry: 1,
    },
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <OfflineOutboxProvider>
        <RouterProvider router={router} />
      </OfflineOutboxProvider>
    </QueryClientProvider>
  </StrictMode>,
)
