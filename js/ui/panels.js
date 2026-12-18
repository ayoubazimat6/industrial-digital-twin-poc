// Equations (cards + focus mode), error propagation, measurement chain, shift report, controls drawer.
import { EQUATIONS, KIND } from '../data/equations.js';
import { PARAM_DEFS, defaultParams, defaultInputs } from '../params.js';
import { SCENARIOS, PROFILES } from '../sim.js';
import { $, f, esc, fmtTime, tchip, katexHTML } from './util.js';

// ---------------------------------------------------------------- equations
// derived quantities shown in the focus-mode variable tables
const DERIVED = {
  epsQ: P => rel(P.cv1.s.Q_calibrated, P.cv1.s.Q_real), epsV: P => rel(P.cv1.s.V_used, P.cv1.s.V_real),
  dm0: P => P.cv1.zeroBias + (P.cv1.u.buildup || 0), gamma: P => P.cv1.u.cell1Gain / 100,
};
export const MODEL_LABEL = 'Illustrative Physics-Based Model — Not Site-Validated';
const kindBadge = e => `<span class="kb ${KIND[e.kind].cls}" title="${esc(KIND[e.kind].label)}">${esc(KIND[e.kind].short)}</span>`;
const pval = (P, k) => { const d = PARAM_DEFS.find(x => x.key === k); return d ? `${esc(d.label)} = <b class="mono">${f(P.cv1.p[k], d.step < 0.01 ? 3 : d.step < 1 ? 2 : 0)}</b> ${esc(d.unit)}` : esc(k); };

// compact: in the engineering overview only the most relevant equations are shown.
export function renderEqs(el, P, sel, all, compact = false) {
  const list = all ? EQUATIONS : EQUATIONS.filter(e => e.tags.includes(sel));
  let shown = list.length ? list : (sel ? [] : EQUATIONS.slice(0, 3));
  const preferred={'WE-101A':'cell','WE-101B':'cell','JB-101':'scale','SE-101':'speed','BS-101':'force','CV-101':'transport','CV-102':'transfer','WIQ-101':'flow'}[sel];
  if(!all&&preferred)shown.sort((a,b)=>Number(b.id===preferred)-Number(a.id===preferred));
  if (compact) shown = shown.slice(0, 1);
  el.innerHTML = `<div class="modelbanner"><b>${esc(MODEL_LABEL)}</b><span class="kleg">${Object.values(KIND).map(k => `<span class="kb ${k.cls}">${esc(k.short)}</span>`).join('')}</span></div>
  ${all ? '<p class="lead">Model foundations, linked to the assets and simulator variables. Click an equation to open it in focus mode with its variables, units, assumptions and live values.</p>' : ''}
  ${shown.length?"":'<p class="muted">No direct weighing equation for this asset.</p>'}<div class="eqs">${shown.map(e => `<button class="eq ${e.tags.includes(sel) ? 'rel' : ''}" data-eq="${e.id}"><h3>${esc(e.title)} ${kindBadge(e)}</h3><div class="tex">${katexHTML(e.tex, true)}</div><div class="lv" id="eqlv-${e.id}">${katexHTML(e.live(P), true)}</div></button>`).join('')}</div>
  ${all ? `<h3 class="h3s">Measurement error propagation</h3>${propagationHTML()}` + hypTable(P) : compact ? `<h3 class="h3s">Error propagation · live</h3>${propagationHTML()}` : ''}`;
  updatePropagation(P);
}
export function updateEqLive(P) {
  for (const e of EQUATIONS) document.querySelectorAll('#eqlv-' + e.id).forEach(el => { el.innerHTML = katexHTML(e.live(P), true); });
  const m = document.getElementById('eqFocusLive'); if (m) { const e = EQUATIONS.find(x => x.id === m.dataset.eq); m.innerHTML = katexHTML(e.live(P), true); }
  document.querySelectorAll('[data-eqv]').forEach(td => { const k = td.dataset.eqv, v = DERIVED[k] ? DERIVED[k](P) : P.cv1.s[k]; td.textContent = f(v, Math.abs(v) >= 100 ? 1 : 3); });
  updatePropagation(P);
}
// Cinematic focus mode: the card scales in over a blurred backdrop.
export function openEq(id, P) {
  const e = EQUATIONS.find(x => x.id === id); if (!e) return;
  $('eqModalCard').innerHTML = `<button class="ib x" data-close aria-label="Close">×</button>
    <div class="fhead">${kindBadge(e)}<span class="mlabel">${esc(MODEL_LABEL)}</span></div>
    <h2>${esc(e.title)}</h2>
    <div class="big">${katexHTML(e.tex, true)}</div>
    <div class="big lv" id="eqFocusLive" data-eq="${e.id}">${katexHTML(e.live(P), true)}</div>
    <table><thead><tr><th>Symbol</th><th>Quantity</th><th>Unit</th><th style="text-align:right">Simulated value</th></tr></thead><tbody>
    ${e.vars.map(([sym, name, unit, key]) => `<tr><td>${katexHTML(sym)}</td><td>${esc(name)}</td><td class="mono">${esc(unit)}</td><td class="n" ${key ? `data-eqv="${key}"` : ''}>${key ? '' : '—'}</td></tr>`).join('')}</tbody></table>
    ${e.id === 'propagation' || e.id === 'flow' ? `<h4 class="fsub">Error propagation, live</h4>${propagationHTML()}` : ''}
    <div class="cols"><div class="box"><h4>Assumptions</h4>${esc(e.assume)}${e.params.length ? `<ul class="aparams">${e.params.map(k => `<li>${pval(P, k)} <span class="badge ex">H</span></li>`).join('')}</ul>` : ''}</div><div class="box"><h4>Engineering meaning</h4>${esc(e.meaning)}</div><div class="box"><h4>Related assets</h4>${e.tags.map(t => tchip(t)).join('')}</div></div>`;
  const m = $('eqModal'); m.hidden = false; m.classList.remove('in'); void m.offsetWidth; m.classList.add('in');
  updateEqLive(P);
}
export function closeEq() { const m = $('eqModal'); if (m.hidden) return; m.classList.remove('in'); setTimeout(() => { if (!m.classList.contains('in')) m.hidden = true; }, 280); }

