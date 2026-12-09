import type { ProviderModel } from '../../contracts/provider.js'

export const HEYGEN_MODELS = [
  { id: 'heygen-decision-1' },
  { id: 'heygen-decision-1-turbo' },
] as const satisfies readonly ProviderModel[]
