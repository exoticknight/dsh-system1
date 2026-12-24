import type { ModelCapabilities } from '../../contracts/provider.js'
import {
  MAX_ATTACHMENT_BYTES, MAX_ATTACHMENT_COUNT_PER_TYPE, MAX_TOTAL_ATTACHMENT_BYTES,
} from '../../core/validation.js'

export const SENSENOVA_MODEL_ID = 'SenseNova-Decision'
// Adapter budget for a single queued request, counting expanded Multi Choice.
export const SENSENOVA_MAX_QUESTIONS = 256

export const SENSENOVA_CAPABILITIES = {
  primitives: ['noul', 'choice', 'multi_choice', 'score', 'box'],
  maxQuestions: SENSENOVA_MAX_QUESTIONS,
  maxChoiceOptions: 255,
  maxScoreLevels: 10,
  images: {
    formats: ['image/png', 'image/jpeg'],
    maxCount: MAX_ATTACHMENT_COUNT_PER_TYPE,
    maxBytesPerImage: MAX_ATTACHMENT_BYTES,
    maxTotalBytes: MAX_TOTAL_ATTACHMENT_BYTES,
  },
  videos: { formats: ['video/mp4'], maxCount: 1, maxBytesPerItem: MAX_ATTACHMENT_BYTES },
} as const satisfies ModelCapabilities

export const SENSENOVA_MODELS = [{
  id: SENSENOVA_MODEL_ID,
  title: 'SenseNova-Decision',
  capabilities: SENSENOVA_CAPABILITIES,
}] as const
