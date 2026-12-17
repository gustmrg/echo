export const aiProviders = ['openai', 'openrouter', 'groq'] as const
export type AiProvider = (typeof aiProviders)[number]

export interface ProviderDefaults {
  name: string
  baseUrl: string
  transcriptionModel: string
  refinementModel: string
  apiKeyEnv: string
  baseUrlEnv: string
}

// Default models must match the API catalog (apps/api/Echo.API/Features/Settings/AiProviders.cs).
export const providerDefaults: Readonly<Record<AiProvider, ProviderDefaults>> = {
  openai: {
    name: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    transcriptionModel: 'gpt-4o-transcribe',
    refinementModel: 'gpt-4.1-mini',
    apiKeyEnv: 'OPENAI_API_KEY',
    baseUrlEnv: 'OPENAI_BASE_URL',
  },
  openrouter: {
    name: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    transcriptionModel: 'openai/gpt-4o-mini-transcribe',
    refinementModel: 'openai/gpt-4.1-mini',
    apiKeyEnv: 'OPENROUTER_API_KEY',
    baseUrlEnv: 'OPENROUTER_BASE_URL',
  },
  groq: {
    name: 'Groq',
    baseUrl: 'https://api.groq.com/openai/v1',
    transcriptionModel: 'whisper-large-v3-turbo',
    refinementModel: 'llama-3.3-70b-versatile',
    apiKeyEnv: 'GROQ_API_KEY',
    baseUrlEnv: 'GROQ_BASE_URL',
  },
}

export function isAiProvider(value: unknown): value is AiProvider {
  return typeof value === 'string' && (aiProviders as readonly string[]).includes(value)
}
