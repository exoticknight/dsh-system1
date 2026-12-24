import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { once } from 'node:events'
import { createServer, type Server } from 'node:http'
import { test } from 'node:test'
import { promisify } from 'node:util'
import { Context } from '@deepseek-ai/cordis'
import System1Service, { decideOperation, locateOperation } from '../../src/index.js'
import { System1ProviderError } from '../../src/contracts/error.js'
import type { ProviderRequest } from '../../src/contracts/provider.js'
import { System1Engine } from '../../src/core/engine.js'
import * as Plugin from '../../src/providers/sensenova/index.js'
import {
  createSenseNovaLocateProvider, createSenseNovaProvider, normalizeSenseNovaBaseURL,
  SENSENOVA_BASE_URL, SENSENOVA_DEFAULT_TIMEOUT_MS, SENSENOVA_MODEL_ID,
} from '../../src/providers/sensenova/index.js'

const model = { provider: 'sensenova', model: SENSENOVA_MODEL_ID }
const image = { mediaType: 'image/png', data: 'iVBORw0KGgo=' } as const
const video = { mediaType: 'video/mp4', data: 'ZmFrZS1tcDQ=' } as const
const context = { model: model.model, requestId: 'fixture', signal: new AbortController().signal }
const request = { ...context, state: 'Fixture state.', questions: { q: { type: 'noul', instructions: 'Is this valid?' } } } as const
const bbox = {
  type: 'bbox', image: 0, coordinate_format: 'normalized_xyxy',
  bbox: { x1: 0.1, y1: 0.2, x2: 0.3, y2: 0.4 },
  confidence: 0.85, confidence_type: 'predicted_iou',
}
const box = { left: 0.1, top: 0.2, right: 0.3, bottom: 0.4 }
const noul = (value: number) => ({ type: 'noul', noul: value })

function fixture(
  respond: (body: Record<string, unknown>, init?: RequestInit) => Response,
  baseURL = SENSENOVA_BASE_URL,
) {
  const calls: Record<string, unknown>[] = []
  const fetch: typeof globalThis.fetch = async (url, init) => {
    assert.equal(url, `${baseURL}/v1/decisions`)
    assert.equal(init?.method, 'POST')
    assert.equal(init?.redirect, 'error')
    const headers = new Headers(init?.headers)
    assert.equal(headers.get('content-type'), 'application/json')
    assert.equal(headers.get('authorization'), null)
    const body = JSON.parse(String(init?.body)) as Record<string, unknown>
    assert.equal(body.model, model.model)
    calls.push(body)
    return respond(body, init)
  }
  return { fetch, calls }
}

function reply(answers: Record<string, unknown>) {
  return Response.json({ model: model.model, answers, usage: { input_tokens: 21, output_tokens: 0 } })
}

function hasError(code: string) {
  return (error: unknown) => error instanceof System1ProviderError && error.detail.code === code
}

test('SenseNova handles a structured text batch and preserves reported model and token usage', async (t) => {
  const input = {
    state: { department: 'support' },
    questions: {
      active: { type: 'noul', instructions: 'Is support active?' },
      route: { type: 'choice', instructions: 'Choose a route.', criteria: { a: null, b: 'Billing' } },
      urgency: { type: 'score', instructions: 'Rate urgency.', criteria: ['Routine', { threshold: 'Urgent' }] },
    },
  } as const
  const { fetch, calls } = fixture(() => reply({
    active: noul(0.8),
    route: { type: 'choice', choice: 'b', probabilities: { a: 0.2, b: 0.8 }, confidence: 0.6 },
    urgency: {
      type: 'score', score: 0.25, legend: { '0': 'Routine', '1': { threshold: 'Urgent' } },
      probabilities: { '0': 0.75, '1': 0.25 }, confidence: 0.5,
    },
  }))
  const engine = new System1Engine({ defaultModel: model })
  t.after(() => engine.dispose())
  const decide = createSenseNovaProvider({ fetch })
  assert.equal(decide.timeoutMs(), SENSENOVA_DEFAULT_TIMEOUT_MS)
  engine.registerImplementation(decideOperation, model.provider, decide)
  const result = await engine.decide(input)
  assert.deepEqual(calls, [{ model: model.model, ...input }])
  assert.deepEqual(result.answers, {
    active: { status: 'ok', answer: { type: 'noul', probabilityTrue: 0.8 } },
    route: { status: 'ok', answer: {
      type: 'choice', value: 'b', probabilities: { a: 0.2, b: 0.8 }, confidence: 0.6,
    } },
    urgency: { status: 'ok', answer: {
      type: 'score', value: 0.25, levels: input.questions.urgency.criteria, probabilities: [0.75, 0.25], confidence: 0.5,
    } },
  })
  assert.deepEqual(result.meta.executed, model)
  assert.deepEqual(result.meta.usage, { inputTokens: 21, outputTokens: 0 })
  assert.equal(result.meta.approximate, undefined)
})

