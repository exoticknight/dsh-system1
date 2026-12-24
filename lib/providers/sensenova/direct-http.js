import { Agent as HttpAgent, request as httpRequest } from 'node:http';
import { Agent as HttpsAgent, request as httpsRequest } from 'node:https';
import { Readable } from 'node:stream';
// Node's global agents and fetch may inherit process proxy settings. A private
// agent with an empty proxy environment stays direct even in that host.
const directOptions = { keepAlive: false, proxyEnv: {} };
const httpAgent = new HttpAgent(directOptions);
const httpsAgent = new HttpsAgent(directOptions);
const addresses = [{ address: '127.0.0.1', family: 4 }, { address: '::1', family: 6 }];
const lookupLoopback = (_hostname, { all, family }, callback) => {
    const matches = family === 4 || family === 6 ? addresses.filter((address) => address.family === family) : addresses;
    const first = matches[0];
    if (all)
        callback(null, matches);
    else
        callback(null, first.address, first.family);
};
/** Bridge the shared JSON POST helper to a direct, non-redirecting Node transport. */
export const postDirectToLoopback = async (input, init) => {
    if (typeof input !== 'string' || typeof init?.body !== 'string')
        throw new TypeError('Expected a SenseNova JSON POST.');
    const url = new URL(input);
    const secure = url.protocol === 'https:';
    const headers = new Headers(init.headers);
    headers.set('Content-Length', String(Buffer.byteLength(init.body)));
    const body = init.body;
    return new Promise((resolve, reject) => {
        const request = (secure ? httpsRequest : httpRequest)(url, {
            method: 'POST',
            headers: Object.fromEntries(headers),
            agent: secure ? httpsAgent : httpAgent,
            signal: init.signal ?? undefined,
            // Retain Host and TLS identity, but do not resolve localhost through DNS.
            ...(url.hostname === 'localhost' ? { lookup: lookupLoopback, autoSelectFamily: true } : {}),
        }, (response) => {
            const status = response.statusCode ?? 0;
            if (status < 200 || status > 599) {
                response.destroy();
                reject(new Error('Unexpected HTTP response status.'));
                return;
            }
            if (status === 204 || status === 205 || status === 304) {
                response.resume();
                resolve(new Response(null, { status }));
            }
            else {
                resolve(new Response(Readable.toWeb(response), { status }));
            }
        });
        request.once('error', reject);
        request.end(body);
    });
};
//# sourceMappingURL=direct-http.js.map