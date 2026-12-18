// Presentation Mode: a deterministic 60-second demonstration sequence for screen recording.
// The demo clock IS the simulation clock: cues fire inside the fixed-step loop, so the same
// seed and the same cue list always produce the same simulated data, whatever the frame rate.
// Cue times are in seconds from the start of the demo.

export const CHAPTERS = [
  [0, 'Global system'], [8, 'Tags & graph'], [20, 'Schematic ↔ 3D'], [30, 'Physics model'], [42, 'Zero-drift fault'], [55, 'Overview'],
];
export const DEMO_LENGTH = 60;
// Accelerated zero drift used in the fault chapter (kg/min). Deliberately large so the effect
// becomes visible within 13 s; it is a demonstration setting, not a field-observed value.
export const DEMO_DRIFT = 10;

export function buildCues(api) {
  const { select, caption, spot, tags, kg, scene, eq, closeEq, inputs, props } = api;
  return [
    [0.0, () => { api.layout?.('3D focus'); caption('Belt Weigher Digital Twin', 'Two-conveyor line · weighed conveyor CV-101 → transfer chute → CV-102 · simulated process KPIs'); spot(['hdr', 'stage']); tags('key'); kg('graph'); select('CV-101', false); scene()?.view('overview'); scene()?.setAutoRotate(true, 0.55); }],
    [8.0, () => { api.layout?.('Graph focus'); kg('ego'); scene()?.setAutoRotate(false); caption('Structured equipment tags', 'One asset identifier shared by the 3D model, register, graph, schematic and equations · CFIHOS-inspired example metadata'); spot(['stage', 'kg']); tags('all'); select('BS-101'); }],
    [11.0, () => select('WE-101A')],
    [13.5, () => select('SE-101')],
    [16.0, () => { caption('Knowledge Graph relationships', 'PART_OF · PROVIDES_SIGNAL_TO · MEASURES · HAS_SIGNAL · USED_IN_CALCULATION · CALCULATES'); spot(['kg', 'stage']); kg('ego'); select('WIQ-101'); props('WIQ-101'); }],
    [20.0, () => { api.layout?.('Balanced'); caption('Schematic ↔ 3D synchronization', 'Illustrative engineering schematic · selecting a symbol highlights the same asset in 3D and in the graph'); spot(['pid', 'stage']); tags('key'); kg('graph'); select('CH-102'); }],
    [23.5, () => select('CV-102')],
    [26.5, () => select('JB-101')],
    [30.0, () => { api.layout?.('Model focus'); caption('Physics-based model', 'Mass flow rate D = 3.6 · Q · V evaluated live from simulated signals'); spot(['eq']); select('WIQ-101', false); eq('flow'); }],
    [36.0, () => { caption('Measurement error propagation', 'Load cells (εQ) and speed sensor (εV) → mass flow rate (εD) → totalized mass (εM)'); eq('propagation'); }],
    [42.0, () => { api.layout?.('Balanced'); closeEq(); caption('Simulated fault: accelerated zero drift on WE-101A', 'The offset propagates through the measurement chain, the knowledge graph and the process trends'); spot(['stage', 'kg', 'trends', 'eq']); kg('ego'); select('WE-101A'); inputs({ zeroDrift: DEMO_DRIFT }); }],
    [48.5, () => { caption('Fault propagation in the trends', 'Flow-rate error and totalized-mass error grow while the drift is active · diagnostic rules flag a suspected zero drift'); spot(['trends', 'eq', 'kg']); }],
    [55.0, () => { api.layout?.('3D focus'); inputs({ zeroDrift: 0 }); caption('One Digital Twin · four synchronized perspectives', 'Knowledge graph · 3D assets · engineering schematic · physics model — Digital Twin PoC | Simulated Data'); spot([]); tags('key'); kg('graph'); select('WIQ-101', false); scene()?.view('overview'); scene()?.setAutoRotate(true, 0.55); }],
  ];
}

export class Demo {
  constructor(api) { this.api = api; this.state = 'idle'; this.t = 0; this.cues = buildCues(api); this.next = 0; }
  // Called once per fixed simulation step while the demo runs.
  onStep(dt) {
    if (this.state !== 'running') return;
    this.t += dt;
    while (this.next < this.cues.length && this.cues[this.next][0] <= this.t + 1e-9) { this.cues[this.next][1](); this.next++; }
    if (this.t >= DEMO_LENGTH) { this.state = 'done'; this.api.onDone?.(); }
  }
  start() { if (this.state === 'idle' || this.state === 'done') { this.reset(); } this.state = 'running'; if (this.next === 0) { this.cues[0][1](); this.next = 1; } }
  pause() { if (this.state === 'running') this.state = 'paused'; }
  resume() { if (this.state === 'paused') this.state = 'running'; }
  reset() { this.api.resetPlant(); this.t = 0; this.next = 0; this.state = 'idle'; }
  chapter() { let c = 0; CHAPTERS.forEach(([t], i) => { if (this.t >= t) c = i; }); return c; }
}
