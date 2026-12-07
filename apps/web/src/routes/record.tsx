import { useState, useEffect, useCallback, useRef } from 'react'
import { useNavigate, useBlocker, useSearch } from '@tanstack/react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useAudioRecorder } from '../hooks/useAudioRecorder'
import { createRecording } from '../api/recordings'
import { formatBytes, formatDuration } from '../lib/format'
import { useWakeLock } from '../pwa/useWakeLock'
import { useOnlineStatus } from '../pwa/usePwaInstall'
import { useOfflineOutbox } from '../pwa/useOfflineOutbox'
import { triggerAudioDownload } from '../pwa/outbox'
import {
  Button,
  IconDownload,
  IconMic,
  IconPause,
  IconPlay,
  IconRefresh,
  IconStop,
  IconTrash,
  IconUpload,
  Spinner,
} from '../components/ui'

type CaptureMode = 'record' | 'upload'

const MAX_SECONDS = 30 * 60
const MAX_FILE_BYTES = 25 * 1024 * 1024
const ACCEPTED_EXTENSIONS = ['.mp3', '.wav', '.m4a', '.webm', '.ogg']

function extensionForMime(mime: string): string {
  const subtype = mime.split('/')[1]?.split(';')[0]?.trim()
  switch (subtype) {
    case 'webm':
      return 'webm'
    case 'mpeg':
    case 'mp3':
      return 'mp3'
    case 'wav':
    case 'x-wav':
      return 'wav'
    case 'mp4':
    case 'x-m4a':
      return 'm4a'
    case 'ogg':
      return 'ogg'
    default:
      return 'webm'
  }
}

function validateImport(file: File): string | null {
  const ext = `.${file.name.split('.').pop()?.toLowerCase() ?? ''}`
  if (!file.type.startsWith('audio/') && !ACCEPTED_EXTENSIONS.includes(ext)) {
    return `Unsupported format "${ext}". Supported: MP3, WAV, M4A, WebM, OGG.`
  }
  if (file.size > MAX_FILE_BYTES) {
    return `File is ${(file.size / 1024 / 1024).toFixed(1)} MB — the limit is 25 MB.`
  }
  if (file.size === 0) return 'That file is empty.'
  return null
}

