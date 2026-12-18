// Illustrative engineering schematic (ISA 5.1-style symbols, CFIHOS-inspired example metadata).
// Drafted as an engineering document: border with grid zones, title block, notes and legend.
// It is NOT an as-built P&ID. Every symbol carries data-tag: click → shared selection with 3D and graph.
import { f } from './util.js';

export const DRAWING_LABEL = 'Illustrative Engineering Schematic — Not an As-Built Drawing';

// ISA bubble: field-mounted (no line) or panel-mounted (horizontal line)
const bub = (tag, x, y, l1, l2, panel = false) => `<g data-tag="${tag}" class="ins"><circle class="hl" cx="${x}" cy="${y}" r="30"/><circle class="bub" cx="${x}" cy="${y}" r="21"/>${panel ? `<line class="bubl" x1="${x - 21}" y1="${y}" x2="${x + 21}" y2="${y}"/>` : ''}<text x="${x}" y="${y - (panel ? 5 : 2)}">${l1}</text><text x="${x}" y="${y + (panel ? 14 : 12)}">${l2}</text></g>`;
// equipment tag label: tag + service description
const eqLabel = (x, y, tag, name, anchor = 'middle') => `<text class="etag" x="${x}" y="${y}" style="text-anchor:${anchor}">${tag}</text><text class="ename" x="${x}" y="${y + 14}" style="text-anchor:${anchor}">${name}</text>`;
// live data box
const val = (id, x, y, anchor = 'start') => `<text class="val" id="${id}" x="${x}" y="${y}" style="text-anchor:${anchor}"></text>`;

const W = 1840, H = 560;
const zones = () => {
  let s = '';
  for (let i = 0; i < 8; i++) { const x = 20 + (i + 0.5) * (W - 40) / 8; s += `<text class="zone" x="${x}" y="15">${i + 1}</text><text class="zone" x="${x}" y="${H - 6}">${i + 1}</text>`; if (i) s += `<path class="zt" d="M${20 + i * (W - 40) / 8},20v6M${20 + i * (W - 40) / 8},${H - 20}v-6"/>`; }
  'ABCD'.split('').forEach((c, i) => { const y = 20 + (i + 0.5) * (H - 40) / 4; s += `<text class="zone" x="10" y="${y + 4}">${c}</text><text class="zone" x="${W - 10}" y="${y + 4}">${c}</text>`; if (i) s += `<path class="zt" d="M20,${20 + i * (H - 40) / 4}h6M${W - 20},${20 + i * (H - 40) / 4}h-6"/>`; });
  return s;
};

