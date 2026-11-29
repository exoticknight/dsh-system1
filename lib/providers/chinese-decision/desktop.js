import Schema from '@deepseek-ai/schemastery';
import { decideOperation } from '../../index.js';
import { createChineseDecisionProvider } from './adapter.js';
import { configFields } from './config-fields.js';
import { inject } from './index.js';
export { inject };
export const Config = Schema.object({
    id: configFields.id,
    baseURL: configFields.baseURL.volatile(),
    timeoutMs: configFields.timeoutMs.volatile(),
    model: configFields.model.volatile(),
});
export function apply(ctx, config) {
    const register = (model) => ctx.system1.registerImplementation(decideOperation, config.id, createChineseDecisionProvider({
        model,
        resolveBaseURL: () => config.baseURL.get(),
        resolveTimeoutMs: () => config.timeoutMs.get(),
    }));
    ctx.effect(() => {
        let model = config.model.get();
        let dispose = register(model);
        const stop = ctx.on('loader/volatile-update', () => {
            const next = config.model.get();
            if (model === next)
                return;
            dispose();
            model = next;
            dispose = register(model);
        });
        return () => {
            stop();
            dispose();
        };
    });
}
//# sourceMappingURL=desktop.js.map