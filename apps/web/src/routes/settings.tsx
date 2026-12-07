import { usePwa } from '../pwa/usePwaInstall'
import { useOfflineOutbox } from '../pwa/useOfflineOutbox'
import OutboxBanner from '../components/OutboxBanner'
import { Button, IconDownload, IconPhone, IconRefresh } from '../components/ui'

export default function SettingsPage() {
  const pwa = usePwa()
  const outbox = useOfflineOutbox()
  const wakeLockSupported =
    typeof navigator !== 'undefined' && 'wakeLock' in navigator

  return (
    <>
      <header className="page-header">
        <div>
          <p className="eyebrow">Progressive Web App</p>
          <h1 className="page-title">PWA & status.</h1>
          <p className="page-subtitle">
            Install Echo on desktop or mobile, monitor offline storage, and manage queued recordings.
          </p>
        </div>
      </header>

      <OutboxBanner />

      <section className="glass-card glass-card-featured" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <IconPhone size={20} />
            <strong style={{ fontSize: 16 }}>Install Echo as an app</strong>
          </div>
          <span className={`status-chip ${pwa.isStandalone ? 'success' : 'accent'}`}>
            <span className="dot" aria-hidden="true" />
            {pwa.isStandalone ? 'Installed (standalone)' : 'Browser tab'}
          </span>
        </div>

        <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 13.5 }}>
          {pwa.isStandalone
            ? 'Echo is running in standalone PWA mode with app-shell caching and IndexedDB recording recovery.'
            : pwa.isIos
              ? 'On iOS Safari, tap the Share button in the bottom bar and choose “Add to Home Screen” to install Echo.'
              : 'Install Echo from your browser to launch it in its own window with quick voice capture shortcuts.'}
        </p>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {pwa.canInstall && (
            <Button onClick={() => void pwa.install()}>
              <IconDownload size={15} />
              Install Echo PWA
            </Button>
          )}
          {pwa.swStatus === 'update-ready' && (
            <Button variant="secondary" onClick={pwa.applyUpdate}>
              <IconRefresh size={15} />
              Apply available update
            </Button>
          )}
        </div>
      </section>

      <section
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: 14,
        }}
      >
        <div className="glass-card">
          <p className="eyebrow">Connectivity</p>
          <p style={{ margin: '8px 0 0', fontSize: 18, fontWeight: 800 }}>
            {pwa.online ? 'Online' : 'Offline'}
          </p>
          <p style={{ margin: '4px 0 0', fontSize: 12.5, color: 'var(--text-secondary)' }}>
            {pwa.online
              ? 'Connected to the Echo API.'
              : 'Captures are saved locally until connectivity returns.'}
          </p>
        </div>

        <div className="glass-card">
          <p className="eyebrow">Service Worker</p>
          <p style={{ margin: '8px 0 0', fontSize: 18, fontWeight: 800, textTransform: 'capitalize' }}>
            {pwa.swStatus.replace('-', ' ')}
          </p>
          <p style={{ margin: '4px 0 0', fontSize: 12.5, color: 'var(--text-secondary)' }}>
            Caches the Breeze Glass app shell while keeping /api requests network-only.
          </p>
        </div>

        <div className="glass-card">
          <p className="eyebrow">Offline Outbox</p>
          <p style={{ margin: '8px 0 0', fontSize: 18, fontWeight: 800 }}>
            {outbox.entries.length} queued
          </p>
          <p style={{ margin: '4px 0 0', fontSize: 12.5, color: 'var(--text-secondary)' }}>
            Stored in IndexedDB with UUID idempotency keys to avoid duplicate uploads.
          </p>
        </div>

        <div className="glass-card">
          <p className="eyebrow">Screen Wake Lock</p>
          <p style={{ margin: '8px 0 0', fontSize: 18, fontWeight: 800 }}>
            {wakeLockSupported ? 'Supported' : 'Unavailable'}
          </p>
          <p style={{ margin: '4px 0 0', fontSize: 12.5, color: 'var(--text-secondary)' }}>
            Prevents mobile screens from dimming while actively capturing voice notes.
          </p>
        </div>
      </section>
    </>
  )
}
