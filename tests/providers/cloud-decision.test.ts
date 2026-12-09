import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { DecideImplementation, DecideRequest, Questions } from '../../src/contracts/index.js'
import { System1Engine } from '../../src/core/engine.js'
import { decideOperation } from '../../src/index.js'
import { createBasetenProvider } from '../../src/providers/baseten/adapter.js'
import { createHeyGenProvider } from '../../src/providers/heygen/adapter.js'
import { createMicrosoftProvider } from '../../src/providers/microsoft/adapter.js'
import { createOpenAIProvider } from '../../src/providers/openai/adapter.js'
import { createVolcengineProvider } from '../../src/providers/volcengine/adapter.js'

const apiKey = 'fixture-only'
const state = { ticket: 'Please refund the duplicate charge.' }
const questions = {
  binary: { type: 'noul', instructions: 'Refund requested?', criteria: { true: 'Wants money back' } },
  route: { type: 'choice', instructions: 'Which team?', criteria: { billing: 'Charges', support: null } },
  impact: { type: 'score', instructions: 'How severe?', criteria: [{ level: 'low' }, 'high'] },
} as const satisfies Questions
const image = { mediaType: 'image/png', data: 'AAAA' } as const
const audio = { mediaType: 'audio/mpeg', data: 'AAAA' } as const
const video = { mediaType: 'video/mp4', data: 'AAAA' } as const
const dataURL = 'data:image/png;base64,AAAA'

const answers = {
  binary: { type: 'noul', noul: 0.92 },
  route: { type: 'choice', choice: 'billing', probabilities: { billing: 1, support: 0 }, confidence: 0.99 },
  impact: { type: 'score', score: 0.8, probabilities: { '0': 0.2, '1': 0.8 }, confidence: 0.6 },
}
const usage = { input_tokens: 42, output_tokens: 0 }

function engine(provider: string, implementation: DecideImplementation) {
  const result = new System1Engine({})
  result.registerImplementation(decideOperation, provider, implementation)
  return result
}

function mock(inspect: (url: string, headers: Headers, body: Record<string, unknown>) => unknown): typeof fetch {
  return async (input, init) => {
    assert.equal(init?.method, 'POST')
    assert.equal(init.redirect, 'error')
    assert.ok(init.signal instanceof AbortSignal)
    return Response.json(inspect(String(input), new Headers(init.headers), JSON.parse(String(init.body)) as Record<string, unknown>))
  }
}

