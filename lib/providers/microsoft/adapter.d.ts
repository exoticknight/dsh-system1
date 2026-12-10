export interface MicrosoftOptions {
    apiKey?: string;
    baseURL?: string;
    deployment?: string;
    timeoutMs?: number;
    resolveApiKey?: () => string | undefined | Promise<string | undefined>;
    resolveBaseURL?: () => string | undefined;
    resolveDeployment?: () => string | undefined;
    resolveTimeoutMs?: () => number | undefined;
    fetch?: typeof fetch;
}
export declare function createMicrosoftProvider(options?: MicrosoftOptions): import("../../contracts/provider.js").DecideImplementation & import("../decision-implementation.js").DecisionTransport;
//# sourceMappingURL=adapter.d.ts.map