// Thumbnail measurements from raw pixels. Simple, explainable, and run entirely in the browser.
import { clamp, scale, mean } from './format.js';

export const loadImage = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error("That image couldn't be read. Use a JPG, PNG or WebP.")); i.src = src; });
const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const std = (a) => { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2))); };
function pixels(img, w, h) {
  const c = new OffscreenCanvas(w, h), x = c.getContext('2d', { willReadFrequently: true });
  // Cover-fit to 16:9 the way YouTube does.
  const r = Math.max(w / img.width, h / img.height), dw = img.width * r, dh = img.height * r;
  x.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
  return x.getImageData(0, 0, w, h).data;
}
export function measure(img) {
  const W = 160, H = 90, d = pixels(img, W, H), L = [], S = [], bins = new Map();
  for (let i = 0; i < d.length; i += 4) {
    const [r, g, b] = [d[i], d[i + 1], d[i + 2]], mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    L.push(lum(r, g, b)); S.push(mx ? (mx - mn) / mx : 0);
    const k = `${r >> 6}-${g >> 6}-${b >> 6}`, e = bins.get(k) || [0, 0, 0, 0];
    e[0] += r; e[1] += g; e[2] += b; e[3]++; bins.set(k, e);
  }
  const edge = (x0, y0, x1, y1) => { let n = 0, t = 0; for (let y = Math.max(1, y0); y < Math.min(H - 1, y1); y++) for (let x = Math.max(1, x0); x < Math.min(W - 1, x1); x++) { const p = y * W + x; if (Math.abs(L[p + 1] - L[p - 1]) + Math.abs(L[p + W] - L[p - W]) > 60) n++; t++; } return n / t; };
  const t = pixels(img, 32, 18), tl = []; for (let i = 0; i < t.length; i += 4) tl.push(lum(t[i], t[i + 1], t[i + 2]));
  const palette = [...bins.values()].sort((a, b) => b[3] - a[3]).slice(0, 5).map(([r, g, b, n]) => ({ rgb: [r / n, g / n, b / n].map(Math.round), share: n / L.length }));
  return { width: img.width, height: img.height, brightness: mean(L) / 2.55, contrast: std(L), tiny: std(tl), saturation: mean(S) * 100, clutter: edge(0, 0, W, H) * 100, corner: edge(W * 0.8, H * 0.82, W, H) * 100, palette, mean: [0, 1, 2].map((k) => mean(Array.from({ length: L.length }, (_, i) => d[i * 4 + k]))) };
}
const dist = (a, b) => Math.sqrt(a.reduce((s, x, i) => s + (x - b[i]) ** 2, 0));
/** Score against fixed thresholds and, when given, against the thumbnails it will sit beside. */
export function scoreThumb(m, rivals = []) {
  const ratio = m.width / m.height, f = [
    { name: 'Readable when small', weight: 28, score: scale(m.tiny, 18, 58), note: (s) => s >= 60 ? 'Strong light and dark shapes survive at phone size.' : 'At phone size this blends into grey. Separate the subject from the background more.' },
    { name: 'Contrast', weight: 20, score: scale(m.contrast, 25, 68), note: (s) => s >= 60 ? 'Clear separation between light and dark.' : 'Fairly flat. Darken the background or lift the subject.' },
    { name: 'Simplicity', weight: 20, score: clamp(100 - Math.max(0, m.clutter - 14) * 3.2), note: (s) => s < 60 ? 'A lot of fine detail. Aim for one subject and three or four words at most.' : 'Few enough elements to take in at a glance.' },
    { name: 'Colour', weight: 12, score: scale(m.saturation, 10, 48), note: (s) => s < 50 ? 'Muted. One saturated area would draw the eye.' : 'Enough colour to catch the eye.' },
    { name: 'Brightness', weight: 8, score: clamp(100 - Math.abs(m.brightness - 48) * 2), note: m.brightness < 25 ? 'Dark. It will sink into dark mode.' : m.brightness > 78 ? 'Very bright. It can disappear on a white page.' : 'Well exposed for light and dark pages.' },
    { name: 'Clear of the timestamp', weight: 6, score: clamp(100 - Math.max(0, m.corner - 15) * 2.5), note: (s) => s < 60 ? 'Detail in the bottom-right corner will be covered by the video length.' : 'Nothing important sits under the video length.' },
    { name: 'Size', weight: 6, score: m.width >= 1280 && Math.abs(ratio - 16 / 9) < 0.03 ? 100 : Math.abs(ratio - 16 / 9) < 0.03 ? 60 : 30, note: `${m.width} × ${m.height}. ${Math.abs(ratio - 16 / 9) > 0.03 ? 'Not 16:9, so it will be cropped or boxed.' : m.width < 1280 ? 'YouTube recommends at least 1280 × 720.' : 'Right shape and size.'}` },
  ];
  if (rivals.length) { const d = mean(rivals.map((r) => dist(m.mean, r.mean) + Math.abs(m.saturation - r.saturation))); f.push({ name: 'Stands apart in search', weight: 22, score: scale(d, 25, 115), note: (s) => s >= 55 ? 'Its colours differ clearly from the videos around it.' : 'Its colours match the videos around it. Try a background none of them use.' }); }
  f.forEach((x) => { x.score = Math.round(clamp(x.score)); if (typeof x.note === 'function') x.note = x.note(x.score); });
  return { score: Math.round(f.reduce((s, x) => s + x.score * x.weight, 0) / f.reduce((s, x) => s + x.weight, 0)), factors: f };
}
