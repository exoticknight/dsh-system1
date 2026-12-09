export interface BasetenOptions {
    apiKey?: string;
    timeoutMs?: number;
    resolveApiKey?: () => string | undefined | Promise<string | undefined>;
    resolveTimeoutMs?: () => number | undefined;
    fetch?: typeof fetch;
}
export declare function createBasetenProvider(options?: BasetenOptions): import("../../contracts/provider.js").DecideImplementation & import("../decision-implementation.js").DecisionTransport;
//# sourceMappingURL=adapter.d.ts.map