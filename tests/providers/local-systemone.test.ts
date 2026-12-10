import assert from 'node:assert/strict'
import { test } from 'node:test'
import System1Service, { decideOperation } from '../../src/index.js'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { Context } from '@deepseek-ai/cordis'
import { System1ProviderError } from '../../src/contracts/error.js'
import { validateAnswer } from '../../src/core/validation.js'
import * as local from '../../src/providers/local-systemone/index.js'
import { createLocalSystemOneProvider } from '../../src/providers/local-systemone/adapter.js'

const questions = {
  urgent: { type: 'noul', instructions: 'Is it urgent?' },
  queue: { type: 'choice', instructions: 'Which queue?', criteria: { billing: null, support: 'Support' } },
  severity: { type: 'score', instructions: 'How severe?', criteria: ['low', 'high'] },
} as const
const signals = () => new AbortController().signal
const answers = {
  urgent: { type: 'noul', noul: 0.8 },
  queue: { type: 'choice', choice: 'support', probabilities: { billing: 0.2, support: 0.8 } },
  severity: { type: 'score', score: 0.75, legend: { 0: 'low', 1: 'high' }, probabilities: { 0: 0.25, 1: 0.75 } },
}
const fixture = (model: string) => Response.json({ model, answers, usage: { input_tokens: 84 } })

test('slow local runtimes have a separate default invocation budget', () => {
  for (const model of ['tev1:0.8b', 'vlx-decide-1.0-2b'] as const)
    assert.equal(local.createLocalSystemOneProvider({ model }).timeoutMs(), 180_000)
})

test('Hindsight keeps structured state and serializes JSON scalar state for the text-only endpoint', async () => {
  const model = 'hs-decide-1-flash'
  const sent: unknown[] = []
  const provider = local.createLocalSystemOneProvider({
    model,
    fetch: async (url, init) => {
      assert.equal(url, 'http://127.0.0.1:18897/v1/systemone')
      sent.push(JSON.parse(String(init?.body)))
      return fixture(model)
    },
  })
  for (const state of [{ request: 'Refund' }, ['Refund'], false, null] as const)
    await provider.evaluate({ model, requestId: 'fixture', state, questions }, signals())
  const states = [{ request: 'Refund' }, ['Refund'], 'false', 'null']
  assert.deepEqual(sent, states.map((state) => ({ model, state, questions })))
  await assert.rejects(provider.evaluate({
    model, requestId: 'fixture', state: 'Evidence', questions,
    images: [{ mediaType: 'image/png', data: 'AQID' }],
  }, signals()), (error: unknown) => error instanceof System1ProviderError && error.requestSent === false)
  assert.equal(sent.length, states.length)
})

test('llama.cpp Liquid scores translate a verified median bucket to the expected level', async () => {
  const severity = { ...questions.severity, criteria: ['low', 'medium', 'high'] }
  const request = { model: 'd1-omni-2b-gguf', state: 'Charged twice.',
    questions: { severity }, requestId: 'fixture' }
  for (const suppliedScore of [1, 0]) {
    const provider = createLocalSystemOneProvider({
      model: 'd1-omni-2b-gguf',
      fetch: async () => Response.json({
        answers: {
          severity: { type: 'score', score: suppliedScore, legend: { 0: 'low', 1: 'medium', 2: 'high' },
            probabilities: { 0: 0.4, 1: 0.35, 2: 0.25 } },
        },
      }),
    })
    const result = await provider.evaluate(request, signals())
    const answer = validateAnswer(severity, result.answers.severity)
    if (suppliedScore === 1) {
      assert.ok(answer.status === 'ok' && answer.answer.type === 'score')
      assert.equal(answer.answer.value, 0.85)
    } else assert.equal(answer.status, 'error')
  }
})

test('Ollama uses its fixed installed tag and reports all three decisions without a key', async () => {
  const signal = signals()
  const state = { request: 'I was charged twice.' }
  const provider = createLocalSystemOneProvider({
    model: 'tev1:0.8b',
    fetch: async (url, init) => {
      assert.equal(url, 'http://127.0.0.1:11434/v1/systemone')
      assert.equal(init?.signal, signal)
      assert.equal(init?.redirect, 'error')
      assert.equal(new Headers(init?.headers).get('Authorization'), null)
      assert.deepEqual(JSON.parse(String(init?.body)), { model: 'tev1:0.8b', state, questions })
      return fixture('tev1:0.8b')
    },
  })
  const result = await provider.execute({ state, questions }, { model: 'tev1:0.8b', requestId: 'fixture', signal })
  assert.equal(result.model, 'tev1:0.8b')
  assert.deepEqual(result.result.usage, { inputTokens: 84 })
  assert.deepEqual(result.result.answers.urgent, { status: 'ok', answer: { type: 'noul', probabilityTrue: 0.8 } })
  assert.deepEqual(result.result.answers.queue, { status: 'ok', answer: { type: 'choice', value: 'support', probabilities: { billing: 0.2, support: 0.8 } } })
  assert.deepEqual(result.result.answers.severity, { status: 'ok', answer: { type: 'score', value: 0.75, levels: ['low', 'high'], probabilities: [0.25, 0.75] } })
})

