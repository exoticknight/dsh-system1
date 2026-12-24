import { decideOperation } from '../../src/index.js'
import type { DecisionTransport } from '../../src/providers/decision-implementation.js'
import { decisionImplementation } from '../../src/providers/decision-implementation.js'
import { decisionFixture } from '../shared/decision-fixture.js'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Context } from '@deepseek-ai/cordis'
import type { ModelCapabilities } from '../../src/contracts/provider.js'
import { System1Engine } from '../../src/core/engine.js'
import { capabilitiesSchema } from '../../src/core/validation.js'
import System1Service, {
  System1InputError,
  System1ProviderError,
  type System1Options,
} from '../../src/index.js'

const questions = { q: { type: 'noul', instructions: 'yes?' } } as const
const ok = {
  model: 'actual',
  answers: {
    q: { status: 'ok', answer: { type: 'noul', probabilityTrue: 0.8 } },
  },
}
function capabilitiesFor(
  primitives: ModelCapabilities['primitives'],
  overrides: Partial<ModelCapabilities> = {},
): ModelCapabilities {
  return {
    primitives,
    maxQuestions: null,
    maxChoiceOptions: null,
    maxScoreLevels: null,
    ...overrides,
  }
}
const provider: DecisionTransport = {
  timeoutMs: () => 800,
  async describe() {
    return capabilitiesFor(['noul'])
  },
  async evaluate() {
    return ok
  },
}
async function setup(
  t: { after(fn: () => Promise<void>): void },
  options: Partial<System1Options> = {},
) {
  const ctx = new Context()
  const fiber = await ctx.plugin(System1Service, {
    defaultModel: { provider: 'test', model: 'requested' },
    ...options,
  })
  t.after(async () => {
    await fiber.dispose()
  })
  assert.ok(ctx.system1)
  return { ctx, fiber }
}

test('public service returns provider metadata and validates caller input', async (t) => {
  const { ctx } = await setup(t)
  ctx.system1.registerImplementation(decideOperation, 'test', decisionFixture(provider))
  const result = await ctx.system1.decide({ state: { text: 'hi' }, questions })
  assert.equal(result.answers.q.status, 'ok')
  assert.equal(result.meta.executed?.model, 'actual')
  assert.equal(result.meta.requested.model, 'requested')
  assert.equal('attempts' in result.meta, false)
  await assert.rejects(
    ctx.system1.decide({ state: null, questions: {} }),
    System1InputError,
  )
  await assert.rejects(
    ctx.system1.decide({
      state: 'sample',
      questions,
      audio: [{ mediaType: 'audio/mpeg', data: 'not base64' }],
    }),
    System1InputError,
  )
  assert.throws(
    () => ctx.system1.registerImplementation(decideOperation, 'test', decisionFixture(provider)),
    System1InputError,
  )
})

test('public attachment structure keeps provider policy separate from resource-safety ceilings', async (t) => {
  const { ctx } = await setup(t)
  const tinyImage = { mediaType: 'image/png' as const, data: 'AAAA' }
  await assert.rejects(
    ctx.system1.decide({ state: null, questions, images: Array.from({ length: 17 }, () => tinyImage) }),
    System1InputError,
  )

  const sixteenMiBBase64 = `${'A'.repeat(22_369_622)}==`
  await assert.rejects(
    ctx.system1.decide({
      state: null,
      questions,
      images: Array.from({ length: 5 }, () => ({
        mediaType: 'image/png' as const,
        data: sixteenMiBBase64,
      })),
    }),
    System1InputError,
  )
  await assert.rejects(
    ctx.system1.decide({
      state: null,
      questions,
      images: [{ mediaType: 'image/png', data: `${sixteenMiBBase64}AAAA` }],
    }),
    System1InputError,
  )
})

test('PDFs reach a PDF-capable model without reaching an incompatible primary', async (t) => {
  const { ctx } = await setup(t, { fallbackModels: [{ provider: 'pdf', model: 'pdf-model' }] })
  const documents = [{ mediaType: 'application/pdf', data: 'JVBERi0xLjQK' }] as const
  let textCalls = 0
  ctx.system1.registerImplementation(decideOperation, 'test', decisionFixture({
    ...provider, async evaluate() { textCalls++; return ok },
  }))
  ctx.system1.registerImplementation(decideOperation, 'pdf', decisionImplementation(
    [{ id: 'pdf-model' }],
    () => capabilitiesFor(['noul'], {
      documents: { formats: ['application/pdf'], maxCount: 1, maxBytesPerItem: 16 },
    }),
    {
      ...provider,
      async evaluate(request) {
        assert.deepEqual(request.documents, documents)
        return { ...ok, model: 'pdf-model' }
      },
    },
    'PDF fixture',
  ))
  const result = await ctx.system1.decide({ state: 'Check the document', questions, documents })
  assert.equal(textCalls, 0)
  assert.equal(result.answers.q.status, 'ok')
  assert.equal(result.meta.executed?.model, 'pdf-model')
  const manifest = ctx.system1.getCatalog().operations.find(({ id }) => id === 'decide')
    ?.providers.find(({ id }) => id === 'pdf')?.models
  assert.ok(manifest?.kind === 'fixed')
  assert.deepEqual(manifest.models[0]?.inputs, ['text', 'document'])
})