test('SenseNova adapts independent Multi Choice options in one batch and keeps malformed siblings isolated', async () => {
  const { fetch, calls } = fixture(({ questions }) => {
    const wire = questions as Record<string, { type: string; instructions: string }>
    const ids = Object.keys(wire)
    assert.equal(ids.length, 6)
    assert.ok(Object.values(wire).every(({ type }) => type === 'noul'))
    const byOption = (key: string) => ids.find((id) => wire[id]!.instructions.includes(`Option ID: "${key}"`))!
    assert.notEqual(byOption('a'), '_dsh_noul_0')
    assert.match(wire[byOption('c')]!.instructions, /Option description: C description/u)
    return reply({
      _dsh_noul_0: noul(0.26),
      [byOption('a')]: noul(0.5),
      [byOption('b')]: noul(0.92),
      [byOption('c')]: noul(0.12),
      [byOption('d')]: noul(0.8),
      // No answer for the second option of the second Multi Choice.
    })
  })
  const result = await createSenseNovaProvider({ fetch }).evaluate({
    ...request,
    questions: {
      _dsh_noul_0: request.questions.q,
      valid: { type: 'multi_choice', instructions: 'Which apply?', criteria: { a: null, b: 'B', c: 'C description' } },
      missing: { type: 'multi_choice', instructions: 'Which apply?', criteria: { d: 'D', e: 'E' } },
    },
  }, context.signal)
  assert.equal(calls.length, 1)
  assert.equal(result.approximate, true)
  assert.deepEqual(result.answers.valid, { status: 'ok', answer: {
    type: 'multi_choice', values: ['a', 'b'], probabilities: { a: 0.5, b: 0.92, c: 0.12 },
  } })
  assert.deepEqual(result.answers._dsh_noul_0, { status: 'ok', answer: { type: 'noul', probabilityTrue: 0.26 } })
  assert.equal((result.answers.missing as { error: { code: string } }).error.code, 'invalid_response')
})

test('SenseNova sends image Decision and Locate over native inline media and converts the box once', async () => {
  const { fetch, calls } = fixture(({ questions }) => reply({
    q: bbox, ...((questions as Record<string, unknown>).valid ? { valid: noul(0.9) } : {}),
  }))
  const decide = createSenseNovaProvider({ fetch })
  const input = { ...request, state: null, images: [image], questions: {
    q: { type: 'box', instructions: { object: 'red parcel' } },
    valid: { type: 'noul', instructions: 'Is it red?', criteria: { true: 'Red parcel' } },
  } } as const
  const result = await decide.evaluate(input, context.signal)
  const locate = await createSenseNovaLocateProvider({ fetch }).execute({
    source: { type: 'image', image }, instructions: 'red parcel',
  }, context)
  assert.deepEqual(calls.map(({ images, videos }) => [images, videos]), [
    [['data:image/png;base64,iVBORw0KGgo='], undefined],
    [['data:image/png;base64,iVBORw0KGgo='], undefined],
  ])
  assert.deepEqual(calls[0]?.questions, {
    q: { type: 'bbox', image: 0, instructions: '{"object":"red parcel"}' },
    valid: { type: 'noul', instructions: 'Is it red?', criteria: { true: 'Red parcel', false: 'No' } },
  })
  assert.equal(calls[0]?.state, 'null')
  assert.deepEqual(result.answers.q, { status: 'ok', answer: { type: 'box', box, confidence: 0.85 } })
  assert.deepEqual(locate, { model: model.model, result: { matches: [{ ...box, locationConfidence: 0.85 }] } })
})

