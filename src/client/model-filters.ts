import { isLocalProvider, type BundledProviderId } from '../bundled-providers.js'
import type { OperationCatalogEntry } from '../contracts/operation.js'
import { describeCandidate } from './operation-routes.js'

export type ModelFilter = 'multi_choice' | 'free' | 'local' | 'locate' | `input:${string}`

/** A filtered menu is never used to validate or rewrite a saved route. */
export function filterModelOptions(
  entry: OperationCatalogEntry,
  kinds: ReadonlyMap<string, BundledProviderId | undefined>,
  filters: readonly ModelFilter[],
  locate?: OperationCatalogEntry,
): OperationCatalogEntry['providers'] {
  if (!filters.length) return entry.providers
  const result: OperationCatalogEntry['providers'][number][] = []
  for (const provider of entry.providers) {
    const kind = kinds.get(provider.id)
    const matches = (inputs: readonly string[], id?: string, multiChoice = false) => filters.every(filter => {
      if (filter === 'multi_choice') return multiChoice
      if (filter === 'free') return kind === 'openrouter'
      if (filter === 'local') return !!kind && isLocalProvider(kind)
      if (filter === 'locate') {
        if (!locate || !id) return false
        const match = describeCandidate(locate, { provider: provider.id, model: id })
        return !!match && filters.every(f => !f.startsWith('input:') || match.inputs.includes(f.slice(6)))
      }
      return inputs.includes(filter.slice(6))
    })
    const catalog = provider.models
    if (catalog.kind === 'deployment') {
      if (matches(catalog.inputs)) result.push(provider)
    } else {
      const models = catalog.models.filter(model => matches(model.inputs, model.id, model.multiChoice))
      if (models.length) result.push({ id: provider.id, models: { kind: 'fixed', models } })
    }
  }
  return result
}
