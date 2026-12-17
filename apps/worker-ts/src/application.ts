import type { WorkerConfig } from './config/index.js'
import type { Logger } from './logging/logger.js'
import { createFileStorage } from './storage/index.js'
import { processJob } from './worker.js'
import { runRabbitWorker } from './messaging/rabbit-worker.js'
import { createJobProviders } from './providers/index.js'

export async function runApplication(config: WorkerConfig, logger: Logger, signal: AbortSignal): Promise<void> {
  const storage = createFileStorage(config.storage)
  const providers = createJobProviders(config)
  await runRabbitWorker(config, logger, signal,
    (job, jobSignal) => processJob(job, storage, providers, jobSignal))
}
