import type { ModelCapabilities, ProviderModel } from '../../contracts/provider.js'
import { HINDSIGHT_LOCAL_BASE_URL } from './support.js'

export const LOCAL_SYSTEMONE_DEFAULT_TIMEOUT_MS = 60_000

type Runtime = 'ollama' | 'llama.cpp' | 'omai' | 'hindsight' | 'lemondecider' | 'compatible'
type Preset = ProviderModel & {
  readonly title: string
  readonly runtime: Runtime
  readonly baseURL?: string
  readonly upstreamModel?: string
  readonly capabilities: ModelCapabilities
}

const mib = 1024 * 1024
// Route budgets, not architecture limits. The runtimes also enforce their
// launch-specific prompt, projector and memory budgets.
const images = {
  formats: ['image/png', 'image/jpeg', 'image/webp'],
  maxCount: 4, maxBytesPerImage: 8 * mib, maxTotalBytes: 16 * mib,
} as const
const audio = {
  formats: ['audio/wav'], maxCount: 1, maxBytesPerItem: 8 * mib,
} as const
const videos = {
  formats: ['video/mp4'], maxCount: 1, maxBytesPerItem: 16 * mib,
} as const

const shared = {
  primitives: ['noul', 'choice', 'score'],
  maxQuestions: null,
  maxChoiceOptions: null,
  maxScoreLevels: null,
} as const
const llama = { ...shared, maxScoreLevels: 10, images }
const omai = {
  ...shared, maxChoiceOptions: 255, maxScoreLevels: 10,
  images: { ...images, maxBytesPerImage: 8_000_000 }, videos,
} as const
const ollamaURL = 'http://127.0.0.1:11434'
const llamaURL = 'http://127.0.0.1:8080'
const pythonURL = 'http://127.0.0.1:8000'

export const LOCAL_SYSTEMONE_MODELS = [
  {
    id: 'tev1:0.8b', title: 'Tev1 0.8B', runtime: 'ollama', baseURL: ollamaURL,
    upstreamModel: 'tev1:0.8b',
    capabilities: { ...shared, maxQuestions: 64, maxChoiceOptions: 26, maxScoreLevels: 10 },
  },
  {
    id: 'laya:322m-multilingual-bf16', title: 'Laya Multilingual 322M', runtime: 'ollama', baseURL: ollamaURL,
    upstreamModel: 'laya:322m-multilingual-bf16',
    capabilities: { ...shared, maxQuestions: 64, maxChoiceOptions: 255, maxScoreLevels: 10 },
  },
  {
    id: 'd3:2b-q8_0', title: 'd3 2B (Q8_0)', runtime: 'ollama', baseURL: ollamaURL,
    upstreamModel: 'd3:2b-q8_0',
    capabilities: { ...shared, maxQuestions: 64, maxScoreLevels: 10, images },
  },
  {
    id: 'clef-flash-local:9b-q8_0', title: 'Clef Flash 9B (Q8_0, local profile)', runtime: 'ollama', baseURL: ollamaURL,
    upstreamModel: 'clef-flash-local:9b-q8_0',
    capabilities: { ...shared, maxQuestions: 64, maxScoreLevels: 10, images },
  },
  {
    id: 'nimble:9b-q4_K_M', title: 'Nimble 9B (Q4_K_M)', runtime: 'ollama', baseURL: ollamaURL,
    upstreamModel: 'nimble:9b-q4_K_M',
    capabilities: { ...shared, maxQuestions: 64, maxChoiceOptions: 26, maxScoreLevels: 10 },
  },
  {
    id: 'd1-2b-gguf', title: 'Liquid d1-2B GGUF', runtime: 'llama.cpp', baseURL: llamaURL,
    capabilities: { ...llama, videos },
  },
  {
    id: 'd1-omni-2b-gguf', title: 'Liquid d1-Omni-2B GGUF', runtime: 'llama.cpp', baseURL: llamaURL,
    capabilities: { ...llama, audio, videos },
  },
  {
    id: 'clef-omni-gguf', title: 'Clef-Omni GGUF', runtime: 'llama.cpp', baseURL: llamaURL,
    capabilities: { ...llama, maxChoiceOptions: 255, audio, videos },
  },
  {
    id: 'vlx-decide-1.0-2b', title: 'OmAI VLX-Decide 1.0 2B', runtime: 'omai', baseURL: pythonURL,
    capabilities: omai,
  },
  {
    id: 'vlx-decide-1.0-27b', title: 'OmAI VLX-Decide 1.0 27B', runtime: 'omai', baseURL: pythonURL,
    capabilities: omai,
  },
  {
    id: 'hs-decide-1-flash', title: 'Hindsight Decision Flash 0.8B', runtime: 'hindsight', baseURL: HINDSIGHT_LOCAL_BASE_URL,
    upstreamModel: 'hs-decide-1-flash',
    capabilities: { ...shared, maxChoiceOptions: 255, maxScoreLevels: 10 },
  },
  {
    id: 'LemonDecider-4B-v3.2', title: 'inclusionAI LemonDecider 4B v3.2',
    runtime: 'lemondecider', baseURL: 'http://127.0.0.1:18174',
    capabilities: {
      ...shared, maxChoiceOptions: 255, maxScoreLevels: 10,
      images: { ...images, maxCount: 1, maxTotalBytes: 8 * mib },
    },
  },
  {
    id: 'compatible', title: 'Custom System One (text)', runtime: 'compatible',
    capabilities: shared,
  },
] as const satisfies readonly Preset[]

export type LocalSystemOneModel = (typeof LOCAL_SYSTEMONE_MODELS)[number]['id']
export function localSystemOnePreset(id: LocalSystemOneModel): Preset {
  const preset = LOCAL_SYSTEMONE_MODELS.find((item) => item.id === id)
  if (!preset) throw new TypeError('Unknown self-hosted Decision preset.')
  return preset
}
