import { z } from 'zod'
import { errorSchema, safeIdSchema } from '../core/validation.js'
import type { DecisionError } from './error.js'
import { utf16Boundaries } from './locate.js'
import { defineOperation } from './operation.js'
import type { OperationMeta, OperationResult } from './operation.js'

export type ExtractField =
  | { readonly type: 'text' | 'date'; readonly instructions: string }
  | { readonly type: 'number'; readonly instructions: string; readonly unit?: string | undefined }
export type ExtractFields = Readonly<Record<string, ExtractField>>
export interface ExtractInput<F extends ExtractFields = ExtractFields> {
  readonly text: string
  readonly fields: F
}
interface ExtractEvidence {
  readonly text: string
  /** Half-open Unicode code point range in the exact source text. */
  readonly start: number
  readonly end: number
}
interface ExtractionContext {
  readonly evidence?: ExtractEvidence | undefined
  readonly presenceProbability?: number | undefined
}
export type ExtractValue<K extends ExtractField['type'] = ExtractField['type']> = ExtractionContext & (
  K extends 'number'
    ? { readonly type: 'number'; readonly value: number | null; readonly unit?: string | undefined }
    : { readonly type: K; readonly value: string | null }
)
export type ExtractFieldResult<K extends ExtractField['type'] = ExtractField['type']> =
  | { readonly status: 'ok'; readonly answer: ExtractValue<K> }
  | { readonly status: 'error'; readonly error: DecisionError }
export interface ExtractOutput<F extends ExtractFields = ExtractFields> {
  readonly fields: { readonly [K in keyof F]: ExtractFieldResult<F[K]['type']> }
}
export type ExtractResult<F extends ExtractFields = ExtractFields> =
  | ({ readonly status: 'ok'; readonly meta: OperationMeta } & ExtractOutput<F>)
  | Extract<OperationResult<ExtractOutput>, { status: 'error' }>
export interface ExtractCapabilities {
  readonly fieldTypes: readonly ExtractField['type'][]
  readonly checkInput?: (input: ExtractInput) => DecisionError | undefined
}

const nonblank = z.string().refine((value) => value.trim().length > 0)
const fieldSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('text'), instructions: nonblank }),
  z.strictObject({ type: z.literal('date'), instructions: nonblank }),
  z.strictObject({ type: z.literal('number'), instructions: nonblank, unit: nonblank.optional() }),
])
const inputSchema = z.strictObject({
  text: z.string().min(1),
  fields: z.record(safeIdSchema, fieldSchema).refine((fields) => Object.keys(fields).length > 0),
})
const context = {
  evidence: z.strictObject({
    text: z.string().min(1),
    start: z.number().int().nonnegative(),
    end: z.number().int().positive(),
  }).optional(),
  presenceProbability: z.number().min(0).max(1).optional(),
}
const answer = z.discriminatedUnion('type', [
  z.strictObject({ ...context, type: z.literal('text'), value: z.string().min(1).nullable() }),
  z.strictObject({ ...context, type: z.literal('date'), value: z.iso.date().nullable() }),
  z.strictObject({ ...context, type: z.literal('number'), value: z.number().nullable(), unit: nonblank.optional() }),
])
const fieldResult = z.discriminatedUnion('status', [
  z.strictObject({ status: z.literal('ok'), answer }),
  z.strictObject({ status: z.literal('error'), error: errorSchema }),
])
const outputSchema = z.strictObject({ fields: z.record(safeIdSchema, z.unknown()) })
const invalidField = (): ExtractFieldResult => ({
  status: 'error',
  error: { code: 'invalid_response', message: 'Missing or invalid extracted value or source evidence.' },
})

function parseOutput(raw: unknown, input: ExtractInput): ExtractOutput {
  const { fields } = outputSchema.parse(raw)
  const offsets = utf16Boundaries(input.text)
  const checked = Object.entries(input.fields).map(([id, field]) => [
    id, readResult(Object.hasOwn(fields, id) ? fields[id] : undefined, field, input.text, offsets),
  ] as const)
  if (!checked.some(([, result]) => result !== undefined))
    throw new Error('Provider returned no usable extraction fields.')
  return { fields: Object.fromEntries(checked.map(([id, result]) => [id, result ?? invalidField()])) }
}

function readResult(raw: unknown, field: ExtractField, source: string, offsets: readonly number[]): ExtractFieldResult | undefined {
  const parsed = fieldResult.safeParse(raw)
  if (!parsed.success) return undefined
  if (parsed.data.status === 'error') return parsed.data
  const { answer: value } = parsed.data
  if (value.type !== field.type || (value.value !== null && !value.evidence)) return undefined
  if (value.evidence) {
    const { start, end, text } = value.evidence
    const from = offsets[start], to = offsets[end]
    if (from === undefined || to === undefined || from >= to || source.slice(from, to) !== text ||
      (value.type === 'text' && value.value !== null && value.value !== text)) return undefined
  }
  return parsed.data
}

export function toExtractResult<F extends ExtractFields>(
  result: OperationResult<ExtractOutput>,
): ExtractResult<F> {
  if (result.status === 'error') return result
  return { status: 'ok', fields: result.value.fields as ExtractOutput<F>['fields'], meta: result.meta }
}

export const extractOperation = defineOperation<ExtractInput, ExtractOutput, ExtractCapabilities>({
  id: 'extract',
  version: 1,
  title: 'Extract',
  description: 'Read named text, number, and date values from source text.',
  translations: { 'zh-CN': { title: '提取', description: '从原文中读取指定的文本、数值和日期字段。' } },
  inputKinds: [{ id: 'text', title: 'Text', translations: { 'zh-CN': '文本' } }],
  getInputKind: () => 'text',
  parseInput: (input) => inputSchema.parse(input),
  parseOutput,
  checkCapabilities(input, capabilities) {
    if (Object.values(input.fields).some(({ type }) => !capabilities.fieldTypes.includes(type)))
      return { code: 'unsupported', message: 'Model does not support a requested extraction field type.' }
    return capabilities.checkInput?.(input)
  },
  tool: {
    name: 'system1_extract',
    description: 'Extract named text, number, or ISO date values from source text using the configured Extract model. ' +
      'A null value may have source evidence if the provider found text but could not parse it.',
    parameters: {
      type: 'object', additionalProperties: false, required: ['text', 'fields'],
      properties: {
        text: { type: 'string', description: 'Exact source text; preserve whitespace.' },
        fields: {
          type: 'object', description: 'Map from a unique field key to one extraction instruction.',
          additionalProperties: {
            type: 'object', additionalProperties: false, required: ['type', 'instructions'],
            properties: {
              type: { type: 'string', enum: ['text', 'number', 'date'] },
              instructions: { type: 'string' },
              unit: { type: 'string', description: 'Optional expected unit on number fields only.' },
            },
          },
        },
      },
    },
    toOutput: toExtractResult,
  },
})
