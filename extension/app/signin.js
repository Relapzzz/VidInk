// Lands here from OpenAI with a one-time code. Swap it for a session, then return to Settings.
import { h, put, btn, applyTheme } from '../ui/ui.js';
import { get, update } from '../lib/store.js';
import { finish } from '../lib/chatgpt.js';
const query = location.search.slice(1);
history.replaceState(null, '', location.pathname); // keep the code out of history
applyTheme(document.documentElement, (await get('settings')).theme);
try {
  const r = await finish(query);
  await update('settings', (s) => ({ ...s, ai: { ...s.ai, provider: 'chatgpt', model: s.ai.provider === 'chatgpt' ? s.ai.model : '' } }));
  location.replace(`index.html#settings?s=ai${r.first && r.plan ? '&connected=1' : ''}`);
} catch (e) {
  put(document.getElementById('main'), h('h1', "ChatGPT isn't connected"), h('p', e.message), btn('Back to Settings', () => location.replace('index.html#settings?s=ai'), { cls: 'pri' }));
}
