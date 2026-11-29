import type { Context, Volatile } from '@deepseek-ai/cordis';
import Schema from '@deepseek-ai/schemastery';
import type { ChineseDecisionModel } from './models.js';
export { createChineseDecisionProvider, type ChineseDecisionOptions } from './adapter.js';
export { CHINESE_DECISION_MODELS, type ChineseDecisionModel } from './models.js';
export interface Config {
    id: string;
    baseURL: string;
    timeoutMs: number;
    model?: ChineseDecisionModel;
}
interface RuntimeConfig {
    id: string;
    baseURL: Volatile<string>;
    timeoutMs: Volatile<number>;
    model: ChineseDecisionModel;
}
export declare const inject: string[];
export declare const Config: Schema<Schemastery.ObjectS<NoInfer<{
    id: Schema<string, string, "defined">;
    baseURL: Schema<string, string, "volatile-defined">;
    timeoutMs: Schema<number, number, "volatile-defined">;
    model: Schema<"chinese-decision-0.8b" | "chinese-decision-2b" | "chinese-decision-4b", "chinese-decision-0.8b" | "chinese-decision-2b" | "chinese-decision-4b", "defined">;
}>>, Schemastery.ObjectT<NoInfer<{
    id: Schema<string, string, "defined">;
    baseURL: Schema<string, string, "volatile-defined">;
    timeoutMs: Schema<number, number, "volatile-defined">;
    model: Schema<"chinese-decision-0.8b" | "chinese-decision-2b" | "chinese-decision-4b", "chinese-decision-0.8b" | "chinese-decision-2b" | "chinese-decision-4b", "defined">;
}>>, "plain">;
export declare function apply(ctx: Context, config: Config | RuntimeConfig): void;
//# sourceMappingURL=index.d.ts.map