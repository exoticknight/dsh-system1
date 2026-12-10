import { z } from 'zod';
import { System1ProviderError } from '../../contracts/error.js';
import { findProviderModel } from '../models.js';
import { createSystemOneDecisionImplementation } from '../systemone.js';
import { HEYGEN_MODELS } from './models.js';
const MIB = 1024 * 1024;
const MAX_BODY_BYTES = 32 * MIB;
const MAX_DECODED_BYTES = MAX_BODY_BYTES * 3 / 4;
const capabilities = {
    primitives: ['noul', 'choice', 'score'],
    maxQuestions: 400,
    maxChoiceOptions: 255,
    maxScoreLevels: 10,
    images: {
        formats: ['image/png', 'image/jpeg', 'image/webp'],
        maxCount: 100,
        maxBytesPerImage: 5 * MIB,
        maxTotalBytes: MAX_DECODED_BYTES,
    },
    audio: { formats: ['audio/wav', 'audio/mpeg'], maxCount: 10, maxBytesPerItem: 16 * MIB },
    videos: { formats: ['video/mp4', 'video/webm'], maxCount: 10, maxBytesPerItem: 16 * MIB },
    audioVideo: { maxTotalBytes: MAX_DECODED_BYTES },
    context: { maxTokens: 262_144, includesQuestions: true },
};
export function createHeyGenProvider(options = {}) {
    return createSystemOneDecisionImplementation(HEYGEN_MODELS, {
        providerName: 'HeyGen',
        defaultBaseURL: 'https://api.heygen.com',
        path: '/v3/models/decisions',
        authHeaders: (key) => ({ 'X-Api-Key': key }),
        resolveApiKey: options.resolveApiKey ?? (() => options.apiKey),
        timeoutMs: () => options.resolveTimeoutMs?.() ?? options.timeoutMs ?? 15_000,
        resolveModel: (model) => findProviderModel(HEYGEN_MODELS, model),
        capabilities,
        roundedProbabilities: true,
        serializeRequest: ({ model, state, questions, images = [], audio = [], videos = [] }) => {
            let options = 0;
            for (const [name, question] of Object.entries(questions)) {
                if ([...name].length > 256 || /[:\r\n]/u.test(name) || name !== name.trim())
                    throw requestError('unsupported', 'HeyGen requires question names of up to 256 characters without colons, newlines or surrounding spaces.');
                if (question.type === 'box')
                    throw requestError('unsupported', 'HeyGen Decision does not return bounding boxes.');
                options += question.type === 'noul' ? 2 : Object.keys(question.criteria).length;
            }
            if (options > 4096)
                throw requestError('limit_exceeded', 'HeyGen accepts at most 4096 options across all questions.');
            const assets = {
                ...(images.length ? { images: inlineAssets(images, 'image') } : {}),
                ...(audio.length ? { audios: inlineAssets(audio, 'audio') } : {}),
                ...(videos.length ? { videos: inlineAssets(videos, 'video') } : {}),
            };
            const body = {
                state: typeof state === 'string' || (state !== null && typeof state === 'object')
                    ? state : JSON.stringify(state),
                questions,
                ...(Object.keys(assets).length ? { assets } : {}),
            };
            if (Buffer.byteLength(JSON.stringify({ ...body, model })) > MAX_BODY_BYTES)
                throw requestError('limit_exceeded', 'HeyGen requires the encoded request body to fit within 32 MiB.');
            return { body };
        },
        unwrapResponse,
        ...(options.fetch ? { fetch: options.fetch } : {}),
    });
}
function requestError(code, message) {
    return new System1ProviderError({ code, message }, 'fallback', false);
}
function inlineAssets(assets, prefix) {
    return Object.fromEntries(assets.map(({ mediaType, data }, index) => [
        `${prefix}-${index + 1}`, { type: 'base64', media_type: mediaType, data },
    ]));
}
const envelope = z.object({
    data: z.object({ answers: z.record(z.string(), z.unknown()) }).passthrough(),
});
const scoreLegend = z.object({
    type: z.literal('score'), legend: z.record(z.string(), z.unknown()),
}).passthrough();
function unwrapResponse(raw, request) {
    const parsed = envelope.safeParse(raw);
    if (!parsed.success)
        return undefined;
    const data = parsed.data.data;
    const answers = Object.fromEntries(Object.entries(data.answers).map(([id, answer]) => {
        const question = request.questions[id];
        if (question?.type !== 'score')
            return [id, answer];
        const score = scoreLegend.safeParse(answer);
        if (!score.success)
            return [id, answer];
        const legend = Object.fromEntries(Object.entries(score.data.legend).map(([index, level]) => {
            // HeyGen echoes structured score levels as serialized JSON, while DSH checks the original level.
            const expected = question.criteria[Number(index)];
            if (expected !== undefined && typeof expected !== 'string' && typeof level === 'string') {
                try {
                    return [index, JSON.parse(level)];
                }
                catch { /* Leave invalid levels for validation. */ }
            }
            return [index, level];
        }));
        return [id, { ...score.data, legend }];
    }));
    return { ...data, answers };
}
//# sourceMappingURL=adapter.js.map