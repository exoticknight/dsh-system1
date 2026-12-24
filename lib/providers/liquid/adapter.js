import { z } from 'zod';
import { System1ProviderError } from '../../contracts/error.js';
import { probeOmissions } from '../../core/decision-observation.js';
import { findProviderModel } from '../models.js';
import { createSystemOneDecisionImplementation } from '../systemone.js';
import { LIQUID_BASE_URL, LIQUID_MAX_BODY_BYTES, LIQUID_MODELS, LIQUID_TIMEOUT_MS } from './models.js';
// Upper bound before Base64 expansion; the exact JSON limit is checked below.
const MAX_DECODED_BYTES = LIQUID_MAX_BODY_BYTES * 3 / 4;
const billing = z.object({ usage: z.object({ cost: z.number().nonnegative() }) });
const envelope = z.looseObject({ answers: z.record(z.string(), z.unknown()) });
const multiChoiceWire = z.object({
    type: z.literal('choice'),
    choices: z.array(z.string()),
    probabilities: z.record(z.string(), z.number()),
});
export function createLiquidProvider(options = {}) {
    return createSystemOneDecisionImplementation(LIQUID_MODELS, {
        providerName: 'Liquid AI',
        responseCostUsd(raw, baseURL) {
            // https://docs.liquid.ai/api/guides/billing defines usage.cost as USD list price.
            if (baseURL !== LIQUID_BASE_URL)
                return undefined;
            const observed = billing.safeParse(raw);
            return observed.success ? observed.data.usage.cost : undefined;
        },
        defaultBaseURL: options.baseURL ?? LIQUID_BASE_URL,
        timeoutMs: () => options.resolveTimeoutMs?.() ?? options.timeoutMs ?? LIQUID_TIMEOUT_MS,
        resolveApiKey: options.resolveApiKey ?? (() => options.apiKey),
        ...(options.resolveBaseURL ? { resolveBaseURL: options.resolveBaseURL } : {}),
        resolveModel: (model) => findProviderModel(LIQUID_MODELS, model),
        capabilities: {
            primitives: ['noul', 'choice', 'multi_choice', 'score'],
            maxQuestions: 128,
            maxChoiceOptions: null,
            maxScoreLevels: null,
            images: {
                formats: ['image/png', 'image/jpeg', 'image/webp'],
                maxCount: 8,
                maxBytesPerImage: MAX_DECODED_BYTES,
                maxTotalBytes: MAX_DECODED_BYTES,
            },
            audio: {
                formats: ['audio/wav', 'audio/mpeg'],
                maxCount: 8,
                maxBytesPerItem: MAX_DECODED_BYTES,
            },
            context: {
                maxTokens: 65_536,
                includesQuestions: false,
                maxStatePlusQuestionTokens: 65_536,
            },
        },
        roundedProbabilities: true,
        serializeRequest: ({ model, state, questions, images, audio }, { baseURL, signal }) => {
            const media = (items) => items.map(({ mediaType, data }) => ({ content_type: mediaType, base64: data }));
            // Compatibility servers may reject the entire batch when a new question type is present.
            const omitted = baseURL !== LIQUID_BASE_URL ? probeOmissions(signal) : undefined;
            const body = {
                state,
                questions: Object.fromEntries(Object.entries(questions).flatMap(([id, question]) => {
                    if (question.type !== 'multi_choice')
                        return [[id, question]];
                    if (!omitted)
                        return [[id, { ...question, type: 'choice', multiple: true }]];
                    omitted.add(id);
                    return [];
                })),
                ...(images?.length ? { images: media(images) } : {}),
                ...(audio?.length ? { audio: media(audio) } : {}),
            };
            if (Buffer.byteLength(JSON.stringify({ ...body, model })) >= LIQUID_MAX_BODY_BYTES)
                throw new System1ProviderError({
                    code: 'limit_exceeded',
                    message: 'Liquid AI requires an encoded request body under 4.5 MB.',
                });
            return { body };
        },
        unwrapResponse: unwrapMultiChoice,
        ...(options.fetch ? { fetch: options.fetch } : {}),
    });
}
function unwrapMultiChoice(raw, request) {
    if (!Object.values(request.questions).some(({ type }) => type === 'multi_choice'))
        return raw;
    const parsed = envelope.safeParse(raw);
    if (!parsed.success)
        return raw;
    const answers = Object.fromEntries(Object.entries(parsed.data.answers).map(([id, answer]) => {
        if (!Object.hasOwn(request.questions, id) || request.questions[id]?.type !== 'multi_choice')
            return [id, answer];
        const multi = multiChoiceWire.safeParse(answer);
        if (!multi.success)
            return [id, null];
        const { choices, probabilities } = multi.data;
        // This threshold belongs to Liquid; other native multi-select models can choose differently.
        const selected = new Set(choices);
        if (Object.entries(probabilities).some(([key, probability]) => selected.has(key) !== (probability >= 0.5)))
            return [id, null];
        return [id, { ...multi.data, type: 'multi_choice' }];
    }));
    return { ...parsed.data, answers };
}
//# sourceMappingURL=adapter.js.map