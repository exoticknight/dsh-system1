export interface OpenAIOptions {
    apiKey?: string;
    timeoutMs?: number;
    resolveApiKey?: () => string | undefined | Promise<string | undefined>;
    resolveTimeoutMs?: () => number | undefined;
    fetch?: typeof fetch;
}
export declare function createOpenAIProvider(options?: OpenAIOptions): import("../../contracts/provider.js").DecideImplementation & import("../decision-implementation.js").DecisionTransport;
//# sourceMappingURL=adapter.d.ts.map