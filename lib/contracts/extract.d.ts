import type { DecisionError } from './error.js';
import type { OperationMeta, OperationResult } from './operation.js';
export type ExtractField = {
    readonly type: 'text' | 'date';
    readonly instructions: string;
} | {
    readonly type: 'number';
    readonly instructions: string;
    readonly unit?: string | undefined;
};
export type ExtractFields = Readonly<Record<string, ExtractField>>;
export interface ExtractInput<F extends ExtractFields = ExtractFields> {
    readonly text: string;
    readonly fields: F;
}
interface ExtractEvidence {
    readonly text: string;
    /** Half-open Unicode code point range in the exact source text. */
    readonly start: number;
    readonly end: number;
}
interface ExtractionContext {
    readonly evidence?: ExtractEvidence | undefined;
    readonly presenceProbability?: number | undefined;
}
export type ExtractValue<K extends ExtractField['type'] = ExtractField['type']> = ExtractionContext & (K extends 'number' ? {
    readonly type: 'number';
    readonly value: number | null;
    readonly unit?: string | undefined;
} : {
    readonly type: K;
    readonly value: string | null;
});
export type ExtractFieldResult<K extends ExtractField['type'] = ExtractField['type']> = {
    readonly status: 'ok';
    readonly answer: ExtractValue<K>;
} | {
    readonly status: 'error';
    readonly error: DecisionError;
};
export interface ExtractOutput<F extends ExtractFields = ExtractFields> {
    readonly fields: {
        readonly [K in keyof F]: ExtractFieldResult<F[K]['type']>;
    };
}
export type ExtractResult<F extends ExtractFields = ExtractFields> = ({
    readonly status: 'ok';
    readonly meta: OperationMeta;
} & ExtractOutput<F>) | Extract<OperationResult<ExtractOutput>, {
    status: 'error';
}>;
export interface ExtractCapabilities {
    readonly fieldTypes: readonly ExtractField['type'][];
    readonly checkInput?: (input: ExtractInput) => DecisionError | undefined;
}
export declare function toExtractResult<F extends ExtractFields>(result: OperationResult<ExtractOutput>): ExtractResult<F>;
export declare const extractOperation: import("./operation.js").OperationDefinition<ExtractInput<Readonly<Record<string, ExtractField>>>, ExtractOutput<Readonly<Record<string, ExtractField>>>, ExtractCapabilities>;
export {};
//# sourceMappingURL=extract.d.ts.map