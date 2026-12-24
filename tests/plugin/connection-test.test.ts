import assert from 'node:assert/strict'
import { test } from 'node:test'
import { connectionResult } from '../../src/connection-wire.js'
import { probeQuestions, probeState } from '../../src/core/connection-fixture.js'
import { System1Engine } from '../../src/core/engine.js'
import { decideOperation } from '../../src/contracts/decide.js'
import { createLiquidProvider } from '../../src/providers/liquid/adapter.js'
import { LIQUID_BASE_URL } from '../../src/providers/liquid/models.js'
import { createTypesafeProvider } from '../../src/providers/typesafe/adapter.js'

test('Liquid probes use the actual endpoint for multi-choice and cost, while explicit Decisions are unchanged', async () => {
  // Desktop hot reload can give the transport its own module instance.
  const reloaded = await import(new URL('../../src/core/decision-observation.js?hmr', import.meta.url).href) as
    typeof import('../../src/core/decision-observation.js')
  const compatible = 'http://127.0.0.1:1/compatible'
  let baseURL = `${LIQUID_BASE_URL}/`
  let switchOnKeyRead = false
  let acceptCompatibleMultiChoice = false
  let rejectCompatibleBatch = false
  let baseURLReads = 0
  const calls: string[] = []
  const provider = createLiquidProvider({
    resolveApiKey: async () => {
      await Promise.resolve()
      if (switchOnKeyRead) baseURL = compatible
      return 'fixture-only'
    },
    resolveBaseURL: () => { baseURLReads++; return baseURL },
    fetch: async (input, init) => {
      calls.push(String(input))
      if (calls.length === 2) assert.deepEqual([...reloaded.probeOmissions(init!.signal!)!], ['multi_choice'])
      const body = JSON.parse(String(init?.body))
      const official = String(input) === LIQUID_BASE_URL + '/v1/systemone'
      if (!official && !acceptCompatibleMultiChoice && body.questions.multi_choice)
        return new Response(null, { status: 422 })
      assert.deepEqual(Object.keys(body.questions), official ? ['noul', 'choice', 'multi_choice', 'score']
        : acceptCompatibleMultiChoice ? ['multi_choice'] : ['noul', 'choice', 'score'])
      if (official || acceptCompatibleMultiChoice) {
        assert.deepEqual(body.questions.multi_choice, {
          type: 'choice', multiple: true, instructions: 'Select everything shown in the scene.',
          criteria: { square: 'A square', white_background: 'A white background', blue_circle: 'A blue circle' },
        })
      }
      if (rejectCompatibleBatch) return new Response(null, { status: 422 })
      return Response.json({
        model: 'd1.3-fixture',
        answers: {
          noul: { type: 'noul', noul: 0.9 },
          choice: { type: 'choice', choice: 'red', probabilities: { red: 0.9, blue: 0.1 } },
          ...(!official ? { score: { type: 'score', score: 0.9, probabilities: { 0: 0.1, 1: 0.9 } } } : {}),
          ...(body.questions.multi_choice ? { multi_choice: {
            type: 'choice', choices: ['square', 'white_background'],
            probabilities: { square: 0.92, white_background: 0.91, blue_circle: 0.04 },
          } } : {}),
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
  assert.deepEqual(connectionResult.parse(first).questions, [
    { primitive: 'noul', status: 'ok' }, { primitive: 'choice', status: 'ok' },
    { primitive: 'multi_choice', status: 'ok' },
    { primitive: 'score', status: 'invalid_answer' }, { primitive: 'box', status: 'unsupported' },
  ])
  // The saved endpoint changes during the credential read, before the transport picks its URL.
  switchOnKeyRead = true
  const second = await engine.probeConnection(model, 'present', signal)
  assert.equal(second.status, 'ok')
  assert.equal(second.costUsd, undefined)
  assert.deepEqual(second.questions, [
    { primitive: 'noul', status: 'ok' }, { primitive: 'choice', status: 'ok' },
    { primitive: 'multi_choice', status: 'not_run' },
    { primitive: 'score', status: 'ok' }, { primitive: 'box', status: 'unsupported' },
  ])

  rejectCompatibleBatch = true
  const rejected = await engine.probeConnection(model, 'present', signal)
  assert.equal(rejected.status, 'provider_error')
  assert.deepEqual(rejected.questions.map(({ status }) => status), ['error', 'error', 'not_run', 'error', 'unsupported'])

  rejectCompatibleBatch = false
  acceptCompatibleMultiChoice = true
  const decision = await engine.decide({ model, state: probeState, signal, questions: {
    multi_choice: probeQuestions.multi_choice,
  } })
  assert.equal(decision.answers.multi_choice.status, 'ok')
  assert.deepEqual(decision.meta.usage, { inputTokens: 12 })
  assert.deepEqual(calls, [
    LIQUID_BASE_URL + '/v1/systemone', ...Array(3).fill(compatible + '/v1/systemone'),
  ])
  assert.equal(baseURLReads, calls.length)
})

test('TypeSafe probe skips multi-choice and sends its four supported primitives with one synthetic image', async () => {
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
  assert.deepEqual(result.questions, [
    { primitive: 'noul', status: 'ok' }, { primitive: 'choice', status: 'ok' },
    { primitive: 'multi_choice', status: 'unsupported' },
    { primitive: 'score', status: 'ok' }, { primitive: 'box', status: 'ok' },
  ])
  assert.equal(count, 1)
})
