import { mount, preset, restore } from './layout.js';
// UI orchestrator: per-section layout, synchronized selection, real-time loop, Presentation Mode.
import { Plant } from './plant.js';
import { DT, SCENARIOS } from './sim.js';
import { PARAM_DEFS, defaultParams, defaultInputs } from './params.js';
import { ASSET, SITE } from './data/assets.js';
import { NODES, NODE, EDGES, signalsOf } from './data/graph.js';
import { EQUATIONS } from './data/equations.js';
import { store, select } from './store.js';
import { $, f, esc, fmtTime, tchip } from './ui/util.js';
import { renderInspector, updateInspectorLive, setInspectorTab } from './ui/inspector.js';
import { fullSVG, KG_LEGEND } from './ui/kg.js';
import { ForceGraph } from './ui/graphviz.js';
import { PID_SVG, PID_LEGEND, updatePID } from './ui/pid.js';
import { CHARTS, buildCharts, drawCharts } from './ui/trends.js';
import { renderEqs, updateEqLive, openEq, closeEq, renderChain, updateChain, renderReport, buildDrawer, syncDrawer, PERT } from './ui/panels.js';
import { insights, health, renderDiag } from './ui/diagnostics.js';
import { Demo, CHAPTERS, DEMO_LENGTH } from './demo.js';

// ------------------------------------------------------------------ simulation
const P = new Plant();
let running = true, speed = 1, win = 120, scene = null, kgFocus = 'WIQ-101';
// Remembered display preferences: graph view ('graph' | 'ego' | 'layers'), 3D labels ('off' | 'key' | 'all')
const pref = (k, d) => { try { return localStorage.getItem('twin.' + k) || d; } catch { return d; } };
const savePref = (k, v) => { try { localStorage.setItem('twin.' + k, v); } catch { } };
let kgView = pref('kgView', null), tagMode = pref('tags', 'key'), fg = null, fgKey = '';
let D = { list: [], I: {} }, HL = {};
function startFilled() {
  const u = P.cv1.u;
  if (u.running && u.profile !== 'empty') {
    P.cv1.preload(u.qSet);
    P.cv2.preload(u.qSet * u.vSet / P.cv2.u.vSet); P.chute = u.qSet * u.vSet;
  }
}
startFilled();

