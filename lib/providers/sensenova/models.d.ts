export declare const SENSENOVA_MODEL_ID = "SenseNova-Decision";
export declare const SENSENOVA_MAX_QUESTIONS = 256;
export declare const SENSENOVA_CAPABILITIES: {
    readonly primitives: readonly ["noul", "choice", "multi_choice", "score", "box"];
    readonly maxQuestions: 256;
    readonly maxChoiceOptions: 255;
    readonly maxScoreLevels: 10;
    readonly images: {
        readonly formats: readonly ["image/png", "image/jpeg"];
        readonly maxCount: 16;
        readonly maxBytesPerImage: number;
        readonly maxTotalBytes: number;
    };
    readonly videos: {
        readonly formats: readonly ["video/mp4"];
        readonly maxCount: 1;
        readonly maxBytesPerItem: number;
    };
};
export declare const SENSENOVA_MODELS: readonly [{
    readonly id: "SenseNova-Decision";
    readonly title: 'SenseNova-Decision';
    readonly capabilities: {
        readonly primitives: readonly ["noul", "choice", "multi_choice", "score", "box"];
        readonly maxQuestions: 256;
        readonly maxChoiceOptions: 255;
        readonly maxScoreLevels: 10;
        readonly images: {
            readonly formats: readonly ["image/png", "image/jpeg"];
            readonly maxCount: 16;
            readonly maxBytesPerImage: number;
            readonly maxTotalBytes: number;
        };
        readonly videos: {
            readonly formats: readonly ["video/mp4"];
            readonly maxCount: 1;
            readonly maxBytesPerItem: number;
        };
    };
}];
//# sourceMappingURL=models.d.ts.map