import type { Context, Volatile } from '@deepseek-ai/cordis'
import Schema from '@deepseek-ai/schemastery'
import { credentialRef, isCredentialRefName } from '@deepseek-ai/dsh-credentials'
import { decideOperation } from '../../index.js'
import { createLocalSystemOneProvider as createAdapter, type LocalSystemOneOptions as AdapterOptions } from './adapter.js'
import { LOCAL_SYSTEMONE_DEFAULT_TIMEOUT_MS, LOCAL_SYSTEMONE_MODELS as allPresets } from './models.js'
import { SELECTABLE_LOCAL_MODELS } from './support.js'

export { LOCAL_SYSTEMONE_DEFAULT_TIMEOUT_MS }
export type LocalSystemOneModel = (typeof SELECTABLE_LOCAL_MODELS)[number]
export type LocalSystemOneOptions = Omit<AdapterOptions, 'model'> & { model?: LocalSystemOneModel | undefined }

function selectable(id: string): id is LocalSystemOneModel {
  return SELECTABLE_LOCAL_MODELS.some((model) => model === id)
}

type SelectablePreset = Extract<(typeof allPresets)[number], { readonly id: LocalSystemOneModel }>
export const LOCAL_SYSTEMONE_MODELS = allPresets.filter((preset): preset is SelectablePreset => selectable(preset.id))

export function createLocalSystemOneProvider(options: LocalSystemOneOptions = {}) {
  if (options.model !== undefined && !selectable(options.model))
    throw new TypeError('This self-hosted Decision preset is not enabled.')
  return createAdapter(options)
}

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
  model: Volatile<LocalSystemOneModel>
  baseURL: Volatile<string | undefined>
  upstreamModel: Volatile<string | undefined>
  allowRemote: Volatile<boolean>
  timeoutMs: Volatile<number | undefined>
  apiKeyEnv?: string
}

export const inject = ['system1']
export const Config: Schema<Config, RuntimeConfig> = Schema.object({
  id: Schema.string().default('local-systemone'),
  model: Schema.union(SELECTABLE_LOCAL_MODELS.map((id) => Schema.const(id))).default('tev1:0.8b').volatile(),
  baseURL: Schema.string().volatile(),
  upstreamModel: Schema.string().volatile(),
  allowRemote: Schema.boolean().default(false).volatile(),
  timeoutMs: Schema.number().min(1).max(2147483647).step(1).volatile(),
  apiKeyEnv: Schema.string().role('credential-ref').pattern(/^[A-Za-z_][A-Za-z0-9_]*$/u),
})

export function apply(ctx: Context, config: RuntimeConfig) {
  const makeProvider = (model: LocalSystemOneModel, baseURL: string | undefined,
    upstreamModel: string | undefined, allowRemote: boolean) => createLocalSystemOneProvider({
    model, baseURL, upstreamModel, allowRemote,
    resolveTimeoutMs: () => config.timeoutMs.get(),
    resolveApiKey: async () => {
      const ref = config.apiKeyEnv
      if (!ref || !isCredentialRefName(ref)) return undefined
      const credentials = ctx.get('credentials')
      return credentials ? (await credentials.resolve(credentialRef(ref)))?.value : process.env[ref]
    },
  })
  const read = () => [
    config.model.get(), config.baseURL.get(), config.upstreamModel.get(), config.allowRemote.get(),
  ] as const
  let snapshot = read()
  let provider = makeProvider(...snapshot)
  const resolveDeployment = () => {
    const next = read()
    if (next.some((value, index) => value !== snapshot[index])) {
      provider = makeProvider(...next)
      snapshot = next
    }
    return provider
  }
  ctx.effect(() => ctx.system1.registerImplementation(decideOperation, config.id, { ...provider, resolveDeployment }))
  ctx.on('loader/volatile-update', (paths) => {
    if (paths.some(([field]) => field === 'model')) ctx.system1.refreshCatalog()
  })
}
