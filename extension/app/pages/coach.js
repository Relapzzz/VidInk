import { h, put, btn, toast } from '../../ui/ui.js';
import { ask as aiAsk, SYSTEM, wrap } from '../../lib/ai.js';
import { get, set } from '../../lib/store.js';
import { yt } from '../../lib/rpc.js';
import { auditChannel, outlier } from '../../lib/score.js';
import { head, aiNote, aiReady, rich, empty, go } from '../parts.js';

async function context() {
  const { myChannel } = await get('settings');
  if (!myChannel) return 'The creator has not added a channel.';
  const ch = await yt.channel(myChannel), a = auditChannel(ch, await yt.videos(ch.videos.slice(0, 12).map((v) => v.id)));
  return { channel: ch.title, subscribers: ch.subs, typicalViews: ch.medianViews, uploadsPerMonth: a.perMonth, recentVsEarlier: a.trend, audit: a.factors.map((f) => ({ area: f.name, score: f.score, note: f.note })), recentVideos: ch.videos.slice(0, 20).map((v) => ({ title: v.title, views: v.views, age: v.ageText, vsTypical: +(outlier(v.views, ch.medianViews) || 0).toFixed(1) })) };
}
export default async function (root) {
  const ready = await aiReady(), note = await aiNote();
  put(root, head('Coach', 'Ask about your channel. It has read your recent uploads and audit, so you don\'t have to explain them.', btn('New chat', async () => { await set('coach', []); go('coach', { n: Date.now() }); })));
  if (!ready) return void root.append(empty('Coach needs an AI provider', 'Sign in with your ChatGPT account, or use Chrome\'s built-in AI, which is free and private. Either takes about a minute.', btn('Set up AI', () => go('settings', { s: 'ai' }), { cls: 'pri' })));
  const log = h('div.chat', { 'aria-live': 'polite' }), chat = await get('coach'), box = h('textarea.in', { placeholder: 'Ask anything about your channel', 'aria-label': 'Message', style: { 'min-height': '46px', height: '46px' } }), ctx = context().catch((e) => `Channel data unavailable: ${e.message}`);
  const send = btn('Send', () => say(box.value), { cls: 'pri' });
  const bubble = (m) => log.append(m.role === 'user' ? h('div.me', m.content) : rich(m.content));
  async function say(q) {
    q = q.trim(); if (!q || send.disabled) return;
    starters.remove(); box.value = ''; send.disabled = true;
    chat.push({ role: 'user', content: q }); bubble(chat.at(-1));
    const wait = h('div.row.dim', h('span.spin'), 'Thinking'); log.append(wait); wait.scrollIntoView({ block: 'end' });
    try { const a = await aiAsk({ system: `${SYSTEM}\nGive direct advice grounded in this channel's own numbers, and say when the data can't answer something. Keep answers under 250 words unless asked for more.\nThe creator's channel:\n${wrap(await ctx)}`, messages: chat.slice(-16) }); chat.push({ role: 'assistant', content: a }); await set('coach', chat.slice(-60)); wait.remove(); bubble(chat.at(-1)); }
    catch (e) { chat.pop(); wait.remove(); log.lastChild.remove(); box.value = q; toast(e.message); }
    send.disabled = false; box.focus();
  }
  box.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); say(box.value); } });
  const starters = h('div.chips', { style: { margin: '4px 0 16px' } }, ['What should my next three videos be?', 'Why did my last few videos underperform?', 'Which of my topics should I drop?', 'Give me a 30-day plan'].map((x) => h('button.chip', { type: 'button', onclick: () => say(x) }, x)));
  root.append(note || '', log, chat.length ? '' : starters, h('div.chatbox', box, send));
  chat.forEach(bubble);
}
