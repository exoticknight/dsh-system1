import type { Context, Volatile } from '@deepseek-ai/cordis';
import Schema from '@deepseek-ai/schemastery';
import { type LocalSystemOneModel } from './models.js';
export { createLocalSystemOneProvider, type LocalSystemOneOptions } from './adapter.js';
export { LOCAL_SYSTEMONE_MODELS, LOCAL_SYSTEMONE_DEFAULT_TIMEOUT_MS, type LocalSystemOneModel } from './models.js';
export interface Config {
    id?: string | null;
    model?: LocalSystemOneModel | null;
    baseURL?: string | null;
    upstreamModel?: string | null;
    allowRemote?: boolean | null;
    timeoutMs?: number | null;
    apiKeyEnv?: string | null;
}
interface RuntimeConfig {
    id: string;
    model: Volatile<LocalSystemOneModel>;
    baseURL: Volatile<string | undefined>;
    upstreamModel: Volatile<string | undefined>;
    allowRemote: Volatile<boolean>;
    timeoutMs: Volatile<number>;
    apiKeyEnv?: string;
}
export declare const inject: string[];
export declare const Config: Schema<Config, RuntimeConfig>;
export declare function apply(ctx: Context, config: RuntimeConfig): void;
//# sourceMappingURL=index.d.ts.map