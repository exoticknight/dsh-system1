import Schema from '@deepseek-ai/schemastery';
import { decideOperation } from '../../index.js';
import { configFields } from './config-fields.js';
import { createChineseDecisionProvider } from './adapter.js';
export { createChineseDecisionProvider } from './adapter.js';
export { CHINESE_DECISION_MODELS } from './models.js';
export const inject = ['system1'];
export const Config = Schema.object(configFields);
export function apply(ctx, config) {
    const provider = createChineseDecisionProvider(config);
    ctx.effect(() => ctx.system1.registerImplementation(decideOperation, config.id, provider));
}
//# sourceMappingURL=index.js.map