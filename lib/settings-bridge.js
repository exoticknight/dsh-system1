import { TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol';
import { credentialRef } from '@deepseek-ai/dsh-credentials';
import { connectionRequest } from './connection-wire.js';
import { initialProbeQuestions } from './core/connection-fixture.js';
import { bundledProviderId, isLocalProvider } from './bundled-providers.js';
import { projectCatalog, SETTINGS_SERVICE, settingsHost } from './settings-wire.js';
export default class SettingsBridge extends TypertRemoteService {
    directory;
    static inject = ['typert'];
    lifetime = new AbortController();
    probeGate = { active: false, previousStart: -Infinity };
    constructor(ctx, directory) {
        super(ctx, SETTINGS_SERVICE);
        this.directory = directory;
        ctx.effect(() => ctx.typert.register(settingsHost), 'dsh-system1 settings directory descriptor');
        ctx.effect(() => () => this.lifetime.abort(), 'dsh-system1 settings directory lifetime');
    }
    async testConnection(raw, signal) {
        const denied = (status) => ({
            status, credential: 'unknown', questions: initialProbeQuestions(),
        });
        if (!ownerInvocation(this.ctx))
            return denied('not_allowed');
        const request = connectionRequest.safeParse(raw);
        if (!request.success)
            return denied('not_allowed');
        const { rowId, providerId, model } = request.data;
        const binding = loadedProviderComponents(this.ctx).find((entry) => entry.rowId === rowId && entry.providerId === providerId);
        if (!binding || (binding.moduleName === 'dsh-system1/providers/laya' && model === 'auto'))
            return denied('model_unavailable');
        const done = AbortSignal.any([signal, this.lifetime.signal]);
        if (done.aborted)
            return denied('cancelled');
        const now = performance.now();
        const gate = this.probeGate;
        if (gate.active || now - gate.previousStart < 1000)
            return denied('busy');
        gate.active = true;
        gate.previousStart = now;
        try {
            const credential = await credentialStatus(this.ctx, binding);
            if (done.aborted)
                return denied('cancelled');
            // Do not reuse the binding if the Loader row was removed or reassigned during the credential read.
            const current = loadedProviderComponents(this.ctx).find((entry) => entry.rowId === rowId);
            if (!current || current.providerId !== providerId || current.keyRef !== binding.keyRef)
                return denied('model_unavailable');
            return await this.directory.probe({ provider: providerId, model }, credential, done);
        }
        catch {
            return denied('provider_error');
        }
        finally {
            gate.active = false;
        }
    }
    async *watch(signal) {
        const done = AbortSignal.any([signal, this.lifetime.signal]);
        let dirty = true;
        let wake;
        const changed = () => { dirty = true; wake?.(); };
        const unsubscribe = this.directory.subscribeCatalog(changed);
        done.addEventListener('abort', changed, { once: true });
        try {
            while (!done.aborted) {
                if (!dirty)
                    await new Promise((resolve) => { wake = resolve; });
                wake = undefined;
                if (done.aborted)
                    break;
                dirty = false;
                const directory = this.directory.getCatalog();
                const providerComponents = loadedProviderComponents(this.ctx).map((entry) => ownerInvocation(this.ctx) ? { ...entry, connectionTest: true } : entry);
                yield projectCatalog(providerComponents.length ? { ...directory, providerComponents } : directory);
            }
        }
        finally {
            unsubscribe();
            done.removeEventListener('abort', changed);
        }
    }
}
/** The Host's settings mirror only carries editable fields. Resolve the immutable
 * instance id and credential reference from the exact Loader entry instead. */
function loadedProviderComponents(ctx) {
    const loader = ctx.get('loader');
    if (!loader)
        return [];
    const bindings = new Map();
    for (const entry of loader.entries()) {
        if (entry.disabled)
            continue;
        const moduleName = entry.options.name;
        const kind = bundledProviderId(entry.options.id, moduleName);
        if (!kind)
            continue;
        const config = entry.fiber?.config;
        if (!config || typeof config !== 'object')
            continue;
        const { id, apiKeyEnv } = config;
        if (typeof id !== 'string' || id.length === 0)
            continue;
        const keyRef = typeof apiKeyEnv === 'string' && /^[A-Za-z_][A-Za-z0-9_]*$/u.test(apiKeyEnv)
            ? apiKeyEnv : undefined;
        if (!keyRef && !isLocalProvider(kind))
            continue;
        // The Loader can visit an entry through both the mounted include and its
        // tree. Its qualified ID is unique; DSH's row config uses the local row ID.
        bindings.set(entry.id, { rowId: entry.options.id, moduleName, providerId: id, ...(keyRef ? { keyRef } : {}) });
    }
    const candidates = [...bindings.values()];
    return candidates.filter(({ rowId, providerId }) => candidates.filter((candidate) => candidate.rowId === rowId ||
        candidate.providerId === providerId).length === 1);
}
function ownerInvocation(ctx) {
    // rc.4 supplies the authenticated principal on the Gateway-owned peer. Older
    // Hosts omit it: their directory remains available but they cannot run tests.
    try {
        const peer = ctx.invocation?.peer;
        return peer?.principal?.kind === 'owner';
    }
    catch {
        // Cordis throws when this property is read outside a Gateway-owned scope.
        return false;
    }
}
async function credentialStatus(ctx, binding) {
    if (!binding.keyRef)
        return 'not_required';
    try {
        const info = await ctx.get('credentials')?.describe(credentialRef(binding.keyRef));
        return info ? info.configured ? 'present' : 'missing' : 'unknown';
    }
    catch {
        return 'unknown';
    }
}
//# sourceMappingURL=settings-bridge.js.map