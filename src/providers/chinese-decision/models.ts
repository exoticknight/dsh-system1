import type { ProviderModel } from '../../contracts/provider.js'

export const CHINESE_DECISION_AUTO_MODEL = 'chinese-decision-auto'
export const CHINESE_DECISION_DESKTOP_MODULE = 'dsh-system1/providers/chinese-decision/desktop'
export const CHINESE_DECISION_DEFAULT_BASE_URL = 'http://127.0.0.1:8787'
export const CHINESE_DECISION_DEFAULT_TIMEOUT_MS = 10_000
export const CHINESE_DECISION_MODELS = [
  { id: 'chinese-decision-0.8b' },
  { id: 'chinese-decision-2b' },
  { id: 'chinese-decision-4b' },
] as const satisfies readonly ProviderModel[]

export type ChineseDecisionModel = typeof CHINESE_DECISION_MODELS[number]['id']
