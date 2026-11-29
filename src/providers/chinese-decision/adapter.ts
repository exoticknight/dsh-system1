import { decideOperation } from '../../contracts/decide.js'
import { System1ProviderError } from '../../contracts/error.js'
import type { ModelCapabilities } from '../../contracts/provider.js'
import { findProviderModel } from '../models.js'
import { createSystemOneDecisionImplementation } from '../systemone.js'
import {
  CHINESE_DECISION_DEFAULT_BASE_URL,
  CHINESE_DECISION_DEFAULT_TIMEOUT_MS,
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
  return createChineseDecisionImplementation(options)
}

export function createChineseDecisionImplementation(
  options: Omit<ChineseDecisionOptions, 'model'> & { model?: string },
  aliases?: readonly string[],
) {
  const model = options.model ?? CHINESE_DECISION_MODELS[0].id
  const models = [{ id: model, ...(aliases ? { aliases } : {}) }]
  return createSystemOneDecisionImplementation(models, {
    providerName: PROVIDER_NAME,
    defaultBaseURL: options.baseURL ?? CHINESE_DECISION_DEFAULT_BASE_URL,
    ...(options.resolveBaseURL ? { resolveBaseURL: options.resolveBaseURL } : {}),
    timeoutMs: () => options.resolveTimeoutMs?.() ?? options.timeoutMs ?? CHINESE_DECISION_DEFAULT_TIMEOUT_MS,
    resolveApiKey: () => undefined,
    apiKeyRequired: false,
    capabilities,
    resolveModel: (model) => findProviderModel(models, model),
    // The local server serves the loaded checkpoint, regardless of the request's model field.
    selectResponseModel: ({ model: executed }) => {
      if (executed !== model)
        throw new System1ProviderError({
          code: 'invalid_response',
          message: aliases?.length
            ? `${PROVIDER_NAME} did not report the last detected checkpoint (${model}). Wait for the model list to refresh.`
            : `${PROVIDER_NAME} did not report the configured checkpoint (${model}). Check the server model and the provider settings.`,
        })
      return executed
    },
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
