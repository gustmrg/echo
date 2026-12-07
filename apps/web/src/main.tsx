import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from '@tanstack/react-router'
import { router } from './router'
import { OfflineOutboxProvider } from './pwa/useOfflineOutbox'
import { registerServiceWorker } from './pwa/register-sw'
import './styles/breeze.css'

registerServiceWorker()

const queryClient = new QueryClient({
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
