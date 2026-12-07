import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, renderHook } from '@testing-library/react'
import { useAudioRecorder } from '../src/hooks/useAudioRecorder'

class FakeMediaRecorder {
  static isTypeSupported = vi.fn(() => true)
  state: 'inactive' | 'recording' | 'paused' = 'inactive'
  mimeType: string
  ondataavailable: ((e: { data: Blob }) => void) | null = null
  onstop: (() => void) | null = null

  constructor(_stream: MediaStream, options?: MediaRecorderOptions) {
    this.mimeType = options?.mimeType ?? 'audio/webm'
  }

  start() {
    this.state = 'recording'
  }

  pause() {
    this.state = 'paused'
  }

  resume() {
    this.state = 'recording'
  }

  stop() {
    this.state = 'inactive'
    this.ondataavailable?.({ data: new Blob(['chunk'], { type: this.mimeType }) })
    queueMicrotask(() => this.onstop?.())
  }
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('useAudioRecorder', () => {
  it('supports start, pause, resume, and single-flight stop', async () => {
    const stopTrack = vi.fn()
    const fakeStream = { getTracks: () => [{ stop: stopTrack }] } as unknown as MediaStream

    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: vi.fn().mockResolvedValue(fakeStream) },
    })
    vi.stubGlobal('MediaRecorder', FakeMediaRecorder)
    vi.stubGlobal('AudioContext', undefined)

    const { result } = renderHook(() => useAudioRecorder())

    await act(async () => {
      await result.current.start()
    })
    expect(result.current.state).toBe('recording')

    act(() => result.current.pause())
    expect(result.current.state).toBe('paused')

    act(() => result.current.resume())
    expect(result.current.state).toBe('recording')

    let first!: Promise<Blob>
    let second!: Promise<Blob>
    await act(async () => {
      first = result.current.stop()
      second = result.current.stop()
      await first
    })

    expect(first).toBe(second)
    const blob = await first
    expect(blob.size).toBeGreaterThan(0)
    expect(stopTrack).toHaveBeenCalledTimes(1)
    expect(result.current.state).toBe('idle')
  })
})
