# Echo

Echo is an audio-first note-taking app. Record or import audio, keep your
recordings in a personal library, and turn them into useful text with AI
whenever you're ready.

Start with a transcription, review it if needed, then choose how to shape
your note: a blog post, an interview, organized thoughts, or a news brief.
Your original audio remains the source material.

## What you can create

- **Blog post**: transcribe, review, and refine into a publishable post
- **Interview**: dialog format that preserves each speaker's personality
- **Notes**: capture scattered thoughts and organize them without forcing them into a formal article
- **News brief**: factual summary with clear points and bullets

## How it works

1. Record or import audio and save it to your library
2. Generate an initial transcription
3. Return to your notes whenever you're ready
4. Review and edit the transcript if needed
5. Choose an output format: Blog, Interview, Notes, or News
6. Ask AI to organize and polish the text
7. Review, copy, or export the result

You don't need to finish the entire workflow at once. Keep multiple
recordings and return to any note later to review or format it.

## AI providers

Each user brings their own key for **OpenAI**, **OpenRouter** or **Groq** in
Settings, and picks a provider and model separately for transcription and for
refinement. Keys are encrypted with AES-256-GCM when saved; only the worker can
decrypt them. Users without a selection fall back to the server default
configured in `.env` (optional).

Local model support is part of the intended scope and still needs to be
implemented and validated.

## Current scope

Echo targets private use: sign-in is restricted to an email allowlist and every
recording, output and key belongs to one user. Production hosting for the web
app is not part of this milestone. See [features](docs/FEATURES.md) and the
[current assessment](plans/current-state-assessment.md).

## Architecture

The API is the only service with access to SQLite. A TypeScript worker consumes
RabbitMQ messages and returns results through a separate queue. Development uses
SeaweedFS S3; production uses AWS S3.

```text
API + SQLite/outbox → RabbitMQ jobs → TypeScript worker + S3 + AI
API + SQLite        ← RabbitMQ results ← worker
```

Uploads commit recording/job rows atomically. The API dispatcher creates durable
outbox messages and publishes with confirms. It also consumes results, updating
recordings and refinements idempotently using claim tokens. The worker downloads
audio to a temporary file, processes it, publishes a confirmed result, and acks.
Transient failures requeue; the API bounds automatic retries. Transcript edits and
refinement source revisions retain their existing optimistic concurrency semantics.

See [job queue protocol and upgrade procedure](docs/JOB-QUEUE.md).

## API

ASP.NET Core 11 Minimal API (`apps/api`). In Development, the OpenAPI document is
at `/openapi/v1.json` and the Scalar reference at `/scalar`. Errors are RFC 9457
problem details.

Everything under `/api` requires a session cookie and only returns the caller's data.

| Endpoint | Purpose |
|---|---|
| `GET /auth/login?returnUrl=` | Start Google sign-in (browser navigation) |
| `POST /auth/logout` | Clear the session |
| `POST /auth/dev-login` | Development/Testing only, when `Auth:DevLogin` is enabled |
| `GET /api/me` | The signed-in user |
| `GET/PUT /api/settings/ai` | Provider key status and transcription/refinement selection |
| `PUT/DELETE /api/settings/ai/keys/{provider}` | Save (write-only) or remove a key for `openai`, `openrouter` or `groq` |
| `POST /api/recordings` | Upload audio (`Idempotency-Key` UUID header) and queue transcription |
| `GET /api/recordings` | Newest first; optional `status`, `q`, `page`, `pageSize` (`X-Total-Count` header) |
| `GET/PATCH/DELETE /api/recordings/{id}` | Read, rename (`{title}`), or delete with audio and outputs |
| `GET /api/recordings/{id}/audio` | Stream the original audio (`?download=true` for an attachment) |
| `PUT /api/recordings/{id}/transcript` | Save edits against `expectedRevision` |
| `POST /api/recordings/{id}/retry` | Retry the failed transcription matching `expectedRetryCount` |
| `GET/POST /api/recordings/{id}/refinements` | Outputs for the current revision / queue one by `requestKey` |
| `GET /api/outputs` | Latest completed output per recording and format; optional `format`, `page`, `pageSize` |
| `GET /health/live`, `GET /health/ready` | Liveness; readiness checks SQLite and RabbitMQ |

The .NET 11 rewrite starts a new migration history. Databases created by earlier
API versions are not upgraded: remove the `appdata` volume (or the SQLite file)
before starting it. Recordings created before accounts existed are adopted by the
first account that signs in.

## Run with Docker Compose

From the project root, create a local environment file:

```bash
cp .env.example .env
```

Fill in the required values in `.env`:

```dotenv
GOOGLE_CLIENT_ID=...apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=...
ECHO_ALLOWED_EMAILS=you@example.com,@your-company.com
PROVIDER_KEY_SECRET=   # openssl rand -base64 32
```