test('cloud System One providers send their native routes and media and preserve the complete decision', async () => {
  const cases: readonly {
    provider: string
    model: string
    reportedModel?: string
    url: string
    auth: Record<string, string>
    request?: Partial<DecideRequest>
    expectedState: unknown
    expectedAssets?: unknown
    fetchModel: string
    create(fetch: typeof globalThis.fetch): DecideImplementation
  }[] = [
    {
      provider: 'volcengine',
      model: 'doubao-seed-2-1-lite-260915',
      url: 'https://ark.cn-beijing.volces.com/api/v1/systemone',
      auth: { authorization: `Bearer ${apiKey}`, 'ark-beta-systemone-api': 'true' },
      request: { audio: [audio], videos: [video] },
      expectedState: [
        { type: 'text', text: state },
        { type: 'image', image_url: dataURL },
        { type: 'audio', audio_url: 'data:audio/mpeg;base64,AAAA' },
        { type: 'video', video_url: 'data:video/mp4;base64,AAAA' },
      ],
      fetchModel: 'doubao-seed-2-1-lite-260915',
      create: (fetch) => createVolcengineProvider({ apiKey, fetch }),
    },
    {
      provider: 'microsoft',
      model: 'Microsoft-Decision-1.1',
      reportedModel: 'microsoft-decision-1.1',
      url: 'https://my-foundry.services.ai.azure.com/providers/microsoft/v1/systemone',
      auth: { 'api-key': apiKey },
      expectedState: JSON.stringify(state) + '\nimage:attachment-1.png',
      expectedAssets: { 'attachment-1.png': { type: 'image', format: 'png', data_base64: 'AAAA' } },
      fetchModel: 'fixture-deployment',
      create: (fetch) => createMicrosoftProvider({
        apiKey, fetch, baseURL: 'https://my-foundry.services.ai.azure.com/', deployment: 'fixture-deployment',
      }),
    },
    ...(['bison', 'groundhog'] as const).map((name) => ({
      provider: 'baseten',
      model: `${name}-1`,
      url: 'https://inference.baseten.co/v1/systemone',
      auth: { authorization: `Api-Key ${apiKey}` },
      expectedState: { messages: [{ role: 'user', content: [
        { type: 'text', text: JSON.stringify(state) },
        { type: 'image_url', image_url: { url: dataURL } },
      ] }] },
      fetchModel: `decision-models/baseten-${name}-latest`,
      create: (fetch: typeof globalThis.fetch) => createBasetenProvider({ apiKey, fetch }),
    })),
    ...(['heygen-decision-1', 'heygen-decision-1-turbo'] as const).map((model) => ({
      provider: 'heygen',
      model,
      url: 'https://api.heygen.com/v3/models/decisions',
      auth: { 'x-api-key': apiKey },
      request: { audio: [audio], videos: [video] },
      expectedState: state,
      expectedAssets: {
        images: { 'image-1': { type: 'base64', media_type: image.mediaType, data: 'AAAA' } },
        audios: { 'audio-1': { type: 'base64', media_type: audio.mediaType, data: 'AAAA' } },
        videos: { 'video-1': { type: 'base64', media_type: video.mediaType, data: 'AAAA' } },
      },
      fetchModel: model,
      create: (fetch: typeof globalThis.fetch) => createHeyGenProvider({ apiKey, fetch }),
    })),
  ]
  for (const candidate of cases) {
    let requests = 0
    const fetch = mock((url, headers, body) => {
      requests++
      assert.equal(url, candidate.url)
      for (const [header, value] of Object.entries(candidate.auth)) assert.equal(headers.get(header), value)
      if (!candidate.auth.authorization) assert.equal(headers.get('Authorization'), null)
      assert.deepEqual(body, {
        model: candidate.fetchModel,
        state: candidate.expectedState,
        questions,
        ...(candidate.expectedAssets ? { assets: candidate.expectedAssets } : {}),
      })
      const data = {
        model: candidate.reportedModel ?? candidate.fetchModel,
        usage,
        answers: {
          ...answers,
          impact: {
            ...answers.impact,
            legend: { '0': candidate.provider === 'heygen' ? '{ "level": "low" }' : { level: 'low' }, '1': 'high' },
          },
        },
      }
      return candidate.provider === 'heygen' ? { data } : data
    })
    const instance = engine(candidate.provider, candidate.create(fetch))
    try {
      const result = await instance.decide({
        state, questions, images: [image], model: { provider: candidate.provider, model: candidate.model },
        ...candidate.request,
      })
      assert.equal(requests, 1)
      assert.equal(result.meta.executed?.model, candidate.reportedModel ?? candidate.fetchModel)
      assert.deepEqual(result.meta.usage, { inputTokens: 42, outputTokens: 0 })
      assert.deepEqual(result.answers, {
        binary: { status: 'ok', answer: { type: 'noul', probabilityTrue: 0.92 } },
        route: { status: 'ok', answer: { type: 'choice', value: 'billing', probabilities: { billing: 1, support: 0 }, confidence: 0.99 } },
        impact: { status: 'ok', answer: { type: 'score', value: 0.8, levels: questions.impact.criteria, probabilities: [0.2, 0.8], confidence: 0.6 } },
      }, candidate.model)
    } finally {
      instance.dispose()
    }
  }
})

