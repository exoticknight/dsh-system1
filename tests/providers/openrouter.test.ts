import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { ProviderRequest } from '../../src/contracts/provider.js'
import { System1ProviderError } from '../../src/contracts/error.js'
import { createOpenRouterProvider, OPENROUTER_MODELS } from '../../src/providers/openrouter/index.js'
import { createOpenRouterProvider as createCandidate } from '../../src/providers/openrouter/adapter.js'

const model = 'perplexity/pplx-decider-v1.3:free'
const build = 'perplexity/pplx-decider-v1.3-20261112'
const ant = 'antdigital/lingdt-decision-fast-1.0:free'
const flash = 'perplexity/pplx-decider-flash-v1.3:free'
const flashBuild = 'perplexity/pplx-decider-flash-v1.3-20261112'
const standardImage = 'perplexity/pplx-decider-v1.3:free-image'
const liquid = 'liquid/d1.3-ultra'
const request: ProviderRequest = {
  requestId: 'local-fixture',
  model,
  state: { ticket: 'Charged twice' },
  questions: {
    refund: { type: 'noul', instructions: 'Refund requested?' },
    team: { type: 'choice', instructions: 'Which team?', criteria: { billing: 'Billing', technical: 'Technical' } },
    urgency: { type: 'score', instructions: 'How urgent?', criteria: ['Can wait', 'Today'] },
  },
}
const raw = {
  model: build,
  provider: 'Perplexity',
  usage: { input_tokens: 222, output_tokens: 3, cost: 0, is_byok: false },
  answers: {
    refund: { type: 'noul', noul: 0.8 },
    team: { type: 'choice', choice: 'billing', probabilities: { billing: 0.9, technical: 0.1 } },
    urgency: { type: 'score', score: 0.85, probabilities: { 0: 0.15, 1: 0.85 } },
  },
}
const signal = AbortSignal.timeout(3_000)
const withResponse = (body: unknown) => createOpenRouterProvider({
  apiKey: 'offline-fixture-key',
  fetch: async () => Response.json(body),
})

test('OpenRouter pins the zero-priced route and preserves the answered build and complete distributions', async () => {
  const provider = createOpenRouterProvider({
    apiKey: 'offline-fixture-key',
    fetch: async (input, init) => {
      assert.equal(String(input), 'https://openrouter.ai/api/alpha/decisions')
      assert.equal(init?.method, 'POST')
      assert.equal(init?.redirect, 'error')
      assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer offline-fixture-key')
      assert.deepEqual(JSON.parse(String(init?.body)), {
        model,
        provider: { only: ['perplexity'], allow_fallbacks: false, max_price: { prompt: '0', completion: '0', request: '0' } },
        state: '{"ticket":"Charged twice"}',
        questions: request.questions,
      })
      return Response.json(raw)
    },
  })
  assert.deepEqual(OPENROUTER_MODELS, [{ id: model }, { id: ant }, { id: flash }, { id: standardImage }])
  assert.deepEqual((await provider.describe(model, signal)).primitives, ['noul', 'choice', 'score'])
  assert.deepEqual(await provider.evaluate(request, signal), {
    model: build,
    usage: { inputTokens: 222, outputTokens: 3 },
    answers: {
      refund: { status: 'ok', answer: { type: 'noul', probabilityTrue: 0.8 } },
      team: { status: 'ok', answer: { type: 'choice', value: 'billing', probabilities: { billing: 0.9, technical: 0.1 } } },
      urgency: { status: 'ok', answer: { type: 'score', value: 0.85, levels: ['Can wait', 'Today'], probabilities: [0.15, 0.85] } },
    },
  })
})

test('OpenRouter separates a refused question from an incomplete distribution without discarding good siblings', async () => {
  const provider = withResponse({
    ...raw,
    answers: { refund: { type: 'refusal' }, team: raw.answers.team, urgency: { type: 'score', score: 0.85 } },
  })
  const { answers } = await provider.evaluate(request, signal)
  assert.deepEqual(answers.refund, { status: 'error', error: { code: 'provider_error', message: 'OpenRouter refused to answer this question.' } })
  assert.deepEqual(answers.team, {
    status: 'ok', answer: { type: 'choice', value: 'billing', probabilities: { billing: 0.9, technical: 0.1 } },
  })
  assert.deepEqual(answers.urgency, {
    status: 'error', error: { code: 'invalid_response', message: 'OpenRouter returned an incomplete probability distribution.' },
  })
})