// right-hand column: legend, notes, title block
const CX = 1420, CW = 392;
const legend = `<g class="dleg" transform="translate(${CX},40)">
  <rect width="${CW}" height="150"/><text class="tbk" x="10" y="16">LEGEND</text>
  <path class="ln" d="M12,38h44" marker-end="url(#pa)"/><text class="lgt" x="64" y="42">Process line / material flow</text>
  <path class="sig" d="M12,62h44"/><text class="lgt" x="64" y="66">Instrument electrical signal</text>
  <path class="elec" d="M12,86h44"/><text class="lgt" x="64" y="90">Power / motor feeder</text>
  <circle class="bub" cx="24" cy="114" r="10"/><text class="lgt" x="40" y="118">Field instrument</text>
  <circle class="bub" cx="170" cy="114" r="10"/><line class="bubl" x1="160" y1="114" x2="180" y2="114"/><text class="lgt" x="186" y="118">Panel-mounted function</text>
  <path class="sym" d="M16,138l8,-8l8,8l-8,8z"/><text class="lgt" x="40" y="142">Interlock</text><text class="lgt val2" x="170" y="142">0.00 = live simulated value</text>
</g>`;
const notes = `<g class="dnotes" transform="translate(${CX},200)">
  <rect width="${CW}" height="150"/><text class="tbk" x="10" y="16">NOTES</text>
  <text class="lgt" x="10" y="36">1. Tags follow an illustrative ISA 5.1 scheme.</text>
  <text class="lgt" x="10" y="54">2. CFIHOS-inspired example metadata only.</text>
  <text class="lgt" x="10" y="72">3. Geometry and set points are assumptions.</text>
  <text class="lgt" x="10" y="90">4. WIQ-101 is a functional model, not firmware.</text>
  <text class="lgt" x="10" y="108">5. CV-101 requires the CV-102 run command.</text>
  <text class="lgt" x="10" y="126">6. Selecting a symbol highlights the asset in 3D</text>
  <text class="lgt" x="24" y="141">and in the knowledge graph.</text>
</g>`;
const TB_X = CX, TB_Y = 360, TB_W = CW, TB_H = 164;
const C = [0, 132, 222, 300];
const titleBlock = `<g class="tb">
  <rect x="${TB_X}" y="${TB_Y}" width="${TB_W}" height="${TB_H}"/>
  <path d="M${TB_X},${TB_Y + 64}H${TB_X + TB_W}M${TB_X},${TB_Y + 84}H${TB_X + TB_W}M${TB_X},${TB_Y + 120}H${TB_X + TB_W}${C.slice(1).map(c => `M${TB_X + c},${TB_Y + 84}V${TB_Y + TB_H}`).join('')}"/>
  <text class="tbt" x="${TB_X + 10}" y="${TB_Y + 20}">BELT WEIGHING SYSTEM · U-100</text>
  <text class="tbs" x="${TB_X + 10}" y="${TB_Y + 38}">${DRAWING_LABEL}</text>
  <text class="tbs2" x="${TB_X + 10}" y="${TB_Y + 55}">CV-101 weighed conveyor → CH-102 → CV-102</text>
  <text class="tbw" x="${TB_X + 10}" y="${TB_Y + 78}">ILLUSTRATIVE · FOR DEMONSTRATION · NOT FOR CONSTRUCTION</text>
  ${[['DRAWING NO.', 'EX-U100-PID-001'], ['REV', 'A (EX)'], ['SCALE', 'NTS'], ['SHEET', '1 / 1']].map(([k, v], i) => `<text class="tbk" x="${TB_X + C[i] + 7}" y="${TB_Y + 97}">${k}</text><text class="tbv" x="${TB_X + C[i] + 7}" y="${TB_Y + 112}">${v}</text>`).join('')}
  ${[['METADATA', 'CFIHOS-inspired'], ['SYMBOLS', 'ISA 5.1 style'], ['DATA', 'Simulated'], ['SOURCE', 'Twin PoC']].map(([k, v], i) => `<text class="tbk" x="${TB_X + C[i] + 7}" y="${TB_Y + 134}">${k}</text><text class="tbv sm" x="${TB_X + C[i] + 7}" y="${TB_Y + 150}">${v}</text>`).join('')}
</g>`;

export const PID_SVG = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" class="dwg">
<defs><marker id="pa" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0L10,5L0,10z" fill="#a9bcd8"/></marker>
<marker id="pf" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="8" markerHeight="8" orient="auto"><path d="M0,1L10,5L0,9z" fill="#22d3ee"/></marker>
<pattern id="grid" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20,0H0V20" fill="none" stroke="rgba(120,160,220,.06)" stroke-width="1"/></pattern></defs>
<rect x="0" y="0" width="${W}" height="${H}" fill="url(#grid)"/>
<rect class="bd2" x="20" y="20" width="${W - 40}" height="${H - 40}"/><rect class="bd1" x="28" y="28" width="${W - 56}" height="${H - 56}"/><path class="bd1" d="M${CX - 8},28V${H - 28}"/>
${zones()}
<text class="dtitle" x="44" y="54">PROCESS &amp; INSTRUMENTATION SCHEMATIC · BELT WEIGHER CV-101 → CV-102</text>
<text class="dsub" x="44" y="72">${DRAWING_LABEL}</text>

<!-- HO-101 feed hopper -->
<g data-tag="HO-101"><rect class="hl" x="104" y="88" width="112" height="86" rx="8"/><path class="sym" d="M115,100H205L178,160H142Z"/>${eqLabel(160, 120, 'HO-101', 'FEED HOPPER')}</g>
<path class="ln" d="M160,160V188" marker-end="url(#pa)"/>${val('pv-HO-101', 226, 132)}

