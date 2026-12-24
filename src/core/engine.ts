import { randomUUID } from 'node:crypto'
import type {
  DecideRequest,
  DecideResponse,
  DecisionMeta,
  FallbackAttempt,
  ModelRef,
  System1Options,
} from '../contracts/request.js'
import type { Questions } from '../contracts/question.js'
import type { DecideInput, DecideOutput, ModelCapabilities } from '../contracts/provider.js'
import { decideOperation, decideOutputSchema } from '../contracts/decide.js'
import type { OperationAttempt, OperationDefinition, OperationImplementation, OperationModel, OperationResult, OperationRunOptions } from '../contracts/operation.js'
import type { QuestionResult } from '../contracts/answer.js'
import type { DecisionError } from '../contracts/error.js'
import { System1InputError, System1ProviderError } from '../contracts/error.js'
import { currentDeployment, findFixedModel } from './registry.js'
import { modelChain, OperationRuntime } from './operations.js'
import { execute } from './execution.js'
import { decisionObservation, markProbeAttempt, recordDecisionObservation } from './decision-observation.js'
import type { ConnectionResult, CredentialStatus } from '../connection-wire.js'
import { initialProbeQuestions, probeImage, probeQuestions, probeState } from './connection-fixture.js'
import {
  parseRequest,
  modelSchema,
  timeoutSchema,
  capabilitiesSchema,
  responseSchema,
  readProviderError,
  validateAnswer,
} from './validation.js'

export class System1Engine {
  readonly operations: OperationRuntime
  private readonly resolveOptions: () => System1Options
  constructor(options: System1Options | (() => System1Options) = {}) {
    if (typeof options === 'function') {
      this.resolveOptions = options
    } else {
      this.validateOptions(options)
      const snapshot = structuredClone(options)
      this.resolveOptions = () => snapshot
    }
    this.operations = new OperationRuntime(this.resolveOptions)
    this.operations.registry.registerOperation(decideOperation)
  }
  private validateOptions(
    options: System1Options,
    validateFallbackModels = true,
  ): void {
    if (
      options.defaultModel &&
      !modelSchema.safeParse(options.defaultModel).success
    )
      throw new System1InputError('Invalid default model.')
    if (
      validateFallbackModels &&
      options.fallbackModels !== undefined &&
      (!Array.isArray(options.fallbackModels) ||
        options.fallbackModels.some(
          (model) => !modelSchema.safeParse(model).success,
        ))
    )
      throw new System1InputError('Invalid fallback models.')
  }
  registerImplementation<I, O, C>(
    operation: OperationDefinition<I, O, C>,
    id: string,
    provider: OperationImplementation<NoInfer<I>, NoInfer<O>, NoInfer<C>>,
    warn?: (message: string) => void,
  ): () => void {
    return this.operations.registry.registerImplementation(operation, id, provider, warn)
  }
  dispose(): void {
    this.operations.registry.dispose()
  }

  async run<I, O, C>(
    operation: OperationDefinition<I, O, C>,
    input: NoInfer<I>,
    options?: OperationRunOptions,
  ): Promise<OperationResult<O>> {
    if (operation.id !== decideOperation.id || operation.version !== decideOperation.version)
      return this.operations.run(operation, input, options)
    // Keep the established per-question answers and routing policy for the built-in decision contract.
    const attempts: OperationAttempt[] = []
    const decision = await this.decide({ ...(input as DecideInput), ...options }, attempts)
    const { requestId, requested, executed, durationMs, usage, approximate, degraded } = decision.meta
    const meta = { requestId, requested, ...(executed ? { executed } : {}), durationMs, attempts }
    if (executed) {
      const value: DecideOutput = {
        answers: decision.answers,
        ...(usage ? { usage } : {}),
        ...(approximate !== undefined ? { approximate } : {}),
        ...(degraded !== undefined ? { degraded } : {}),
      }
      return { status: 'ok', value: value as O, meta }
    }
    const first = Object.values(decision.answers)[0]!
    const error: DecisionError = first.status === 'error' ? first.error : {
      code: 'provider_error', message: 'Provider evaluation failed.',
    }
    return {
      status: 'error',
      reason: error.code === 'cancelled' ? 'cancelled'
        : attempts.some(({ kind }) => kind === 'executed') ? 'upstream_execution_failed' : 'no_applicable_model',
      error,
      meta,
    }
  }

