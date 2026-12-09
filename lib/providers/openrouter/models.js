export const OPENROUTER_FREE_MODEL = 'perplexity/pplx-decider-v1.3:free';
export const OPENROUTER_EXECUTED_MODEL = 'perplexity/pplx-decider-v1.3-20261112';
export const OPENROUTER_ANT_FREE_MODEL = 'antdigital/lingdt-decision-fast-1.0:free';
export const OPENROUTER_ANT_BUILD = 'antdigital/lingdt-decision-fast-1.0-20261126';
export const OPENROUTER_LIQUID_PAID_MODEL = 'liquid/d1.3-ultra';
export const OPENROUTER_LIQUID_BUILD = 'liquid/d1.3-ultra-20261130';
export const OPENROUTER_MODELS = [{ id: OPENROUTER_FREE_MODEL }];
export const OPENROUTER_ANT_MODELS = [{ id: OPENROUTER_ANT_FREE_MODEL }];
export const OPENROUTER_PAID_MODELS = [{ id: OPENROUTER_LIQUID_PAID_MODEL }];
const textCapabilities = {
    primitives: ['noul', 'choice', 'score'],
    maxQuestions: null,
    maxChoiceOptions: 255,
    maxScoreLevels: null,
};
export const LIQUID_MAX_BODY_BYTES = 4_500_000;
const LIQUID_MAX_DECODED_BYTES = LIQUID_MAX_BODY_BYTES * 3 / 4;
export const OPENROUTER_ROUTES = {
    [OPENROUTER_FREE_MODEL]: {
        only: 'perplexity',
        provider: 'Perplexity',
        builds: [OPENROUTER_EXECUTED_MODEL],
        free: true,
        capabilities: textCapabilities,
    },
    [OPENROUTER_ANT_FREE_MODEL]: {
        only: 'antdigital/fp8',
        provider: 'Ant Digital',
        builds: [OPENROUTER_ANT_BUILD, OPENROUTER_ANT_BUILD + ':free'],
        free: true,
        capabilities: {
            ...textCapabilities,
            context: { maxTokens: 32_768, includesQuestions: true },
        },
    },
    [OPENROUTER_LIQUID_PAID_MODEL]: {
        only: 'liquid',
        provider: 'Liquid',
        builds: [OPENROUTER_LIQUID_BUILD],
        free: false,
        capabilities: {
            ...textCapabilities,
            images: {
                formats: ['image/png', 'image/jpeg', 'image/webp'],
                maxCount: 8,
                maxBytesPerImage: LIQUID_MAX_DECODED_BYTES,
                maxTotalBytes: LIQUID_MAX_DECODED_BYTES,
            },
            context: { maxTokens: 65_536, includesQuestions: true },
        },
    },
};
//# sourceMappingURL=models.js.map