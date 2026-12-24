interface DecisionObservation {
  readonly modelReported?: true
  readonly costUsd?: number
}

// Keep transport provenance outside the public Decision result and usage shape.
const observations = new WeakMap<object, DecisionObservation>()

// A hot-reloaded provider may run in a second copy of the package. Keep the
// marker on the engine's per-attempt signal, never the caller's signal or input.
const probeKey = Symbol.for('dsh-system1/connection-test/omissions/v1')

export function markProbeAttempt(signal: AbortSignal, omitted: Set<string>): void {
  Object.defineProperty(signal, probeKey, { value: omitted })
}

export function probeOmissions(signal: AbortSignal): Set<string> | undefined {
  return (signal as AbortSignal & { [probeKey]?: Set<string> })[probeKey]
}

export function recordDecisionObservation<T extends object>(response: T, observation: DecisionObservation): T {
  observations.set(response, observation)
  return response
}

export function decisionObservation(response: object): DecisionObservation | undefined {
  return observations.get(response)
}
