import { z } from 'zod'
import { extractOperation } from '../../contracts/extract.js'
import type { ExtractCapabilities, ExtractFieldResult, ExtractInput, ExtractOutput, ExtractValue } from '../../contracts/extract.js'
import type { DecisionError } from '../../contracts/error.js'
import type { OperationImplementation } from '../../contracts/operation.js'
import { createJsonPost, invalidProviderResponse } from '../http.js'
import type { LiquidOptions } from './adapter.js'
import {
  LIQUID_BASE_URL, LIQUID_MAX_BODY_BYTES, LIQUID_MAX_QUESTION_TEXT_BYTES, LIQUID_MODELS, LIQUID_TIMEOUT_MS,
} from './models.js'

const name = 'Liquid AI'
const point = z.number().int().nonnegative()
const common = {
  text: z.string().min(1).nullable(),
  span: z.tuple([point, point]).nullable(),
  found: z.number().min(0).max(1),
}
const field = z.discriminatedUnion('type', [
  z.object({ ...common, type: z.literal('text') }),
  z.object({ ...common, type: z.literal('date'), date: z.string().nullable() }),
  z.object({ ...common, type: z.literal('number'), number: z.number().nullable(), unit: z.string().nullable().optional() }),
])
const response = z.object({ model: z.string().min(1), answers: z.record(z.string(), z.unknown()) })

export function createLiquidExtractProvider(
  options: LiquidOptions = {},
): OperationImplementation<ExtractInput, ExtractOutput, ExtractCapabilities> {
  const post = createJsonPost({
    providerName: name,
    defaultBaseURL: options.baseURL ?? LIQUID_BASE_URL,
    resolveApiKey: options.resolveApiKey ?? (() => options.apiKey),
    ...(options.resolveBaseURL ? { resolveBaseURL: options.resolveBaseURL } : {}),
    ...(options.fetch ? { fetch: options.fetch } : {}),
  })
  return {
    version: extractOperation.version,
    models: {
      kind: 'fixed',
      models: LIQUID_MODELS.map(({ id }) => ({
        id,
        inputs: ['text'],
        capabilities: { fieldTypes: ['text', 'number', 'date'], checkInput: (input) => checkInput(input, id) },
      })),
    },
    timeoutMs: () => options.resolveTimeoutMs?.() ?? options.timeoutMs ?? LIQUID_TIMEOUT_MS,
    async execute(input, { model, signal }) {
      const raw = await post('/v1/systemone', () => ({ body: wireBody(input, model) }), signal)
      const parsed = response.safeParse(raw)
      if (!parsed.success) throw invalidProviderResponse(name)
      const fields = Object.fromEntries(Object.keys(input.fields).flatMap<readonly [string, ExtractFieldResult]>((id) => {
        if (!Object.hasOwn(parsed.data.answers, id)) return []
        const answer = readField(parsed.data.answers[id])
        return answer ? [[id, { status: 'ok', answer }]] : []
      }))
      return { model: parsed.data.model, result: { fields } }
    },
  }
}

function readField(raw: unknown): ExtractValue | undefined {
  const parsed = field.safeParse(raw)
  if (!parsed.success) return undefined
  const { type, text, span, found } = parsed.data
  if ((text === null) !== (span === null)) return undefined
  const common = {
    presenceProbability: found,
    ...(text !== null && span ? { evidence: { text, start: span[0], end: span[1] } } : {}),
  }
  if (type === 'text') return { ...common, type, value: text }
  if (type === 'date') return { ...common, type, value: parsed.data.date }
  return { ...common, type, value: parsed.data.number, ...(parsed.data.unit ? { unit: parsed.data.unit } : {}) }
}

function wireBody(input: ExtractInput, model: string) {
  return { model, state: input.text, questions: input.fields }
}

function checkInput(input: ExtractInput, model: string): DecisionError | undefined {
  const fields = Object.values(input.fields)
  if (fields.length > 128)
    return { code: 'limit_exceeded', message: 'Liquid AI Extract supports up to 128 fields per request.' }
  const sourceBytes = Buffer.byteLength(input.text)
  if (fields.some((field) => sourceBytes + Buffer.byteLength(field.instructions) +
    (field.type === 'number' && field.unit !== undefined ? Buffer.byteLength(field.unit) : 0) > LIQUID_MAX_QUESTION_TEXT_BYTES))
    return { code: 'limit_exceeded', message: 'Liquid AI Extract exceeds 250,000 bytes of text for one field.' }
  if (Buffer.byteLength(JSON.stringify(wireBody(input, model))) >= LIQUID_MAX_BODY_BYTES)
    return { code: 'limit_exceeded', message: 'Liquid AI requires an encoded request body under 4.5 MB.' }
}
