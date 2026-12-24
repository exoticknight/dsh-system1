import { type BundledProviderId } from '../bundled-providers.js';
import type { OperationCatalogEntry } from '../contracts/operation.js';
export type ModelFilter = 'multi_choice' | 'free' | 'local' | 'locate' | `input:${string}`;
/** A filtered menu is never used to validate or rewrite a saved route. */
export declare function filterModelOptions(entry: OperationCatalogEntry, kinds: ReadonlyMap<string, BundledProviderId | undefined>, filters: readonly ModelFilter[], locate?: OperationCatalogEntry): OperationCatalogEntry['providers'];
