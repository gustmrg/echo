export interface OutboxEntry {
  key: string
  fileName: string
  mimeType: string
  sizeBytes: number
  createdAt: string
  lastError: string | null
  blob: Blob
}

const DB_NAME = 'echo-pwa-outbox'
const STORE_NAME = 'pending-recordings'
const DB_VERSION = 1

const memoryFallback = new Map<string, OutboxEntry>()

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined'
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'key' })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('Could not open IndexedDB'))
  })
}

export async function listOutbox(): Promise<OutboxEntry[]> {
  if (!hasIndexedDb()) {
    return [...memoryFallback.values()].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt),
    )
  }
  try {
    const db = await openDb()
    const entries = await new Promise<OutboxEntry[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly')
      const req = tx.objectStore(STORE_NAME).getAll()
      req.onsuccess = () => resolve((req.result as OutboxEntry[]) ?? [])
      req.onerror = () => reject(req.error ?? new Error('Failed reading outbox'))
    })
    db.close()
    return entries.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  } catch {
    return [...memoryFallback.values()].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt),
    )
  }
}

export async function putOutboxEntry(entry: OutboxEntry): Promise<void> {
  memoryFallback.set(entry.key, entry)
  if (!hasIndexedDb()) return
  try {
    const db = await openDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).put(entry)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error ?? new Error('Failed saving outbox item'))
    })
    db.close()
  } catch {
    /* Memory fallback keeps the entry for the current session. */
  }
}

export async function removeOutboxEntry(key: string): Promise<void> {
  memoryFallback.delete(key)
  if (!hasIndexedDb()) return
  try {
    const db = await openDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).delete(key)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error ?? new Error('Failed deleting outbox item'))
    })
    db.close()
  } catch {
    /* Ignore cleanup errors if storage is unavailable. */
  }
}

export function entryToFile(entry: OutboxEntry): File {
  return new File([entry.blob], entry.fileName, {
    type: entry.mimeType || 'audio/webm',
  })
}

export function triggerAudioDownload(file: File | Blob, fileName: string): void {
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.click()
  URL.revokeObjectURL(url)
}
