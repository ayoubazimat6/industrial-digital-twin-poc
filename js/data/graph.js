// The graph contains the equipment and the measurement chain only.
import { ASSETS } from './assets.js';

// type: asset | var | calc | alarm | fault | maint
// fn: engineering function of the node (shown in the node context panel)
export const NODES = [
  ...ASSETS.map(a => ({ id: a.tag, label: a.tag, sub: a.name, type: a.kind==='instrument'?'instrument':a.kind==='controller'?'controller':'asset', fn: a.fn })),
  { id: 'v:F', label: 'F', sub: 'Weighbridge force (N)', type: 'var', fn: 'Simulated total force including tare and disturbances' },
  ...['A','B'].map(side=>({id:'v:F'+side,label:'F'+side,type:'var',sub:'Cell '+side+' force (N)',fn:'Share of tare and material force carried by load cell '+side})),
  { id: 'v:mV', label: 'uA, uB', sub: 'Load cell signals (mV)', type: 'var', fn: 'Strain-gauge bridge output of each load cell' },
  { id: 'v:f', label: 'f', sub: 'Pulse frequency (Hz)', type: 'var', fn: 'Pulse train from the speed sensor wheel' },
  { id: 'v:V', label: 'V', sub: 'Measured belt speed (m/s)', type: 'var', fn: 'Belt speed derived from the pulse count' },
  { id: 'c:Q', label: 'Q', sub: 'Calculated belt loading (kg/m)', type: 'calc', fn: 'Mass per metre of belt after zero, scaling, filter and span' },
  { id: 'c:D', label: 'D', sub: 'Mass flow rate (t/h)', type: 'calc', fn: 'D = 3.6 · Q · V' },
  { id: 'c:M', label: 'M', sub: 'Totalized mass (t)', type: 'calc', fn: 'Time integral of the mass flow rate' },
 ];

// Relation vocabulary (engineering English, Neo4j-style UPPER_SNAKE_CASE)
export const REL = {
  FEEDS: 'Material flows from source to target',
  INSTALLED_ON: 'Physical mounting location',
  PART_OF: 'Component of a larger asset',
  LOCATED_IN: 'Installed inside a panel or room',
  PROVIDES_SIGNAL_TO: 'Signal path in the illustrative schematic',
  CONTROLS: 'Starts, stops or drives the target',
  PERMISSIVE_FOR: 'Run command required by the assumed sequence logic',
  CONTRIBUTES_TO: 'One component of the total vertical force',
  TRANSMITS: 'Mechanically transmits a physical quantity',
  MEASURES: 'Instrument senses a physical quantity',
  HAS_SIGNAL: 'Produces an electrical signal',
  USED_IN_CALCULATION: 'Input of a calculated value',
  CALCULATES: 'Controller computes the value',
};

const E = (from, rel, to) => ({ from, rel, to });
export const EDGES = [
  // material flow and structure
  E('HO-101', 'FEEDS', 'CV-101'), E('CV-101', 'FEEDS', 'CH-102'), E('CH-102', 'FEEDS', 'CV-102'),
  E('M-101', 'PART_OF', 'CV-101'), E('M-102', 'PART_OF', 'CV-102'),
  E('BS-101', 'INSTALLED_ON', 'CV-101'), E('WE-101A', 'PART_OF', 'BS-101'), E('WE-101B', 'PART_OF', 'BS-101'),
  E('SE-101', 'INSTALLED_ON', 'CV-101'), E('SE-102', 'INSTALLED_ON', 'CV-102'),
  E('WIQ-101', 'LOCATED_IN', 'PNL-101'), E('JB-101', 'PART_OF', 'BS-101'),
  E('WE-101A', 'PROVIDES_SIGNAL_TO', 'JB-101'), E('WE-101B', 'PROVIDES_SIGNAL_TO', 'JB-101'), E('JB-101', 'PROVIDES_SIGNAL_TO', 'WIQ-101'),
  E('SE-101', 'PROVIDES_SIGNAL_TO', 'WIQ-101'), E('SE-102', 'PROVIDES_SIGNAL_TO', 'MCC-100'),
  E('MCC-100', 'CONTROLS', 'M-101'), E('MCC-100', 'CONTROLS', 'M-102'), E('CV-102', 'PERMISSIVE_FOR', 'CV-101'),
  // measurement and calculation chain
  E('BS-101', 'TRANSMITS', 'v:F'), E('v:FA','CONTRIBUTES_TO','v:F'), E('v:FB','CONTRIBUTES_TO','v:F'), E('WE-101A', 'MEASURES', 'v:FA'), E('WE-101B', 'MEASURES', 'v:FB'),
  E('WE-101A', 'HAS_SIGNAL', 'v:mV'), E('WE-101B', 'HAS_SIGNAL', 'v:mV'),
  E('SE-101', 'HAS_SIGNAL', 'v:f'), E('v:f', 'USED_IN_CALCULATION', 'v:V'),
  E('v:mV', 'USED_IN_CALCULATION', 'c:Q'), E('c:Q', 'USED_IN_CALCULATION', 'c:D'), E('v:V', 'USED_IN_CALCULATION', 'c:D'), E('c:D', 'USED_IN_CALCULATION', 'c:M'),
  E('WIQ-101', 'CALCULATES', 'c:Q'), E('WIQ-101', 'CALCULATES', 'v:V'), E('WIQ-101', 'CALCULATES', 'c:D'), E('WIQ-101', 'CALCULATES', 'c:M'),
 ];

export const NODE = Object.fromEntries(NODES.map(n => [n.id, n]));
export const TYPE_LABEL = {asset:'Equipment',instrument:'Instruments',controller:'Controller',var:'Physical quantities and signals',calc:'Calculated values'};

export function neighbors(id) {
  return EDGES.filter(e => e.from === id || e.to === id);
}
// signals produced by an asset (directly or through its parts)
export function signalsOf(id) {
  return EDGES.filter(e => e.from === id && (e.rel === 'HAS_SIGNAL' || e.rel === 'MEASURES' || e.rel === 'CALCULATES' || e.rel === 'TRANSMITS')).map(e => e.to);
}