test('OpenRouter rejects a different route, nonzero charges, BYOK, and requests outside the allowlist', async () => {
  const invalidRoute = (error: unknown) => error instanceof System1ProviderError &&
    error.detail.code === 'invalid_response' && error.disposition === 'stop'
  for (const reply of [
    { ...raw, model: 'perplexity/pplx-decider-v1.3' },
    { ...raw, provider: 'Unexpected' },
    { ...raw, usage: { ...raw.usage, cost: 0.001 } },
    { ...raw, usage: { ...raw.usage, is_byok: true } },
    { ...raw, usage: { input_tokens: 222, output_tokens: 3 } },
  ]) await assert.rejects(withResponse(reply).evaluate(request, signal), invalidRoute)

  const untouched = createOpenRouterProvider({ resolveApiKey: () => assert.fail('Unsupported inputs must not access a key') })
  for (const input of [
    { ...request, model: 'perplexity/pplx-decider-v1.3' },
    { ...request, model: liquid },
    { ...request, images: [{ mediaType: 'image/png' as const, data: 'eA==' }] },
    { ...request, questions: { box: { type: 'box' as const, instructions: 'Find label' } } },
  ]) await assert.rejects(untouched.evaluate(input, signal), (error: unknown) =>
    error instanceof System1ProviderError && error.detail.code === 'unsupported' && error.requestSent === false)
})

test('Ant free pins its own endpoint and verifies the build, provider and zero usage charge', async () => {
  const antReply = {
    ...raw,
    model: 'antdigital/lingdt-decision-fast-1.0-20261126:free',
    provider: 'Ant Digital',
  }
  const provider = createOpenRouterProvider({
    apiKey: 'offline-fixture-key',
    fetch: async (_input, init) => {
      const body = JSON.parse(String(init?.body))
      assert.equal(body.model, ant)
      assert.deepEqual(body.provider, {
        only: ['antdigital/fp8'], allow_fallbacks: false,
        max_price: { prompt: '0', completion: '0', request: '0' },
      })
      return Response.json(antReply)
    },
  })
  assert.equal((await provider.evaluate({ ...request, model: ant }, signal)).model, antReply.model)
  for (const reply of [
    { ...antReply, usage: { ...antReply.usage, cost: 0.01 } },
    { ...antReply, usage: { ...antReply.usage, is_byok: true } },
    { ...antReply, model: build },
    { ...antReply, provider: 'Perplexity' },
  ]) await assert.rejects(withResponse(reply).evaluate({ ...request, model: ant }, signal), {
    detail: { code: 'invalid_response', message: 'OpenRouter did not confirm the pinned Ant Digital route and zero cost without BYOK.' },
    disposition: 'stop',
  })
})

test('OpenRouter Flash pins the verified build and accepts only one verified image format per request', async () => {
  const image = { mediaType: 'image/png' as const, data: 'eA==' }
  const flashRequest = { ...request, model: flash, images: [image] }
  const flashReply = { ...raw, model: flashBuild }
  const provider = createOpenRouterProvider({
    apiKey: 'offline-fixture-key',
    fetch: async (_input, init) => {
      assert.deepEqual(JSON.parse(String(init?.body)), {
        model: flash,
        provider: {
          only: ['perplexity'], allow_fallbacks: false,
          max_price: { prompt: '0', completion: '0', request: '0' },
        },
        state: [JSON.stringify(request.state), { type: 'image_url', image_url: { url: 'data:image/png;base64,eA==' } }],
        questions: request.questions,
      })
      return Response.json(flashReply)
    },
  })
  assert.deepEqual((await provider.describe(flash, signal)).images?.formats, ['image/png', 'image/jpeg', 'image/webp'])
  const result = await provider.evaluate(flashRequest, signal)
  assert.equal(result.model, flashBuild)
  assert.deepEqual(result.answers, (await withResponse(raw).evaluate(request, signal)).answers)
  assert.equal((await withResponse(flashReply).evaluate({ ...request, model: flash }, signal)).model, flashBuild)
  for (const reply of [
    raw,
    { ...flashReply, provider: 'Ant Digital' },
    { ...flashReply, usage: { ...raw.usage, cost: 0.01 } },
    { ...flashReply, usage: { ...raw.usage, is_byok: true } },
  ]) await assert.rejects(withResponse(reply).evaluate(flashRequest, signal), {
    detail: { code: 'invalid_response', message: 'OpenRouter did not confirm the pinned Perplexity route and zero cost without BYOK.' },
    disposition: 'stop',
  })
  const untouched = createOpenRouterProvider({ resolveApiKey: () => assert.fail('Unsupported inputs must not access a key') })
  await assert.rejects(untouched.evaluate({ ...flashRequest, images: [image, image] }, signal), { requestSent: false })
})

