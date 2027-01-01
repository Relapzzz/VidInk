import { h, put, load, btn, icon, field, check, toast, skeleton, bars, stat } from '../../ui/ui.js';
import { get, update } from '../../lib/store.js';
import { yt, live } from '../../lib/rpc.js';
import { compact, full, plural, date, dayKey, ago, duration, median } from '../../lib/format.js';
import { uploadsIn } from '../../lib/grow.js';
import { watchHours, roadmap } from '../../lib/learn.js';
import * as google from '../../lib/google.js';
import { head, go, href, section, empty } from '../parts.js';

const REVIEW = [
  ['own', "The videos are my own work, or I've clearly changed what I reuse", 'YouTube can turn down a whole channel for reused clips or compilations without real commentary.', 'https://support.google.com/youtube/answer/1311392'],
  ['varied', "My videos aren't mass-produced or near copies of each other", 'YouTube calls this inauthentic content. Templates and AI are fine when each video has its own substance.', 'https://support.google.com/youtube/answer/1311392'],
  ['music', "I have the rights to the music and footage I use", "Copyright claims can send a video's income to someone else.", 'https://support.google.com/youtube/answer/2797466'],
  ['ads', 'My topics and language suit most advertisers', 'Limited ads means much lower income on a video.', 'https://support.google.com/youtube/answer/6162278'],
  ['strikes', 'I have no active Community Guidelines strikes', 'Check in Studio under Channel violations.', 'https://support.google.com/youtube/answer/2802032'],
  ['2step', '2-Step Verification is on for my Google Account', 'Required before you can apply.', 'https://support.google.com/accounts/answer/185839'],
  ['features', 'I have access to advanced features', 'In Studio: Settings, Channel, Feature eligibility.', 'https://support.google.com/youtube/answer/9890437'],
];
const when = (d) => (d === 0 ? 'Reached' : d == null ? null : `around ${date(Date.now() + d * 864e5)}`);
const meter = (label, got, need, note) => h('div.stack.sm', h('div.row.between', h('b', label), h('span.small.num', got == null ? `Need ${full(need)}` : `${full(Math.min(got, need))} of ${full(need)}`)), h('div.meter', { role: 'img', 'aria-label': `${label}: ${got == null ? 'not known' : Math.round(Math.min(1, got / need) * 100) + '%'}` }, h('i', { style: { width: `${Math.min(100, ((got || 0) / need) * 100)}%` } })), note && h('p.small.dim', note));