// ---------------------------------------------------------------- error propagation
// Load cells (zero offset, εQ) and speed sensor (εV) → mass flow rate (εD) → totalized mass (εM).
const pnode = (tag, t, k, id) => `<div class="pn" data-pick="${tag}" data-p="${id}"><span class="pt">${esc(t)}</span><span class="pk">${k}</span><b class="mono pvv">—</b></div>`;
export function propagationHTML() {
  return `<div class="prop">
    <div class="pcol">${pnode('WE-101A', 'Load cells', 'zero offset Δm<sub>0</sub>', 'pz')}${pnode('SE-101', 'Speed sensor', 'speed error ε<sub>V</sub>', 'pv')}</div>
    <div class="parr">›</div><div class="pcol">${pnode('BS-101', 'Belt loading Q', 'ε<sub>Q</sub>', 'pq')}</div>
    <div class="parr">›</div><div class="pcol">${pnode('WIQ-101', 'Flow rate D', 'ε<sub>D</sub> ≈ ε<sub>Q</sub> + ε<sub>V</sub>', 'pd')}</div>
    <div class="parr">›</div><div class="pcol">${pnode('WIQ-101', 'Total mass M', 'ε<sub>M</sub> accumulated', 'pm')}</div></div>`;
}
const rel = (a, b) => (Math.abs(b) > 1e-6 ? (a - b) / b * 100 : 0);
export function updatePropagation(P) {
  const nodes = document.querySelectorAll('.prop [data-p]'); if (!nodes.length) return;
  const s = P.cv1.s, eQ = rel(s.Q_calibrated, s.Q_real), eV = rel(s.V_used, s.V_real), dm = P.cv1.zeroBias + (P.cv1.u.buildup || 0);
  const vals = { pz: [`${f(dm, 2)} kg`, Math.abs(dm) > 0.2], pv: [`${f(eV, 2)} %`, Math.abs(eV) > 0.5], pq: [`${f(eQ, 2)} %`, Math.abs(eQ) > 0.5], pd: [`${f(s.errDrel, 2)} %`, Math.abs(s.errDrel) > 0.5], pm: [`${f(s.errMrel, 2)} %`, Math.abs(s.errMrel) > 0.5] };
  nodes.forEach(n => { const [v, w] = vals[n.dataset.p]; n.querySelector('.pvv').textContent = v; n.classList.toggle('warn', w); });
}