test('OpenRouter standard image preset uses the existing free wire model without widening the text preset', async () => {
  const mediaType = 'image/webp'
  const image = { mediaType, data: 'eA==' } as const
  const provider = createOpenRouterProvider({
    apiKey: 'offline-fixture-key',
    fetch: async (_input, init) => {
      assert.deepEqual(JSON.parse(String(init?.body)), {
        model,
        provider: {
          only: ['perplexity'], allow_fallbacks: false,
          max_price: { prompt: '0', completion: '0', request: '0' },
        },
        state: [JSON.stringify(request.state), { type: 'image_url', image_url: { url: 'data:image/webp;base64,eA==' } }],
        questions: request.questions,
      })
      return Response.json(raw)
    },
  })
  const imageRequest = { ...request, images: [image], model: standardImage }
  assert.equal((await provider.describe(model, signal)).images, undefined)
  assert.deepEqual((await provider.describe(standardImage, signal)).images, (await provider.describe(flash, signal)).images)
  assert.deepEqual(await provider.evaluate(imageRequest, signal), await withResponse(raw).evaluate(request, signal))
  assert.equal((await withResponse(raw).evaluate({ ...request, model: standardImage }, signal)).model, build)
  for (const reply of [
    { ...raw, model: flashBuild },
    { ...raw, provider: 'Ant Digital' },
    { ...raw, usage: { ...raw.usage, cost: 0.01 } },
    { ...raw, usage: { ...raw.usage, is_byok: true } },
  ]) await assert.rejects(withResponse(reply).evaluate(imageRequest, signal), {
    detail: { code: 'invalid_response', message: 'OpenRouter did not confirm the pinned Perplexity route and zero cost without BYOK.' },
    disposition: 'stop',
  })
  const untouched = createOpenRouterProvider({ resolveApiKey: () => assert.fail('Unsupported inputs must not access a key') })
  for (const input of [{ ...imageRequest, model }, { ...imageRequest, images: [image, image] }])
    await assert.rejects(untouched.evaluate(input, signal), { requestSent: false })
})

test('OpenRouter paid Liquid is absent until enabled, then sends only explicit text/image calls to Liquid', async () => {
  const liquidRequest = {
    ...request,
    model: liquid,
    state: [{ type: 'image_url', image_url: { url: 'state is just text' } }],
    images: [{ mediaType: 'image/png' as const, data: 'eA==' }],
  }
  const free = createOpenRouterProvider({
    resolveApiKey: () => assert.fail('Disabled paid route resolved a credential'),
  })
  assert.equal(free.models.kind, 'fixed')
  assert.equal(free.models.models.some(({ id }) => id === liquid), false)
  await assert.rejects(free.evaluate(liquidRequest, signal), { requestSent: false })
  const paid = createCandidate({
    apiKey: 'offline-fixture-key',
    fetch: async (_input, init) => {
      const body = JSON.parse(String(init?.body))
      assert.equal(body.model, liquid)
      assert.deepEqual(body.provider, { only: ['liquid'], allow_fallbacks: false })
      assert.deepEqual(body.state, [
        JSON.stringify(liquidRequest.state),
        { type: 'image_url', image_url: { url: 'data:image/png;base64,eA==' } },
      ])
      return Response.json({
        ...raw,
        model: 'liquid/d1.3-ultra-20261130',
        provider: 'Liquid',
        usage: { ...raw.usage, cost: 0.000009324 },
      })
    },
  }, { paidLiquid: true })
  assert.equal(paid.models.kind, 'fixed')
  assert.equal(paid.models.models.some(({ id }) => id === liquid), true)
  assert.equal((await paid.evaluate(liquidRequest, signal)).model, 'liquid/d1.3-ultra-20261130')
  // Enabling Liquid does not relax checks on a free route.
  const stillFree = createCandidate({
    apiKey: 'offline-fixture-key',
    fetch: async (_input, init) => {
      const body = JSON.parse(String(init?.body))
      assert.equal(body.model, model)
      assert.deepEqual(body.provider.max_price, { prompt: '0', completion: '0', request: '0' })
      return Response.json({ ...raw, usage: { ...raw.usage, cost: 1 } })
    },
  }, { paidLiquid: true })
  await assert.rejects(stillFree.evaluate(request, signal), { disposition: 'stop' })
})