test('runtime capability declarations require all count and attachment limits and warn once', async () => {
  const valid = capabilitiesFor(['noul'])
  assert.equal(capabilitiesSchema.safeParse(valid).success, true)
  assert.equal(capabilitiesSchema.safeParse({ primitives: ['noul'] }).success, false)
  assert.equal(capabilitiesSchema.safeParse({
    ...valid,
    images: { formats: ['image/png'], maxCount: 4, maxBytesPerImage: 16 * 1024 * 1024 },
  }).success, false)

  const warnings: string[] = []
  let evaluations = 0
  const engine = new System1Engine({
    defaultModel: { provider: 'invalid', model: 'one' },
    fallbackModels: [{ provider: 'invalid', model: 'two' }],
  })
  engine.registerImplementation(decideOperation, 'invalid', decisionFixture({
    timeoutMs: () => 800,
    async describe() {
      return { primitives: ['noul'] } as unknown as ModelCapabilities
    },
    async evaluate() {
      evaluations++
      return ok
    },
  }), (message) => warnings.push(message))
  try {
    const result = await engine.decide({ state: null, questions })
    assert.equal(
      result.answers.q.status === 'error' && result.answers.q.error.code,
      'invalid_response',
    )
    assert.equal(evaluations, 0)
    assert.equal(warnings.length, 1)
  } finally {
    engine.dispose()
  }
})

test('invalid provider timeout fails as invalid_response, while a request override wins', async () => {
  let timeoutReads = 0
  let evaluations = 0
  const engine = new System1Engine({ defaultModel: { provider: 'timed', model: 'fixture' } })
  engine.registerImplementation(decideOperation, 'timed', decisionFixture({
    timeoutMs() {
      timeoutReads++
      return 0
    },
    async describe() { return capabilitiesFor(['noul']) },
    async evaluate() { evaluations++; return ok },
  }))
  try {
    const invalid = await engine.decide({ state: null, questions })
    assert.equal(invalid.answers.q.status === 'error' && invalid.answers.q.error.code, 'invalid_response')
    assert.equal(evaluations, 0)

    const overridden = await engine.decide({ state: null, questions, timeoutMs: 500 })
    assert.equal(overridden.answers.q.status, 'ok')
    assert.equal(timeoutReads, 1)
    assert.equal(evaluations, 1)
  } finally {
    engine.dispose()
  }
})

test('request timeout overrides provider timeout; residual service timeout is ignored', async (t) => {
  async function decide(options: {
    providerTimeoutMs?: number
    requestTimeoutMs?: number
    delayMs?: number
  }) {
    const engine = new System1Engine({
      defaultModel: { provider: 'timed', model: 'fixture' },
    })
    engine.registerImplementation(decideOperation, 'timed', decisionFixture({
      ...provider,
      timeoutMs: () => options.providerTimeoutMs ?? 800,
      evaluate(_request, signal) {
        return new Promise((resolve, reject) => {
          const timer = setTimeout(() => resolve(ok), options.delayMs ?? 35)
          signal.addEventListener('abort', () => {
            clearTimeout(timer)
            reject(signal.reason)
          }, { once: true })
        })
      },
    }))
    try {
      return await engine.decide({
        state: null,
        questions,
        ...(options.requestTimeoutMs !== undefined
          ? { timeoutMs: options.requestTimeoutMs }
          : {}),
      })
    } finally {
      engine.dispose()
    }
  }

  const providerDefault = await decide({ providerTimeoutMs: 10 })
  assert.equal(
    providerDefault.answers.q.status === 'error' && providerDefault.answers.q.error.code,
    'timeout',
  )
  assert.equal((await decide({ providerTimeoutMs: 10, requestTimeoutMs: 100 })).answers.q.status, 'ok')
  assert.equal((await decide({ providerTimeoutMs: 100, requestTimeoutMs: 10 })).answers.q.status === 'error', true)
  assert.equal((await decide({})).answers.q.status, 'ok')

  const schemaOutput = System1Service.Config({}) as unknown as Record<string, unknown>
  assert.equal(Object.hasOwn(schemaOutput, 'timeoutMs'), false)
  const ctx = new Context()
  const fiber = await ctx.plugin(System1Service, {
    defaultModel: { provider: 'legacy', model: 'fixture' },
    timeoutMs: 1,
  } as unknown as System1Options)
  t.after(async () => { await fiber.dispose() })
  ctx.system1.registerImplementation(decideOperation, 'legacy', decisionFixture({
    timeoutMs: () => 100,
    async describe() { return capabilitiesFor(['noul']) },
    async evaluate(_request, signal) {
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => resolve(ok), 20)
        signal.addEventListener('abort', () => {
          clearTimeout(timer)
          reject(signal.reason)
        }, { once: true })
      })
    },
  }))
  const legacyCall = await ctx.system1.decide({ state: null, questions })
  assert.equal(legacyCall.answers.q.status, 'ok')
})