test('SenseNova maps video Decision and Locate with uploaded bytes and source-relative seconds', async (t) => {
  const temporal = {
    type: 'temporal_grounding', video: 0, unit: 'seconds', segment: [0, 5.125], duration: 8,
    confidence: 0.72, confidence_type: 'predicted_temporal_iou',
  }
  const { fetch, calls } = fixture(({ questions }) => reply({
    q: (questions as Record<string, { type: string }>).q?.type === 'noul' ? noul(0.8) : temporal,
  }))
  const engine = new System1Engine({ defaultModel: model, operations: { locate: { defaultModel: model } } })
  t.after(() => engine.dispose())
  engine.registerImplementation(decideOperation, model.provider, createSenseNovaProvider({ fetch }))
  engine.operations.registry.registerOperation(locateOperation)
  engine.registerImplementation(locateOperation, model.provider, createSenseNovaLocateProvider({ fetch }))
  const decision = await engine.decide({ state: request.state, questions: request.questions, videos: [video] })
  assert.equal(decision.answers.q.status, 'ok')
  const locate = await engine.run(locateOperation, { source: { type: 'video', video }, instructions: 'Find the event.' })
  assert.equal(locate.status, 'ok')
  if (locate.status === 'ok') {
    assert.deepEqual(locate.value.matches, [{ startSeconds: 0, endSeconds: 5.125, locationConfidence: 0.72 }])
    assert.deepEqual(locate.meta.executed, model)
  }
  assert.deepEqual(calls.map(({ videos, images }) => [videos, images]), [
    [[{ data: 'data:video/mp4;base64,ZmFrZS1tcDQ=' }], undefined],
    [[{ data: 'data:video/mp4;base64,ZmFrZS1tcDQ=' }], undefined],
  ])
  assert.deepEqual(calls[1]?.questions, {
    q: { type: 'temporal_grounding', video: 0, instructions: 'Find the event.' },
  })
})

test('SenseNova checks deployment URL, media combinations and expanded count before local I/O', async () => {
  assert.equal(normalizeSenseNovaBaseURL(' http://127.0.0.2:18777/ '), 'http://127.0.0.2:18777')
  assert.equal(normalizeSenseNovaBaseURL('https://[::1]:12345'), 'https://[::1]:12345')
  assert.equal(normalizeSenseNovaBaseURL('http://localhost'), 'http://localhost')
  const denied = [
    'https://remote.test', 'http://localhost.remote.test', 'http://user:secret@localhost', 'http://localhost/v1',
    'http://localhost?', 'http://localhost#', 'http://localhost\\remote.test', 'file://localhost',
  ]
  let calls = 0
  const fetch: typeof globalThis.fetch = async () => { calls++; return reply({ q: noul(0.8) }) }
  for (const baseURL of denied) {
    assert.equal(normalizeSenseNovaBaseURL(baseURL), undefined)
    await assert.rejects(createSenseNovaProvider({ baseURL, fetch }).evaluate(request, context.signal), hasError('unavailable'))
  }
  const decide = createSenseNovaProvider({ fetch })
  const choice = { type: 'choice', instructions: 'Which one?', criteria: { only: null } } as const
  const many = { type: 'multi_choice', instructions: 'Which apply?', criteria: Object.fromEntries(
    Array.from({ length: 129 }, (_, index) => [`option-${index}`, null]),
  ) } as const
  const inputs: Array<[Partial<ProviderRequest>, string]> = [
    [{ images: [image], videos: [video] }, 'unsupported'],
    [{ images: [image], questions: { q: choice } }, 'unsupported'],
    [{ images: [image, image], questions: { q: { type: 'box', instructions: 'What?' } } }, 'unsupported'],
    [{ videos: [{ ...video, mediaType: 'video/webm' }] }, 'unsupported'],
    [{ questions: { first: many, second: many } }, 'limit_exceeded'],
  ]
  for (const [rejected, code] of inputs)
    await assert.rejects(decide.evaluate({ ...request, ...rejected }, context.signal), hasError(code))
  assert.equal(calls, 0)
})