export default async function (root) {
  const { myChannel } = await get('settings'), out = h('div');
  put(root, head('Monetization', 'How close you are to earning, what is holding you back, and what would close the gap.'), out);
  if (!myChannel) return void put(out, empty('See how close you are', 'Add your channel to track it against YouTube\'s current requirements.', btn('Add my channel', () => go('welcome'), { cls: 'pri' })));
  const draw = () => load(out, async () => {
    const [ch, rules, earn, channels] = await Promise.all([yt.channel(myChannel, 2), live.rules(), get('earn'), get('channels')]), rec = channels[myChannel], all = [...ch.videos, ...ch.shorts];
    // The creator's own numbers win. Without them, estimate hours from public views.
    let real = earn.hours, source = earn.at ? `You entered this ${ago(earn.at)}.` : '';
    if (real == null && (await google.connected().catch(() => false))) { const t = await google.overview(365).then((r) => r.total, () => null); if (t?.estimatedMinutesWatched) { real = t.estimatedMinutesWatched / 60; source = 'From YouTube Analytics. It includes Shorts and private views, which YouTube leaves out.'; } }
    const [lo, hi] = watchHours(ch.videos), guess = (lo + hi) / 2, hours = real ?? guess, snaps = (rec?.snaps || []).filter((s) => s.subs != null), first = snaps.find((s) => Date.now() - s.t < 45 * 864e5) || snaps[0], days = first ? (Date.now() - first.t) / 864e5 : 0;
    const log = earn.log.filter((l) => l.hours != null), a = log[0], z = log.at(-1), q = watchHours(ch.videos, 90), scale = real != null && guess > 0 ? real / guess : 1;
    const pace = { subs: days >= 5 && ch.subs != null ? Math.max(0, (ch.subs - first.subs) / days) : null, hours: log.length > 1 && z.t - a.t > 6 * 864e5 ? Math.max(0, (z.hours - a.hours) / ((z.t - a.t) / 864e5)) : ((q[0] + q[1]) / 2 / 90) * scale || null, shorts: null };
    const publicShorts = ch.shorts.filter((v) => v.ageHours != null && v.ageHours <= 90 * 24).reduce((s, v) => s + (v.views || 0), 0), shorts = earn.shorts ?? (ch.shorts.length ? publicShorts : 0);
    const levels = roadmap(rules.levels, { subs: ch.subs, hours, shorts, uploads: uploadsIn(ch, 90) }, pace), next = levels.find((l) => !l.done);

    const recent = ch.videos.filter((v) => !v.live && v.seconds > 60 && v.ageHours > 24 * 14).slice(0, 20), perVideo = median(recent.map((v) => (v.views * v.seconds) / 3600 * 0.375)) * scale, gap = next ? Math.max(0, next.hours.need - hours) : 0;
    const top = ch.videos.filter((v) => !v.live && v.seconds > 60 && v.ageHours <= 8766).map((v) => ({ ...v, h: (v.views * v.seconds) / 3600 * 0.375 * scale })).sort((x, y) => y.h - x.h).slice(0, 6);
    const bands = [['Under 8 min', 0, 480], ['8 to 15 min', 480, 900], ['Over 15 min', 900, 1e9]].map(([label, x, y]) => { const v = recent.filter((r) => r.seconds >= x && r.seconds < y); return { label, n: v.length, h: median(v.map((r) => (r.views * r.seconds) / 3600 * 0.375 * scale)) }; }).filter((b) => b.n >= 3), best = bands.slice().sort((x, y) => y.h - x.h)[0];

    const headline = earn.joined ? ['You\'re in the program. ', h('span.mark', 'Now it\'s about views that stay'), '.']
      : !next ? (real == null ? ['By VidInk\'s estimate ', h('span.mark', 'you may already qualify'), '. Check the Earn page in Studio.'] : ['By these numbers ', h('span.mark', 'you can apply now'), '. Open the Earn page in Studio.'])
        : [`Your next step is ${next.name.toLowerCase()}. What's holding it back is `, h('span.mark', next.blocker === 'subs' ? `${plural(next.subs.need - (ch.subs || 0), 'subscriber')}` : next.blocker === 'shorts' ? 'Shorts views' : real == null ? 'watch hours, by VidInk\'s estimate' : `${plural(Math.ceil(gap), 'watch hour')}`), '.'];
    const close = next && !earn.joined && [
      next.blocker === 'subs' && ['Turn viewers into subscribers', `You need ${plural(next.subs.need - (ch.subs || 0), 'more subscriber')}. Make videos in a series, so there's a reason to come back, and ask once, right after you've delivered something useful.`, ['grow', 'See growth tips']],
      gap > 0 && perVideo > 0 && [`About ${plural(Math.ceil(gap / perVideo), 'typical video')} away on watch hours`, `A typical long video of yours earns roughly ${compact(perVideo)} watch hours over its life so far. One breakout could do the work of several.`, ['trends', 'Find a rising topic']],
      best && bands.length > 1 && [`${best.label} earns you the most watch time`, `Typically ${compact(best.h)} hours a video. Only go longer if the topic needs it, because people leaving early hurts.`, ['ideas', 'Find a topic']],
      top[0] && [`Build on "${top[0].title.slice(0, 60)}"`, `It brought in the most watch time this past year. A follow-up and an end screen can send its viewers on.`, ['video', 'Open it', { id: top[0].id }]],
      ch.shorts.length > 0 && next.route === 'hours' && ["Don't count on Shorts for watch hours", 'YouTube doesn\'t count Shorts feed views towards them. Use Shorts to bring in subscribers, and link each one to a long video.', ['audit', 'See your Shorts']],
    ].filter(Boolean);

    const inH = h('input.in', { type: 'number', min: 0, value: earn.hours ?? '', placeholder: 'e.g. 1250' }), inS = h('input.in', { type: 'number', min: 0, value: earn.shorts ?? '', placeholder: 'e.g. 40000' });
    const form = h('form.stack', { onsubmit: async (e) => { e.preventDefault(); const hrs = inH.value === '' ? null : +inH.value, sv = inS.value === '' ? null : +inS.value, t = Date.now(); await update('earn', (x) => ({ ...x, hours: hrs, shorts: sv, at: hrs == null && sv == null ? null : t, log: [...x.log.filter((l) => l.d !== dayKey()), { d: dayKey(), t, hours: hrs, shorts: sv }].slice(-60) })); toast('Saved'); draw(); } },
      field('Public watch hours, last 365 days', inH), field('Public Shorts views, last 90 days', inS), h('div', h('button.btn.pri', { type: 'submit' }, 'Save my numbers')));
    const boxes = h('div.stack', REVIEW.map(([id, t, why, url]) => h('div.row.between.top.review', check(t, !!earn.done[id], (v) => update('earn', (x) => ({ ...x, done: { ...x.done, [id]: v } })), why), h('a.small', { href: url, target: '_blank', rel: 'noopener', 'aria-label': `YouTube's page about: ${t}` }, 'Details'))));

    return h('div.stack.lg', h('p.finding', headline),
      h('div.cols', h('div.stack.lg',
        levels.map((l) => section(l.name, l.done ? (real == null && l.route === 'hours' ? 'You probably meet these. Studio has the exact figures.' : 'You meet these numbers.') : l.days != null ? `At today's pace you'd get there ${when(l.days)}.` : pace.subs == null ? 'VidInk needs about a week of readings before it can estimate a date.' : "At today's pace this doesn't arrive within a year, so the steps below matter.", h('div.stack', meter('Subscribers', ch.subs, l.subs.need, !l.done && l.subs.days > 0 && `About ${when(l.subs.days)} at this pace.`),
          h('p.small', h('b', 'And one of these two:')), meter('Watch hours in a year', hours, l.hours.need, real == null ? `VidInk's estimate: somewhere between ${compact(lo)} and ${compact(hi)}. Enter the real figure to fix this.` : source), meter('Shorts views in 90 days', shorts, l.shorts.need, earn.shorts == null && ch.shorts.length ? 'Counted from your public Shorts.' : null), l.uploads && meter('Public uploads in 90 days', l.uploads.got, l.uploads.need)))),
        close?.length > 0 && section('What would close the gap', null, h('div.list', close.map(([t, why, [page, label, params]]) => h('div.row.between.top.trend', h('div.stack.sm', h('b', t), h('p.small.dim', why)), h('a.btn.sm', { href: href(page, params), style: { flex: 'none' } }, label))))),
        top.length > 2 && section('Videos bringing in the most watch time', `Estimated hours from the past year's uploads${real == null ? '' : ', scaled to your real total'}.`, bars(top.map((v) => ({ label: v.title, value: v.h })), compact))),
      h('div.stack.lg',
        h('div.panel.stack', h('div', h('h2', 'Your real numbers'), h('p.small.dim', "Only you can see these. In YouTube Studio, open Earn and copy them here. They stay in this browser.")), form, h('a.small', { href: 'https://studio.youtube.com/', target: '_blank', rel: 'noopener' }, 'Open Studio')),
        section('Ready for the review?', 'After you reach the numbers, YouTube looks at the whole channel. These are common reasons it says no.', boxes),
        check("I'm already in the Partner Program", earn.joined, async (v) => { await update('earn', (x) => ({ ...x, joined: v })); draw(); }),
        h('p.small.dim', rules.live ? `Requirements read from YouTube's Help page ${ago(rules.at)}. VidInk rechecks them every few days. ` : "YouTube's Help page couldn't be read, so these are the January 2027 requirements. ", h('a', { href: 'https://support.google.com/youtube/answer/72857', target: '_blank', rel: 'noopener' }, 'See the full list')))));
  }, skeleton(6));
  await draw();
}
