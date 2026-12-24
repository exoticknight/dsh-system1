import { System1ProviderError, type DecisionError } from '../../contracts/error.js';
import type { ImageInput, VideoInput } from '../../contracts/request.js';
export interface SenseNovaOptions {
    baseURL?: string | undefined;
    timeoutMs?: number | undefined;
    resolveBaseURL?: () => string | undefined;
    resolveTimeoutMs?: () => number | undefined;
    fetch?: typeof fetch;
}
export declare function createSenseNovaTransport(options: SenseNovaOptions): {
    timeoutMs: () => number;
    predict(body: Readonly<Record<string, unknown>>, signal: AbortSignal): Promise<{
        model: "SenseNova-Decision";
        answers: Record<string, unknown>;
        usage?: {
            input_tokens?: number | undefined;
            output_tokens?: number | undefined;
        } | undefined;
    }>;
};
export declare function requireSenseNovaModel(model: string): void;
export declare function invalidSenseNovaResponse(): System1ProviderError;
export declare function unsent(error: DecisionError, disposition?: 'fallback' | 'do-not-forward'): System1ProviderError;
export declare function dataURL({ mediaType, data }: ImageInput | VideoInput): string;
//# sourceMappingURL=transport.d.ts.map