function hypTable(P) {
  const d = defaultParams(); let g = '', rows = '';
  for (const p of PARAM_DEFS) {
    if (p.group !== g) { g = p.group; rows += `<tr class="g"><td colspan="4">${esc(g)}</td></tr>`; }
    const v = P.cv1.p[p.key];
    rows += `<tr><td>${esc(p.label)}</td><td><input type="number" data-param="${p.key}" min="${p.min}" max="${p.max}" step="${p.step}" value="${v}" class="${v !== d[p.key] ? 'chg' : ''}" aria-label="${esc(p.label)}"></td><td class="mono">${esc(p.unit)}</td><td class="nt">${esc(p.note)}</td></tr>`;
  }
  return `<h3 class="h3s">Assumed model parameters (CV-101) <span class="badge ex">H = assumption</span></h3>
    <p class="lead">No real plant characteristic is confirmed: every value below is an editable assumption, to be replaced after a field survey. <button class="chipbtn" id="btnAlignLw">Align controller Lw with geometry</button> <span class="muted small" id="paramMsg"></span></p>
    <div class="scroll"><table class="hyp"><thead><tr><th>Parameter</th><th>Value</th><th>Unit</th><th>Note</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

// ---------------------------------------------------------------- measurement chain
const CHAIN = [
  ['phys', 'Material on weighbridge', 'BS-101', 'Q = Fm / (g·Lw)', s => `${f(s.Q_real, 2)} kg/m`],
  ['phys', 'Weighbridge forces', 'BS-101', 'tare + buildup + material + vibration', s => `${f(s.Ftot / 1000, 3)} kN`],
  ['phys', 'Left / right split', 'BS-101', 'depends on lateral belt offset', s => `${f(s.F1, 0)} / ${f(s.F2, 0)} N`],
  ['inst', 'Left load cell', 'WE-101A', 'u = m / C × S × Uexc', s => `${f(s.mv1, 3)} mV`],
  ['inst', 'Right load cell', 'WE-101B', 'u = m / C × S × Uexc', s => `${f(s.mv2, 3)} mV`],
  ['inst', 'Wheel + pulses', 'SE-101', 'f = V / (π·d) × N', s => `${f(s.freq, 0)} Hz`],
  ['ctrl', 'Scaling', 'JB-101', 'm gross = Σ u / FS × C', s => `${f(s.gross, 2)} kg`],
  ['ctrl', 'Zero compensation', 'WIQ-101', 'm net = m gross − m0', s => `${f(s.gross - s.zeroCal, 2)} kg`],
  ['ctrl', 'Raw loading', 'WIQ-101', 'Q_raw = m net / Lw', s => `${f(s.Q_raw, 2)} kg/m`],
  ['ctrl', 'Filter + span', 'WIQ-101', 'first order τ, × k_span', s => `${f(s.Q_calibrated, 2)} kg/m`],
  ['ctrl', 'Measured speed', 'WIQ-101', 'V = n / Tg × π·d / N', s => `${f(s.V_measured, 3)} m/s`],
  ['ctrl', 'Mass flow rate', 'WIQ-101', 'D = 3.6 × Q × V', s => `${f(s.D_calculated, 1)} t/h`],
  ['ctrl', 'Totalizer', 'WIQ-101', 'M += D / 3600 × Δt', s => `${f(s.M_totalized, 3)} t`],
];
export function renderChain(el, sel) {
  el.innerHTML = `<p class="lead">Measurement path on CV-101, from the material to the totalizer.</p>
  <div class="semleg"><span style="--c:var(--phys)">Physical quantity (model)</span><span style="--c:var(--meas)">Measured signal</span><span style="--c:var(--calc)">Value calculated by the controller</span></div>
  <div class="chain">${CHAIN.map((c, i) => `<div class="st g-${c[0]}"><h4><span>${i + 1}. ${esc(c[1])}</span>${tchip(c[2], c[2] === sel)}</h4><div class="eqt">${esc(c[3])}</div><div class="val" id="ch-${i}"></div></div>`).join('')}</div>
  <p class="muted small" style="margin-top:10px">External functional model of the controller: it reproduces documented functions, not the manufacturer firmware's internal algorithms.</p>`;
}
export function updateChain(P) { CHAIN.forEach((c, i) => { const e = document.getElementById('ch-' + i); if (e) e.textContent = c[4](P.cv1.s); }); }

