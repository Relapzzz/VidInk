import { test } from 'node:test'; import assert from 'node:assert/strict'; import { verifyIdToken, readStream } from '../../extension/lib/chatgpt.js';
const b64 = (x) => Buffer.from(x).toString('base64url'), { publicKey, privateKey } = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const keys = async () => [{ ...(await crypto.subtle.exportKey('jwk', publicKey)), kid: 'k1' }];
const make = async (claims = {}, head = {}) => { const s = `${b64(JSON.stringify({ alg: 'RS256', kid: 'k1', ...head }))}.${b64(JSON.stringify({ iss: 'https://auth.openai.com', aud: 'oaiapp_1', sub: 'u', nonce: 'n', exp: Date.now() / 1000 + 600, ...claims }))}`; return `${s}.${b64(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', privateKey, new TextEncoder().encode(s)))}`; };
const check = (t) => verifyIdToken(t, 'oaiapp_1', 'n', keys);
test('ID token: accepts a good one', async () => assert.equal((await check(await make())).sub, 'u'));
test('ID token: rejects tampering and wrong claims', async () => {
  const good = await make(), [h, , s] = good.split('.'), forged = `${h}.${b64(JSON.stringify({ iss: 'https://auth.openai.com', aud: 'oaiapp_1', sub: 'someone-else', nonce: 'n', exp: 9e9 }))}.${s}`;
  for (const [t, why] of [[forged, /signature/], [await make({ aud: 'x' }), /audience/], [await make({ iss: 'https://evil.test' }), /issuer/], [await make({ nonce: 'old' }), /nonce/], [await make({ exp: 1 }), /expired/], [await make({}, { alg: 'none' }), /algorithm/], [await make({}, { kid: 'zz' }), /unknown key/], ['junk', /format/]]) await assert.rejects(check(t), why);
});
const stream = (...parts) => new Response(new ReadableStream({ start(c) { for (const p of parts) c.enqueue(new TextEncoder().encode(p)); c.close(); } })).body, ev = (o) => `event: ${o.type}\ndata: ${JSON.stringify(o)}\n\n`;
test('stream: joins text even when chunks split mid-event', async () => { const s = ev({ type: 'response.output_text.delta', delta: 'Hé' }) + ev({ type: 'response.output_text.delta', delta: 'llo' }) + ev({ type: 'response.completed', response: {} }), cut = 31; assert.equal(await readStream(stream(s.slice(0, cut), s.slice(cut))), 'Héllo'); });
test('stream: a cut-off reply is an error, not a short answer', async () => { await assert.rejects(readStream(stream(ev({ type: 'response.output_text.delta', delta: 'half' }))), /dropped/); await assert.rejects(readStream(stream(ev({ type: 'response.incomplete' }))), /stopped before/); });
test('stream: usage limit is explained', () => assert.rejects(readStream(stream(ev({ type: 'response.failed', response: { error: { code: 'subscription_sharing_usage_limit_exceeded' } } }))), /usage limit/));
