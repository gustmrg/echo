import type { OutputFormat } from '../refinement/refiner.js'
import { isAiProvider, type AiProvider } from '../providers/catalog.js'
// Wire contract shared with the API (Features/Jobs/JobMessages.cs). Keep both sides in sync.
export interface JobAiConfig { provider: AiProvider; model: string; encrypted_api_key: string }
export interface JobMessage {
  job_id: string; claim_token: string; kind: 'transcription' | 'refinement'
  file_key?: string; file_name?: string; content_type?: string
  source_text?: string; format?: OutputFormat
  ai?: JobAiConfig
}
export interface JobResult {
  job_id: string; claim_token: string; kind: JobMessage['kind']; status: 'completed' | 'failed'
  transcription_text?: string; error?: string; retryable?: boolean
  content?: string; model?: string; provider?: string; prompt_version?: string
}
export function parseJob(bytes: Buffer): JobMessage {
  const value: unknown = JSON.parse(bytes.toString('utf8'))
  if (!value || typeof value !== 'object') throw new Error('Invalid job')
  const job = value as Record<string, unknown>
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
  if (typeof job.job_id !== 'string' || !uuid.test(job.job_id) ||
      typeof job.claim_token !== 'string' || !uuid.test(job.claim_token)) throw new Error('Invalid job identity')
  if (job.kind === 'transcription') {
    if (typeof job.file_key !== 'string' || !job.file_key.trim() ||
        typeof job.file_name !== 'string' || !job.file_name.trim() ||
        (job.content_type != null && typeof job.content_type !== 'string')) throw new Error('Invalid audio job')
  } else if (job.kind === 'refinement') {
    if (typeof job.source_text !== 'string' || !job.source_text.trim() ||
        typeof job.format !== 'string' || !['notes', 'blog', 'interview', 'news'].includes(job.format)) throw new Error('Invalid refinement job')
  } else throw new Error('Unknown job kind')
  if (job.ai != null) {
    const ai = job.ai as Record<string, unknown>
    if (typeof ai !== 'object' || !isAiProvider(ai.provider) ||
        typeof ai.model !== 'string' || !ai.model.trim() ||
        typeof ai.encrypted_api_key !== 'string' || !ai.encrypted_api_key.trim()) throw new Error('Invalid AI configuration')
  }
  return job as unknown as JobMessage
}
