import type { ModelCapabilities } from '../../contracts/provider.js'
import type { JsonValue } from '../../contracts/question.js'
import { MAX_ATTACHMENT_BYTES, MAX_ATTACHMENT_COUNT_PER_TYPE, MAX_TOTAL_ATTACHMENT_BYTES } from '../../core/validation.js'
import { findProviderModel } from '../models.js'
import { createSystemOneDecisionImplementation } from '../systemone.js'
import { VOLCENGINE_MODELS } from './models.js'

const capabilities: ModelCapabilities = {
  primitives: ['noul', 'choice', 'score'],
  maxQuestions: null,
  maxChoiceOptions: 255,
  maxScoreLevels: 10,
  images: {
    formats: ['image/png', 'image/jpeg', 'image/webp'],
    maxCount: MAX_ATTACHMENT_COUNT_PER_TYPE,
    maxBytesPerImage: MAX_ATTACHMENT_BYTES,
    maxTotalBytes: MAX_TOTAL_ATTACHMENT_BYTES,
  },
  audio: {
    formats: ['audio/wav', 'audio/mpeg'],
    maxCount: MAX_ATTACHMENT_COUNT_PER_TYPE,
    maxBytesPerItem: MAX_ATTACHMENT_BYTES,
  },
  videos: {
    formats: ['video/mp4'],
    maxCount: MAX_ATTACHMENT_COUNT_PER_TYPE,
    maxBytesPerItem: MAX_ATTACHMENT_BYTES,
  },
  context: { maxTokens: 131_072, includesQuestions: true },
}

export interface VolcengineOptions {
  apiKey?: string
  timeoutMs?: number
  resolveApiKey?: () => string | undefined | Promise<string | undefined>
  resolveTimeoutMs?: () => number | undefined
  fetch?: typeof fetch
}

export function createVolcengineProvider(options: VolcengineOptions = {}) {
  return createSystemOneDecisionImplementation(VOLCENGINE_MODELS, {
    providerName: 'Volcengine Ark',
    defaultBaseURL: 'https://ark.cn-beijing.volces.com/api',
    resolveApiKey: options.resolveApiKey ?? (() => options.apiKey),
    timeoutMs: () => options.resolveTimeoutMs?.() ?? options.timeoutMs ?? 10_000,
    resolveModel: (model) => findProviderModel(VOLCENGINE_MODELS, model),
    capabilities,
    roundedProbabilities: true,
    serializeRequest: ({ state, questions, images = [], audio = [], videos = [] }) => {
      const content = [
        ...images.map((image) => ({ type: 'image', image_url: dataURL(image) })),
        ...audio.map((clip) => ({ type: 'audio', audio_url: dataURL(clip) })),
        ...videos.map((video) => ({ type: 'video', video_url: dataURL(video) })),
      ]
      const text = nativeState(state)
      return {
        headers: { 'ark-beta-systemone-api': 'true' },
        body: { state: content.length ? [{ type: 'text', text }, ...content] : text, questions },
      }
    },
    ...(options.fetch ? { fetch: options.fetch } : {}),
  })
}

// Keep caller-owned JSON arrays as evidence instead of treating them as native media instructions.
function nativeState(state: JsonValue): JsonValue {
  if (typeof state === 'string' || (state !== null && typeof state === 'object' &&
    (!Array.isArray(state) || state.every((part) => typeof part === 'string')))) return state
  return JSON.stringify(state)
}

function dataURL({ mediaType, data }: { mediaType: string; data: string }): string {
  return `data:${mediaType};base64,${data}`
}
