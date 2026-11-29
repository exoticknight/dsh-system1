import { createServer } from 'node:http'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { targets } from './targets.mjs'
import { findProviderModel } from '../../lib/providers/models.js'
import { MERAGPT_MODELS } from '../../lib/providers/meragpt/models.js'
if (!process.argv[2])
  throw new Error(
    'Pass the absolute path of installed @deepseek-ai/dsh/package.json; optionally add --live-meragpt or --chinese-decision-url=<local URL>.',
  )
const liveMera = process.argv.includes('--live-meragpt')
const chineseDecisionURL = process.argv.find((arg) => arg.startsWith('--chinese-decision-url='))?.slice('--chinese-decision-url='.length)
if (liveMera && existsSync('.env.local')) process.loadEnvFile('.env.local')
const host = pathToFileURL(realpathSync(process.argv[2]))
const require = createRequire(host)
const manifest = JSON.parse(readFileSync(host, 'utf8'))
const pluginManifest = JSON.parse(
  readFileSync(new URL('../../package.json', import.meta.url), 'utf8'),
)
assert.equal(
  pluginManifest.dsh?.compatibility?.dshReleases?.[manifest.version],
  'compatible',
  `Host ${manifest.version} is not marked compatible in dsh.compatibility.dshReleases.`,
)
const load = async (name) => import(pathToFileURL(require.resolve(name)).href)
const { Context, Service } = await load('@deepseek-ai/cordis')
const { Loader } = await load('@deepseek-ai/cordis-plugin-loader')
const { composeEntries, readPluginMeta, evaluatePluginCompatibility } = await load('@deepseek-ai/dsh-app-boot')
if (evaluatePluginCompatibility)
  assert.equal(evaluatePluginCompatibility(pluginManifest, {}, manifest.version), undefined)