<!-- CV-101 weighed belt conveyor -->
<g data-tag="CV-101"><rect class="hl" x="70" y="186" width="680" height="54" rx="10"/><circle class="sym" cx="96" cy="212" r="14"/><circle class="sym" cx="724" cy="212" r="14"/>
 <path class="sym" d="M96,198H724M96,226H724" style="fill:none"/>${eqLabel(232, 262, 'CV-101', 'BELT CONVEYOR (WEIGHED)')}</g>
<path class="flow" d="M112,194H708"/><path class="farr" d="M600,194h20" marker-end="url(#pf)"/>
${val('pv-CV-101', 232, 290, 'middle')}

<!-- BS-101 weighbridge -->
<g data-tag="BS-101"><rect class="hl" x="318" y="226" width="104" height="44" rx="6"/><path class="sym" d="M326,228L338,244H402L414,228"/><rect class="sym" x="330" y="244" width="80" height="10"/><path class="sym" d="M336,254l-6,10h12zM404,254l-6,10h12z"/>
 <text class="etag" x="370" y="174">BS-101</text><text class="ename" x="370" y="160">BELT SCALE</text></g>
${val('pv-BS-101', 432, 174)}
<path class="ln thin" d="M336,264V298M404,264V298"/>
${bub('WE-101A', 336, 320, 'WE', '101A')}${bub('WE-101B', 404, 320, 'WE', '101B')}
${val('pv-WE-101A', 306, 324, 'end')}${val('pv-WE-101B', 434, 324)}
<path class="sig" d="M336,341V386H358 M404,341V386H382"/>
<g data-tag="JB-101"><rect class="hl" x="350" y="372" width="40" height="30" rx="4"/><rect class="sym" x="358" y="377" width="24" height="20"/><text class="ename" x="313" y="414">JB-101</text></g>
<path class="sig" d="M370,397V446H497"/>

<!-- SE-101 speed sensor on return belt -->
<g data-tag="SE-101" class="ins"><circle class="sym" cx="560" cy="236" r="8"/></g>
<path class="ln thin" d="M560,244V298"/>
${bub('SE-101', 560, 320, 'SE', '101')}${val('pv-SE-101', 590, 324)}
<path class="sig" d="M560,341V446H543"/>

<!-- PNL-101 panel with WIQ-101 integrator -->
<g data-tag="PNL-101"><rect class="frame" x="456" y="406" width="250" height="80" rx="6"/><text class="ename" x="700" y="480" style="text-anchor:end">PNL-101 PANEL</text></g>
${bub('WIQ-101', 520, 446, 'WIQ', '101', true)}
${val('pv-WIQ-101', 580, 430)}${val('pv-WIQ-101b', 580, 451)}

<!-- M-101 drive -->
<path class="ln thin" d="M724,226V250"/>
<g data-tag="M-101"><circle class="hl" cx="724" cy="268" r="26"/><circle class="sym" cx="724" cy="268" r="17"/><text x="724" y="273">M</text><text class="ename" x="756" y="272" style="text-anchor:start">M-101</text></g>

<!-- CH-102 transfer chute -->
<g data-tag="CH-102"><rect class="hl" x="732" y="190" width="80" height="140" rx="6"/><path class="sym" d="M742,200H790L804,320H780Z"/><text class="etag" x="826" y="226" style="text-anchor:start">CH-102</text><text class="ename" x="826" y="240" style="text-anchor:start">TRANSFER CHUTE</text></g>
<path class="ln" d="M792,320V350" marker-end="url(#pa)"/>${val('pv-CH-102', 826, 258)}

<!-- CV-102 downstream conveyor -->
<g data-tag="CV-102"><path class="hl" d="M780,382L1300,168L1316,206L796,420Z"/><circle class="sym" cx="792" cy="398" r="14"/><circle class="sym" cx="1300" cy="186" r="14"/>
 <path class="sym" d="M787,385L1295,173M797,411L1305,199" style="fill:none"/><text class="etag" x="1040" y="330">CV-102</text><text class="ename" x="1040" y="344">BELT CONVEYOR (DOWNSTREAM)</text></g>
