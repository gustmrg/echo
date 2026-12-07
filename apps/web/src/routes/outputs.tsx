import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { queryOptions, useQueries, useQuery } from '@tanstack/react-query'
import { getRefinements } from '../api/refinements'
import { newestFirst, recordingsQuery } from '../lib/recording-query'
import { FORMAT_LABELS } from '../lib/formats'
import { wordCount } from '../lib/format'
import { Button, Spinner } from '../components/ui'

export default function OutputsPage() {
  const [page, setPage] = useState(0)
  const recordings = useQuery(recordingsQuery)
  const candidates = newestFirst(recordings.data).filter(
    (r) => r.status === 'transcribed',
  )
  const pages = Math.max(1, Math.ceil(candidates.length / 20))
  const currentPage = Math.min(page, pages - 1)
  const visible = candidates.slice(currentPage * 20, (currentPage + 1) * 20)

  const queries = useQueries({
    queries: visible.map((r) =>
      queryOptions({
        queryKey: ['refinements', r.id],
        queryFn: () => getRefinements(r.id),
        refetchInterval: (query) =>
          query.state.data?.some(
            (job) => job.status === 'created' || job.status === 'processing',
          )
            ? 1000
            : false,
      }),
    ),
  })

  const outputs = queries.flatMap((query, index) =>
    (query.data ?? [])
      .filter(
        (job) =>
          job.status === 'completed' &&
          job.transcriptRevision === visible[index].transcriptRevision,
      )
      .map((job) => ({ job, recording: visible[index] })),
  )

  const loading = recordings.isLoading || queries.some((q) => q.isLoading)
  const failed = recordings.isError || queries.some((q) => q.isError)

  return (
    <>
      <header className="page-header">
        <div>
          <p className="eyebrow">Refined library</p>
          <h1 className="page-title">Saved outputs.</h1>
          <p className="page-subtitle">
            Finished articles, interviews, notes, and briefs generated from your current transcripts.
          </p>
        </div>
      </header>

      {loading && (
        <div
          className="glass-card"
          role="status"
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, padding: 36 }}
        >
          <Spinner />
          <span>Loading outputs…</span>
        </div>
      )}

      {failed && (
        <div
          className="glass-card"
          role="alert"
          style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, padding: 36 }}
        >
          <p style={{ margin: 0, fontWeight: 700 }}>Some outputs could not be loaded.</p>
          <Button
            variant="secondary"
            onClick={() => {
              void recordings.refetch()
              queries.forEach((q) => {
                if (q.isError) void q.refetch()
              })
            }}
          >
            Try again
          </Button>
        </div>
      )}

      {!loading && !failed && outputs.length === 0 && (
        <div
          className="glass-card"
          style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, padding: 40, textAlign: 'center' }}
        >
          <h2 style={{ margin: 0, fontSize: 19, fontWeight: 800 }}>No outputs yet.</h2>
          <p style={{ margin: 0, color: 'var(--text-secondary)', maxWidth: 380 }}>
            Review any transcribed recording and select a format to generate your first piece.
          </p>
          <Link to="/" className="breeze-btn secondary" style={{ marginTop: 6 }}>
            Browse recordings
          </Link>
        </div>
      )}

      {outputs.length > 0 && (
        <div className="recording-stack">
          {outputs.map(({ job, recording }) => (
            <Link
              key={job.id}
              to="/recordings/$recordingId/refine"
              params={{ recordingId: recording.id }}
              search={{ format: job.format }}
              className="recording-card"
            >
              <div className="recording-card-main">
                <span className="recording-card-title">
                  {recording.title ?? recording.fileName}
                </span>
                <span className="recording-card-meta">
                  <span>{FORMAT_LABELS[job.format]}</span>
                  <span aria-hidden="true">·</span>
                  <span>{wordCount(job.content ?? '').toLocaleString()} words</span>
                </span>
              </div>
              <span className="status-chip success">Open ↗</span>
            </Link>
          ))}
        </div>
      )}

      {pages > 1 && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
            Page {currentPage + 1} of {pages}
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            <Button
              variant="ghost"
              size="sm"
              disabled={currentPage === 0}
              onClick={() => setPage(currentPage - 1)}
            >
              Previous
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={currentPage + 1 >= pages}
              onClick={() => setPage(currentPage + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </>
  )
}