`OPENROUTER_API_KEY` (or `OPENAI_API_KEY`/`GROQ_API_KEY` with a matching
`TRANSCRIPTION_PROVIDER`) is optional: it becomes the server default for users
who have not saved a key in Settings.

### Google sign-in setup

1. In Google Cloud Console, create an OAuth client of type **Web application**.
2. Add the authorized redirect URI `http://localhost:5173/signin-google` for
   development, and `https://<your-domain>/signin-google` for production.
3. Put the client id and secret in `.env` and list who may sign in in
   `ECHO_ALLOWED_EMAILS` (emails and/or `@domain` entries; empty blocks everyone).

Sign-in must happen on the web app's origin: Vite forwards `/auth` and
`/signin-google` to the API keeping the browser's host, so Google redirects back
through the same origin that owns the session cookie. Behind a reverse proxy the
production overlay enables `ASPNETCORE_FORWARDEDHEADERS_ENABLED` so the redirect
URI uses HTTPS. To work locally without Google, set `ECHO_DEV_LOGIN=true` and call
`POST /auth/dev-login` with an allowlisted email (Development only).

Sessions use an `HttpOnly`, `SameSite=Lax` cookie that lasts 30 days. Data
Protection keys are persisted in the `appdata` volume, so restarts keep users
signed in. Changing `PROVIDER_KEY_SECRET` makes saved keys unreadable; users then
save them again.

Start the local stack:

```bash
docker compose up --build
```

The Compose stack starts the API on `http://localhost:8080`, the worker,
RabbitMQ (AMQP `localhost:5672`, management `http://localhost:15672`), and
SeaweedFS (`http://localhost:8333`). The API alone mounts `appdata` for SQLite.
RabbitMQ and SeaweedFS have separate durable volumes.

Local broker credentials are `echo` / `echo-dev-only`; S3 credentials are
`echo-dev` / `echo-dev-secret`, with bucket `echo` by default. These examples
are for local development. Replace broker credentials/URL for production.

Production uses `docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d`.
This excludes the development override and SeaweedFS; configure the real S3 bucket
and AWS credentials/role. The API should be exposed through your private reverse proxy.

Useful commands:

```bash
docker compose logs -f api worker
docker compose down
docker compose down -v
```

Use `docker compose down -v` only when you want to remove the SQLite database
and the RabbitMQ/S3 data volumes.

## Run the web app

Use Node 24+, pnpm 10.34.5, and .NET 11. From `apps/web`, run
`pnpm install --frozen-lockfile`, then `pnpm dev`. The default API target is
`http://localhost:5143` for `dotnet run`; when using Compose, launch Vite with
`API_PROXY_TARGET=http://localhost:8080 pnpm dev`.

Per-user selections in Settings take precedence. The server default uses the
transcription provider's credentials for refinement too. `REFINEMENT_MODEL`
optionally overrides its default (`openai/gpt-4.1-mini` on OpenRouter,
`gpt-4.1-mini` on OpenAI, `llama-3.3-70b-versatile` on Groq), and
`REFINEMENT_BASE_URL` its chat endpoint. `JOB_TIMEOUT_MS` defaults to 120 seconds.
RabbitMQ manages redelivery after worker interruption.

Stopped audio is retained in the current page until uploaded or discarded; use
Download audio before closing the page. Upload retries reuse a UUID key, and the
API rejects reuse with different audio. Edits save to the server; leaving the
editor waits for saving and blocks on a conflict or network failure. Browser
storage is only a recovery draft. Outputs always refer to the saved revision that
created them; changing the text hides older outputs from the current view.

## Verification

From the repository root:

```bash
dotnet tool restore
dotnet test apps/api/Echo.slnx
pnpm --dir apps/worker-ts install --frozen-lockfile
pnpm --dir apps/worker-ts typecheck
pnpm --dir apps/worker-ts test
pnpm --dir apps/worker-ts lint
pnpm --dir apps/worker-ts build
pnpm --dir apps/web install --frozen-lockfile
pnpm --dir apps/web test
pnpm --dir apps/web lint
pnpm --dir apps/web build
pnpm --dir apps/web exec playwright install chromium
pnpm --dir apps/web test:e2e
```

Start test infrastructure with `docker compose -p echo-tests up -d --wait rabbitmq seaweedfs`
before the browser tests. The test harness creates unique queues, a temporary API
database and a unique S3 bucket, then removes them at shutdown. It runs the real API,
RabbitMQ worker and S3 adapters with a local AI provider stub (no paid calls).
It checks upload recovery, durable editing, refinement, bounded retries and deletion.
Stop test infrastructure afterward with `docker compose -p echo-tests down`.
API tests verify migrations, outbox durability, duplicate/stale results and retry bounds.
API and browser tests sign in through `POST /auth/dev-login` with `@example.com` emails.

## License

MIT - see [LICENSE](LICENSE).
