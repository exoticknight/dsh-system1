import type { ModelCapabilities } from '../../contracts/provider.js';
export declare const OPENROUTER_FREE_MODEL = "perplexity/pplx-decider-v1.3:free";
export declare const OPENROUTER_EXECUTED_MODEL = "perplexity/pplx-decider-v1.3-20261112";
export declare const OPENROUTER_ANT_FREE_MODEL = "antdigital/lingdt-decision-fast-1.0:free";
export declare const OPENROUTER_ANT_BUILD = "antdigital/lingdt-decision-fast-1.0-20261126";
export declare const OPENROUTER_LIQUID_PAID_MODEL = "liquid/d1.3-ultra";
export declare const OPENROUTER_LIQUID_BUILD = "liquid/d1.3-ultra-20261130";
export declare const OPENROUTER_MODELS: readonly [{
    readonly id: "perplexity/pplx-decider-v1.3:free";
}];
export declare const OPENROUTER_ANT_MODELS: readonly [{
    readonly id: "antdigital/lingdt-decision-fast-1.0:free";
}];
export declare const OPENROUTER_PAID_MODELS: readonly [{
    readonly id: "liquid/d1.3-ultra";
}];
type Route = {
    only: string;
    provider: string;
    builds: readonly string[];
    free: boolean;
    capabilities: ModelCapabilities;
};
export declare const LIQUID_MAX_BODY_BYTES = 4500000;
export declare const OPENROUTER_ROUTES: Readonly<Record<(typeof OPENROUTER_MODELS | typeof OPENROUTER_ANT_MODELS | typeof OPENROUTER_PAID_MODELS)[number]['id'], Route>>;
export {};
//# sourceMappingURL=models.d.ts.map