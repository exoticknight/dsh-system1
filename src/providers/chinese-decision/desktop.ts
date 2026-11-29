import type { Context, Volatile } from '@deepseek-ai/cordis'
import Schema from '@deepseek-ai/schemastery'
import { decideOperation } from '../../index.js'
import { createChineseDecisionImplementation } from './adapter.js'
import { configFields } from './config-fields.js'
import { inject } from './index.js'
import { CHINESE_DECISION_AUTO_MODEL, CHINESE_DECISION_MODELS } from './models.js'
import type { ChineseDecisionModel } from './models.js'

export { inject }

declare module '@deepseek-ai/cordis' {
  // Emitted by the Loader on the owning fiber after it commits volatile values.
  interface Events {
    'loader/volatile-update'(paths: readonly (readonly string[])[]): void
  }
}

type RuntimeConfig = {
  id: string
  baseURL: Volatile<string>
  timeoutMs: Volatile<number>
}

export const Config = Schema.object({
  id: configFields.id,
  baseURL: configFields.baseURL.volatile(),
  timeoutMs: configFields.timeoutMs.volatile(),
})

const intervalMs = 10_000
const probeTimeoutMs = 2_500

export function apply(ctx: Context, config: RuntimeConfig) {
  ctx.effect(() => {
    let endpoint: { url: string; lifetime: AbortController } | undefined
    let model: ChineseDecisionModel | undefined
    let unregister: (() => void) | undefined
    let consecutiveProbeFailures = 0
    let reportedRegistrationError = false
    let timer: ReturnType<typeof setTimeout> | undefined

    function stopEndpoint() {
      endpoint?.lifetime.abort()
      clearTimeout(timer)
      unregister?.()
      unregister = undefined
      model = undefined
      consecutiveProbeFailures = 0
      reportedRegistrationError = false
    }

    async function refresh(current: NonNullable<typeof endpoint>) {
      const { url, lifetime } = current
      const detection = await detectModel(url, lifetime.signal)
      if (lifetime.signal.aborted) return
      consecutiveProbeFailures = detection === undefined ? consecutiveProbeFailures + 1 : 0
      // Don't retire (and cancel requests on) a known model for one transient miss.
      const next = detection === undefined && consecutiveProbeFailures === 1 ? model : detection ?? undefined
      if (next !== model) {
        unregister?.()
        unregister = undefined
        model = undefined
        if (next) {
          try {
            unregister = ctx.system1.registerImplementation(decideOperation, config.id,
              createChineseDecisionImplementation({
                baseURL: url,
                model: next,
                resolveTimeoutMs: () => config.timeoutMs.get(),
              }, [CHINESE_DECISION_AUTO_MODEL]))
            model = next
            reportedRegistrationError = false
          } catch {
            if (!reportedRegistrationError) ctx.logger.warn('Could not register the detected Chinese Decision model; retrying.')
            reportedRegistrationError = true
          }
        }
      }
      timer = setTimeout(() => { void refresh(current) }, intervalMs)
      timer.unref()
    }

    function updateEndpoint() {
      const url = config.baseURL.get().trim().replace(/\/+$/u, '')
      if (url === endpoint?.url) return
      stopEndpoint()
      endpoint = { url, lifetime: new AbortController() }
      void refresh(endpoint)
    }

    const stop = ctx.on('loader/volatile-update', updateEndpoint)
    updateEndpoint()
    return () => {
      stop()
      stopEndpoint()
    }
  })
}

async function detectModel(baseURL: string, signal: AbortSignal): Promise<ChineseDecisionModel | null | undefined> {
  try {
    const response = await fetch(`${baseURL}/health`, {
      redirect: 'error',
      signal: AbortSignal.any([signal, AbortSignal.timeout(probeTimeoutMs)]),
      headers: { accept: 'application/json' },
    })
    if (!response.ok) {
      await response.body?.cancel()
      return undefined
    }
    const health = await response.json()
    if (health?.status !== 'ok' || typeof health.model !== 'string') return undefined
    return CHINESE_DECISION_MODELS.find(({ id }) => id === health.model)?.id ?? null
  } catch {
    return undefined
  }
}
