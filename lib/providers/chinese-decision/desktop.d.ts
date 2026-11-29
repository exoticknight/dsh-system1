import type { Context, Volatile } from '@deepseek-ai/cordis';
import Schema from '@deepseek-ai/schemastery';
import { inject } from './index.js';
import type { ChineseDecisionModel } from './models.js';
export { inject };
declare module '@deepseek-ai/cordis' {
    interface Events {
        'loader/volatile-update'(paths: readonly (readonly string[])[]): void;
    }
}
type RuntimeConfig = {
    id: string;
    baseURL: Volatile<string>;
    timeoutMs: Volatile<number>;
    model: Volatile<ChineseDecisionModel>;
};
export declare const Config: Schema<Schemastery.ObjectS<NoInfer<{
    id: Schema<string, string, "defined">;
    baseURL: Schema<string, string, "volatile-defined">;
    timeoutMs: Schema<number, number, "volatile-defined">;
    model: Schema<"chinese-decision-0.8b" | "chinese-decision-2b" | "chinese-decision-4b", "chinese-decision-0.8b" | "chinese-decision-2b" | "chinese-decision-4b", "volatile-defined">;
}>>, Schemastery.ObjectT<NoInfer<{
    id: Schema<string, string, "defined">;
    baseURL: Schema<string, string, "volatile-defined">;
    timeoutMs: Schema<number, number, "volatile-defined">;
    model: Schema<"chinese-decision-0.8b" | "chinese-decision-2b" | "chinese-decision-4b", "chinese-decision-0.8b" | "chinese-decision-2b" | "chinese-decision-4b", "volatile-defined">;
}>>, "plain">;
export declare function apply(ctx: Context, config: RuntimeConfig): void;
//# sourceMappingURL=desktop.d.ts.map