<path class="flow" d="M806,380L1286,182"/><path class="farr" d="M1150,238l18,-7.4" marker-end="url(#pf)"/>
${val('pv-CV-102', 1040, 362, 'middle')}
<path class="ln" d="M1316,186H1368" marker-end="url(#pa)"/><text class="ename" x="1350" y="176" style="text-anchor:end">TO DOWNSTREAM</text>
<path class="ln thin" d="M1300,200V222"/>
<g data-tag="M-102"><circle class="hl" cx="1300" cy="240" r="26"/><circle class="sym" cx="1300" cy="240" r="17"/><text x="1300" y="245">M</text><text class="ename" x="1300" y="276">M-102</text></g>

<!-- SE-102 zero-speed switch -->
<path class="ln thin" d="M792,412V430"/>
${bub('SE-102', 792, 452, 'SE', '102')}

<!-- MCC-100 + interlock -->
<g data-tag="MCC-100"><rect class="hl" x="1044" y="396" width="188" height="70" rx="6"/><rect class="sym" x="1052" y="404" width="172" height="54" rx="3"/><text class="etag" x="1138" y="428">MCC-100</text><text class="ename" x="1138" y="444">MOTOR CONTROL CENTRE</text></g>
${val('pv-MCC-100', 1138, 480, 'middle')}
<g class="ilk"><path class="sym" d="M960,420l14,-14l14,14l-14,14z"/><text x="974" y="425" style="font-size:12px">I</text><text class="ename" x="974" y="452">CV-102 RUN</text><text class="ename" x="974" y="465">CV-101 ENABLE</text></g>
<path class="sig" d="M813,452H868V492H1210V458 M988,420H1052"/>
<path class="elec" d="M1052,410H1000V300H860V268H750"/><path class="elec" d="M1232,420H1340V240H1326"/>
${legend}${notes}${titleBlock}
</svg>`;

export const PID_LEGEND = `<div class="pidleg"><b>${DRAWING_LABEL}</b><span>Click a symbol to locate it in 3D and in the knowledge graph</span></div>`;

export function updatePID(root, P, sel, warnTags) {
  const s = P.cv1.s, set = (id, t) => { const e = root.querySelector('#' + id); if (e) e.textContent = t; };
  set('pv-HO-101', `q = ${f(s.qFeed, 1)} kg/m`);
  set('pv-CV-101', `V = ${f(s.V_real, 2)} m/s`);
  set('pv-BS-101', `Q = ${f(s.Q_real, 2)} kg/m`);
  set('pv-WE-101A', `${f(s.mv1, 3)} mV`); set('pv-WE-101B', `${f(s.mv2, 3)} mV`);
  set('pv-SE-101', `${f(s.V_measured, 3)} m/s`);
  set('pv-WIQ-101', `D = ${f(s.D_calculated, 1)} t/h`); set('pv-WIQ-101b', `M = ${f(s.M_totalized, 3)} t`);
  set('pv-CH-102', `${f(P.chute * 3.6, 0)} t/h`);
  set('pv-CV-102', `V = ${f(P.cv2.s.V_real, 2)} m/s`);
  set('pv-MCC-100', P.interlock ? 'INTERLOCK ACTIVE' : 'PERMISSIVE OK');
  root.querySelectorAll('g[data-tag]').forEach(g => { g.classList.toggle('sel', g.dataset.tag === sel); g.classList.toggle('warn', warnTags.has(g.dataset.tag)); });
  const flows = root.querySelectorAll('.flow');
  flows[0]?.style.setProperty('animation-play-state', s.V_real > 0.05 ? 'running' : 'paused');
  flows[0]?.style.setProperty('opacity', s.qFeed > 0.1 || s.Q_real > 0.1 ? '' : '.15');
  flows[1]?.style.setProperty('animation-play-state', P.cv2.s.V_real > 0.05 ? 'running' : 'paused');
  flows[1]?.style.setProperty('opacity', P.chute > 0.5 ? '' : '.15');
}
