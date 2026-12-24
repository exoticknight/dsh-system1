import { decideOperation } from '../../src/index.js'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { ProviderRequest } from '../../src/contracts/index.js'
import { System1ProviderError } from '../../src/contracts/error.js'
import { System1Engine } from '../../src/core/engine.js'
import { createLiquidProvider } from '../../src/providers/liquid/adapter.js'
import { createLiquidLocateProvider } from '../../src/providers/liquid/locate.js'
import { createTypesafeProvider } from '../../src/providers/typesafe/index.js'

const request = {
  model: 'd1.3',
  requestId: 'fixture',
  state: { description: 'Check the attached recording and photo.' },
  questions: { q: { type: 'noul', instructions: 'Is the greeting in English?' } },
  images: [{ mediaType: 'image/png', data: 'YQ==' }],
  audio: [{ mediaType: 'audio/wav', data: 'Yg==' }],
} as const satisfies ProviderRequest

test('Liquid sends the chosen model and media with the existing typed decision contract', async () => {
  const engine = new System1Engine({ defaultModel: { provider: 'liquid', model: request.model } })
  engine.registerImplementation(decideOperation, 'liquid', createLiquidProvider({
    apiKey: 'fixture-only',
    fetch: async (url, init) => {
      assert.equal(String(url), 'https://api.liquid.ai/decisions/v1/systemone')
      assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer fixture-only')
      assert.equal(init?.redirect, 'error')
      assert.deepEqual(JSON.parse(String(init?.body)), {
        model: request.model,
        state: request.state,
        questions: request.questions,
        images: [{ content_type: 'image/png', base64: 'YQ==' }],
        audio: [{ content_type: 'audio/wav', base64: 'Yg==' }],
      })
      return Response.json({ model: request.model, answers: { q: { type: 'noul', noul: 0.91 } } })
    },
  }))
  const result = await engine.decide({
    state: request.state, questions: request.questions, images: request.images, audio: request.audio,
  })
  assert.equal(result.meta.executed?.model, request.model)
  assert.deepEqual(result.answers.q, { status: 'ok', answer: { type: 'noul', probabilityTrue: 0.91 } })
})

test('Liquid rejects an oversized encoded body before fetching', async () => {
  let calls = 0
  const provider = createLiquidProvider({ apiKey: 'fixture-only', fetch: async () => {
    calls += 1
    return Response.json({})
  } })
  await assert.rejects(
    provider.evaluate({
      ...request,
      images: [{ mediaType: 'image/png', data: 'AAAA'.repeat(1_125_000) }],
    }, AbortSignal.timeout(1_000)),
    (error: unknown) => error instanceof System1ProviderError && error.detail.code === 'limit_exceeded',
  )
  assert.equal(calls, 0)
})

test('Liquid d1.3 variants support Decision media and appear in the separate Locate catalog', () => {
  const decision = createLiquidProvider()
  const locate = createLiquidLocateProvider()
  assert.equal(decision.models.kind, 'fixed')
  assert.equal(locate.models.kind, 'fixed')
  for (const model of ['d1.3', 'd1.3-ultra'])
    assert.deepEqual(decision.models.models.find(({ id }) => id === model)?.inputs, ['text', 'image', 'audio'])
  assert.deepEqual(locate.models.models.map(({ id }) => id), ['d1.2', 'd1.2-ultra', 'd1.3', 'd1.3-ultra'])
})

test('Liquid multi-choice can pick none or several without turning independent probabilities into a distribution', async () => {
  const primary = { provider: 'typesafe', model: 'jev-1.16.0' }
  const fallback = { provider: 'liquid', model: 'd1.3' }
  const engine = new System1Engine({ defaultModel: primary, fallbackModels: [fallback] })
  engine.registerImplementation(decideOperation, 'typesafe', createTypesafeProvider({
    apiKey: '',
    resolveApiKey: () => assert.fail('An unsupported model must not receive this request'),
  }))
  const questions = {
    multi: { type: 'multi_choice', instructions: 'Choose all that apply.', criteria: { a: 'A', b: 'B' } },
    one: { type: 'choice', instructions: 'Pick the main topic.', criteria: { a: 'A', b: 'B' } },
  } as const
  let fixture = { choices: ['a', 'b'], probabilities: { a: 0.81, b: 0.93 } }
  engine.registerImplementation(decideOperation, 'liquid', createLiquidProvider({
    apiKey: 'fixture-only',
    fetch: async (_url, init) => {
      const body = JSON.parse(String(init?.body))
      assert.deepEqual(body.questions, {
        multi: { ...questions.multi, type: 'choice', multiple: true },
        one: questions.one,
      })
      return Response.json({
        model: 'd1.3',
        answers: { multi: { type: 'choice', ...fixture }, one: { type: 'choice', choice: 'a', probabilities: { a: 0.9, b: 0.1 } } },
      })
    },
  }))
  try {
    for (const expected of [
      fixture,
      { choices: [], probabilities: { a: 0.2, b: 0.3 } },
      { choices: ['b'], probabilities: { a: 0.49, b: 0.5 } },
    ]) {
      fixture = expected
      const result = await engine.decide({ state: 'Fixture text', questions })
      assert.deepEqual(result.meta.executed, fallback)
      assert.equal(result.meta.attempts?.[0]?.error.code, 'unsupported')
      assert.deepEqual(result.answers.multi, { status: 'ok', answer: {
        type: 'multi_choice', values: expected.choices, probabilities: expected.probabilities,
      } })
      if (result.answers.multi.status === 'ok') {
        const narrowed: readonly ('a' | 'b')[] = result.answers.multi.answer.values
        assert.deepEqual(narrowed, expected.choices)
      }
    }
    for (const invalid of [
      { choices: ['b', 'b'], probabilities: { a: 0.49, b: 0.5 } },
      { choices: ['b', 'outside'], probabilities: { a: 0.49, b: 0.5 } },
      { choices: ['b'], probabilities: { a: 0.9, b: 0.1 } },
    ]) {
      fixture = invalid
      const result = await engine.decide({ state: 'Fixture text', questions })
      assert.equal(result.answers.multi.status === 'error' && result.answers.multi.error.code, 'invalid_response')
      assert.equal(result.answers.one.status, 'ok')
    }
  } finally {
    engine.dispose()
  }
})
