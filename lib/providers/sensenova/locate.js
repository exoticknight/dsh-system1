import { locateOperation } from '../../contracts/locate.js';
import { decodedBase64Length } from '../../core/validation.js';
import { readBox, readTemporalSegment } from './localization.js';
import { SENSENOVA_CAPABILITIES, SENSENOVA_MODEL_ID } from './models.js';
import { createSenseNovaTransport, dataURL, invalidSenseNovaResponse, requireSenseNovaModel, unsent, } from './transport.js';
export function createSenseNovaLocateProvider(options = {}) {
    const transport = createSenseNovaTransport(options);
    return {
        version: locateOperation.version,
        models: {
            kind: 'fixed',
            models: [{ id: SENSENOVA_MODEL_ID, inputs: ['image', 'video'], capabilities: { checkInput } }],
        },
        timeoutMs: transport.timeoutMs,
        async execute(input, { model, signal }) {
            requireSenseNovaModel(model);
            const limitation = checkInput(input);
            if (limitation)
                throw unsent(limitation);
            const { source, instructions } = input;
            if (source.type === 'image') {
                const raw = await transport.predict({
                    model, state: '',
                    images: [dataURL(source.image)],
                    questions: { q: { type: 'bbox', image: 0, instructions } },
                }, signal);
                const parsed = readBox(raw.answers.q);
                if (!parsed)
                    throw invalidSenseNovaResponse();
                const { box, confidence } = parsed;
                return {
                    model: raw.model,
                    result: { matches: [{ ...box, ...(confidence === undefined ? {} : { locationConfidence: confidence }) }] },
                };
            }
            if (source.type === 'video') {
                const raw = await transport.predict({
                    model, state: '',
                    videos: [{ data: dataURL(source.video) }],
                    questions: { q: { type: 'temporal_grounding', video: 0, instructions } },
                }, signal);
                const match = readTemporalSegment(raw.answers.q);
                if (!match)
                    throw invalidSenseNovaResponse();
                return { model: raw.model, result: { matches: [match] } };
            }
            throw unsent(unsupportedSource);
        },
    };
}
const unsupportedSource = { code: 'unsupported', message: 'SenseNova Locate requires an image or video.' };
function checkInput({ source }) {
    switch (source.type) {
        case 'text':
            return unsupportedSource;
        case 'image': {
            const { image } = source;
            const { formats, maxBytesPerImage } = SENSENOVA_CAPABILITIES.images;
            if (!formats.some((format) => format === image.mediaType))
                return { code: 'unsupported', message: 'SenseNova Locate supports PNG and JPEG images.' };
            if (decodedBase64Length(image.data) > maxBytesPerImage)
                return { code: 'limit_exceeded', message: 'SenseNova Locate image exceeds its size limit.' };
            return;
        }
        case 'video': {
            const { video } = source;
            if (video.mediaType !== 'video/mp4')
                return { code: 'unsupported', message: 'SenseNova Locate supports MP4 videos.' };
            if (decodedBase64Length(video.data) > SENSENOVA_CAPABILITIES.videos.maxBytesPerItem)
                return { code: 'limit_exceeded', message: 'SenseNova Locate video exceeds its size limit.' };
        }
    }
}
//# sourceMappingURL=locate.js.map