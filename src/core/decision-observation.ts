interface DecisionObservation {
  readonly modelReported?: true
  readonly costUsd?: number
}

// Keep transport provenance outside the public Decision result and usage shape.
const observations = new WeakMap<object, DecisionObservation>()

export function recordDecisionObservation<T extends object>(response: T, observation: DecisionObservation): T {
  observations.set(response, observation)
  return response
}

export function decisionObservation(response: object): DecisionObservation | undefined {
  return observations.get(response)
}
