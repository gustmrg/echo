# Echo — Features

> **Last updated:** December 17, 2026
> **Status:** Private beta. Core workflow, Google sign-in and per-user AI keys are implemented.

Echo turns spoken audio into structured text: record or import audio, transcribe it,
review the transcript, and let AI reshape it into a blog post, interview, notes or
news brief. Work is saved on the server, so any note can be picked up later.

## Architecture at a glance

| Component | Stack | Responsibility |
|---|---|---|
| Web (`apps/web`) | React 19, Vite, TanStack Router/Query, Tailwind v4, PWA | Capture, library, review, refinement UI, settings |
| API (`apps/api`) | ASP.NET Core 11 Minimal API, EF Core + SQLite | Auth, ownership, recordings, revisions, job outbox, provider keys |
| Worker (`apps/worker-ts`) | Node 24, TypeScript | Consumes jobs, reads audio from S3, calls AI providers |
| Messaging | RabbitMQ | `echo.jobs` / `echo.results`, publisher confirms, at-least-once |
| Object storage | SeaweedFS (dev), AWS S3 (prod) | Original audio, keyed `recordings/<id>/<random>.<ext>` |

Only the API touches SQLite. See [job queue protocol](JOB-QUEUE.md) for delivery guarantees.

## Feature status

| # | Feature | Status |
|---|---|---|
| F1 | Audio capture | Implemented |
| F2 | Transcription | Implemented |
| F3 | Transcript review and editing | Implemented |
| F4 | AI refinement | Implemented |
| F5 | Output and export | Implemented |
| F6 | Authentication (Google SSO) | Implemented |
| F7 | Library and history | Implemented (rename and playback are API-only) |
| F8 | AI provider settings (bring your own key) | Implemented |
| F9 | Installable PWA and offline capture | Implemented |
| F10 | Local models | Planned |

---

## F1: Audio capture

- Live recording with `MediaRecorder`: start, pause, resume, stop, live waveform and timer.
- Recordings stop automatically at **30 minutes**; uploads are limited to **25 MB**.
- File import for MP3, WAV, M4A/MP4, WebM, OGG and FLAC. The API checks the declared
  type against the file signature before storing it.
- Uploads carry an `Idempotency-Key`; retrying the same file returns the original recording,
  and reusing a key with different audio is rejected.
- A stopped recording stays in the page until it is uploaded or discarded, with a
  "Download audio" escape hatch if the upload keeps failing.

## F2: Transcription

- Runs asynchronously: the upload commits the recording and a transcription job, and the
  worker processes it through RabbitMQ. Status moves `pending → transcribing → transcribed | failed`.
- Providers: **OpenAI**, **OpenRouter** and **Groq**, chosen per user (F8) or by the server default.
- Transient provider failures are retried (one redelivery per attempt, up to three attempts with
  5 s / 10 s backoff). A rejected API key, missing configuration or unsupported audio fails
  immediately with a message the user can act on.
- Failed transcriptions can be retried manually; the retry reuses the stored audio.

## F3: Transcript review and editing

- Editable transcript with undo/redo, word and character counts.
- Edits are saved to the server against a revision number (optimistic concurrency); a save from
  a stale session is rejected instead of overwriting newer text.
- The browser keeps only a recovery draft per revision; leaving the editor waits for the save.
- The original transcription is kept alongside the edited text.

## F4: AI refinement

| Format | Behavior |
|---|---|
| Blog post | Introduction, headings, conclusion; preserves the author's voice |
| Interview | Readable exchange; keeps speaker labels only when present, never invents them |
| Notes | Topics, decisions, open questions and action items |
| News brief | Most important facts first, then supporting details |

- Prompts live in the worker and are versioned (`prompt_version` is stored with each output).
- The job snapshots the transcript it was asked to refine, so later edits never change it.
- Outputs belong to a transcript revision; editing the text hides older outputs from the current view.
- "Regenerate" creates a new output; otherwise an existing or in-flight output for the same
  revision and format is reused.

## F5: Output and export

- Formatted Markdown preview, one-click copy and **Download .md**.
- "Saved outputs" lists the latest output per recording and format for current revisions.

## F6: Authentication (Google SSO)

- Sign-in with Google (OAuth 2.0 / OpenID Connect) handled entirely by the API. The browser
  receives an `HttpOnly`, `SameSite=Lax` session cookie; the SPA never sees tokens.
- Access is restricted by an **allowlist** of emails and/or `@domain` entries
  (`ECHO_ALLOWED_EMAILS`). Only Google-verified emails are accepted.
- The allowlist is re-checked on every request, so removing an email revokes existing sessions.
- Sessions last 30 days with sliding expiration and survive API restarts (Data Protection keys
  are persisted in the API volume).
- Every recording, output and setting belongs to a user; other users get `404`.
- Recordings created before accounts existed are adopted by the first account that signs in.
- Development and tests can enable `POST /auth/dev-login` (allowlisted emails only, never in Production).

## F7: Library and history

- Recordings list, newest first, with search by title or file name and status filters
  (filtering happens in the browser over the full list).
- Detail view with status, transcript and outputs.
- Delete removes the recording, its jobs, outputs and stored audio.
- Rename (`PATCH /api/recordings/{id}`) and audio streaming (`GET /api/recordings/{id}/audio`)
  exist in the API but have no UI yet.

## F8: AI provider settings (bring your own key)

- Each user saves API keys for OpenAI, OpenRouter and Groq in **Settings**. Keys are write-only:
  the UI shows only the last four characters.
- Transcription and refinement each get their own provider and optional model; an empty model
  uses the provider default. "Server default" uses the worker's environment configuration.
- Keys are encrypted with AES-256-GCM (`PROVIDER_KEY_SECRET`, shared by API and worker) when
  saved. The same ciphertext is stored in SQLite and sent in the job message; only the worker
  decrypts it. Neither the database, the outbox nor RabbitMQ holds a plaintext key.
- The selection is resolved when a job is dispatched, so a corrected key applies to the next retry.
- Removing a key clears any selection that used it.

## F9: Installable PWA and offline capture

- Web manifest, icons and a service worker with an offline app shell. API and sign-in routes
  are never cached.
- Recordings captured offline are kept in an IndexedDB outbox and uploaded when the connection returns.
- Screen Wake Lock keeps mobile screens on while recording.

## F10: Local models (planned)

Support for local transcription and refinement (for example Ollama or a whisper.cpp server)
through an OpenAI-compatible base URL. It needs a decision on how user-supplied URLs are
allowed without opening the worker to SSRF.

---

## Data model

```text
User ─┬─< ProviderCredential (provider, encrypted key, hint)
      └─< Recording (audio key, transcript, edited text, revision)
              ├── TranscriptionJob (status, attempts, claim token)
              └─< RefinementJob (format, revision, source snapshot, output)
                      └─< RefinementRequest (client request key → job)
JobOutboxMessage (prepared job messages awaiting broker confirmation)
```

## Not yet covered

- Production hosting for the web app (Compose runs API, worker and infrastructure only).
- Rename, audio playback and server-side pagination in the web UI (all exist in the API).
- A "test connection" check when saving a provider key; invalid keys surface on the first job.
- Local models (F10).
