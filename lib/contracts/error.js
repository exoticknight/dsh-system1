/** Invalid caller input; no provider request has been sent. */
export class System1InputError extends Error {
    name = 'System1InputError';
}
/** The operation is disabled in this service; no provider request has been sent. */
export class System1OperationDisabledError extends Error {
    operationId;
    name = 'System1OperationDisabledError';
    constructor(operationId) {
        super(`System1 operation is disabled: ${operationId}.`);
        this.operationId = operationId;
    }
}
// Providers and the host can load separate copies of the package in one process.
const providerErrorBrand = Symbol.for('dsh-system1/System1ProviderError');
/** A provider can report a classified, safe-to-display operational failure. */
export class System1ProviderError extends Error {
    detail;
    disposition;
    requestSent;
    name = 'System1ProviderError';
    /**
     * @param disposition New operations stop on anything other than `fallback`.
     * Decision preserves its legacy fallback behavior, except `do-not-forward`
     * also stops Decision when replaying the input would cross a protected boundary.
     * @param requestSent Set false if the input was not sent (for example, a missing credential).
     */
    constructor(detail, disposition = 'stop', requestSent) {
        super(detail.message);
        this.detail = detail;
        this.disposition = disposition;
        this.requestSent = requestSent;
        Object.defineProperty(this, providerErrorBrand, { value: true });
    }
}
/** Check the brand independently of the untrusted operational detail. */
export function hasProviderErrorBrand(error) {
    return typeof error === 'object' && error !== null &&
        Object.getOwnPropertyDescriptor(error, providerErrorBrand)?.value === true;
}
//# sourceMappingURL=error.js.map