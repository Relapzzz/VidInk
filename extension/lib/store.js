// Thin wrapper over chrome.storage.local with defaults, atomic updates and change events.
const DEFAULTS = {
  settings: {
    theme: 'system', region: 'US', myChannel: null,
    cardBadges: true, outlierBadges: true, watchPanel: true, searchPanel: true, channelPanel: true, studioPanel: true,
    notifyUploads: false, notifyMilestones: true, notifyOutliers: true, notifyTrends: true, notifyLaunch: true, topics: [],
    dataApiKey: '', oauthClientId: '',
    ai: { provider: 'none', model: '', keys: {}, baseUrl: '' },
  },
  channels: {},     // id → { id, title, avatar, subs, mine, addedAt, snaps: [{t, subs, views, videos}], videos: {id → {...}} }
  changes: [],      // title / thumbnail swaps spotted on tracked channels
  ranks: [],        // { id, keyword, videoId, title, history: [{t, pos}] }
  plans: [],        // planner cards
  tagSets: [], templates: [], replies: [],
  keywordHistory: [],
  analytics: null,  // imported Studio rows
  coach: [],
  niches: {},       // topic → what is working there, learned from live results
  brief: null,      // today's trends that fit the channel
  earn: { hours: null, shorts: null, at: null, log: [], done: {}, joined: false }, // monetization numbers the creator entered
  tips: {},         // growth tip id → { state: 'done' | 'no', t }
};
const S = () => chrome.storage.local;
const merge = (d, v) => (d && typeof d === 'object' && !Array.isArray(d) && v && typeof v === 'object' ? { ...d, ...v } : v === undefined ? structuredClone(d) : v);

export async function get(key) {
  const r = await S().get(key);
  const out = merge(DEFAULTS[key], r[key]);
  if (key === 'settings') out.ai = { ...DEFAULTS.settings.ai, ...out.ai };
  return out;
}
export const set = (key, value) => S().set({ [key]: value });

const locks = {};
/** Read-modify-write. Uses Web Locks so the dashboard, popup and worker never overwrite each other. */
export async function update(key, fn) {
  const run = async () => {
    const cur = await get(key);
    const next = (await fn(cur)) ?? cur;
    await set(key, next);
    return next;
  };
  if (globalThis.navigator?.locks && location.protocol === 'chrome-extension:') return navigator.locks.request('vidink:' + key, run);
  return (locks[key] = (locks[key] || Promise.resolve()).then(run, run));
}
export function onChange(key, fn) {
  const h = (c, area) => { if (area === 'local' && c[key]) get(key).then(fn); };
  chrome.storage.onChanged.addListener(h);
  return () => chrome.storage.onChanged.removeListener(h);
}
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export const DATA_KEYS = Object.keys(DEFAULTS);
export async function exportAll() {
  const out = {};
  for (const k of DATA_KEYS) out[k] = await get(k);
  out.settings = { ...out.settings, dataApiKey: '', ai: { ...out.settings.ai, keys: {} } }; // never write secrets to a backup file
  return out;
}
export async function importAll(data) {
  const cur = await get('settings');
  for (const k of DATA_KEYS) {
    if (!(k in data)) continue;
    const isArr = Array.isArray(DEFAULTS[k]);
    if (isArr !== Array.isArray(data[k]) && DEFAULTS[k] !== null) throw new Error(`The "${k}" section of this backup is not in the expected format.`);
    await set(k, k === 'settings' ? { ...data[k], dataApiKey: cur.dataApiKey, ai: { ...data[k].ai, keys: cur.ai.keys } } : data[k]);
  }
}
