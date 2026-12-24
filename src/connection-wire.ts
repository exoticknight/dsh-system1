import * as z from 'zod/mini'

const identifier = z.string().check(z.minLength(1), z.maxLength(256))
export const connectionRequest = z.strictObject({
  rowId: identifier,
  providerId: identifier,
  model: identifier,
  confirmed: z.literal(true),
})
export type ConnectionRequest = z.infer<typeof connectionRequest>

const credential = z.enum(['present', 'missing', 'not_required', 'unknown'])
const question = z.enum(['noul', 'choice', 'multi_choice', 'score', 'box'])
const questionStatus = z.enum(['ok', 'invalid_answer', 'error', 'unsupported', 'not_run'])
const status = z.enum([
  'ok', 'partial', 'invalid_response', 'authentication_rejected',
  'unavailable', 'timeout', 'cancelled', 'provider_error',
  'not_allowed', 'model_unavailable', 'operation_disabled', 'busy',
])
export const connectionResult = z.object({
  status,
  credential,
  model: z.optional(identifier),
  reportedModel: z.optional(identifier),
  durationMs: z.optional(z.number()),
  costUsd: z.optional(z.number()),
  questions: z.array(z.object({ primitive: question, status: questionStatus })),
})
export type ConnectionResult = z.infer<typeof connectionResult>
export type CredentialStatus = z.infer<typeof credential>
export type ConnectionQuestionStatus = z.infer<typeof questionStatus>
