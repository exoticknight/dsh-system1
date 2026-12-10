import type { Context, Volatile } from '@deepseek-ai/cordis';
import Schema from '@deepseek-ai/schemastery';
export { createBasetenProvider, type BasetenOptions } from './adapter.js';
export { BASETEN_MODELS } from './models.js';
export interface Config {
    id: string;
    apiKeyEnv: string;
    timeoutMs?: Volatile<number | undefined>;
}
interface ConfigInput {
    id?: string | null;
    apiKeyEnv?: string | null;
    timeoutMs?: number | null;
}
export declare const inject: string[];
export declare const Config: Schema<ConfigInput, Config>;
export declare function apply(ctx: Context, config: Config): void;
//# sourceMappingURL=index.d.ts.map