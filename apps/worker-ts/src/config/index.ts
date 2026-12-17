import type { RefinementConfig } from '../refinement/refiner.js'
import { aiProviders, providerDefaults, type AiProvider } from '../providers/catalog.js'
export type RuntimeEnvironment = 'development' | 'test' | 'production'

export interface LocalStorageConfig {
  provider: 'local'
  rootPath: string
}

export interface S3StorageConfig {
  provider: 's3'
  bucket: string
  region: string
  endpoint?: string
  forcePathStyle?: boolean
}

export type StorageConfig = LocalStorageConfig | S3StorageConfig

export interface TranscriptionConfig {
  provider: AiProvider
  apiKey: string
  baseUrl: string
  model: string
}

export interface WorkerConfig {
  environment: RuntimeEnvironment
  rabbit: { url: string; jobQueue: string; resultQueue: string; reconnectMs: number; retryMs: number }
  jobTimeoutMs: number
  storage: StorageConfig
  // Used for per-user keys and the environment fallback alike, so tests can point every provider at a fake.
  providerBaseUrls: Record<AiProvider, string>
  // Decrypts per-user API keys sent by the API. Without it only the environment fallback works.
  providerKeySecret?: Buffer
  // Environment fallback for jobs whose owner has no provider selected; absent when no key is configured.
  transcription?: TranscriptionConfig
  refinement?: RefinementConfig
}

export class ConfigurationError extends Error {
  override readonly name = 'ConfigurationError'
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): WorkerConfig {
  const providerBaseUrls = Object.fromEntries(aiProviders.map(provider =>
    [provider, readOptional(env[providerDefaults[provider].baseUrlEnv], providerDefaults[provider].baseUrl)],
  )) as Record<AiProvider, string>
  const transcription = readFallbackTranscription(env, providerBaseUrls)
  const providerKeySecret = readProviderKeySecret(env.PROVIDER_KEY_SECRET)
  const jobTimeoutMs = readPositiveInteger(env, 'JOB_TIMEOUT_MS', 120_000)
  const url = readRequired(env, 'RABBITMQ_URL')
  if (!/^amqps?:\/\//.test(url)) throw new ConfigurationError('RABBITMQ_URL must use amqp or amqps')
  const jobQueue = readOptional(env.RABBITMQ_JOB_QUEUE, 'echo.jobs')
  const resultQueue = readOptional(env.RABBITMQ_RESULT_QUEUE, 'echo.results')
  if (jobQueue === resultQueue) throw new ConfigurationError('RabbitMQ queues must differ')
  return {
    jobTimeoutMs,
    environment: readEnvironment(env.NODE_ENV),
    rabbit: { url, jobQueue, resultQueue,
      reconnectMs: readPositiveInteger(env, 'RABBITMQ_RECONNECT_MS', 5000),
      retryMs: readPositiveInteger(env, 'RABBITMQ_RETRY_MS', 5000) },
    storage: readStorageConfig(env),
    providerBaseUrls,
    ...(providerKeySecret ? { providerKeySecret } : {}),
    ...(transcription ? {
      transcription,
      refinement: {
        provider: transcription.provider,
        name: providerDefaults[transcription.provider].name,
        apiKey: transcription.apiKey,
        baseUrl: readOptional(env.REFINEMENT_BASE_URL, providerBaseUrls[transcription.provider]),
        model: readOptional(env.REFINEMENT_MODEL, providerDefaults[transcription.provider].refinementModel),
      },
    } : {}),
  }
}

function readStorageConfig(env: NodeJS.ProcessEnv): StorageConfig {
  const provider = readChoice(env.STORAGE_PROVIDER ?? 'local', 'STORAGE_PROVIDER', [
    'local',
    's3',
  ] as const)

  if (provider === 'local') {
    return {
      provider,
      rootPath: readRequired(env, 'STORAGE_LOCAL_ROOT'),
    }
  }

  return {
    provider,
    bucket: readRequired(env, 'S3_BUCKET'),
    region: readOptional(env.AWS_REGION, 'us-east-1'),
    ...(env.S3_ENDPOINT?.trim() ? { endpoint: env.S3_ENDPOINT.trim() } : {}),
    forcePathStyle: readChoice(env.S3_FORCE_PATH_STYLE ?? 'false', 'S3_FORCE_PATH_STYLE', ['true', 'false']) === 'true',
  }
}

function readFallbackTranscription(
  env: NodeJS.ProcessEnv,
  baseUrls: Record<AiProvider, string>,
): TranscriptionConfig | undefined {
  const provider = readChoice(env.TRANSCRIPTION_PROVIDER ?? 'openrouter', 'TRANSCRIPTION_PROVIDER', aiProviders)
  const apiKey = env[providerDefaults[provider].apiKeyEnv]?.trim()
  if (!apiKey) return undefined

  const model = env.TRANSCRIPTION_MODEL ??
    (provider === 'openrouter' ? env.OPENROUTER_TRANSCRIPTION_MODEL : undefined)
  return {
    provider,
    apiKey,
    baseUrl: baseUrls[provider],
    model: readOptional(model, providerDefaults[provider].transcriptionModel),
  }
}

function readProviderKeySecret(value: string | undefined): Buffer | undefined {
  if (!value?.trim()) return undefined
  const secret = Buffer.from(value.trim(), 'base64')
  if (secret.length !== 32) throw new ConfigurationError('PROVIDER_KEY_SECRET must be base64 of 32 bytes')
  return secret
}

function readEnvironment(value: string | undefined): RuntimeEnvironment {
  return readChoice(value ?? 'development', 'NODE_ENV', [
    'development',
    'test',
    'production',
  ] as const)
}

function readRequired(env: NodeJS.ProcessEnv, name: string): string {
  const value = env[name]?.trim()
  if (!value) {
    throw new ConfigurationError(`${name} is required`)
  }

  return value
}

function readOptional(value: string | undefined, fallback: string): string {
  return value?.trim() || fallback
}

function readPositiveInteger(
  env: NodeJS.ProcessEnv,
  name: string,
  fallback: number,
): number {
  const rawValue = env[name]
  if (rawValue === undefined || rawValue.trim() === '') {
    return fallback
  }

  const value = Number(rawValue)
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new ConfigurationError(`${name} must be a positive integer`)
  }

  return value
}

function readChoice<const T extends readonly string[]>(
  rawValue: string,
  name: string,
  choices: T,
): T[number] {
  const value = rawValue.trim().toLowerCase()
  if (!choices.includes(value)) {
    throw new ConfigurationError(`${name} must be one of: ${choices.join(', ')}`)
  }

  return value
}
