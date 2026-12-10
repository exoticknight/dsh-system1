import type { ProviderModel } from '../../contracts/provider.js'

export const BASETEN_MODELS = [
  { id: 'bison-1', aliases: ['decision-models/baseten-bison-latest'] },
  { id: 'groundhog-1', aliases: ['decision-models/baseten-groundhog-latest'] },
] as const satisfies readonly ProviderModel[]
