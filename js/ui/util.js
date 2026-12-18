export const $ = id => document.getElementById(id);
export const f = (v, d = 1) => ((Number.isFinite(v) && Math.abs(v) >= 0.5 * 10 ** -d) ? v : 0).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const probe = document.createElement('i'); probe.style.display = 'none'; document.documentElement.appendChild(probe);
export const color = v => { probe.style.color = v.startsWith('--') ? `var(${v})` : v; return getComputedStyle(probe).color; };
export const fmtTime = t => { t = Math.max(0, t); const m = Math.floor(t / 60), s = Math.floor(t % 60); return m ? `${m} min ${String(s).padStart(2, '0')} s` : `${s} s`; };
export const tchip = (tag, sel) => `<span class="tchip${sel ? ' sel' : ''}" data-pick="${esc(tag)}">${esc(tag)}</span>`;
export const katexHTML = (tex, display = false) => {
  try { return window.katex ? window.katex.renderToString(tex, { throwOnError: false, displayMode: display }) : `<code>${esc(tex)}</code>`; }
  catch { return `<code>${esc(tex)}</code>`; }
};
