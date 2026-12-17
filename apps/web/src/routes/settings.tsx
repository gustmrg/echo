import { useQuery, useQueryClient } from '@tanstack/react-query'
import { getMe, meQueryKey, signOut } from '../api/auth'
import AiProviderSettings from '../components/AiProviderSettings'
import { usePwa } from '../pwa/usePwaInstall'
import { useOfflineOutbox } from '../pwa/useOfflineOutbox'
import OutboxBanner from '../components/OutboxBanner'
import { Button, IconDownload, IconPhone, IconRefresh } from '../components/ui'

export default function SettingsPage() {
  const queryClient = useQueryClient()
  const { data: me } = useQuery({ queryKey: meQueryKey, queryFn: getMe, staleTime: Infinity })
  const pwa = usePwa()
  const outbox = useOfflineOutbox()
  const wakeLockSupported =
    typeof navigator !== 'undefined' && 'wakeLock' in navigator

  const metrics = [
    {
      label: 'Connectivity',
      value: pwa.online ? 'Online' : 'Offline',
      tone: pwa.online ? 'success' : 'warning',
    },
    {
      label: 'Service Worker',
      value: pwa.swStatus.replace('-', ' '),
      tone: pwa.swStatus === 'active' ? 'success' : pwa.swStatus === 'error' ? 'danger' : 'accent',
    },
    {
      label: 'Offline Queue',
      value: `${outbox.entries.length} queued`,
      tone: outbox.entries.length > 0 ? 'warning' : 'success',
    },
    {
      label: 'Wake Lock',
      value: wakeLockSupported ? 'Supported' : 'Unavailable',
      tone: wakeLockSupported ? 'success' : 'accent',
    },
  ]

  return (
    <>
      <header className="page-header">
        <div>
          <p className="eyebrow">App preferences</p>
          <h1 className="page-title">Settings.</h1>
        </div>
      </header>

      <OutboxBanner />

      {me && (
        <section
          className="glass-card"
          aria-label="Account"
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: 16, flexWrap: 'wrap' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
            {me.pictureUrl && (
              <img src={me.pictureUrl} alt="" width={36} height={36} referrerPolicy="no-referrer" style={{ borderRadius: '50%' }} />
            )}
            <div style={{ minWidth: 0 }}>
              <strong style={{ display: 'block', fontSize: 15 }}>{me.name ?? me.email}</strong>
              <span style={{ color: 'var(--text-secondary)', fontSize: 13, overflowWrap: 'anywhere' }}>{me.email}</span>
            </div>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={async () => {
              await signOut()
              queryClient.clear()
              queryClient.setQueryData(meQueryKey, null)
            }}
          >
            Sign out
          </Button>
        </section>
      )}

      <AiProviderSettings />

      <section
        className="glass-card glass-card-featured"
        style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 16 }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 8,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <IconPhone size={18} />
            <strong style={{ fontSize: 15 }}>Install Echo as an app</strong>
          </div>
          <span className={`status-chip ${pwa.isStandalone ? 'success' : 'accent'}`}>
            <span className="dot" aria-hidden="true" />
            {pwa.isStandalone ? 'Installed' : 'Browser tab'}
          </span>
        </div>

        <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 13 }}>
          {pwa.isStandalone
            ? 'Running in standalone PWA mode with offline draft recovery.'
            : pwa.isIos
              ? 'Tap Share in Safari and choose “Add to Home Screen” to install.'
              : 'Install Echo from your browser for standalone window launch and offline capture.'}
        </p>

        {(pwa.canInstall || pwa.swStatus === 'update-ready') && (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 2 }}>
            {pwa.canInstall && (
              <Button size="sm" onClick={() => void pwa.install()}>
                <IconDownload size={14} />
                Install Echo
              </Button>
            )}
            {pwa.swStatus === 'update-ready' && (
              <Button variant="secondary" size="sm" onClick={pwa.applyUpdate}>
                <IconRefresh size={14} />
                Apply update
              </Button>
            )}
          </div>
        )}
      </section>

      <section className="status-tiles-grid" aria-label="App diagnostics">
        {metrics.map((item) => (
          <div key={item.label} className="glass-card status-tile">
            <span className="status-tile-label">{item.label}</span>
            <div className="status-tile-value">
              <span className={`status-dot-inline ${item.tone}`} aria-hidden="true" />
              <span style={{ textTransform: 'capitalize' }}>{item.value}</span>
            </div>
          </div>
        ))}
      </section>
    </>
  )
}
