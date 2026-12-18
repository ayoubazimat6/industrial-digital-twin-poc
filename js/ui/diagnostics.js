// Rules use simulated measurements and a simulated drive reference.
const labels={'f:drift':'Zero drift','f:buildup':'Buildup','f:slip':'Wheel slip','f:pulses':'Missing pulses','f:noise':'Electrical noise','f:vib':'Vibration','m:cell':'Check load cell signals','m:wheel':'Check speed wheel','m:zero':'Check zero on an empty belt','m:clean':'Check for deposits'};
import { ASSETS } from '../data/assets.js';
import { $, f, esc, fmtTime, tchip } from './util.js';

const win = (H, sec) => { const t1 = H.at(-1)?.t ?? 0; return H.filter(h => h.t >= t1 - sec); };
function slope(xs, ys) {
  const n = xs.length; if (n < 10) return 0;
  const mx = xs.reduce((a, b) => a + b) / n, my = ys.reduce((a, b) => a + b) / n;
  let num = 0, den = 0; for (let i = 0; i < n; i++) { num += (xs[i] - mx) * (ys[i] - my); den += (xs[i] - mx) ** 2; }
  return den ? num / den : 0;
}

// health indicators computed from the history
export function indicators(P) {
  const sim = P.cv1, s = sim.s, p = sim.p, H = sim.hist;
  const cap = p.cellCap, fs = s.fs, half = s.zeroCal / 2;
  const net = h => [h.mv1 / fs * cap - half, h.mv2 / fs * cap - half];
  const w60 = win(H, 60), w10 = win(H, 10), w5 = win(H, 5);
  const diff = w60.map(h => { const [a, b] = net(h); return a - b; });
  const driftRate = slope(w60.map(h => h.t), diff) * 60;                       // kg/min
  const [a, b] = net({ mv1: s.mv1, mv2: s.mv2 });
  const imb = a + b > 10 ? (a - b) / (a + b) * 100 : 0;                          // %
  let noise = 0;
  if (w10.length > 5) {
    const d = w10.slice(1).map((h, i) => h.Q_raw - w10[i].Q_raw);
    const sd = Math.sqrt(d.reduce((x, y) => x + y * y, 0) / d.length) / Math.SQRT2;
    const m = w10.reduce((x, h) => x + Math.abs(h.Q_raw), 0) / w10.length;
    noise = m > 1 ? sd / m * 100 : 0;
  }
  const vm = w5.reduce((x, h) => x + h.V_measured, 0) / Math.max(1, w5.length);
  const vd = w5.reduce((x, h) => x + h.V_real, 0) / Math.max(1, w5.length);     // drive speed (assumed available)
  const speedDev = vd > 0.2 ? (vm - vd) / vd * 100 : 0;
  const loadKg = Math.max(1, s.Q_calibrated * p.ctrlLw);
  const errRate = driftRate / loadKg * 100;                                     // flow error % added per minute
  return { driftRate, imb, noise, speedDev, errRate, enough: w60.length > 100 };
}

const ins = (o) => {
  return {...o,causes:(o.faults||[]).map(id=>labels[id]),actions:(o.actions||[]).map(id=>labels[id])};
};

export function insights(P) {
  const sim = P.cv1, s = sim.s, A = sim.alarms, I = indicators(P), out = [];
  if (A.SPEED_LOSS) out.push(ins({ id: 'spd', sev: 'crit', alarm: 'SPEED_LOSS', title: 'SE-101 speed signal lost', tags: ['SE-101', 'WIQ-101'], ev: `f = ${f(s.freq, 0)} Hz while M-101 runs at ${f(s.V_real, 2)} m/s. Calculated flow: ${f(s.D_calculated, 1)} t/h${P.cv1.p.ctrlFallback ? ' (fallback speed active)' : ': totalization is interrupted'}.` }));
  else if (Math.abs(I.speedDev) > 1.5) out.push(ins({ id: 'spdc', sev: 'warn', title: 'SE-101 / M-101 speed mismatch', tags: ['SE-101', 'M-101'], ev: `Mean 5 s deviation between measured speed and drive speed: ${f(I.speedDev, 2)} %.`, faults: ['f:slip', 'f:pulses'], actions: ['m:wheel'] }));
  if (A.LC_DEAD) out.push(ins({ id: 'dead', sev: 'crit', alarm: 'LC_DEAD', title: 'Load cell signal at zero', tags: ['WE-101B', 'JB-101', 'WIQ-101'], ev: `u_A = ${f(s.mv1, 3)} mV, u_B = ${f(s.mv2, 3)} mV. Calculated loading drops to ${f(s.Q_calibrated, 2)} kg/m.` }));
  if (A.LC_RANGE) out.push(ins({ id: 'rng', sev: 'crit', alarm: 'LC_RANGE', title: 'Load cell out of range', tags: ['WE-101A', 'WE-101B'], ev: `Signal beyond full scale (${f(s.fs, 0)} mV).`, faults: ['f:drift', 'f:buildup'], actions: ['m:cell', 'm:zero'] }));
  if (!A.LC_DEAD && Math.abs(I.imb) > 3) out.push(ins({ id: 'imb', sev: Math.abs(I.imb) > 15 ? 'crit' : 'warn', alarm: 'LC_IMBALANCE', title: 'WE-101A / WE-101B imbalance', tags: ['WE-101A', 'WE-101B', 'BS-101'], ev: `Net left/right split: ${f(I.imb, 1)} % (commissioning reference assumed 0 %).` }));
  if (I.enough && Math.abs(I.driftRate) > 0.15) out.push(ins({ id: 'drift', sev: 'warn', title: 'Suspected zero drift', tags: ['WE-101A', 'WIQ-101'], ev: `The cell difference changes by ${f(I.driftRate, 2)} kg/min over the available history (up to 60 s). Check for asymmetric loading or zero shift.`, faults: ['f:drift'], actions: ['m:cell', 'm:zero'] }));
  if (A.ZERO_DEV) out.push(ins({ id: 'zero', sev: 'warn', alarm: 'ZERO_DEV', title: 'Empty-belt zero deviation', tags: ['BS-101', 'WIQ-101'], ev: `Empty belt but Q = ${f(s.Q_calibrated, 2)} kg/m. A zero calibration is recommended.` }));
  if (I.noise > 2) out.push(ins({ id: 'noise', sev: 'warn', title: 'Noisy load signal', tags: ['BS-101', 'WE-101A', 'WE-101B'], ev: `High-frequency noise ≈ ${f(I.noise, 1)} % of load. The τ = ${f(P.cv1.p.ctrlTau, 1)} s filter attenuates it at the cost of a delay.`, faults: ['f:vib', 'f:noise'], actions: ['m:cell'] }));
  if (A.FLOW_HIGH) out.push(ins({ id: 'high', sev: 'warn', alarm: 'FLOW_HIGH', title: 'Flow above high threshold', tags: ['WIQ-101', 'HO-101'], ev: `D = ${f(s.D_calculated, 1)} t/h > ${f(P.cv1.p.ctrlDmax, 0)} t/h.`, faults: [], actions: [] }));
  if (P.interlock) out.push(ins({ id: 'lock', sev: 'info', title: 'Sequence interlock active', tags: ['MCC-100', 'CV-102', 'CV-101'], ev: 'CV-102 is stopped: CV-101 is not permitted to start (assumed sequence logic).', faults: [], actions: [] }));
  if (s.zeroing) out.push(ins({ id: 'zeroing', sev: 'info', title: 'Zero calibration in progress', tags: ['WIQ-101'], ev: 'Averaging the load over one belt revolution. The belt must be empty.', faults: [], actions: [] }));
  return { list: out, I };
}

