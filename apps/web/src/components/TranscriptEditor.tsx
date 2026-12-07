import { useEffect, useRef, useState } from 'react'
import { useBlocker } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { saveTranscript } from '../api/recordings'
import { clearDraft, readDraft, writeDraft } from '../lib/storage'
import { TranscriptSession } from '../lib/transcript-session'
import { wordCount } from '../lib/format'
import { Button, IconRedo, IconUndo } from './ui'

interface TranscriptEditorProps {
  recordingId: string
  original: string
  editedText: string | null
  revision: number
}

const HISTORY_LIMIT = 100
const COALESCE_MS = 600

export default function TranscriptEditor({
  recordingId,
  original,
  editedText,
  revision,
}: TranscriptEditorProps) {
  const queryClient = useQueryClient()
  const [session] = useState(
    () =>
      new TranscriptSession(
        editedText ?? original,
        revision,
        async (value, expected) => {
          const recording = await saveTranscript(recordingId, value, expected)
          queryClient.setQueryData(['recordings', recordingId], recording)
          return recording.transcriptRevision
        },
        readDraft(recordingId, revision),
      ),
  )

  const [text, updateText] = useState(session.text)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [past, setPast] = useState<string[]>([])
  const [future, setFuture] = useState<string[]>([])
  const lastPush = useRef(0)
  const areaRef = useRef<HTMLTextAreaElement | null>(null)

  function setText(value: string) {
    session.edit(value)
    writeDraft(recordingId, value, session.revision)
    updateText(value)
  }

  async function flush() {
    setSaving(true)
    try {
      await session.flush()
      clearDraft(recordingId)
      setSaveError(null)
    } catch (error) {
      writeDraft(recordingId, session.text, session.revision)
      setSaveError(
        error instanceof Error ? error.message : 'Could not save transcript.',
      )
      throw error
    } finally {
      setSaving(false)
    }
  }

  useBlocker({
    shouldBlockFn: async () => {
      try {
        await flush()
        return false
      } catch {
        return true
      }
    },
    enableBeforeUnload: () => session.dirty,
  })

  const isEdited = text !== original
  const words = wordCount(text)

  useEffect(() => {
    const el = areaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.max(240, el.scrollHeight)}px`
  }, [text])

  useEffect(() => {
    const timer = setTimeout(() => {
      void flush().catch(() => {})
    }, 500)
    return () => clearTimeout(timer)
    // Session instance is stable per recording; text changes trigger save.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text])

  function commit(next: string) {
    const now = Date.now()
    if (now - lastPush.current > COALESCE_MS) {
      setPast((prev) => [...prev.slice(-(HISTORY_LIMIT - 1)), text])
    }
    lastPush.current = now
    setFuture([])
    setText(next)
  }

  function undo() {
    const prev = past[past.length - 1]
    if (prev === undefined) return
    setPast(past.slice(0, -1))
    setFuture((f) => [...f, text])
    setText(prev)
  }

  function redo() {
    const next = future[future.length - 1]
    if (next === undefined) return
    setFuture(future.slice(0, -1))
    setPast((p) => [...p, text])
    setText(next)
  }

  function reset() {
    setPast([])
    setFuture([])
    setText(original)
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    const mod = e.metaKey || e.ctrlKey
    if (!mod) return
    if (e.key.toLowerCase() === 'z' && !e.shiftKey) {
      e.preventDefault()
      undo()
    } else if (
      (e.key.toLowerCase() === 'z' && e.shiftKey) ||
      e.key.toLowerCase() === 'y'
    ) {
      e.preventDefault()
      redo()
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <Button
          variant="ghost"
          size="sm"
          iconOnly
          disabled={past.length === 0}
          aria-label="Undo"
          title="Undo (Ctrl+Z)"
          onClick={undo}
        >
          <IconUndo size={15} />
        </Button>
        <Button
          variant="ghost"
          size="sm"
          iconOnly
          disabled={future.length === 0}
          aria-label="Redo"
          title="Redo (Ctrl+Shift+Z)"
          onClick={redo}
        >
          <IconRedo size={15} />
        </Button>
        <div style={{ flex: 1 }} />
        {isEdited && (
          <Button variant="ghost" size="sm" onClick={reset}>
            Reset to original
          </Button>
        )}
      </div>

      <textarea
        aria-label="Transcript"
        maxLength={200000}
        ref={areaRef}
        value={text}
        onChange={(e) => commit(e.target.value)}
        onKeyDown={handleKeyDown}
        spellCheck
        className="transcript-textarea"
      />

      {saveError && (
        <div role="alert" className="alert-banner danger">
          <span>{saveError} Your edits remain safe in this draft.</span>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void flush().catch(() => {})}
          >
            Retry save
          </Button>
        </div>
      )}

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: 8,
          fontSize: 12,
          fontFamily: 'var(--font-mono)',
          color: 'var(--text-tertiary)',
        }}
      >
        <span>{words.toLocaleString()} words</span>
        <span aria-hidden="true">·</span>
        <span>{text.length.toLocaleString()} chars</span>
        {isEdited && (
          <>
            <span aria-hidden="true">·</span>
            <span style={{ color: saving || session.dirty ? 'var(--warning)' : 'var(--success)' }}>
              {saving ? 'Saving…' : session.dirty ? 'Unsaved changes' : 'Saved'}
            </span>
          </>
        )}
      </div>
    </div>
  )
}
