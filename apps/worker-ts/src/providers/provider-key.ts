import { createDecipheriv } from 'node:crypto'
import { NonRetryableError } from '../errors.js'
import type { AiProvider } from './catalog.js'

const NONCE_BYTES = 12
const TAG_BYTES = 16

// Mirrors ProviderKeyCipher in the API: base64(nonce[12] | ciphertext | tag[16]), AES-256-GCM,
// associated data "echo-provider-key:<provider>".
export function decryptProviderKey(encrypted: string, provider: AiProvider, secret: Buffer | undefined): string {
  if (!secret) {
    throw new NonRetryableError('The worker cannot read saved API keys: PROVIDER_KEY_SECRET is not configured.')
  }

  const data = Buffer.from(encrypted, 'base64')
  if (data.length <= NONCE_BYTES + TAG_BYTES) {
    throw new NonRetryableError('The saved API key is unreadable. Save it again in Settings.')
  }

  try {
    const decipher = createDecipheriv('aes-256-gcm', secret, data.subarray(0, NONCE_BYTES))
    decipher.setAAD(Buffer.from(`echo-provider-key:${provider}`, 'utf8'))
    decipher.setAuthTag(data.subarray(data.length - TAG_BYTES))
    return Buffer.concat([
      decipher.update(data.subarray(NONCE_BYTES, data.length - TAG_BYTES)),
      decipher.final(),
    ]).toString('utf8')
  } catch {
    throw new NonRetryableError('The saved API key could not be decrypted. Check PROVIDER_KEY_SECRET or save the key again.')
  }
}
