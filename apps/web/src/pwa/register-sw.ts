export type SwStatus = 'unsupported' | 'registering' | 'active' | 'update-ready' | 'error'

type Listener = (status: SwStatus) => void

let currentStatus: SwStatus =
  typeof navigator !== 'undefined' && 'serviceWorker' in navigator
    ? 'registering'
    : 'unsupported'
let waitingWorker: ServiceWorker | null = null
const listeners = new Set<Listener>()

function notify(next: SwStatus) {
  currentStatus = next
  listeners.forEach((fn) => fn(next))
}

export function getSwStatus(): SwStatus {
  return currentStatus
}

export function subscribeSwStatus(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function applySwUpdate(): void {
  if (waitingWorker) {
    waitingWorker.postMessage({ type: 'SKIP_WAITING' })
  }
}

export function registerServiceWorker(): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    notify('unsupported')
    return
  }

  // Register only in production builds or when explicitly supported on secure origins.
  const isSecure =
    window.location.protocol === 'https:' ||
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1'

  if (!isSecure || import.meta.env.MODE === 'test') {
    notify('unsupported')
    return
  }

  window.addEventListener('load', () => {
    void navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((registration) => {
        if (registration.waiting) {
          waitingWorker = registration.waiting
          notify('update-ready')
        } else {
          notify('active')
        }

        registration.addEventListener('updatefound', () => {
          const installing = registration.installing
          if (!installing) return
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              waitingWorker = installing
              notify('update-ready')
            }
          })
        })
      })
      .catch(() => {
        notify('error')
      })

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      window.location.reload()
    })
  })
}
