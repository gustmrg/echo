const API_BASE = '/api'

export class ApiError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${API_BASE}${path}`, init)
  } catch {
    throw new ApiError('Could not reach the server. Check your connection or API status.', 0)
  }

  if (!res.ok) {
    const body = await res.text().catch(() => '')
    let message = body.trim()
    try {
      const problem = JSON.parse(body)
      message =
        typeof problem === 'string'
          ? problem
          : (problem.detail ?? problem.title ?? message)
    } catch {
      /* Plain-text error response. */
    }
    throw new ApiError(message || `Request failed (${res.status})`, res.status)
  }

  if (res.status === 204) return undefined as T
  return res.json() as Promise<T>
}
