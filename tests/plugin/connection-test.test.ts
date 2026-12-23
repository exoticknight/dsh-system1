import assert from 'node:assert/strict'
import { test } from 'node:test'
import { System1Engine } from '../../src/core/engine.js'
import { decideOperation } from '../../src/contracts/decide.js'
import { createLiquidProvider } from '../../src/providers/liquid/adapter.js'
import { LIQUID_BASE_URL } from '../../src/providers/liquid/models.js'
import { createTypesafeProvider } from '../../src/providers/typesafe/adapter.js'

test('connection probe returns upstream cost only for the official Liquid endpoint, without widening Decision usage', async () => {
  let baseURL = LIQUID_BASE_URL
  const calls: string[] = []
  const provider = createLiquidProvider({
    apiKey: 'fixture-only',
    resolveBaseURL: () => baseURL,
    fetch: async (input) => {
      calls.push(String(input))
      return Response.json({
        model: 'd1.3-fixture',
        answers: {
          noul: { type: 'noul', noul: 0.9 },
          choice: { type: 'choice', choice: 'red', probabilities: { red: 0.9, blue: 0.1 } },
        },
        usage: { cost: 0.0000123, input_tokens: 12 },
      })
    },
  })
  const model = { provider: 'liquid', model: 'd1.3' }
  const engine = new System1Engine({
    defaultModel: { provider: 'missing', model: 'wrong' },
    fallbackModels: [{ provider: 'sentinel', model: 'different' }],
  })
  engine.registerImplementation(decideOperation, 'liquid', provider)
  engine.registerImplementation(decideOperation, 'sentinel', {
    ...provider, execute: () => { assert.fail('a connection test cannot follow a fallback route') },
  })
  const signal = new AbortController().signal
  const first = await engine.probeConnection(model, 'present', signal)
  assert.equal(first.status, 'partial')
  assert.equal(first.reportedModel, 'd1.3-fixture')
  assert.equal(first.costUsd, 0.0000123)
  assert.deepEqual(first.questions, [
    { primitive: 'noul', status: 'ok' }, { primitive: 'choice', status: 'ok' },
    { primitive: 'score', status: 'invalid_answer' }, { primitive: 'box', status: 'unsupported' },
  ])
  baseURL = 'http://127.0.0.1:1/compatible'
  const second = await engine.probeConnection(model, 'present', signal)
  assert.equal(second.costUsd, undefined)
  const decision = await engine.decide({ model, state: 'fixture', questions: {
    noul: { type: 'noul', instructions: 'Is the square red?' },
  } })
  assert.deepEqual(decision.meta.usage, { inputTokens: 12 })
  assert.deepEqual(calls, [
    LIQUID_BASE_URL + '/v1/systemone', baseURL + '/v1/systemone', baseURL + '/v1/systemone',
  ])
})

test('TypeSafe probe sends all four primitives and a minimally sized synthetic image once', async () => {
  let count = 0
  const provider = createTypesafeProvider({
    apiKey: 'fixture-only',
    fetch: async (_input, init) => {
      count++
      const body = JSON.parse(String(init?.body))
      assert.deepEqual(Object.keys(body.questions), ['noul', 'choice', 'score', 'box'])
      const [asset] = Object.values(body.assets) as { data_base64: string }[]
      assert.ok(asset)
      const png = Buffer.from(asset.data_base64, 'base64')
      assert.ok(png.readUInt32BE(16) >= 280 && png.readUInt32BE(20) >= 280)
      assert.equal(new Headers(init?.headers).get('TypeSafe-Danger-Zone-Images'), 'true')
      return Response.json({ answers: {
        noul: { type: 'noul', noul: 0.9 },
        choice: { type: 'choice', choice: 'red', probabilities: { red: 0.9, blue: 0.1 } },
        score: { type: 'score', score: 0.9, probabilities: { 0: 0.1, 1: 0.9 } },
        box: { type: 'box', box: { top: 0.25, left: 0.25, bottom: 0.75, right: 0.75 } },
      } })
    },
  })
  const engine = new System1Engine()
  engine.registerImplementation(decideOperation, 'typesafe', provider)
  const result = await engine.probeConnection(
    { provider: 'typesafe', model: 'jev-1.16.0' }, 'present', new AbortController().signal,
  )
  assert.equal(result.status, 'ok')
  assert.equal(result.reportedModel, undefined)
  assert.deepEqual(result.questions.map(({ status }) => status), ['ok', 'ok', 'ok', 'ok'])
  assert.equal(count, 1)
})
