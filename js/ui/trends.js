// Trend charts (canvas), linked to tags. Semantic colours:
// physical/true = dashed light grey, measured = turquoise, calculated = electric blue.
import { $, f, esc, color, fmtTime, tchip } from './util.js';

export const CHARTS = [
  { id: 'flow', t: 'Mass flow rate (t/h)', tags: ['WIQ-101', 'CH-102'], s: [['D_theo', 'Reference', '--phys', 1], ['D_calculated', 'WIQ-101 calculated', '--calc'], ['chute', 'CH-102 transfer', '--sem']] },
  { id: 'speed', t: 'Belt speed (m/s)', tags: ['SE-101', 'M-101', 'CV-101', 'CV-102', 'M-102', 'SE-102'], s: [['V_real', 'CV-101 reference', '--phys', 1], ['V_measured', 'SE-101 measured', '--meas'], ['V2', 'CV-102', '--sem']] },
  { id: 'load', t: 'Belt loading (kg/m)', tags: ['BS-101', 'HO-101', 'WIQ-101'], s: [['Q_real', 'True on weighbridge', '--phys', 1], ['Q_raw', 'Raw', '--meas'], ['Q_calibrated', 'Filtered + calibrated', '--calc']] },
  { id: 'cells', t: 'Load cell outputs (mV)', tags: ['WE-101A', 'WE-101B', 'JB-101'], s: [['mv1', 'WE-101A', '--meas'], ['mv2', 'WE-101B', '--calc']] },
  { id: 'total', t: 'Totalized mass (t)', tags: ['WIQ-101'], s: [['M_theo', 'True (simulated)', '--phys', 1], ['M_totalized', 'Totalizer', '--calc']] },
  { id: 'err', t: 'Measured − true error (%, 1 s avg)', tags: ['WIQ-101'], s: [['errDrel', 'Flow rate', '--calc'], ['errMrel', 'Totalized mass', '--warn']], zero: true, avg: 5 },
  { id: 'events', t: 'Alarm states and simulated faults', tags: ['WIQ-101', 'MCC-100'], timeline: true },
];
const ROWS = [['SPEED_LOSS', 'al'], ['LC_DEAD', 'al'], ['LC_IMBALANCE', 'al'], ['ZERO_DEV', 'al'], ['FLOW_HIGH', 'al'], ['drift', 'faults', 'Zero drift'], ['gain', 'faults', 'Cell gain'], ['lcfail', 'faults', 'Cell failure'], ['vib', 'faults', 'Vibration'], ['buildup', 'faults', 'Buildup'], ['misalign', 'faults', 'Misalignment'], ['slip', 'faults', 'Wheel slip'], ['pulses', 'faults', 'Missed pulses'], ['spdloss', 'faults', 'Speed loss']];

let hover = null;
export function buildCharts(el, list, sel, redraw) {
  el.innerHTML = `<div class="charts">${list.map(c => `<div class="chart ${c.timeline ? 'timeline' : ''} ${c.tags.includes(sel) ? 'rel' : ''}" data-chart="${c.id}"><h3>${esc(c.t)} ${c.tags.slice(0, 3).map(t => tchip(t, t === sel)).join('')}</h3><div class="leg" id="lg-${c.id}"></div><canvas id="cv-${c.id}"></canvas></div>`).join('')}</div>`;
  el.querySelectorAll('canvas').forEach(cv => {
    cv.addEventListener('pointermove', e => { const b = cv.getBoundingClientRect(); hover = (e.clientX - b.left) / b.width; redraw(); });
    cv.addEventListener('pointerleave', () => { hover = null; redraw(); });
  });
}