test('unavailable preferred model falls back and records the failed attempt', async (t) => {
  const { ctx } = await setup(t, {
    fallbackModels: [{ provider: 'backup', model: 'model-b' }],
  })
  ctx.system1.registerImplementation(decideOperation, 'backup', decisionFixture(provider))

  const result = await ctx.system1.decide({ state: null, questions })

  assert.equal(result.answers.q.status, 'ok')
  assert.deepEqual(result.meta.requested, {
    provider: 'test',
    model: 'requested',
  })
  assert.equal(result.meta.executed?.provider, 'backup')
  assert.equal(result.meta.executed?.model, 'actual')
  assert.deepEqual(result.meta.attempts, [
    {
      provider: 'test',
      model: 'requested',
      error: {
        code: 'unavailable',
        message: 'Requested provider is not registered.',
      },
    },
  ])
})

test('fallback chain skips a missing provider after an ordinary provider error', async (t) => {
  const { ctx } = await setup(t, {
    fallbackModels: [
      { provider: 'missing', model: 'model-m' },
      { provider: 'backup', model: 'model-b' },
    ],
  })
  ctx.system1.registerImplementation(decideOperation, 'test', decisionFixture({
    ...provider,
    async evaluate() {
      throw new Error('private backend detail')
    },
  }))
  ctx.system1.registerImplementation(decideOperation, 'backup', decisionFixture(provider))

  const result = await ctx.system1.decide({ state: null, questions })

  assert.equal(result.answers.q.status, 'ok')
  assert.equal(result.meta.executed?.provider, 'backup')
  assert.deepEqual(result.meta.attempts, [
    {
      provider: 'test',
      model: 'requested',
      error: { code: 'provider_error', message: 'Provider evaluation failed.' },
    },
    {
      provider: 'missing',
      model: 'model-m',
      error: {
        code: 'unavailable',
        message: 'Requested provider is not registered.',
      },
    },
  ])
})

test('partial malformed answers do not discard valid siblings', async (t) => {
  const { ctx } = await setup(t, {
    fallbackModels: [{ provider: 'backup', model: 'backup-model' }],
  })
  let fallbackCalls = 0
  ctx.system1.registerImplementation(decideOperation, 'backup', decisionFixture({
    ...provider,
    async evaluate() {
      fallbackCalls++
      return ok
    },
  }))
  ctx.system1.registerImplementation(decideOperation, 'test', decisionFixture({
    ...provider,
    async evaluate() {
      return {
        ...ok,
        answers: {
          ...ok.answers,
          bad: { status: 'ok', answer: { type: 'noul', probabilityTrue: 2 } },
          extra: {},
        },
      }
    },
  }))
  const result = await ctx.system1.decide({
    state: null,
    questions: { ...questions, bad: questions.q, missing: questions.q },
  })
  assert.equal(result.answers.q.status, 'ok')
  assert.equal(result.answers.bad.status, 'error')
  assert.equal(result.answers.missing.status, 'error')
  assert.deepEqual(result.meta.warnings, ['unexpected_answer_ids'])
  assert.equal(fallbackCalls, 0)
})

test('total budget bounds non-cooperating capability discovery', async (t) => {
  const { ctx } = await setup(t)
  let signal: AbortSignal | undefined
  ctx.system1.registerImplementation(decideOperation, 'test', decisionFixture({
    ...provider,
    describe(_model, s) {
      signal = s
      return new Promise(() => {})
    },
  }))
  const result = await ctx.system1.decide({
    state: null,
    questions,
    timeoutMs: 15,
  })
  assert.equal(
    result.answers.q.status === 'error' && result.answers.q.error.code,
    'timeout',
  )
  assert.equal(signal?.aborted, true)
})

