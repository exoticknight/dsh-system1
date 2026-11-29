import Schema from '@deepseek-ai/schemastery';
import { decideOperation } from '../../index.js';
import { createChineseDecisionImplementation } from './adapter.js';
import { configFields } from './config-fields.js';
import { inject } from './index.js';
import { CHINESE_DECISION_AUTO_MODEL } from './models.js';
export { inject };
export const Config = Schema.object({
    id: configFields.id,
    baseURL: configFields.baseURL.volatile(),
    timeoutMs: configFields.timeoutMs.volatile(),
});
const intervalMs = 10_000;
const probeTimeoutMs = 2_500;
export function apply(ctx, config) {
    ctx.effect(() => {
        let endpoint;
        let model;
        let unregister;
        let consecutiveProbeFailures = 0;
        let reportedRegistrationError = false;
        let timer;
        function stopEndpoint() {
            endpoint?.lifetime.abort();
            clearTimeout(timer);
            unregister?.();
            unregister = undefined;
            model = undefined;
            consecutiveProbeFailures = 0;
            reportedRegistrationError = false;
        }
        async function refresh(current) {
            const { url, lifetime } = current;
            const detection = await detectModel(url, lifetime.signal);
            if (lifetime.signal.aborted)
                return;
            consecutiveProbeFailures = detection === undefined ? consecutiveProbeFailures + 1 : 0;
            // Don't retire (and cancel requests on) a known model for one transient miss.
            const next = detection === undefined && consecutiveProbeFailures === 1 ? model : detection ?? undefined;
            if (next !== model) {
                unregister?.();
                unregister = undefined;
                model = undefined;
                if (next) {
                    try {
                        unregister = ctx.system1.registerImplementation(decideOperation, config.id, createChineseDecisionImplementation({
                            baseURL: url,
                            model: next,
                            resolveTimeoutMs: () => config.timeoutMs.get(),
                        }, [CHINESE_DECISION_AUTO_MODEL]));
                        model = next;
                        reportedRegistrationError = false;
                    }
                    catch {
                        if (!reportedRegistrationError)
                            ctx.logger.warn('Could not register the detected Chinese Decision model; retrying.');
                        reportedRegistrationError = true;
                    }
                }
            }
            timer = setTimeout(() => { void refresh(current); }, intervalMs);
            timer.unref();
        }
        function updateEndpoint() {
            const url = config.baseURL.get().trim().replace(/\/+$/u, '');
            if (url === endpoint?.url)
                return;
            stopEndpoint();
            endpoint = { url, lifetime: new AbortController() };
            void refresh(endpoint);
        }
        const stop = ctx.on('loader/volatile-update', updateEndpoint);
        updateEndpoint();
        return () => {
            stop();
            stopEndpoint();
        };
    });
}
async function detectModel(baseURL, signal) {
    try {
        const response = await fetch(`${baseURL}/health`, {
            redirect: 'error',
            signal: AbortSignal.any([signal, AbortSignal.timeout(probeTimeoutMs)]),
            headers: { accept: 'application/json' },
        });
        if (!response.ok) {
            await response.body?.cancel();
            return undefined;
        }
        const health = await response.json();
        if (health?.status !== 'ok' || typeof health.model !== 'string')
            return undefined;
        // The upstream uses the same decision wire protocol across pure checkpoint sizes.
        return /^chinese-decision-[0-9]+(?:\.[0-9]+)?b$/u.test(health.model) ? health.model : null;
    }
    catch {
        return undefined;
    }
}
//# sourceMappingURL=desktop.js.map