test('SenseNova rejects model mismatches, invalid temporal intervals, and sanitizes HTTP diagnostics', async () => {
  const wrongModel = createSenseNovaProvider({ fetch: async () => Response.json({ model: 'other', answers: { q: noul(0.8) } }) })
  await assert.rejects(wrongModel.evaluate(request, context.signal), hasError('invalid_response'))

  const { fetch } = fixture(() => reply({ q: { type: 'temporal_grounding', duration: 3, segment: [1, 4] } }))
  const locate = createSenseNovaLocateProvider({ fetch })
  await assert.rejects(locate.execute({ source: { type: 'video', video }, instructions: 'When?' }, context),
    hasError('invalid_response'))

  const tooBig = createSenseNovaProvider({
    fetch: async () => Response.json({ detail: 'private path' }, { status: 413 }),
  })
  await assert.rejects(tooBig.evaluate(request, context.signal), (error: unknown) => {
    assert.ok(error instanceof System1ProviderError)
    assert.equal(error.detail.code, 'limit_exceeded')
    assert.equal(error.detail.httpStatus, 413)
    assert.doesNotMatch(error.message, /private path/u)
    return true
  })
})

test('SenseNova accepts the Safetensors FP32 duration endpoint without returning an out-of-range match', async () => {
  const duration = 7.3
  const { fetch } = fixture(() => reply({
    q: { type: 'temporal_grounding', duration, segment: [1, Math.fround(duration)] },
  }))
  const result = await createSenseNovaLocateProvider({ fetch }).execute({
    source: { type: 'video', video }, instructions: 'When?',
  }, context)
  assert.deepEqual(result.result.matches, [{ startSeconds: 1, endSeconds: duration }])
})

test('SenseNova does not let Decision forward data after local URL or authorization errors', async (t) => {
  let localCalls = 0
  let fallbackCalls = 0
  const fail = (httpStatus: number) => async () => {
    localCalls++
    return new Response(null, { status: httpStatus })
  }
  for (const outcome of ['invalid-url', 401, 403] as const) {
    const engine = new System1Engine({ defaultModel: model, fallbackModels: [{ ...model, provider: 'fallback' }] })
    t.after(() => engine.dispose())
    engine.registerImplementation(decideOperation, model.provider, createSenseNovaProvider(outcome === 'invalid-url'
      ? { baseURL: 'https://remote.test', fetch: fail(500) } : { fetch: fail(outcome) }))
    engine.registerImplementation(decideOperation, 'fallback', createSenseNovaProvider({
      fetch: async () => {
        fallbackCalls++
        return reply({ q: noul(0.9) })
      },
    }))
    const result = await engine.run(decideOperation, {
      state: request.state, questions: request.questions, images: [image],
    })
    assert.equal(result.status, 'error')
    assert.deepEqual(result.meta.attempts.map(({ provider, kind }) => [provider, kind]), [
      [model.provider, outcome === 'invalid-url' ? 'skipped' : 'executed'],
    ])
  }
  assert.equal(localCalls, 2)
  assert.equal(fallbackCalls, 0)
})

