import { z } from 'zod';
import { System1ProviderError } from '../../contracts/error.js';
import { MAX_ATTACHMENT_BYTES, MAX_ATTACHMENT_COUNT_PER_TYPE, MAX_TOTAL_ATTACHMENT_BYTES } from '../../core/validation.js';
import { createJsonPost, invalidProviderResponse } from '../http.js';
import { invalidAnswer } from '../answers.js';
import { decisionImplementation } from '../decision-implementation.js';
import { findProviderModel } from '../models.js';
import { normalizeSystemOneResponse } from '../systemone.js';
import { OPENAI_MODELS } from './models.js';
const providerName = 'OpenAI Decisions';
const capabilities = {
    primitives: ['noul', 'choice', 'score'],
    maxQuestions: 400,
    maxChoiceOptions: 255,
    maxScoreLevels: 10,
    images: {
        formats: ['image/png', 'image/jpeg', 'image/webp'],
        maxCount: MAX_ATTACHMENT_COUNT_PER_TYPE,
        maxBytesPerImage: MAX_ATTACHMENT_BYTES,
        maxTotalBytes: MAX_TOTAL_ATTACHMENT_BYTES,
    },
};
export function createOpenAIProvider(options = {}) {
    const post = createJsonPost({
        providerName,
        defaultBaseURL: 'https://api.openai.com',
        resolveApiKey: options.resolveApiKey ?? (() => options.apiKey),
        ...(options.fetch ? { fetch: options.fetch } : {}),
    });
    return decisionImplementation(OPENAI_MODELS, () => capabilities, {
        timeoutMs: () => options.resolveTimeoutMs?.() ?? options.timeoutMs ?? 10_000,
        async describe(model) {
            requireModel(model);
            return capabilities;
        },
        async evaluate(request, signal) {
            requireModel(request.model);
            const raw = await post('/v1/decisions', () => ({ body: encodeRequest(request) }), signal);
            return decodeResponse(request, raw);
        },
    }, providerName);
}
function requireModel(model) {
    if (!findProviderModel(OPENAI_MODELS, model))
        throw new System1ProviderError({ code: 'unsupported', message: 'OpenAI Decisions model is not supported.' });
}
function encodeRequest({ model, state, questions, images }) {
    const text = typeof state === 'string' ? state : JSON.stringify(state);
    return {
        model,
        input: images?.length ? [{
                role: 'user',
                content: [
                    { type: 'input_text', text },
                    ...images.map(({ mediaType, data }) => ({
                        type: 'input_image', image_url: `data:${mediaType};base64,${data}`,
                    })),
                ],
            }] : text,
        questions: Object.entries(questions).map(([name, question]) => encodeQuestion(name, question)),
    };
}
function encodeQuestion(name, question) {
    const instructions = descriptionText(question.instructions);
    if (question.type === 'noul') {
        const clauses = [
            instructions,
            ...(question.criteria?.true !== undefined ? [`True criterion: ${descriptionText(question.criteria.true)}`] : []),
            ...(question.criteria?.false !== undefined ? [`False criterion: ${descriptionText(question.criteria.false)}`] : []),
        ];
        return { type: 'predicate', name, instructions: clauses.join('\n') };
    }
    if (question.type === 'choice') {
        const choices = Object.entries(question.criteria).map(([value, description]) => ({
            value,
            ...(description !== null ? { description: descriptionText(description) } : {}),
        }));
        if (choices.length < 2)
            throw tooFew('choice options');
        return { type: 'choice', name, instructions, choices };
    }
    if (question.type === 'score') {
        const levels = question.criteria.map((description, index) => ({
            label: String(index), description: descriptionText(description),
        }));
        if (levels.length < 2)
            throw tooFew('score levels');
        return { type: 'score', name, instructions, levels };
    }
    throw new System1ProviderError({
        code: 'unsupported', message: 'OpenAI Decisions does not return bounding boxes.',
    }, 'fallback', false);
}
function descriptionText(value) {
    return typeof value === 'string' ? value : JSON.stringify(value);
}
function tooFew(kind) {
    return new System1ProviderError({
        code: 'unsupported', message: `OpenAI Decisions requires at least two ${kind}.`,
    }, 'fallback', false);
}
const wireResponse = z.object({ model: z.string().min(1), answers: z.array(z.unknown()), usage: z.unknown() });
const namedAnswer = z.object({ name: z.string() }).passthrough();
const probability = z.number().min(0).max(1);
const wireAnswer = z.discriminatedUnion('type', [
    z.object({ type: z.literal('refusal') }),
    z.object({ type: z.literal('predicate'), probability }),
    z.object({
        type: z.literal('choice'), choice: z.string(), confidence: probability,
        probabilities: z.array(z.object({ value: z.string(), probability })),
    }),
    z.object({
        type: z.literal('score'), score: z.number(), confidence: probability,
        probabilities: z.array(z.object({ value: z.number().int().nonnegative(), label: z.string(), probability })),
    }),
]);
function decodeResponse(request, raw) {
    const parsed = wireResponse.safeParse(raw);
    if (!parsed.success)
        throw invalidProviderResponse(providerName);
    const answers = new Map();
    const refused = new Set();
    for (const item of parsed.data.answers) {
        const named = namedAnswer.safeParse(item);
        if (!named.success)
            continue;
        const name = named.data.name;
        if (!Object.hasOwn(request.questions, name)) {
            answers.set(name, undefined);
            continue;
        }
        if (answers.has(name)) {
            answers.set(name, undefined);
            refused.delete(name);
            continue;
        }
        const answer = wireAnswer.safeParse(item);
        if (!answer.success) {
            answers.set(name, undefined);
            continue;
        }
        const value = answer.data;
        if (value.type === 'refusal') {
            answers.set(name, undefined);
            refused.add(name);
        }
        else if (value.type === 'predicate') {
            answers.set(name, { type: 'noul', noul: value.probability });
        }
        else {
            const probabilities = new Map(value.probabilities.map((part) => [String(part.value), part.probability]));
            const question = request.questions[name];
            const scoreInvalid = value.type === 'score' && (question?.type !== 'score' ||
                value.probabilities.length !== question.criteria.length ||
                value.probabilities.some((part) => part.label !== String(part.value)));
            answers.set(name, scoreInvalid || probabilities.size !== value.probabilities.length
                ? undefined : { ...value, probabilities: Object.fromEntries(probabilities) });
        }
    }
    const result = normalizeSystemOneResponse(request, { ...parsed.data, answers: Object.fromEntries(answers) }, providerName, undefined, true);
    return {
        ...result,
        answers: Object.fromEntries([...new Set([...Object.keys(request.questions), ...answers.keys()])].map((name) => [name,
            refused.has(name)
                ? { status: 'error', error: { code: 'provider_error', message: 'OpenAI Decisions declined this question.' } }
                : Object.hasOwn(result.answers, name) ? result.answers[name] : invalidAnswer(),
        ])),
    };
}
//# sourceMappingURL=adapter.js.map