test('unregister cancels in-flight work; stale disposer cannot remove new registration', async (t) => {
  const { ctx } = await setup(t, {
    fallbackModels: [{ provider: 'backup', model: 'backup-model' }],
  })
  let entered!: () => void
  const started = new Promise<void>((r) => {
    entered = r
  })
  let signal: AbortSignal | undefined
  let fallbackCalls = 0
  ctx.system1.registerImplementation(decideOperation, 'backup', decisionFixture({
    ...provider,
    async evaluate() {
      fallbackCalls++
      return ok
    },
  }))
  const remove = ctx.system1.registerImplementation(decideOperation, 'test', decisionFixture({
    ...provider,
    async evaluate(_req, s) {
      signal = s
      entered()
      return new Promise(() => {})
    },
  }))
  const pending = ctx.system1.decide({ state: null, questions })
  await started
  remove()
  ctx.system1.registerImplementation(decideOperation, 'test', decisionFixture(provider))
  remove()
  assert.equal(signal?.aborted, true)
  const result = await pending
  assert.equal(
    result.answers.q.status === 'error' && result.answers.q.error.code,
    'cancelled',
  )
  assert.equal(fallbackCalls, 0)
  assert.equal('attempts' in result.meta, false)
  assert.equal(
    (await ctx.system1.decide({ state: null, questions })).answers.q.status,
    'ok',
  )
})

test('service unload cancels calls and removes ctx service', async (t) => {
  const { ctx, fiber } = await setup(t, {
    fallbackModels: [{ provider: 'backup', model: 'backup-model' }],
  })
  let fallbackCalls = 0
  ctx.system1.registerImplementation(decideOperation, 'backup', decisionFixture({
    ...provider,
    async evaluate() {
      fallbackCalls++
      return ok
    },
  }))
  ctx.system1.registerImplementation(decideOperation, 'test', decisionFixture({
    ...provider,
    async evaluate() {
      return new Promise(() => {})
    },
  }))
  const service = ctx.system1
  const pending = service.decide({ state: null, questions })
  await fiber.dispose()
  const result = await pending
  assert.equal(
    result.answers.q.status === 'error' && result.answers.q.error.code,
    'cancelled',
  )
  assert.equal(fallbackCalls, 0)
  assert.equal('attempts' in result.meta, false)
  assert.equal(ctx.get('system1'), undefined)
})

test('pre-cancel avoids backend; unsupported model capability avoids evaluation', async (t) => {
  const { ctx } = await setup(t)
  let calls = 0
  ctx.system1.registerImplementation(decideOperation, 'test', decisionFixture({
    ...provider,
    async evaluate() {
      calls++
      return ok
    },
  }))
  const cancelled = await ctx.system1.decide({
    state: null,
    questions,
    signal: AbortSignal.abort(),
  })
  assert.equal(
    cancelled.answers.q.status === 'error' && cancelled.answers.q.error.code,
    'cancelled',
  )
  const unsupported = await ctx.system1.decide({
    state: null,
    questions: {
      q: { type: 'score', instructions: '?', criteria: ['a', 'b'] },
    },
  })
  assert.equal(
    unsupported.answers.q.status === 'error' &&
      unsupported.answers.q.error.code,
    'unsupported',
  )
  assert.equal(calls, 0)
})

test('unsupported preferred model falls back to a capable model', async (t) => {
  const { ctx } = await setup(t, {
    fallbackModels: [{ provider: 'backup', model: 'capable' }],
  })
  ctx.system1.registerImplementation(decideOperation, 'test', decisionFixture({
    timeoutMs: () => 800,
    async describe() {
      return capabilitiesFor(['noul'])
    },
    async evaluate() {
      throw new Error('unsupported model must not be evaluated')
    },
  }))
  ctx.system1.registerImplementation(decideOperation, 'backup', decisionFixture({
    timeoutMs: () => 800,
    async describe() {
      return capabilitiesFor(['score'])
    },
    async evaluate() {
      return {
        model: 'capable',
        answers: {
          q: {
            status: 'ok',
            answer: {
              type: 'score',
              value: 0.8,
              levels: ['low', 'high'],
              probabilities: [0.2, 0.8],
            },
          },
        },
      }
    },
  }))

  const result = await ctx.system1.decide({
    state: null,
    questions: {
      q: { type: 'score', instructions: '?', criteria: ['low', 'high'] },
    },
  })

  assert.equal(result.answers.q.status, 'ok')
  assert.equal(result.meta.executed?.provider, 'backup')
  assert.deepEqual(result.meta.attempts?.map(({ error }) => error.code), [
    'unsupported',
  ])
})