// ------------------------------------------------------------------ navigation and layout
const NAV = [
  ['engineering', 'Engineering Overview', 'M3 4h18v5H3zM3 11h12v9H3zM17 11h4v9h-4z'],
  ['overview', 'Operations', 'M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z'],
  ['twin', '3D Twin', 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12v9M12 12L4 7.5'],
  ['drawing', 'Engineering Drawing', 'M3 7h5v4H3zM16 13h5v4h-5zM8 9h4v6h4M10 4v5'],
  ['kg', 'Knowledge Graph', 'M6 6m-2.5 0a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M18 7m-2.5 0a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M12 18m-2.5 0a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M8 7.5l2.6 8.2M15.6 8.4l-2.4 7.3M8.5 6.2h7'],
  ['instr', 'Instrumentation', 'M12 14l4-5M3.5 18a9 9 0 1 1 17 0z'],
  ['trends', 'Trends', 'M3 20h18M4 16l5-6 4 3 7-8'],
  ['diag', 'Diagnostics', 'M3 12h4l2-6 4 12 2-6h6'],
  ['eq', 'Physics Model', 'M18 5H7l6 7-6 7h11'],
  ['reports', 'Reports', 'M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5'],
];
$('nav').innerHTML = NAV.map(([k, l, d]) => `<button data-nav="${k}" title="${esc(l)}"><svg viewBox="0 0 24 24"><path d="${d}"/></svg><span>${esc(l)}</span>${k === 'diag' ? '<b class="nb" id="navBadge"></b>' : ''}</button>`).join('') +
  '<div class="foot">All values are simulated. Tags and metadata are structured examples (CFIHOS / ISA 5.1 inspired), not plant data.</div>';

const PANELS = { stage: 'pStage', insp: 'pInsp', kg: 'pKG', pid: 'pPID', trends: 'pTrends', eq: 'pEq', instr: 'pInstr', diag: 'pDiag', report: 'pReport' };
const C3 = 'minmax(0,1fr) minmax(0,1fr) 390px';
const VH = 'var(--wsh)'; // workspace height (viewport minus header), set in CSS
const LAYOUT = {
  // four synchronized perspectives: graph (top), 3D (centre), schematic (bottom), model + trends (right)
  engineering: ['minmax(0,1fr) minmax(380px,31%)', '"kg eq" "stage eq" "stage trends" "pid trends"', `calc(${VH} * .23) calc(${VH} * .195) calc(${VH} * .195) calc(${VH} * .38 - 30px)`],
  overview: [C3, '"stage stage insp" "stage stage kg" "pid pid eq" "trends trends eq"', 'calc(33vh - 10px) calc(33vh - 10px) 420px 290px'],
  twin: ['minmax(0,1fr) 390px', '"stage insp" "stage kg"', 'calc(50vh - 46px) calc(50vh - 46px)'],
  drawing: ['minmax(0,1fr) minmax(0,1fr) 390px', '"pid pid insp" "stage kg insp"', 'calc(60vh - 40px) calc(34vh - 30px)'],
  kg: [C3, '"kg kg insp" "stage pid insp"', 'calc(62vh - 40px) calc(32vh - 30px)'],
  instr: [C3, '"instr instr insp" "stage kg insp"', 'auto calc(40vh - 30px)'],
  trends: [C3, '"trends trends insp" "stage kg insp"', 'calc(60vh - 40px) calc(32vh - 30px)'],
  diag: [C3, '"diag diag insp" "stage kg insp"', 'calc(60vh - 40px) calc(32vh - 30px)'],
  eq: [C3, '"eq eq insp" "stage kg insp"', 'calc(60vh - 40px) calc(32vh - 30px)'],
  reports: [C3, '"report report insp" "stage trends insp"', 'auto calc(40vh - 30px)'],
};
function layout(section) {
  const [cols, areas, rows] = LAYOUT[section];
  const ws = $('ws');
  ws.style.gridTemplateColumns = cols; ws.style.gridTemplateAreas = areas; ws.style.gridTemplateRows = rows;
  document.body.dataset.section = section;
  for (const [area, id] of Object.entries(PANELS)) {
    const on = new RegExp(`["\\s]${area}["\\s]`).test(areas);
    $(id).hidden = !on; $(id).style.gridArea = on ? area : '';
  }
  document.querySelectorAll('[data-nav]').forEach(b => b.classList.toggle('on', b.dataset.nav === section));
  renderAll();
  mount(section);
  scene?.resize();
}

// ------------------------------------------------------------------ panel skeletons
$('pKG').innerHTML = `<div class="ph"><h2>Knowledge<span class="h2l"> Graph</span> <span class="muted" id="kgSub"></span></h2><div class="tools"><div class="seg sm" role="group" aria-label="Graph view"><button data-kg="graph" title="Full graph, force-directed layout">Graph</button><button data-kg="ego" title="Direct neighbourhood of the selection">Neighbourhood</button><button data-kg="layers" title="One column per node family">Layers</button></div></div></div><div class="kg" id="kg"></div><div id="kgLeg">${KG_LEGEND}</div>`;
$('pPID').innerHTML = `<div class="ph"><h2>Engineering Schematic <span class="muted">· U-100 conveying line</span></h2><div class="tools"><button class="chipbtn" data-nav="drawing">Drawing view</button></div></div><div class="pid" id="pid">${PID_SVG}</div>${PID_LEGEND}`;
$('pTrends').innerHTML = `<div class="ph"><h2>Dynamic Trends <span class="muted" id="trSub"></span></h2><div class="tools"><div class="seg sm"><button data-win="60">1 min</button><button data-win="120" class="on">2 min</button><button data-win="300">5 min</button><button data-win="900">15 min</button></div></div></div><div class="pb" id="trends"></div>`;
$('pEq').innerHTML = `<div class="ph"><h2>Physics Model <span class="muted" id="eqSub"></span></h2><div class="tools"><button class="chipbtn" data-nav="eq">All equations</button></div></div><div class="pb" id="eqs"></div>`;
$('pInstr').innerHTML = `<div class="ph"><h2>Instrumentation <span class="muted">· CV-101 measurement chain</span></h2></div><div class="pb" id="chain"></div>`;
$('pDiag').innerHTML = `<div class="ph"><h2>Diagnostics &amp; maintenance</h2><div class="tools"><button class="chipbtn acc" id="btnSim2">Inject a fault</button></div></div><div class="pb" id="diag"></div>`;
$('pReport').innerHTML = `<div class="ph"><h2>Reports</h2></div><div class="pb" id="report"></div>`;
buildDrawer($('drawerBody'));

// ------------------------------------------------------------------ rendering
let chartList = [];
function renderTrends() {
  const sec = store.state.section, sel = store.state.sel;
  const full = sec === 'trends';
  const rel = CHARTS.filter(c => !c.timeline && c.tags.includes(sel));
  if (full) chartList = CHARTS;
  else if (sec === 'engineering') { const err = CHARTS.find(c => c.id === 'err'); const first = rel.find(c => c.id !== 'err') || CHARTS[0]; chartList = [first, err]; }
  else chartList = (rel.length ? rel : CHARTS).slice(0, 2);
  $('trSub').textContent = full || !rel.length ? '· system trends' : `· linked to ${sel || 'selection'}`;
  buildCharts($('trends'), chartList, sel, () => drawCharts(chartList, P.cv1.hist, P.t, win));
  drawCharts(chartList, P.cv1.hist, P.t, win);
}
// Default view until the user chooses: full graph in the graph section, neighbourhood elsewhere.
let kgOverride = null; // set by Presentation Mode, never saved
const curKgView = () => kgOverride || kgView || (store.state.section === 'kg' ? 'graph' : 'ego');
const kgActive = () => warnTags();
const nodeLive = id => {
  const s = P.cv1.s;
  if (ASSET[id]) return 'Live · ' + ASSET[id].live(P);
  const v = { 'v:FA': f(s.F1,1)+' N', 'v:FB': f(s.F2,1)+' N', 'v:F': `${f(s.Ftot, 0)} N`, 'v:mV': `${f(s.mv1, 3)} / ${f(s.mv2, 3)} mV`, 'v:f': `${f(s.freq, 0)} Hz`, 'v:V': `${f(s.V_measured, 3)} m/s`, 'c:Q': `${f(s.Q_calibrated, 2)} kg/m`, 'c:D': `${f(s.D_calculated, 1)} t/h`, 'c:M': `${f(s.M_totalized, 3)} t` }[id];
  if (v) return 'Live · ' + v;
  if (id.startsWith('a:')) return P.cv1.alarms[id.slice(2)] || (id === 'a:INTERLOCK' && P.interlock) ? 'State · ACTIVE' : 'State · inactive';
  if (id.startsWith('f:')) return P.activeFaults().includes(id.slice(2)) ? 'Simulated · INJECTED' : 'Simulated · not injected';
  return '';
};
function renderKG() {
  const v = curKgView(), active = kgActive(), short = kgFocus.replace(/^[a-z]:/, '');
  document.querySelectorAll('[data-kg]').forEach(b => b.classList.toggle('on', b.dataset.kg === v));
  $('kgLeg').hidden = v !== 'layers';
  if (v === 'layers') {
    fg?.destroy(); fg = null; fgKey = '';
    $('kg').innerHTML = fullSVG(kgFocus, active);
    $('kgSub').textContent = '· 5 node families';
    return;
  }
  $('kgSub').textContent = v === 'graph' ? '· '+NODES.length+' nodes' : `· neighbourhood of ${short}`;
  if (!fg) {
    $('kg').innerHTML = '';
    fg = new ForceGraph($('kg'), {
      onPick: id => { if (ASSET[id]) select(id); else { kgFocus = id; renderKG(); } },
      live: nodeLive,
    });
  }
  const key = v + '|' + (v === 'ego' || fg.hiddenTypes.has(NODE[kgFocus]?.type) ? kgFocus : '');
  if (key !== fgKey) { fgKey = key; fg.setData({ mode: v, focus: kgFocus, depth: 1 }); if (!fg.props.hidden && fg.propsId !== kgFocus) fg.showProps(kgFocus); }
  else if (fg.focus !== kgFocus) fg.setFocus(kgFocus);
  fg.setActive(active);
}
function renderAll() {
  const { sel, section } = store.state;
  if (document.activeElement?.id !== 'noteTxt') renderInspector($('pInsp'), P, sel, D, HL);
  renderKG();
  renderTrends();
  renderEqs($('eqs'), P, sel, section === 'eq', section === 'engineering');
  $('eqSub').textContent = section === 'eq' ? `· ${EQUATIONS.length} relations` : `· linked to ${sel || '—'}`;
  renderChain($('chain'), sel);
  if (section === 'diag') renderDiag($('diag'), P, D, HL, sel);
  if (section === 'reports') renderReport($('report'), P);
  updatePID($('pid'), P, sel, warnTags());
  renderSelCard();
}
const warnTags = () => new Set(Object.entries(HL).filter(([, v]) => v < 100).map(([t]) => t));

// Selection card over the 3D view (shown when the inspector is not on screen): technical metadata,
// associated signals and model dependencies of the selected asset.
function renderSelCard() {
  const el = $('selCard'), sel = store.state.sel, a = ASSET[sel];
  if (!a || !$('pInsp').hidden) { el.hidden = true; return; }
  const sig = signalsOf(sel).map(id => NODE[id]);
  const eqs = EQUATIONS.filter(e => e.tags.includes(sel)).slice(0, 3);
  const rels = EDGES.filter(e => e.from === sel || e.to === sel).length;
  el.innerHTML = `<div class="sc-h"><button class="ib sm" data-card title="Toggle details">↕</button><button class="ib sm" data-corner title="Dock to next corner">◩</button><b class="mono">${esc(a.tag)}</b><span class="badge ${HL[sel] < 100 ? 'st-warn' : 'st-ok'}">${esc(a.status(P))}</span></div>
    <div class="sc-n">${esc(a.name)}</div>
    <div class="sc-c">${esc(a.cls)} <span class="badge ex">EX</span> · ${rels} relationships</div>
    <div class="sc-l" id="selLive">${esc(a.live(P))}</div>
    ${sig.length ? `<div class="sc-k">Signals</div><div class="sc-t">${sig.map(n => `<span>${esc(n.label)} · ${esc(n.sub)}</span>`).join('')}</div>` : ''}
    ${eqs.length ? `<div class="sc-k">Model</div><div class="sc-t">${eqs.map(e => `<span class="eqd" data-eq="${e.id}">${esc(e.title)}</span>`).join('')}</div>` : ''}`;
  el.hidden = false;
}

store.on((s, prev) => {
  if (s.section !== prev.section) { try { history.replaceState(null, '', '#' + s.section); } catch { } layout(s.section); return; }
  if (s.sel !== prev.sel || (s.sel && s.sel !== kgFocus)) {
    if (s.sel) kgFocus = s.sel;
    scene?.select(s.sel);
    if (s.sel && !noFocus) scene?.focus(s.sel);
    renderAll();
    pulsePID(s.sel);
  }
});
let noFocus = false;
function pulsePID(tag) {
  const g = $('pid').querySelector(`g[data-tag="${CSS.escape(tag || '')}"]`); if (!g) return;
  g.classList.remove('pulse'); void g.getBBox?.(); g.classList.add('pulse');
}

// ------------------------------------------------------------------ interactions (delegation)
document.addEventListener('click', e => {
  if (e.target.id === 'eqModal') { closeEq(); return; }
  if (e.target.id === 'btnAlignLw') { P.cv1.setParams({ ctrlLw: +P.cv1.LwPhys().toFixed(3) }); renderEqs($('eqs'), P, store.state.sel, true); return; }
  if (e.target.id === 'btnCopyRep' || e.target.id === 'btnCopyCsv') {
    const txt = e.target.id === 'btnCopyRep' ? $('repTxt').textContent : P.cv1.csv();
    navigator.clipboard.writeText(txt).then(() => { $('repMsg').textContent = 'Copied to clipboard.'; }, () => { $('repMsg').textContent = 'Copy refused by the browser.'; });
    return;
  }
  const t = e.target.closest('[data-pick],[data-nav],[data-eq],[data-itab],[data-node],[data-kg],[data-tags],[data-win],[data-speed],[data-view],[data-close],[data-demo],g[data-tag]');
  if (!t) return;
  const d = t.dataset;
  if (d.pick) select(d.pick);
  else if (d.nav) store.set({ section: d.nav });
  else if (d.eq) openEq(d.eq, P);
  else if (d.itab) { setInspectorTab(d.itab); renderInspector($('pInsp'), P, store.state.sel, D, HL); }
  else if (d.node) { if (ASSET[d.node]) select(d.node); else { kgFocus = d.node; renderKG(); } }
  else if (d.kg) { kgOverride = null; kgView = d.kg; savePref('kgView', kgView); renderKG(); }
  else if (d.tags) setTagMode(d.tags);
  else if (d.win) { win = +d.win; document.querySelectorAll('[data-win]').forEach(b => b.classList.toggle('on', b === t)); drawCharts(chartList, P.cv1.hist, P.t, win); }
  else if (d.speed) setSpeed(+d.speed);
  else if (d.view) { scene?.view(d.view); document.querySelectorAll('[data-view]').forEach(b => b.classList.toggle('on', b === t)); }
  else if ('close' in d) closeEq();
  else if (d.demo) demoCmd(d.demo);
  else if (d.tag) select(d.tag);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { if ($('eqModal').hidden && $('drawer').hidden) restore(); closeEq(); $('drawer').hidden = true; }
  if (document.body.classList.contains('present') && e.target === document.body) {
    if (e.key === ' ') { e.preventDefault(); demoCmd(demo.state === 'running' ? 'pause' : 'start'); }
    if (e.key === 'r' || e.key === 'R') demoCmd('reset');
  }
});
document.addEventListener('input', e => {
  if (e.target.id === 'noteTxt') {
    try { const n = JSON.parse(localStorage.getItem('twin.notes') || '{}'); n[e.target.dataset.tag] = e.target.value; localStorage.setItem('twin.notes', JSON.stringify(n)); } catch { }
  }
});
function setRunning(on) {
  running = on;
  $('runIcon').setAttribute('d', running ? 'M7 5h3v14H7zM14 5h3v14h-3z' : 'M7 4l13 8-13 8z');
  $('btnRun').setAttribute('aria-label', running ? 'Pause' : 'Resume');
}
$('btnRun').addEventListener('click', () => setRunning(!running));
function setSpeed(v) { speed = v; document.querySelectorAll('[data-speed]').forEach(b => b.classList.toggle('on', +b.dataset.speed === v)); }
function setTagMode(m, save = true) {
  tagMode = m; if (save) savePref('tags', m);
  document.querySelectorAll('[data-tags]').forEach(b => b.classList.toggle('on', b.dataset.tags === m));
  scene?.setTagMode(m);
}
setTagMode(tagMode);
const toggleDrawer = () => { $('drawer').hidden = !$('drawer').hidden; syncDrawer(P); };
$('btnSim').addEventListener('click', toggleDrawer);
$('btnSim2').addEventListener('click', toggleDrawer);
$('drawerClose').addEventListener('click', () => { $('drawer').hidden = true; });

// controls drawer
const U = patch => { P.cv1.setInputs(patch); syncDrawer(P); };
$('btnCV1').addEventListener('click', () => { if (P.interlock && !P.cv1.u.running) { P.cv1.log('alarm', 'CV-101 start refused: CV-102 stopped'); return; } U({ running: !P.cv1.u.running }); });
$('btnCV2').addEventListener('click', () => { P.cv2.setInputs({ running: !P.cv2.u.running }); P.cv1.log('cmd', 'CV-102 ' + (P.cv2.u.running ? 'started' : 'stopped')); syncDrawer(P); });
$('vSet').addEventListener('input', e => U({ vSet: +e.target.value }));
$('qSet').addEventListener('input', e => U({ qSet: +e.target.value }));
$('v2Set').addEventListener('input', e => { P.cv2.setInputs({ vSet: +e.target.value }); syncDrawer(P); });
$('profile').addEventListener('change', e => U({ profile: e.target.value }));
$('btnZero').addEventListener('click', () => P.cv1.startZero());
$('btnTot').addEventListener('click', () => { P.cv1.resetTotal(); P.cv2.resetTotal(); });
$('scen').addEventListener('change', () => syncDrawer(P));
$('btnScen').addEventListener('click', () => {
  const sc = SCENARIOS[+$('scen').value];
  P.cv1.loadScenario(sc); P.cv2.reset(); P.cv2.setInputs({ running: true }); P.interlock = false; P.chute = 0;
  if (sc.preload === undefined) startFilled(); else P.cv2.preload(sc.preload * 2 / P.cv2.u.vSet);
  setRunning(true); syncDrawer(P); renderAll();
});
for (const p of PERT) $('pi-' + p.key).addEventListener('input', e => U({ [p.key]: p.bool ? e.target.checked : +e.target.value }));
$('btnClear').addEventListener('click', () => U({ vibAmp: 0, cellNoise: 0, zeroDrift: 0, cell1Gain: 0, cell2Gain: 0, buildup: 0, misalign: 0, slip: 0, missPulses: 0, cell2Fault: false, speedLoss: false }));
$('btnReset').addEventListener('click', () => { P.reset(); P.cv2.setInputs({ running: true }); startFilled(); syncDrawer(P); renderAll(); });
$('btnDefaults').addEventListener('click', () => { P.cv1.p = defaultParams(); P.reset(); startFilled(); scene?.build(P.cv1.p); scene?.select(store.state.sel); renderAll(); });

// assumptions table (Physics Model section)
const GEOM = ['convLength', 'beltWidth', 'idlerSpacing', 'bridgePos', 'feedPos', 'nWeighIdlers', 'wheelDiam'];
document.addEventListener('change', e => {
  const k = e.target.dataset?.param; if (!k) return;
  const def = PARAM_DEFS.find(p => p.key === k);
  let v = +e.target.value; if (!Number.isFinite(v)) v = def.value;
  v = Math.min(def.max, Math.max(def.min, v));
  const nx = { ...P.cv1.p, [k]: v };
  if (nx.bridgePos + nx.nWeighIdlers * nx.idlerSpacing + 3 > nx.convLength || nx.bridgePos - nx.nWeighIdlers * nx.idlerSpacing < nx.feedPos + 1) {
    $('paramMsg').textContent = 'Inconsistent geometry: the weighbridge must be downstream of the feed point and at least 3 m from the head.'; e.target.value = P.cv1.p[k]; return;
  }
  P.cv1.setParams({ [k]: v });
  if (k === 'convLength' || k === 'seed') startFilled();
  e.target.value = v; e.target.classList.toggle('chg', v !== def.value);
  $('paramMsg').textContent = `${def.label} = ${v} ${def.unit}`;
  if (GEOM.includes(k)) { scene?.build(P.cv1.p); scene?.select(store.state.sel); }
});

// ------------------------------------------------------------------ executive header
const HK = [
  ['V', 'Belt speed', 'm/s', 3, s => s.V_measured, 'V_measured', 'meas'],
  ['Q', 'Belt loading', 'kg/m', 2, s => s.Q_calibrated, 'Q_calibrated', ''],
  ['D', 'Mass flow', 't/h', 1, s => s.D_calculated, 'D_calculated', ''],
  ['M', 'Totalized', 't', 3, s => s.M_totalized, 'M_totalized', ''],
];
$('hkpis').innerHTML = HK.map(([id, k, u, , , , cls]) => `<div class="hk ${cls}" id="hk-${id}"><div class="k">${esc(k)}</div><div class="v"><span id="hkv-${id}">–</span><small>${u}</small></div><canvas id="hks-${id}"></canvas></div>`).join('') +
  `<div class="hk" id="hk-C"><div class="k">WIQ-101 state</div><div class="v" id="hkv-C" style="font-size:15px">–</div></div>`;
$('siteName').textContent = `${SITE.site} · ${SITE.unit} · ${SITE.area}`;
function spark(id, key, cls) {
  const cv = $('hks-' + id), W = cv.clientWidth, H = cv.clientHeight; if (!W) return;
  if (cv.width !== W * 2) { cv.width = W * 2; cv.height = H * 2; }
  const g = cv.getContext('2d'); g.setTransform(2, 0, 0, 2, 0, 0); g.clearRect(0, 0, W, H);
  const d = P.cv1.hist.slice(-300); if (d.length < 2) return;
  let lo = Infinity, hi = -Infinity; for (const h of d) { lo = Math.min(lo, h[key]); hi = Math.max(hi, h[key]); }
  if (hi - lo < Math.max(1e-6, Math.abs(hi) * 0.02)) { const m = (hi + lo) / 2, r = Math.max(0.5, Math.abs(m) * 0.02); hi = m + r; lo = m - r; }
  g.strokeStyle = cls === 'meas' ? '#50dfbf' : '#79b6ff'; g.lineWidth = 1.3; g.beginPath();
  d.forEach((h, i) => { const x = i / (d.length - 1) * W, y = H - 2 - (h[key] - lo) / (hi - lo) * (H - 4); i ? g.lineTo(x, y) : g.moveTo(x, y); });
  g.stroke();
}
function updateHeader() {
  const s = P.cv1.s, now = new Date();
  $('clkTime').textContent = now.toLocaleTimeString('en-GB');
  $('clkDate').textContent = now.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  $('simT').textContent = 't = ' + fmtTime(P.t);
  for (const [id, , , d, fn] of HK) $('hkv-' + id).textContent = f(fn(s), d);
  const alarms = Object.values(P.cv1.alarms).filter(a => a.level === 'alarm');
  $('hkv-C').textContent = s.zeroing ? 'Zeroing' : alarms.length ? `${alarms.length} alarm${alarms.length > 1 ? 's' : ''}` : 'Measuring';
  $('hk-C').classList.toggle('warn', alarms.length > 0);
  const run = s.V_real > 0.05;
  const sys = $('stSys'); sys.className = 'pill ' + (P.interlock ? 'warn' : run ? 'ok' : ''); sys.lastChild.textContent = P.interlock ? 'Interlocked' : run ? 'Line running' : 'Line stopped';
  const nb = D.list.filter(i => i.sev !== 'info').length; $('navBadge').textContent = nb || '';
  const live = $('selLive'); if (live && ASSET[store.state.sel]) live.textContent = ASSET[store.state.sel].live(P);
}

// ------------------------------------------------------------------ Presentation Mode
let spotSet = [];
const SPOT = { hdr: '.hdr', stage: '#pStage', kg: '#pKG', pid: '#pPID', eq: '#pEq', trends: '#pTrends' };
const demo = new Demo({
  layout: preset,
  select: (tag, focus = true) => { noFocus = !focus; select(tag); noFocus = false; },
  caption: (t, s) => { $('capT').textContent = t; $('capS').textContent = s; const c = $('demoCap'); c.classList.remove('show'); void c.offsetWidth; c.classList.add('show'); },
  spot: list => { spotSet = list; document.body.classList.toggle('spotlit', list.length > 0); for (const [k, sel] of Object.entries(SPOT)) document.querySelector(sel)?.classList.toggle('spot', list.includes(k)); },
  tags: m => setTagMode(m, false),
  kg: v => { kgOverride = v; renderKG(); },
  props: id => fg?.showProps(id),
  scene: () => scene,
  eq: id => openEq(id, P),
  closeEq,
  inputs: patch => P.cv1.setInputs(patch),
  resetPlant: () => {
    preset('Balanced'); if (fg) fg.props.hidden=true;
    closeEq(); $('drawer').hidden = true;
    P.cv1.p = defaultParams(); P.cv1.u = defaultInputs(); P.reset(); P.cv2.setInputs({ running: true, vSet: 2.5 }); startFilled();
    acc = 0; setSpeed(1); kgOverride = 'graph'; setTagMode('key', false);
    scene?.setAutoRotate(false); scene?.view('overview', true);
    $('demoCap').classList.remove('show');
    D = insights(P); HL = health(D.list);
    noFocus = true; select('WIQ-101'); noFocus = false; renderAll();
    demoUI.spot([]);
  },
  onDone: () => { updateDemoBar(); },
});
const demoUI = { spot: l => demo.api.spot(l) };
function enterPresent() {
  document.body.classList.add('present');
  if (store.state.section !== 'engineering') store.set({ section: 'engineering' });
  demo.reset(); setRunning(false); updateDemoBar();
  setTimeout(() => { layout('engineering'); }, 50);
}
function exitPresent() {
  closeEq();preset(null);if(fg)fg.props.hidden=true;
  demo.state = 'idle'; demo.api.spot([]); kgOverride = null; scene?.setAutoRotate(false);
  document.body.classList.remove('present'); $('demoCap').classList.remove('show');
  setTagMode(pref('tags', 'key'), false); setRunning(true); renderKG();
  setTimeout(() => layout(store.state.section), 50);
}
function demoCmd(c) {
  if (c === 'enter') enterPresent();
  else if (c === 'exit') exitPresent();
  else if (c === 'start') { if (demo.state === 'paused') demo.resume(); else demo.start(); setRunning(true); }
  else if (c === 'pause') { closeEq(); demo.pause(); setRunning(false); }
  else if (c === 'reset') { demo.reset(); setRunning(false); }
  updateDemoBar();
}
$('demoBar').innerHTML = `<button class="dbtn pri" data-demo="start" id="dmPlay">▶ Start demo</button><button class="dbtn" data-demo="reset" title="Reset (R)">↺ Reset</button>
  <div class="dprog"><div class="dchaps">${CHAPTERS.map(([t, l], i) => `<span style="left:${t / DEMO_LENGTH * 100}%;width:${((CHAPTERS[i + 1]?.[0] ?? DEMO_LENGTH) - t) / DEMO_LENGTH * 100}%" data-c="${i}">${esc(l)}</span>`).join('')}</div><div class="dtrack"><i id="dmFill"></i></div></div>
  <span class="dtime mono" id="dmTime">00:00 / 01:00</span><button class="dbtn" data-demo="exit" title="Exit Presentation Mode">✕ Exit</button>`;
function updateDemoBar() {
  const t = Math.min(DEMO_LENGTH, demo.t), pl = $('dmPlay');
  $('dmFill').style.width = (t / DEMO_LENGTH * 100) + '%';
  $('dmTime').textContent = `00:${String(Math.floor(t)).padStart(2, '0')} / 01:00`.replace('00:60', '01:00');
  pl.dataset.demo = demo.state === 'running' ? 'pause' : 'start';
  pl.textContent = demo.state === 'running' ? '❚❚ Pause' : demo.state === 'paused' ? '▶ Resume' : demo.state === 'done' ? '▶ Replay' : '▶ Start demo';
  const c = demo.chapter(); document.querySelectorAll('.dchaps span').forEach((s, i) => { s.classList.toggle('on', i === c && demo.t > 0); s.classList.toggle('past', i < c); });
}

// ------------------------------------------------------------------ real-time loop
let tPrev = performance.now(), acc = 0, t10 = 0, t4 = 0, t2 = 0, t1 = 1;
function frame(now) {
  const real = Math.min(0.1, (now - tPrev) / 1000); tPrev = now;
  if (running) {
    acc += real * speed; let n = 0;
    while (acc >= DT && n < 3000) { P.step(DT); demo.onStep(DT); acc -= DT; n++; if (demo.state === 'done') { setRunning(false); acc = 0; break; } }
  }
  scene?.update(P, real);
  t10 += real; t4 += real; t2 += real; t1 += real;
  if (t1 >= 1) {
    t1 = 0;
    D = insights(P); HL = health(D.list);
    if (!document.activeElement?.closest?.('#pInsp') && !$('pInsp').hidden) renderInspector($('pInsp'), P, store.state.sel, D, HL);
    renderKG(); fg?.updateLive();
    if (store.state.section === 'diag' && !document.activeElement?.closest?.('#pDiag')) renderDiag($('diag'), P, D, HL, store.state.sel);
    if (store.state.section === 'reports' && !document.activeElement?.closest?.('#pReport')) renderReport($('report'), P);
  }
  if (t10 >= 0.1) {
    t10 = 0; updateHeader(); updateInspectorLive(P, store.state.sel); updatePID($('pid'), P, store.state.sel, warnTags()); updateChain(P);
    if (!$('drawer').hidden && !document.activeElement?.closest?.('#drawer')) syncDrawer(P);
    if (document.body.classList.contains('present')) updateDemoBar();
  }
  if (t4 >= 0.25) { t4 = 0; drawCharts(chartList, P.cv1.hist, P.t, win); for (const [id, , , , , key, cls] of HK) spark(id, key, cls); }
  if (t2 >= 0.5) { t2 = 0; updateEqLive(P); }
  requestAnimationFrame(frame);
}

// ------------------------------------------------------------------ start-up

const card = $('selCard');
card.classList.add('mini');
card.onclick=e=>{
  if(e.target.closest('[data-card]')) card.classList.toggle('mini');
  if(e.target.closest('[data-corner]')) card.dataset.corner=String((Number(card.dataset.corner||0)+1)%4);
};
document.querySelector('.brand > div').append(document.querySelector('.pocbadge'));
$('pStage').querySelector('.tools').append(document.querySelector('.vp-ctl'));
document.body.append($('demoCap'));
$('pStage').append(document.querySelector('.legend3d'));
new ResizeObserver(()=>drawCharts(chartList,P.cv1.hist,P.t,win)).observe($('trends'));
const hdrRO = new ResizeObserver(() => document.body.style.setProperty('--hdrh', document.querySelector('.hdr').offsetHeight + 'px'));
hdrRO.observe(document.querySelector('.hdr'));
const start = location.hash.slice(1);
store.state.section = LAYOUT[start] ? start : 'engineering';
D = insights(P); HL = health(D.list);
layout(store.state.section);
requestAnimationFrame(frame);
window.addEventListener('hashchange', () => { const h = location.hash.slice(1); if (LAYOUT[h] && h !== store.state.section) store.set({ section: h }); });
window.addEventListener('load', () => renderEqs($('eqs'), P, store.state.sel, store.state.section === 'eq', store.state.section === 'engineering')); // KaTeX loads deferred
if (start === 'present') enterPresent();

import('./scene3d.js').then(({ Scene3D }) => {
  scene = new Scene3D($('viewport'), tag => select(tag));
  scene.build(P.cv1.p);
  scene.select(store.state.sel);
  scene.setTagMode(tagMode);
  $('loading3d').remove();
  window.__twin = { P, scene, store, demo };
}).catch(err => { $('loading3d').textContent = '3D view unavailable: ' + err.message; });
window.__twin = { P, store, demo };
document.getElementById('playFilm').onclick=()=>location.assign('?film');
document.addEventListener('guided',enterPresent);
