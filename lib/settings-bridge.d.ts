import type { Context } from '@deepseek-ai/cordis';
import { TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol';
import type { OperationCatalog } from './contracts/operation.js';
import { settingsHost } from './settings-wire.js';
import type { SettingsCatalog } from './settings-wire.js';
interface Directory {
    getCatalog(): OperationCatalog;
    subscribeCatalog(listener: () => void): () => void;
}
declare module '@deepseek-ai/dsh-typert-protocol' {
    interface TypertRegistryContract {
        register(contribution: typeof settingsHost): () => void | Promise<void>;
    }
}
export default class SettingsBridge extends TypertRemoteService {
    private readonly directory;
    static inject: string[];
    private readonly lifetime;
    constructor(ctx: Context, directory: Directory);
    watch(signal: AbortSignal): AsyncGenerator<SettingsCatalog>;
}
export {};
//# sourceMappingURL=settings-bridge.d.ts.map