const niceStep = x => { const p = 10 ** Math.floor(Math.log10(x || 1)), n = x / p; return (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * p; };

export function drawCharts(list, H, tNow, win) {
  const tEnd = Math.max(win, tNow), tStart = tEnd - win;
  let i0 = H.findIndex(h => h.t >= tStart); if (i0 < 0) i0 = H.length;
  const data0 = H.slice(Math.max(0, i0 - 1));
  const ink = color('--muted'), grid = 'rgba(110,160,240,.12)';
  const hT = hover === null ? null : tStart + hover * win;
  let hi = data0.length - 1;
  if (hT !== null) { hi = data0.findIndex(h => h.t >= hT); if (hi < 0) hi = data0.length - 1; }
  for (const c of list) {
    let data = data0;
    const cv = $('cv-' + c.id); if (!cv) continue;
    const dpr = Math.min(2, devicePixelRatio || 1), W = cv.clientWidth, Hh = cv.clientHeight;
    if (!W) continue;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(Hh * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(Hh * dpr); }
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, Hh);
    const L = c.timeline ? 96 : 44, R = 27, T = 4, B = 18, pw = W - L - R, ph = Hh - T - B;
    const X = t => L + (t - tStart) / win * pw;
    g.font = '11px Manrope, sans-serif'; g.fillStyle = ink; g.strokeStyle = grid; g.lineWidth = 1;
    g.textAlign = 'center'; g.textBaseline = 'top';
    const ts = niceStep(win / Math.max(2, Math.min(6, Math.floor(pw / 70))));
    for (let t = Math.ceil(tStart / ts) * ts; t <= tEnd; t += ts) { g.fillText(fmtTime(t), X(t), Hh - B + 4); g.beginPath(); g.moveTo(X(t) + .5, T); g.lineTo(X(t) + .5, T + ph); g.stroke(); }
    if (c.timeline) {
      const rh = ph / ROWS.length;
      g.textAlign = 'right'; g.textBaseline = 'middle'; g.font = '10px Manrope, sans-serif';
      ROWS.forEach(([k, field, lab], r) => {
        const y = T + r * rh;
        g.fillStyle = ink; g.fillText(lab || k, L - 6, y + rh / 2);
        g.fillStyle = field === 'al' ? color('--warn') : 'rgba(251,146,60,.55)';
        let start = null;
        data.forEach((h, j) => {
          const on = (' ' + (h[field] || '') + ' ').includes(' ' + k + ' ');
          if (on && start === null) start = h.t;
          if ((!on || j === data.length - 1) && start !== null) { g.fillRect(X(start), y + 2, Math.max(2, X(h.t) - X(start)), rh - 4); start = null; }
        });
      });
      $('lg-' + c.id).innerHTML = '<span><i style="background:var(--warn)"></i>Active alarm</span><span><i style="background:rgba(251,146,60,.55)"></i>Injected perturbation</span>';
      continue;
    }
    // optional display moving average (labelled in the chart title), e.g. pulse-count quantization on ε_D
    if (c.avg) data = data0.map((h, j) => { const o = { ...h }; for (const [k] of c.s) { let a = 0, n = 0; for (let m = Math.max(0, j - c.avg + 1); m <= j; m++) { a += data0[m][k]; n++; } o[k] = a / n; } return o; });
    let lo = Infinity, hi2 = -Infinity;
    for (const h of data) for (const [k] of c.s) { const v = h[k]; if (v === undefined) continue; if (v < lo) lo = v; if (v > hi2) hi2 = v; }
    if (!Number.isFinite(lo)) { lo = 0; hi2 = 1; }
    if (c.zero || lo > 0) lo = Math.min(lo, 0);
    if (hi2 - lo < 1e-6) { hi2 += 0.5; lo -= 0.5; }
    hi2 += (hi2 - lo) * 0.08; if (lo < 0) lo -= (hi2 - lo) * 0.05;
    const Y = v => T + (1 - (v - lo) / (hi2 - lo)) * ph;
    const st = niceStep((hi2 - lo) / 4);
    g.textAlign = 'right'; g.textBaseline = 'middle';
    for (let v = Math.ceil(lo / st) * st; v <= hi2; v += st) { const y = Math.round(Y(v)) + .5; g.strokeStyle = grid; g.beginPath(); g.moveTo(L, y); g.lineTo(W - R, y); g.stroke(); g.fillStyle = ink; g.fillText(f(v, st >= 1 ? 0 : st >= .1 ? 1 : 2), L - 5, y); }
    g.save(); g.beginPath(); g.rect(L, T, pw, ph); g.clip();
    for (const [k, , col, dash] of c.s) {
      const cc = color(col);
      g.strokeStyle = cc; g.lineWidth = dash ? 1.5 : 1.8; g.setLineDash(dash ? [5, 4] : []);
      g.beginPath(); data.forEach((h, j) => { const x = X(h.t), y = Y(h[k] ?? 0); j ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke();
      if (!dash) { // soft glow under the main curve
        g.lineTo(X(data.at(-1)?.t ?? 0), T + ph); g.lineTo(X(data[0]?.t ?? 0), T + ph); g.closePath();
        const gr = g.createLinearGradient(0, T, 0, T + ph); gr.addColorStop(0, cc.replace('rgb', 'rgba').replace(')', ',.10)')); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr; g.fill();
      }
    }
    g.setLineDash([]);
    if (hT !== null && data[hi]) { g.strokeStyle = ink; g.beginPath(); g.moveTo(X(data[hi].t), T); g.lineTo(X(data[hi].t), T + ph); g.stroke(); }
    g.restore();
    const cur = data[hi];
    $('lg-' + c.id).innerHTML = (cur ? `<span>${fmtTime(cur.t)}</span>` : '') + c.s.map(([k, lab, col, dash]) => `<span><i style="background:var(${col})${dash ? ';opacity:.7' : ''}"></i>${esc(lab)}${cur ? ' <b>' + f(cur[k], Math.abs(cur[k]) >= 100 ? 1 : 3) + '</b>' : ''}</span>`).join('');
  }
}
