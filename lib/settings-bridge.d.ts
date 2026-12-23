import type { Context } from '@deepseek-ai/cordis';
import { TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol';
import type { ConnectionRequest, ConnectionResult, CredentialStatus } from './connection-wire.js';
import type { ModelRef } from './contracts/request.js';
import type { OperationCatalog } from './contracts/operation.js';
import { settingsHost } from './settings-wire.js';
import type { SettingsCatalog } from './settings-wire.js';
interface Directory {
    probe(model: ModelRef, credential: CredentialStatus, signal: AbortSignal): Promise<ConnectionResult>;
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
    private readonly probeGate;
    constructor(ctx: Context, directory: Directory);
    testConnection(raw: ConnectionRequest, signal: AbortSignal): Promise<ConnectionResult>;
    watch(signal: AbortSignal): AsyncGenerator<SettingsCatalog>;
}
export {};
//# sourceMappingURL=settings-bridge.d.ts.map