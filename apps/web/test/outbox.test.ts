import { describe, expect, it } from 'vitest'
import {
  entryToFile,
  listOutbox,
  putOutboxEntry,
  removeOutboxEntry,
} from '../src/pwa/outbox'

describe('offline PWA outbox', () => {
  it('persists, lists, converts to File, and removes queued recordings', async () => {
    const key = 'test-key-1'
    const blob = new Blob(['audio-bytes'], { type: 'audio/webm' })

    await putOutboxEntry({
      key,
      fileName: 'memo.webm',
      mimeType: 'audio/webm',
      sizeBytes: blob.size,
      createdAt: '2026-12-07T10:00:00.000Z',
      lastError: 'Offline',
      blob,
    })

    const entries = await listOutbox()
    expect(entries.some((e) => e.key === key)).toBe(true)

    const saved = entries.find((e) => e.key === key)!
    const file = entryToFile(saved)
    expect(file.name).toBe('memo.webm')
    expect(file.type).toBe('audio/webm')
    expect(file.size).toBe(blob.size)

    await removeOutboxEntry(key)
    const after = await listOutbox()
    expect(after.some((e) => e.key === key)).toBe(false)
  })
})
