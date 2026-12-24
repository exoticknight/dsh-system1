import { z } from 'zod';
export const probability = z.number().min(0).max(1);
const seconds = z.number().nonnegative();
const bbox = z.object({
    type: z.literal('bbox'),
    image: z.literal(0).optional(),
    coordinate_format: z.literal('normalized_xyxy').optional(),
    bbox: z.object({ x1: probability, y1: probability, x2: probability, y2: probability })
        .refine(({ x1, y1, x2, y2 }) => x1 < x2 && y1 < y2),
    confidence: probability.optional(),
    confidence_type: z.literal('predicted_iou').optional(),
});
const temporal = z.object({
    type: z.literal('temporal_grounding'),
    video: z.literal(0).optional(),
    unit: z.literal('seconds').optional(),
    segment: z.tuple([seconds, seconds]),
    duration: seconds.positive().optional(),
    confidence: probability.optional(),
    confidence_type: z.literal('predicted_temporal_iou').optional(),
}).refine(({ segment: [start, end], duration }) => duration === undefined ? start < end
    // The Safetensors runtime multiplies normalized endpoints by duration in FP32.
    : start < Math.min(end, duration) && (end <= duration || end === Math.fround(duration)));
export function readBox(raw) {
    const parsed = bbox.safeParse(raw);
    if (!parsed.success)
        return undefined;
    const { bbox: { x1, y1, x2, y2 }, confidence } = parsed.data;
    return { box: { left: x1, top: y1, right: x2, bottom: y2 }, confidence };
}
export function readTemporalSegment(raw) {
    const parsed = temporal.safeParse(raw);
    if (!parsed.success)
        return undefined;
    const { segment: [startSeconds, end], duration, confidence } = parsed.data;
    const endSeconds = duration === undefined ? end : Math.min(end, duration);
    return { startSeconds, endSeconds, ...(confidence === undefined ? {} : { locationConfidence: confidence }) };
}
//# sourceMappingURL=localization.js.map