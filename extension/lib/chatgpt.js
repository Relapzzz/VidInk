// "Sign in with ChatGPT": uses the person's own ChatGPT plan, so no API key is needed.
// Follows OpenAI's flow for open-source and locally run apps:
// https://developers.openai.com/siwc/token-sharing-open-source
//
// Tokens live in chrome.storage.session: in memory, cleared when the browser closes, and unreadable by web pages
// and content scripts. OpenAI asks apps not to keep them in browser storage, so only the account's email,
// its app registration and this browser's host ID are saved to disk.
const AUTH = 'https://auth.openai.com', API = 'https://api.openai.com/v1';
const TOKEN_URL = `${AUTH}/api/accounts/oauth/token`, REVOKE_URL = `${AUTH}/api/accounts/oauth/revoke`, JWKS_URL = `${AUTH}/.well-known/jwks.json`;
// OpenAI lets local apps choose the port. An unusual one avoids clashing with other tools' sign-ins.
const PORT = 41873, REDIRECT = `http://127.0.0.1:${PORT}/auth/callback`;
const SCOPES = 'openid profile email offline_access resource.invoke chatgpt.tokens.use.direct', PLAN_SCOPE = 'chatgpt.tokens.use.direct';
const RULE = PORT;
export const USAGE_URL = 'https://chatgpt.com/settings/usage';

const local = async () => (await chrome.storage.local.get('chatgpt')).chatgpt || {};
const session = async (k) => (await chrome.storage.session.get(k))[k];
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const random = (n = 32) => b64url(crypto.getRandomValues(new Uint8Array(n)));
const form = (url, body) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body), credentials: 'omit', signal: AbortSignal.timeout(30000) }).catch(() => { throw new Error("Couldn't reach OpenAI. Check your connection and try again."); });

/** { signedIn, plan, email }. `plan` is whether the person allowed VidInk to use their ChatGPT plan. */
export async function account() {
  const t = await session('chatgptTokens'), a = await local();
  return { signedIn: !!t, plan: !!t?.scopes.includes(PLAN_SCOPE), email: a.email || '', known: !!a.clientId };
}

/** Returns the OpenAI address to open. `other` starts fresh with a different ChatGPT account; `consent` asks again for plan use. */
export async function begin({ other = false, consent = false } = {}) {
  const a = await local(), hostId = a.hostId || `urn:uuid:${crypto.randomUUID()}`;
  if (!a.hostId) await chrome.storage.local.set({ chatgpt: { ...a, hostId } });
  const known = !other && a.clientId, verifier = random(48), state = random(), nonce = random();
  await chrome.storage.session.set({ chatgptPending: { verifier, state, nonce, clientId: known || null, sub: known ? a.sub : null, at: Date.now() } });
  // Extensions can't listen on a port, so catch the loopback callback and hand it to our own page instead.
  // The rule exists only while a sign-in is under way, and the code never reaches the network.
  await chrome.declarativeNetRequest.updateSessionRules({
    removeRuleIds: [RULE],
    addRules: [{ id: RULE, priority: 1, action: { type: 'redirect', redirect: { regexSubstitution: `${chrome.runtime.getURL('app/signin.html')}?\\1` } }, condition: { regexFilter: `^http://127\\.0\\.0\\.1:${PORT}/auth/callback\\?(.*)$`, resourceTypes: ['main_frame'] } }],
  });
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  return `${AUTH}/api/accounts/authorize?${new URLSearchParams({
    client_id: known || 'dynamic_agent_client', ...(!known && { agent_name_hint: 'VidInk' }), ...(known && a.email && { login_hint: a.email }), ext_agent_host_id: hostId,
    ...(consent && { prompt: 'consent' }), response_type: 'code', redirect_uri: REDIRECT, scope: SCOPES, resource: API, state, nonce, code_challenge_method: 'S256', code_challenge: challenge,
  })}`;
}

