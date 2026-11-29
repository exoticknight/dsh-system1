import type { Context } from '@deepseek-ai/cordis'
import Schema from '@deepseek-ai/schemastery'
import { decideOperation } from '../../index.js'
import { configFields } from './config-fields.js'
import type { ChineseDecisionModel } from './models.js'
import { createChineseDecisionProvider } from './adapter.js'

export { createChineseDecisionProvider, type ChineseDecisionOptions } from './adapter.js'
export { CHINESE_DECISION_MODELS, type ChineseDecisionModel } from './models.js'

export interface Config {
  id: string
  baseURL: string
  timeoutMs: number
  model?: ChineseDecisionModel
}

export const inject = ['system1']
export const Config = Schema.object(configFields)

export function apply(ctx: Context, config: Config) {
  const provider = createChineseDecisionProvider(config)
  ctx.effect(() => ctx.system1.registerImplementation(decideOperation, config.id, provider))
}
