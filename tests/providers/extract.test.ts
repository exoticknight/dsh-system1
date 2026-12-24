import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Context } from '@deepseek-ai/cordis'
import System1Service, { extractOperation, System1OperationDisabledError } from '../../src/index.js'
import { createLiquidExtractProvider } from '../../src/providers/liquid/index.js'

const provider = { provider: 'liquid', model: 'd1.3' }
const text = '😀甲方\n总计 12.50 EUR\n日期 03/04/2026\nBad date nextTuesday'
const input = { text, fields: {
  issuer: { type: 'text', instructions: 'Who issued it?' },
  total: { type: 'number', instructions: 'What is the total?', unit: 'EUR' },
  due: { type: 'date', instructions: 'Read the shown date as day/month/year.' },
  missing: { type: 'number', instructions: 'How much VAT is charged?' },
  unparsed: { type: 'date', instructions: 'When is the other date?' },
  wrong: { type: 'date', instructions: 'Read a date from an invalid span.' },
} } as const

function span(snippet: string): [number, number] {
  const start = [...text.slice(0, text.indexOf(snippet))].length
  return [start, start + [...snippet].length]
}

test('Extract routes independently and reads typed Liquid fields with exact evidence', async (t) => {
  const ctx = new Context()
  const scope = await ctx.plugin(System1Service, {
    operations: { decide: { enabled: false }, extract: { defaultModel: provider } },
  })
  t.after(() => scope.dispose())
  let calls = 0
  ctx.system1.registerImplementation(extractOperation, 'liquid', createLiquidExtractProvider({
    apiKey: 'fixture-only',
    fetch: async (url, init) => {
      calls++
      assert.equal(String(url), 'https://api.liquid.ai/decisions/v1/systemone')
      assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer fixture-only')
      assert.deepEqual(JSON.parse(String(init?.body)), { model: 'd1.3', state: text, questions: input.fields })
      return Response.json({ model: 'd1.3', answers: {
        issuer: { type: 'text', text: '甲方', span: [1, 3], found: 0.99 },
        total: { type: 'number', number: 12.5, unit: 'EUR', text: '12.50 EUR', span: span('12.50 EUR'), found: 0.96 },
        due: { type: 'date', date: '2026-04-03', text: '03/04/2026', span: span('03/04/2026'), found: 0.95 },
        missing: { type: 'number', number: null, unit: null, text: null, span: null, found: 0.03 },
        unparsed: { type: 'date', date: null, text: 'nextTuesday', span: span('nextTuesday'), found: 0.8 },
        wrong: { type: 'date', date: '2026-04-03', text: '03/04/2026', span: [0, 10], found: 1 },
        unexpected: { type: 'text', text: '甲方', span: [1, 3], found: 1 },
      } })
    },
  }))
  assert.equal(ctx.system1.isOperationEnabled('locate'), false)
  assert.equal(ctx.system1.isOperationEnabled('decide'), false)
  const result = await ctx.system1.extract(input)
  assert.equal(result.status, 'ok')
  assert.deepEqual(result.meta.executed, provider)
  assert.deepEqual(Object.keys(result.fields), Object.keys(input.fields))
  assert.deepEqual(result.fields.issuer, {
    status: 'ok', answer: { type: 'text', value: '甲方', evidence: { text: '甲方', start: 1, end: 3 }, presenceProbability: 0.99 },
  })
  assert.equal(result.fields.total.status, 'ok')
  const total: number | null = result.fields.total.answer.value
  assert.equal(total, 12.5)
  assert.equal(result.fields.total.answer.unit, 'EUR')
  assert.equal(result.fields.due.status === 'ok' && result.fields.due.answer.value, '2026-04-03')
  assert.deepEqual(result.fields.missing, { status: 'ok', answer: { type: 'number', value: null, presenceProbability: 0.03 } })
  assert.equal(result.fields.unparsed.status, 'ok')
  assert.equal(result.fields.unparsed.answer.value, null)
  assert.equal(result.fields.unparsed.answer.evidence?.text, 'nextTuesday')
  assert.equal(result.fields.wrong.status === 'error' && result.fields.wrong.error.code, 'invalid_response')
  const limit = await ctx.system1.extract({ ...input, text: '字'.repeat(100_000) })
  assert.equal(limit.status === 'error' && limit.error.code, 'limit_exceeded')
  assert.equal(limit.meta.attempts[0]?.kind, 'skipped')
  assert.equal(calls, 1)
})

