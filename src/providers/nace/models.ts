import type { ProviderModel } from '../../contracts/provider.js'

export const NACE_MODELS = [
  {
    id: 'drex-max-v2',
    aliases: [
      'drex-max-v1.2', 'drex-max-finance', 'drex-max-v1.1', 'drex-v2.0',
      'drex-max', 'drex-v1.5', 'drex-v1.1', 'drex-v1.0',
    ],
  },
] as const satisfies readonly ProviderModel[]

export const COMPATIBLE_NACE_MODELS = [
  { id: 'drex-v2.0' },
  { id: 'drex-max-v1.1' },
  { id: 'drex-max-finance' },
] as const satisfies readonly ProviderModel[]