test('audio/video requests fall back past models that do not declare those capabilities', async (t) => {
  const { ctx } = await setup(t, {
    fallbackModels: [{ provider: 'backup', model: 'clef-omni' }],
  })
  let preferredCalls = 0
  ctx.system1.registerImplementation(decideOperation, 'test', decisionFixture({
    ...provider,
    async evaluate() {
      preferredCalls++
      throw new Error('a text-only model must not receive media')
    },
  }))
  const audio = [{ mediaType: 'audio/mpeg', data: 'QUJD' }] as const
  const videos = [{ mediaType: 'video/mp4', data: 'REVG' }] as const
  let backupCalls = 0
  ctx.system1.registerImplementation(decideOperation, 'backup', decisionFixture({
    timeoutMs: () => 800,
    async describe() {
      return capabilitiesFor(['noul'], {
        audio: { formats: ['audio/mpeg'], maxCount: 4, maxBytesPerItem: 8 },
        videos: { formats: ['video/mp4'], maxCount: 2, maxBytesPerItem: 8 },
        audioVideo: { maxTotalBytes: 16 },
      })
    },
    async evaluate(request) {
      backupCalls++
      assert.deepEqual(request.audio, audio)
      assert.deepEqual(request.videos, videos)
      return ok
    },
  }))

  const result = await ctx.system1.decide({
    state: 'sample',
    questions,
    audio,
    videos,
  })

  assert.equal(result.answers.q.status, 'ok')
  assert.equal(preferredCalls, 0)
  assert.equal(backupCalls, 1)
  assert.equal(result.meta.executed?.provider, 'backup')
  assert.deepEqual(result.meta.attempts?.map(({ error }) => error.code), [
    'unsupported',
  ])
})

test('audio/video capability preflight checks format, count, item size, and shared size', async (t) => {
  const { ctx } = await setup(t)
  let capabilities: ModelCapabilities = {
    ...capabilitiesFor(['noul'], {
      audio: { formats: ['audio/mpeg'], maxCount: 1, maxBytesPerItem: 2 },
      videos: { formats: ['video/mp4'], maxCount: 2, maxBytesPerItem: 8 },
      audioVideo: { maxTotalBytes: 5 },
    }),
  }
  let evaluateCalls = 0
  ctx.system1.registerImplementation(decideOperation, 'test', decisionFixture({
    timeoutMs: () => 800,
    async describe() {
      return capabilities
    },
    async evaluate() {
      evaluateCalls++
      return ok
    },
  }))
  const base = { state: 'sample', questions }
  const cases = [
    {
      request: { ...base, audio: [{ mediaType: 'audio/wav', data: 'AA==' }] },
      code: 'unsupported',
    },
    {
      request: {
        ...base,
        audio: [
          { mediaType: 'audio/mpeg', data: 'AA==' },
          { mediaType: 'audio/mpeg', data: 'AA==' },
        ],
      },
      code: 'limit_exceeded',
    },
    {
      request: { ...base, audio: [{ mediaType: 'audio/mpeg', data: 'AAAA' }] },
      code: 'limit_exceeded',
    },
    {
      request: {
        ...base,
        audio: [{ mediaType: 'audio/mpeg', data: 'AAAA' }],
        videos: [{ mediaType: 'video/mp4', data: 'AAAA' }],
      },
      code: 'limit_exceeded',
    },
  ] as const

  for (const { request, code } of cases) {
    const result = await ctx.system1.decide(request)
    assert.equal(
      result.answers.q.status === 'error' && result.answers.q.error.code,
      code,
    )
  }
  assert.equal(evaluateCalls, 0)
})

test('model question limit falls back to a model with sufficient capacity', async (t) => {
  const { ctx } = await setup(t, {
    fallbackModels: [{ provider: 'backup', model: 'high-capacity' }],
  })
  ctx.system1.registerImplementation(decideOperation, 'test', decisionFixture({
    timeoutMs: () => 800,
    async describe() {
      return capabilitiesFor(['noul'], { maxQuestions: 1 })
    },
    async evaluate() {
      throw new Error('limited model must not be evaluated')
    },
  }))
  ctx.system1.registerImplementation(decideOperation, 'backup', decisionFixture({
    timeoutMs: () => 800,
    async describe() {
      return capabilitiesFor(['noul'])
    },
    async evaluate() {
      return {
        model: 'high-capacity',
        answers: {
          a: { status: 'ok', answer: { type: 'noul', probabilityTrue: 0.8 } },
          b: { status: 'ok', answer: { type: 'noul', probabilityTrue: 0.7 } },
        },
      }
    },
  }))

  const result = await ctx.system1.decide({
    state: null,
    questions: {
      a: { type: 'noul', instructions: 'First?' },
      b: { type: 'noul', instructions: 'Second?' },
    },
  })

  assert.equal(result.answers.a.status, 'ok')
  assert.equal(result.answers.b.status, 'ok')
  assert.deepEqual(result.meta.attempts?.map(({ error }) => error.code), [
    'limit_exceeded',
  ])
})

test('invalid response envelope falls back before returning per-question answers', async (t) => {
  const { ctx } = await setup(t, {
    fallbackModels: [{ provider: 'backup', model: 'backup-model' }],
  })
  ctx.system1.registerImplementation(decideOperation, 'test', decisionFixture({
    ...provider,
    async evaluate() {
      return { model: 'requested', answers: null } as never
    },
  }))
  ctx.system1.registerImplementation(decideOperation, 'backup', decisionFixture(provider))

  const result = await ctx.system1.decide({ state: null, questions })

  assert.equal(result.answers.q.status, 'ok')
  assert.equal(result.meta.executed?.provider, 'backup')
  assert.deepEqual(result.meta.attempts?.map(({ error }) => error.code), [
    'invalid_response',
  ])
})