test('Extract starts off and does not inherit the Decision route', async (t) => {
  const ctx = new Context()
  const scope = await ctx.plugin(System1Service, { defaultModel: provider })
  t.after(() => scope.dispose())
  ctx.system1.registerImplementation(extractOperation, 'liquid', createLiquidExtractProvider({
    resolveApiKey: () => assert.fail('A disabled Extract route must not read a credential'),
  }))
  const route = ctx.system1.getCatalog().operations.find(({ id }) => id === 'extract')?.route
  assert.equal(route?.enabled, false)
  assert.equal(route?.defaultModel, undefined)
  await assert.rejects(ctx.system1.extract(input, { model: provider }), System1OperationDisabledError)
})

test('Extract falls back from unusable evidence but keeps a real null and explicit field errors', async (t) => {
  const ctx = new Context()
  const main = { provider: 'primary', model: 'd1.3' }
  const backup = { provider: 'backup', model: 'd1.3' }
  const scope = await ctx.plugin(System1Service, {
    operations: { extract: { defaultModel: main, fallbackModels: [backup] } },
  })
  t.after(() => scope.dispose())
  const missing = { type: 'text', text: null, span: null, found: 0.02 }
  const valid = { type: 'text', text: '甲方', span: [1, 3], found: 0.98 }
  let primaryAnswers: Record<string, unknown> = {}
  let backupCalls = 0
  const unregister = ctx.system1.registerImplementation(extractOperation, 'primary', createLiquidExtractProvider({
    apiKey: 'fixture-only',
    fetch: async () => Response.json({ model: 'd1.3', answers: primaryAnswers }),
  }))
  ctx.system1.registerImplementation(extractOperation, 'backup', createLiquidExtractProvider({
    apiKey: 'fixture-only',
    fetch: async () => {
      backupCalls++
      return Response.json({ model: 'd1.3', answers: { issuer: valid } })
    },
  }))
  const request = { text, fields: { issuer: input.fields.issuer } }
  for (const answers of [{}, { issuer: { ...valid, span: [0, 2] } }]) {
    primaryAnswers = answers
    const result = await ctx.system1.extract(request)
    assert.equal(result.status, 'ok')
    assert.deepEqual(result.meta.executed, backup)
    assert.equal(result.meta.attempts[0]?.error?.code, 'invalid_response')
  }
  primaryAnswers = { issuer: missing }
  const notFound = await ctx.system1.extract(request)
  assert.equal(notFound.status, 'ok')
  assert.equal(notFound.fields.issuer.status === 'ok' && notFound.fields.issuer.answer.value, null)
  assert.deepEqual(notFound.meta.executed, main)

  unregister()
  const explicitError = { status: 'error', error: { code: 'provider_error', message: 'Field unavailable.' } } as const
  ctx.system1.registerImplementation(extractOperation, 'primary', {
    version: extractOperation.version,
    models: { kind: 'fixed', models: [{ id: 'd1.3', inputs: ['text'], capabilities: { fieldTypes: ['text'] } }] },
    timeoutMs: () => 1000,
    execute: async () => ({ model: 'd1.3', result: { fields: { issuer: explicitError } } }),
  })
  const reported = await ctx.system1.extract(request)
  assert.equal(reported.status, 'ok')
  assert.deepEqual(reported.fields.issuer, explicitError)
  assert.deepEqual(reported.meta.executed, main)
  assert.equal(backupCalls, 2)
})
