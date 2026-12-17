import type { WorkerConfig } from '../config/index.js'
import { NonRetryableError } from '../errors.js'
import type { JobMessage } from '../messaging/messages.js'
import { ChatRefiner, type Refiner } from '../refinement/refiner.js'
import { createTranscriber } from '../transcription/index.js'
import type { Transcriber } from '../transcription/transcriber.js'
import { providerDefaults } from './catalog.js'
import { decryptProviderKey } from './provider-key.js'

export interface JobProviders {
  transcriber(job: JobMessage): Transcriber
  refiner(job: JobMessage): Refiner
}

const NOT_CONFIGURED = 'No AI provider is configured. Add an API key in Settings.'

// A job carries its owner's provider choice; jobs without one use the environment fallback.
export function createJobProviders(config: WorkerConfig): JobProviders {
  const fallbackTranscriber = config.transcription && createTranscriber(config.transcription)
  const fallbackRefiner = config.refinement && new ChatRefiner(config.refinement)

  return {
    transcriber(job) {
      if (job.ai) {
        return createTranscriber({
          provider: job.ai.provider,
          apiKey: decryptProviderKey(job.ai.encrypted_api_key, job.ai.provider, config.providerKeySecret),
          baseUrl: config.providerBaseUrls[job.ai.provider],
          model: job.ai.model,
        })
      }
      if (!fallbackTranscriber) throw new NonRetryableError(NOT_CONFIGURED)
      return fallbackTranscriber
    },
    refiner(job) {
      if (job.ai) {
        return new ChatRefiner({
          provider: job.ai.provider,
          name: providerDefaults[job.ai.provider].name,
          apiKey: decryptProviderKey(job.ai.encrypted_api_key, job.ai.provider, config.providerKeySecret),
          baseUrl: config.providerBaseUrls[job.ai.provider],
          model: job.ai.model,
        })
      }
      if (!fallbackRefiner) throw new NonRetryableError(NOT_CONFIGURED)
      return fallbackRefiner
    },
  }
}
