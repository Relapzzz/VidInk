import * as yt from '../lib/yt.js';
import * as track from '../lib/track.js';
import * as aiLib from '../lib/ai.js';
import { parseTarget } from '../lib/format.js';

const API = {
  yt: { suggest: yt.suggest, search: yt.search, resolve: yt.resolve, video: yt.video, videos: yt.videos, watch: yt.watch, channel: yt.channel, baseline: yt.baseline, comments: yt.comments, rank: yt.rank, image: yt.image, pruneCache: yt.pruneCache },
  ai: { ask: aiLib.ask },
  track: { add: track.add, remove: track.remove, refresh: track.refresh, refreshAll: track.refreshAll, addRank: track.addRank, checkRank: track.checkRank },
};

const openApp = async (hash = '') => {
  const url = chrome.runtime.getURL('app/index.html');
  const [tab] = await chrome.tabs.query({ url: url + '*' }).catch(() => []);
  const target = url + (hash ? `#${hash}` : '');
  if (tab) { await chrome.tabs.update(tab.id, { active: true, ...(hash && { url: target }) }); await chrome.windows.update(tab.windowId, { focused: true }); }
  else await chrome.tabs.create({ url: target });
};

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (sender.id !== chrome.runtime.id) return;
  if ('open' in msg) { openApp(msg.open).then(() => reply({ ok: true })); return true; }
  if (!msg.rpc) return;
  const [n, m] = msg.rpc.split('.');
  const fn = Object.hasOwn(API, n) && Object.hasOwn(API[n], m) ? API[n][m] : null;
  if (!fn) { reply({ error: `Unknown call ${msg.rpc}` }); return; }
  ready.then(() => fn(...(msg.args || []))).then((ok) => reply({ ok: ok ?? null }), (e) => reply({ error: e.message || String(e) }));
  return true;
});

// YouTube rejects requests whose Origin is an extension. Scope the rewrite to requests VidInk itself makes.
const ready = chrome.declarativeNetRequest.updateDynamicRules({
  removeRuleIds: [1],
  addRules: [{
    id: 1, priority: 1,
    action: { type: 'modifyHeaders', requestHeaders: [{ header: 'origin', operation: 'set', value: 'https://www.youtube.com' }] },
    condition: { urlFilter: '||youtube.com/youtubei/', initiatorDomains: [chrome.runtime.id], resourceTypes: ['xmlhttprequest', 'other'] },
  }],
}).catch((e) => console.error('VidInk: header rule failed', e));

chrome.runtime.onInstalled.addListener(({ reason }) => {
  chrome.alarms.create('refresh', { periodInMinutes: 360, delayInMinutes: 5 });
  chrome.alarms.create('ranks', { periodInMinutes: 360, delayInMinutes: 12 });
  chrome.alarms.create('prune', { periodInMinutes: 720, delayInMinutes: 30 });
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: 'kw', title: 'Research "%s" in VidInk', contexts: ['selection'] });
    chrome.contextMenus.create({ id: 'link', title: 'Inspect in VidInk', contexts: ['link'], targetUrlPatterns: ['https://www.youtube.com/*', 'https://youtu.be/*'] });
  });
  if (reason === 'install') openApp('welcome');
});
chrome.contextMenus.onClicked.addListener((info) => {
  if (info.menuItemId === 'kw') openApp(`keywords?q=${encodeURIComponent(info.selectionText.trim().slice(0, 100))}`);
  const t = info.menuItemId === 'link' && parseTarget(info.linkUrl);
  if (t?.type === 'video') openApp(`video?id=${t.id}`);
  if (t?.type === 'channel') openApp(`audit?c=${encodeURIComponent(t.id || t.handle)}`);
});
chrome.alarms.onAlarm.addListener(async ({ name }) => {
  await ready;
  if (name === 'refresh') return track.refreshAll();
  if (name === 'ranks') return track.checkRanks();
  if (name === 'prune') return yt.pruneCache();
});
chrome.notifications.onClicked.addListener((id) => {
  const [k, v] = id.split(':');
  openApp(k === 'v' ? `video?id=${v}` : 'overview');
  chrome.notifications.clear(id);
});
