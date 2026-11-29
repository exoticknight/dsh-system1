import { decideOperation } from '../../contracts/decide.js'
import { System1ProviderError } from '../../contracts/error.js'
import type { ModelCapabilities, ProviderModel } from '../../contracts/provider.js'
import { findProviderModel } from '../models.js'
import { createSystemOneDecisionImplementation } from '../systemone.js'
import {
  CHINESE_DECISION_DEFAULT_BASE_URL,
  CHINESE_DECISION_DEFAULT_TIMEOUT_MS,
  CHINESE_DECISION_DESKTOP_MODEL,
  CHINESE_DECISION_MODELS,
} from './models.js'
import type { ChineseDecisionModel } from './models.js'

const PROVIDER_NAME = 'Chinese Decision'

const capabilities: ModelCapabilities = {
  primitives: ['noul', 'choice', 'score'],
  maxQuestions: 64,
  maxChoiceOptions: 26,
  maxScoreLevels: 26,
  // The GGUF server compiles state with one question at a time.
  context: { maxTokens: 16_384, includesQuestions: false, maxStatePlusQuestionTokens: 16_384 },
}

export interface ChineseDecisionOptions {
  baseURL?: string | undefined
  timeoutMs?: number | undefined
  /** Checkpoint already loaded by this endpoint. Defaults to 0.8B. */
  model?: ChineseDecisionModel
  resolveBaseURL?: () => string | undefined
  resolveTimeoutMs?: () => number | undefined
  fetch?: typeof fetch
}

export function createChineseDecisionProvider(options: ChineseDecisionOptions = {}) {
  const model = options.model ?? CHINESE_DECISION_MODELS[0].id
  return createImplementation(options, { id: model }, true)
}

export function createChineseDecisionDesktopProvider(options: Omit<ChineseDecisionOptions, 'model'>) {
  // Accept routes saved by the old desktop UI; all now follow the server.
  return createImplementation(options, {
    id: CHINESE_DECISION_DESKTOP_MODEL,
    aliases: ['chinese-decision-auto', ...CHINESE_DECISION_MODELS.map(({ id }) => id)],
  }, false)
}

function createImplementation(
  options: Omit<ChineseDecisionOptions, 'model'>,
  model: ProviderModel,
  pinned: boolean,
) {
  const models = [model]
  return createSystemOneDecisionImplementation(models, {
    providerName: PROVIDER_NAME,
    defaultBaseURL: options.baseURL ?? CHINESE_DECISION_DEFAULT_BASE_URL,
    ...(options.resolveBaseURL ? { resolveBaseURL: options.resolveBaseURL } : {}),
    timeoutMs: () => options.resolveTimeoutMs?.() ?? options.timeoutMs ?? CHINESE_DECISION_DEFAULT_TIMEOUT_MS,
    resolveApiKey: () => undefined,
    apiKeyRequired: false,
    capabilities,
    resolveModel: (model) => findProviderModel(models, model),
    // The local server chooses which checkpoint to use when it starts.
    ...(pinned ? {
      selectResponseModel: ({ model: executed }) => {
        if (executed !== model.id)
          throw new System1ProviderError({
            code: 'invalid_response',
            message: `${PROVIDER_NAME} did not report the configured checkpoint (${model.id}). Check the server model and the provider settings.`,
          })
        return executed
      },
    } : { requestModel: () => undefined }),
    serializeRequest: (request) => {
      // Direct transport callers do not pass through the operation's capability gate.
      const limitation = decideOperation.checkCapabilities(request, capabilities)
      if (limitation)
        throw new System1ProviderError(limitation, 'fallback', false)
      const { state, questions } = request
      if (state === null)
        throw unsupported('requires a non-null state.')
      for (const question of Object.values(questions)) {
        if (question.type === 'choice' && Object.keys(question.criteria).length < 2)
          throw unsupported('requires at least two choice options.')
        if (question.type === 'score' && question.criteria.length < 2)
          throw unsupported('requires at least two score levels.')
        // Upstream converts structured levels to strings in the returned legend.
        if (question.type === 'score' && question.criteria.some((level) => typeof level !== 'string'))
          throw unsupported('requires plain-text score levels.')
      }
      return { body: { state, questions } }
    },
    ...(options.fetch ? { fetch: options.fetch } : {}),
  })
}

function unsupported(reason: string) {
  return new System1ProviderError({
    code: 'unsupported',
    message: `${PROVIDER_NAME} ${reason}`,
  }, 'fallback', false)
}
