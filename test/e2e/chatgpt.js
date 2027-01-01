// The whole ChatGPT sign-in against a stand-in for OpenAI. The real one has a bot check, so a person has to try that.
import { launch, settle, OUT } from './harness.js';
const b = await launch(), fails = [], ok = (n, c, x = '') => { console.log(c ? 'ok  ' : 'FAIL', `chatgpt: ${n}`, x); if (!c) fails.push(n); };
const b64 = (x) => Buffer.from(x).toString('base64url'), kp = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']), jwk = { ...(await crypto.subtle.exportKey('jwk', kp.publicKey)), kid: 'k' };
const PLAN = 'openid profile email offline_access resource.invoke chatgpt.tokens.use.direct', st = { auth: null, token: [], api: [], revoked: null, scope: PLAN, deny: false, n: 0, mode: 'ok' };
const idToken = async (aud, nonce) => { const s = `${b64(JSON.stringify({ alg: 'RS256', kid: 'k' }))}.${b64(JSON.stringify({ iss: 'https://auth.openai.com', aud, sub: 'user-1', nonce, email: 'friend@example.com', exp: Date.now() / 1000 + 900 }))}`; return `${s}.${b64(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', kp.privateKey, new TextEncoder().encode(s)))}`; };
const sse = (...e) => e.map((x) => `event: ${x.type}\ndata: ${JSON.stringify(x)}\n\n`).join('');
await b.ctx.route('https://auth.openai.com/**', async (r) => {
  const u = new URL(r.request().url());
  if (u.pathname.endsWith('/authorize')) { st.auth = Object.fromEntries(u.searchParams); const q = new URLSearchParams(st.deny ? { error: 'access_denied', state: st.auth.state } : { code: 'c0de', state: st.auth.state, scope: st.scope, iss: 'https://auth.openai.com', ...(st.auth.client_id === 'dynamic_agent_client' && { client_id: 'oaiapp_vidink' }) }); const back = `${st.auth.redirect_uri}?${q}`; return r.fulfill({ contentType: 'text/html', body: `<a id="go" href="${st.sso ? `https://login.example.com/?next=${encodeURIComponent(back)}` : back.replace(/&/g, '&amp;')}">Approve</a>` }); }
  if (u.pathname.endsWith('/jwks.json')) return r.fulfill({ json: { keys: [jwk] } });
  const f = Object.fromEntries(new URLSearchParams(r.request().postData()));
  if (u.pathname.endsWith('/revoke')) { st.revoked = f; return r.fulfill({ status: 200, body: '' }); }
  st.token.push(f); st.n++;
  if (f.grant_type === 'refresh_token' && st.mode === 'dead') return r.fulfill({ status: 400, json: { error: 'invalid_grant' } });
  r.fulfill({ json: { access_token: `at-${st.n}`, refresh_token: `rt-${st.n}`, token_type: 'Bearer', expires_in: 3600, scope: st.scope, ...(f.grant_type === 'authorization_code' && { id_token: await idToken(f.client_id, st.auth.nonce) }) } });
});
// People who log in to ChatGPT with Google or a company account can be sent back from that site instead of OpenAI's.
await b.ctx.route('https://login.example.com/**', (r) => r.fulfill({ contentType: 'text/html', body: `<a id="go" href="${new URL(r.request().url()).searchParams.get('next').replace(/&/g, '&amp;')}">Back</a>` }));
await b.ctx.route('https://api.openai.com/**', (r) => { const q = r.request(), body = q.postDataJSON?.() ?? null; st.api.push({ url: q.url(), auth: q.headers().authorization, body });
  if (st.mode === 'revoked' && q.headers().authorization === st.old) return r.fulfill({ status: 401, json: { error: { code: 'x' } } });
  if (q.url().endsWith('/models')) return r.fulfill({ json: { models: [{ slug: 'hidden', visibility: 'hide' }, { slug: 'gpt-main', display_name: 'GPT Main', visibility: 'list' }, { slug: 'gpt-mini', display_name: 'GPT Mini', visibility: 'list' }] } });
  if (st.mode === 'limit') return r.fulfill({ status: 429, json: { error: { code: 'subscription_sharing_usage_limit_exceeded' } } });
  const t = body.instructions ? '["ChatGPT title one","ChatGPT title two"]' : 'Ready to help!'; r.fulfill({ contentType: 'text/event-stream', body: sse({ type: 'response.output_text.delta', delta: t }, { type: 'response.completed', response: { output: [] } }) }); });
// Installing sends an open dashboard tab to the welcome page, so let that happen before opening ours.
for (let i = 0; i < 100 && !b.ctx.pages().some((x) => x.url().includes('#welcome')); i++) await new Promise((r) => setTimeout(r, 100));
const p = await b.ctx.newPage(), titles = () => p.locator('.variant input').evaluateAll((a) => a.map((x) => x.value)), sign = async () => { await p.getByRole('button', { name: 'Continue with ChatGPT' }).click(); await p.locator('#go').click(); };
const write = async () => { await p.goto(b.app(`titles?k=latte art ${Math.random()}`)); await settle(p); await p.getByRole('button', { name: 'Write 10 titles' }).click(); await settle(p); };
try {
  await p.goto(b.app('settings?s=ai')); await settle(p); await p.locator('#ai select').first().selectOption('chatgpt'); await p.getByRole('button', { name: 'Continue with ChatGPT' }).waitFor(); await p.locator('#ai').screenshot({ path: `${OUT}/gpt-signin.png` });
  st.deny = true; await sign(); await p.getByText('Nothing was connected').waitFor(); ok('declining is handled', true); st.deny = false; await p.getByRole('button', { name: 'Back to Settings' }).click(); await settle(p);
  await sign(); await p.getByRole('button', { name: 'Got it' }).waitFor({ timeout: 10000 }); ok('signs in through the loopback callback', /index\.html#settings/.test(p.url()) && !/code=/.test(p.url())); await p.getByRole('button', { name: 'Got it' }).click(); await p.getByLabel('Model').waitFor(); await p.locator('#ai').screenshot({ path: `${OUT}/gpt-on.png` });
  const a = st.auth, t = st.token[0]; ok('request follows the documented shape', a.client_id === 'dynamic_agent_client' && a.agent_name_hint === 'VidInk' && /^urn:uuid:/.test(a.ext_agent_host_id) && a.scope.includes('chatgpt.tokens.use.direct') && a.code_challenge_method === 'S256' && a.resource === 'https://api.openai.com/v1' && t.client_id === 'oaiapp_vidink' && t.redirect_uri === a.redirect_uri && a.code_challenge === b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t.code_verifier))));
  const disk = JSON.stringify(await p.evaluate(() => chrome.storage.local.get(null))); ok('no tokens on disk', !/at-\d|rt-\d/.test(disk) && /oaiapp_vidink/.test(disk)); ok('callback rule removed', !(await p.evaluate(() => chrome.declarativeNetRequest.getSessionRules())).length);
  await p.getByRole('button', { name: 'Test it' }).click(); await p.getByText('Ready to help!').waitFor(); ok('test button', true);
  await write(); const q = st.api.at(-1).body; ok('writes titles', (await titles()).includes('ChatGPT title two')); ok('request body', q.model === 'gpt-main' && q.store === false && q.stream === true && Array.isArray(q.input) && !('temperature' in q)); ok('shows plan use', /Using ChatGPT plan/.test(await p.locator('main').textContent()));
  st.old = st.api.at(-1).auth; st.mode = 'revoked'; await write(); ok('renews a rejected token once', (await titles()).includes('ChatGPT title one') && st.token.at(-1).grant_type === 'refresh_token' && st.token.at(-1).client_id === 'oaiapp_vidink' && st.api.at(-1).auth !== st.old); st.mode = 'ok';
  const expire = () => p.evaluate(async () => { const { chatgptTokens: t } = await chrome.storage.session.get('chatgptTokens'); await chrome.storage.session.set({ chatgptTokens: { ...t, exp: 0 } }); });
  await expire(); const before = st.token.length; await p.evaluate(async () => { const c = await import('/lib/chatgpt.js'); await Promise.all([c.models(), c.models(), c.models()]); }); ok('parallel calls refresh once', st.token.length === before + 1);
  await b.sw.evaluate(() => chrome.runtime.id); ok('works from Studio (background)', await p.evaluate(async () => (await import('/lib/rpc.js')).ai.ask({ prompt: 'hi' })) === 'Ready to help!');
  st.mode = 'limit'; await write(); ok('usage limit explained', /usage limit/.test(await p.locator('.toast').textContent())); st.mode = 'dead'; await expire(); await write(); ok('ended session explained', /sign-in has ended/.test(await p.locator('.toast').textContent())); st.mode = 'ok';
  await p.goto(b.app('settings?s=ai&r=1')); await settle(p); await sign(); await p.getByLabel('Model').waitFor(); ok('second sign-in reuses the registration, no welcome', st.auth.client_id === 'oaiapp_vidink' && !('agent_name_hint' in st.auth) && st.auth.ext_agent_host_id === a.ext_agent_host_id && await p.locator('dialog').count() === 0);
  await p.getByRole('button', { name: 'Sign out' }).click(); await p.getByRole('button', { name: 'Continue with ChatGPT' }).waitFor(); ok('signs out at OpenAI too', /^rt-/.test(st.revoked.token));
  st.sso = true; await sign(); await p.waitForURL(/login\.example/); await p.locator('#go').click(); await p.getByLabel('Model').waitFor(); ok('works when another site sends the person back', true); st.sso = false;
  const backup = JSON.stringify(await p.evaluate(async () => (await import('/lib/store.js')).exportAll())); ok('backup leaves out the ChatGPT account', !/friend@example|oaiapp_|urn:uuid|at-\d/.test(backup));
  await p.getByRole('button', { name: 'Sign out' }).click(); await p.getByRole('button', { name: 'Continue with ChatGPT' }).waitFor();
  st.scope = 'openid profile email'; await sign(); await p.getByText("doesn't have permission to use your ChatGPT plan").waitFor(); st.scope = PLAN; await sign(); await p.getByLabel('Model').waitFor(); ok('plan use can be allowed later', st.auth.prompt === 'consent');
  await p.goto(`chrome-extension://${b.id}/app/signin.html?code=evil&state=guess`); await p.getByText('sign-in').first().waitFor(); ok('ignores a sign-in it did not start', /expired|didn't start/.test(await p.locator('main').textContent()));
  ok('no console errors', !b.errors.filter((e) => !/usage limit|sign-in has ended|status of 4/.test(e)).length, b.errors.join('\n'));
} catch (e) { ok(e.message.split('\n')[0], false, p.url().slice(0, 120)); await p.screenshot({ path: `${OUT}/fail-gpt.png` }); }
await b.ctx.close(); process.exit(fails.length ? 1 : 0);
