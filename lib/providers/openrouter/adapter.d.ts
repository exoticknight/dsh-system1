export interface OpenRouterOptions {
    apiKey?: string;
    /** Expose and allow explicit routing to the paid Liquid d1.3-ultra model. */
    allowPaidLiquid?: boolean;
    timeoutMs?: number;
    resolveTimeoutMs?: () => number | undefined;
    resolveApiKey?: () => string | undefined | Promise<string | undefined>;
    fetch?: typeof fetch;
}
/**
 * Use an API key from a workspace without upstream provider credentials,
 * including shared BYOK. The response check cannot prevent an upstream charge.
 */
export declare function createOpenRouterProvider(options?: OpenRouterOptions): import("../../index.js").DecideImplementation & import("../decision-implementation.js").DecisionTransport;
//# sourceMappingURL=adapter.d.ts.map