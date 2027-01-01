// Content scripts can't be ES modules, so this loads the real one.
if (!globalThis.__vidink) {
  globalThis.__vidink = true;
  import(chrome.runtime.getURL(location.host === 'studio.youtube.com' ? 'content/studio.js' : 'content/youtube.js')).catch((e) => console.error('VidInk', e));
}
