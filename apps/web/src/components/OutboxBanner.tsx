import { useNavigate } from '@tanstack/react-router'
import { useOfflineOutbox } from '../pwa/useOfflineOutbox'
import { useOnlineStatus } from '../pwa/usePwaInstall'
import { formatBytes, formatRelativeDate } from '../lib/format'
import { Button, IconDownload, IconRefresh, IconTrash, Spinner } from './ui'

export default function OutboxBanner() {
  const { entries, syncingKey, uploadEntry, syncAll, discardEntry, downloadEntry } =
    useOfflineOutbox()
  const online = useOnlineStatus()
  const navigate = useNavigate()

  if (entries.length === 0) return null

  return (
    <section
      className="glass-card"
      aria-label="Offline upload queue"
      style={{
        borderColor: 'rgba(217, 119, 6, 0.34)',
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
      }}
    >
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
        }}
      >
        <div>
          <p className="eyebrow" style={{ color: 'var(--warning)' }}>
            Offline Outbox · IndexedDB
          </p>
          <strong style={{ fontSize: 15 }}>
            {entries.length}{' '}
            {entries.length === 1
              ? 'recording saved locally awaiting upload'
              : 'recordings saved locally awaiting upload'}
          </strong>
        </div>
        <Button
          variant="secondary"
          size="sm"
          disabled={!online || syncingKey !== null}
          onClick={() => void syncAll()}
        >
          {syncingKey ? <Spinner /> : <IconRefresh size={14} />}
          Sync all
        </Button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {entries.map((item) => {
          const busy = syncingKey === item.key
          return (
            <div
              key={item.key}
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                padding: '10px 12px',
                borderRadius: 'var(--radius-sm)',
                background: 'var(--glass-surface-muted)',
                border: '1px solid var(--glass-border)',
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: 13 }}>{item.fileName}</div>
                <div
                  style={{
                    fontSize: 11.5,
                    color: 'var(--text-secondary)',
                    fontFamily: 'var(--font-mono)',
                  }}
                >
                  {formatBytes(item.sizeBytes)} · {formatRelativeDate(item.createdAt)}
                  {item.lastError ? ` · ${item.lastError}` : ''}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <Button
                  variant="primary"
                  size="sm"
                  disabled={!online || busy}
                  onClick={() => {
                    void uploadEntry(item.key)
                      .then((recording) =>
                        navigate({
                          to: '/recordings/$recordingId',
                          params: { recordingId: recording.id },
                        }),
                      )
                      .catch(() => {})
                  }}
                >
                  {busy ? <Spinner /> : <IconRefresh size={13} />}
                  Retry upload
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => downloadEntry(item.key)}
                >
                  <IconDownload size={13} />
                  Download audio
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  iconOnly
                  aria-label={`Discard ${item.fileName}`}
                  disabled={busy}
                  onClick={() => void discardEntry(item.key)}
                >
                  <IconTrash size={14} />
                </Button>
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}
