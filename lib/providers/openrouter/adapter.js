import { z } from 'zod';
import { recordDecisionObservation } from '../../core/decision-observation.js';
import { decideOperation } from '../../contracts/decide.js';
import { System1ProviderError } from '../../contracts/error.js';
import { validateAnswer } from '../../core/validation.js';
import { decisionImplementation } from '../decision-implementation.js';
import { createJsonPost } from '../http.js';
import { normalizeSystemOneResponse } from '../systemone.js';
import { LIQUID_MAX_BODY_BYTES, OPENROUTER_MODELS, OPENROUTER_PAID_MODELS, OPENROUTER_ROUTES, } from './models.js';
const zeroPrice = { prompt: '0', completion: '0', request: '0' };
const wireRoute = z.object({
    model: z.string(),
    provider: z.string(),
    usage: z.object({ cost: z.number().nonnegative(), is_byok: z.literal(false) }),
    answers: z.record(z.string(), z.unknown()),
});
const wireAnswer = z.object({ type: z.string(), probabilities: z.record(z.string(), z.number()).optional() });
/**
 * Use an API key from a workspace without upstream provider credentials,
 * including shared BYOK. The response check cannot prevent an upstream charge.
 */
export function createOpenRouterProvider(options = {}, candidates = {}) {
    const models = [
        ...OPENROUTER_MODELS,
        ...(candidates.paidLiquid ? OPENROUTER_PAID_MODELS : []),
    ];
    function requireRoute(model) {
        const entry = models.find(({ id }) => id === model);
        if (!entry)
            throw new System1ProviderError({
                code: 'unsupported',
                message: 'OpenRouter model is not supported.',
            }, 'stop', false);
        return OPENROUTER_ROUTES[entry.id];
    }
    const post = createJsonPost({
        providerName: 'OpenRouter',
        defaultBaseURL: 'https://openrouter.ai',
        resolveApiKey: options.resolveApiKey ?? (() => options.apiKey),
        ...(options.fetch ? { fetch: options.fetch } : {}),
    });
    return decisionImplementation(models, ({ id }) => OPENROUTER_ROUTES[id].capabilities, {
        timeoutMs: () => options.resolveTimeoutMs?.() ?? options.timeoutMs ?? 10_000,
        async describe(model) {
            return requireRoute(model).capabilities;
        },
        async evaluate(request, signal) {
            const route = requireRoute(request.model);
            const unsupported = decideOperation.checkCapabilities(request, route.capabilities);
            if (unsupported)
                throw new System1ProviderError(unsupported, 'stop', false);
            // Serialize structured state before assembling any top-level media array.
            const text = typeof request.state === 'string' ? request.state : JSON.stringify(request.state);
            const body = {
                model: route.wireModel ?? request.model,
                provider: {
                    only: [route.only],
                    allow_fallbacks: false,
                    ...(route.free ? { max_price: zeroPrice } : {}),
                },
                state: request.images?.length
                    ? [text, ...request.images.map(({ mediaType, data }) => ({
                            type: 'image_url', image_url: { url: `data:${mediaType};base64,${data}` },
                        }))]
                    : text,
                questions: request.questions,
            };
            if (!route.free && Buffer.byteLength(JSON.stringify(body)) >= LIQUID_MAX_BODY_BYTES)
                throw new System1ProviderError({
                    code: 'limit_exceeded',
                    message: 'OpenRouter Liquid requires an encoded request body under 4.5 MB.',
                }, 'stop', false);
            const raw = await post('/api/alpha/decisions', () => ({ body }), signal);
            const confirmed = wireRoute.safeParse(raw);
            if (!confirmed.success || confirmed.data.provider !== route.provider ||
                !route.builds.includes(confirmed.data.model) || (route.free && confirmed.data.usage.cost !== 0))
                throw new System1ProviderError({
                    code: 'invalid_response',
                    message: `OpenRouter did not confirm the pinned ${route.provider} route${route.free ? ' and zero cost' : ''} without BYOK.`,
                });
            const result = normalizeSystemOneResponse(request, raw, 'OpenRouter', undefined, !route.free);
            const checkedAnswers = Object.fromEntries(Object.entries(request.questions).map(([id, question]) => {
                const answer = wireAnswer.safeParse(confirmed.data.answers[id]);
                if (answer.success && answer.data.type === 'refusal')
                    return [id, {
                            status: 'error',
                            error: { code: 'provider_error', message: 'OpenRouter refused to answer this question.' },
                        }];
                if (answer.success && answer.data.type === question.type &&
                    (question.type === 'choice' || question.type === 'score')) {
                    const keys = question.type === 'choice'
                        ? Object.keys(question.criteria)
                        : question.criteria.map((_, index) => String(index));
                    const probabilities = answer.data.probabilities;
                    if (!probabilities || Object.keys(probabilities).length !== keys.length ||
                        keys.some((key) => !Object.hasOwn(probabilities, key)))
                        return [id, {
                                status: 'error',
                                error: { code: 'invalid_response', message: 'OpenRouter returned an incomplete probability distribution.' },
                            }];
                }
                return [id, validateAnswer(question, result.answers[id])];
            }));
            // Keep safe markers for unexpected IDs so the core can warn and omit them.
            return recordDecisionObservation({ ...result, answers: { ...result.answers, ...checkedAnswers } }, { modelReported: true, costUsd: confirmed.data.usage.cost });
        },
    }, 'OpenRouter');
}
//# sourceMappingURL=adapter.js.map