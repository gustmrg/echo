import { apiFetch } from './client'

export type AiProviderId = 'openai' | 'openrouter' | 'groq'

export interface AiProvider {
  id: AiProviderId
  name: string
  hasKey: boolean
  keyHint: string | null
  defaultTranscriptionModel: string
  defaultRefinementModel: string
}

// provider null = use the server's default configuration.
export interface AiSelection {
  provider: AiProviderId | null
  model: string | null
}

export interface AiSettings {
  keyStorageAvailable: boolean
  providers: AiProvider[]
  transcription: AiSelection
  refinement: AiSelection
}

export const aiSettingsQueryKey = ['settings', 'ai'] as const

export function getAiSettings(): Promise<AiSettings> {
  return apiFetch<AiSettings>('/settings/ai')
}

export function updateAiSettings(transcription: AiSelection, refinement: AiSelection): Promise<AiSettings> {
  return apiFetch<AiSettings>('/settings/ai', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ transcription, refinement }),
  })
}

export function saveProviderKey(provider: AiProviderId, apiKey: string): Promise<AiSettings> {
  return apiFetch<AiSettings>(`/settings/ai/keys/${provider}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ apiKey }),
  })
}

export function deleteProviderKey(provider: AiProviderId): Promise<AiSettings> {
  return apiFetch<AiSettings>(`/settings/ai/keys/${provider}`, { method: 'DELETE' })
}
