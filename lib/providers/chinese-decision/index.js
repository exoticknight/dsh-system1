import Schema from '@deepseek-ai/schemastery';
import { decideOperation } from '../../index.js';
import { CHINESE_DECISION_DEFAULT_BASE_URL, CHINESE_DECISION_DEFAULT_TIMEOUT_MS, CHINESE_DECISION_MODELS, } from './models.js';
import { createChineseDecisionProvider } from './adapter.js';
export { createChineseDecisionProvider } from './adapter.js';
export { CHINESE_DECISION_MODELS } from './models.js';
export const inject = ['system1'];
export const Config = Schema.object({
    id: Schema.string().default('chinese-decision'),
    baseURL: Schema.string().default(CHINESE_DECISION_DEFAULT_BASE_URL).volatile(),
    timeoutMs: Schema.number().min(1).max(2147483647).step(1).default(CHINESE_DECISION_DEFAULT_TIMEOUT_MS).volatile(),
    model: Schema.union(CHINESE_DECISION_MODELS.map(({ id }) => Schema.const(id)))
        .default(CHINESE_DECISION_MODELS[0].id),
});
export function apply(ctx, config) {
    const provider = createChineseDecisionProvider({
        model: config.model ?? CHINESE_DECISION_MODELS[0].id,
        resolveBaseURL: () => readValue(config.baseURL),
        resolveTimeoutMs: () => readValue(config.timeoutMs),
    });
    ctx.effect(() => ctx.system1.registerImplementation(decideOperation, config.id, provider));
}
function readValue(value) {
    return typeof value === 'object' && value !== null && 'get' in value ? value.get() : value;
}
//# sourceMappingURL=index.js.map