import { System1ProviderError } from '../../contracts/error.js'
import type { ModelCapabilities } from '../../contracts/provider.js'
import { MAX_ATTACHMENT_BYTES, MAX_TOTAL_ATTACHMENT_BYTES } from '../../core/validation.js'
import { findProviderModel } from '../models.js'
import { createSystemOneDecisionImplementation } from '../systemone.js'
import { MICROSOFT_MODELS } from './models.js'

const capabilities: ModelCapabilities = {
  primitives: ['noul', 'choice', 'score'],
  maxQuestions: null,
  maxChoiceOptions: null,
  maxScoreLevels: null,
  images: {
    formats: ['image/png', 'image/jpeg'],
    maxCount: 8,
    maxBytesPerImage: MAX_ATTACHMENT_BYTES,
    maxTotalBytes: MAX_TOTAL_ATTACHMENT_BYTES,
  },
  context: { maxTokens: 32_767, includesQuestions: true },
}

export interface MicrosoftOptions {
  apiKey?: string
  baseURL?: string
  deployment?: string
  timeoutMs?: number
  resolveApiKey?: () => string | undefined | Promise<string | undefined>
  resolveBaseURL?: () => string | undefined
  resolveDeployment?: () => string | undefined
  resolveTimeoutMs?: () => number | undefined
  fetch?: typeof fetch
}

export function createMicrosoftProvider(options: MicrosoftOptions = {}) {
  return createSystemOneDecisionImplementation(MICROSOFT_MODELS, {
    providerName: 'Microsoft Decision',
    defaultBaseURL: '',
    resolveBaseURL: () => resourceURL(options.resolveBaseURL?.() ?? options.baseURL),
    path: '/providers/microsoft/v1/systemone',
    authHeaders: (key) => ({ 'api-key': key }),
    resolveApiKey: options.resolveApiKey ?? (() => options.apiKey),
    timeoutMs: () => options.resolveTimeoutMs?.() ?? options.timeoutMs ?? 10_000,
    resolveModel: (model) => findProviderModel(MICROSOFT_MODELS, model),
    requestModel: () => options.resolveDeployment?.()?.trim() ||
      options.deployment?.trim() || MICROSOFT_MODELS[0].id,
    capabilities,
    roundedProbabilities: true,
    serializeRequest: ({ state, questions, images }) => {
      if (!images?.length) {
        return { body: { state: state !== null && typeof state === 'object' && !Array.isArray(state)
          ? state : typeof state === 'string' ? state : JSON.stringify(state), questions } }
      }
      const assets = Object.fromEntries(images.map(({ mediaType, data }, index) => {
        const format = mediaType === 'image/jpeg' ? 'jpg' : 'png'
        return [`attachment-${index + 1}.${format}`, { type: 'image', format, data_base64: data }]
      }))
      const text = typeof state === 'string' ? state : JSON.stringify(state)
      return { body: { state: [text, ...Object.keys(assets).map((name) => `image:${name}`)].join('\n'), questions, assets } }
    },
    ...(options.fetch ? { fetch: options.fetch } : {}),
  })
}

function resourceURL(value: string | undefined): string {
  const parsed = value?.trim() ? URL.parse(value.trim()) : null
  if (parsed?.protocol === 'https:' && parsed.pathname === '/' &&
    !parsed.username && !parsed.password && !parsed.search && !parsed.hash) return parsed.origin
  throw new System1ProviderError({
    code: 'unavailable',
    message: 'Configure the HTTPS Microsoft Foundry resource URL.',
  }, 'fallback', false)
}
