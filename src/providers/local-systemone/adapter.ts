import { decideOperation } from '../../contracts/decide.js'
import { System1ProviderError, type DecisionError } from '../../contracts/error.js'
import type { ProviderRequest } from '../../contracts/provider.js'
import { createSystemOneDecisionImplementation } from '../systemone.js'
import { LOCAL_SYSTEMONE_DEFAULT_TIMEOUT_MS, localSystemOnePreset, type LocalSystemOneModel } from './models.js'

const PROVIDER_NAME = 'Self-hosted System One'

export interface LocalSystemOneOptions {
  model?: LocalSystemOneModel | undefined
  baseURL?: string | undefined
  /** Allow a specifically configured HTTPS service outside this machine. */
  allowRemote?: boolean | undefined
  /** Name registered upstream; use only with llama.cpp router mode or a custom server. */
  upstreamModel?: string | undefined
  timeoutMs?: number | undefined
  apiKey?: string | undefined
  resolveBaseURL?: () => string | undefined
  resolveTimeoutMs?: () => number | undefined
  resolveApiKey?: () => string | undefined | Promise<string | undefined>
  fetch?: typeof fetch
}

export function createLocalSystemOneProvider(options: LocalSystemOneOptions = {}) {
  const model = localSystemOnePreset(options.model ?? 'tev1:0.8b')
  const upstreamModel = options.upstreamModel?.trim()
  const isOmAI27B = model.id === 'vlx-decide-1.0-27b'
  const isLemonDecider = model.runtime === 'lemondecider'
  const defaultTimeoutMs = model.runtime === 'ollama' || model.runtime === 'omai' || isLemonDecider
    ? 180_000 : LOCAL_SYSTEMONE_DEFAULT_TIMEOUT_MS

  return createSystemOneDecisionImplementation([model], {
    providerName: PROVIDER_NAME,
    defaultBaseURL: model.baseURL ?? '',
    resolveBaseURL: () => localBaseURL(
      options.resolveBaseURL?.() || options.baseURL || model.baseURL,
      options.allowRemote === true,
    ),
    resolveApiKey: options.resolveApiKey ?? (() => options.apiKey),
    apiKeyRequired: false,
    timeoutMs: () => options.resolveTimeoutMs?.() ?? options.timeoutMs ?? defaultTimeoutMs,
    resolveModel: (id) => id === model.id ? model : undefined,
    capabilities: model.capabilities,
    ...(isOmAI27B || isLemonDecider ? {
      unwrapResponse(raw: unknown) {
        // The vendor server loads one checkpoint and ignores request model IDs.
        const actual = raw && typeof raw === 'object' && 'model' in raw ? raw.model : undefined
        const expected = isOmAI27B ? upstreamModel || 'VLX-Decide-1.0-27B' : model.id
        const matches = typeof actual === 'string' && (isOmAI27B
          ? actual.toLowerCase() === expected.toLowerCase()
          : actual === expected)
        if (!matches)
          throw new System1ProviderError({
            code: 'invalid_response',
            message: isOmAI27B
              ? 'The OmAI service did not report the selected 27B model. Check the endpoint and server model ID.'
              : 'The server did not report LemonDecider-4B-v3.2. Check that the endpoint serves the v3.2 checkpoint.',
          })
        return raw
      },
    } : {}),
    ...(model.id === 'd1-2b-gguf' || model.id === 'd1-omni-2b-gguf'
      ? { scoreStatistic: 'median' as const } : {}),
    requestModel: () => {
      if (isOmAI27B) return undefined
      if (isLemonDecider) return model.id
      return model.runtime === 'ollama' ? model.upstreamModel : upstreamModel || model.upstreamModel
    },
    serializeRequest: (request) => {
      const limitation = decideOperation.checkCapabilities(request, model.capabilities)
      if (limitation) throw unsent(limitation)
      if (model.runtime === 'ollama' && upstreamModel && upstreamModel !== model.upstreamModel)
        throw unsent({ code: 'unsupported', message: 'The Ollama preset uses its exact local model tag.' })
      if (isLemonDecider && upstreamModel && upstreamModel !== model.id)
        throw unsent({ code: 'unsupported', message: 'The LemonDecider preset uses its exact upstream model ID.' })
      if (model.runtime === 'compatible' && !upstreamModel)
        throw unsent({ code: 'unavailable', message: 'Set the model ID served by the self-hosted endpoint.' })
      if (model.runtime === 'ollama' || model.runtime === 'llama.cpp' || model.runtime === 'hindsight')
        checkQuestionShape(request, model.runtime)
      const { state, questions, images, audio, videos } = request
      if (model.runtime === 'llama.cpp') {
        // llama.cpp recognizes chat-shaped JSON as a different input protocol.
        // Keep caller JSON as text rather than letting it inject attached media.
        const files = [...dataURLs(images), ...dataURLs(audio), ...dataURLs(videos)]
        return { body: {
          state: typeof state === 'string' || state == null ? state : JSON.stringify(state),
          questions, ...(files.length ? { files } : {}),
        } }
      }
      if (model.runtime === 'hindsight') {
        // Hindsight accepts text, arrays and objects as state, but not JSON scalars.
        return { body: { state: state !== null && typeof state === 'object' ? state
          : typeof state === 'string' ? state : JSON.stringify(state), questions } }
      }
      if (model.runtime === 'omai' || isLemonDecider) {
        const body = {
          state,
          questions,
          ...(images?.length ? { images: dataURLs(images) } : {}),
          ...(videos?.length ? { videos: dataURLs(videos) } : {}),
        }
        // Both servers limit the complete encoded body, not the decoded assets.
        const wire = isLemonDecider ? { ...body, model: model.id } : body
        if (Buffer.byteLength(JSON.stringify(wire), 'utf8') > 64 * 1024 * 1024) {
          const server = isLemonDecider ? 'LemonDecider' : 'VLX-Decide'
          throw unsent({ code: 'limit_exceeded', message: `${server} request exceeds its 64 MiB body limit.` })
        }
        return { body }
      }
      if (model.runtime === 'ollama' && images?.length) {
        // System One on Ollama expects raw base64, not data URLs.
        return { body: { state, questions, images: images.map(({ data }) => data) } }
      }
      return { body: { state, questions } }
    },
    ...(options.fetch ? { fetch: options.fetch } : {}),
  })
}

