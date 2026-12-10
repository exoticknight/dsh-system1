import type { ModelCapabilities, ProviderModel } from '../../contracts/provider.js';
export declare const LOCAL_SYSTEMONE_DEFAULT_TIMEOUT_MS = 60000;
type Runtime = 'ollama' | 'llama.cpp' | 'omai' | 'hindsight' | 'lemondecider' | 'compatible';
type Preset = ProviderModel & {
    readonly title: string;
    readonly runtime: Runtime;
    readonly baseURL?: string;
    readonly upstreamModel?: string;
    readonly capabilities: ModelCapabilities;
};
export declare const LOCAL_SYSTEMONE_MODELS: readonly [{
    readonly id: 'tev1:0.8b';
    readonly title: 'Tev1 0.8B';
    readonly runtime: 'ollama';
    readonly baseURL: "http://127.0.0.1:11434";
    readonly upstreamModel: 'tev1:0.8b';
    readonly capabilities: {
        readonly primitives: readonly ['noul', 'choice', 'score'];
        readonly maxQuestions: 64;
        readonly maxChoiceOptions: 26;
        readonly maxScoreLevels: 10;
    };
}, {
    readonly id: 'laya:322m-multilingual-bf16';
    readonly title: 'Laya Multilingual 322M';
    readonly runtime: 'ollama';
    readonly baseURL: "http://127.0.0.1:11434";
    readonly upstreamModel: 'laya:322m-multilingual-bf16';
    readonly capabilities: {
        readonly primitives: readonly ['noul', 'choice', 'score'];
        readonly maxQuestions: 64;
        readonly maxChoiceOptions: 255;
        readonly maxScoreLevels: 10;
    };
}, {
    readonly id: 'd3:2b-q8_0';
    readonly title: 'd3 2B (Q8_0)';
    readonly runtime: 'ollama';
    readonly baseURL: "http://127.0.0.1:11434";
    readonly upstreamModel: 'd3:2b-q8_0';
    readonly capabilities: {
        readonly primitives: readonly ['noul', 'choice', 'score'];
        readonly maxChoiceOptions: null;
        readonly maxQuestions: 64;
        readonly maxScoreLevels: 10;
        readonly images: {
            readonly formats: readonly ['image/png', 'image/jpeg', 'image/webp'];
            readonly maxCount: 4;
            readonly maxBytesPerImage: number;
            readonly maxTotalBytes: number;
        };
    };
}, {
    readonly id: 'clef-flash-local:9b-q8_0';
    readonly title: 'Clef Flash 9B (Q8_0, local profile)';
    readonly runtime: 'ollama';
    readonly baseURL: "http://127.0.0.1:11434";
    readonly upstreamModel: 'clef-flash-local:9b-q8_0';
    readonly capabilities: {
        readonly primitives: readonly ['noul', 'choice', 'score'];
        readonly maxChoiceOptions: null;
        readonly maxQuestions: 64;
        readonly maxScoreLevels: 10;
        readonly images: {
            readonly formats: readonly ['image/png', 'image/jpeg', 'image/webp'];
            readonly maxCount: 4;
            readonly maxBytesPerImage: number;
            readonly maxTotalBytes: number;
        };
    };
}, {
    readonly id: 'nimble:9b-q4_K_M';
    readonly title: 'Nimble 9B (Q4_K_M)';
    readonly runtime: 'ollama';
    readonly baseURL: "http://127.0.0.1:11434";
    readonly upstreamModel: 'nimble:9b-q4_K_M';
    readonly capabilities: {
        readonly primitives: readonly ['noul', 'choice', 'score'];
        readonly maxQuestions: 64;
        readonly maxChoiceOptions: 26;
        readonly maxScoreLevels: 10;
    };
}, {
    readonly id: 'd1-2b-gguf';
    readonly title: 'Liquid d1-2B GGUF';
    readonly runtime: 'llama.cpp';
    readonly baseURL: "http://127.0.0.1:8080";
    readonly capabilities: {
        readonly primitives: readonly ['noul', 'choice', 'score'];
        readonly maxQuestions: null;
        readonly maxChoiceOptions: null;
        readonly maxScoreLevels: number;
        readonly images: {
            readonly formats: readonly ['image/png', 'image/jpeg', 'image/webp'];
            readonly maxCount: 4;
            readonly maxBytesPerImage: number;
            readonly maxTotalBytes: number;
        };
        readonly videos: {
            readonly formats: readonly ['video/mp4'];
            readonly maxCount: 1;
            readonly maxBytesPerItem: number;
        };
    };
}, {
    readonly id: 'd1-omni-2b-gguf';
    readonly title: 'Liquid d1-Omni-2B GGUF';
    readonly runtime: 'llama.cpp';
    readonly baseURL: "http://127.0.0.1:8080";
    readonly capabilities: {
        readonly primitives: readonly ['noul', 'choice', 'score'];
        readonly maxQuestions: null;
        readonly maxChoiceOptions: null;
        readonly maxScoreLevels: number;
        readonly images: {
            readonly formats: readonly ['image/png', 'image/jpeg', 'image/webp'];
            readonly maxCount: 4;
            readonly maxBytesPerImage: number;
            readonly maxTotalBytes: number;
        };
        readonly audio: {
            readonly formats: readonly ['audio/wav'];
            readonly maxCount: 1;
            readonly maxBytesPerItem: number;
        };
        readonly videos: {
            readonly formats: readonly ['video/mp4'];
            readonly maxCount: 1;
            readonly maxBytesPerItem: number;
        };
    };
}, {
    readonly id: 'clef-omni-gguf';
    readonly title: 'Clef-Omni GGUF';
    readonly runtime: 'llama.cpp';
    readonly baseURL: "http://127.0.0.1:8080";
    readonly capabilities: {
        readonly primitives: readonly ['noul', 'choice', 'score'];
        readonly maxQuestions: null;
        readonly maxScoreLevels: number;
        readonly images: {
            readonly formats: readonly ['image/png', 'image/jpeg', 'image/webp'];
            readonly maxCount: 4;
            readonly maxBytesPerImage: number;
            readonly maxTotalBytes: number;
        };
        readonly maxChoiceOptions: 255;
        readonly audio: {
            readonly formats: readonly ['audio/wav'];
            readonly maxCount: 1;
            readonly maxBytesPerItem: number;
        };
        readonly videos: {
            readonly formats: readonly ['video/mp4'];
            readonly maxCount: 1;
            readonly maxBytesPerItem: number;
        };
    };
}, {
    readonly id: 'vlx-decide-1.0-2b';
    readonly title: 'OmAI VLX-Decide 1.0 2B';
    readonly runtime: 'omai';
    readonly baseURL: "http://127.0.0.1:8000";
    readonly capabilities: {
        readonly primitives: readonly ['noul', 'choice', 'score'];
        readonly maxQuestions: null;
        readonly maxChoiceOptions: 255;
        readonly maxScoreLevels: 10;
        readonly images: {
            readonly formats: readonly ['image/png', 'image/jpeg', 'image/webp'];
            readonly maxCount: 4;
            readonly maxTotalBytes: number;
            readonly maxBytesPerImage: 8000000;
        };
        readonly videos: {
            readonly formats: readonly ['video/mp4'];
            readonly maxCount: 1;
            readonly maxBytesPerItem: number;
        };
    };
}, {
    readonly id: 'vlx-decide-1.0-27b';
    readonly title: 'OmAI VLX-Decide 1.0 27B';
    readonly runtime: 'omai';
    readonly baseURL: "http://127.0.0.1:8000";
    readonly capabilities: {
        readonly primitives: readonly ['noul', 'choice', 'score'];
        readonly maxQuestions: null;
        readonly maxChoiceOptions: 255;
        readonly maxScoreLevels: 10;
        readonly images: {
            readonly formats: readonly ['image/png', 'image/jpeg', 'image/webp'];
            readonly maxCount: 4;
            readonly maxTotalBytes: number;
            readonly maxBytesPerImage: 8000000;
        };
        readonly videos: {
            readonly formats: readonly ['video/mp4'];
            readonly maxCount: 1;
            readonly maxBytesPerItem: number;
        };
    };
}, {
    readonly id: 'hs-decide-1-flash';
    readonly title: 'Hindsight Decision Flash 0.8B';
    readonly runtime: 'hindsight';
    readonly baseURL: "http://127.0.0.1:18897";
    readonly upstreamModel: 'hs-decide-1-flash';
    readonly capabilities: {
        readonly primitives: readonly ['noul', 'choice', 'score'];
        readonly maxQuestions: null;
        readonly maxChoiceOptions: 255;
        readonly maxScoreLevels: 10;
    };
}, {
    readonly id: 'LemonDecider-4B-v3.2';
    readonly title: 'inclusionAI LemonDecider 4B v3.2';
    readonly runtime: 'lemondecider';
    readonly baseURL: 'http://127.0.0.1:18174';
    readonly capabilities: {
        readonly primitives: readonly ['noul', 'choice', 'score'];
        readonly maxQuestions: null;
        readonly maxChoiceOptions: 255;
        readonly maxScoreLevels: 10;
        readonly images: {
            readonly formats: readonly ['image/png', 'image/jpeg', 'image/webp'];
            readonly maxBytesPerImage: number;
            readonly maxCount: 1;
            readonly maxTotalBytes: number;
        };
    };
}, {
    readonly id: 'compatible';
    readonly title: 'Custom System One (text)';
    readonly runtime: 'compatible';
    readonly capabilities: {
        readonly primitives: readonly ['noul', 'choice', 'score'];
        readonly maxQuestions: null;
        readonly maxChoiceOptions: null;
        readonly maxScoreLevels: null;
    };
}];
export type LocalSystemOneModel = (typeof LOCAL_SYSTEMONE_MODELS)[number]['id'];
export declare function localSystemOnePreset(id: LocalSystemOneModel): Preset;
export {};
//# sourceMappingURL=models.d.ts.map