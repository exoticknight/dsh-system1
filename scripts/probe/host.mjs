import { createServer } from 'node:http'
import { once } from 'node:events'
import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { targets } from './targets.mjs'
import { findProviderModel } from '../../lib/providers/models.js'
import { MERAGPT_MODELS } from '../../lib/providers/meragpt/models.js'
if (!process.argv[2])
  throw new Error(
    'Pass the absolute path of installed @deepseek-ai/dsh/package.json; optionally add --bundle=<path to dsh-system1/package.json>, --live-meragpt or --chinese-decision-url=<local URL>.',
  )
const liveMera = process.argv.includes('--live-meragpt')
const chineseDecisionURL = process.argv.find((arg) => arg.startsWith('--chinese-decision-url='))?.slice('--chinese-decision-url='.length)
const bundleArg = process.argv.find((arg) => arg.startsWith('--bundle='))?.slice('--bundle='.length)
const baseUrl = bundleArg ? pathToFileURL(realpathSync(bundleArg)).href
  : new URL('../../package.json', import.meta.url).href
if (liveMera && existsSync('.env.local')) process.loadEnvFile('.env.local')
const host = pathToFileURL(realpathSync(process.argv[2]))
const require = createRequire(host)
const manifest = JSON.parse(readFileSync(host, 'utf8'))
const pluginManifest = JSON.parse(
  readFileSync(new URL(baseUrl), 'utf8'),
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
const patches = (parseEntryYaml ?? bootRequire('js-yaml').load)(
  readFileSync(new URL(pluginManifest.dsh.bundle.patch, baseUrl), 'utf8'),
)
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
const senseNova = patches[0].insert.find(({ id }) => id === 'system1-sensenova')
assert.equal(senseNova?.disabled, true, 'SenseNova must be opt-in.')
const chineseDecision = patches[0].insert.find(({ id }) => id === 'system1-chinese-decision')
const gemini = patches[0].insert.find(({ id }) => id === 'system1-gemini')
assert.equal(gemini?.disabled, true)
assert.equal(chineseDecision?.disabled, true, 'Chinese Decision must be opt-in.')
const hindsight = patches[0].insert.find(({ id }) => id === 'system1-hindsight')
assert.equal(hindsight?.disabled, true, 'Hindsight must be opt-in.')
const agentTool = patches[0].insert.find(({ id }) => id === 'system1-tool')
assert.ok(agentTool, 'System1 tool entry is missing from the bundle patch.')
// Plugin page titles and descriptions, read the way DSH reads them.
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
const hostBaseRequire = createRequire(require.resolve('@deepseek-ai/dsh-base'))
const connectionDiagnostics = manifest.version === '0.3.0-rc.4'
const loadBase = async (name) => import(pathToFileURL(hostBaseRequire.resolve(name)).href)
let Peer
if (connectionDiagnostics) {
  ({ Peer } = await loadBase('@deepseek-ai/dsh-client-connection'))
  await ctx.plugin((await loadBase('@deepseek-ai/dsh-typert-registry')).default)
  // Explicitly allow the synthetic guest at the Gateway policy layer: the plugin's
  // own owner guard must still reject it; no production grants are introduced.
  ctx.reflect.provide('remoteAccess', { decide: () => ({ kind: 'allow' }) })
  await ctx.plugin((await loadBase('@deepseek-ai/dsh-api-gateway')).default)
} else {
  ctx.reflect.provide('typert', { register: () => () => {} })
}
await ctx.plugin(SystemPromptStub)
await ctx.plugin(tools.default)
const usesRootRegistry = typeof ctx.tools.setRoot === 'function'
const usesBatchExecutor = typeof ctx.tools.setExecutor === 'function'
if (usesRootRegistry || usesBatchExecutor) {
  const native = await import(
    pathToFileURL(hostBaseRequire.resolve(usesRootRegistry
      ? '@deepseek-ai/dsh-tool-registry-native'
      : '@deepseek-ai/dsh-tool-executor-native')).href
  )
  await ctx.plugin(native)
}
const toolNames = () => (usesRootRegistry ? ctx.tools.getAll() : ctx.tools.schemas())
  .map(({ name }) => name)
let fixtureModel = 'chinese-decision-2b'
const probeRequests = []
const fixture = createServer(async (req, res) => {
  if (req.method === 'POST' && req.url === '/extract/v1/systemone') {
    assert.equal(req.headers.authorization, 'Bearer host-extract-offline-fixture')
    const chunks = []
    for await (const chunk of req) chunks.push(chunk)
    assert.deepEqual(JSON.parse(Buffer.concat(chunks).toString()), {
      model: 'd1.3', state: '😀Total: 12 EUR',
      questions: { total: { type: 'number', instructions: 'Read the total.', unit: 'EUR' } },
    })
    return res.writeHead(200, { 'content-type': 'application/json' })
      .end(JSON.stringify({ model: 'd1.3', answers: {
        total: { type: 'number', number: 12, unit: 'EUR', text: '12 EUR', span: [8, 14], found: 0.99 },
      } }))
  }
  const model = req.url?.startsWith('/switch/') ? fixtureModel : 'chinese-decision-0.8b'
  if (req.method === 'POST' && req.url?.endsWith('/v1/systemone')) {
    const chunks = []
    for await (const chunk of req) chunks.push(chunk)
    const request = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    const isProbe = Object.hasOwn(request.questions, 'noul')
    if (isProbe) probeRequests.push(request)
    const answers = isProbe ? {
      noul: { type: 'noul', noul: 0.9 },
      choice: { type: 'choice', choice: 'red', probabilities: { red: 0.9, blue: 0.1 } },
      score: { type: 'score', score: 0.9, probabilities: { 0: 0.1, 1: 0.9 } },
    } : { q: { type: 'noul', noul: 0.9 } }
    return res.writeHead(200, { 'content-type': 'application/json' })
      .end(JSON.stringify({ model, answers }))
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
  const decisionModels = (provider) => ctx.system1.getCatalog().operations
    .find(({ id }) => id === 'decide').providers
    .find(({ id }) => id === provider)?.models.models.map(({ id }) => id)
  const chineseModels = () => decisionModels('chinese-decision')
  assert.equal(chineseModels(), undefined)
  assert.equal(decisionModels('gemini'), undefined, 'Gemini must start disabled')
  assert.equal(decisionModels('openrouter'), undefined, 'OpenRouter must start disabled')
  assert.equal(decisionModels('sensenova'), undefined)
  assert.equal(decisionModels('hindsight'), undefined, 'Hindsight must start disabled')
  fixture.listen(0, '127.0.0.1')
  await once(fixture, 'listening')
  const fixtureURL = `http://127.0.0.1:${fixture.address().port}`
  const liquid = patches[0].insert.find(({ id }) => id === 'system1-liquid')
  liquid.config = { ...liquid.config, baseURL: `${fixtureURL}/extract`, apiKeyEnv: 'SYSTEM1_HOST_EXTRACT_FIXTURE_KEY' }
  process.env.SYSTEM1_HOST_EXTRACT_FIXTURE_KEY = 'host-extract-offline-fixture'
  chineseDecision.config = { ...chineseDecision.config, baseURL: `${fixtureURL}/switch`, model: 'chinese-decision-0.8b' }
  chineseDecision.disabled = false
  senseNova.disabled = false
  gemini.disabled = false
  patches[0].insert.find(({ id }) => id === 'system1-openrouter').disabled = false
  await ctx.loader.root.update(compose())
  await ctx.loader.await()
  assert.deepEqual(chineseModels(), ['chinese-decision'])
  const catalog = ctx.system1Settings.watch(new AbortController().signal)
  try {
    const { value } = await catalog.next()
    const models = (operationId, providerId) => value.operations.find(({ id }) => id === operationId)
      .providers.find(({ id }) => id === providerId).models.models
    assert.deepEqual(models('decide', 'sensenova').map(({ id, inputs }) => [id, inputs]),
      [['SenseNova-Decision', ['text', 'image', 'video']]])
    assert.deepEqual(models('locate', 'sensenova')[0].inputs, ['image', 'video'])
    assert.deepEqual(value.providerComponents.find(({ rowId }) => rowId === senseNova.id), {
      rowId: senseNova.id, moduleName: senseNova.name, providerId: 'sensenova',
    })
    assert.deepEqual(models('decide', 'openrouter').map(({ id }) => id), [
      'perplexity/pplx-decider-v1.3:free',
      'antdigital/lingdt-decision-fast-1.0:free',
      'perplexity/pplx-decider-flash-v1.3:free',
      'perplexity/pplx-decider-v1.3:free-image',
    ])
    assert.deepEqual(models('decide', 'openrouter').map(({ inputs }) => inputs), [['text'], ['text'], ['text', 'image'], ['text', 'image']])
    assert.deepEqual(models('decide', 'gemini').map(({ id }) => id), ['gemini-decision-2', 'gemini-decision-1'])
    assert.ok(models('decide', 'typesafe').some(({ id }) => id === 'jev-1.16.0'))
    assert.equal(models('decide', 'nace')[0].id, 'drex-max-v2')
    assert.ok(models('decide', 'nace')[0].aliases.includes('drex-max-finance'))
    assert.deepEqual(models('locate', 'nace').map(({ id }) => id), ['drex-max-locate', 'drex-max-box'])
    assert.ok(models('decide', 'liquid').some(({ id }) => id === 'd1.3'))
    assert.deepEqual(models('decide', 'liquid').filter(model => model.multiChoice).map(model => model.id),
      ['d1.2', 'd1.2-ultra', 'd1.3', 'd1.3-ultra'])
    assert.deepEqual(models('locate', 'liquid').map(({ id }) => id), ['d1.2', 'd1.2-ultra', 'd1.3', 'd1.3-ultra'])
    assert.deepEqual(models('extract', 'liquid').map(({ id }) => id), ['d1.2', 'd1.2-ultra', 'd1.3', 'd1.3-ultra'])
    assert.deepEqual(value.providerComponents?.find(({ rowId }) => rowId === chineseDecision.id), {
      rowId: chineseDecision.id,
      moduleName: chineseDecision.name,
      providerId: 'chinese-decision',
    })
  } finally {
    await catalog.return()
  }

  if (connectionDiagnostics) {
    const owner = new Peer(ctx, { principal: { kind: 'owner' } })
    const guest = new Peer(ctx, { principal: { kind: 'probe-guest' }, interactions: 'none' })
    const params = { rowId: chineseDecision.id, providerId: 'chinese-decision', model: 'chinese-decision', confirmed: true }
    const invoke = (request, peer = owner) => ctx.typertGateway.invoke({
      namespace: 'system1Settings', method: 'testConnection', args: { request }, peer,
    })
    try {
      const directory = await ctx.typertGateway.stream({
        namespace: 'system1Settings', method: 'watch', args: {}, peer: owner,
      })
      for await (const view of directory) {
        assert.equal(view.providerComponents.find(({ rowId }) => rowId === chineseDecision.id).connectionTest, true)
        break
      }
      assert.equal((await invoke(params, guest)).status, 'not_allowed')
      assert.equal((await invoke({ ...params, providerId: 'unbound' })).status, 'model_unavailable')
      await assert.rejects(invoke({ ...params, confirmed: false }), { code: 'gateway/input-invalid' })
      await assert.rejects(invoke({ ...params, endpoint: 'https://not-a-request-target.invalid' }), { code: 'gateway/input-invalid' })
      assert.equal(probeRequests.length, 0, 'Directory reads and rejected probes must not submit Decision requests')
      const result = await invoke(params)
      assert.equal(result.status, 'ok')
      assert.equal(result.model, 'chinese-decision')
      assert.equal(result.reportedModel, fixtureModel)
      assert.equal(result.credential, 'not_required')
      assert.equal(result.costUsd, undefined)
      assert.ok(Number.isFinite(result.durationMs))
      assert.deepEqual(result.questions, [
        { primitive: 'noul', status: 'ok' },
        { primitive: 'choice', status: 'ok' },
        { primitive: 'multi_choice', status: 'unsupported' },
        { primitive: 'score', status: 'ok' },
        { primitive: 'box', status: 'unsupported' },
      ])
      assert.equal(probeRequests.length, 1)
      assert.deepEqual(Object.keys(probeRequests[0]).sort(), ['questions', 'state'])
      assert.deepEqual(Object.keys(probeRequests[0].questions).sort(), ['choice', 'noul', 'score'])
      assert.equal((await invoke(params)).status, 'busy')
      assert.equal(probeRequests.length, 1, 'A repeated request must not bypass the probe cooldown')
      console.log(`DSH ${manifest.version} real Gateway: owner, non-owner, invalid request, saved binding, synthetic request, and rate gate passed.`)
    } finally {
      await Promise.all([owner.dispose(), guest.dispose()])
    }
  }

  // Use the Host's SettingsForms validation/readback, with an in-memory profile
  // editor to exercise the same mutations without touching the user's desktop.
  const { SettingsForms } = await import(
    pathToFileURL(hostBaseRequire.resolve('@deepseek-ai/dsh-settings')).href
  )
  const ollama = patches[0].insert.find(({ id }) => id === 'system1-ollama')
  const omai = patches[0].insert.find(({ id }) => id === 'system1-omai')
  const editable = new Map([system1Entry, chineseDecision, ollama, omai, hindsight].map((row) => [
    row.id, { row, inherited: { ...row.config }, override: {} },
  ]))
  ollama.disabled = false
  omai.disabled = false
  hindsight.disabled = false
  await ctx.loader.root.update(compose())
  await ctx.loader.await()
  const entries = () => [...ctx.loader.entries()].filter((entry) => editable.has(entry.options.id))
  ctx.reflect.provide('profileContext', { home: fileURLToPath(new URL('../../.scratch/fixture-profile/', import.meta.url)) })
  ctx.reflect.provide('configEditor', {
    entries,
    configuration: () => entries().map((entry) => {
      const { inherited, override } = editable.get(entry.options.id)
      return { entry, inherited, override }
    }),
    async edit(entry, mutate) {
      const state = editable.get(entry.options.id)
      const next = mutate(state.row.config, state.inherited)
      state.override = Object.fromEntries(Object.entries(next).filter(([key, value]) => value !== state.inherited[key]))
      state.row.config = { ...state.inherited, ...state.override }
      await ctx.loader.root.update(compose())
      await ctx.loader.await()
    },
  })
  await ctx.plugin(SettingsForms)
  const form = (id = chineseDecision.id) => ctx.settings.describe().find(({ ns }) => ns === id)
  const setField = (key, value) => ({ op: 'set', path: [key], value })
  const changeCatalog = async (id, field, value) => {
    let changed = false
    const unsubscribe = ctx.system1.subscribeCatalog(() => { changed = true })
    try {
      await ctx.settings.mutate(id, [setField(field, value)], form(id).revision)
      assert.ok(changed, `${id}.${field} did not notify live catalog subscribers`)
    } finally {
      unsubscribe()
    }
  }
  assert.deepEqual(decisionModels('ollama'), ['tev1:0.8b'])
  assert.equal(form(ollama.id).value.timeoutMs, 180_000)
  for (const model of ['laya:322m-multilingual-bf16', 'd3:2b-q8_0',
    'nimble:9b-q4_K_M', 'clef-flash-local:9b-q8_0']) {
    await changeCatalog(ollama.id, 'model', model)
    assert.equal(form(ollama.id).value.model, model)
    assert.deepEqual(decisionModels('ollama'), [model])
  }
  assert.deepEqual(decisionModels('omai'), ['vlx-decide-1.0-2b'])
  await changeCatalog(omai.id, 'model', 'vlx-decide-1.0-27b')
  assert.equal(form(omai.id).value.model, 'vlx-decide-1.0-27b')
  assert.deepEqual(decisionModels('omai'), ['vlx-decide-1.0-27b'])
  assert.deepEqual(decisionModels('hindsight'), ['hs-decide-1-flash'])
  assert.equal(form(hindsight.id).value.baseURL, 'http://127.0.0.1:18897')
  const decideChinese = (model) => ctx.system1.decide({
    state: 'The customer requests a refund.',
    questions: { q: { type: 'noul', instructions: 'Did the customer ask for a refund?' } },
    model: { provider: 'chinese-decision', model },
  })
  async function assertExecuted(model, route = 'chinese-decision') {
    const result = await decideChinese(route)
    assert.deepEqual(result.meta.executed, { provider: 'chinese-decision', model }, JSON.stringify(result))
    assert.equal(result.answers.q.status, 'ok', JSON.stringify(result))
  }
  assert.equal(form().value.model, undefined, 'A legacy manual checkpoint is not editable or used.')
  await assertExecuted('chinese-decision-2b')
  fixtureModel = 'chinese-decision-4b'
  await assertExecuted('chinese-decision-4b')
  await assertExecuted('chinese-decision-4b', 'chinese-decision-auto')
  await assertExecuted('chinese-decision-4b', 'chinese-decision-2b')
  assert.deepEqual(chineseModels(), ['chinese-decision'])
  const baseURL = chineseDecisionURL ?? fixtureURL
  await ctx.settings.mutate(chineseDecision.id, [
    setField('baseURL', baseURL), setField('timeoutMs', 15_000),
  ], form().revision)
  assert.equal(form().value.baseURL, baseURL)
  assert.equal(form().value.timeoutMs, 15_000)
  assert.deepEqual(chineseModels(), ['chinese-decision'])
  await assertExecuted('chinese-decision-0.8b')
  if (chineseDecisionURL) console.log('Executed a real Chinese Decision 0.8B server through the installed host.')
  const cancelled = await ctx.system1.decide({
    state: 'fixture',
    questions: { q: { type: 'noul', instructions: 'yes?' } },
    signal: AbortSignal.abort(),
  })
  assert.equal(
    cancelled.answers.q.status === 'error' ? cancelled.answers.q.error.code : undefined,
    'cancelled',
  )
  for (const provider of ['typesafe', 'laya', 'nace', 'cloudflare', 'meragpt', 'liquid', 'chinese-decision', 'sensenova']) {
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
    toolNames(),
    ['system1_decide'],
    'The agent tool component did not register system1_decide.',
  )
  async function executeTool({ callId, name, arguments: args, signal }) {
    if (!usesRootRegistry && !usesBatchExecutor)
      return ctx.tools.execute({ callId, name, arguments: args, signal })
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
  // Exercise live registration through the host settings service. A text request
  // on the image-only route must be skipped before credential lookup or I/O.
  const locate = { enabled: true, agentEnabled: true, defaultModel: { provider: 'nace', model: 'drex-max-box' } }
  await changeCatalog(system1Entry.id, 'operations', { locate })
  assert.deepEqual(toolNames().sort(), ['system1_decide', 'system1_locate'])
  const locateCall = await executeTool({
    callId: 'host-probe-locate',
    name: 'system1_locate',
    arguments: { source: { type: 'text', text: 'fixture' }, instructions: 'Find fixture.' },
    signal: new AbortController().signal,
  })
  assert.equal(locateCall.isError, false, JSON.stringify(locateCall))
  assert.equal(locateCall.value.reason, 'no_applicable_model')
  assert.equal(locateCall.value.meta.attempts[0].kind, 'skipped')
  const extract = { enabled: true, agentEnabled: true, defaultModel: { provider: 'liquid', model: 'd1.3' } }
  await changeCatalog(system1Entry.id, 'operations', { locate, extract })
  assert.deepEqual(toolNames().sort(), ['system1_decide', 'system1_extract', 'system1_locate'])
  const extractCall = await executeTool({
    callId: 'host-probe-extract',
    name: 'system1_extract',
    arguments: { text: '😀Total: 12 EUR', fields: { total: { type: 'number', instructions: 'Read the total.', unit: 'EUR' } } },
    signal: new AbortController().signal,
  })
  assert.equal(extractCall.isError, false, JSON.stringify(extractCall))
  assert.equal(extractCall.value.status, 'ok')
  assert.deepEqual(extractCall.value.fields.total.answer, {
    type: 'number', value: 12, unit: 'EUR',
    evidence: { text: '12 EUR', start: 8, end: 14 }, presenceProbability: 0.99,
  })
  assert.deepEqual(extractCall.value.meta.executed, extract.defaultModel)
  await changeCatalog(system1Entry.id, 'operations', { locate: { ...locate, agentEnabled: false } })
  assert.deepEqual(toolNames(), ['system1_decide'])
  agentTool.disabled = true
  await ctx.loader.root.update(compose())
  await ctx.loader.await()
  assert.deepEqual(toolNames(), [], 'Disabling the tool component must unregister its tool.')
  assert.ok(ctx.system1, 'Disabling the tool must leave the service mounted.')
  agentTool.disabled = false
  await ctx.loader.root.update(compose())
  await ctx.loader.await()
  assert.deepEqual(toolNames(), ['system1_decide'], 'Re-enabling the tool must register it again.')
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
    `Installed dsh ${manifest.version} loader mounted the service and bundled providers; provider settings, Decision fallback, Locate routing and Extract tool execution passed.`,
  )
  await ctx.loader.root.stop()
  assert.equal(ctx.get('system1'), undefined)
  assert.deepEqual(toolNames(), [])
} finally {
  delete process.env.SYSTEM1_HOST_EXTRACT_FIXTURE_KEY
  await fiber.dispose()
  if (fixture.listening) await new Promise((resolve) => fixture.close(resolve))
}
