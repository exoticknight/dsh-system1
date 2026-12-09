import Schema from '@deepseek-ai/schemastery';
import { credentialRef, isCredentialRefName } from '@deepseek-ai/dsh-credentials';
import { decideOperation } from '../../index.js';
import { createOpenRouterProvider } from './adapter.js';
export { createOpenRouterProvider } from './adapter.js';
export { OPENROUTER_MODELS, OPENROUTER_PAID_MODELS } from './models.js';
export const inject = ['system1'];
export const Config = Schema.object({
    id: Schema.string().default('openrouter'),
    apiKeyEnv: Schema.string()
        .role('credential-ref')
        .pattern(/^[A-Za-z_][A-Za-z0-9_]*$/u)
        .default('OPENROUTER_API_KEY'),
    allowPaidLiquid: Schema.boolean().default(false).volatile(),
    timeoutMs: Schema.number().min(1).max(2147483647).step(1).volatile(),
});
export function apply(ctx, config) {
    const makeProvider = (allowPaidLiquid) => createOpenRouterProvider({
        allowPaidLiquid,
        resolveApiKey: async () => {
            const ref = config.apiKeyEnv;
            if (!isCredentialRefName(ref))
                return undefined;
            const credentials = ctx.get('credentials');
            if (credentials)
                return (await credentials.resolve(credentialRef(ref)))?.value;
            return process.env[ref];
        },
        resolveTimeoutMs: () => config.timeoutMs?.get(),
    });
    const free = makeProvider(false);
    const paid = makeProvider(true);
    const resolveDeployment = () => config.allowPaidLiquid.get() ? paid : free;
    ctx.effect(() => ctx.system1.registerImplementation(decideOperation, config.id, { ...free, resolveDeployment }));
    ctx.on('loader/volatile-update', (paths) => {
        if (paths.some(([field]) => field === 'allowPaidLiquid'))
            ctx.system1.refreshCatalog();
    });
}
//# sourceMappingURL=index.js.map