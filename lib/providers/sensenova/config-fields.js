export const SENSENOVA_BASE_URL = 'http://127.0.0.1:18777';
export const SENSENOVA_DEFAULT_TIMEOUT_MS = 120_000;
/** A server origin on this machine, with no credentials or URL suffix. */
export function normalizeSenseNovaBaseURL(value) {
    const input = value.trim();
    if (!/^https?:\/\/[^/?#@\\]+\/?$/iu.test(input))
        return undefined;
    let url;
    try {
        url = new URL(input);
    }
    catch {
        return undefined;
    }
    const { hostname } = url;
    return hostname === 'localhost' || hostname === '[::1]' || /^127(?:\.\d{1,3}){3}$/u.test(hostname)
        ? url.origin : undefined;
}
//# sourceMappingURL=config-fields.js.map