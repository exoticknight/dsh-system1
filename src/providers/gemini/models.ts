import type { ModelCapabilities, ProviderModel } from '../../contracts/provider.js'
import { MAX_ATTACHMENT_BYTES, MAX_ATTACHMENT_COUNT_PER_TYPE, MAX_TOTAL_ATTACHMENT_BYTES } from '../../core/validation.js'

export const GEMINI_MODEL = 'gemini-decision-1'
export const GEMINI_MODELS = [{ id: GEMINI_MODEL }] as const satisfies readonly ProviderModel[]

export const GEMINI_CAPABILITIES = {
  primitives: ['noul', 'choice', 'score'],
  maxQuestions: 1_000,
  maxChoiceOptions: 255,
  maxScoreLevels: 255,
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
    formats: ['video/mp4', 'video/webm'],
    maxCount: MAX_ATTACHMENT_COUNT_PER_TYPE,
    maxBytesPerItem: MAX_ATTACHMENT_BYTES,
  },
  documents: {
    formats: ['application/pdf'],
    maxCount: MAX_ATTACHMENT_COUNT_PER_TYPE,
    maxBytesPerItem: MAX_ATTACHMENT_BYTES,
  },
  context: { maxTokens: 262_144, includesQuestions: true },
} as const satisfies ModelCapabilities