const bootRequire = createRequire(require.resolve('@deepseek-ai/dsh-app-boot'))
const { parseEntryYaml } = await import(
  pathToFileURL(bootRequire.resolve('@deepseek-ai/cordis-plugin-include')).href
)
const patches = (parseEntryYaml ?? bootRequire('js-yaml').load)(readFileSync('cordis.patch.yml', 'utf8'))
if (liveMera) {
  const entry = patches[0].insert.find(({ id }) => id === 'system1-meragpt')
  assert.ok(entry, 'meraGPT provider entry is missing from the bundle patch.')
  entry.config = { ...entry.config, baseURL: targets.meragpt.endpoint() }
}
const system1Entry = patches[0].insert.find(({ id }) => id === 'system1')
assert.ok(system1Entry, 'System1 service entry is missing from the bundle patch.')
system1Entry.config = {
  ...system1Entry.config,
  defaultModel: { provider: '__host_probe_primary__', model: 'primary' },
  fallbackModels: [
    { provider: '__host_probe_fallback__', model: 'backup' },
  ],
}
const compose = () => composeEntries([patches], (message) => {
  throw new Error(message)
})
const chineseDecision = patches[0].insert.find(({ id }) => id === 'system1-chinese-decision')
assert.equal(chineseDecision?.disabled, true, 'Chinese Decision must be opt-in.')
// Plugin page titles and descriptions, read the way DSH reads them.
const baseUrl = pathToFileURL(process.cwd() + '/package.json').href
for (const { name } of patches[0].insert) {
  const meta = readPluginMeta(name, baseUrl)
  assert.equal(meta?.error, undefined, meta?.error)
  for (const field of ['title', 'description'])
    for (const locale of ['en', 'zh'])
      assert.ok(meta?.[field]?.[locale], `${name} lacks ${locale} ${field}`)
}
// The host's real tool registry, so the bundle's agent tool entry can mount.
// dsh-tools is not a direct dependency of @deepseek-ai/dsh; resolve it through dsh-app-boot.
const tools = await import(
  pathToFileURL(
    bootRequire.resolve(
      '@deepseek-ai/dsh-tools',
    ),
  ).href
)
// ToolRuntime only hooks its schemas into the system prompt; nothing else is needed here.
class SystemPromptStub extends Service {
  constructor(ctx) {
    super(ctx, 'systemPrompt')
  }
  tools() {
    return () => {}
  }
  section() {
    return () => {}
  }
  getSectionOrder() {
    return []
  }
}
const ctx = new Context()
ctx.reflect.provide('typert', { register: () => () => {} })
await ctx.plugin(SystemPromptStub)
await ctx.plugin(tools.default)
const usesBatchExecutor = typeof ctx.tools.setExecutor === 'function'
if (usesBatchExecutor) {
  const baseRequire = createRequire(require.resolve('@deepseek-ai/dsh-base'))
  const executor = await import(
    pathToFileURL(baseRequire.resolve('@deepseek-ai/dsh-tool-executor-native')).href
  )
  await ctx.plugin(executor)
}
let fixtureModel = 'chinese-decision-2b'
const fixture = createServer((req, res) => {
  const model = req.url?.startsWith('/switch/') ? fixtureModel : 'chinese-decision-0.8b'
  if (req.method === 'GET' && req.url?.endsWith('/health')) {
    if (model === null) return res.writeHead(503).end()
    return res.writeHead(200, { 'content-type': 'application/json' })
      .end(JSON.stringify({ status: 'ok', model }))
  }
  if (req.method === 'POST' && req.url?.endsWith('/v1/systemone')) {
    req.resume()
    return res.writeHead(200, { 'content-type': 'application/json' })
      .end(JSON.stringify({ model, answers: { q: { type: 'noul', noul: 0.9 } } }))
  }
  res.writeHead(404).end()
})
const fiber = await ctx.plugin(Loader, {
  baseUrl,
})
try {
  await ctx.loader.root.update(compose())
  await ctx.loader.await()
  assert.ok(ctx.system1)
  const chineseModels = () => ctx.system1.getCatalog().operations
    .find(({ id }) => id === 'decide').providers
    .find(({ id }) => id === 'chinese-decision')?.models.models.map(({ id }) => id)
  const waitForModel = async (model, budgetMs = 3_000) => {
    const expected = model ? [model] : undefined
    const end = Date.now() + budgetMs
    while ((chineseModels()?.join() ?? '') !== (expected?.join() ?? '') && Date.now() < end) await delay(30)
    assert.deepEqual(chineseModels(), expected)
  }
  assert.equal(chineseModels(), undefined)
  fixture.listen(0, '127.0.0.1')
  await once(fixture, 'listening')
  const fixtureURL = `http://127.0.0.1:${fixture.address().port}`
  chineseDecision.config = { ...chineseDecision.config, baseURL: `${fixtureURL}/switch`, model: 'chinese-decision-0.8b' }
  chineseDecision.disabled = false
  await ctx.loader.root.update(compose())
  await ctx.loader.await()
  await waitForModel('chinese-decision-2b')
  const catalog = ctx.system1Settings.watch(new AbortController().signal)
  try {
    const { value } = await catalog.next()
    assert.deepEqual(value.providerComponents?.find(({ rowId }) => rowId === chineseDecision.id), {
      rowId: chineseDecision.id,
      moduleName: chineseDecision.name,
      providerId: 'chinese-decision',
    })
  } finally {
    await catalog.return()
  }

  // Use the Host's SettingsForms validation/readback, with an in-memory profile
  // editor to exercise the same mutations without touching the user's desktop.
  const hostBaseRequire = createRequire(require.resolve('@deepseek-ai/dsh-base'))
  const { SettingsForms } = await import(
    pathToFileURL(hostBaseRequire.resolve('@deepseek-ai/dsh-settings')).href
  )
  const chineseEntry = () => [...ctx.loader.entries()]
    .find((entry) => entry.options.id === chineseDecision.id)
  ctx.reflect.provide('profileContext', { home: fileURLToPath(new URL('../../.scratch/fixture-profile/', import.meta.url)) })
  const inherited = { ...chineseDecision.config }
  let override = {}
  ctx.reflect.provide('configEditor', {
    entries: () => [chineseEntry()],
    configuration: () => [{ entry: chineseEntry(), inherited, override }],
    async edit(_entry, mutate) {
      const next = mutate(chineseDecision.config, inherited)
      override = Object.fromEntries(Object.entries(next).filter(([key, value]) => value !== inherited[key]))
      chineseDecision.config = { ...inherited, ...override }
      await ctx.loader.root.update(compose())
      await ctx.loader.await()
    },
  })
  await ctx.plugin(SettingsForms)
  const form = () => ctx.settings.describe().find(({ ns }) => ns === chineseDecision.id)
  const setField = (key, value) => ({ op: 'set', path: [key], value })
  const decideChinese = () => ctx.system1.decide({
    state: 'The customer requests a refund.',
    questions: { q: { type: 'noul', instructions: 'Did the customer ask for a refund?' } },
    model: { provider: 'chinese-decision', model: 'chinese-decision-auto' },
  })
  async function assertExecuted(model) {
    const result = await decideChinese()
    assert.deepEqual(result.meta.executed, { provider: 'chinese-decision', model }, JSON.stringify(result))
    assert.equal(result.answers.q.status, 'ok', JSON.stringify(result))
  }
  assert.equal(form().value.model, undefined, 'A legacy manual checkpoint is not editable or used.')
  await assertExecuted('chinese-decision-2b')
  fixtureModel = 'chinese-decision-4b'
  await waitForModel('chinese-decision-4b', 12_000)
  await assertExecuted('chinese-decision-4b')
  fixtureModel = null
  await once(fixture, 'request', { signal: AbortSignal.timeout(12_000) })
  await delay(100)
  assert.deepEqual(chineseModels(), ['chinese-decision-4b'], 'One transient health failure must not retire the live model.')
  fixtureModel = 'unknown-checkpoint'
  await waitForModel(undefined, 12_000)
  const baseURL = chineseDecisionURL ?? fixtureURL
  await ctx.settings.mutate(chineseDecision.id, [
    setField('baseURL', baseURL), setField('timeoutMs', 15_000),
  ], form().revision)
  assert.equal(form().value.baseURL, baseURL)
  assert.equal(form().value.timeoutMs, 15_000)
  await waitForModel('chinese-decision-0.8b')
  await assertExecuted('chinese-decision-0.8b')
  if (chineseDecisionURL) console.log('Detected and executed a real Chinese Decision 0.8B server through the installed host.')
  const cancelled = await ctx.system1.decide({
    state: 'fixture',
    questions: { q: { type: 'noul', instructions: 'yes?' } },
    signal: AbortSignal.abort(),
  })
  assert.equal(
    cancelled.answers.q.status === 'error' ? cancelled.answers.q.error.code : undefined,
    'cancelled',
  )
  for (const provider of ['typesafe', 'laya', 'nace', 'cloudflare', 'meragpt', 'liquid', 'chinese-decision']) {
    const result = await ctx.system1.decide({
      state: 'fixture',
      questions: { q: { type: 'noul', instructions: 'yes?' } },
      model: { provider, model: '__host_probe_unsupported__' },
    })
    assert.equal(
      result.answers.q.status === 'error' ? result.answers.q.error.code : undefined,
      'unsupported',
      `Provider ${provider} was not mounted or did not validate models without network access.`,
    )
  }
  assert.deepEqual(
    ctx.tools.schemas().map((schema) => schema.name),
    ['system1_decide'],
    'The agent tool component did not register system1_decide.',
  )
  async function executeTool({ callId, name, arguments: args, signal }) {
    if (!usesBatchExecutor) return ctx.tools.execute({ callId, name, arguments: args, signal })
    const batch = await ctx.tools.execute({
      calls: [{ type: 'tool-call', id: callId, name, arguments: JSON.stringify(args) }],
      signal,
    })
    assert.equal(batch.results.length, 1)
    return batch.results[0].result
  }
  const call = await executeTool({
    callId: 'host-probe',
    name: 'system1_decide',
    arguments: {
      state: 'fixture',
      questions: [{ id: 'q', type: 'noul', instructions: 'yes?' }],
      model: { provider: 'typesafe', model: '__host_probe_unsupported__' },
    },
    signal: new AbortController().signal,
  })
  assert.equal(call.isError, false, JSON.stringify(call))
  assert.equal(call.value.answers.q.error?.code, 'unsupported')
  const fallbackCall = await executeTool({
    callId: 'host-probe-fallback-output',
    name: 'system1_decide',
    arguments: {
      state: 'fixture',
      questions: [{ id: 'q', type: 'noul', instructions: 'yes?' }],
    },
    signal: new AbortController().signal,
  })
  assert.equal(fallbackCall.isError, false, JSON.stringify(fallbackCall))
  assert.equal('model' in fallbackCall.value, false)
  assert.deepEqual(fallbackCall.value.fallbacks, [
    {
      provider: '__host_probe_primary__',
      model: 'primary',
      error: {
        code: 'unavailable',
        message: 'Requested provider is not registered.',
      },
    },
    {
      provider: '__host_probe_fallback__',
      model: 'backup',
      error: {
        code: 'unavailable',
        message: 'Requested provider is not registered.',
      },
    },
  ])
  if (liveMera) {
    assert.ok(process.env.MERAGPT_API_KEY?.trim(), 'MERAGPT_API_KEY is not set in .env.local.')
    const { state, questions } = targets.meragpt.sample
    const started = performance.now()
    const result = await ctx.system1.decide({
      state,
      questions,
      model: { provider: 'meragpt', model: targets.meragpt.model() },
      timeoutMs: targets.meragpt.timeoutMs,
    })
    const latencyMs = Math.round(performance.now() - started)
    assert.equal(result.meta.executed?.provider, 'meragpt')
    assert.equal(
      result.meta.executed?.model,
      findProviderModel(MERAGPT_MODELS, targets.meragpt.model())?.id,
    )
    for (const id of Object.keys(questions))
      assert.equal(
        result.answers[id].status,
        'ok',
        `MeraGPT answer ${id} failed: ${JSON.stringify(result.answers[id])}`,
      )
    console.log(JSON.stringify({
      status: 'verified',
      target: 'meragpt',
      hostVersion: manifest.version,
      executedModel: result.meta.executed.model,
      latencyMs,
      ...(result.meta.usage ? { usage: result.meta.usage } : {}),
      answerStatuses: Object.fromEntries(
        Object.entries(result.answers).map(([id, answer]) => [id, answer.status]),
      ),
    }, null, 2))
  }
  console.log(
    `Installed dsh ${manifest.version} loader mounted the service, all providers and the agent tool; Chinese Decision settings mutations and tool fallback output passed.`,
  )
  await ctx.loader.root.stop()
  assert.equal(ctx.get('system1'), undefined)
  assert.deepEqual(ctx.tools.schemas(), [])
} finally {
  await fiber.dispose()
  if (fixture.listening) await new Promise((resolve) => fixture.close(resolve))
}
