import { decisionObservation, recordDecisionObservation } from '../core/decision-observation.js';
import { decisionInputs } from '../contracts/decision-inputs.js';
/** The decision wire adapters retain their transport helpers; registration uses the operation contract. */
export function decisionImplementation(models, capabilitiesFor, transport, providerName) {
    return {
        ...transport,
        version: 1,
        models: {
            kind: 'fixed',
            unknownModelMessage: `${providerName} model is not supported.`,
            models: models.map((model) => {
                const capabilities = capabilitiesFor(model);
                return {
                    ...model,
                    capabilities,
                    inputs: decisionInputs(capabilities),
                };
            }),
        },
        execute: decisionExecutor((request, signal) => transport.evaluate(request, signal)),
    };
}
/** Execute with a bound transport, including an endpoint chosen for this attempt. */
export function decisionExecutor(evaluate) {
    return async (input, { model, requestId, signal }) => {
        const response = await evaluate({ ...input, model, requestId }, signal);
        const { model: executed, revision, ...result } = response;
        const envelope = { model: executed, ...(revision !== undefined ? { revision } : {}), result };
        const observation = decisionObservation(response);
        return observation ? recordDecisionObservation(envelope, observation) : envelope;
    };
}
//# sourceMappingURL=decision-implementation.js.map