test('Ollama image presets send ordered base64 strings, while text presets reject images', async () => {
  const images = [
    { mediaType: 'image/png', data: 'AQID' },
    { mediaType: 'image/jpeg', data: 'BAUG' },
  ] as const
  const state = { request: 'Review the attachments.' }
  const model = 'd3:2b-q8_0'
  let calls = 0
  const fetch: typeof globalThis.fetch = async (url, init) => {
    calls++
    assert.equal(url, 'http://127.0.0.1:11434/v1/systemone')
    assert.deepEqual(JSON.parse(String(init?.body)), { model, state, questions, images: ['AQID', 'BAUG'] })
    return fixture(model)
  }
  const request = { state, questions, images, requestId: 'fixture' }
  await local.createLocalSystemOneProvider({ model, fetch }).evaluate({ ...request, model }, signals())
  await assert.rejects(createLocalSystemOneProvider({ fetch }).evaluate({ ...request, model: 'tev1:0.8b' }, signals()),
    (error: unknown) => error instanceof System1ProviderError && error.requestSent === false)
  assert.equal(calls, 1)
})

test('llama.cpp sends Clef-Omni and Liquid attachments in files', async () => {
  const image = { mediaType: 'image/png', data: 'AQID' } as const
  const audio = { mediaType: 'audio/wav', data: 'BAUG' } as const
  const videos = [{ mediaType: 'video/mp4', data: 'BwgJ' }] as const
  const sent: unknown[] = []
  const options = {
    fetch: async (url: Parameters<typeof fetch>[0], init?: RequestInit) => {
      assert.equal(url, 'http://127.0.0.1:8080/v1/systemone')
      sent.push(JSON.parse(String(init?.body)))
      return fixture('installed.gguf')
    },
  }
  const request = { state: 'Evidence', questions, images: [image], audio: [audio], requestId: 'fixture' }
  const clef = local.createLocalSystemOneProvider({ ...options, model: 'clef-omni-gguf' })
  await clef.evaluate({ ...request, model: 'clef-omni-gguf', videos }, signals())
  const liquid = createLocalSystemOneProvider({ ...options, model: 'd1-omni-2b-gguf', upstreamModel: 'my-omni' })
  const result = await liquid.evaluate({ ...request, model: 'd1-omni-2b-gguf', videos }, signals())
  assert.equal(result.model, 'installed.gguf')
  const files = ['data:image/png;base64,AQID', 'data:audio/wav;base64,BAUG', 'data:video/mp4;base64,BwgJ']
  assert.deepEqual(sent, [
    { state: 'Evidence', questions, files },
    { model: 'my-omni', state: 'Evidence', questions, files },
  ])
})

test('OmAI sends image and video data URLs in separate fields and retains the actual model', async () => {
  const request = {
    model: 'vlx-decide-1.0-27b', requestId: 'fixture', state: { ticket: 3 }, questions,
    images: [{ mediaType: 'image/png', data: 'AQID' }],
    videos: [{ mediaType: 'video/mp4', data: 'BAUG' }],
  } as const
  let servedModel = 'VLX-Decide-1.0-27B'
  const fetch: typeof globalThis.fetch = async (_url, init) => {
    assert.deepEqual(JSON.parse(String(init?.body)), {
      state: request.state, questions,
      images: ['data:image/png;base64,AQID'], videos: ['data:video/mp4;base64,BAUG'],
    })
    return fixture(servedModel)
  }
  const provider = local.createLocalSystemOneProvider({ model: request.model, fetch })
  const result = await provider.evaluate(request, signals())
  assert.equal(result.model, 'VLX-Decide-1.0-27B')
  assert.equal(decideOperation.checkCapabilities(request, await provider.describe(request.model, signals())), undefined)
  servedModel = 'VLX-Decide-1.0-2B'
  await assert.rejects(provider.evaluate(request, signals()),
    (error: unknown) => error instanceof System1ProviderError && error.detail.code === 'invalid_response')
  servedModel = 'omai-27b-inference'
  const alias = local.createLocalSystemOneProvider({ model: request.model, upstreamModel: servedModel, fetch })
  assert.equal((await alias.evaluate(request, signals())).model, servedModel)
})



