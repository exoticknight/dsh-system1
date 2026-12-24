import { z } from 'zod'
import { System1ProviderError, type DecisionError } from '../../contracts/error.js'
import type { ImageInput, VideoInput } from '../../contracts/request.js'
import { createJsonPost, invalidProviderResponse } from '../http.js'
import { normalizeSenseNovaBaseURL, SENSENOVA_BASE_URL, SENSENOVA_DEFAULT_TIMEOUT_MS } from './config-fields.js'
import { postDirectToLoopback } from './direct-http.js'
import { SENSENOVA_MODEL_ID } from './models.js'

const NAME = 'SenseNova'
const tokenCount = z.number().int().nonnegative()
const response = z.object({
  model: z.literal(SENSENOVA_MODEL_ID),
  answers: z.record(z.string(), z.unknown()),
  usage: z.object({
    input_tokens: tokenCount.optional(),
    output_tokens: tokenCount.optional(),
  }).optional(),
})

export interface SenseNovaOptions {
  baseURL?: string | undefined
  timeoutMs?: number | undefined
  resolveBaseURL?: () => string | undefined
  resolveTimeoutMs?: () => number | undefined
  fetch?: typeof fetch
}

export function createSenseNovaTransport(options: SenseNovaOptions) {
  const post = createJsonPost({
    providerName: NAME,
    defaultBaseURL: SENSENOVA_BASE_URL,
    resolveBaseURL: () => {
      const baseURL = normalizeSenseNovaBaseURL(options.resolveBaseURL?.() ?? options.baseURL ?? SENSENOVA_BASE_URL)
      if (!baseURL) throw unsent({
        code: 'unavailable',
        message: 'Use a loopback SenseNova server URL without credentials, a path, a query or a fragment.',
      }, 'do-not-forward')
      return baseURL
    },
    apiKeyRequired: false,
    resolveApiKey: () => undefined,
    fetch: options.fetch ?? postDirectToLoopback,
  })
  return {
    timeoutMs: () => options.resolveTimeoutMs?.() ?? options.timeoutMs ?? SENSENOVA_DEFAULT_TIMEOUT_MS,
    async predict(body: Readonly<Record<string, unknown>>, signal: AbortSignal) {
      const maxMiB = Object.hasOwn(body, 'images') || Object.hasOwn(body, 'videos') ? 256 : 32
      const raw = await post('/v1/decisions', () => {
        if (Buffer.byteLength(JSON.stringify(body)) > maxMiB * 1024 * 1024)
          throw unsent({ code: 'limit_exceeded', message: `SenseNova request exceeds its ${maxMiB} MiB body limit.` })
        return { body }
      }, signal, mapHttpError)
      const result = response.safeParse(raw)
      if (!result.success) throw invalidSenseNovaResponse()
      return result.data
    },
  }
}

export function requireSenseNovaModel(model: string): void {
  if (model !== SENSENOVA_MODEL_ID)
    throw unsent({ code: 'unsupported', message: 'SenseNova model is not supported.' })
}

export function invalidSenseNovaResponse(): System1ProviderError {
  return invalidProviderResponse(NAME)
}

export function unsent(error: DecisionError, disposition: 'fallback' | 'do-not-forward' = 'fallback'): System1ProviderError {
  return new System1ProviderError(error, disposition, false)
}

export function dataURL({ mediaType, data }: ImageInput | VideoInput): string {
  return `data:${mediaType};base64,${data}`
}

async function mapHttpError(response: Response): Promise<System1ProviderError> {
  const status = response.status
  const redirect = status >= 300 && status < 400
  // Upstream detail may include caller input, paths or internal server errors.
  void response.body?.cancel().catch(() => undefined)
  const code = status === 401 || status === 403 || status === 404 ? 'unavailable'
    : status === 413 ? 'limit_exceeded' : status === 408 ? 'timeout' : 'provider_error'
  const message = redirect ? 'SenseNova does not follow redirects. Configure the local server’s direct URL.'
    : status === 404 ? 'The local server does not expose SenseNova /v1/decisions.'
    : status === 413 ? 'The SenseNova server rejected the request size.'
      : status === 400 || status === 415 || status === 422
        ? 'The SenseNova server rejected the request. Check the input format and the server’s context limit.'
        : 'The SenseNova server could not complete the request.'
  return new System1ProviderError({
    code, message, httpStatus: status, retryable: status === 408 || status === 429 || status >= 500,
  }, redirect || status === 401 || status === 403 ? 'do-not-forward' : 'fallback')
}
