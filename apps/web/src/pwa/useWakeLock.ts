import { useEffect, useState } from 'react'

export interface WakeLockState {
  supported: boolean
  active: boolean
}

/** Keeps the screen awake while `enabled` is true (e.g., during audio capture). */
export function useWakeLock(enabled: boolean): WakeLockState {
  const supported =
    typeof navigator !== 'undefined' &&
    'wakeLock' in navigator &&
    Boolean(navigator.wakeLock)
  const [locked, setLocked] = useState(false)

  useEffect(() => {
    if (!enabled || !supported) return

    let cancelled = false
    let sentinel: WakeLockSentinel | null = null

    async function acquire() {
      try {
        const lock = await navigator.wakeLock.request('screen')
        if (cancelled) {
          void lock.release().catch(() => {})
          return
        }
        sentinel = lock
        setLocked(true)
        lock.addEventListener('release', () => {
          if (!cancelled) setLocked(false)
        })
      } catch {
        if (!cancelled) setLocked(false)
      }
    }

    void acquire()

    const onVisibility = () => {
      if (document.visibilityState === 'visible' && !cancelled) {
        void acquire()
      }
    }
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisibility)
      if (sentinel && !sentinel.released) {
        void sentinel.release().catch(() => {})
      }
    }
  }, [enabled, supported])

  return { supported, active: enabled && supported && locked }
}