export default function RecordPage() {
  const navigate = useNavigate()
  const { mode: requestedMode } = useSearch({ from: '/record' })
  const mode: CaptureMode = requestedMode ?? 'record'

  const queryClient = useQueryClient()
  const online = useOnlineStatus()
  const outbox = useOfflineOutbox()
  const { state, elapsedSeconds, levels, start, pause, resume, stop, discard } =
    useAudioRecorder()
  const wakeLock = useWakeLock(state === 'recording')

  const [micError, setMicError] = useState<string | null>(null)
  const [importError, setImportError] = useState<string | null>(null)
  const [capReached, setCapReached] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [draft, setDraft] = useState<{ file: File; key: string } | null>(null)
  const [finalizing, setFinalizing] = useState(false)
  const finishing = useRef(false)
  const fileInput = useRef<HTMLInputElement | null>(null)

  function setMode(next: CaptureMode) {
    if (next === mode) return
    if (state !== 'idle') return
    void navigate({ to: '/record', search: { mode: next }, replace: true })
  }

  useBlocker({
    shouldBlockFn: () =>
      state !== 'idle' &&
      !window.confirm('Discard this active recording and leave?'),
    enableBeforeUnload: state !== 'idle',
  })

  const {
    mutate: upload,
    isPending: isUploading,
    error: uploadError,
    reset: resetUpload,
  } = useMutation({
    mutationFn: (pending: { file: File; key: string }) =>
      createRecording(pending.file, pending.key),
    onSuccess: async (recording, pending) => {
      await outbox.discardEntry(pending.key)
      setDraft(null)
      finishing.current = false
      queryClient.invalidateQueries({ queryKey: ['recordings'] })
      navigate({
        to: '/recordings/$recordingId',
        params: { recordingId: recording.id },
        ignoreBlocker: true,
      })
    },
    onError: (error, pending) => {
      finishing.current = false
      const message =
        error instanceof Error ? error.message : 'Upload failed. Saved in offline outbox.'
      void outbox.enqueue(pending.file, pending.key, message)
    },
  })

  const finishAndUpload = useCallback(
    async (autoStopped = false) => {
      if (finishing.current) return
      finishing.current = true
      setFinalizing(true)
      setImportError(null)
      setMicError(null)
      try {
        const blob = await stop()
        if (autoStopped) setCapReached(true)
        const ext = extensionForMime(blob.type)
        const stamp = new Date()
          .toISOString()
          .replace(/[:.]/g, '-')
          .slice(0, 19)
        const file = new File([blob], `recording-${stamp}.${ext}`, {
          type: blob.type || 'audio/webm',
        })
        const pending = { file, key: crypto.randomUUID() }
        setDraft(pending)
        const problem = validateImport(file)
        if (problem) {
          setImportError(problem)
          finishing.current = false
          return
        }
        await outbox.enqueue(file, pending.key, null)
        upload(pending)
      } catch {
        setMicError('Could not finalize the recording. Please try again.')
        finishing.current = false
      } finally {
        setFinalizing(false)
      }
    },
    [outbox, stop, upload],
  )

  useEffect(() => {
    if (state !== 'recording' || elapsedSeconds < MAX_SECONDS) return
    const timer = setTimeout(() => void finishAndUpload(true), 0)
    return () => clearTimeout(timer)
  }, [elapsedSeconds, state, finishAndUpload])

  async function handleStart() {
    setMicError(null)
    setImportError(null)
    setCapReached(false)
    resetUpload()
    try {
      await start()
    } catch {
      setMicError(
        'Microphone access was blocked or unavailable. Allow microphone permissions or switch to Upload file.',
      )
    }
  }

  function handleFileSelected(file: File | undefined) {
    if (!file) return
    setImportError(null)
    setMicError(null)
    resetUpload()
    if (mode !== 'upload') {
      void navigate({ to: '/record', search: { mode: 'upload' }, replace: true })
    }
    const problem = validateImport(file)
    if (problem) {
      setImportError(problem)
      return
    }
    const pending = { file, key: crypto.randomUUID() }
    setDraft(pending)
    void outbox.enqueue(file, pending.key, null)
    upload(pending)
  }

  async function handleDiscardDraft() {
    if (draft) {
      await outbox.discardEntry(draft.key)
    }
    setDraft(null)
    setImportError(null)
    resetUpload()
    finishing.current = false
  }

  return (
    <div className="capture-shell">
      <header className="capture-header">
        <div>
          <p className="eyebrow">Audio capture</p>
          <h1 className="page-title">
            {mode === 'record' ? 'Capture a thought.' : 'Upload a voice memo.'}
          </h1>
        </div>

        <div className="mode-switch" role="tablist" aria-label="Capture mode">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'record'}
            disabled={state !== 'idle'}
            className={`mode-tab ${mode === 'record' ? 'active' : ''}`}
            onClick={() => setMode('record')}
          >
            <IconMic size={15} />
            <span>Record</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'upload'}
            disabled={state !== 'idle'}
            className={`mode-tab ${mode === 'upload' ? 'active' : ''}`}
            onClick={() => setMode('upload')}
          >
            <IconUpload size={15} />
            <span>Upload file</span>
          </button>
        </div>
      </header>

      {/* Kept mounted so file picker & automated uploads work regardless of active tab */}
      <input
        ref={fileInput}
        type="file"
        accept="audio/*,.mp3,.wav,.m4a,.webm,.ogg"
        style={{ position: 'absolute', width: 1, height: 1, opacity: 0, overflow: 'hidden', pointerEvents: 'none' }}
        aria-label="Choose audio file"
        onChange={(e) => {
          handleFileSelected(e.target.files?.[0])
          e.target.value = ''
        }}
      />

      {mode === 'record' ? (
        <section className="glass-card recorder-stage" aria-label="Voice recorder">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
            <span className={`status-chip ${wakeLock.active ? 'success' : 'accent'}`}>
              <span className="dot" aria-hidden="true" />
              {wakeLock.active
                ? 'Screen Wake Lock active'
                : wakeLock.supported
                  ? 'Wake Lock ready'
                  : 'Local IndexedDB recovery'}
            </span>
            {!online && (
              <span className="status-chip warning">
                <span className="dot" aria-hidden="true" />
                Offline · will queue locally
              </span>
            )}
          </div>

          <div>
            <div className="recorder-timer" aria-live="off">
              {formatDuration(elapsedSeconds)}
            </div>
            <p style={{ margin: '6px 0 0', fontSize: 12.5, color: 'var(--text-secondary)' }}>
              {state === 'recording'
                ? 'Recording live · 30:00 cap'
                : state === 'paused'
                  ? 'Paused · resume or tap stop to save'
                  : finalizing
                    ? 'Finalizing audio…'
                    : 'Tap the microphone to start'}
            </p>
          </div>

          <div className="live-visualizer" aria-hidden="true">
            {levels.map((level, idx) => (
              <span
                key={idx}
                className="live-bar"
                style={{
                  height: `${Math.max(10, Math.round(level * 60))}px`,
                  opacity: state === 'recording' ? 0.95 : 0.3,
                }}
              />
            ))}
          </div>

          <div className="recorder-controls">
            {state !== 'idle' && (
              <button
                type="button"
                className="rec-circle-btn"
                aria-label="Discard recording"
                title="Discard recording"
                disabled={finalizing}
                onClick={discard}
              >
                <IconTrash size={18} />
              </button>
            )}

            {state === 'idle' ? (
              <button
                type="button"
                className="rec-main-btn"
                aria-label="Start recording"
                disabled={isUploading || finalizing}
                onClick={() => void handleStart()}
              >
                <IconMic size={30} />
              </button>
            ) : (
              <button
                type="button"
                className="rec-main-btn recording"
                aria-label="Stop recording"
                disabled={finalizing}
                onClick={() => void finishAndUpload(false)}
              >
                <IconStop size={24} />
              </button>
            )}

            {state === 'recording' && (
              <button
                type="button"
                className="rec-circle-btn"
                aria-label="Pause recording"
                title="Pause recording"
                onClick={pause}
              >
                <IconPause size={18} />
              </button>
            )}

            {state === 'paused' && (
              <button
                type="button"
                className="rec-circle-btn"
                aria-label="Resume recording"
                title="Resume recording"
                onClick={resume}
              >
                <IconPlay size={18} />
              </button>
            )}
          </div>

          {capReached && (
            <div className="alert-banner accent" style={{ width: '100%' }}>
              Reached the 30-minute recording cap and finalized your audio automatically.
            </div>
          )}

          {micError && (
            <div role="alert" className="alert-banner danger" style={{ width: '100%' }}>
              {micError}
            </div>
          )}
        </section>
      ) : (
        <section className="glass-card upload-stage" aria-label="Import audio file">
          <div
            className={`dropzone ${dragging ? 'dragging' : ''}`}
            onDragOver={(e) => {
              e.preventDefault()
              setDragging(true)
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault()
              setDragging(false)
              handleFileSelected(e.dataTransfer.files?.[0])
            }}
          >
            <div className="upload-icon-badge" aria-hidden="true">
              <IconUpload size={26} />
            </div>
            <p style={{ margin: 0, fontWeight: 700, fontSize: 15 }}>
              Drop an audio file here or browse
            </p>
            <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-secondary)' }}>
              MP3, WAV, M4A, WebM, OGG · up to 25 MB
            </p>
            <Button
              variant="primary"
              disabled={isUploading || state !== 'idle'}
              onClick={() => fileInput.current?.click()}
            >
              <IconUpload size={15} />
              Choose audio file
            </Button>
          </div>

          <p style={{ margin: 0, fontSize: 12, color: 'var(--text-tertiary)', textAlign: 'center' }}>
            Files are kept in local IndexedDB storage until upload succeeds.
          </p>

          {importError && (
            <div role="alert" className="alert-banner danger">
              {importError}
            </div>
          )}
        </section>
      )}

      {(isUploading || draft) && (
        <section className="glass-card" aria-label="Upload status">
          {isUploading && (
            <div
              role="status"
              style={{ display: 'flex', alignItems: 'center', gap: 10, fontWeight: 700 }}
            >
              <Spinner />
              <span>Uploading {draft?.file.name ?? 'recording'}…</span>
            </div>
          )}

          {!isUploading && draft && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <p className="eyebrow" style={{ color: 'var(--warning)' }}>
                  Saved safely in browser storage
                </p>
                <strong style={{ fontSize: 14.5 }}>{draft.file.name}</strong>
                <div
                  style={{
                    fontSize: 12,
                    fontFamily: 'var(--font-mono)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  {formatBytes(draft.file.size)} · Idempotent retry enabled
                </div>
              </div>

              {uploadError && (
                <div role="alert" className="alert-banner danger">
                  {uploadError.message}
                </div>
              )}

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <Button variant="primary" size="sm" onClick={() => upload(draft)}>
                  <IconRefresh size={14} />
                  Retry upload
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => triggerAudioDownload(draft.file, draft.file.name)}
                >
                  <IconDownload size={14} />
                  Download audio
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => void handleDiscardDraft()}
                >
                  Discard
                </Button>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  )
}
