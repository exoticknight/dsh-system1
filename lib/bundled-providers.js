/** Loader row IDs are stable even when a user renames a runtime instance. */
export const bundledProviderModules = {
    typesafe: 'dsh-system1/providers/typesafe',
    laya: 'dsh-system1/providers/laya',
    'chinese-decision': 'dsh-system1/providers/chinese-decision/desktop',
    meragpt: 'dsh-system1/providers/meragpt',
    liquid: 'dsh-system1/providers/liquid',
    nace: 'dsh-system1/providers/nace',
    cloudflare: 'dsh-system1/providers/cloudflare',
    gemini: 'dsh-system1/providers/gemini',
    openrouter: 'dsh-system1/providers/openrouter',
    volcengine: 'dsh-system1/providers/volcengine',
    microsoft: 'dsh-system1/providers/microsoft',
    openai: 'dsh-system1/providers/openai',
    baseten: 'dsh-system1/providers/baseten',
    heygen: 'dsh-system1/providers/heygen',
    ollama: 'dsh-system1/providers/ollama',
    'llama-cpp': 'dsh-system1/providers/llama-cpp',
    omai: 'dsh-system1/providers/omai',
    hindsight: 'dsh-system1/providers/hindsight',
    'local-systemone': 'dsh-system1/providers/local-systemone',
};
export function bundledProviderId(rowId, moduleName) {
    if (!rowId.startsWith('system1-'))
        return undefined;
    const id = rowId.slice('system1-'.length);
    return Object.hasOwn(bundledProviderModules, id) && bundledProviderModules[id] === moduleName ? id : undefined;
}
export function isLocalProvider(id) {
    return localProviderIds.has(id);
}
const localProviderIds = new Set([
    'laya', 'chinese-decision', 'ollama', 'llama-cpp', 'omai', 'hindsight', 'local-systemone',
]);
//# sourceMappingURL=bundled-providers.js.map