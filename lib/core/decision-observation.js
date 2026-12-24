// Keep transport provenance outside the public Decision result and usage shape.
const observations = new WeakMap();
// A hot-reloaded provider may run in a second copy of the package. Keep the
// marker on the engine's per-attempt signal, never the caller's signal or input.
const probeKey = Symbol.for('dsh-system1/connection-test/omissions/v1');
export function markProbeAttempt(signal, omitted) {
    Object.defineProperty(signal, probeKey, { value: omitted });
}
export function probeOmissions(signal) {
    return signal[probeKey];
}
export function recordDecisionObservation(response, observation) {
    observations.set(response, observation);
    return response;
}
export function decisionObservation(response) {
    return observations.get(response);
}
//# sourceMappingURL=decision-observation.js.map