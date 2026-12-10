export declare const HINDSIGHT_LOCAL_BASE_URL = "http://127.0.0.1:18897";
/** Presets verified with actual local checkpoint inference. */
export declare const VERIFIED_OLLAMA: readonly ["tev1:0.8b", "laya:322m-multilingual-bf16", "d3:2b-q8_0", "nimble:9b-q4_K_M", "clef-flash-local:9b-q8_0"];
export declare const VERIFIED_LLAMA_CPP: readonly ["d1-2b-gguf", "d1-omni-2b-gguf", "clef-omni-gguf"];
export declare const VERIFIED_OMAI: readonly ["vlx-decide-1.0-2b"];
export declare const VERIFIED_HINDSIGHT: readonly ["hs-decide-1-flash"];
export declare const VERIFIED_LEMONDECIDER: readonly ["LemonDecider-4B-v3.2"];
/** Larger checkpoint served by the same vendor HTTP contract as the verified 2B model. */
export declare const COMPATIBLE_OMAI: readonly ["vlx-decide-1.0-27b"];
export declare const SUPPORTED_OMAI: readonly ["vlx-decide-1.0-2b", "vlx-decide-1.0-27b"];
export declare const SELECTABLE_LOCAL_MODELS: readonly ["tev1:0.8b", "laya:322m-multilingual-bf16", "d3:2b-q8_0", "nimble:9b-q4_K_M", "clef-flash-local:9b-q8_0", "d1-2b-gguf", "d1-omni-2b-gguf", "clef-omni-gguf", "vlx-decide-1.0-2b", "vlx-decide-1.0-27b", "hs-decide-1-flash", "LemonDecider-4B-v3.2", "compatible"];
//# sourceMappingURL=support.d.ts.map