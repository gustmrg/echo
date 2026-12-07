# Echo Web (Breeze Glass PWA)

Audio-first note-taking Progressive Web App built with React 19, Vite, Tailwind CSS v4, TanStack Router, and TanStack Query.

## PWA Capabilities

- **Installable standalone app** (`manifest.webmanifest` + PNG/SVG icons + app shortcuts)
- **Offline app shell** via Service Worker (`public/sw.js`, keeping `/api/*` network-only)
- **Offline capture outbox** backed by IndexedDB (`src/pwa/outbox.ts`) so recordings captured or imported without connectivity are persisted locally and synced with idempotency keys once online
- **Screen Wake Lock** (`src/pwa/useWakeLock.ts`) during live recording to prevent mobile screen sleep
- **Breeze Glass responsive shell** with desktop translucent sidebar and mobile floating glass pill navigation

## Development

```bash
pnpm install --frozen-lockfile
pnpm dev
```

Default API proxy target is `http://localhost:8080`. Override with `API_PROXY_TARGET=http://localhost:5143 pnpm dev`.

## Verification

```bash
pnpm lint
pnpm test
pnpm build
pnpm test:e2e
```