// ---------------------------------------------------------------- report
export function reportData(P) {
  const s = P.cv1.s, H = P.cv1.hist, dur = s.t;
  const flows = H.map(h => h.D_calculated);
  const avg = s.M_totalized / Math.max(1e-6, dur / 3600);
  const alarmTime = H.filter(h => h.al).length * 0.2;
  const nAl = P.cv1.events.filter(e => e.msg.startsWith('RAISED')).length;
  return { dur, M: s.M_totalized, Mth: s.M_theo, dev: s.errMrel, avg, max: flows.length ? Math.max(...flows) : 0, alarmTime, nAl, M2: P.cv2.s.M_delivered };
}
export function renderReport(el, P) {
  const r = reportData(P);
  const txt = `SIMULATION REPORT · Belt Weigher Digital Twin PoC (simulated data)
Simulated duration    : ${fmtTime(r.dur)}
Totalized mass        : ${f(r.M, 3)} t  (WIQ-101)
True mass (simulated) : ${f(r.Mth, 3)} t
Totalization error    : ${f(r.dev, 2)} %
Average flow rate     : ${f(r.avg, 1)} t/h
Max calculated flow   : ${f(r.max, 1)} t/h
Alarms raised         : ${r.nAl}
Time in alarm         : ${fmtTime(r.alarmTime)}
Mass conveyed CV-102  : ${f(r.M2, 3)} t
Simulation seed       : ${P.cv1.p.seed}
${MODEL_LABEL}`;
  el.innerHTML = `<p class="lead">Summary since the last reset. Exports are copied to the clipboard.</p>
  <div class="rep">
    <div><b>${f(r.M, 3)} t</b><span>Totalized WIQ-101</span></div><div><b>${f(r.dev, 2)} %</b><span>Error vs true mass</span></div>
    <div><b>${f(r.avg, 1)} t/h</b><span>Average flow</span></div><div><b>${r.nAl}</b><span>Alarms raised</span></div>
    <div><b>${fmtTime(r.alarmTime)}</b><span>Time in alarm</span></div><div><b>${f(r.M2, 3)} t</b><span>Conveyed by CV-102</span></div>
  </div>
  <div class="row2" style="max-width:520px"><button class="btn" id="btnCopyRep">Copy report</button><button class="btn" id="btnCopyCsv">Copy data (CSV)</button></div>
  <p class="muted small" id="repMsg"></p>
  <pre class="reptxt" id="repTxt">${esc(txt)}</pre>`;
  return txt;
}