  async decide<const Q extends Questions>(
    input: DecideRequest<Q>,
    operationAttempts?: OperationAttempt[],
  ): Promise<DecideResponse<Q>> {
    const start = performance.now()
    const options = structuredClone(this.resolveOptions())
    this.operations.assertOperationEnabled(decideOperation.id, options)
    const req = parseRequest(input)
    this.validateOptions(options, req.model === undefined)
    const chain = req.model ? [{ ...req.model }] : modelChain(options.defaultModel, options.fallbackModels ?? [])
    if (chain.length === 0)
      throw new System1InputError(
        'Select a model or configure a default model.',
      )
    const requested = chain[0]!
    const meta: DecisionMeta = {
      requestId: randomUUID(),
      requested,
      durationMs: 0,
    }
    const finish = (
      answers: Record<string, QuestionResult>,
      extra: Partial<DecisionMeta> = {},
    ): DecideResponse<Q> => ({
      answers: answers as DecideResponse<Q>['answers'],
      meta: { ...meta, ...extra, durationMs: performance.now() - start },
    })
    const failure = (
      error: DecisionError,
      extra: Partial<DecisionMeta> = {},
    ) =>
      finish(
        Object.fromEntries(
          Object.keys(req.questions).map((id) => [
            id,
            { status: 'error', error },
          ]),
        ),
        extra,
      )
    if (req.signal?.aborted || this.operations.registry.disposed)
      return failure({ code: 'cancelled', message: 'Decision cancelled.' })
    const attempts: FallbackAttempt[] = []
    const seen = new Set<OperationModel<ModelCapabilities>>()
    let lastError: DecisionError | undefined
    for (const model of chain) {
      if (req.signal?.aborted || this.operations.registry.disposed) {
        const error = {
          code: 'cancelled',
          message: 'Decision cancelled.',
        } as const
        return failure(error, attempts.length ? { attempts } : {})
      }
      const outcome = await this.attempt(
        req,
        model,
        meta.requestId,
        seen,
      )
      if (!outcome) continue // An earlier ID already attempted this same fixed model.
      if ('error' in outcome) {
        lastError = outcome.error
        operationAttempts?.push({
          ...model,
          kind: outcome.sent ? 'executed' : 'skipped',
          error: { code: outcome.error.code, message: outcome.error.message },
        })
        if (outcome.error.code === 'cancelled')
          return failure(
            outcome.error,
            attempts.length ? { attempts } : {},
          )
        attempts.push({
          ...model,
          error: { code: outcome.error.code, message: outcome.error.message },
        })
        if (outcome.doNotForward) return failure(outcome.error, { attempts })
        continue
      }
      const { result } = outcome
      operationAttempts?.push({ ...model, kind: 'executed' })
      const answers = Object.fromEntries(
        Object.entries(req.questions).map(([id, q]) => [
          id,
          validateAnswer(
            q,
            Object.hasOwn(result.answers, id) ? result.answers[id] : undefined,
          ),
        ]),
      )
      const warnings = Object.keys(result.answers).some(
        (id) => !Object.hasOwn(req.questions, id),
      )
        ? ['unexpected_answer_ids']
        : []
      return finish(answers, {
        executed: {
          provider: model.provider,
          model: result.model,
          ...(result.revision ? { revision: result.revision } : {}),
        },
        ...(result.usage ? { usage: result.usage } : {}),
        ...(result.approximate !== undefined
          ? { approximate: result.approximate }
          : {}),
        ...(result.degraded !== undefined ? { degraded: result.degraded } : {}),
        ...(warnings.length ? { warnings } : {}),
        ...(attempts.length ? { attempts } : {}),
      })
    }
    return failure(
      lastError ?? {
        code: 'provider_error',
        message: 'Provider evaluation failed.',
      },
      attempts.length ? { attempts } : {},
    )
  }

