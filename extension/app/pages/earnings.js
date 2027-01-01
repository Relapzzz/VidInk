import { h, put, field, select, stat } from '../../ui/ui.js';
import { bars } from '../../ui/ui.js';
import { get } from '../../lib/store.js';
import { money, full, compact } from '../../lib/format.js';
import { RPM } from '../../lib/score.js';
import { head, section } from '../parts.js';
import { myMedian } from './keywords.js';

export default async function (root) {
  const med = await myMedian(), { myChannel } = await get('settings'), ch = myChannel && (await get('channels'))[myChannel];
  const s = { views: Math.round(med || 10000), per: 4, niche: 'Education', spons: 0 }, out = h('div.stack.lg');
  const num = (k, label, hint, p = {}) => field(label, h('input.in', { type: 'number', min: 0, value: s[k], oninput: (e) => { s[k] = Math.max(0, +e.target.value || 0); draw(); }, ...p }), hint);
  const draw = () => {
    const monthly = s.views * s.per, [lo, hi] = RPM[s.niche].map((r) => (monthly / 1000) * r), sp = s.spons;
    put(out, h('p.finding', 'Around ', h('span.mark', `${money(lo + sp)} to ${money(hi + sp)} a month`), ` from ${compact(monthly)} views.`),
      h('div.stats', stat('Per video', `${money((s.views / 1000) * RPM[s.niche][0])} to ${money((s.views / 1000) * RPM[s.niche][1])}`), stat('Per year', `${money((lo + sp) * 12)} to ${money((hi + sp) * 12)}`), stat('Per 1,000 views', `${money(RPM[s.niche][0])} to ${money(RPM[s.niche][1])}`, 'assumed for this niche')),
      section('The same views in other niches', 'Midpoint of each range, per month.', bars(Object.entries(RPM).filter(([n]) => !/Shorts/.test(n)).map(([label, [a, b]]) => ({ label, value: (monthly / 1000) * ((a + b) / 2) })).sort((a, b) => b.value - a.value), money)));
  };
  draw();
  put(root, head('Earnings calculator', 'Ranges based on what creators commonly report after YouTube\'s share. Audience country, season and video length move the real number a lot.'),
    h('div.cols.rev', h('div.panel.stack', num('views', 'Views per video', med ? `Your typical video gets ${full(med)}.` : null), num('per', 'Videos per month', null, { step: 0.5 }), field('Niche', select(Object.keys(RPM), s.niche, (v) => { s.niche = v; draw(); })), num('spons', 'Sponsors and affiliates per month ($)', 'Optional. Added to both ends of the range.')), out));
}