/** Completes sign-in from the callback's query string. Returns { plan, first }. */
export async function finish(query) {
  const p = new URLSearchParams(query), pending = await session('chatgptPending');
  if (!pending || Date.now() - pending.at > 15 * 60e3) throw new Error('This sign-in link has expired. Start again from Settings.');
  if (p.get('state') !== pending.state || (p.get('iss') && p.get('iss') !== AUTH)) throw new Error("This sign-in didn't start in VidInk, so it was stopped. Start again from Settings.");
  await chrome.storage.session.remove('chatgptPending'); // one use only
  await chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: [RULE] });
  if (p.get('error')) throw new Error(p.get('error') === 'access_denied' ? 'Sign-in was cancelled. Nothing was connected.' : `ChatGPT sign-in failed (${p.get('error')}).`);
  const issued = p.get('client_id'), clientId = pending.clientId || issued;
  if (!p.get('code') || !clientId || clientId === 'dynamic_agent_client' || (pending.clientId && issued && issued !== pending.clientId)) throw new Error("ChatGPT didn't finish setting up VidInk. Try signing in again.");
  const res = await form(TOKEN_URL, { grant_type: 'authorization_code', client_id: clientId, code: p.get('code'), code_verifier: pending.verifier, redirect_uri: REDIRECT, resource: API });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || !j.access_token || !j.id_token) throw new Error(`ChatGPT sign-in couldn't be completed (${j.error || res.status}). Try again.`);
  const id = await verifyIdToken(j.id_token, clientId, pending.nonce);
  if (pending.sub && id.sub !== pending.sub) throw new Error('That was a different ChatGPT account. Choose "Use another account" to switch.');
  const a = await local(), first = a.clientId !== clientId;
  await keep(j);
  await chrome.storage.local.set({ chatgpt: { hostId: a.hostId, clientId, sub: id.sub, email: id.email || '' } });
  return { plan: (j.scope || '').split(' ').includes(PLAN_SCOPE), first };
}
const keep = (j, old = {}) => chrome.storage.session.set({ chatgptTokens: { access: j.access_token, refresh: j.refresh_token || old.refresh, exp: Date.now() + (j.expires_in || 3600) * 1000, scopes: j.scope ? j.scope.split(' ') : old.scopes || [] } });

/** Check the ID token's signature and claims before trusting who signed in. */
export async function verifyIdToken(token, audience, nonce, getKeys = async () => (await (await fetch(JWKS_URL, { credentials: 'omit' })).json()).keys) {
  const bad = (why) => new Error(`ChatGPT's sign-in reply failed a security check (${why}). Try again.`);
  const [h, b, s] = token.split('.'), dec = (x) => JSON.parse(new TextDecoder().decode(unb64(x)));
  let head, body;
  try { head = dec(h); body = dec(b); } catch { throw bad('format'); }
  if (head.alg !== 'RS256') throw bad('algorithm');
  const jwk = (await getKeys()).find((k) => k.kid === head.kid && k.kty === 'RSA');
  if (!jwk) throw bad('unknown key');
  const key = await crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  if (!(await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, unb64(s), new TextEncoder().encode(`${h}.${b}`)))) throw bad('signature');
  if (body.iss !== AUTH) throw bad('issuer');
  if (![body.aud].flat().includes(audience)) throw bad('audience');
  if (!body.sub || body.nonce !== nonce) throw bad('nonce');
  if (!(body.exp * 1000 > Date.now() - 60e3)) throw bad('expired');
  return body;
}

const DEAD = new Set(['invalid_grant', 'invalid_refresh_token', 'token_expired', 'refresh_token_expired', 'refresh_token_invalidated', 'refresh_token_reused']);
const SIGN_IN = 'Your ChatGPT sign-in has ended. Sign in again in Settings.';
/** A usable access token. Refresh tokens rotate, so a lock stops two tabs from refreshing at once. */
async function accessToken(force = false, stale = null) {
  return navigator.locks.request('vidink:chatgpt', async () => {
    const t = await session('chatgptTokens');
    if (!t) throw new Error('Sign in with ChatGPT in Settings first.');
    if (!t.scopes.includes(PLAN_SCOPE)) throw new Error("VidInk doesn't have permission to use your ChatGPT plan. Turn it on in Settings.");
    const fresh = t.exp - Date.now() > 120e3;
    if (fresh && (!force || t.access !== stale)) return t.access;
    const { clientId } = await local();
    const res = await form(TOKEN_URL, { grant_type: 'refresh_token', client_id: clientId, refresh_token: t.refresh || '', resource: API });
    const j = await res.json().catch(() => ({})), code = typeof j.error === 'string' ? j.error : j.error?.code;
    if (!res.ok) {
      if (DEAD.has(code)) { await chrome.storage.session.remove('chatgptTokens'); throw new Error(SIGN_IN); }
      throw new Error(`ChatGPT couldn't renew your sign-in (${code || res.status}). Try again shortly.`);
    }
    await keep(j, t);
    return j.access_token;
  });
}