test('caller timeout budget is available independently to each model attempt', async (t) => {
  const { ctx } = await setup(t, {
    fallbackModels: [{ provider: 'backup', model: 'backup-model' }],
  })
  const delayedProvider = (delayMs: number): DecisionTransport => ({
    ...provider,
    evaluate(_request, signal) {
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => resolve(ok), delayMs)
        signal.addEventListener(
          'abort',
          () => {
            clearTimeout(timer)
            reject(signal.reason)
          },
          { once: true },
        )
      })
    },
  })
  ctx.system1.registerImplementation(decideOperation, 'test', decisionFixture(delayedProvider(400)))
  ctx.system1.registerImplementation(decideOperation, 'backup', decisionFixture(delayedProvider(15)))

  const result = await ctx.system1.decide({
    state: null,
    questions,
    timeoutMs: 150,
  })

  assert.equal(result.answers.q.status, 'ok')
  assert.equal(result.meta.executed?.provider, 'backup')
  assert.deepEqual(result.meta.attempts?.map(({ error }) => error.code), [
    'timeout',
  ])
})

test('all failed attempts return the last error and preserve their order', async (t) => {
  const { ctx } = await setup(t, {
    fallbackModels: [{ provider: 'backup', model: 'backup-model' }],
  })
  ctx.system1.registerImplementation(decideOperation, 'test', decisionFixture({
    ...provider,
    async evaluate() {
      throw new Error('private failure')
    },
  }))
  ctx.system1.registerImplementation(decideOperation, 'backup', decisionFixture({
    ...provider,
    async evaluate() {
      return { model: 'backup-model', answers: null } as never
    },
  }))

  const result = await ctx.system1.decide({ state: null, questions })

  assert.deepEqual(result.answers.q, {
    status: 'error',
    error: {
      code: 'invalid_response',
      message: 'Provider returned an invalid response envelope.',
    },
  })
  assert.equal(result.meta.executed, undefined)
  assert.deepEqual(result.meta.attempts?.map(({ provider, error }) => ({
    provider,
    code: error.code,
  })), [
    { provider: 'test', code: 'provider_error' },
    { provider: 'backup', code: 'invalid_response' },
  ])
})

test('final provider failure retains retry and HTTP status metadata', async (t) => {
  const { ctx } = await setup(t)
  ctx.system1.registerImplementation(decideOperation, 'test', decisionFixture({
    ...provider,
    async evaluate() {
      throw new System1ProviderError({
        code: 'provider_error',
        message: 'Provider request failed.',
        retryable: true,
        httpStatus: 503,
      })
    },
  }))

  const result = await ctx.system1.decide({ state: null, questions })

  assert.deepEqual(result.answers.q, {
    status: 'error',
    error: {
      code: 'provider_error',
      message: 'Provider request failed.',
      retryable: true,
      httpStatus: 503,
    },
  })
  assert.deepEqual(result.meta.attempts, [
    {
      provider: 'test',
      model: 'requested',
      error: { code: 'provider_error', message: 'Provider request failed.' },
    },
  ])
})

test('Decision honors a cross-copy privacy refusal without trusting lookalikes or malformed detail', async (t) => {
  const { System1ProviderError: ForeignError } = (await import(new URL('../../src/contracts/error.js?provider-copy', import.meta.url).href)) as
    typeof import('../../src/contracts/error.js')
  const { ctx } = await setup(t, { fallbackModels: [{ provider: 'backup', model: 'requested' }] })
  const transport = { ...provider, async describe() {
    return capabilitiesFor(['noul'], { images: {
      formats: ['image/png'], maxCount: 1, maxBytesPerImage: 10, maxTotalBytes: 10,
    } })
  } }
  const detail = { code: 'unavailable', message: 'Provider policy refused the image.', httpStatus: 403 } as const
  let thrown: unknown = new ForeignError(detail, 'do-not-forward')
  assert.ok(!(thrown instanceof System1ProviderError))
  let forwarded = 0
  ctx.system1.registerImplementation(decideOperation, 'test', decisionFixture({ ...transport, async evaluate() { throw thrown } }))
  ctx.system1.registerImplementation(decideOperation, 'backup', decisionFixture({ ...transport, async evaluate() { forwarded++; return ok } }))
  const request = { state: null, questions, images: [{ mediaType: 'image/png', data: 'AAAA' }] } as const
  assert.deepEqual((await ctx.system1.decide(request)).answers.q, { status: 'error', error: detail })

  thrown = new ForeignError({ ...detail, message: 'private detail', httpStatus: 0 }, 'do-not-forward')
  assert.deepEqual((await ctx.system1.decide(request)).answers.q, {
    status: 'error', error: { code: 'provider_error', message: 'Provider evaluation failed.' },
  })
  assert.equal(forwarded, 0)

  thrown = Object.assign(new Error('private error'), { name: 'System1ProviderError', detail, disposition: 'do-not-forward' })
  const fallback = await ctx.system1.decide(request)
  assert.equal(fallback.meta.executed?.provider, 'backup')
  assert.deepEqual(fallback.meta.attempts?.[0]?.error, { code: 'provider_error', message: 'Provider evaluation failed.' })
  assert.equal(forwarded, 1)
})

