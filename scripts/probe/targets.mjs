import assert from 'node:assert/strict'
import * as cloudflare from '../../lib/providers/cloudflare/index.js'
import * as gemini from '../../lib/providers/gemini/index.js'
import * as laya from '../../lib/providers/laya/index.js'
import * as liquid from '../../lib/providers/liquid/index.js'
import * as meragpt from '../../lib/providers/meragpt/index.js'
import * as nace from '../../lib/providers/nace/index.js'
import * as openrouter from '../../lib/providers/openrouter/index.js'
import * as sensenova from '../../lib/providers/sensenova/index.js'
import * as typesafe from '../../lib/providers/typesafe/index.js'
import { CLEF_REVISION } from './local.mjs'

const english = {
  state: 'A customer says a refund has been pending for two weeks and asks for help.',
  questions: {
    refund: { type: 'noul', instructions: 'Is the customer asking about a refund?' },
    topic: {
      type: 'choice',
      instructions: 'Choose the best support team.',
      criteria: {
        billing: 'Payments, invoices, and refunds',
        technical: 'Product errors or outages',
        sales: 'Plans, renewals, and upgrades',
      },
    },
    urgency: {
      type: 'score',
      instructions: 'Rate how urgently this case needs attention.',
      criteria: ['Routine', 'Soon', 'Urgent'],
    },
  },
}

// Laya routes Chinese input to the multilingual checkpoint, which the
// documented local setup preloads.
const chinese = {
  state: '客户说：我上个月被重复扣款两次，请尽快退还。',
  questions: {
    refund: { type: 'noul', instructions: '这条请求是否涉及退款？' },
    topic: {
      type: 'choice',
      instructions: '选择最相关的请求类别。',
      criteria: { billing: '账单、重复扣款或退款', technical: '产品故障或技术支持' },
    },
    urgency: {
      type: 'score',
      instructions: '评估这条请求的紧急程度。',
      criteria: ['常规', '紧急', '严重'],
    },
  },
}

/**
 * Each target mounts one provider through the public plugin entry, names the
 * environment it needs, and may add a health preflight or result checks.
 */