test('SenseNova sends media directly even when the Node process has environment proxying enabled', async (t) => {
  const localCalls: { path: string | undefined; host: string | undefined; body: string }[] = []
  const local = createServer((req, res) => {
    let body = ''
    req.setEncoding('utf8').on('data', (chunk: string) => { body += chunk }).on('end', () => {
      localCalls.push({ host: req.headers.host, path: req.url, body })
      if (body.includes('Send a redirect.')) {
        res.writeHead(307, { Location: '/must-not-follow' }).end()
      } else {
        res.writeHead(200, { 'Content-Type': 'application/json' })
          .end(JSON.stringify({ model: model.model, answers: { q: noul(0.8) } }))
      }
    })
  })
  const proxyCalls: Array<string | undefined> = []
  const proxy = createServer((req, res) => {
    proxyCalls.push(req.method)
    res.end('environment proxy control')
  })
  proxy.on('connect', (req, socket) => {
    proxyCalls.push(req.method)
    socket.end('HTTP/1.1 502 Bad Gateway\r\nContent-Length: 0\r\nConnection: close\r\n\r\n')
  })
  for (const server of [local, proxy]) t.after(() => { server.closeAllConnections(); server.close() })
  const localPort = await listenLocal(local)
  const proxyURL = `http://127.0.0.1:${await listenLocal(proxy)}`
  const useProxyFlag = process.allowedNodeEnvironmentFlags.has('--use-env-proxy')
  const entryURL = new URL('../../src/providers/sensenova/index.js', import.meta.url).href
  await promisify(execFile)(process.execPath, [
    ...(useProxyFlag ? ['--use-env-proxy'] : []),
    '--input-type=module', '--eval', `
      import assert from 'node:assert/strict'
      import dns from 'node:dns'
      import { syncBuiltinESMExports } from 'node:module'
      import { createSenseNovaProvider } from ${JSON.stringify(entryURL)}
      dns.lookup = () => { throw new Error('A loopback request must not use DNS lookup.') }
      syncBuiltinESMExports()
      if (${useProxyFlag}) {
        const control = await fetch('http://127.0.0.1:${localPort}/control', {
          signal: AbortSignal.timeout(3_000),
        }).catch((error) => {
          assert.equal(error.name, 'TypeError')
        })
        if (control) assert.equal(await control.text(), 'environment proxy control')
      }
      const signal = new AbortController().signal
      const input = ${JSON.stringify({ model: model.model, requestId: 'local', state: 'fixture', images: [image], questions: request.questions })}
      const result = await createSenseNovaProvider({ baseURL: 'http://localhost:${localPort}' }).evaluate(input, signal)
      assert.equal(result.answers.q.answer.probabilityTrue, 0.8)
      await assert.rejects(
        createSenseNovaProvider({ baseURL: 'http://127.0.0.1:${localPort}' }).evaluate(
          { ...input, questions: { q: { type: 'noul', instructions: 'Send a redirect.' } } }, signal),
        (error) => error.detail.httpStatus === 307 && error.disposition === 'do-not-forward',
      )
    `,
  ], {
    timeout: 15_000,
    env: {
      ...process.env,
      NODE_USE_ENV_PROXY: '1',
      HTTP_PROXY: proxyURL, http_proxy: proxyURL,
      HTTPS_PROXY: proxyURL, https_proxy: proxyURL,
      NO_PROXY: '', no_proxy: '',
    },
  })
  // The ordinary fetch positive control uses the proxy; neither media request does.
  if (useProxyFlag) {
    assert.equal(proxyCalls.length, 1)
    assert.ok(proxyCalls[0] === 'GET' || proxyCalls[0] === 'CONNECT')
  } else {
    assert.deepEqual(proxyCalls, [])
  }
  assert.deepEqual(localCalls.map(({ path, host }) => ({ path, host })), [
    { path: '/v1/decisions', host: `localhost:${localPort}` },
    { path: '/v1/decisions', host: `127.0.0.1:${localPort}` },
  ])
  assert.deepEqual(JSON.parse(localCalls[0]!.body).images, ['data:image/png;base64,iVBORw0KGgo='])
})

async function listenLocal(server: Server): Promise<number> {
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  assert.ok(address && typeof address !== 'string')
  return address.port
}

test('the SenseNova Cordis entry registers the configured ID with Decision and image/video Locate', async (t) => {
  const ctx = new Context()
  const service = await ctx.plugin(System1Service, {})
  t.after(async () => { await service.dispose() })
  const provider = await ctx.plugin(Plugin, { id: 'decision-local' })
  t.after(async () => { await provider.dispose() })
  const operations = ctx.system1.getCatalog().operations
  const providerModels = (id: string) => operations.find((op) => op.id === id)?.providers
    .find(({ id }) => id === 'decision-local')?.models
  assert.deepEqual(providerModels('decide'), { kind: 'fixed', models: [{
    id: model.model, inputs: ['text', 'image', 'video'], multiChoice: true,
  }] })
  assert.deepEqual(providerModels('locate'), { kind: 'fixed', models: [{
    id: model.model, inputs: ['image', 'video'],
  }] })
})