/** Signs out here and at OpenAI. Returns false when OpenAI couldn't confirm it. */
export async function signOut() {
  const t = await session('chatgptTokens'), { clientId } = await local();
  let ok = true;
  if (t?.refresh) ok = await form(REVOKE_URL, { token: t.refresh, token_type_hint: 'refresh_token', client_id: clientId }).then((r) => r.ok, () => false);
  await chrome.storage.session.remove(['chatgptTokens', 'chatgptPending']);
  return ok;
}

const ERRORS = {
  subscription_sharing_usage_limit_exceeded: `You've reached a ChatGPT usage limit, either for your plan or for VidInk. Check it under Manage usage in Settings.`,
  subscription_sharing_user_not_eligible: "This ChatGPT account or workspace can't share its plan with apps. Try another account, or choose another AI provider in Settings.",
  subscription_sharing_usage_unavailable: "ChatGPT couldn't check your usage just now. Try again in a minute.",
  subscription_sharing_user_unavailable: 'ChatGPT is temporarily unavailable. Try again in a minute.',
  subscription_sharing_unsupported_capability: "The chosen ChatGPT model can't do this. Pick another model in Settings.",
  subscription_sharing_invalid_user: SIGN_IN,
};
const explain = (status, j) => {
  const code = j?.error?.code || j?.code;
  return new Error(ERRORS[code] || (status === 401 ? SIGN_IN : status === 403 ? `ChatGPT refused this request. ${j?.detail || j?.error?.message || ''}`.trim() : status === 429 ? ERRORS.subscription_sharing_usage_limit_exceeded : `ChatGPT returned an error${status ? ` (${status})` : ''}. ${j?.error?.message || j?.message || j?.detail || ''}`.trim()));
};
async function call(path, init = {}) {
  const go = async (token) => fetch(API + path, { ...init, credentials: 'omit', headers: { ...init.headers, authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(180000) }).catch((e) => { throw new Error(e.name === 'TimeoutError' ? 'ChatGPT took too long to answer. Try again.' : "Couldn't reach ChatGPT. Check your connection and try again."); });
  const token = await accessToken();
  let res = await go(token);
  if (res.status === 401) res = await go(await accessToken(true, token)); // the token may have been revoked early
  if (!res.ok) throw explain(res.status, await res.json().catch(() => ({})));
  return res;
}

/** Models this account can use, in OpenAI's order: [[slug, name]] */
export async function models() {
  const j = await (await call('/models')).json();
  return (j.models || []).filter((m) => m.visibility === 'list').map((m) => [m.slug, m.display_name || m.slug]);
}

export async function respond({ system, messages, image, model }) {
  model ||= (await models())[0]?.[0];
  if (!model) throw new Error('This ChatGPT account has no models available to VidInk.');
  const input = messages.map((m) => ({ role: m.role, content: m.content }));
  if (image) input.at(-1).content = [{ type: 'input_image', image_url: image }, { type: 'input_text', text: input.at(-1).content }];
  const res = await call('/responses', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model, ...(system && { instructions: system }), input, store: false, stream: true }) });
  return readStream(res.body);
}
/** Collects the reply. Only a `response.completed` event counts as success. */
export async function readStream(body) {
  const reader = body.pipeThrough(new TextDecoderStream()).getReader();
  let buf = '', text = '';
  for (;;) {
    const { value, done } = await reader.read();
    buf += value || '';
    if (done) buf += '\n\n';
    const blocks = buf.split(/\r?\n\r?\n/);
    buf = blocks.pop();
    for (const b of blocks) {
      const data = b.split(/\r?\n/).filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim()).join('\n');
      if (!data || data === '[DONE]') continue;
      const e = JSON.parse(data);
      if (e.type === 'response.output_text.delta') text += e.delta;
      else if (e.type === 'response.completed') {
        reader.cancel().catch(() => {});
        const full = (e.response?.output || []).flatMap((o) => o.content || []).filter((c) => c.type === 'output_text').map((c) => c.text).join('');
        if (!(full || text)) throw new Error('ChatGPT sent an empty reply. Try rewording your request.');
        return full || text;
      } else if (e.type === 'response.failed') throw explain(0, e.response);
      else if (e.type === 'error') throw explain(0, e.error ? e : { error: e });
      else if (e.type === 'response.incomplete') throw new Error('ChatGPT stopped before finishing. Try again with a shorter request.');
    }
    if (done) throw new Error('The connection to ChatGPT dropped before it finished. Try again.');
  }
}
