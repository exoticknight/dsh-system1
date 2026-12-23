import assert from 'node:assert/strict'
import { test } from 'node:test'
import { decideOperation } from '../../src/index.js'
import type { ProviderRequest } from '../../src/contracts/provider.js'
import { System1ProviderError } from '../../src/contracts/error.js'
import { System1Engine } from '../../src/core/engine.js'
import { createGeminiProvider, GEMINI_MODELS } from '../../src/providers/gemini/index.js'

const model = 'gemini-decision-2'
const signal = AbortSignal.timeout(3_000)
const request = {
  requestId: 'local-fixture',
  model,
  state: { note: 'Shared data' },
  questions: {
    valid: { type: 'noul', instructions: ['Is the data valid?'], criteria: { true: { status: 'valid' } } },
    team: { type: 'choice', instructions: 'Which team?', criteria: { billing: 'Billing', general: null } },
    urgency: { type: 'score', instructions: 'How urgent?', criteria: ['Can wait', { label: 'Soon' }, 'Today'] },
  },
} as const satisfies ProviderRequest
const response = {
  answers: {
    valid: { type: 'noul', noul: 0.004, confidence: 0.996 },
    team: { type: 'choice', choice: 'billing', probabilities: { billing: 0.9, general: 0.1 }, confidence: 0.9 },
    urgency: {
      type: 'score', score: 1.4,
      legend: { 0: 'Can wait', 1: '{"label":"Soon"}', 2: 'Today' },
      probabilities: { 0: 0.1, 1: 0.4, 2: 0.5 }, confidence: 0.5,
    },
  },
  usage: { total_input_tokens: 222, total_output_tokens: 0, total_tokens: 222 },
}
const onlineFixture = (reply: Response) => createGeminiProvider({
  apiKey: 'fixture',
  fetch: async () => reply,
})

test('Gemini sends one native decision over shared text, PDF, image, audio and video', async () => {
  const provider = createGeminiProvider({
    apiKey: 'fixture',
    fetch: async (input, init) => {
      assert.equal(String(input), 'https://generativelanguage.googleapis.com/v1beta/decisions')
      assert.equal(init?.method, 'POST')
      assert.equal(init?.redirect, 'error')
      assert.equal(init?.signal, signal)
      const headers = new Headers(init?.headers)
      assert.equal(headers.get('x-goog-api-key'), 'fixture')
      assert.equal(headers.get('authorization'), null)
      assert.deepEqual(JSON.parse(String(init?.body)), {
        model,
        input: [
          { type: 'text', text: '{"note":"Shared data"}' },
          { type: 'image', mime_type: 'image/png', data: 'eA==' },
          { type: 'audio', mime_type: 'audio/mpeg', data: 'eA==' },
          { type: 'video', mime_type: 'video/webm', data: 'eA==' },
          { type: 'document', mime_type: 'application/pdf', data: 'eA==' },
        ],
        questions: {
          valid: { type: 'noul', instructions: '["Is the data valid?"]', criteria: { true_description: '{"status":"valid"}' } },
          team: { type: 'choice', instructions: 'Which team?', criteria: { billing: 'Billing', general: '' } },
          urgency: { type: 'score', instructions: 'How urgent?', criteria: ['Can wait', '{"label":"Soon"}', 'Today'] },
        },
      })
      return Response.json(response)
    },
  })
  assert.deepEqual(GEMINI_MODELS, [{ id: model }, { id: 'gemini-decision-1' }])
  assert.equal(provider.models.kind, 'fixed')
  assert.deepEqual(provider.models.models[0]?.inputs, ['text', 'image', 'audio', 'video', 'document'])
  assert.deepEqual(await provider.evaluate({
    ...request,
    images: [{ mediaType: 'image/png', data: 'eA==' }],
    audio: [{ mediaType: 'audio/mpeg', data: 'eA==' }],
    videos: [{ mediaType: 'video/webm', data: 'eA==' }],
    documents: [{ mediaType: 'application/pdf', data: 'eA==' }],
  }, signal), {
    model,
    answers: {
      valid: { status: 'ok', answer: { type: 'noul', probabilityTrue: 0.004 } },
      team: { status: 'ok', answer: { type: 'choice', value: 'billing', probabilities: { billing: 0.9, general: 0.1 }, confidence: 0.9 } },
      urgency: {
        status: 'ok',
        answer: { type: 'score', value: 1.4, levels: request.questions.urgency.criteria, probabilities: [0.1, 0.4, 0.5], confidence: 0.5 },
      },
    },
    usage: { inputTokens: 222, outputTokens: 0 },
  })
})