// ---------------------------------------------------------------- controls drawer
export const PERT = [
  { key: 'vibAmp', label: 'Vibration on BS-101', min: 0, max: 400, step: 5, unit: 'N', d: 0 },
  { key: 'cellNoise', label: 'Load cell electrical noise', min: 0, max: 0.5, step: 0.01, unit: '% FS', d: 2 },
  { key: 'zeroDrift', label: 'WE-101A zero drift', min: -2, max: 2, step: 0.05, unit: 'kg/min', d: 2 },
  { key: 'cell1Gain', label: 'WE-101A gain error', min: -10, max: 10, step: 0.1, unit: '%', d: 1 },
  { key: 'cell2Gain', label: 'WE-101B gain error', min: -10, max: 10, step: 0.1, unit: '%', d: 1 },
  { key: 'buildup', label: 'BS-101 material buildup', min: 0, max: 40, step: 0.5, unit: 'kg', d: 1 },
  { key: 'misalign', label: 'CV-101 belt misalignment', min: -0.2, max: 0.2, step: 0.01, unit: 'm', d: 2 },
  { key: 'slip', label: 'SE-101 wheel slip', min: 0, max: 10, step: 0.1, unit: '%', d: 1 },
  { key: 'missPulses', label: 'SE-101 missed pulses', min: 0, max: 50, step: 1, unit: '%', d: 0 },
  { key: 'cell2Fault', label: 'WE-101B failure', bool: true },
  { key: 'speedLoss', label: 'SE-101 signal loss', bool: true },
];
export function buildDrawer(el) {
  el.innerHTML = `<h3>Operation</h3>
    <div class="row2"><button class="btn" id="btnCV1"></button><button class="btn" id="btnCV2"></button></div>
    <div class="sl"><label for="vSet">CV-101 speed setpoint</label><input type="range" id="vSet" min="0" max="3.5" step="0.05"><output id="vSetO"></output></div>
    <div class="sl"><label for="qSet">HO-101 feed loading</label><input type="range" id="qSet" min="0" max="60" step="0.5"><output id="qSetO"></output></div>
    <div class="sl"><label for="v2Set">CV-102 speed setpoint</label><input type="range" id="v2Set" min="0.5" max="3.5" step="0.05"><output id="v2SetO"></output></div>
    <select id="profile" aria-label="Loading profile">${Object.entries(PROFILES).filter(([k]) => k !== 'external').map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select>
    <div class="row2"><button class="btn" id="btnZero">Zero WIQ-101</button><button class="btn" id="btnTot">Reset totalizers</button></div>
    <h3>Scenarios SIM-01 … SIM-12</h3>
    <div class="row2" style="grid-template-columns:1fr auto"><select id="scen">${SCENARIOS.map((s, i) => `<option value="${i}">${s.id} · ${esc(s.name)}</option>`).join('')}</select><button class="btn" id="btnScen">Run</button></div>
    <p class="muted small" id="scenDesc"></p>
    <h3 style="display:flex;justify-content:space-between;align-items:center">Perturbations and faults <button class="chipbtn" id="btnClear">Clear all</button></h3>
    ${PERT.map(p => p.bool ? `<label class="ck" id="pw-${p.key}"><input type="checkbox" id="pi-${p.key}"> ${esc(p.label)}</label>`
    : `<div class="sl" id="pw-${p.key}"><label for="pi-${p.key}">${esc(p.label)}</label><input type="range" id="pi-${p.key}" min="${p.min}" max="${p.max}" step="${p.step}"><output id="po-${p.key}"></output></div>`).join('')}
    <h3>Simulation</h3>
    <div class="row2"><button class="btn" id="btnReset">Reset</button><button class="btn" id="btnDefaults">Default parameters</button></div>`;
}
export function syncDrawer(P) {
  const u = P.cv1.u, d = defaultInputs();
  const b1 = $('btnCV1'); if (!b1) return;
  b1.className = 'btn ' + (u.running ? 'run' : 'stop'); b1.textContent = 'CV-101 ' + (u.running ? 'running' : 'stopped');
  const b2 = $('btnCV2'); b2.className = 'btn ' + (P.cv2.u.running ? 'run' : 'stop'); b2.textContent = 'CV-102 ' + (P.cv2.u.running ? 'running' : 'stopped')
;
  $('vSet').value = u.vSet; $('vSetO').textContent = f(u.vSet, 2) + ' m/s';
  $('qSet').value = u.qSet; $('qSetO').textContent = f(u.qSet, 1) + ' kg/m';
  $('v2Set').value = P.cv2.u.vSet; $('v2SetO').textContent = f(P.cv2.u.vSet, 2) + ' m/s';
  $('profile').value = u.profile;
  for (const p of PERT) {
    const el = $('pi-' + p.key), act = u[p.key] !== d[p.key];
    if (p.bool) el.checked = !!u[p.key]; else { el.value = u[p.key]; $('po-' + p.key).textContent = f(u[p.key], p.d) + ' ' + p.unit; }
    $('pw-' + p.key).classList.toggle('act', act);
  }
  const sc = SCENARIOS[+$('scen').value]; $('scenDesc').textContent = sc ? `${sc.goal}${sc.desc ? '. ' + sc.desc : ''}` : '';
}
