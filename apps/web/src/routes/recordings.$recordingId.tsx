import { useState } from 'react'
import { useNavigate, useParams } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  deleteRecording,
  getRecording,
  retryTranscription,
} from '../api/recordings'
import { clearRecordingStorage } from '../lib/storage'
import { formatBytes, formatContentType } from '../lib/format'
import WorkflowSteps from '../components/WorkflowSteps'
import StatusBadge from '../components/StatusBadge'
import TranscriptEditor from '../components/TranscriptEditor'
import {
  Button,
  ConfirmDialog,
  IconAlert,
  IconRefresh,
  IconSparkle,
  IconTrash,
  Spinner,
} from '../components/ui'

export default function ReviewPage() {
  const { recordingId } = useParams({ from: '/recordings/$recordingId' })
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [confirmDelete, setConfirmDelete] = useState(false)

  const {
    data: recording,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['recordings', recordingId],
    queryFn: () => getRecording(recordingId),
    refetchInterval: (query) => {
      const status = query.state.data?.status
      if (status === 'transcribed' || status === 'failed') return false
      return 3000
    },
  })

  const { mutate: remove, isPending: isDeleting } = useMutation({
    mutationFn: () => deleteRecording(recordingId),
    onSuccess: () => {
      clearRecordingStorage(recordingId)
      queryClient.invalidateQueries({ queryKey: ['recordings'] })
      queryClient.removeQueries({ queryKey: ['recordings', recordingId] })
      navigate({ to: '/', ignoreBlocker: true })
    },
  })

  const retry = useMutation({
    mutationFn: () =>
      retryTranscription(recordingId, recording?.retryCount ?? 0),
    onSuccess: (result) => {
      queryClient.setQueryData(['recordings', recordingId], result)
    },
  })

  const isProcessing =
    recording?.status === 'pending' || recording?.status === 'transcribing'

  return (
    <>
      <header className="page-header">
        <div>
          <p className="eyebrow">Transcript review</p>
          <h1 className="page-title">
            {recording?.title ?? recording?.fileName ?? 'Recording'}
          </h1>
          {recording && (
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: 10,
                marginTop: 8,
                fontFamily: 'var(--font-mono)',
                fontSize: 12,
                color: 'var(--text-secondary)',
              }}
            >
              <span>{formatBytes(recording.fileSizeBytes)}</span>
              <span aria-hidden="true">·</span>
              <span>{formatContentType(recording.contentType)}</span>
              <StatusBadge status={recording.status} />
            </div>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Button variant="ghost" size="sm" onClick={() => navigate({ to: '/' })}>
            All recordings
          </Button>
          <Button
            variant="ghost"
            size="sm"
            iconOnly
            disabled={!recording}
            aria-label="Delete recording"
            onClick={() => setConfirmDelete(true)}
          >
            <IconTrash size={16} />
          </Button>
        </div>
      </header>

      <WorkflowSteps stage="review" />

      {isLoading && (
        <div
          className="glass-card"
          role="status"
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, padding: 36 }}
        >
          <Spinner />
          <span>Loading recording…</span>
        </div>
      )}

      {isError && (
        <div
          className="glass-card"
          role="alert"
          style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, padding: 36 }}
        >
          <p style={{ margin: 0, fontWeight: 700 }}>Failed to load recording.</p>
          <Button variant="secondary" onClick={() => void refetch()}>
            Try again
          </Button>
        </div>
      )}

      {recording && (
        <div className="document-grid">
          <section className="glass-card" aria-label="Transcript review">
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 14,
              }}
            >
              <span className="eyebrow">The transcript</span>
              <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>
                Rev. {recording.transcriptRevision}
              </span>
            </div>

            {isProcessing && (
              <div
                role="status"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  textAlign: 'center',
                  gap: 10,
                  padding: '36px 16px',
                }}
              >
                <Spinner />
                <p style={{ margin: 0, fontWeight: 700 }}>
                  {recording.status === 'pending'
                    ? 'Waiting to process…'
                    : 'Transcribing your recording…'}
                </p>
                <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 13 }}>
                  You can safely close or navigate away — Echo updates automatically.
                </p>
              </div>
            )}

            {recording.status === 'transcribed' &&
              (recording.transcribedText ? (
                <TranscriptEditor
                  key={recording.id}
                  recordingId={recording.id}
                  original={recording.transcribedText}
                  editedText={recording.editedText}
                  revision={recording.transcriptRevision}
                />
              ) : (
                <p style={{ color: 'var(--text-secondary)' }}>
                  Transcription finished but returned no text. The audio may be silent.
                </p>
              ))}

            {retry.error && (
              <div role="alert" className="alert-banner danger" style={{ marginTop: 12 }}>
                {retry.error.message}
              </div>
            )}

            {recording.status === 'failed' && (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  textAlign: 'center',
                  gap: 12,
                  padding: '28px 16px',
                }}
              >
                <IconAlert size={28} />
                <p style={{ margin: 0, maxWidth: 420, color: 'var(--text-secondary)' }}>
                  {recording.failureReason ??
                    'Transcription failed. You can retry using the saved audio.'}
                </p>
                <Button disabled={retry.isPending} onClick={() => retry.mutate()}>
                  {retry.isPending ? <Spinner /> : <IconRefresh size={15} />}
                  Retry transcription
                </Button>
              </div>
            )}
          </section>

          <aside
            className="glass-card glass-card-featured"
            style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
          >
            <span className="eyebrow">Next step</span>
            <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800, letterSpacing: '-0.03em' }}>
              Shape it with AI.
            </h2>
            <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 13.5 }}>
              Turn your reviewed transcript into structured notes, a blog post, an interview, or a news brief.
            </p>
            <Button
              disabled={
                recording.status !== 'transcribed' || !recording.transcribedText
              }
              onClick={() =>
                navigate({
                  to: '/recordings/$recordingId/refine',
                  params: { recordingId },
                })
              }
            >
              <IconSparkle size={16} />
              Refine with AI
            </Button>
            <p style={{ margin: 0, fontSize: 12, color: 'var(--text-tertiary)' }}>
              Your edits are saved before navigating.
            </p>
          </aside>
        </div>
      )}

      <ConfirmDialog
        open={confirmDelete}
        title="Delete recording?"
        message="This permanently deletes the recording, its transcript, and generated outputs. This can't be undone."
        confirmLabel="Delete"
        loading={isDeleting}
        onConfirm={() => remove()}
        onCancel={() => setConfirmDelete(false)}
      />
    </>
  )
}
