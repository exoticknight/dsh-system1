import { System1InputError } from '../contracts/error.js';
import { decideOperation } from '../contracts/decide.js';
import { locateOperation } from '../contracts/locate.js';
import { extractOperation } from '../contracts/extract.js';
import { operationIdPattern } from '../contracts/operation.js';
export class OperationRegistry {
    operations = new Map();
    listeners = new Set();
    disposed = false;
    registerOperation(definition) {
        this.assertActive();
        if (!operationIdPattern.test(definition.id)
            || !Number.isSafeInteger(definition.version) || definition.version < 1
            || !definition.title.trim() || typeof definition.parseInput !== 'function'
            || typeof definition.parseOutput !== 'function' || typeof definition.checkCapabilities !== 'function')
            throw new System1InputError('An operation needs a stable ID, major version, title and validators.');
        const inputs = definition.inputKinds.map(({ id }) => id);
        if (!inputs.length || inputs.some((id) => !operationIdPattern.test(id)) || new Set(inputs).size !== inputs.length)
            throw new System1InputError('An operation needs unique input kind IDs.');
        if (this.operations.has(definition.id))
            throw new System1InputError(`Operation already registered: ${definition.id}`);
        const toolName = definition.tool?.name;
        if (toolName && (toolName === 'system1_decide'
            || [...this.operations.values()].some(({ definition }) => definition.tool?.name === toolName)))
            throw new System1InputError(`Operation tool already registered: ${toolName}`);
        const entry = {
            definition,
            implementations: new Map(),
            controller: new AbortController(),
        };
        this.operations.set(definition.id, entry);
        this.changed();
        return () => {
            if (this.operations.get(definition.id) !== entry)
                return;
            this.operations.delete(definition.id);
            this.retire(entry);
            this.changed();
        };
    }
    registerImplementation(operation, id, implementation, warn) {
        this.assertActive();
        const owner = this.get(operation);
        if (!owner)
            throw new System1InputError(`Operation is not registered: ${operation.id}`);
        if (implementation.version !== owner.definition.version)
            throw new System1InputError(`Incompatible implementation major version for ${operation.id}.`);
        if (!id.trim() || typeof implementation.timeoutMs !== 'function' || typeof implementation.execute !== 'function')
            throw new System1InputError('An implementation needs a provider ID and timeoutMs and execute methods.');
        if (owner.implementations.has(id))
            throw new System1InputError(`Implementation already registered: ${operation.id}/${id}`);
        const entry = {
            provider: {
                version: implementation.version,
                ...deploymentResolver(implementation, owner.definition.inputKinds.map(({ id }) => id)),
                timeoutMs: implementation.timeoutMs.bind(implementation),
                execute: implementation.execute.bind(implementation),
            },
            controller: new AbortController(),
            ...(warn ? { warn } : {}),
            warnedInvalidCapabilities: false,
        };
        owner.implementations.set(id, entry);
        this.changed();
        return () => {
            if (owner.implementations.get(id) !== entry)
                return;
            owner.implementations.delete(id);
            entry.controller.abort();
            this.changed();
        };
    }
    get(definition) {
        const stored = this.operations.get(definition.id);
        if (!stored)
            return undefined;
        if (stored.definition !== definition) {
            // Desktop hot reload can give a provider another copy of a built-in definition.
            // Keep the host's authoritative definition; custom operations still need their exact descriptor.
            const builtin = stored.definition === decideOperation || stored.definition === locateOperation ||
                stored.definition === extractOperation;
            if (!builtin || stored.definition.version !== definition.version)
                return undefined;
        }
        return stored;
    }
    entries() {
        return this.operations.values();
    }
    subscribe(listener) {
        this.assertActive();
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    }
    changed() {
        for (const listener of [...this.listeners]) {
            try {
                listener();
            }
            catch { /* Observers cannot change registration or config outcomes. */ }
        }
    }
    dispose() {
        this.disposed = true;
        const entries = [...this.operations.values()];
        this.operations.clear();
        for (const entry of entries)
            this.retire(entry);
        this.changed();
        this.listeners.clear();
    }
    assertActive() {
        if (this.disposed)
            throw new System1InputError('System1 service has been disposed.');
    }
    retire(entry) {
        entry.controller.abort();
        const implementations = [...entry.implementations.values()];
        entry.implementations.clear();
        for (const implementation of implementations)
            implementation.controller.abort();
    }
}
export function currentDeployment(provider) {
    return provider.resolveDeployment?.() ?? provider;
}
function deploymentResolver(implementation, inputs) {
    const resolve = implementation.resolveDeployment?.bind(implementation);
    if (!resolve)
        return { models: snapshotModels(implementation.models, inputs) };
    const snapshots = new WeakMap();
    const current = () => {
        const deployment = resolve();
        if (typeof deployment?.execute !== 'function')
            throw new System1InputError('An implementation deployment needs an execute method.');
        const { models } = deployment;
        const snapshot = snapshots.get(models) ?? snapshotModels(models, inputs);
        snapshots.set(models, snapshot);
        return { models: snapshot, execute: deployment.execute.bind(deployment) };
    };
    return { models: current().models, resolveDeployment: current };
}
function snapshotModels(models, allInputs) {
    const checkInputs = (inputs) => {
        if (!inputs.length || inputs.some((id) => !allInputs.includes(id)) || new Set(inputs).size !== inputs.length)
            throw new System1InputError('An implementation must declare supported operation input kinds.');
        return [...inputs];
    };
    if (models?.kind === 'deployment' && typeof models.resolve === 'function')
        return { kind: 'deployment', inputs: checkInputs(models.inputs), resolve: models.resolve.bind(models) };
    if (models?.kind !== 'fixed' || !models.models.length)
        throw new System1InputError('An implementation needs a fixed model catalog or a deployment resolver.');
    const keys = new Set();
    return {
        kind: 'fixed',
        ...(models.unknownModelMessage ? { unknownModelMessage: models.unknownModelMessage } : {}),
        models: models.models.map(({ id, aliases, inputs, capabilities }) => {
            for (const key of [id, ...(aliases ?? [])]) {
                if (!key.trim() || keys.has(key))
                    throw new System1InputError('Implementation model IDs and aliases must be nonempty and unique.');
                keys.add(key);
            }
            return { id, ...(aliases ? { aliases: [...aliases] } : {}), inputs: checkInputs(inputs), capabilities };
        }),
    };
}
export function findFixedModel(models, name) {
    return models.kind === 'fixed'
        ? models.models.find(({ id, aliases }) => id === name || aliases?.includes(name))
        : undefined;
}
//# sourceMappingURL=registry.js.map