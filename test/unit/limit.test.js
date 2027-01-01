import { test } from 'node:test'; import assert from 'node:assert/strict';
const area = () => { const d = {}; return { d, get: async (k) => (k == null ? { ...d } : { [k]: d[k] }), set: async (o) => void Object.assign(d, structuredClone(o)), remove: async (k) => [k].flat().forEach((x) => delete d[x]) }; };
const local = area(), session = area(); globalThis.chrome = { storage: { local, session } }; globalThis.location = { protocol: 'https:' };
let calls = 0, status = 403; globalThis.fetch = async (u) => { if (!/\/search/.test(u)) return new Response('', { status: 200 }); calls++; return new Response(status === 200 ? '{}' : 'Sorry', { status }); };
const yt = await import('../../extension/lib/yt.js');
test('a search block is explained and stops further searches', async () => {
  await assert.rejects(yt.search('a'), /paused searches.*15 min/); assert.equal(calls, 1); await assert.rejects(yt.search('b'), /paused searches/); assert.equal(calls, 1, 'no second request while paused');
  const k = 'c:s:US:any:1:old'; local.d[k] = { t: 0, ttl: 1, v: { videos: ['saved'] } }; assert.deepEqual(await yt.search('old'), { videos: ['saved'] }); assert.equal(calls, 1);
  session.d.searchPause = Date.now() - 1; status = 200; assert.deepEqual((await yt.search('a')).videos, []); assert.equal(calls, 2, 'starts again afterwards');
});
test('the official API takes over when YouTube\'s pages refuse or change', async () => {
  local.d.settings = { dataApiKey: 'k' }; session.d.searchPause = 0; const seen = [];
  globalThis.fetch = async (u) => { seen.push(String(u)); if (/youtubei.*search/.test(u)) return new Response('Sorry', { status: 403 }); if (/v3\/search/.test(u)) return Response.json({ items: [{ id: { videoId: 'vvvvvvvvvvv' }, snippet: {} }], pageInfo: { totalResults: 9 } }); if (/v3\/videos/.test(u)) return Response.json({ items: [{ id: 'vvvvvvvvvvv', snippet: { title: 'T', channelTitle: 'C', channelId: 'UC1', publishedAt: new Date(Date.now() - 864e5).toISOString(), liveBroadcastContent: 'none' }, statistics: { viewCount: '50', likeCount: '5' }, contentDetails: { duration: 'PT2M' } }] }); return new Response('{}', { status: 200 }); };
  const r = await yt.search('bread', 'weekTop'); assert.equal(r.official, true); assert.equal(r.videos[0].views, 50); assert.equal(r.videos[0].seconds, 120); assert.match(seen.find((u) => /v3\/search/.test(u)), /order=viewCount.*publishedAfter/);
  local.d.settings = {}; await assert.rejects(yt.search('bread2'), /paused searches/, 'without a key it says why');
});