  /** This path shares Decision's transport/validation without following any route or fallback. */
  async probeConnection(model: ModelRef, credential: CredentialStatus, signal: AbortSignal): Promise<ConnectionResult> {
    const questions = initialProbeQuestions()
    const result = (status: ConnectionResult['status']): ConnectionResult => ({ status, credential, questions })
    if (signal.aborted) return result('cancelled')
    if (!this.operations.isOperationEnabled(decideOperation.id)) return result('operation_disabled')
    const entry = this.operations.registry.get(decideOperation)?.implementations.get(model.provider)
    if (!entry) return result('model_unavailable')
    const deployment = currentDeployment(entry.provider)
    const selected = deployment.models.kind === 'fixed'
      ? deployment.models.models.find(({ id }) => id === model.model) : undefined
    if (!selected) return result('model_unavailable')
    const capabilities = capabilitiesSchema.safeParse(selected.capabilities)
    if (!capabilities.success) return result('invalid_response')
    const request: DecideRequest = { ...probeInput(capabilities.data, questions), model, signal }
    if (Object.keys(request.questions).length === 0) return result('model_unavailable')
    const start = performance.now()
    const omitted = new Set<string>()
    const outcome = await this.attempt(request, model, randomUUID(), new Set(), omitted)
    const durationMs = Math.round(performance.now() - start)
    const tested = new Set(Object.keys(request.questions).filter((id) => !omitted.has(id)))
    if (!outcome || 'error' in outcome) {
      const error = outcome?.error
      if (outcome?.sent) for (const question of questions)
        if (tested.has(question.primitive)) question.status = 'error'
      const status = error?.httpStatus === 401 || error?.httpStatus === 403 ? 'authentication_rejected'
        : error?.code === 'timeout' || error?.code === 'cancelled' ||
          error?.code === 'unavailable' || error?.code === 'invalid_response' ? error.code
        : error?.code === 'unsupported' || error?.code === 'limit_exceeded' ? 'model_unavailable'
        : 'provider_error'
      return { ...result(status), model: selected.id, durationMs }
    }
    let passed = 0
    for (const question of questions) {
      if (!tested.has(question.primitive)) continue
      const definition = request.questions[question.primitive]
      if (!definition) continue
      const answer = validateAnswer(definition, Object.hasOwn(outcome.result.answers, question.primitive)
        ? outcome.result.answers[question.primitive] : undefined)
      question.status = answer.status === 'ok' ? 'ok'
        : answer.error.code === 'invalid_response' ? 'invalid_answer' : 'error'
      if (question.status === 'ok') passed++
    }
    // Avoid reflecting arbitrary upstream strings or URLs into provider settings.
    const executed = outcome.result.model
    const observation = decisionObservation(outcome.result)
    const reportedModel = observation?.modelReported && /^[\p{L}\p{N}_.:+/-]{1,120}$/u.test(executed) &&
      !executed.includes('//') && !executed.startsWith('/') ? executed : undefined
    return {
      ...result(passed === tested.size ? 'ok' : passed ? 'partial' : 'invalid_response'),
      model: selected.id, durationMs, ...(reportedModel ? { reportedModel } : {}),
      ...(observation?.costUsd !== undefined ? { costUsd: observation.costUsd } : {}),
    }
  }