test('provider-reported cancellation ends the chain without recording an attempt', async (t) => {
  const { ctx } = await setup(t, {
    fallbackModels: [{ provider: 'backup', model: 'backup-model' }],
  })
  let fallbackCalls = 0
  ctx.system1.registerImplementation(decideOperation, 'test', decisionFixture({
    ...provider,
    async evaluate() {
      throw new System1ProviderError({
        code: 'cancelled',
        message: 'Provider cancelled the request.',
      })
    },
  }))
  ctx.system1.registerImplementation(decideOperation, 'backup', decisionFixture({
    ...provider,
    async evaluate() {
      fallbackCalls++
      return ok
    },
  }))

  const result = await ctx.system1.decide({ state: null, questions })

  assert.equal(
    result.answers.q.status === 'error' && result.answers.q.error.code,
    'cancelled',
  )
  assert.equal(fallbackCalls, 0)
  assert.equal('attempts' in result.meta, false)
})

test('model chain deduplicates identical provider and model pairs', async (t) => {
  const { ctx } = await setup(t, {
    fallbackModels: [
      { provider: 'test', model: 'requested' },
      { provider: 'test', model: 'requested' },
      { provider: 'test', model: 'second' },
    ],
  })
  const calls: string[] = []
  ctx.system1.registerImplementation(decideOperation, 'test', decisionFixture({
    ...provider,
    async evaluate(request) {
      calls.push(request.model)
      if (request.model === 'requested') throw new Error('try next model')
      return { ...ok, model: 'second-actual' }
    },
  }))

  const result = await ctx.system1.decide({ state: null, questions })

  assert.equal(result.answers.q.status, 'ok')
  assert.deepEqual(calls, ['requested', 'second'])
  assert.equal(result.meta.executed?.model, 'second-actual')
  assert.equal(result.meta.attempts?.length, 1)
})

test('invalid configured fallback models raise System1InputError', async (t) => {
  const ctx = new Context()
  const fiber = await ctx.plugin(System1Service, {
    fallbackModels: [{ provider: ' ', model: '' }],
  })
  t.after(async () => {
    await fiber.dispose()
  })

  await assert.rejects(
    ctx.system1.decide({ state: null, questions }),
    System1InputError,
  )
})

test('changing configuration during a call does not rewrite its model chain', async (t) => {
  let options: System1Options = {
    defaultModel: { provider: 'test', model: 'requested' },
    fallbackModels: [{ provider: 'backup', model: 'backup-model' }],
  }
  const engine = new System1Engine(() => options)
  t.after(async () => engine.dispose())
  let entered!: () => void
  const started = new Promise<void>((resolve) => {
    entered = resolve
  })
  let fail!: () => void
  const failing = new Promise<never>((_resolve, reject) => {
    fail = () => reject(new Error('try the configured fallback'))
  })
  engine.registerImplementation(decideOperation, 'test', decisionFixture({
    ...provider,
    async evaluate() {
      entered()
      await failing
      return ok
    },
  }))
  engine.registerImplementation(decideOperation, 'backup', decisionFixture(provider))
  engine.registerImplementation(decideOperation, 'replacement', decisionFixture(provider))

  const pending = engine.decide({ state: null, questions })
  await started
  options = {
    ...options,
    fallbackModels: [{ provider: 'replacement', model: 'new-model' }],
  }
  fail()
  const result = await pending

  assert.equal(result.answers.q.status, 'ok')
  assert.equal(result.meta.executed?.provider, 'backup')
})

test('provider mutation cannot rewrite the validation snapshot', async (t) => {
  const { ctx } = await setup(t)
  ctx.system1.registerImplementation(decideOperation, 'test', decisionFixture({
    ...provider,
    async evaluate(request) {
      const mutable = request.questions as Record<string, unknown>
      mutable.q = { type: 'choice', instructions: '?', criteria: { a: 'A' } }
      return {
        model: 'actual',
        answers: {
          q: {
            status: 'ok',
            answer: { type: 'choice', value: 'a', probabilities: { a: 1 } },
          },
        },
      }
    },
  }))
  const result = await ctx.system1.decide({ state: 'sample', questions })
  assert.equal(
    result.answers.q.status === 'error' && result.answers.q.error.code,
    'invalid_response',
  )
  assert.equal(questions.q.type, 'noul')
})

