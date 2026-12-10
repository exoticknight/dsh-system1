import type { ProviderModel } from '../../contracts/provider.js'

export const OPENAI_MODELS = [
  { id: 'gpt-6-luna' },
] as const satisfies readonly ProviderModel[]
