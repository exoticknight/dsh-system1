import type { Context, Volatile } from '@deepseek-ai/cordis'
import Schema from '@deepseek-ai/schemastery'
import { decideOperation } from '../../contracts/decide.js'
import { locateOperation } from '../../contracts/locate.js'
import { createSenseNovaProvider } from './adapter.js'
import { SENSENOVA_BASE_URL, SENSENOVA_DEFAULT_TIMEOUT_MS } from './config-fields.js'
import { createSenseNovaLocateProvider } from './locate.js'
import type { SenseNovaOptions } from './transport.js'

export { createSenseNovaProvider } from './adapter.js'
export { createSenseNovaLocateProvider } from './locate.js'
export { SENSENOVA_BASE_URL, SENSENOVA_DEFAULT_TIMEOUT_MS, normalizeSenseNovaBaseURL } from './config-fields.js'
export { SENSENOVA_MODELS, SENSENOVA_MODEL_ID } from './models.js'
export type { SenseNovaOptions } from './transport.js'

export interface Config {
  id?: string | null
  baseURL?: string | null
  timeoutMs?: number | null
}

interface RuntimeConfig {
  id: string
  baseURL: Volatile<string>
  timeoutMs: Volatile<number>
}

export const inject = ['system1']
export const Config: Schema<Config, RuntimeConfig> = Schema.object({
  id: Schema.string().default('sensenova'),
  baseURL: Schema.string().default(SENSENOVA_BASE_URL).volatile(),
  timeoutMs: Schema.number().min(1).max(2147483647).step(1).default(SENSENOVA_DEFAULT_TIMEOUT_MS).volatile(),
})

export function apply(ctx: Context, config: RuntimeConfig) {
  const options: SenseNovaOptions = {
    resolveBaseURL: () => config.baseURL.get(),
    resolveTimeoutMs: () => config.timeoutMs.get(),
  }
  ctx.effect(() => ctx.system1.registerImplementation(decideOperation, config.id, createSenseNovaProvider(options)))
  ctx.effect(() => ctx.system1.registerImplementation(locateOperation, config.id, createSenseNovaLocateProvider(options)))
}
