/** Loader row IDs are stable even when a user renames a runtime instance. */
export declare const bundledProviderModules: {
    readonly typesafe: 'dsh-system1/providers/typesafe';
    readonly laya: 'dsh-system1/providers/laya';
    readonly 'chinese-decision': 'dsh-system1/providers/chinese-decision/desktop';
    readonly meragpt: 'dsh-system1/providers/meragpt';
    readonly liquid: 'dsh-system1/providers/liquid';
    readonly nace: 'dsh-system1/providers/nace';
    readonly cloudflare: 'dsh-system1/providers/cloudflare';
    readonly gemini: 'dsh-system1/providers/gemini';
    readonly openrouter: 'dsh-system1/providers/openrouter';
    readonly volcengine: 'dsh-system1/providers/volcengine';
    readonly microsoft: 'dsh-system1/providers/microsoft';
    readonly openai: 'dsh-system1/providers/openai';
    readonly baseten: 'dsh-system1/providers/baseten';
    readonly heygen: 'dsh-system1/providers/heygen';
    readonly ollama: 'dsh-system1/providers/local-systemone';
    readonly 'llama-cpp': 'dsh-system1/providers/local-systemone';
    readonly omai: 'dsh-system1/providers/local-systemone';
    readonly hindsight: 'dsh-system1/providers/local-systemone';
    readonly 'local-systemone': 'dsh-system1/providers/local-systemone';
};
export type BundledProviderId = keyof typeof bundledProviderModules;
export declare function bundledProviderId(rowId: string, moduleName: string): BundledProviderId | undefined;
export declare function isLocalProvider(id: string): boolean;
//# sourceMappingURL=bundled-providers.d.ts.map