import { z } from 'zod';
import { decodedBase64Length, imageInputSchema, MAX_ATTACHMENT_BYTES, videoInputSchema } from '../core/validation.js';
import { defineOperation } from './operation.js';
const inputSchema = z.strictObject({
    instructions: z.string().refine((value) => value.trim().length > 0),
    source: z.discriminatedUnion('type', [
        z.strictObject({ type: z.literal('text'), text: z.string().min(1) }),
        z.strictObject({
            type: z.literal('image'),
            image: imageInputSchema.refine(({ data }) => decodedBase64Length(data) <= MAX_ATTACHMENT_BYTES),
        }),
        z.strictObject({
            type: z.literal('video'),
            video: videoInputSchema.refine(({ data }) => decodedBase64Length(data) <= MAX_ATTACHMENT_BYTES),
        }),
    ]),
});
const fraction = z.number().min(0).max(1);
const quality = {
    matchScore: fraction.optional(),
    presenceProbability: fraction.optional(),
};
const textOutput = z.strictObject({
    matches: z.array(z.strictObject({
        text: z.string().min(1),
        start: z.number().int().nonnegative(),
        end: z.number().int().positive(),
        ...quality,
    })),
    mayHaveMore: z.boolean().optional(),
});
const imageOutput = z.strictObject({
    matches: z.array(z.strictObject({
        left: fraction,
        right: fraction,
        top: fraction,
        bottom: fraction,
        locationConfidence: fraction.optional(),
        ...quality,
    }).refine((box) => box.left <= box.right && box.top <= box.bottom)),
    mayHaveMore: z.boolean().optional(),
});
const videoOutput = z.strictObject({
    matches: z.array(z.strictObject({
        startSeconds: z.number().nonnegative(),
        endSeconds: z.number().positive(),
        locationConfidence: fraction.optional(),
    }).refine(({ startSeconds, endSeconds }) => startSeconds < endSeconds)),
    mayHaveMore: z.boolean().optional(),
});
export function utf16Boundaries(text) {
    const result = [0];
    let offset = 0;
    for (const point of text) {
        offset += point.length;
        result.push(offset);
    }
    return result;
}
/** Translate a half-open code point range for JavaScript slice or DOM APIs. */
export function toUtf16Range(text, start, end) {
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end < start)
        throw new RangeError('Invalid Unicode code point range.');
    const offsets = utf16Boundaries(text);
    const from = offsets[start], to = offsets[end];
    if (from === undefined || to === undefined)
        throw new RangeError('Unicode code point range exceeds the text.');
    return [from, to];
}
export function toLocateResult(result) {
    if (result.status === 'error')
        return result;
    // The operation checks the match shape against the same input used by the caller.
    return { status: 'ok', ...result.value, meta: result.meta };
}
export const locateOperation = defineOperation({
    id: 'locate',
    version: 1,
    title: 'Locate',
    description: 'Find matching passages in text, regions in one image, or time ranges in one video.',
    translations: { 'zh-CN': { title: '定位', description: '定位原文片段、单张图片中的区域或单个视频中的时间段。' } },
    inputKinds: [
        { id: 'text', title: 'Text', translations: { 'zh-CN': '文本' } },
        { id: 'image', title: 'Image', translations: { 'zh-CN': '图片' } },
        { id: 'video', title: 'Video', translations: { 'zh-CN': '视频' } },
    ],
    getInputKind: ({ source }) => source.type,
    parseInput: (input) => inputSchema.parse(input),
    parseOutput(output, { source }) {
        if (source.type === 'image')
            return imageOutput.parse(output);
        if (source.type === 'video')
            return videoOutput.parse(output);
        const value = textOutput.parse(output);
        const offsets = utf16Boundaries(source.text);
        for (const { text, start, end } of value.matches) {
            const from = offsets[start], to = offsets[end];
            if (from === undefined || to === undefined || start >= end || source.text.slice(from, to) !== text)
                throw new Error('A returned span does not match the original text at its coordinates.');
        }
        return value;
    },
    checkCapabilities: (input, capabilities) => capabilities.checkInput?.(input),
    tool: {
        name: 'system1_locate',
        description: 'Find matching passages in exact source text, matching regions in one image, or matching time ranges in one video using the configured Locate route. ' +
            'Text ranges use zero-based Unicode code points with the end excluded. Image coordinates are fractions of the image from its top-left corner. ' +
            'Video matches report startSeconds and endSeconds from the start of the clip, with optional locationConfidence from 0 to 1. ' +
            'A successful empty matches list means no matches were returned. The result is not proof that all matches were found.',
        parameters: {
            type: 'object',
            additionalProperties: false,
            required: ['source', 'instructions'],
            properties: {
                instructions: { type: 'string', description: 'Describe one kind of evidence to locate.' },
                source: {
                    type: 'object',
                    additionalProperties: false,
                    required: ['type'],
                    description: 'Provide only the field matching type: text, image, or video.',
                    properties: {
                        type: { type: 'string', enum: ['text', 'image', 'video'] },
                        text: { type: 'string', description: 'The original text, with whitespace unchanged.' },
                        image: {
                            type: 'object',
                            additionalProperties: false,
                            required: ['mediaType', 'data'],
                            properties: {
                                mediaType: { type: 'string', enum: ['image/png', 'image/jpeg', 'image/webp'] },
                                data: { type: 'string', description: 'Padded Base64 without the data URL prefix.' },
                            },
                        },
                        video: {
                            type: 'object',
                            additionalProperties: false,
                            required: ['mediaType', 'data'],
                            properties: {
                                mediaType: { type: 'string', enum: ['video/mp4', 'video/webm'] },
                                data: { type: 'string', description: 'Padded Base64 without the data URL prefix.' },
                            },
                        },
                    },
                },
            },
        },
        output: {
            type: 'object',
            required: ['status', 'meta'],
            properties: {
                status: { type: 'string', enum: ['ok', 'error'] },
                matches: { type: 'array', items: { type: 'object' } },
                mayHaveMore: { type: 'boolean' },
                meta: { type: 'object' },
                error: { type: 'object' },
                reason: { type: 'string' },
            },
        },
        toOutput: toLocateResult,
    },
});
//# sourceMappingURL=locate.js.map