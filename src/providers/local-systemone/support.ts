import type { LocalSystemOneModel } from './models.js'

export const HINDSIGHT_LOCAL_BASE_URL = 'http://127.0.0.1:18897'

/** Presets verified with actual local checkpoint inference. */
export const VERIFIED_OLLAMA = [
  'tev1:0.8b', 'laya:322m-multilingual-bf16', 'd3:2b-q8_0',
  'nimble:9b-q4_K_M', 'clef-flash-local:9b-q8_0',
] as const satisfies readonly LocalSystemOneModel[]
export const VERIFIED_LLAMA_CPP = ['d1-2b-gguf', 'd1-omni-2b-gguf', 'clef-omni-gguf'] as const satisfies readonly LocalSystemOneModel[]
export const VERIFIED_OMAI = ['vlx-decide-1.0-2b'] as const satisfies readonly LocalSystemOneModel[]
export const VERIFIED_HINDSIGHT = ['hs-decide-1-flash'] as const satisfies readonly LocalSystemOneModel[]
export const VERIFIED_LEMONDECIDER = ['LemonDecider-4B-v3.2'] as const satisfies readonly LocalSystemOneModel[]
/** Larger checkpoint served by the same vendor HTTP contract as the verified 2B model. */
export const COMPATIBLE_OMAI = ['vlx-decide-1.0-27b'] as const satisfies readonly LocalSystemOneModel[]
export const SUPPORTED_OMAI = [...VERIFIED_OMAI, ...COMPATIBLE_OMAI] as const

export const SELECTABLE_LOCAL_MODELS = [
  ...VERIFIED_OLLAMA,
  ...VERIFIED_LLAMA_CPP,
  ...SUPPORTED_OMAI,
  ...VERIFIED_HINDSIGHT,
  ...VERIFIED_LEMONDECIDER,
  'compatible',
] as const satisfies readonly LocalSystemOneModel[]
