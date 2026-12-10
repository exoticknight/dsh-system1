import type { Context, Volatile } from '@deepseek-ai/cordis'
import Schema from '@deepseek-ai/schemastery'
import { credentialRef, isCredentialRefName } from '@deepseek-ai/dsh-credentials'
import { decideOperation } from '../../index.js'
import { createMicrosoftProvider } from './adapter.js'
import { MICROSOFT_MODELS } from './models.js'

export { createMicrosoftProvider, type MicrosoftOptions } from './adapter.js'
export { MICROSOFT_MODELS } from './models.js'

export interface Config {
  id: string
  apiKeyEnv: string
  baseURL: Volatile<string>
  deployment: Volatile<string>
  timeoutMs?: Volatile<number | undefined>
}

interface ConfigInput {
  id?: string | null
  apiKeyEnv?: string | null
  baseURL?: string | null
  deployment?: string | null
  timeoutMs?: number | null
}

export const inject = ['system1']
export const Config: Schema<ConfigInput, Config> = Schema.object({
  id: Schema.string().default('microsoft'),
  apiKeyEnv: Schema.string()
    .role('credential-ref')
    .pattern(/^[A-Za-z_][A-Za-z0-9_]*$/u)
    .default('AZURE_API_KEY'),
  baseURL: Schema.string().default('').volatile(),
  deployment: Schema.string().default(MICROSOFT_MODELS[0].id).volatile(),
  timeoutMs: Schema.number().min(1).max(2147483647).step(1).volatile(),
})

export function apply(ctx: Context, config: Config) {
  const provider = createMicrosoftProvider({
    resolveApiKey: async () => {
      const ref = config.apiKeyEnv
      if (!isCredentialRefName(ref)) return undefined
      const credentials = ctx.get('credentials')
      if (credentials) return (await credentials.resolve(credentialRef(ref)))?.value
      return process.env[ref]
    },
    resolveBaseURL: () => config.baseURL.get(),
    resolveDeployment: () => config.deployment.get(),
    resolveTimeoutMs: () => config.timeoutMs?.get(),
  })
  ctx.effect(() => ctx.system1.registerImplementation(decideOperation, config.id, provider))
}
