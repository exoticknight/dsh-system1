import type { Questions } from '../contracts/question.js'
import type { ImageInput } from '../contracts/request.js'
import type { ConnectionQuestionStatus } from '../connection-wire.js'

// Fixed synthetic content only. The image is a red square centered on a white canvas.
export const probeState = 'A red square is centered on a white background.'
export const probeImage: ImageInput = {
  mediaType: 'image/png',
  data: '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',
}
export const probeQuestions = {
  noul: { type: 'noul', instructions: 'Is the square red?' },
  choice: { type: 'choice', instructions: 'What color is the square?', criteria: { red: 'Red', blue: 'Blue' } },
  multi_choice: {
    type: 'multi_choice', instructions: 'Select everything shown in the scene.',
    criteria: { square: 'A square', white_background: 'A white background', blue_circle: 'A blue circle' },
  },
  score: { type: 'score', instructions: 'How centered is the square?', criteria: ['Off center', 'Centered'] },
  box: { type: 'box', instructions: 'Draw a bounding box around the red square in the image.' },
} as const satisfies Questions

export type ConnectionPrimitive = keyof typeof probeQuestions
export const probePrimitives = Object.keys(probeQuestions) as ConnectionPrimitive[]

export const initialProbeQuestions = () => probePrimitives.map((primitive) => ({
  primitive, status: 'not_run' as ConnectionQuestionStatus,
}))
