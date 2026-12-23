interface DecisionObservation {
    readonly modelReported?: true;
    readonly costUsd?: number;
}
export declare function recordDecisionObservation<T extends object>(response: T, observation: DecisionObservation): T;
export declare function decisionObservation(response: object): DecisionObservation | undefined;
export {};
//# sourceMappingURL=decision-observation.d.ts.map