test('caller cancellation aborts provider I/O after evaluation starts', async (t) => {
  const { ctx } = await setup(t, {
    fallbackModels: [{ provider: 'backup', model: 'backup-model' }],
  })
  let enter!: () => void
  const started = new Promise<void>((resolve) => {
    enter = resolve
  })
  let aborted = false
  let fallbackCalls = 0
  ctx.system1.registerImplementation(decideOperation, 'backup', decisionFixture({
    ...provider,
    async evaluate() {
      fallbackCalls++
      return ok
    },
  }))
  ctx.system1.registerImplementation(decideOperation, 'test', decisionFixture({
    ...provider,
    evaluate(_req, signal) {
      return new Promise((_resolve, reject) => {
        signal.addEventListener(
          'abort',
          () => {
            aborted = true
            reject(signal.reason)
          },
          { once: true },
        )
        enter()
      })
    },
  }))
  const controller = new AbortController()
  const pending = ctx.system1.decide({
    state: 'sample',
    questions,
    signal: controller.signal,
  })
  await started
  controller.abort()
  const result = await pending
  assert.equal(
    result.answers.q.status === 'error' && result.answers.q.error.code,
    'cancelled',
  )
  assert.equal(aborted, true)
  assert.equal(fallbackCalls, 0)
  assert.equal('attempts' in result.meta, false)
})

test('explicit model failure does not try configured fallback models', async (t) => {
  const { ctx } = await setup(t, {
    fallbackModels: [{ provider: 'backup', model: 'backup-model' }],
  })
  let fallbackCalls = 0
  ctx.system1.registerImplementation(decideOperation, 'test', decisionFixture({
    ...provider,
    async evaluate() {
      throw new Error('explicit model failed')
    },
  }))
  ctx.system1.registerImplementation(decideOperation, 'backup', decisionFixture({
    ...provider,
    async evaluate() {
      fallbackCalls++
      return ok
    },
  }))

  const result = await ctx.system1.decide({
    state: null,
    questions,
    model: { provider: 'test', model: 'explicit' },
  })

  assert.equal(
    result.answers.q.status === 'error' && result.answers.q.error.code,
    'provider_error',
  )
  assert.equal(fallbackCalls, 0)
  assert.deepEqual(result.meta.attempts?.map(({ provider, model }) => ({
    provider,
    model,
  })), [{ provider: 'test', model: 'explicit' }])
})

test('explicit per-call model ignores malformed unused fallback options', async (t) => {
  const { ctx } = await setup(t, {
    fallbackModels: [{ provider: '', model: '' }],
  })
  ctx.system1.registerImplementation(decideOperation, 'test', decisionFixture(provider))

  const result = await ctx.system1.decide({
    state: null,
    questions,
    model: { provider: 'test', model: 'explicit' },
  })

  assert.equal(result.answers.q.status, 'ok')
  assert.equal(result.meta.executed?.provider, 'test')
  assert.equal('attempts' in result.meta, false)
})

test('service without a default model accepts an explicit per-call model', async (t) => {
  const ctx = new Context()
  const fiber = await ctx.plugin(System1Service, {
    fallbackModels: [{ provider: 'backup', model: 'backup-model' }],
  })
  t.after(async () => {
    await fiber.dispose()
  })
  let fallbackCalls = 0
  ctx.system1.registerImplementation(decideOperation, 'backup', decisionFixture({
    ...provider,
    async evaluate() {
      fallbackCalls++
      return ok
    },
  }))
  ctx.system1.registerImplementation(decideOperation, 'test', decisionFixture(provider))
  const result = await ctx.system1.decide({
    state: 'sample',
    questions,
    model: { provider: 'test', model: 'requested' },
  })
  assert.equal(result.answers.q.status, 'ok')
  assert.deepEqual(result.meta.requested, {
    provider: 'test',
    model: 'requested',
  })
  assert.equal('attempts' in result.meta, false)
  assert.equal(fallbackCalls, 0)
  const fallbackOnly = await ctx.system1.decide({ state: 'sample', questions })
  assert.equal(fallbackOnly.answers.q.status, 'ok')
  assert.deepEqual(fallbackOnly.meta.requested, {
    provider: 'backup',
    model: 'backup-model',
  })
  assert.equal(fallbackCalls, 1)
})

test('service with no default or fallback model rejects an unconfigured call', async (t) => {
  const ctx = new Context()
  const fiber = await ctx.plugin(System1Service, {})
  t.after(async () => {
    await fiber.dispose()
  })

  await assert.rejects(
    ctx.system1.decide({ state: null, questions }),
    System1InputError,
  )
})

test('fallback config schema rejects malformed model references at load time', () => {
  assert.throws(
    () => System1Service.Config({
      fallbackModels: [{ provider: 'test', model: 3 }],
    } as never),
    TypeError,
  )
})
