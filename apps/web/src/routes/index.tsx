import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { newestFirst, recordingsQuery } from '../lib/recording-query'
import { wordCount } from '../lib/format'
import RecordingCard from '../components/RecordingCard'
import Waveform from '../components/Waveform'
import OutboxBanner from '../components/OutboxBanner'
import { Button, IconMic, IconSearch, Spinner } from '../components/ui'

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'transcribed', label: 'To review' },
  { id: 'pending', label: 'Queued' },
  { id: 'transcribing', label: 'Transcribing' },
  { id: 'failed', label: 'Failed' },
] as const

export default function HomePage() {
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<string>('all')
  const { data, isLoading, isError, refetch } = useQuery(recordingsQuery)
  const recordings = newestFirst(data)
  const featured = recordings.find((r) => r.status === 'transcribed')
  const filtered = recordings.filter(
    (r) =>
      (filter === 'all' || r.status === filter) &&
      (r.title ?? r.fileName).toLowerCase().includes(search.toLowerCase()),
  )

  return (
    <>
      <header className="page-header">
        <div>
          <p className="eyebrow">Your voice workspace</p>
          <h1 className="page-title">Your voice notes.</h1>
          <p className="page-subtitle">
            Capture thoughts anywhere, keep drafts safe offline, and turn spoken ideas into polished writing.
          </p>
        </div>
        <Link to="/record" className="breeze-btn primary">
          <IconMic size={16} />
          Capture a thought
        </Link>
      </header>

      <OutboxBanner />

      {featured && (
        <section className="glass-card glass-card-featured" aria-label="Continue reviewing">
          <div className="featured-grid">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <p className="eyebrow">Continue reviewing</p>
              <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800, letterSpacing: '-0.03em' }}>
                {featured.title ?? featured.fileName}
              </h2>
              <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 13.5 }}>
                Transcript ready
                {featured.transcribedText
                  ? ` · ${wordCount(featured.editedText ?? featured.transcribedText).toLocaleString()} words`
                  : ''}
              </p>
              <div style={{ marginTop: 6 }}>
                <Link
                  to="/recordings/$recordingId"
                  params={{ recordingId: featured.id }}
                  className="breeze-btn secondary sm"
                >
                  Open editor & refine ↗
                </Link>
              </div>
            </div>
            <Waveform />
          </div>
        </section>
      )}

      <section className="library-controls" aria-label="Filter recordings">
        <div className="search-input-wrap">
          <span className="search-input-icon">
            <IconSearch size={15} />
          </span>
          <input
            type="search"
            className="glass-input"
            aria-label="Search recordings"
            placeholder="Find a recording or thought…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="filter-pills" role="group" aria-label="Filter by stage">
          {FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`filter-pill ${filter === item.id ? 'active' : ''}`}
              aria-pressed={filter === item.id}
              onClick={() => setFilter(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </section>

      {isLoading && (
        <div
          className="glass-card"
          role="status"
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, padding: 36 }}
        >
          <Spinner />
          <span>Loading your recordings…</span>
        </div>
      )}

      {isError && (
        <div
          className="glass-card"
          role="alert"
          style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, padding: 36, textAlign: 'center' }}
        >
          <p style={{ margin: 0, fontWeight: 700 }}>Could not load your recordings.</p>
          <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 13 }}>
            If you are offline, you can still capture voice notes and sync them when reconnected.
          </p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Button variant="secondary" onClick={() => void refetch()}>
              Try again
            </Button>
            <Link to="/record" className="breeze-btn primary">
              <IconMic size={15} />
              Record offline
            </Link>
          </div>
        </div>
      )}

      {!isLoading && !isError && filtered.length === 0 && (
        <div
          className="glass-card"
          style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, padding: 40, textAlign: 'center' }}
        >
          <h2 style={{ margin: 0, fontSize: 19, fontWeight: 800 }}>
            {search || filter !== 'all'
              ? 'No matching recordings.'
              : 'Your first thought belongs here.'}
          </h2>
          <p style={{ margin: 0, color: 'var(--text-secondary)', maxWidth: 380 }}>
            {search || filter !== 'all'
              ? 'Try another search query or stage filter.'
              : 'Record a voice note directly in Echo or import an audio file to start transcribing.'}
          </p>
          {!search && filter === 'all' && (
            <Link to="/record" className="breeze-btn primary" style={{ marginTop: 6 }}>
              <IconMic size={15} />
              New recording
            </Link>
          )}
        </div>
      )}

      {!isLoading && !isError && filtered.length > 0 && (
        <div className="recording-stack">
          {filtered.map((recording) => (
            <RecordingCard key={recording.id} recording={recording} />
          ))}
        </div>
      )}
    </>
  )
}
