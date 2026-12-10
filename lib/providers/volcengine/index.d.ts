import type { Context, Volatile } from '@deepseek-ai/cordis';
import Schema from '@deepseek-ai/schemastery';
export { createVolcengineProvider, type VolcengineOptions } from './adapter.js';
export { VOLCENGINE_MODELS } from './models.js';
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