import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';
import { decideOperation } from '../../contracts/decide.js';
import { System1ProviderError } from '../../contracts/error.js';
import { decodedBase64Length, validateAnswer } from '../../core/validation.js';
import { choiceAnswer, invalidAnswer, noulAnswer, scoreAnswer } from '../answers.js';
import { decisionImplementation } from '../decision-implementation.js';
import { createJsonPost, invalidProviderResponse } from '../http.js';
import { normalizeRoundedDistribution, normalizeRoundedDistributionRecord } from '../probabilities.js';
import { GEMINI_CAPABILITIES, GEMINI_MODELS } from './models.js';
const providerName = 'Gemini';
const probability = z.number().min(0).max(1);
const probabilities = z.record(z.string(), probability);
const wireAnswer = z.discriminatedUnion('type', [
    z.object({ type: z.literal('noul'), noul: probability }),
    z.object({ type: z.literal('choice'), choice: z.string(), probabilities, confidence: probability }),
    z.object({
        type: z.literal('score'),
        score: z.number(),
        legend: z.record(z.string(), z.string()),
        probabilities,
        confidence: probability,
    }),
]);
const promptFeedback = z.object({ block_reason: z.string().min(1).optional() });
const feedbackResponse = z.object({ prompt_feedback: promptFeedback.optional() });
const wireResponse = z.object({
    answers: z.record(z.string(), z.unknown()).optional(),
    usage: z.object({
        total_input_tokens: z.number().int().nonnegative().optional(),
        total_output_tokens: z.literal(0).optional(),
    }).optional(),
    prompt_feedback: promptFeedback.optional(),
});
const blockedHttpError = z.object({
    error: z.object({ code: z.enum(['safety', 'prohibited_content', 'blocklist', 'image_safety', 'content_blocked']) }),
});
export function createGeminiProvider(options = {}) {
    const post = createJsonPost({
        providerName,
        defaultBaseURL: 'https://generativelanguage.googleapis.com',
        authHeaders: (key) => ({ 'x-goog-api-key': key }),
        resolveApiKey: options.resolveApiKey ?? (() => options.apiKey),
        ...(options.fetch ? { fetch: options.fetch } : {}),
    });
    return decisionImplementation(GEMINI_MODELS, () => GEMINI_CAPABILITIES, {
        timeoutMs: () => options.resolveTimeoutMs?.() ?? options.timeoutMs ?? 10_000,
        async describe(model) {
            requireModel(model);
            return GEMINI_CAPABILITIES;
        },
        async evaluate(request, signal) {
            requireModel(request.model);
            const unsupported = decideOperation.checkCapabilities(request, GEMINI_CAPABILITIES);
            if (unsupported)
                throw new System1ProviderError(unsupported, 'stop', false);
            const body = serializeRequest(request);
            const raw = await post('/v1beta/decisions', () => ({ body }), signal, (response) => httpError(response, signal));
            return parseResponse(request, raw);
        },
    }, providerName);
}
function requireModel(model) {
    if (!GEMINI_MODELS.some(({ id }) => id === model))
        throw unsupportedInput('Gemini model is not supported.');
}
function unsupportedInput(message) {
    return new System1ProviderError({ code: 'unsupported', message }, 'stop', false);
}
function serializeRequest({ model, state, questions, images, audio, videos, documents }) {
    if ((documents ?? []).reduce((total, item) => total + decodedBase64Length(item.data), 0) > 50_000_000)
        throw new System1ProviderError({
            code: 'limit_exceeded',
            message: 'Gemini accepts up to 50 MB of inline PDF content.',
        }, 'stop', false);
    const text = asText(state);
    const media = [
        ...(images ?? []).map((item) => attachment('image', item)),
        ...(audio ?? []).map((item) => attachment('audio', item)),
        ...(videos ?? []).map((item) => attachment('video', item)),
        ...(documents ?? []).map((item) => attachment('document', item)),
    ];
    if (!text.length && !media.length)
        throw unsupportedInput('Gemini requires non-empty text or an attachment.');
    return {
        model,
        input: media.length ? [...(text.length ? [{ type: 'text', text }] : []), ...media] : text,
        questions: Object.fromEntries(Object.entries(questions).map(([key, question]) => {
            if (!/^[A-Za-z0-9_-]{1,64}$/u.test(key))
                throw unsupportedInput('Gemini requires question IDs to be 1–64 ASCII letters, digits, underscores or hyphens.');
            return [key, serializeQuestion(question)];
        })),
    };
}
function attachment(type, item) {
    return { type, mime_type: item.mediaType, data: item.data };
}
function asText(value) {
    return typeof value === 'string' ? value : JSON.stringify(value);
}
function serializeQuestion(q) {
    const instructions = asText(q.instructions);
    if (q.type === 'noul') {
        const yes = q.criteria?.true;
        const no = q.criteria?.false;
        return {
            type: q.type,
            instructions,
            ...(yes !== undefined || no !== undefined
                ? { criteria: { true_description: yes === undefined ? undefined : asText(yes), false_description: no === undefined ? undefined : asText(no) } }
                : {}),
        };
    }
    if (q.type === 'choice') {
        const options = Object.entries(q.criteria);
        if (options.length < 2)
            throw unsupportedInput('Gemini requires at least two choice options.');
        return {
            type: q.type,
            instructions,
            criteria: Object.fromEntries(options.map(([key, description]) => {
                if (key.length === 0 || [...key].length > 128 || Buffer.byteLength(key) > 512 ||
                    key !== key.trim() || /[\p{Cc}\p{Zl}\p{Zp}]|[^\S ]/u.test(key))
                    throw unsupportedInput('Gemini choice option IDs cannot contain control characters or non-ASCII spaces, and must be 1–128 characters without leading or trailing spaces.');
                return [key, description === null ? '' : asText(description)];
            })),
        };
    }
    if (q.type === 'score') {
        const criteria = q.criteria.map(asText);
        if (criteria.some((level) => level.length === 0))
            throw unsupportedInput('Gemini requires non-empty score level descriptions.');
        return { type: q.type, instructions, criteria };
    }
    throw unsupportedInput('Gemini model does not support box.');
}
function parseResponse(request, raw) {
    const feedback = feedbackResponse.safeParse(raw);
    if (feedback.success && feedback.data.prompt_feedback?.block_reason)
        throw blockedInput();
    const parsed = wireResponse.safeParse(raw);
    if (!parsed.success)
        throw invalidProviderResponse(providerName);
    const { answers, usage } = parsed.data;
    if (!answers || !Object.keys(answers).length) {
        throw new System1ProviderError({
            code: 'invalid_response',
            message: 'Gemini returned no decision answers.',
        });
    }
    return {
        model: request.model,
        answers: Object.fromEntries(Object.entries(answers).map(([id, value]) => {
            const question = Object.hasOwn(request.questions, id) ? request.questions[id] : undefined;
            return [id, question ? validateAnswer(question, parseAnswer(request.model, question, value)) : invalidAnswer()];
        })),
        ...(usage ? {
            usage: {
                ...(usage.total_input_tokens !== undefined ? { inputTokens: usage.total_input_tokens } : {}),
                ...(usage.total_output_tokens !== undefined ? { outputTokens: usage.total_output_tokens } : {}),
            },
        } : {}),
    };
}
function parseAnswer(model, question, raw) {
    const parsed = wireAnswer.safeParse(raw);
    if (!parsed.success || question.type !== parsed.data.type)
        return invalidAnswer();
    const answer = parsed.data;
    if (answer.type === 'noul') {
        if (model === 'gemini-decision-1' && (answer.noul < 0.01 || answer.noul > 0.99))
            return invalidAnswer();
        return noulAnswer(answer.noul);
    }
    if (answer.type === 'choice') {
        if (!Object.hasOwn(answer.probabilities, answer.choice) ||
            answer.probabilities[answer.choice] < Math.max(...Object.values(answer.probabilities)))
            return invalidAnswer();
        return choiceAnswer(answer.choice, normalizeRoundedDistributionRecord(answer.probabilities), answer.confidence);
    }
    if (question.type !== 'score')
        return invalidAnswer();
    const legend = Object.fromEntries(question.criteria.map((level, index) => [String(index), asText(level)]));
    if (!isDeepStrictEqual(answer.legend, legend) || Object.keys(answer.probabilities).length !== question.criteria.length)
        return invalidAnswer();
    const values = question.criteria.map((_, index) => answer.probabilities[String(index)]);
    if (!values.every((value) => value !== undefined))
        return invalidAnswer();
    return scoreAnswer(answer.score, question.criteria, normalizeRoundedDistribution(values), answer.confidence);
}
async function httpError(response, signal) {
    const { status } = response;
    if (status === 400) {
        const payload = await response.json().catch(() => undefined);
        signal.throwIfAborted();
        if (blockedHttpError.safeParse(payload).success)
            return blockedInput(status);
    }
    else {
        await response.body?.cancel();
    }
    const retryable = status === 429 || status >= 500;
    const unavailable = status === 401 || status === 403;
    return new System1ProviderError({
        code: unavailable ? 'unavailable' : status === 413 ? 'limit_exceeded' : 'provider_error',
        message: 'Gemini decision request failed.',
        httpStatus: status,
        retryable,
    }, retryable || unavailable ? 'fallback' : 'stop');
}
function blockedInput(httpStatus) {
    return new System1ProviderError({
        code: 'provider_error',
        message: 'Gemini blocked the shared input under its content policy.',
        ...(httpStatus !== undefined ? { httpStatus } : {}),
        retryable: false,
    }, 'do-not-forward');
}
//# sourceMappingURL=adapter.js.map