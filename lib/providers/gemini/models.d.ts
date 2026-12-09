export declare const GEMINI_MODEL = "gemini-decision-1";
export declare const GEMINI_MODELS: readonly [{
    readonly id: "gemini-decision-1";
}];
export declare const GEMINI_CAPABILITIES: {
    readonly primitives: readonly ["noul", "choice", "score"];
    readonly maxQuestions: 1000;
    readonly maxChoiceOptions: 255;
    readonly maxScoreLevels: 255;
    readonly images: {
        readonly formats: readonly ["image/png", "image/jpeg", "image/webp"];
        readonly maxCount: 16;
        readonly maxBytesPerImage: number;
        readonly maxTotalBytes: number;
    };
    readonly audio: {
        readonly formats: readonly ["audio/wav", "audio/mpeg"];
        readonly maxCount: 16;
        readonly maxBytesPerItem: number;
    };
    readonly videos: {
        readonly formats: readonly ["video/mp4", "video/webm"];
        readonly maxCount: 16;
        readonly maxBytesPerItem: number;
    };
    readonly documents: {
        readonly formats: readonly ["application/pdf"];
        readonly maxCount: 16;
        readonly maxBytesPerItem: number;
    };
    readonly context: {
        readonly maxTokens: 262144;
        readonly includesQuestions: true;
    };
};
//# sourceMappingURL=models.d.ts.map