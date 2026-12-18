// Simulated plant: CV-101 (fitted with belt scale BS-101)
// discharges into CV-102 through transfer chute CH-102.
// Sequence interlock (assumption): CV-101 may only run while CV-102 runs.
import { Simulator, DT } from './sim.js';
import { defaultParams, defaultInputs } from './params.js';

export const CV2_PARAMS = { convLength: 30, feedPos: 1.5, bridgePos: 12, seed: 4321, driveTau: 4, vMax: 3.5 };

export class Plant {
  constructor(p1 = {}, u1 = {}) {
    this.cv1 = new Simulator({ ...defaultParams(), ...p1 }, { ...defaultInputs(), ...u1 });
    this.cv2 = new Simulator({ ...defaultParams(), ...CV2_PARAMS }, { ...defaultInputs(), profile: 'external', vSet: 2.5, cellNoise: 0 });
    this.chute = 0;            // smoothed chute flow, kg/s
    this.interlock = false;
    this.cv1.recordExtra = () => {
      const s2 = this.cv2.s;
      return { V2: s2.V_real, Q2: this.cv2.qAt(this.cv2.p.convLength - 0.5), chute: this.chute * 3.6, faults: this.activeFaults().join(' ') };
    };
  }

  get t() { return this.cv1.t; }

  step(dt = DT) {
    const c1 = this.cv1, c2 = this.cv2;
    // downstream → upstream sequence interlock
    const lock = !c2.u.running;
    if (lock !== this.interlock) {
      this.interlock = lock;
      c1.log(lock ? 'alarm' : 'info', lock ? 'Interlock: CV-102 stopped, CV-101 not permitted' : 'Interlock cleared: CV-102 running');
    }
    if (lock && c1.u.running) { c1.u.running = false; c1.log('alarm', 'CV-101 stopped by sequence interlock'); }
    c1.step(dt);
    // transfer chute: residence time ~0.4 s (assumption)
    this.chute += (c1.outRate - this.chute) * Math.min(1, dt / 0.4);
    c2.u.qExt = c2.vReal > 0.05 ? this.chute / c2.vReal : 0;
    c2.step(dt);
  }

  reset() { this.cv1.reset(); this.cv2.reset(); this.chute = 0; this.interlock = false; }

  // active perturbations (for the graph and diagnostics)
  activeFaults() {
    const u = this.cv1.u, f = [];
    if (u.vibAmp > 0) f.push('vib');
    if (u.cellNoise > 0.05) f.push('noise');
    if (u.zeroDrift !== 0) f.push('drift');
    if (u.cell1Gain !== 0 || u.cell2Gain !== 0) f.push('gain');
    if (u.cell2Fault) f.push('lcfail');
    if (u.buildup > 0) f.push('buildup');
    if (u.misalign !== 0) f.push('misalign');
    if (u.slip > 0) f.push('slip');
    if (u.missPulses > 0) f.push('pulses');
    if (u.speedLoss) f.push('spdloss');
    return f;
  }
}
