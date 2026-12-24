import * as z from 'zod/mini';
export declare const connectionRequest: z.ZodMiniObject<{
    rowId: z.ZodMiniString<string>;
    providerId: z.ZodMiniString<string>;
    model: z.ZodMiniString<string>;
    confirmed: z.ZodMiniLiteral<true>;
}, z.core.$strict>;
export type ConnectionRequest = z.infer<typeof connectionRequest>;
declare const credential: z.ZodMiniEnum<{
    missing: "missing";
    not_required: "not_required";
    present: "present";
    unknown: "unknown";
}>;
declare const questionStatus: z.ZodMiniEnum<{
    error: "error";
    invalid_answer: "invalid_answer";
    not_run: "not_run";
    ok: "ok";
    unsupported: "unsupported";
}>;
export declare const connectionResult: z.ZodMiniObject<{
    status: z.ZodMiniEnum<{
        authentication_rejected: "authentication_rejected";
        busy: "busy";
        cancelled: "cancelled";
        invalid_response: "invalid_response";
        model_unavailable: "model_unavailable";
        not_allowed: "not_allowed";
        ok: "ok";
        operation_disabled: "operation_disabled";
        partial: "partial";
        provider_error: "provider_error";
        timeout: "timeout";
        unavailable: "unavailable";
    }>;
    credential: z.ZodMiniEnum<{
        missing: "missing";
        not_required: "not_required";
        present: "present";
        unknown: "unknown";
    }>;
    model: z.ZodMiniOptional<z.ZodMiniString<string>>;
    reportedModel: z.ZodMiniOptional<z.ZodMiniString<string>>;
    durationMs: z.ZodMiniOptional<z.ZodMiniNumber<number>>;
    costUsd: z.ZodMiniOptional<z.ZodMiniNumber<number>>;
    questions: z.ZodMiniArray<z.ZodMiniObject<{
        primitive: z.ZodMiniEnum<{
            box: "box";
            choice: "choice";
            multi_choice: "multi_choice";
            noul: "noul";
            score: "score";
        }>;
        status: z.ZodMiniEnum<{
            error: "error";
            invalid_answer: "invalid_answer";
            not_run: "not_run";
            ok: "ok";
            unsupported: "unsupported";
        }>;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type ConnectionResult = z.infer<typeof connectionResult>;
export type CredentialStatus = z.infer<typeof credential>;
export type ConnectionQuestionStatus = z.infer<typeof questionStatus>;
export {};
//# sourceMappingURL=connection-wire.d.ts.map