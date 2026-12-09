import type { Context, Volatile } from '@deepseek-ai/cordis'
import Schema from '@deepseek-ai/schemastery'
import { credentialRef, isCredentialRefName } from '@deepseek-ai/dsh-credentials'
import { decideOperation } from '../../index.js'
import { createLocalSystemOneProvider } from './adapter.js'
import { LOCAL_SYSTEMONE_DEFAULT_TIMEOUT_MS, LOCAL_SYSTEMONE_MODELS, type LocalSystemOneModel } from './models.js'

export { createLocalSystemOneProvider, type LocalSystemOneOptions } from './adapter.js'
export { LOCAL_SYSTEMONE_MODELS, LOCAL_SYSTEMONE_DEFAULT_TIMEOUT_MS, type LocalSystemOneModel } from './models.js'

export interface Config {
  id?: string | null
  model?: LocalSystemOneModel | null
  baseURL?: string | null
  upstreamModel?: string | null
  allowRemote?: boolean | null
  timeoutMs?: number | null
  apiKeyEnv?: string | null
}

interface RuntimeConfig {
  id: string
  model: LocalSystemOneModel
  baseURL: Volatile<string | undefined>
  upstreamModel?: string
  allowRemote: boolean
  timeoutMs: Volatile<number>
  apiKeyEnv?: string
}

export const inject = ['system1']
export const Config: Schema<Config, RuntimeConfig> = Schema.object({
  id: Schema.string().default('local-systemone'),
  model: Schema.union(LOCAL_SYSTEMONE_MODELS.map(({ id }) => Schema.const(id))).default('tev1:0.8b'),
  baseURL: Schema.string().volatile(),
  upstreamModel: Schema.string(),
  allowRemote: Schema.boolean().default(false),
  timeoutMs: Schema.number().min(1).max(2147483647).step(1)
    .default(LOCAL_SYSTEMONE_DEFAULT_TIMEOUT_MS).volatile(),
  apiKeyEnv: Schema.string().role('credential-ref').pattern(/^[A-Za-z_][A-Za-z0-9_]*$/u),
})

export function apply(ctx: Context, config: RuntimeConfig) {
  const provider = createLocalSystemOneProvider({
    model: config.model,
    upstreamModel: config.upstreamModel,
    allowRemote: config.allowRemote,
    resolveBaseURL: () => config.baseURL.get(),
    resolveTimeoutMs: () => config.timeoutMs.get(),
    resolveApiKey: async () => {
      const ref = config.apiKeyEnv
      if (!ref || !isCredentialRefName(ref)) return undefined
      const credentials = ctx.get('credentials')
      return credentials ? (await credentials.resolve(credentialRef(ref)))?.value : process.env[ref]
    },
  })
  ctx.effect(() => ctx.system1.registerImplementation(decideOperation, config.id, provider))
}
