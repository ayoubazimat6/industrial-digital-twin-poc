// Mathematical basis of the model, linked to tags and simulator variables.
// live(P) returns the equation with current simulated values substituted (LaTeX).
// kind distinguishes the nature of each relation:
//   'fundamental' : physical law or definition (holds whatever the equipment)
//   'model'       : simplified behavioural model chosen for this PoC (assumption-dependent)
//   'controller'  : functional model of the controller algorithm (not the real firmware)
//   'validation'  : error indicators computed against the simulator's ground truth
// params lists the assumed parameters (status H in the Assumptions table) used by the relation.
import { G } from '../sim.js';

const n = (v, d = 2) => (Number.isFinite(v) ? v : 0).toFixed(d);
const rel = (a, b) => (Math.abs(b) > 1e-6 ? (a - b) / b * 100 : 0);

export const KIND = {
  fundamental: { label: 'Fundamental relation', short: 'Fundamental', cls: 'k-fund' },
  model: { label: 'Simplified behavioural model', short: 'Behavioural model', cls: 'k-model' },
  controller: { label: 'Controller algorithm (functional model)', short: 'Controller model', cls: 'k-ctrl' },
  validation: { label: 'Validation against simulated truth', short: 'Validation', cls: 'k-val' },
};

export const EQUATIONS = [
  {
    id: 'flow', title: 'Mass flow rate', tags: ['WIQ-101', 'BS-101', 'SE-101', 'CV-101'], kind: 'fundamental', nodes: ['c:D'],
    tex: String.raw`D(t) = 3.6\,Q(t)\,V(t)`,
    live: P => { const s = P.cv1.s, cut = s.Q_calibrated < P.cv1.p.ctrlCutoff; return cut ? String.raw`Q = ${n(s.Q_calibrated)} < Q_{min} = ${n(P.cv1.p.ctrlCutoff, 1)} \;\Rightarrow\; D = \mathbf{0}\ \text{t/h}` : String.raw`D = 3.6 \times ${n(s.Q_calibrated)} \times ${n(s.V_used, 3)} = \mathbf{${n(s.D_calculated, 1)}}\ \text{t/h}`; },
    vars: [['D', 'Mass flow rate', 't/h', 'D_calculated'], ['Q', 'Calibrated belt loading', 'kg/m', 'Q_calibrated'], ['V', 'Speed used by the calculation', 'm/s', 'V_used'], ['3.6', 'kg/s → t/h', '', null]],
    params: ['ctrlCutoff'],
    assume: 'Loading and speed refer to the same belt. The controller uses calibrated loading and measured or fallback speed, with a low-load cutoff.',
    meaning: 'Flow is the mass of one metre of belt multiplied by the number of metres passing each second.',
  },
  {
    id: 'total', title: 'Totalization', tags: ['WIQ-101'], kind: 'fundamental', nodes: ['c:M'],
    tex: String.raw`M(t) = \int_0^t \frac{D(\tau)}{3600}\,d\tau \;\;\Rightarrow\;\; M_{k+1} = M_k + \frac{D_k\,\Delta t}{3600}`,
    live: P => { const s = P.cv1.s; return String.raw`M = \mathbf{${n(s.M_totalized, 3)}}\ \text{t} \quad (\text{true } ${n(s.M_theo, 3)}\ \text{t},\ \varepsilon_M = ${n(s.errMrel, 2)}\,\%)`; },
    vars: [['M', 'Totalized mass', 't', 'M_totalized'], ['D_k', 'Flow rate at step k', 't/h', 'D_calculated'], ['\\Delta t', 'Integration step', 's', null]],
    params: [],
    assume: 'Rectangular integration at 50 Hz. The controller totalizes positive flow only.',
    meaning: 'Each time step adds the mass passed during Δt. A small permanent flow error becomes a growing tonnage error.',
  },
  {
    id: 'transport', title: 'Material transport', tags: ['CV-101', 'HO-101'], kind: 'fundamental', nodes: [],
    tex: String.raw`\frac{\partial q}{\partial t} + V\,\frac{\partial q}{\partial x} = 0, \qquad t_r = \frac{x_w - x_f}{V}`,
    live: P => { const p = P.cv1.p, v = Math.max(P.cv1.s.V_real, 0.01); return String.raw`t_r = \frac{${n(p.bridgePos, 1)} - ${n(p.feedPos, 1)}}{${n(v, 2)}} = ${n((p.bridgePos - p.feedPos) / v, 1)}\ \text{s}`; },
    vars: [['q(x,t)', 'Loading along the belt', 'kg/m', null], ['x_w,\\,x_f', 'Weighbridge / feed positions', 'm', null]],
    params: ['bridgePos', 'feedPos'],
    assume: 'Material moves with the belt (no slip or rollback).',
    meaning: 'The weighbridge sees a loading change after a delay equal to the travel time.',
  },
  {
    id: 'force', title: 'Weighbridge force and belt loading', tags: ['BS-101', 'CV-101'], kind: 'model', nodes: ['v:F'],
    tex: String.raw`F_m = g\int q(x)\,w(x)\,dx, \qquad Q = \frac{F_m}{g\,L_w}, \qquad L_w = n\,a`,
    live: P => { const s = P.cv1.s; return String.raw`Q = \frac{${n(s.Fm, 0)}}{${n(G, 2)} \times ${n(s.Lw, 2)}} = \mathbf{${n(s.Q_real)}}\ \text{kg/m}`; },
    vars: [['F_m', 'Force due to material', 'N', 'Fm'], ['w(x)', 'Trapezoidal influence function', '–', null], ['L_w', 'Effective weighing length', 'm', 'Lw'], ['n,\\,a', 'Weigh idlers, idler spacing', '–, m', null]],
    params: ['nWeighIdlers', 'idlerSpacing'],
    assume: 'Suspended weigh idlers, fixed idlers at ± one spacing, belt without stiffness. Real geometry to be confirmed.',
    meaning: 'The weighbridge sees a zone, not a point: material starts to weigh one spacing before the first weigh idler.',
  },
  {
    id: 'share', title: 'Load sharing between cells', tags: ['WE-101A', 'WE-101B', 'BS-101'], kind: 'model', nodes: ['v:FA','v:FB'],
    tex: String.raw`F_A = \tfrac{F_0}{2} + s\,F_m,\quad F_B = \tfrac{F_0}{2} + (1-s)\,F_m,\quad s = \mathrm{clip}(1/2+e/B,0,1)`,
    live: P => { const s = P.cv1.s; return String.raw`F_A = ${n(s.F1, 0)}\ \text{N},\ F_B = ${n(s.F2, 0)}\ \text{N},\ s = ${n(s.shareL, 3)}`; },
    vars: [['F_0', 'Tare, buildup and vibration force', 'N', null], ['e', 'Lateral belt offset', 'm', null], ['B', 'Belt width', 'm', null]],
    params: ['beltWidth', 'bridgeDead'],
    assume: 'Linear sharing between two cells; the sum is insensitive to e when gains are equal.',
    meaning: 'Misalignment only biases weighing when combined with a sensitivity mismatch between cells.',
  },
  {
    id: 'cell', title: 'Load cell signal', tags: ['WE-101A', 'WE-101B', 'JB-101'], kind: 'model', nodes: ['v:mV'],
    tex: String.raw`u_i = \frac{m_i+b_i(t)}{C}\,S\,U_{exc}\,(1+\gamma_i) + n_i(t)`,
    live: P => { const s = P.cv1.s; return String.raw`u_A = ${n(s.mv1, 3)}\ \text{mV},\quad u_B = ${n(s.mv2, 3)}\ \text{mV}\quad (\text{FS } ${n(s.fs, 0)}\ \text{mV})`; },
    vars: [['u_i', 'Signal of cell i', 'mV', null], ['C', 'Rated capacity', 'kg', null], ['S', 'Sensitivity', 'mV/V', null], ['U_{exc}', 'Excitation', 'V', null], ['\\gamma_i,\\,b_i,\\,n_i', 'Gain error, drift, noise', '–, kg, mV', null]],
    params: ['cellCap', 'cellSens', 'cellExc'],
    assume: 'Linear response. Capacity, sensitivity and excitation are configurable assumptions. Drift is a mass offset on A before gain.',
    meaning: 'Each channel converts force to an electrical signal. The mass equivalent depends on capacity, sensitivity and excitation.',
  },
  {
    id: 'speed', title: 'Speed measurement', tags: ['SE-101', 'CV-101'], kind: 'model', nodes: ['v:f', 'v:V'],
    tex: String.raw`f = \frac{V\,(1-g_s)\,N}{\pi\,d}, \qquad V_{meas} = \frac{n_{p}}{T_g}\cdot\frac{\pi\,d}{N}`,
    live: P => { const s = P.cv1.s; return String.raw`f = ${n(s.freq, 0)}\ \text{Hz} \;\Rightarrow\; V_{meas} = \mathbf{${n(s.V_measured, 3)}}\ \text{m/s}\ (\text{true } ${n(s.V_real, 3)})`; },
    vars: [['N', 'Pulses per revolution', 'p/rev', null], ['d', 'Wheel diameter', 'm', null], ['g_s', 'Wheel slip', '–', null], ['T_g', 'Counting gate time', 's', null]],
    params: ['wheelDiam', 'ppr', 'gateTime'],
    assume: 'Measuring wheel on the return belt, fixed-gate counting (±1 pulse quantization).',
    meaning: 'A 1 % wheel slip directly underestimates the flow rate by 1 %.',
  },
  {
    id: 'transfer', title: 'Transfer to CV-102', tags: ['CH-102', 'CV-102'], kind: 'model', nodes: [],
    tex: String.raw`q_2 = \frac{\dot m_1}{V_2}`,
    live: P => String.raw`q_2 = \frac{${n(P.chute, 2)}\ \text{kg/s}}{${n(Math.max(P.cv2.s.V_real, 0.01), 2)}\ \text{m/s}} = ${n(P.cv2.s.V_real > 0.05 ? P.chute / P.cv2.s.V_real : 0)}\ \text{kg/m}`,
    vars: [['\\dot m_1', 'Flow discharged by CV-101', 'kg/s', null], ['V_2', 'CV-102 speed', 'm/s', null]],
    params: [],
    assume: 'Chute modelled as a 0.4 s first-order lag.',
    meaning: 'The same flow spreads over a faster belt, so the belt loading decreases.',
  },
  {
    id: 'scale', title: 'Scaling and zero', tags: ['WIQ-101', 'JB-101'], kind: 'controller', nodes: ['c:Q'],
    tex: String.raw`m_{gross} = \sum_i \frac{u_i}{S\,U_{exc}}\,C, \qquad Q_{raw} = \frac{m_{gross} - m_0}{L_w^{cfg}}`,
    live: P => { const s = P.cv1.s; return String.raw`Q_{raw} = \frac{${n(s.gross)} - ${n(s.zeroCal)}}{${n(P.cv1.p.ctrlLw)}} = ${n(s.Q_raw)}\ \text{kg/m}`; },
    vars: [['m_0', 'Tare stored at the last zero', 'kg', 'zeroCal'], ['L_w^{cfg}', 'Configured effective length', 'm', null]],
    params: ['ctrlLw'],
    assume: 'Initial tare is assumed exact. A zero cycle averages readings over one revolution.',
    meaning: 'Anything added to the weighbridge after the zero (buildup, drift) is counted as material.',
  },
  {
    id: 'filter', title: 'Filtering and calibration', tags: ['WIQ-101'], kind: 'controller', nodes: ['c:Q'],
    tex: String.raw`Q_{f,k} = Q_{f,k-1} + \alpha\,(Q_{raw,k} - Q_{f,k-1}), \qquad Q_{cal} = k_{span}\,Q_f`,
    live: P => { const s = P.cv1.s; return String.raw`Q_{raw} = ${n(s.Q_raw)} \;\rightarrow\; Q_f = ${n(s.Q_filtered)} \;\rightarrow\; Q_{cal} = \mathbf{${n(s.Q_calibrated)}}\ \text{kg/m}`; },
    vars: [['\\tau', 'Filter time constant', 's', null], ['k_{span}', 'Calibration factor', '–', null]],
    params: ['ctrlTau', 'ctrlSpan'],
    assume: 'First-order model with α = min(1, Δt/τ) for τ > 0 and α = 1 otherwise.',
    meaning: 'The filter smooths vibration and noise but delays the response to load changes.',
  },
  {
    id: 'propagation', title: 'Error propagation to flow and mass', tags: ['WE-101A', 'WE-101B', 'SE-101', 'WIQ-101'], kind: 'validation', nodes: ['c:D', 'c:M'],
    tex: String.raw`\varepsilon_Q \approx \frac{\Delta m_0 + \textstyle\sum_i \gamma_i m_i}{Q\,L_w}, \qquad \varepsilon_D \approx \varepsilon_Q + \varepsilon_V, \qquad \varepsilon_M = \frac{\int \varepsilon_D\,D\,dt}{\int D\,dt}`,
    live: P => { const s = P.cv1.s, eQ = rel(s.Q_calibrated, s.Q_real), eV = rel(s.V_used, s.V_real); return String.raw`\varepsilon_Q = ${n(eQ, 2)}\,\% \;+\; \varepsilon_V = ${n(eV, 2)}\,\% \;\Rightarrow\; \varepsilon_D = \mathbf{${n(s.errDrel, 2)}\,\%},\ \ \varepsilon_M = ${n(s.errMrel, 2)}\,\%`; },
    vars: [['\\varepsilon_Q', 'Relative belt-loading error (load cells)', '%', 'epsQ'], ['\\varepsilon_V', 'Relative speed error (speed sensor)', '%', 'epsV'], ['\\Delta m_0', 'Zero offset since last zero (drift, buildup)', 'kg', 'dm0'], ['\\gamma_A', 'Gain error of cell A', '–', 'gamma']],
    params: [],
    assume: 'First-order (small-error) linearization; filter lag adds a transient term not shown here.',
    meaning: 'Load-cell and speed errors add up in the flow rate, and the totalizer accumulates them over time.',
  },
  {
    id: 'error', title: 'Error indicators', tags: ['WIQ-101'], kind: 'validation', nodes: [],
    tex: String.raw`\varepsilon_D = \frac{D_{cal} - D_{th}}{D_{th}}, \qquad \varepsilon_M = \frac{M_{tot} - M_{th}}{M_{th}}`,
    live: P => { const s = P.cv1.s; return String.raw`\varepsilon_D = ${n(s.errDrel, 2)}\,\%, \qquad \varepsilon_M = ${n(s.errMrel, 2)}\,\%`; },
    vars: [['D_{th}', 'True flow (actual Q × actual V)', 't/h', 'D_theo'], ['M_{th}', 'True mass', 't', 'M_theo']],
    params: [],
    assume: 'The simulator reports zero relative error below its reference limits (flow ≤ 1 t/h or mass ≤ 0.001 t). No acceptance criterion is implied.',
    meaning: 'Comparing what the controller "sees" with the simulator truth isolates the effect of each perturbation.',
  },
];
export const EQ = Object.fromEntries(EQUATIONS.map(e => [e.id, e]));
