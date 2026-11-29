import Schema from '@deepseek-ai/schemastery';
import { decideOperation } from '../../index.js';
import { createChineseDecisionDesktopProvider } from './adapter.js';
import { configFields } from './config-fields.js';
import { inject } from './index.js';
export { inject };
export const Config = Schema.object({
    id: configFields.id,
    baseURL: configFields.baseURL.volatile(),
    timeoutMs: configFields.timeoutMs.volatile(),
});
export function apply(ctx, config) {
    ctx.effect(() => ctx.system1.registerImplementation(decideOperation, config.id, createChineseDecisionDesktopProvider({
        resolveBaseURL: () => config.baseURL.get(),
        resolveTimeoutMs: () => config.timeoutMs.get(),
    })));
}
//# sourceMappingURL=desktop.js.map