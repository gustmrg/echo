// A failure that retrying cannot fix (bad key, missing configuration, unsupported audio).
// Its message is shown to the user, so it must never contain secrets or provider response bodies.
export class NonRetryableError extends Error {
  override readonly name: string = 'NonRetryableError'
}
