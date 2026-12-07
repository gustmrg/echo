import { describe, expect, it, vi } from 'vitest'
import { TranscriptSession } from '../src/lib/transcript-session'

describe('TranscriptSession', () => {
  it('serializes edits made while a save is already in flight', async () => {
    const calls: { text: string; revision: number }[] = []
    let resolveFirst!: (rev: number) => void

    const save = vi.fn((text: string, revision: number) => {
      calls.push({ text, revision })
      if (calls.length === 1) {
        return new Promise<number>((resolve) => {
          resolveFirst = resolve
        })
      }
      return Promise.resolve(revision + 1)
    })

    const session = new TranscriptSession('initial', 1, save)
    session.edit('first edit')
    const flushPromise = session.flush()

    session.edit('second edit')
    resolveFirst(2)
    await flushPromise

    expect(calls).toEqual([
      { text: 'first edit', revision: 1 },
      { text: 'second edit', revision: 2 },
    ])
    expect(session.dirty).toBe(false)
    expect(session.revision).toBe(3)
    expect(session.savedText).toBe('second edit')
  })

  it('restores an unsaved local draft as dirty', () => {
    const session = new TranscriptSession('server text', 4, vi.fn(), 'recovered draft')
    expect(session.text).toBe('recovered draft')
    expect(session.dirty).toBe(true)
  })
})
