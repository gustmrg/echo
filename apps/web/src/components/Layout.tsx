import { Link, Outlet, useRouterState } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { newestFirst, recordingsQuery } from '../lib/recording-query'
import { usePwa } from '../pwa/usePwaInstall'
import { useOfflineOutbox } from '../pwa/useOfflineOutbox'
import Brand from './Brand'
import {
  Button,
  IconDownload,
  IconHome,
  IconMic,
  IconSettings,
  IconSparkle,
} from './ui'

export default function Layout() {
  const { pathname, searchStr } = useRouterState({
    select: (state) => ({
      pathname: state.location.pathname,
      searchStr: state.location.searchStr,
    }),
  })
  const isUploadTab =
    pathname === '/record' && new URLSearchParams(searchStr).get('mode') === 'upload'
  const { data } = useQuery(recordingsQuery)
  const pwa = usePwa()
  const outbox = useOfflineOutbox()

  const recent = newestFirst(data).slice(0, 3)
  const current = data?.find((r) => pathname.includes(r.id))
  const breadcrumb = current
    ? (current.title ?? current.fileName)
    : pathname === '/record'
      ? 'New recording'
      : pathname === '/outputs'
        ? 'Saved outputs'
        : pathname === '/settings'
          ? 'PWA & settings'
          : 'Library'

  const pendingCount = outbox.entries.length
  const syncTone = !pwa.online
    ? 'warning'
    : pendingCount > 0
      ? 'warning'
      : 'success'
  const syncLabel = !pwa.online
    ? pendingCount > 0
      ? `Offline · ${pendingCount} queued`
      : 'Offline mode'
    : pendingCount > 0
      ? `${pendingCount} queued`
      : 'Synced'

  return (
    <div className="breeze-shell">
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>

      {/* Desktop Glass Sidebar */}
      <aside className="breeze-sidebar">
        <Link to="/" aria-label="Echo home">
          <Brand />
        </Link>

        <Link to="/record" search={{ mode: 'record' }} className="breeze-btn primary">
          <IconMic size={16} />
          New recording
        </Link>

        <nav className="sidebar-nav" aria-label="Workspace">
          <Link
            to="/"
            activeOptions={{ exact: true }}
            activeProps={{ className: 'sidebar-link active' }}
            inactiveProps={{ className: 'sidebar-link' }}
          >
            <span className="sidebar-link-main">
              <IconHome size={17} />
              <span>Recordings</span>
            </span>
            {data && <span className="nav-badge">{data.length}</span>}
          </Link>

          <Link
            to="/outputs"
            activeProps={{ className: 'sidebar-link active' }}
            inactiveProps={{ className: 'sidebar-link' }}
          >
            <span className="sidebar-link-main">
              <IconSparkle size={17} />
              <span>Saved outputs</span>
            </span>
          </Link>

          <Link
            to="/settings"
            activeProps={{ className: 'sidebar-link active' }}
            inactiveProps={{ className: 'sidebar-link' }}
          >
            <span className="sidebar-link-main">
              <IconSettings size={17} />
              <span>PWA & status</span>
            </span>
            {pendingCount > 0 && <span className="nav-badge">{pendingCount}</span>}
          </Link>
        </nav>

        {recent.length > 0 && (
          <div className="sidebar-recent">
            <p className="eyebrow" style={{ padding: '0 10px 4px' }}>
              Recent notes
            </p>
            {recent.map((recording) => (
              <Link
                key={recording.id}
                to="/recordings/$recordingId"
                params={{ recordingId: recording.id }}
                className="sidebar-recent-link"
              >
                {recording.title ?? recording.fileName}
              </Link>
            ))}
          </div>
        )}

        <div className="sidebar-pwa-card">
          <div className="sidebar-pwa-title">
            <span>Echo PWA</span>
            <span className={`status-chip ${syncTone}`} style={{ padding: '2px 8px', fontSize: 10.5 }}>
              <span className="dot" aria-hidden="true" />
              {syncLabel}
            </span>
          </div>
          <p className="sidebar-pwa-desc">
            {pwa.isStandalone
              ? 'Running as an installed standalone app with IndexedDB capture recovery.'
              : 'Install Echo on your device for instant voice capture and offline draft storage.'}
          </p>
          {pwa.canInstall && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void pwa.install()}
            >
              <IconDownload size={14} />
              Install app
            </Button>
          )}
          {pwa.swStatus === 'update-ready' && (
            <Button variant="primary" size="sm" onClick={pwa.applyUpdate}>
              Reload update
            </Button>
          )}
        </div>
      </aside>

      {/* Main Column */}
      <div className="breeze-main">
        <header className="breeze-topbar">
          <Link to="/" className="topbar-mobile-brand" aria-label="Echo home">
            <Brand />
          </Link>

          <div className="topbar-breadcrumb">
            <span>Workspace</span>
            <span aria-hidden="true">›</span>
            <strong>{breadcrumb}</strong>
          </div>

          <div className="topbar-right">
            <Link to="/settings" className={`status-chip ${syncTone}`}>
              <span className="dot" aria-hidden="true" />
              {syncLabel}
            </Link>
            {pwa.canInstall && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void pwa.install()}
              >
                <IconDownload size={14} />
                Install
              </Button>
            )}
          </div>
        </header>

        <main id="main-content" className="breeze-content">
          <Outlet />
        </main>
      </div>

      {/* Mobile Floating Glass Pill Dock */}
      <div className="mobile-pill-dock">
        <nav className="mobile-pill-nav" aria-label="Mobile navigation">
          <Link
            to="/"
            activeOptions={{ exact: true }}
            activeProps={{ className: 'pill-link active' }}
            inactiveProps={{ className: 'pill-link' }}
          >
            <IconHome size={18} />
            <span>Notes</span>
          </Link>

          <Link
            to="/outputs"
            activeProps={{ className: 'pill-link active' }}
            inactiveProps={{ className: 'pill-link' }}
          >
            <IconSparkle size={18} />
            <span>Outputs</span>
          </Link>

          <Link
            to="/record"
            search={{ mode: 'record' }}
            className="pill-fab"
            aria-label="New recording"
          >
            <IconMic size={22} />
          </Link>

          <Link
            to="/record"
            search={{ mode: 'upload' }}
            className={isUploadTab ? 'pill-link active' : 'pill-link'}
          >
            <IconDownload size={18} />
            <span>Import</span>
          </Link>

          <Link
            to="/settings"
            activeProps={{ className: 'pill-link active' }}
            inactiveProps={{ className: 'pill-link' }}
          >
            <IconSettings size={18} />
            <span>PWA</span>
          </Link>
        </nav>
      </div>
    </div>
  )
}
