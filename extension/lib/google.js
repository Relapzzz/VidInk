// Optional: real channel analytics through the creator's own Google Cloud client ID.
import { get } from './store.js';
import { dayKey } from './format.js';
const SCOPE = 'https://www.googleapis.com/auth/yt-analytics.readonly https://www.googleapis.com/auth/youtube.readonly';
export const redirectUri = () => chrome.identity.getRedirectURL();
const saved = async () => (await chrome.storage.session.get('gtoken')).gtoken;
export const connected = async () => { const t = await saved(); return !!t && t.exp > Date.now(); };
export async function connect() {
  const { oauthClientId } = await get('settings');
  if (!oauthClientId) throw new Error('Add your Google client ID in Settings first.');
  const state = crypto.randomUUID();
  const url = `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({ client_id: oauthClientId, response_type: 'token', redirect_uri: redirectUri(), scope: SCOPE, state })}`;
  const back = await chrome.identity.launchWebAuthFlow({ url, interactive: true }).catch(() => null);
  if (!back) throw new Error('Sign-in was closed before it finished.');
  const p = new URLSearchParams(new URL(back).hash.slice(1));
  if (p.get('state') !== state || !p.get('access_token')) throw new Error(`Google didn't grant access${p.get('error') ? ` (${p.get('error')})` : ''}.`);
  await chrome.storage.session.set({ gtoken: { token: p.get('access_token'), exp: Date.now() + (+p.get('expires_in') - 60) * 1000 } });
}
export const disconnect = () => chrome.storage.session.remove('gtoken');
async function report(params) {
  const t = await saved();
  if (!t || t.exp < Date.now()) throw new Error('Your Google sign-in has expired. Connect again.');
  const r = await fetch(`https://youtubeanalytics.googleapis.com/v2/reports?${new URLSearchParams({ ids: 'channel==MINE', ...params })}`, { headers: { authorization: `Bearer ${t.token}` } });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error?.message || `YouTube Analytics error ${r.status}`);
  return (j.rows || []).map((row) => Object.fromEntries(j.columnHeaders.map((c, i) => [c.name, row[i]])));
}
export async function overview(days) {
  const range = { startDate: dayKey(Date.now() - days * 864e5), endDate: dayKey() }, core = 'views,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,subscribersGained,subscribersLost';
  const [total, daily, videos, traffic] = await Promise.all([report({ ...range, metrics: core }), report({ ...range, metrics: 'views,estimatedMinutesWatched,subscribersGained,subscribersLost', dimensions: 'day', sort: 'day' }), report({ ...range, metrics: 'views,estimatedMinutesWatched,averageViewPercentage,subscribersGained', dimensions: 'video', sort: '-views', maxResults: 25 }), report({ ...range, metrics: 'views', dimensions: 'insightTrafficSourceType', sort: '-views' })]);
  return { total: total[0] || {}, daily, videos, traffic };
}
