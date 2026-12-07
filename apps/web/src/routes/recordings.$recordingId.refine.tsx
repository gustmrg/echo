import { useRef, useState } from 'react'
import { useNavigate, useParams, useSearch } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { getRecording } from '../api/recordings'
import { createRefinement, getRefinements } from '../api/refinements'
import { FORMATS, FORMAT_LABELS } from '../lib/formats'
import type { OutputFormat } from '../lib/formats'
import { wordCount } from '../lib/format'
import WorkflowSteps from '../components/WorkflowSteps'
import FormatCard from '../components/FormatCard'
import OutputRenderer from '../components/OutputRenderer'
import {
  Button,
  IconCheck,
  IconCopy,
  IconDownload,
  IconRefresh,
  IconSparkle,
  Spinner,
} from '../components/ui'

export default function RefinePage() {
  const { recordingId } = useParams({ from: '/recordings/$recordingId/refine' })
  const navigate = useNavigate()
  const { format: requestedFormat } = useSearch({
    from: '/recordings/$recordingId/refine',
  })

  const {
    data: recording,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['recordings', recordingId],
    queryFn: () => getRecording(recordingId),
  })

  const [format, setFormat] = useState<OutputFormat | null>(
    requestedFormat ?? null,
  )
  const [requestError, setRequestError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const request = useRef<{
    key: string
    format: OutputFormat
    revision: number
    regenerate: boolean
  } | null>(null)
  const sending = useRef(false)

  const jobs = useQuery({
    queryKey: ['refinements', recordingId],
    queryFn: () => getRefinements(recordingId),
    refetchInterval: (query) =>
      query.state.data?.some(
        (job) => job.status === 'created' || job.status === 'processing',
      )
        ? 1000
        : false,
  })

  const currentJobs =
    jobs.data?.filter(
      (job) => job.transcriptRevision === recording?.transcriptRevision,
    ) ?? []
  const selected = currentJobs.find((job) => job.format === format)
  const output = selected?.status === 'completed' ? selected.content : null
  const error = requestError ?? jobs.error?.message ?? selected?.failureReason
  const phase = !format
    ? 'pick'
    : submitting
      ? 'processing'
      : requestError || jobs.isError || selected?.status === 'failed'
        ? 'error'
        : output
          ? 'done'
          : selected
            ? 'processing'
            : 'pick'
  const transcript = recording?.editedText ?? recording?.transcribedText ?? ''

  async function runRefine(fmt: OutputFormat, regenerate = false) {
    if (!recording || sending.current) return
    setFormat(fmt)
    setRequestError(null)
    setCopied(false)

    const cached = currentJobs.find(
      (job) => job.format === fmt && job.status !== 'failed',
    )
    if (!regenerate && cached) return

    if (
      !request.current ||
      request.current.format !== fmt ||
      request.current.revision !== recording.transcriptRevision ||
      request.current.regenerate !== regenerate
    ) {
      request.current = {
        key: crypto.randomUUID(),
        format: fmt,
        revision: recording.transcriptRevision,
        regenerate,
      }
    }

    sending.current = true
    setSubmitting(true)
    try {
      await createRefinement(
        recordingId,
        fmt,
        recording.transcriptRevision,
        request.current.key,
        regenerate,
      )
      request.current = null
      await jobs.refetch()
    } catch (err) {
      setRequestError(
        err instanceof Error ? err.message : 'Could not queue refinement.',
      )
    } finally {
      sending.current = false
      setSubmitting(false)
    }
  }

  async function copyOutput() {
    if (!output) return
    try {
      await navigator.clipboard.writeText(output)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  function downloadOutput() {
    if (!output || !format) return
    const base = (
      recording?.title ??
      recording?.fileName ??
      'echo-output'
    ).replace(/\.[^.]+$/, '')
    const blob = new Blob([output], { type: 'text/markdown' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${base}-${format}.md`
    link.click()
    URL.revokeObjectURL(url)
  }

  const ready = recording?.status === 'transcribed' && transcript.length > 0

  return (
    <>
      <header className="page-header">
        <div>
          <p className="eyebrow">Refine & export</p>
          <h1 className="page-title">
            {recording?.title ?? recording?.fileName ?? 'Your words, refined.'}
          </h1>
          <p className="page-subtitle">
            Pick an output format to transform your reviewed transcript without losing your original audio.
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={() =>
            navigate({
              to: '/recordings/$recordingId',
              params: { recordingId },
            })
          }
        >
          Back to transcript
        </Button>
      </header>

      <WorkflowSteps stage="refine" />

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
          <Button onClick={() => void refetch()}>Try again</Button>
        </div>
      )}

      {recording && !ready && (
        <div className="glass-card">
          This recording has no transcript yet. Wait for transcription to finish before refining.
        </div>
      )}

      {ready && (
        <div className="document-grid">
          <section className="glass-card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <span className="eyebrow">
                {format ? FORMAT_LABELS[format] : 'Reviewed transcript'}
              </span>
              <span className="status-chip accent" style={{ fontSize: 11 }}>
                {phase === 'done' ? 'Saved output' : `Rev. ${recording.transcriptRevision}`}
              </span>
            </div>

            {jobs.isError && !format && (
              <div role="alert" className="alert-banner danger">
                <span>{jobs.error.message}</span>
                <Button variant="secondary" size="sm" onClick={() => void jobs.refetch()}>
                  Retry loading outputs
                </Button>
              </div>
            )}

            {phase === 'pick' && (
              <div
                style={{
                  whiteSpace: 'pre-wrap',
                  lineHeight: 1.7,
                  color: 'var(--text-secondary)',
                  fontSize: 14.5,
                }}
              >
                {transcript}
              </div>
            )}

            {phase === 'processing' && (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  textAlign: 'center',
                  gap: 12,
                  padding: '36px 16px',
                }}
              >
                <IconSparkle size={26} />
                <p role="status" style={{ margin: 0, fontWeight: 700 }}>
                  {submitting
                    ? 'Queuing refinement…'
                    : selected?.status === 'created'
                      ? 'Waiting to refine…'
                      : 'Refining your transcript…'}
                </p>
                <Spinner />
                <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)' }}>
                  You can come back when it’s ready.
                </p>
              </div>
            )}

            {phase === 'error' && format && (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 12,
                  padding: '28px 16px',
                }}
              >
                <p role="alert" style={{ margin: 0, color: 'var(--danger)', fontWeight: 600 }}>
                  {error ?? 'Refinement failed.'}
                </p>
                <Button onClick={() => void runRefine(format, true)}>
                  <IconRefresh size={15} />
                  Retry
                </Button>
              </div>
            )}

            {phase === 'done' && format && output && (
              <>
                <OutputRenderer content={output} />
                <div
                  style={{
                    fontSize: 12,
                    fontFamily: 'var(--font-mono)',
                    color: 'var(--text-tertiary)',
                    paddingTop: 10,
                    borderTop: '1px solid var(--glass-border)',
                  }}
                >
                  {wordCount(output).toLocaleString()} words · Saved with revision{' '}
                  {recording.transcriptRevision}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  <Button onClick={() => void copyOutput()}>
                    {copied ? <IconCheck size={15} /> : <IconCopy size={15} />}
                    {copied ? 'Copied' : 'Copy'}
                  </Button>
                  <Button variant="secondary" onClick={downloadOutput}>
                    <IconDownload size={15} />
                    Download .md
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() => void runRefine(format, true)}
                  >
                    <IconRefresh size={15} />
                    Regenerate
                  </Button>
                </div>
              </>
            )}
          </section>

          <aside className="glass-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <span className="eyebrow">Output formats</span>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>
              Choose a shape
            </h2>
            <div className="format-grid">
              {FORMATS.map((item) => (
                <FormatCard
                  key={item.id}
                  format={item}
                  selected={format === item.id}
                  disabled={submitting || jobs.isLoading}
                  cached={currentJobs.some(
                    (job) => job.format === item.id && job.status === 'completed',
                  )}
                  onSelect={() => void runRefine(item.id)}
                />
              ))}
            </div>
            <p style={{ margin: 0, fontSize: 12, color: 'var(--text-tertiary)' }}>
              Outputs always stay tied to the transcript revision that produced them.
            </p>
          </aside>
        </div>
      )}
    </>
  )
}
