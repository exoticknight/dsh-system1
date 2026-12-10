// Exercise a running local model through the plugin, not a mock HTTP server.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import System1, { decideOperation } from '../../lib/index.js'
import * as localSystemOne from '../../lib/providers/local-systemone/index.js'
import { createLocalSystemOneProvider as createCandidateProvider } from '../../lib/providers/local-systemone/adapter.js'
import { LOCAL_SYSTEMONE_MODELS as knownPresets } from '../../lib/providers/local-systemone/models.js'

const [model, endpoint, directory, ...types] = process.argv.slice(2)
const selected = types.length ? types : ['text']
const color = (format, mediaType, name) => ['images', format, mediaType,
  'Which color fills the image?', name, name === 'Red' ? 'Blue' : 'Red']
const media = {
  png: color('red.png', 'image/png', 'Red'),
  jpeg: color('blue.jpg', 'image/jpeg', 'Blue'),
  webp: color('green.webp', 'image/webp', 'Green'),
  wav: ['audio', 'zebra.wav', 'audio/wav', 'Which animal does the speaker say they saw?', 'Zebra', 'Elephant'],
  mp4: ['videos', 'transition.mp4', 'video/mp4', 'Which color change occurs from start to end?', 'Green then blue', 'Blue then green'],
}
// Keep the questions and answer order fixed; only the attachment changes.
const controls = {
  'png-blue': ['png', 'blue.png'],
  'wav-elephant': ['wav', 'elephant.wav'],
  'mp4-reverse': ['mp4', 'reverse.mp4'],
}
for (const [kind, [original, filename]] of Object.entries(controls)) {
  media[kind] = [...media[original]]
  media[kind][1] = filename
}
if (!knownPresets.some(({ id }) => id === model) || !endpoint ||
    !selected.every((type) => type === 'text' || type === 'text-zh' || (directory && Object.hasOwn(media, type)))) {
  console.error('Usage: node scripts/probe/local-decision.mjs <preset> <loopback URL> [fixture directory] [text text-zh png jpeg webp wav mp4 png-blue wav-elephant mp4-reverse]')
  process.exit(2)
}
const address = new URL(endpoint)
if (address.protocol !== 'http:' || address.hostname !== '127.0.0.1' ||
  address.username || address.password || address.search || address.hash) {
  throw new Error('Use an HTTP endpoint on 127.0.0.1.')
}
const samples = selected.map((kind) => {
  if (kind === 'text-zh') return {
    kind,
    state: '同一笔订单扣了两次款，我想退掉重复扣的那一笔。',
    questions: {
      check: { type: 'noul', instructions: '客户要求退款吗？' },
      pick: { type: 'choice', instructions: '哪个部门应处理这笔工单？', criteria: {
        expected: '财务：扣款和退款', other: '技术：软件崩溃',
      } },
      rate: { type: 'score', instructions: '这笔订单被扣款几次？', criteria: ['只扣一次', '共扣两次'] },
    },
  }
  if (kind === 'text') return {
    kind,
    state: 'My card was charged twice for one purchase. Please refund the second charge.',
    questions: {
      check: { type: 'noul', instructions: 'Is the customer asking for a refund?' },
      pick: { type: 'choice', instructions: 'Which team should handle the request?', criteria: {
        expected: 'Billing and refunds', other: 'Software crashes',
      } },
      rate: { type: 'score', instructions: 'Was the card charged once or twice?', criteria: ['Once', 'Twice'] },
    },
  }
  const [field, name, mediaType, question, expected, other] = media[kind]
  const data = readFileSync(join(directory, name)).toString('base64')
  return {
    kind,
    state: 'Use the attachment to answer.',
    [field]: [{ mediaType, data }],
    questions: {
      check: { type: 'noul', instructions: `${question} Is the answer ${expected}?` },
      pick: { type: 'choice', instructions: question, criteria: { expected, other } },
      rate: { type: 'score', instructions: question, criteria: [other, expected] },
    },
  }
})
const ctx = new Context()
const service = await ctx.plugin(System1)
const options = { model, baseURL: address.href, timeoutMs: 180_000 }
let dispose
if (localSystemOne.LOCAL_SYSTEMONE_MODELS.some(({ id }) => id === model)) {
  const provider = await ctx.plugin(localSystemOne, { id: 'local-live', ...options })
  dispose = () => provider.dispose()
} else {
  // New presets can be tested here before they qualify for the public plugin.
  dispose = ctx.system1.registerImplementation(decideOperation, 'local-live', createCandidateProvider(options))
}
try {
  for (const { kind, ...input } of samples) {
    const started = performance.now()
    const result = await ctx.system1.decide({
      ...input, model: { provider: 'local-live', model },
    })
    const { check, pick, rate } = result.answers
    const validated = Boolean(result.meta.executed) && check.status === 'ok' &&
      pick.status === 'ok' && rate.status === 'ok' &&
      complete(Object.values(pick.answer.probabilities)) && complete(rate.answer.probabilities)
    const control = Object.hasOwn(controls, kind)
    const correct = validated && (control
      ? check.answer.probabilityTrue < 0.5 && pick.answer.value === 'other' && rate.answer.value < 0.5
      : check.answer.probabilityTrue > 0.5 && pick.answer.value === 'expected' && rate.answer.value > 0.5)
    console.log(JSON.stringify({ model, kind, status: !validated ? 'failed' : correct ? 'verified' : 'wrong_answer',
      elapsedMs: Math.round(performance.now() - started), ...result }))
    if (!correct) process.exitCode = 1
  }
} finally {
  await dispose()
  await service.dispose()
}

function complete(values) {
  return values.length === 2 && values.every((x) => Number.isFinite(x) && x >= 0 && x <= 1) &&
    Math.abs(values.reduce((a, b) => a + b, 0) - 1) <= 0.02
}
