export interface OpenRouterOptions {
    apiKey?: string;
    timeoutMs?: number;
    resolveTimeoutMs?: () => number | undefined;
    resolveApiKey?: () => string | undefined | Promise<string | undefined>;
    fetch?: typeof fetch;
}
interface CandidateRoutes {
    ant?: boolean;
    paidLiquid?: boolean;
}
/**
 * Use an API key from a workspace without upstream provider credentials,
 * including shared BYOK. The response check cannot prevent an upstream charge.
 */
export declare function createOpenRouterProvider(options?: OpenRouterOptions, candidates?: CandidateRoutes): import("../../index.js").DecideImplementation & import("../decision-implementation.js").DecisionTransport;
export {};
//# sourceMappingURL=adapter.d.ts.map