export function health(list) {
  const h = {};
  for (const a of ASSETS) h[a.tag] = 100;
  for (const i of list) for (const t of i.tags) if (t in h) h[t] = Math.max(0, h[t] - (i.sev === 'crit' ? 45 : i.sev === 'warn' ? 18 : 0));
  return h;
}

const SEV = { crit: 'Critical', warn: 'Warning', info: 'Info' };
export const insightHTML = i => `<div class="ins ${i.sev}"><h4><span>${esc(i.title)}</span><span class="badge">${SEV[i.sev]}</span></h4>
  <div class="ev">${esc(i.ev)}</div>
  <div>${i.tags.map(t => tchip(t)).join('')}</div>
  ${i.causes.length || i.actions.length ? `<dl class="rc">${i.causes.length ? `<dt>Possible causes</dt><dd>${i.causes.map(esc).join(' · ')}</dd>` : ''}${i.actions.length ? `<dt>Actions</dt><dd>${i.actions.map(esc).join(' · ')}</dd>` : ''}</dl>` : ''}
  <div class="conf">Illustrative rule · possible causes require verification</div></div>`;

export function renderDiag(el, P, D, H, sel) {
  const { list, I } = D;
  const notes = (() => { try { return JSON.parse(localStorage.getItem('twin.notes') || '{}'); } catch { return {}; } })();
  const nList = Object.entries(notes).filter(([, v]) => v.trim());
  el.innerHTML = `<div class="diag"><div>
    <h3>Active diagnostics (${list.length})</h3>
    ${list.length ? list.map(insightHTML).join('') : '<div class="okmsg">No anomaly detected by the rules. Inject a perturbation from Controls to watch the detection.</div>'}
    <h3 style="margin-top:14px">Event log</h3>
    <div class="log">${P.cv1.events.slice(0, 80).map(e => `<div class="${e.level}"><span>${fmtTime(e.t)}</span><span>${esc(e.msg)}</span></div>`).join('')}</div>
  </div><div>
    <h3>Trend indicators</h3>
    <div class="ind">
      <div><b>${f(I.driftRate, 2)}</b><span>Cell difference slope (kg/min)</span></div>
      <div><b>${f(I.imb, 1)} %</b><span>Cell imbalance</span></div>
      <div><b>${f(I.noise, 1)} %</b><span>Load noise</span></div>
      <div><b>${f(I.speedDev, 2)} %</b><span>Speed consistency</span></div>
    </div>
    <h3>Rule-based status index (illustrative)</h3>
    ${Object.entries(H).sort((a, b) => a[1] - b[1]).map(([t, v]) => `<button class="hbar ${v < 80 ? 'w' : ''}" data-pick="${t}"><span class="t">${t}</span><span class="b"><i style="width:${v}%"></i></span><span class="s">${v}</span></button>`).join('')}
    <h3 style="margin-top:14px">Maintenance notes</h3>
    ${nList.length ? nList.map(([t, v]) => `<div class="rel">${tchip(t)}<span>${esc(v)}</span></div>`).join('') : '<p class="muted small">No notes. Add one from an asset datasheet.</p>'}
    <p class="note-pm">Drive comparison uses simulated belt speed as a reference. Rule thresholds are illustrative.</p>
  </div></div>`;
}