export const targets = {
  'openrouter-ant': {
    kind: 'hosted',
    requiredEnv: ['OPENROUTER_FREE_PROBE_API_KEY'],
    model: () => 'antdigital/lingdt-decision-fast-1.0:free',
    timeoutMs: 20_000,
    skipShortTimeout: true,
    sample: {
      state: 'My card was charged twice for one purchase. Please refund the second charge.',
      questions: {
        refund: { type: 'noul', instructions: 'Is the customer explicitly requesting a refund?' },
        topic: { type: 'choice', instructions: 'Which team should handle this request?', criteria: {
          billing: 'Payments and refunds', tech: 'Software failures',
        } },
        urgency: { type: 'score', instructions: 'Score how many card charges this message states.',
          criteria: ['No card charges', 'One card charge', 'Two card charges'] },
      },
    },
    mount: (ctx) => ctx.plugin(openrouter, { id: 'openrouter-ant', apiKeyEnv: 'OPENROUTER_FREE_PROBE_API_KEY' }),
    verify: ({ result }) => {
      const actual = result.meta.executed.model
      assert.ok(['antdigital/lingdt-decision-fast-1.0-20261126', 'antdigital/lingdt-decision-fast-1.0-20261126:free'].includes(actual))
      assert.ok(result.answers.refund.answer.probabilityTrue > 0.5)
      assert.equal(result.answers.topic.answer.value, 'billing')
      assert.ok(result.answers.urgency.answer.value > 1.5)
      return {}
    },
  },

  gemini: {
    kind: 'hosted',
    requiredEnv: ['GEMINI_API_KEY'],
    model: () => process.env.GEMINI_MODEL || gemini.GEMINI_MODELS[0].id,
    timeoutMs: 30_000,
    skipShortTimeout: true,
    sample: english,
    mount: (ctx) => ctx.plugin(gemini, { id: 'gemini' }),
  },

  typesafe: {
    kind: 'hosted',
    requiredEnv: ['TYPESAFE_API_KEY'],
    model: () => process.env.TYPESAFE_MODEL || 'jev-1.16.0',
    timeoutMs: 10_000,
    sample: english,
    mount: (ctx) => ctx.plugin(typesafe, { id: 'typesafe' }),
  },

  cloudflare: {
    kind: 'hosted',
    requiredEnv: ['CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID'],
    model: () => process.env.CLOUDFLARE_MODEL || 'clef-flash',
    timeoutMs: 20_000,
    sample: english,
    mount: (ctx) => ctx.plugin(cloudflare, { id: 'cloudflare' }),
  },

  liquid: {
    kind: 'hosted',
    requiredEnv: ['LIQUID_API_KEY'],
    model: () => process.env.LIQUID_MODEL || 'd1.2',
    timeoutMs: 30_000,
    skipShortTimeout: true,
    sample: english,
    endpoint: () => process.env.LIQUID_BASE_URL || 'https://api.liquid.ai/decisions',
    mount: (ctx, baseURL) => ctx.plugin(liquid, { id: 'liquid', baseURL }),
  },

  meragpt: {
    kind: 'hosted',
    requiredEnv: ['MERAGPT_API_KEY'],
    model: () => process.env.MERAGPT_MODEL || 'decider-1',
    timeoutMs: 30_000,
    // One hosted inference verifies the wire contract; avoid a second billable call.
    skipShortTimeout: true,
    sample: english,
    endpoint: () => process.env.MERAGPT_BASE_URL || 'https://meragpt.com',
    mount: (ctx, endpoint) =>
      ctx.plugin(meragpt, {
        id: 'meragpt',
        apiKeyEnv: 'MERAGPT_API_KEY',
        baseURL: endpoint,
      }),
  },

  sensenova: {
    kind: 'self-hosted',
    requiredEnv: [],
    model: () => sensenova.SENSENOVA_MODEL_ID,
    timeoutMs: sensenova.SENSENOVA_DEFAULT_TIMEOUT_MS,
    skipShortTimeout: true,
    sample: chinese,
    endpoint: () => process.env.SENSENOVA_BASE_URL || sensenova.SENSENOVA_BASE_URL,
    mount: (ctx, baseURL) => ctx.plugin(sensenova, { id: 'sensenova', baseURL }),
    verify: ({ result }) => { assert.equal(result.meta.executed.model, sensenova.SENSENOVA_MODEL_ID) },
  },
  laya: {
    kind: 'local',
    requiredEnv: [],
    model: () => process.env.LAYA_MODEL || 'auto',
    timeoutMs: Number(process.env.LAYA_TIMEOUT_MS || 60_000),
    sample: chinese,
    endpoint: () => process.env.LAYA_BASE_URL || 'http://127.0.0.1:8000',
    mount: (ctx, endpoint) =>
      ctx.plugin(laya, { id: 'laya', apiKeyEnv: 'LAYA_API_KEY', baseURL: endpoint }),
    health: async (endpoint) => {
      const health = await getHealth(endpoint, process.env.LAYA_API_KEY)
      assert.equal(health.status, 'ok')
      return health
    },
    verify: ({ result, health }) => {
      // The response's top-level model is a service name; the executed model
      // must be the routed checkpoint that /health reports as loaded.
      const model = result.meta.executed.model
      assert.ok(
        Object.hasOwn(health.revisions ?? {}, model),
        `executed model ${model} is not a checkpoint loaded by the Laya service`,
      )
      return {
        checkpoint: model,
        revision: health.revisions[model],
        device: health.checkpoint_devices?.[model],
      }
    },
  },

  nace: {
    kind: 'hosted',
    requiredEnv: ['NACE_API_KEY'],
    model: (baseURL) => process.env.NACE_MODEL
      || nace.createNaceProvider({ apiKey: '', baseURL }).models.models[0].id,
    timeoutMs: 60_000,
    // Avoid a second metered inference just to exercise the short-timeout path.
    skipShortTimeout: true,
    sample: english,
    endpoint: () => process.env.NACE_BASE_URL || 'https://console.nace.ai',
    mount: (ctx, endpoint) =>
      ctx.plugin(nace, { id: 'nace', apiKeyEnv: 'NACE_API_KEY', baseURL: endpoint }),
  },

  'clef-local': {
    kind: 'local',
    requiredEnv: [],
    model: () => 'clef-flash',
    timeoutMs: 300_000,
    sample: english,
    // A 1 ms request would leave CPU inference running and delay later work.
    skipShortTimeout: true,
    endpoint: () => `http://127.0.0.1:${Number(process.env.CLEF_LOCAL_PORT || 8765)}`,
    mount: (ctx, endpoint) => {
      // The local wrapper mirrors the Workers AI route and ignores credentials.
      process.env.DSH_SYSTEM1_CLEF_LOCAL_TOKEN = 'local-probe-token'
      return ctx.plugin(cloudflare, {
        id: 'clef-local',
        apiKeyEnv: 'DSH_SYSTEM1_CLEF_LOCAL_TOKEN',
        accountId: 'local-probe-account',
        baseURL: `${endpoint}/client/v4`,
      })
    },
    health: async (endpoint) => {
      const health = await getHealth(endpoint)
      assert.equal(health.status, 'ok')
      assert.equal(health.loaded, true)
      assert.equal(health.model, 'clef-flash')
      assert.equal(health.revision, CLEF_REVISION)
      return health
    },
    verify: ({ result, health }) => {
      assert.equal(result.meta.executed.model, 'clef-flash')
      const { quantization, head } = health.runtime ?? {}
      return { revision: health.revision, device: health.device, quantization, head }
    },
  },
}

async function getHealth(endpoint, apiKey) {
  const response = await fetch(`${endpoint.replace(/\/+$/u, '')}/health`, {
    headers: apiKey?.trim() ? { Authorization: `Bearer ${apiKey.trim()}` } : {},
    signal: AbortSignal.timeout(10_000),
  })
  assert.equal(response.ok, true, `health returned HTTP ${response.status}`)
  return response.json()
}
