import { z } from 'zod';
import { isDeepStrictEqual } from 'node:util';
import { decideOperation } from '../../contracts/decide.js';
import { recordDecisionObservation } from '../../core/decision-observation.js';
import { validateAnswer } from '../../core/validation.js';
import { choiceAnswer, invalidAnswer, noulAnswer, scoreAnswer } from '../answers.js';
import { decisionImplementation } from '../decision-implementation.js';
import { probability, readBox } from './localization.js';
import { SENSENOVA_CAPABILITIES, SENSENOVA_MAX_QUESTIONS, SENSENOVA_MODELS } from './models.js';
import { createSenseNovaTransport, dataURL, requireSenseNovaModel, unsent } from './transport.js';
const noul = z.object({ type: z.literal('noul'), noul: probability });
const probabilities = z.record(z.string(), probability);
const choice = z.object({
    type: z.literal('choice'),
    choice: z.string(),
    probabilities,
    confidence: probability.optional(),
});
const score = z.object({
    type: z.literal('score'),
    score: z.number(),
    probabilities,
    legend: z.record(z.string(), z.unknown()).optional(),
    confidence: probability.optional(),
});
export function createSenseNovaProvider(options = {}) {
    const transport = createSenseNovaTransport(options);
    return decisionImplementation(SENSENOVA_MODELS, (model) => model.capabilities, {
        timeoutMs: transport.timeoutMs,
        async describe(model) {
            requireSenseNovaModel(model);
            return SENSENOVA_CAPABILITIES;
        },
        async evaluate(request, signal) {
            requireSenseNovaModel(request.model);
            const { body, adapted } = buildRequest(request);
            const wire = await transport.predict(body, signal);
            const answers = Object.fromEntries(Object.entries(request.questions).map(([id, question]) => [
                id,
                validateAnswer(question, question.type === 'multi_choice'
                    ? readMultiChoice(adapted.get(id), wire.answers)
                    : readAnswer(question, wire.answers[id])),
            ]));
            const result = {
                model: wire.model,
                answers,
                ...(wire.usage ? { usage: {
                        ...(wire.usage.input_tokens !== undefined ? { inputTokens: wire.usage.input_tokens } : {}),
                        ...(wire.usage.output_tokens !== undefined ? { outputTokens: wire.usage.output_tokens } : {}),
                    } } : {}),
                ...(adapted.size ? { approximate: true } : {}),
            };
            return recordDecisionObservation(result, { modelReported: true });
        },
    }, 'SenseNova');
}
function buildRequest(request) {
    const limitation = decideOperation.checkCapabilities(request, SENSENOVA_CAPABILITIES);
    if (limitation)
        throw unsent(limitation);
    const { questions, images, videos } = request;
    const imageCount = images?.length ?? 0;
    const hasVideo = Boolean(videos?.length);
    if (imageCount && hasVideo)
        throw unsent({ code: 'unsupported', message: 'SenseNova requires images and video to be sent in separate requests.' });
    const native = imageCount > 0 || hasVideo;
    const adapted = new Map();
    const wireQuestions = [];
    let sequence = 0;
    for (const [id, q] of Object.entries(questions)) {
        if (q.type === 'multi_choice') {
            const options = Object.entries(q.criteria);
            checkExpandedCount(wireQuestions.length + options.length);
            adapted.set(id, options.map(([key, description]) => {
                let questionId;
                do {
                    questionId = `_dsh_noul_${sequence++}`;
                } while (Object.hasOwn(questions, questionId));
                wireQuestions.push([questionId, {
                        type: 'noul',
                        instructions: optionInstructions(q.instructions, key, description),
                    }]);
                return [key, questionId];
            }));
            continue;
        }
        checkExpandedCount(wireQuestions.length + 1);
        if (q.type === 'box') {
            const instructions = JSONText(q.instructions);
            if (imageCount !== 1 || !instructions.trim())
                throw unsent({ code: 'unsupported', message: 'SenseNova Box requires one image and nonempty instructions.' });
            wireQuestions.push([id, { type: 'bbox', image: 0, instructions }]);
        }
        else if (q.type === 'choice' && native && Object.keys(q.criteria).length < 2) {
            throw unsent({ code: 'unsupported', message: 'SenseNova Choice requires at least two options with image or video input.' });
        }
        else if (q.type === 'noul' && native && (q.criteria?.true !== undefined || q.criteria?.false !== undefined)) {
            // The native protocol requires both labels whenever criteria are supplied.
            wireQuestions.push([id, { ...q, criteria: { true: q.criteria.true ?? 'Yes', false: q.criteria.false ?? 'No' } }]);
        }
        else {
            wireQuestions.push([id, q]);
        }
    }
    return {
        body: {
            model: request.model,
            // Native GGUF otherwise interprets chat-shaped JSON state as media directives.
            state: native || request.state === null || typeof request.state === 'boolean' || typeof request.state === 'number'
                ? JSONText(request.state) : request.state,
            questions: Object.fromEntries(wireQuestions),
            ...(imageCount ? { images: images.map(dataURL) } : {}),
            ...(hasVideo ? { videos: videos.map((video) => ({ data: dataURL(video) })) } : {}),
        },
        adapted,
    };
}
function checkExpandedCount(count) {
    if (count > SENSENOVA_MAX_QUESTIONS)
        throw unsent({
            code: 'limit_exceeded',
            message: `SenseNova supports up to ${SENSENOVA_MAX_QUESTIONS} questions per request after Multi Choice expansion.`,
        });
}
function JSONText(value) {
    return typeof value === 'string' ? value : JSON.stringify(value);
}
function optionInstructions(instructions, key, description) {
    return 'Should the option below be selected for this task? Assess this option independently; any number of options may apply.\n'
        + `Task: ${JSONText(instructions)}\nOption ID: ${JSON.stringify(key)}`
        + (description === null ? '' : `\nOption description: ${JSONText(description)}`);
}
function readMultiChoice(options, answers) {
    const pairs = [];
    for (const [optionId, questionId] of options) {
        const parsed = noul.safeParse(answers[questionId]);
        if (!parsed.success)
            return invalidAnswer();
        pairs.push([optionId, parsed.data.noul]);
    }
    return {
        status: 'ok',
        answer: {
            type: 'multi_choice',
            values: pairs.filter(([, value]) => value >= 0.5).map(([id]) => id),
            probabilities: Object.fromEntries(pairs),
        },
    };
}
function readAnswer(question, raw) {
    switch (question.type) {
        case 'noul': {
            const parsed = noul.safeParse(raw);
            return parsed.success ? noulAnswer(parsed.data.noul) : invalidAnswer();
        }
        case 'choice': {
            const parsed = choice.safeParse(raw);
            if (!parsed.success)
                return invalidAnswer();
            const { choice: id, probabilities, confidence } = parsed.data;
            const best = probabilities[id];
            if (!Object.hasOwn(probabilities, id) || best === undefined || Object.values(probabilities).some((p) => p > best))
                return invalidAnswer();
            return choiceAnswer(id, probabilities, confidence);
        }
        case 'score': {
            const parsed = score.safeParse(raw);
            if (!parsed.success)
                return invalidAnswer();
            const { score: value, probabilities, legend, confidence } = parsed.data;
            const levels = question.criteria;
            if (Object.keys(probabilities).length !== levels.length ||
                (legend && !isDeepStrictEqual(legend, Object.fromEntries(levels.entries()))))
                return invalidAnswer();
            const distribution = levels.map((_, index) => probabilities[index]);
            if (!distribution.every((p) => p !== undefined))
                return invalidAnswer();
            const expected = distribution.reduce((sum, p, index) => sum + p * index, 0);
            if (Math.abs(value - expected) > 1e-5)
                return invalidAnswer();
            return scoreAnswer(value, levels, distribution, confidence);
        }
        case 'box': {
            const parsed = readBox(raw);
            return parsed ? { status: 'ok', answer: { type: 'box', ...parsed } } : invalidAnswer();
        }
    }
}
//# sourceMappingURL=adapter.js.map