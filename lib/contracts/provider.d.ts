import type { JsonValue, Primitive, Questions } from './question.js';
import type { AudioInput, AudioMediaType, DocumentInput, DocumentMediaType, ImageInput, ImageMediaType, Usage, VideoInput, VideoMediaType } from './request.js';
import type { DecideRequest } from './request.js';
import type { OperationImplementation } from './operation.js';
/** A selectable model ID and provider-owned alternate IDs accepted at runtime. */
export interface ProviderModel {
    readonly id: string;
    readonly aliases?: readonly string[];
}
export interface ModelCapabilities {
    readonly primitives: readonly Primitive[];
    readonly maxQuestions: number | null;
    readonly maxChoiceOptions: number | null;
    readonly maxScoreLevels: number | null;
    readonly images?: {
        readonly formats: readonly ImageMediaType[];
        readonly maxCount: number;
        readonly maxBytesPerImage: number;
        readonly maxTotalBytes: number;
    } | undefined;
    readonly audio?: MediaCapabilities<AudioMediaType> | undefined;
    readonly videos?: MediaCapabilities<VideoMediaType> | undefined;
    readonly documents?: MediaCapabilities<DocumentMediaType> | undefined;
    /** Aggregate decoded byte limit shared by the audio and video attachments. */
    readonly audioVideo?: {
        readonly maxTotalBytes?: number | undefined;
    } | undefined;
    readonly longContext?: {
        readonly maxTokens: number;
    } | undefined;
    /** Informational: the provider must enforce its own tokenizer budget. */
    readonly context?: {
        readonly maxTokens: number;
        readonly includesQuestions: boolean;
        readonly maxStatePlusQuestionTokens?: number | undefined;
    } | undefined;
}
export interface MediaCapabilities<TMediaType extends string> {
    readonly formats: readonly TMediaType[];
    readonly maxCount: number;
    readonly maxBytesPerItem: number;
}
export interface ProviderRequest {
    readonly model: string;
    readonly state: JsonValue;
    readonly questions: Questions;
    readonly images?: readonly ImageInput[] | undefined;
    readonly audio?: readonly AudioInput[] | undefined;
    readonly videos?: readonly VideoInput[] | undefined;
    readonly documents?: readonly DocumentInput[] | undefined;
    readonly longContext?: boolean | undefined;
    readonly requestId: string;
}
export interface ProviderResponse {
    readonly model: string;
    readonly revision?: string | undefined;
    /** Standard QuestionResult values, validated independently by the core. */
    readonly answers: Readonly<Record<string, unknown>>;
    readonly usage?: Usage | undefined;
    readonly approximate?: boolean | undefined;
    readonly degraded?: boolean | undefined;
}
export type DecideInput = Omit<DecideRequest, 'model' | 'signal' | 'timeoutMs'>;
export type DecideOutput = Omit<ProviderResponse, 'model' | 'revision'>;
export type DecideImplementation = OperationImplementation<DecideInput, DecideOutput, ModelCapabilities>;
//# sourceMappingURL=provider.d.ts.map