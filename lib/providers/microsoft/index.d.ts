import type { Context, Volatile } from '@deepseek-ai/cordis';
import Schema from '@deepseek-ai/schemastery';
export { createMicrosoftProvider, type MicrosoftOptions } from './adapter.js';
export { MICROSOFT_MODELS } from './models.js';
export interface Config {
    id: string;
    apiKeyEnv: string;
    baseURL: Volatile<string>;
    deployment: Volatile<string>;
    timeoutMs?: Volatile<number | undefined>;
}
interface ConfigInput {
    id?: string | null;
    apiKeyEnv?: string | null;
    baseURL?: string | null;
    deployment?: string | null;
    timeoutMs?: number | null;
}
export declare const inject: string[];
export declare const Config: Schema<ConfigInput, Config>;
export declare function apply(ctx: Context, config: Config): void;
//# sourceMappingURL=index.d.ts.map