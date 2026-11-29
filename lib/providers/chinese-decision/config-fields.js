import Schema from '@deepseek-ai/schemastery';
import { CHINESE_DECISION_DEFAULT_BASE_URL, CHINESE_DECISION_DEFAULT_TIMEOUT_MS, CHINESE_DECISION_MODELS, } from './models.js';
export const configFields = {
    id: Schema.string().default('chinese-decision'),
    baseURL: Schema.string().default(CHINESE_DECISION_DEFAULT_BASE_URL),
    timeoutMs: Schema.number().min(1).max(2147483647).step(1).default(CHINESE_DECISION_DEFAULT_TIMEOUT_MS),
    model: Schema.union(CHINESE_DECISION_MODELS.map(({ id }) => Schema.const(id)))
        .default(CHINESE_DECISION_MODELS[0].id),
};
//# sourceMappingURL=config-fields.js.map