import { z } from 'zod';
export declare const probability: z.ZodNumber;
export declare function readBox(raw: unknown): {
    box: {
        left: number;
        top: number;
        right: number;
        bottom: number;
    };
    confidence: number | undefined;
} | undefined;
export declare function readTemporalSegment(raw: unknown): {
    startSeconds: number;
    endSeconds: number;
    locationConfidence?: number;
} | undefined;
//# sourceMappingURL=localization.d.ts.map