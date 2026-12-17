import type { Readable } from 'node:stream'
import { NonRetryableError } from '../errors.js'
import {
  parseTranscriptionResponse,
  readAudio,
  resolveAudioMetadata,
} from './audio.js'
import {
  TranscriptionError,
  type AudioMetadata,
  type Transcriber,
} from './transcriber.js'

const OPENAI_BASE_URL = 'https://api.openai.com/v1'
const OPENAI_TRANSCRIPTION_MODEL = 'gpt-4o-transcribe'
const supportedFormats = new Set([
  'flac',
  'm4a',
  'mp3',
  'mp4',
  'mpeg',
  'mpga',
  'ogg',
  'wav',
  'webm',
])

// Also serves OpenAI-compatible multipart endpoints such as Groq's.
export interface OpenAITranscriberOptions {
  apiKey: string
  baseUrl?: string
  model?: string
  providerName?: string
  fetch?: typeof globalThis.fetch
}

export class OpenAITranscriber implements Transcriber {
  readonly #apiKey: string
  readonly #url: string
  readonly #model: string
  readonly #name: string
  readonly #fetch: typeof globalThis.fetch

  constructor(options: OpenAITranscriberOptions) {
    if (!options.apiKey.trim()) {
      throw new TypeError('apiKey is required')
    }

    this.#apiKey = options.apiKey
    this.#url = `${(options.baseUrl ?? OPENAI_BASE_URL).replace(/\/+$/, '')}/audio/transcriptions`
    this.#model = options.model ?? OPENAI_TRANSCRIPTION_MODEL
    this.#name = options.providerName ?? 'OpenAI'
    this.#fetch = options.fetch ?? globalThis.fetch
  }

  async transcribe(
    audio: Readable,
    metadata: AudioMetadata,
    signal: AbortSignal,
  ): Promise<string> {
    const resolvedMetadata = resolveAudioMetadata(metadata, supportedFormats, this.#name)
    const contents = await readAudio(audio, signal, this.#name)
    const form = new FormData()
    form.append(
      'file',
      new File([contents], resolvedMetadata.fileName, { type: resolvedMetadata.contentType }),
    )
    form.append('model', this.#model)
    form.append('response_format', 'json')

    try {
      const response = await this.#fetch(this.#url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${this.#apiKey}` },
        body: form,
        signal,
      })

      return await parseTranscriptionResponse(response, this.#name)
    } catch (error) {
      signal.throwIfAborted()
      if (error instanceof TranscriptionError || error instanceof NonRetryableError) {
        throw error
      }

      throw new TranscriptionError(`${this.#name} transcription request failed`, { cause: error })
    }
  }
}