function localBaseURL(value: string | undefined, allowRemote: boolean): string {
  let url: URL | undefined
  try {
    url = value ? new URL(value.trim()) : undefined
  } catch {
    // Do not display the configured URL; someone may have pasted credentials.
  }
  if (!url || url.username || url.password || url.search || url.hash ||
    !['http:', 'https:'].includes(url.protocol))
    throw unsent({ code: 'unavailable', message: 'Set a self-hosted HTTP(S) server root without credentials, a query or a fragment.' })

  const host = url.hostname
  const loopback = host === 'localhost' || host === '[::1]' ||
    /^127(?:\.\d{1,3}){3}$/u.test(host)
  if (!loopback && !(allowRemote && url.protocol === 'https:'))
    throw unsent({ code: 'unavailable', message: 'Use a loopback address, or explicitly allow a trusted HTTPS server.' })
  const basePath = url.pathname.replace(/\/+$/u, '')
  if (basePath.endsWith('/v1') || basePath.endsWith('/v1/systemone'))
    throw unsent({ code: 'unavailable', message: 'Enter the server root without /v1 or /v1/systemone.' })
  return url.href
}

function checkQuestionShape(request: ProviderRequest, runtime: string) {
  const plain = runtime === 'ollama'
  for (const question of Object.values(request.questions)) {
    if (question.type === 'choice' && Object.keys(question.criteria).length < 2)
      throw unsent({ code: 'unsupported', message: 'This runtime requires at least two choice options.' })
    if (!plain) continue
    if (typeof question.instructions !== 'string' ||
      (question.type === 'choice' && Object.values(question.criteria).some(
        (value) => value !== null && typeof value !== 'string')) ||
      (question.type === 'noul' && Object.values(question.criteria ?? {}).some(
        (value) => value !== undefined && typeof value !== 'string')) ||
      (question.type === 'score' && question.criteria.some((value) => typeof value !== 'string')))
      throw unsent({ code: 'unsupported', message: 'Ollama requires plain-text instructions and criteria.' })
  }
}

function dataURLs(inputs?: readonly { mediaType: string; data: string }[]): string[] {
  return inputs?.map(({ mediaType, data }) => `data:${mediaType};base64,${data}`) ?? []
}

function unsent(error: DecisionError): System1ProviderError {
  return new System1ProviderError(error, 'stop', false)
}
