import { useEffect, useState, useSyncExternalStore } from 'react'
import { getSwStatus, subscribeSwStatus, applySwUpdate } from './register-sw'
import type { SwStatus } from './register-sw'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

function getStandalone(): boolean {
  if (typeof window === 'undefined') return false
  const mediaStandalone =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches
  const iosStandalone =
    'standalone' in navigator &&
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone)
  return mediaStandalone || iosStandalone
}

function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false
  return /iphone|ipad|ipod/i.test(navigator.userAgent)
}

export function useOnlineStatus(): boolean {
  const [online, setOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine,
  )

  useEffect(() => {
    const onOnline = () => setOnline(true)
    const onOffline = () => setOnline(false)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [])

  return online
}

export interface UsePwaReturn {
  online: boolean
  isStandalone: boolean
  isIos: boolean
  canInstall: boolean
  swStatus: SwStatus
  install: () => Promise<'accepted' | 'dismissed' | 'unavailable'>
  applyUpdate: () => void
}

export function usePwa(): UsePwaReturn {
  const online = useOnlineStatus()
  const [isStandalone, setIsStandalone] = useState(getStandalone)
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null)
  const swStatus = useSyncExternalStore(
    subscribeSwStatus,
    getSwStatus,
    () => 'unsupported' as SwStatus,
  )

  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault()
      setDeferredPrompt(event as BeforeInstallPromptEvent)
    }
    const onInstalled = () => {
      setDeferredPrompt(null)
      setIsStandalone(true)
    }
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  async function install(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
    if (!deferredPrompt) return 'unavailable'
    await deferredPrompt.prompt()
    const choice = await deferredPrompt.userChoice
    setDeferredPrompt(null)
    if (choice.outcome === 'accepted') setIsStandalone(true)
    return choice.outcome
  }

  return {
    online,
    isStandalone,
    isIos: isIosDevice(),
    canInstall: deferredPrompt !== null && !isStandalone,
    swStatus,
    install,
    applyUpdate: applySwUpdate,
  }
}
