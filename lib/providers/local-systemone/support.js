/** Only presets that passed real checkpoint inference are selectable. */
export const VERIFIED_OLLAMA = ['tev1:0.8b', 'laya:322m-multilingual-bf16'];
export const VERIFIED_LLAMA_CPP = ['d1-2b-gguf', 'd1-omni-2b-gguf'];
export const VERIFIED_OMAI = ['vlx-decide-1.0-2b'];
export const SELECTABLE_LOCAL_MODELS = [
    ...VERIFIED_OLLAMA,
    ...VERIFIED_LLAMA_CPP,
    ...VERIFIED_OMAI,
    'compatible',
];
//# sourceMappingURL=support.js.map