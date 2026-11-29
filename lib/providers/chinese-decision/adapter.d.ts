import type { ChineseDecisionModel } from './models.js';
export interface ChineseDecisionOptions {
    baseURL?: string | undefined;
    timeoutMs?: number | undefined;
    /** Checkpoint already loaded by this endpoint. Defaults to 0.8B. */
    model?: ChineseDecisionModel;
    resolveBaseURL?: () => string | undefined;
    resolveTimeoutMs?: () => number | undefined;
    fetch?: typeof fetch;
}
export declare function createChineseDecisionProvider(options?: ChineseDecisionOptions): import("../../contracts/provider.js").DecideImplementation & import("../decision-implementation.js").DecisionTransport;
export declare function createChineseDecisionImplementation(options: Omit<ChineseDecisionOptions, 'model'> & {
    model?: string;
}, aliases?: readonly string[]): import("../../contracts/provider.js").DecideImplementation & import("../decision-implementation.js").DecisionTransport;
//# sourceMappingURL=adapter.d.ts.map