  private async attempt(
    req: DecideRequest,
    model: ModelRef,
    requestId: string,
    seen: Set<OperationModel<ModelCapabilities>>,
    omittedProbeQuestions?: Set<string>,
  ): Promise<AttemptOutcome | undefined> {
    const entry = this.operations.registry.get(decideOperation)?.implementations.get(model.provider)
    if (!entry)
      return {
        error: {
          code: 'unavailable',
          message: 'Requested provider is not registered.',
        },
        sent: false,
      }
    let sent = false
    let aliasTarget: OperationModel<ModelCapabilities> | undefined
    try {
      const timeoutMs = req.timeoutMs ?? entry.provider.timeoutMs()
      if (!timeoutSchema.safeParse(timeoutMs).success)
        return {
          error: {
            code: 'invalid_response',
            message: 'Provider returned an invalid timeout.',
          },
          sent: false,
        }
      const result = await execute(
        [entry.controller.signal, ...(req.signal ? [req.signal] : [])],
        timeoutMs,
        async (signal) => {
          const deployment = currentDeployment(entry.provider)
          const { models } = deployment
          const selected = models.kind === 'deployment'
            ? await models.resolve(model.model, signal)
            : findFixedModel(models, model.model)
          if (!selected)
            throw new System1ProviderError({
              code: 'unsupported',
              message: (models.kind === 'fixed' && models.unknownModelMessage)
                || 'Provider model is not supported.',
            })
          if (entry.provider.resolveDeployment && models.kind === 'fixed' && selected.aliases?.length) {
            aliasTarget = selected
            if (seen.has(aliasTarget)) return undefined
          }
          const described = capabilitiesSchema.safeParse(selected.capabilities)
          if (!described.success) {
            if (!entry.warnedInvalidCapabilities) {
              entry.warnedInvalidCapabilities = true
              try {
                entry.warn?.(
                  'Provider returned invalid model capabilities; check required attachment and question limits.',
                )
              } catch {
                // Diagnostics must not change the result of a provider attempt.
              }
            }
            throw new System1ProviderError({
              code: 'invalid_response',
              message: 'Provider returned invalid model capabilities.',
            })
          }
          const limitation = decideOperation.checkCapabilities(req, described.data)
          if (limitation) throw new System1ProviderError(limitation)
          signal.throwIfAborted()
          if (omittedProbeQuestions) markProbeAttempt(signal, omittedProbeQuestions)
          sent = true
          const raw = await deployment.execute(
            structuredClone({
              state: req.state,
              questions: req.questions,
              ...(req.images ? { images: req.images } : {}),
              ...(req.audio ? { audio: req.audio } : {}),
              ...(req.videos ? { videos: req.videos } : {}),
              ...(req.documents ? { documents: req.documents } : {}),
              ...(req.longContext ? { longContext: true } : {}),
            }),
            { model: selected.id, signal, requestId },
          )
          signal.throwIfAborted()
          const output = decideOutputSchema.safeParse(raw?.result)
          const parsed = output.success ? responseSchema.safeParse({
            ...output.data,
            model: raw.model,
            ...(raw.revision !== undefined ? { revision: raw.revision } : {}),
          }) : output
          if (!parsed.success)
            throw new System1ProviderError({
              code: 'invalid_response',
              message: 'Provider returned an invalid response envelope.',
            })
          const observation = decisionObservation(raw)
          return observation ? recordDecisionObservation(parsed.data, observation) : parsed.data
        },
      )
      return result ? { result } : undefined
    } catch (error) {
      const failure = readProviderError(error)
      if (failure?.requestSent === false) sent = false
      if (sent && aliasTarget) seen.add(aliasTarget)
      return {
        error: failure?.detail ?? {
          code: 'provider_error',
          message: 'Provider evaluation failed.',
        },
        sent,
        // Honor the privacy boundary even if the operational detail is malformed.
        doNotForward: failure?.disposition === 'do-not-forward',
      }
    }
  }
}
type ParsedResponse = ReturnType<typeof responseSchema.parse>

type AttemptOutcome =
  | { result: ParsedResponse }
  | { error: DecisionError; sent: boolean; doNotForward?: boolean }

function probeInput(capabilities: ModelCapabilities, rows: ReturnType<typeof initialProbeQuestions>): DecideInput {
  const questions: Record<string, Questions[string]> = {}
  let images: DecideInput['images']
  for (const row of rows) {
    const question = probeQuestions[row.primitive]
    const attachments = row.primitive === 'box' ? [probeImage] : undefined
    if (decideOperation.checkCapabilities({
      state: probeState, questions: { [row.primitive]: question }, images: attachments,
    }, capabilities)) {
      row.status = 'unsupported'
      continue
    }
    const combined = { ...questions, [row.primitive]: question }
    if (decideOperation.checkCapabilities({
      state: probeState, questions: combined, images: attachments ?? images,
    }, capabilities)) continue
    questions[row.primitive] = question
    if (attachments) images = attachments
  }
  return { state: probeState, questions, ...(images ? { images } : {}) }
}
