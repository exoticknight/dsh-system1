export interface HeyGenOptions {
    apiKey?: string;
    timeoutMs?: number;
    resolveApiKey?: () => string | undefined | Promise<string | undefined>;
    resolveTimeoutMs?: () => number | undefined;
    fetch?: typeof fetch;
}
export declare function createHeyGenProvider(options?: HeyGenOptions): import("../../contracts/provider.js").DecideImplementation & import("../decision-implementation.js").DecisionTransport;
//# sourceMappingURL=adapter.d.ts.map