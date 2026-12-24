import type { Context, Volatile } from '@deepseek-ai/cordis';
import Schema from '@deepseek-ai/schemastery';
export { createSenseNovaProvider } from './adapter.js';
export { createSenseNovaLocateProvider } from './locate.js';
export { SENSENOVA_BASE_URL, SENSENOVA_DEFAULT_TIMEOUT_MS, normalizeSenseNovaBaseURL } from './config-fields.js';
export { SENSENOVA_MODELS, SENSENOVA_MODEL_ID } from './models.js';
export type { SenseNovaOptions } from './transport.js';
export interface Config {
    id?: string | null;
    baseURL?: string | null;
    timeoutMs?: number | null;
}
interface RuntimeConfig {
    id: string;
    baseURL: Volatile<string>;
    timeoutMs: Volatile<number>;
}
export declare const inject: string[];
export declare const Config: Schema<Config, RuntimeConfig>;
export declare function apply(ctx: Context, config: RuntimeConfig): void;
//# sourceMappingURL=index.d.ts.map