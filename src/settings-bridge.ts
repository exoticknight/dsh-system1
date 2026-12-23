import type { Context } from '@deepseek-ai/cordis'
import { TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol'
import { credentialRef } from '@deepseek-ai/dsh-credentials'
import { connectionRequest } from './connection-wire.js'
import type { ConnectionRequest, ConnectionResult, CredentialStatus } from './connection-wire.js'
import { initialProbeQuestions } from './core/connection-fixture.js'
import type { ModelRef } from './contracts/request.js'
import type { OperationCatalog } from './contracts/operation.js'
import { bundledProviderId, isLocalProvider } from './bundled-providers.js'
import { projectCatalog, SETTINGS_SERVICE, settingsHost } from './settings-wire.js'
import type { ProviderComponentBinding, SettingsCatalog } from './settings-wire.js'

interface Directory {
  probe(model: ModelRef, credential: CredentialStatus, signal: AbortSignal): Promise<ConnectionResult>
  getCatalog(): OperationCatalog
  subscribeCatalog(listener: () => void): () => void
}

declare module '@deepseek-ai/dsh-typert-protocol' {
  interface TypertRegistryContract {
    register(contribution: typeof settingsHost): () => void | Promise<void>
  }
}

export default class SettingsBridge extends TypertRemoteService {
  static inject = ['typert']
  private readonly lifetime = new AbortController()
  private readonly probeGate = { active: false, previousStart: -Infinity }

  constructor(ctx: Context, private readonly directory: Directory) {
    super(ctx, SETTINGS_SERVICE)
    ctx.effect(() => ctx.typert.register(settingsHost), 'dsh-system1 settings directory descriptor')
    ctx.effect(() => () => this.lifetime.abort(), 'dsh-system1 settings directory lifetime')
  }

  async testConnection(raw: ConnectionRequest, signal: AbortSignal): Promise<ConnectionResult> {
    const denied = (status: ConnectionResult['status']): ConnectionResult => ({
      status, credential: 'unknown', questions: initialProbeQuestions(),
    })
    if (!ownerInvocation(this.ctx)) return denied('not_allowed')
    const request = connectionRequest.safeParse(raw)
    if (!request.success) return denied('not_allowed')
    const { rowId, providerId, model } = request.data
    const binding = loadedProviderComponents(this.ctx).find((entry) => entry.rowId === rowId && entry.providerId === providerId)
    if (!binding || (binding.moduleName === 'dsh-system1/providers/laya' && model === 'auto'))
      return denied('model_unavailable')
    const done = AbortSignal.any([signal, this.lifetime.signal])
    if (done.aborted) return denied('cancelled')
    const now = performance.now()
    const gate = this.probeGate
    if (gate.active || now - gate.previousStart < 1000) return denied('busy')
    gate.active = true
    gate.previousStart = now
    try {
      const credential = await credentialStatus(this.ctx, binding)
      if (done.aborted) return denied('cancelled')
      // Do not reuse the binding if the Loader row was removed or reassigned during the credential read.
      const current = loadedProviderComponents(this.ctx).find((entry) => entry.rowId === rowId)
      if (!current || current.providerId !== providerId || current.keyRef !== binding.keyRef)
        return denied('model_unavailable')
      return await this.directory.probe({ provider: providerId, model }, credential, done)
    } catch {
      return denied('provider_error')
    } finally {
      gate.active = false
    }
  }

  async *watch(signal: AbortSignal): AsyncGenerator<SettingsCatalog> {
    const done = AbortSignal.any([signal, this.lifetime.signal])
    let dirty = true
    let wake: (() => void) | undefined
    const changed = () => { dirty = true; wake?.() }
    const unsubscribe = this.directory.subscribeCatalog(changed)
    done.addEventListener('abort', changed, { once: true })
    try {
      while (!done.aborted) {
        if (!dirty) await new Promise<void>((resolve) => { wake = resolve })
        wake = undefined
        if (done.aborted) break
        dirty = false
        const directory = this.directory.getCatalog()
        const providerComponents = loadedProviderComponents(this.ctx).map((entry) =>
          ownerInvocation(this.ctx) ? { ...entry, connectionTest: true as const } : entry)
        yield projectCatalog(providerComponents.length ? { ...directory, providerComponents } : directory)
      }
    } finally {
      unsubscribe()
      done.removeEventListener('abort', changed)
    }
  }
}

/** The Host's settings mirror only carries editable fields. Resolve the immutable
 * instance id and credential reference from the exact Loader entry instead. */
function loadedProviderComponents(ctx: Context): ProviderComponentBinding[] {
  const loader = ctx.get('loader') as { entries(): Iterable<{
    id: string
    disabled?: boolean
    options: { id: string; name: string }
    fiber?: { config: unknown }
  }> } | undefined
  if (!loader) return []
  const bindings = new Map<string, ProviderComponentBinding>()
  for (const entry of loader.entries()) {
    if (entry.disabled) continue
    const moduleName = entry.options.name
    const kind = bundledProviderId(entry.options.id, moduleName)
    if (!kind) continue
    const config = entry.fiber?.config
    if (!config || typeof config !== 'object') continue
    const { id, apiKeyEnv } = config as Record<string, unknown>
    if (typeof id !== 'string' || id.length === 0) continue
    const keyRef = typeof apiKeyEnv === 'string' && /^[A-Za-z_][A-Za-z0-9_]*$/u.test(apiKeyEnv)
      ? apiKeyEnv : undefined
    if (!keyRef && !isLocalProvider(kind)) continue
    // The Loader can visit an entry through both the mounted include and its
    // tree. Its qualified ID is unique; DSH's row config uses the local row ID.
    bindings.set(entry.id, { rowId: entry.options.id, moduleName, providerId: id, ...(keyRef ? { keyRef } : {}) })
  }
  const candidates = [...bindings.values()]
  return candidates.filter(({ rowId, providerId }) =>
    candidates.filter((candidate) => candidate.rowId === rowId ||
      candidate.providerId === providerId).length === 1)
}

function ownerInvocation(ctx: Context): boolean {
  // rc.4 supplies the authenticated principal on the Gateway-owned peer. Older
  // Hosts omit it: their directory remains available but they cannot run tests.
  try {
    const peer = ctx.invocation?.peer as { principal?: { kind?: unknown } } | undefined
    return peer?.principal?.kind === 'owner'
  } catch {
    // Cordis throws when this property is read outside a Gateway-owned scope.
    return false
  }
}

async function credentialStatus(ctx: Context, binding: ProviderComponentBinding): Promise<CredentialStatus> {
  if (!binding.keyRef) return 'not_required'
  try {
    const info = await ctx.get('credentials')?.describe(credentialRef(binding.keyRef))
    return info ? info.configured ? 'present' : 'missing' : 'unknown'
  } catch {
    return 'unknown'
  }
}
