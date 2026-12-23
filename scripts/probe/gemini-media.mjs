// Live only: one request per selected synthetic file, no retries or fallbacks.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import System1Service from '../../lib/index.js'
import * as gemini from '../../lib/providers/gemini/index.js'

const image = ['images', 'Is red the dominant color in the image?',
  'What is the dominant color in the image?', 'Red', 'Blue']
const audio = ['audio', 'Does the speaker say they saw a zebra?',
  'What animal does the speaker say they saw?', 'Zebra', 'Elephant']
const video = ['videos', 'Does the full-screen color change from green to blue?',
  'Which transition is visible from beginning to end of the video?', 'Green to blue', 'Blue to green']
const document = ['documents', 'Does the PDF set a 21-day refund window?',
  'What is the refund window stated in the PDF?', '21 days', '90 days']
const fixtures = {
  png: ['red.png', 'image/png', image],
  jpeg: ['red.jpg', 'image/jpeg', image],
  webp: ['red.webp', 'image/webp', image],
  wav: ['zebra.wav', 'audio/wav', audio],
  mp3: ['zebra.mp3', 'audio/mpeg', audio],
  mp4: ['transition.mp4', 'video/mp4', video],
  webm: ['transition.webm', 'video/webm', video],
  pdf: ['refund.pdf', 'application/pdf', document],
}
const [directory, ...types] = process.argv.slice(2)
const selected = types.length ? [...new Set(types)] : Object.keys(fixtures)
if (!directory || selected.some((type) => !Object.hasOwn(fixtures, type))) {
  console.error('Usage: node scripts/probe/gemini-media.mjs <synthetic fixture directory> [png jpeg webp wav mp3 mp4 webm pdf]')
  process.exit(2)
}
if (existsSync('.env.local')) process.loadEnvFile('.env.local')
if (!process.env.GEMINI_API_KEY?.trim()) {
  console.error('Set GEMINI_API_KEY in .env.local or the process environment.')
  process.exit(2)
}
// Read all fixtures first so a missing file never consumes quota on a partial run.
const samples = selected.map((type) => {
  const [name, mediaType, specimen] = fixtures[type]
  return { mediaType, specimen, bytes: readFileSync(join(directory, name)) }
})
const ctx = new Context()
const service = await ctx.plugin(System1Service)
const provider = await ctx.plugin(gemini, {})
const model = { provider: 'gemini', model: process.env.GEMINI_MODEL || gemini.GEMINI_MODELS[0].id }
try {
  for (const { mediaType, bytes, specimen } of samples) {
    const [field, proposition, query, expected, distractor] = specimen
    const questions = {
      check: { type: 'noul', instructions: proposition },
      pick: { type: 'choice', instructions: query, criteria: { expected, distractor } },
      rate: { type: 'score', instructions: query, criteria: [distractor, expected] },
    }
    const start = performance.now()
    const result = await ctx.system1.decide({
      state: '', model, timeoutMs: 30_000, questions,
      [field]: [{ mediaType, data: bytes.toString('base64') }],
    })
    const { check, pick, rate } = result.answers
    let failure
    try {
      assert.deepEqual(result.meta.executed, model, 'wrong executed model')
      assert.equal(check.status === 'ok' && check.answer.type, 'noul', 'noul missing')
      assert.ok(check.answer.probabilityTrue > 0.5, 'noul: incorrect answer')
      assert.equal(pick.status === 'ok' && pick.answer.type, 'choice', 'choice missing')
      assert.equal(pick.answer.value, 'expected', 'choice: incorrect answer')
      assert.deepEqual(Object.keys(pick.answer.probabilities).sort(), ['distractor', 'expected'])
      assertDistribution(Object.values(pick.answer.probabilities))
      assert.equal(rate.status === 'ok' && rate.answer.type, 'score', 'score missing')
      assert.equal(rate.answer.probabilities.length, questions.rate.criteria.length)
      assertDistribution(rate.answer.probabilities)
      assert.ok(rate.answer.value > 0.5, 'score: incorrect answer')
    } catch (error) {
      failure = error.message
      process.exitCode = 1
    }
    console.log(JSON.stringify({
      status: failure ? 'failed' : 'verified', mediaType, bytes: bytes.length,
      executed: result.meta.executed, latencyMs: Math.round(performance.now() - start),
      usage: result.meta.usage,
      answers: Object.fromEntries(Object.entries(result.answers).map(([id, item]) => [id,
        item.status === 'ok' ? item.answer : {
          error: item.error.code, httpStatus: item.error.httpStatus,
        },
      ])),
      ...(failure ? { failure } : {}),
    }))
  }
} finally {
  await provider.dispose()
  await service.dispose()
}

function assertDistribution(values) {
  assert.ok(values.every((value) => Number.isFinite(value) && value >= 0 && value <= 1))
  assert.ok(Math.abs(values.reduce((a, b) => a + b, 0) - 1) <= 0.02)
}
