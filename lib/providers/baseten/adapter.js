import { MAX_ATTACHMENT_BYTES, MAX_ATTACHMENT_COUNT_PER_TYPE, MAX_TOTAL_ATTACHMENT_BYTES } from '../../core/validation.js';
import { findProviderModel } from '../models.js';
import { createSystemOneDecisionImplementation } from '../systemone.js';
import { BASETEN_MODELS } from './models.js';
const capabilities = {
    primitives: ['noul', 'choice', 'score'],
    maxQuestions: null,
    maxChoiceOptions: null,
    maxScoreLevels: null,
    images: {
        formats: ['image/png', 'image/jpeg'],
        maxCount: MAX_ATTACHMENT_COUNT_PER_TYPE,
        maxBytesPerImage: MAX_ATTACHMENT_BYTES,
        maxTotalBytes: MAX_TOTAL_ATTACHMENT_BYTES,
    },
    context: { maxTokens: 131_072, includesQuestions: true },
};
export function createBasetenProvider(options = {}) {
    return createSystemOneDecisionImplementation(BASETEN_MODELS, {
        providerName: 'Baseten',
        defaultBaseURL: 'https://inference.baseten.co',
        authHeaders: (key) => ({ Authorization: `Api-Key ${key}` }),
        resolveApiKey: options.resolveApiKey ?? (() => options.apiKey),
        timeoutMs: () => options.resolveTimeoutMs?.() ?? options.timeoutMs ?? 10_000,
        resolveModel: (model) => findProviderModel(BASETEN_MODELS, model),
        requestModel: (model) => findProviderModel(BASETEN_MODELS, model)?.aliases[0],
        capabilities,
        roundedProbabilities: true,
        serializeRequest: ({ state, questions, images }) => ({
            body: {
                state: images?.length ? {
                    messages: [{
                            role: 'user',
                            content: [
                                { type: 'text', text: typeof state === 'string' ? state : JSON.stringify(state) },
                                ...images.map(({ mediaType, data }) => ({
                                    type: 'image_url', image_url: { url: `data:${mediaType};base64,${data}` },
                                })),
                            ],
                        }],
                } : state,
                questions,
            },
        }),
        ...(options.fetch ? { fetch: options.fetch } : {}),
    });
}
//# sourceMappingURL=adapter.js.map