import type { ImageInput } from '../contracts/request.js';
import type { ConnectionQuestionStatus } from '../connection-wire.js';
export declare const probeState = "A red square is centered on a white background.";
export declare const probeImage: ImageInput;
export declare const probeQuestions: {
    readonly noul: {
        readonly type: 'noul';
        readonly instructions: 'Is the square red?';
    };
    readonly choice: {
        readonly type: 'choice';
        readonly instructions: 'What color is the square?';
        readonly criteria: {
            readonly red: 'Red';
            readonly blue: 'Blue';
        };
    };
    readonly multi_choice: {
        readonly type: 'multi_choice';
        readonly instructions: 'Select everything shown in the scene.';
        readonly criteria: {
            readonly square: 'A square';
            readonly white_background: 'A white background';
            readonly blue_circle: 'A blue circle';
        };
    };
    readonly score: {
        readonly type: 'score';
        readonly instructions: 'How centered is the square?';
        readonly criteria: readonly ["Off center", "Centered"];
    };
    readonly box: {
        readonly type: 'box';
        readonly instructions: 'Draw a bounding box around the red square in the image.';
    };
};
export type ConnectionPrimitive = keyof typeof probeQuestions;
export declare const probePrimitives: ConnectionPrimitive[];
export declare const initialProbeQuestions: () => {
    primitive: "box" | "choice" | "multi_choice" | "noul" | "score";
    status: ConnectionQuestionStatus;
}[];
//# sourceMappingURL=connection-fixture.d.ts.map