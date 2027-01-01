// Settings → Health check. Tests each source once so anyone can see what works without waiting for a new version.
import { h, put, btn, busy, icon } from '../ui/ui.js';
import { get } from '../lib/store.js';
import { yt, live } from '../lib/rpc.js';
import { status, ask, PROVIDERS } from '../lib/ai.js';
import { ago } from '../lib/format.js';

const TESTS = [
  ['YouTube channels and videos', 'Overview, Audit, Growth tips', async () => { const c = await yt.channel('UCBR8-60-B28hp2BmDPdntcQ', 1); if (!c?.title || !c.videos.length) throw new Error('YouTube answered, but the page has changed.'); return c.official ? 'Working through the official API' : 'Working'; }],
  ['YouTube search', 'Keywords, Outliers, Ideas, Trending', async () => { const r = await yt.search('music', 'any', 1); if (!r.videos.length) throw new Error('YouTube answered, but the page has changed.'); return r.official ? 'Working through the official API' : 'Working'; }],
  ['Autocomplete', 'Keyword suggestions', async () => { if (!(await yt.suggest('how to')).length) throw new Error('No suggestions came back.'); return 'Working'; }],
  ['Google Trends', 'Trending', async () => { const { region } = await get('settings'); const t = await yt.trends(region); if (!t.length) throw new Error('The list is empty right now.'); return `${t.length} searches listed`; }],
  ['Google News', 'Trending, daily brief', async () => { const { region } = await get('settings'); const t = await live.news('music', region, 'en'); if (!t.length) throw new Error('No stories came back.'); return 'Working'; }],
  ['Wikipedia', 'Trending', async () => { const { region } = await get('settings'); const t = await live.wiki(region); if (!t?.length) throw new Error('No articles came back.'); return 'Working'; }],
  ['YouTube monetization rules', 'Monetization', async () => { const r = await live.rules(); if (!r.live) throw new Error('The Help page has changed, so VidInk is using the January 2027 numbers.'); return `Read ${ago(r.at)}`; }],
  ['AI', 'Writing tools', async () => { const s = await status(), { ai } = await get('settings'); if (ai.provider === 'none') return 'Off (optional)'; if (!s.ready) throw new Error(s.reason); await ask({ prompt: 'Reply with the word ok.' }); return `${PROVIDERS[ai.provider].name} is working`; }],
];
export async function healthBox() {
  const { dataApiKey } = await get('settings'), list = h('div.list'), sum = h('p.small');
  const run = (b) => busy(b, async () => {
    put(sum); let bad = 0;
    const rows = TESTS.map(([name, used]) => { const s = h('span.small.dim', 'Checking'); return { s, el: h('div.row.between.top', h('div', h('b', name), h('p.small.dim', `Used by ${used}`)), s) }; });
    put(list, rows.map((r) => r.el));
    await Promise.all(TESTS.map(async ([, , fn], i) => { try { const t = await fn(); put(rows[i].s, h('span.tag.good', icon('check'), ` ${t}`)); } catch (e) { bad++; rows[i].s.style.maxWidth = '46%'; put(rows[i].s, h('span.tag.bad', 'Problem'), h('p.small', { style: { 'margin-top': '4px' } }, e.message)); } }));
    put(sum, bad ? `${bad} ${bad === 1 ? 'source needs' : 'sources need'} attention. The rest of VidInk keeps working.` : 'Everything VidInk relies on is working.');
  });
  return h('div.stack', h('div', btn('Run health check', (e) => run(e.currentTarget), { ic: 'refresh' })), sum, list, !dataApiKey && h('p.small.dim', 'Want a safety net? Add a free YouTube Data API key under Google connections. VidInk then switches to YouTube\'s official API by itself if its pages change or block searches.'));
}