test('LemonDecider uses its native image wire and checks the served checkpoint', async () => {
  const model = 'LemonDecider-4B-v3.2'
  const state = { ticket: 3 }
  const images = [{ mediaType: 'image/webp', data: 'AQID' }] as const
  let servedModel = model
  let sent = 0
  const fetch: typeof globalThis.fetch = async (url, init) => {
    sent++
    assert.equal(url, 'http://127.0.0.1:18174/v1/systemone')
    assert.deepEqual(JSON.parse(String(init?.body)), {
      model, state, questions, images: ['data:image/webp;base64,AQID'],
    })
    return fixture(servedModel)
  }
  const provider = local.createLocalSystemOneProvider({ model, fetch })
  const request = { model, state, questions, images, requestId: 'fixture' }
  assert.equal((await provider.evaluate(request, signals())).model, model)
  servedModel = 'lemonjev-4b-decision-20261202-v1'
  await assert.rejects(provider.evaluate(request, signals()),
    (error: unknown) => error instanceof System1ProviderError && error.detail.code === 'invalid_response')
  await assert.rejects(local.createLocalSystemOneProvider({ model, fetch, upstreamModel: servedModel })
    .evaluate(request, signals()),
    (error: unknown) => error instanceof System1ProviderError && error.requestSent === false)
  assert.equal(sent, 2)
})

test('local presets do not send to cloud aliases or an unapproved external host', async () => {
  let calls = 0
  const fetchFn: typeof fetch = async () => { calls++; return fixture('local') }
  const request = { model: 'tev1:0.8b', state: 'private', questions, requestId: 'fixture' }
  await assert.rejects(createLocalSystemOneProvider({ fetch: fetchFn, upstreamModel: 'tev1:cloud' }).evaluate(request, signals()),
    (error: unknown) => error instanceof System1ProviderError && error.requestSent === false)
  await assert.rejects(createLocalSystemOneProvider({ fetch: fetchFn, baseURL: 'https://external.example' }).evaluate(request, signals()),
    (error: unknown) => error instanceof System1ProviderError && error.requestSent === false)
  assert.equal(calls, 0)
})

test('a custom server requires a route and an upstream model; remote use is explicitly HTTPS', async () => {
  const request = { model: 'compatible', state: 'example', questions, requestId: 'fixture' }
  const baseURL = 'https://self-hosted.example:8443/proxy/'
  await assert.rejects(createLocalSystemOneProvider({ model: 'compatible', baseURL, allowRemote: true }).evaluate(request, signals()),
    (error: unknown) => error instanceof System1ProviderError && error.requestSent === false)
  const provider = createLocalSystemOneProvider({
    model: 'compatible', baseURL, allowRemote: true, upstreamModel: 'configured-decision',
    apiKey: 'local-fixture-key',
    fetch: async (url, init) => {
      assert.equal(url, 'https://self-hosted.example:8443/proxy/v1/systemone')
      assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer local-fixture-key')
      assert.equal(JSON.parse(String(init?.body)).model, 'configured-decision')
      return fixture('actual-checkpoint')
    },
  })
  assert.equal((await provider.evaluate(request, signals())).model, 'actual-checkpoint')
})

test('Cordis registers independent self-hosted instances for different presets', async (t) => {
  const ctx = new Context()
  const service = await ctx.plugin(System1Service, {})
  t.after(async () => { await service.dispose() })
  const server = createServer(async (req, res) => {
    const buffers = []
    for await (const buffer of req) buffers.push(buffer)
    const body = JSON.parse(Buffer.concat(buffers).toString())
    assert.equal(req.url, '/v1/systemone')
    assert.equal(req.headers.authorization, undefined)
    res.setHeader('content-type', 'application/json')
    res.end(JSON.stringify({ model: body.model ?? 'VLX-Decide-1.0-2B', answers }))
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => { server.closeAllConnections(); server.close() })
  const address = server.address()
  assert.ok(address && typeof address !== 'string')
  const baseURL = `http://127.0.0.1:${address.port}`
  for (const [id, model, actualModel] of [
    ['local-text', 'laya:322m-multilingual-bf16', 'laya:322m-multilingual-bf16'],
    ['local-tev', 'tev1:0.8b', 'tev1:0.8b'],
  ] as const) {
    const fiber = await ctx.plugin(local, { id, model, baseURL })
    t.after(async () => { await fiber.dispose() })
    const result = await ctx.system1.decide({ model: { provider: id, model }, state: 'fixture', questions })
    assert.deepEqual(result.meta.executed, { provider: id, model: actualModel })
    assert.equal(result.answers.severity.status, 'ok')
  }
})
