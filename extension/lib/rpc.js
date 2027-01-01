// Call service-worker modules from any page: `await yt.search('x')`, `await ai.ask(...)`.
const ns = (name) => new Proxy({}, {
  get: (_, method) => async (...args) => {
    let r;
    try { r = await chrome.runtime.sendMessage({ rpc: `${name}.${method}`, args }); }
    catch (e) {
      if (!chrome.runtime?.id || /context invalidated/i.test(e.message)) throw new Error('VidInk was updated. Reload this page to continue.');
      throw e;
    }
    if (!r) throw new Error('VidInk is starting up. Try again.');
    if (r.error) throw new Error(r.error);
    return r.ok;
  },
});
export const yt = ns('yt');
export const ai = ns('ai');
export const track = ns('track');
export const live = ns('live');
export const openApp = (hash = '') => chrome.runtime.sendMessage({ open: hash });
