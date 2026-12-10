import type { Context, Volatile } from '@deepseek-ai/cordis';
import Schema from '@deepseek-ai/schemastery';
import { type LocalSystemOneOptions as AdapterOptions } from './adapter.js';
import { LOCAL_SYSTEMONE_DEFAULT_TIMEOUT_MS, LOCAL_SYSTEMONE_MODELS as allPresets } from './models.js';
import { SELECTABLE_LOCAL_MODELS } from './support.js';
export { LOCAL_SYSTEMONE_DEFAULT_TIMEOUT_MS };
export type LocalSystemOneModel = (typeof SELECTABLE_LOCAL_MODELS)[number];
export type LocalSystemOneOptions = Omit<AdapterOptions, 'model'> & {
    model?: LocalSystemOneModel | undefined;
};
type SelectablePreset = Extract<(typeof allPresets)[number], {
    readonly id: LocalSystemOneModel;
}>;
export declare const LOCAL_SYSTEMONE_MODELS: SelectablePreset[];
export declare function createLocalSystemOneProvider(options?: LocalSystemOneOptions): import("../../index.js").DecideImplementation & import("../decision-implementation.js").DecisionTransport;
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
    timeoutMs: Volatile<number | undefined>;
    apiKeyEnv?: string;
}
export declare const inject: string[];
export declare const Config: Schema<Config, RuntimeConfig>;
export declare function apply(ctx: Context, config: RuntimeConfig): void;
//# sourceMappingURL=index.d.ts.map