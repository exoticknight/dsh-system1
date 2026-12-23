// Keep transport provenance outside the public Decision result and usage shape.
const observations = new WeakMap();
export function recordDecisionObservation(response, observation) {
    observations.set(response, observation);
    return response;
}
export function decisionObservation(response) {
    return observations.get(response);
}
//# sourceMappingURL=decision-observation.js.map