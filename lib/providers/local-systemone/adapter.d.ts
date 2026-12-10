import { type LocalSystemOneModel } from './models.js';
export interface LocalSystemOneOptions {
    model?: LocalSystemOneModel | undefined;
    baseURL?: string | undefined;
    /** Allow a specifically configured HTTPS service outside this machine. */
    allowRemote?: boolean | undefined;
    /** Name registered upstream; use only with llama.cpp router mode or a custom server. */
    upstreamModel?: string | undefined;
    timeoutMs?: number | undefined;
    apiKey?: string | undefined;
    resolveBaseURL?: () => string | undefined;
    resolveTimeoutMs?: () => number | undefined;
    resolveApiKey?: () => string | undefined | Promise<string | undefined>;
    fetch?: typeof fetch;
}
export declare function createLocalSystemOneProvider(options?: LocalSystemOneOptions): import("../../contracts/provider.js").DecideImplementation & import("../decision-implementation.js").DecisionTransport;
//# sourceMappingURL=adapter.d.ts.map