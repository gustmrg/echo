# Echo Current-State Assessment

**Assessed:** 2026-12-17
**Baseline:** `main` at `d61dbda` plus the `feat/sso-and-provider-settings` branch (Google sign-in,
ownership, per-user AI keys)
**Supersedes:** the 2026-08-23 assessment of the Go-worker prototype

## Executive summary

Echo is a working end-to-end application for private use. Upload, transcription, review, AI
refinement and export run against real infrastructure (SQLite, RabbitMQ, S3) and real providers,
and CI runs unit, integration and browser tests on every push.

Every critical finding from August is resolved: the Go worker and its schema drift are gone,
RabbitMQ is the single dispatch path behind a transactional outbox, job transitions are fenced by
claim tokens with bounded retries, the dev proxy is fixed, and refinement and transcript revisions
are durable on the server. The last blocker for multi-user use, authentication and ownership, is
implemented on the current branch.

What remains is about running Echo outside a developer machine (web hosting, secrets, broker
credentials), scaling the library views, and a few UI gaps over existing API features.

## Resolved since the previous assessment

| Previous finding | Resolution |
|---|---|
| Worker incompatible with migrated schema | Go worker removed; the TypeScript worker never touches SQLite |
| Two competing dispatch mechanisms | RabbitMQ only, fed by a SQLite outbox with publisher confirms |
| Non-atomic, unrecoverable job transitions | Claim tokens, idempotent result handling, 3 attempts with backoff |
| Broken web dev proxy | Proxy keeps the `/api` prefix; `/auth` and `/signin-google` added |
| No integration coverage or CI | API tests, worker unit + RabbitMQ recovery tests, Playwright e2e, CI workflow |
| No authentication or ownership | Google SSO with allowlist; every query scoped by user (this branch) |
| Upload lost on failure | Recording kept until uploaded; IndexedDB outbox for offline capture |
| Browser-local transcript and outputs | Server-side revisions and outputs; browser keeps only a recovery draft |
| Mocked refinement | Real provider calls through the worker, prompt-versioned |
| High-severity NuGet advisories | No advisories reported by the .NET 11 build |
| Obsolete feature documentation | `docs/FEATURES.md` rewritten as built |

## Current findings

### 1. The web app has no production hosting path

- **Category:** Deployment
- **Impact:** High for anyone deploying Echo. Compose runs the API, worker and infrastructure, but
  the SPA only runs through `pnpm dev`. Google sign-in also needs the web app and API on one origin.
- **Effort:** S–M
- **Evidence:** `docker-compose.yml` has no web service; the API serves no static files.
- **Recommended response:** Either serve the built SPA from the API (`UseStaticFiles` + fallback to
  `index.html`), or add a reverse proxy service (e.g. Caddy) that serves `dist/` and forwards
  `/api`, `/auth` and `/signin-google`. The first keeps one container and one origin.

### 2. Production secrets and broker credentials rely on operator discipline

- **Category:** Security / deployment
- **Impact:** Medium–High. Compose falls back to the development RabbitMQ password `echo-dev-only`
  when `RABBITMQ_PASSWORD` is unset, and nothing fails fast in Production.
  `PROVIDER_KEY_SECRET` has no rotation path: changing it makes every saved key unreadable.
  ASP.NET Data Protection keys sit unencrypted in the same volume as SQLite.
- **Effort:** S
- **Evidence:** `docker-compose.yml` defaults; `ProviderKeyCipher` uses one key; the API logs
  "No XML encryptor configured" on startup.
- **Recommended response:** Make the production overlay require broker credentials and
  `PROVIDER_KEY_SECRET` (`${VAR:?}`); document backup of the secret; consider a key id prefix on
  ciphertexts to allow rotation; optionally protect Data Protection keys with a certificate.

### 3. The library loads every recording with full transcripts

- **Category:** Performance
- **Impact:** Medium as libraries grow. The web app requests the unpaginated list and filters in
  the browser; each list item includes `transcribedText` and `editedText`.
- **Effort:** S
- **Evidence:** `apps/web/src/api/recordings.ts` calls `/recordings` without paging;
  `RecordingResponse` is shared by list and detail.
- **Recommended response:** Add a summary DTO for the list, use the existing `page`/`pageSize`/`q`/
  `status` parameters from the UI, and keep transcript bodies on the detail endpoint.

### 4. API features without UI

- **Category:** Product
- **Impact:** Low–Medium. Rename (`PATCH /api/recordings/{id}`) and audio playback
  (`GET /api/recordings/{id}/audio`) exist but are unreachable from the app.
- **Effort:** S each
- **Recommended response:** Inline title editing on the detail page and an `<audio>` element that
  streams from the API (cookies are sent automatically on same-origin requests).

### 5. Invalid provider keys surface only on the first job

- **Category:** UX
- **Impact:** Low–Medium. A mistyped key is accepted in Settings; the user learns about it when a
  transcription fails with "rejected the API key". The failure is immediate and non-retryable, so
  no attempts are wasted.
- **Effort:** S–M
- **Recommended response:** A "test key" action. Running it through the worker (a lightweight job)
  keeps provider egress and base URLs out of the API.

### 6. Single API instance by design

- **Category:** Architecture
- **Impact:** Low today. SQLite and the single `RabbitJobTransport` loop assume one API process.
  Running two replicas would contend on SQLite writes and duplicate outbox publishing.
- **Recommended response:** Document as a constraint. Revisit (PostgreSQL, outbox locking) only if
  horizontal scaling becomes a requirement.

### 7. Duplicated provider defaults across API and worker

- **Category:** Maintainability
- **Impact:** Low. Default models per provider exist in `Features/Settings/AiProviders.cs` and
  `src/providers/catalog.ts`. The API always sends an explicit model for per-user jobs, so a
  mismatch only affects the server-default path and what the UI shows as placeholder.
- **Recommended response:** Keep the cross-reference comments; add a contract test if the list grows.

### 8. Local e2e needs the .NET 11 runtime on the host

- **Category:** Developer experience
- **Impact:** Low. `scripts/e2e-stack.mjs` runs the API DLL with the host's `dotnet`. Machines with
  only older SDKs (or none) cannot run Playwright locally; CI is unaffected.
- **Recommended response:** Optionally run the API from its Docker image in the e2e harness.

## Verification results (2026-12-17)

| Check | Result |
|---|---|
| `dotnet test apps/api/Echo.slnx` (SDK 11 in Docker) | 15 passed |
| Worker `typecheck`, `lint`, `test` | Passed, 39 tests |
| Web `lint`, `test`, `build` | Passed, 4 tests |
| Web `test:e2e` | Not run locally (no .NET 11 runtime on host); runs in CI |
| Compose stack, manual | Migration over existing data, 401 without session, allowlist 403, dev login, per-user key transcription and refinement with no server fallback, rejected-key and no-provider errors, cross-user 404s, revocation on allowlist removal, session survives API restart |

## Recommended order

1. Production hosting for the web app on the API origin (finding 1).
2. Fail-fast production secrets and broker credentials (finding 2).
3. List summary DTO and paging in the UI (finding 3).
4. Rename and playback UI (finding 4).
5. Key test action, then local model support (finding 5, roadmap F10).