test('OpenAI Decisions uses predicate/choice/score wire shapes, labels buckets by index, and reports refusals per question', async () => {
  const fetch = mock((url, headers, body) => {
    assert.equal(url, 'https://api.openai.com/v1/decisions')
    assert.equal(headers.get('Authorization'), `Bearer ${apiKey}`)
    assert.deepEqual(body, {
      model: 'gpt-6-luna',
      input: [{ role: 'user', content: [{ type: 'input_text', text: JSON.stringify(state) }, { type: 'input_image', image_url: dataURL }] }],
      questions: [
        { type: 'predicate', name: 'binary', instructions: 'Refund requested?\nTrue criterion: Wants money back' },
        { type: 'choice', name: 'route', instructions: 'Which team?', choices: [
          { value: 'billing', description: 'Charges' }, { value: 'support' },
        ] },
        { type: 'score', name: 'impact', instructions: 'How severe?', levels: [
          { label: '0', description: '{"level":"low"}' }, { label: '1', description: 'high' },
        ] },
        { type: 'predicate', name: 'refused', instructions: 'Another question?' },
      ],
    })
    return {
      model: 'gpt-6-luna',
      usage,
      answers: [
        { type: 'predicate', name: 'binary', probability: 0.92 },
        { type: 'choice', name: 'route', choice: 'billing', probabilities: [
          { value: 'support', probability: 0 }, { value: 'billing', probability: 1 },
        ], confidence: 0.99 },
        { type: 'score', name: 'impact', score: 0.8, probabilities: [
          { value: 1, label: '1', probability: 0.8 }, { value: 0, label: '0', probability: 0.2 },
        ], confidence: 0.6 },
        { type: 'refusal', name: 'refused' },
        { type: 'predicate', name: 'unexpected', probability: 1 },
      ],
    }
  })
  const instance = engine('openai', createOpenAIProvider({ apiKey, fetch }))
  try {
    const result = await instance.decide({
      state, images: [image], model: { provider: 'openai', model: 'gpt-6-luna' },
      questions: { ...questions, refused: { type: 'noul', instructions: 'Another question?' } },
    })
    assert.deepEqual(result.answers, {
      binary: { status: 'ok', answer: { type: 'noul', probabilityTrue: 0.92 } },
      route: { status: 'ok', answer: { type: 'choice', value: 'billing', probabilities: { billing: 1, support: 0 }, confidence: 0.99 } },
      impact: { status: 'ok', answer: { type: 'score', value: 0.8, levels: questions.impact.criteria, probabilities: [0.2, 0.8], confidence: 0.6 } },
      refused: { status: 'error', error: { code: 'provider_error', message: 'OpenAI Decisions declined this question.' } },
    })
    assert.deepEqual(result.meta.usage, { inputTokens: 42, outputTokens: 0 })
    assert.deepEqual(result.meta.warnings, ['unexpected_answer_ids'])
  } finally {
    instance.dispose()
  }
})

test('OpenAI Decisions rejects an incomplete choice distribution and duplicate score buckets', async () => {
  const fetch = mock(() => ({
    model: 'gpt-6-luna',
    usage,
    answers: [
      { type: 'choice', name: 'route', choice: 'billing', probabilities: [{ value: 'billing', probability: 1 }], confidence: 1 },
      { type: 'score', name: 'impact', score: 0, probabilities: [
        { value: 0, label: '0', probability: 0.2 }, { value: 0, label: '0', probability: 0.8 },
      ], confidence: 1 },
    ],
  }))
  const instance = engine('openai', createOpenAIProvider({ apiKey, fetch }))
  try {
    const result = await instance.decide({ state, questions, model: { provider: 'openai', model: 'gpt-6-luna' } })
    for (const answer of Object.values(result.answers))
      assert.equal(answer.status === 'error' && answer.error.code, 'invalid_response')
  } finally {
    instance.dispose()
  }
})

test('missing Microsoft configuration and invalid HeyGen option totals fail before sending data', async () => {
  let requests = 0
  const fetch: typeof globalThis.fetch = async () => { requests++; return Response.json({}) }
  const microsoft = engine('microsoft', createMicrosoftProvider({ apiKey, fetch, baseURL: 'http://my-foundry' }))
  const heygen = engine('heygen', createHeyGenProvider({ apiKey, fetch }))
  try {
    const invalid = await microsoft.decide({
      state, questions, model: { provider: 'microsoft', model: 'Microsoft-Decision-1.1' },
    })
    assert.equal(invalid.answers.binary.status === 'error' && invalid.answers.binary.error.code, 'unavailable')
    const criteria = Object.fromEntries(Array.from({ length: 255 }, (_, i) => [`option-${i}`, null]))
    const overLimit = await heygen.decide({
      state, model: { provider: 'heygen', model: 'heygen-decision-1' },
      questions: Object.fromEntries(Array.from({ length: 17 }, (_, i) => [`question-${i}`, {
        type: 'choice', instructions: 'Choose an option.', criteria,
      } as const])),
    })
    const answer = overLimit.answers['question-0']
    assert.equal(answer?.status === 'error' && answer.error.code, 'limit_exceeded')
    assert.equal(requests, 0)
  } finally {
    microsoft.dispose()
    heygen.dispose()
  }
})
