import type { ProviderModel } from '../../contracts/provider.js'

export const LIQUID_BASE_URL = 'https://api.liquid.ai/decisions'
export const LIQUID_TIMEOUT_MS = 10_000
export const LIQUID_MAX_BODY_BYTES = 4_500_000
export const LIQUID_MAX_QUESTION_TEXT_BYTES = 250_000

export const LIQUID_LOCATE_MODELS = [
  { id: 'd1.2' },
  { id: 'd1.2-ultra' },
  { id: 'd1.3' },
  { id: 'd1.3-ultra' },
] as const satisfies readonly ProviderModel[]

export const LIQUID_MODELS = LIQUID_LOCATE_MODELS
