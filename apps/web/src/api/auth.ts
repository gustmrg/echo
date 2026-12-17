import { ApiError, apiFetch } from './client'

export interface CurrentUser {
  id: string
  email: string
  name: string | null
  pictureUrl: string | null
}

export const meQueryKey = ['me'] as const

// null means "signed out"; network failures still throw so offline use is not mistaken for a logout.
export async function getMe(): Promise<CurrentUser | null> {
  try {
    return await apiFetch<CurrentUser>('/me')
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null
    throw error
  }
}

export function signInWithGoogle(returnUrl: string) {
  window.location.assign(`/auth/login?returnUrl=${encodeURIComponent(returnUrl)}`)
}

export async function signOut(): Promise<void> {
  await fetch('/auth/logout', { method: 'POST' })
}
