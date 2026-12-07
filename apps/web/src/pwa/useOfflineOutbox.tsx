/* eslint-disable react-refresh/only-export-components */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react'
import type { ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { createRecording } from '../api/recordings'
import type { Recording } from '../api/recordings'
import {
  entryToFile,
  listOutbox,
  putOutboxEntry,
  removeOutboxEntry,
  triggerAudioDownload,
} from './outbox'
import type { OutboxEntry } from './outbox'
import { useOnlineStatus } from './usePwaInstall'

interface OfflineOutboxContextValue {
  entries: OutboxEntry[]
  syncingKey: string | null
  enqueue: (file: File, key: string, lastError?: string | null) => Promise<OutboxEntry>
  uploadEntry: (key: string) => Promise<Recording>
  syncAll: () => Promise<number>
  discardEntry: (key: string) => Promise<void>
  downloadEntry: (key: string) => void
}

const OfflineOutboxContext = createContext<OfflineOutboxContextValue | null>(null)

export function OfflineOutboxProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const online = useOnlineStatus()
  const [entries, setEntries] = useState<OutboxEntry[]>([])
  const [syncingKey, setSyncingKey] = useState<string | null>(null)
  const entriesRef = useRef<OutboxEntry[]>([])

  useEffect(() => {
    entriesRef.current = entries
  }, [entries])

  const refresh = useCallback(async () => {
    const items = await listOutbox()
    setEntries(items)
  }, [])

  useEffect(() => {
    let cancelled = false
    void listOutbox().then((items) => {
      if (!cancelled) setEntries(items)
    })
    return () => {
      cancelled = true
    }
  }, [])

  const enqueue = useCallback(
    async (file: File, key: string, lastError: string | null = null) => {
      const entry: OutboxEntry = {
        key,
        fileName: file.name,
        mimeType: file.type || 'audio/webm',
        sizeBytes: file.size,
        createdAt: new Date().toISOString(),
        lastError,
        blob: file,
      }
      await putOutboxEntry(entry)
      await refresh()
      return entry
    },
    [refresh],
  )

  const uploadEntry = useCallback(
    async (key: string): Promise<Recording> => {
      const target = entriesRef.current.find((item) => item.key === key)
      if (!target) {
        throw new Error('Queued recording was not found.')
      }
      setSyncingKey(key)
      try {
        const recording = await createRecording(entryToFile(target), target.key)
        await removeOutboxEntry(key)
        await refresh()
        await queryClient.invalidateQueries({ queryKey: ['recordings'] })
        return recording
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Upload failed. Retained offline.'
        await putOutboxEntry({ ...target, lastError: message })
        await refresh()
        throw error
      } finally {
        setSyncingKey(null)
      }
    },
    [queryClient, refresh],
  )

  const syncAll = useCallback(async (): Promise<number> => {
    let uploaded = 0
    for (const item of [...entriesRef.current]) {
      try {
        await uploadEntry(item.key)
        uploaded += 1
      } catch {
        // Keep failed item queued in IndexedDB for retry.
      }
    }
    return uploaded
  }, [uploadEntry])

  const discardEntry = useCallback(
    async (key: string) => {
      await removeOutboxEntry(key)
      await refresh()
    },
    [refresh],
  )

  const downloadEntry = useCallback((key: string) => {
    const target = entriesRef.current.find((item) => item.key === key)
    if (!target) return
    triggerAudioDownload(target.blob, target.fileName)
  }, [])

  // Auto-sync queued items when connectivity returns.
  const prevOnline = useRef(online)
  useEffect(() => {
    if (!prevOnline.current && online && entriesRef.current.length > 0) {
      void syncAll()
    }
    prevOnline.current = online
  }, [online, syncAll])

  return (
    <OfflineOutboxContext.Provider
      value={{
        entries,
        syncingKey,
        enqueue,
        uploadEntry,
        syncAll,
        discardEntry,
        downloadEntry,
      }}
    >
      {children}
    </OfflineOutboxContext.Provider>
  )
}

export function useOfflineOutbox(): OfflineOutboxContextValue {
  const ctx = useContext(OfflineOutboxContext)
  if (!ctx) {
    throw new Error('useOfflineOutbox must be used inside OfflineOutboxProvider')
  }
  return ctx
}