test('Gemini reports model limits, rejects unsupported requests before key resolution, and preserves good siblings', async () => {
  const noRequest = createGeminiProvider({ resolveApiKey: () => assert.fail('Unsupported requests must not resolve a key') })
  const caps = await noRequest.describe(model, signal)
  assert.equal(caps.maxQuestions, 1000)
  assert.equal(caps.maxScoreLevels, 255)
  assert.deepEqual(caps.context, { maxTokens: 262_144, includesQuestions: true })
  for (const input of [
    { ...request, model: 'gemini-chat' },
    { ...request, questions: { 'bad id': request.questions.valid } },
    { ...request, questions: { team: { ...request.questions.team, criteria: { only: null } } } },
  ]) await assert.rejects(noRequest.evaluate(input, signal), { requestSent: false })
  const result = await onlineFixture(Response.json({
    ...response,
    answers: {
      ...response.answers,
      team: { ...response.answers.team, probabilities: { billing: 1 } },
      urgency: { ...response.answers.urgency, score: 1.0 },
    },
  })).evaluate(request, signal)
  assert.deepEqual(Object.values(result.answers).map((answer) => (answer as {status: string}).status), ['ok', 'error', 'error'])
})

test('a saved Gemini Decision 1 route keeps its wire and executed model', async () => {
  const legacy = 'gemini-decision-1'
  let probability = 0.99
  const provider = createGeminiProvider({
    apiKey: 'fixture',
    fetch: async (_url, init) => {
      assert.equal(JSON.parse(String(init?.body)).model, legacy)
      return Response.json({ answers: { valid: { type: 'noul', noul: probability } } })
    },
  })
  const result = await provider.evaluate({ ...request, model: legacy }, signal)
  assert.equal(result.model, legacy)
  assert.deepEqual(result.answers.valid, { status: 'ok', answer: { type: 'noul', probabilityTrue: 0.99 } })
  probability = response.answers.valid.noul
  const invalid = await provider.evaluate({ ...request, model: legacy }, signal)
  assert.equal((invalid.answers.valid as { error: { code: string } }).error.code, 'invalid_response')
})

test('Gemini stops on documented policy blocks and empty answers, without exposing upstream text', async () => {
  const cases = [
    [Response.json({ error: { code: 'safety', message: 'private payload' } }, { status: 400 }), 'provider_error'],
    [Response.json({ prompt_feedback: { block_reason: 'blocklist', block_reason_message: 'private payload' } }), 'provider_error'],
    [Response.json({ answers: {} }), 'invalid_response'],
  ] as const
  for (const [reply, code] of cases) {
    await assert.rejects(onlineFixture(reply).evaluate(request, signal), (error: unknown) =>
      error instanceof System1ProviderError && error.detail.code === code &&
      error.disposition === (code === 'provider_error' ? 'do-not-forward' : 'stop') &&
      !error.message.includes('private payload'))
  }
})

test('a Gemini policy block cannot send the same PDF to a configured fallback', async () => {
  const engine = new System1Engine({
    defaultModel: { provider: 'gemini', model },
    fallbackModels: [{ provider: 'backup', model }],
  })
  engine.operations.registry.registerImplementation(decideOperation, 'gemini', onlineFixture(Response.json({
    prompt_feedback: { block_reason: 'blocklist' },
  })))
  let backupCalls = 0
  engine.operations.registry.registerImplementation(decideOperation, 'backup', createGeminiProvider({
    apiKey: 'fixture',
    fetch: async () => { backupCalls++; return Response.json(response) },
  }))
  try {
    const result = await engine.decide({
      state: 'Review this fixture',
      questions: request.questions,
      documents: [{ mediaType: 'application/pdf', data: 'JVBERi0xLjQK' }],
    })
    assert.equal(result.answers.valid.status, 'error')
    assert.match(result.meta.attempts?.[0]?.error.message ?? '', /blocked the shared input/)
    assert.equal(backupCalls, 0)
  } finally {
    engine.dispose()
  }
})
