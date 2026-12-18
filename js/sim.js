// Dynamic belt-weighing simulation engine (PoC).
// Three separate models, as in the target architecture:
//   1. Physical model:   drive, material on the belt q(x,t), forces on the weighbridge.
//   2. Instrument model: 2 load cells (mV) + pulse-type speed sensor.
//   3. Controller model: external FUNCTIONAL model inspired by the documented functions
//      of an industrial belt-weighing controller (zero, calibration, filtering, flow, totalization, alarms).
//      It is NOT a copy of any manufacturer firmware: the real internal algorithms are unknown.
// Units: m, s, kg, N, kg/m, m/s, t/h, t. No command is ever sent to a real process.

import { defaultParams, defaultInputs } from './params.js';

export const G = 9.81;      // m/s²
export const DT = 0.02;     // simulation step, s (50 Hz)
const DX = 0.05;            // belt discretization, m
const HIST_DT = 0.2;        // history sampling period, s
const HIST_MAX = 4500;      // 15 min of history at 5 Hz

// --- Reproducible pseudo-random generator (mulberry32) ----------------
export function rng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  let spare = null;
  next.gauss = () => {
    if (spare !== null) { const s = spare; spare = null; return s; }
    let u = 0, v = 0;
    while (u === 0) u = next();
    v = next();
    const r = Math.sqrt(-2 * Math.log(u));
    spare = r * Math.sin(2 * Math.PI * v);
    return r * Math.cos(2 * Math.PI * v);
  };
  return next;
}

// --- Loading profiles at the feed point (kg/m) ------------------------
export const PROFILES = {
  constant: 'Constant load',
  ramp: 'Progressive ramp (60 s)',
  sine: 'Periodic variation (±30 %, 20 s)',
  lumps: 'Localized lumps',
  irregular: 'Irregular load',
  empty: 'Empty belt',
};

export class Simulator {
  constructor(params = defaultParams(), inputs = defaultInputs()) {
    this.p = { ...params };
    this.u = { ...inputs };
    this.schedule = [];
    this.reset();
  }

  // Resets the full state (same seed => same trajectory)
  reset(keepInputs = true) {
    const p = this.p;
    if (!keepInputs) this.u = defaultInputs();
    this.rand = rng(p.seed);
    this.t = 0;
    this.N = Math.max(10, Math.round(p.convLength / DX));
    this.q = new Float32Array(this.N); // belt loading, indexed in belt coordinates
    this.P = 0;                        // cumulative belt travel, m
    this.vReal = this.u.running ? this.u.vSet : 0;
    this.feedNoise = 0;
    this.lumpTimer = 0;
    this.zeroBias = 0;                 // accumulated zero drift, kg
    this.pulseAcc = 0; this.gateAcc = 0; this.pulseCount = 0;
    this.vMeas = this.vReal;
    this.freq = 0;
    this.Qf = null;                    // filter state
    this.M = 0;                        // controller totalizer, t
    this.Mtheo = 0;                    // theoretical mass, t
    this.Mdelivered = 0;               // mass actually discharged at the head, t
    this.zeroCal = this.trueTare();    // initial tare assumed perfectly set
    this.zeroing = null;
    this.alarms = {};
    this.alarmTimers = {};
    this.events = [];
    this.hist = [];
    this.histT = 0;
    this.schedIdx = 0;
    this.s = {};
    this.log('info', 'Simulation initialized (seed ' + p.seed + ')');
    this.compute();
  }

  // Actual physical tare: weighbridge dead load + belt over the effective length
  trueTare() {
    return this.p.bridgeDead + this.p.beltMass * this.LwPhys();
  }
  // Physical effective length: n suspended weigh idlers, fixed idlers at ±spacing
  LwPhys() { return this.p.nWeighIdlers * this.p.idlerSpacing; }

  log(level, msg) {
    this.events.unshift({ t: this.t, level, msg });
    if (this.events.length > 200) this.events.pop();
  }

  setParams(patch) {
    const geom = ['convLength', 'seed'];
    Object.assign(this.p, patch);
    if (Object.keys(patch).some(k => geom.includes(k))) this.reset();
  }

  setInputs(patch) {
    for (const [k, v] of Object.entries(patch)) {
      if (this.u[k] !== v) this.log('cmd', `${k} = ${v}`);
    }
    Object.assign(this.u, patch);
  }

  // Scenario: list of events { t, inputs } replayed in order
  loadScenario(sc) {
    this.u = { ...defaultInputs(), ...sc.inputs };
    if (sc.params) Object.assign(this.p, sc.params);
    this.schedule = (sc.events || []).slice().sort((a, b) => a.t - b.t);
    this.reset();
    if (sc.preload) this.preload(sc.preload);
    this.log('info', 'Scenario ' + sc.id + ' : ' + sc.name);
  }

  // Fills the belt with a uniform load (e.g. restart with a loaded belt)
  preload(q) {
    const { feedPos, convLength } = this.p;
    for (let i = 0; i < this.N; i++) {
      const x = i * DX;
      if (x >= feedPos && x < convLength) this.q[i] = q;
    }
    this.Qf = null;
    this.compute();
  }

  feedLoad() {
    const u = this.u, t = this.t, r = this.rand;
    if (!u.running && this.vReal < 0.01) return 0;
    switch (u.profile) {
      case 'empty': return 0;
      case 'external': return u.qExt || 0; // fed by an upstream conveyor
      case 'ramp': return u.qSet * Math.min(1, t / 60);
      case 'sine': return u.qSet * (1 + 0.3 * Math.sin(2 * Math.PI * t / 20));
      case 'lumps': {
        // 60 % base load + 2.5x lumps over ~1.5 m roughly every 15 s
        this.lumpTimer -= this._dt;
        if (this.lumpTimer < -1.5 / Math.max(this.vReal, 0.2)) this.lumpTimer = 12 + 6 * r();
        return u.qSet * (this.lumpTimer < 0 ? 2.5 : 0.6);
      }
      case 'irregular': {
        // coloured noise (first-order filter, ~2 s)
        if (this._dt > 0) this.feedNoise += (this._dt / 2) * (-this.feedNoise) + Math.sqrt(this._dt) * 0.35 * r.gauss();
        return Math.max(0, u.qSet * (1 + this.feedNoise));
      }
      default: return u.qSet;
    }
  }

  qAt(x) { // loading at spatial position x (m)
    const L = this.N * DX;
    let uu = (x - this.P) % L; if (uu < 0) uu += L;
    return this.q[Math.floor(uu / DX) % this.N];
  }

  // Force of the material on the weighbridge (N): integral of q(x)·w(x)·g,
  // w = trapezoidal influence function (1 between weigh idlers, ramp over one spacing on each side).
  bridgeMatterForce() {
    const { bridgePos, idlerSpacing: a, nWeighIdlers: n } = this.p;
    const half = (n - 1) * a / 2;             // half distance between the outer weigh idlers
    const x0 = bridgePos - half - a, x1 = bridgePos + half + a;
    let m = 0;
    for (let x = x0 + DX / 2; x < x1; x += DX) {
      const d = Math.abs(x - bridgePos);
      const w = d <= half ? 1 : Math.max(0, 1 - (d - half) / a);
      m += this.qAt(x) * w * DX;
    }
    return m * G;
  }

  step(dt = DT) {
    const p = this.p, u = this.u, r = this.rand;
    this._dt = dt;
    // scheduled scenario
    while (this.schedIdx < this.schedule.length && this.schedule[this.schedIdx].t <= this.t) {
      const ev = this.schedule[this.schedIdx++];
      if (ev.inputs) this.setInputs(ev.inputs);
      if (ev.action === 'zero') this.startZero();
      if (ev.note) this.log('info', ev.note);
    }

    // ===== 1. PHYSICAL MODEL =====================================================
    const vTarget = u.running ? Math.min(u.vSet, p.vMax) : 0;
    this.vReal += (vTarget - this.vReal) * Math.min(1, dt / p.driveTau);
    if (this.vReal < 1e-4) this.vReal = 0;
    const ds = this.vReal * dt;
    const L = this.N * DX;
    // transport without diffusion: material is fixed in the belt frame (ring of length L)
    const qFeed = this.feedLoad();
    const Pold = this.P;
    this.outRate = 0;
    this.P += ds;
    if (ds > 0) {
      // head discharge: belt section crossing x = L
      const out = this.sweep(L - this.P, L - Pold, 0);
      this.Mdelivered += out * 1e-3;
      this.outRate = out / dt;                        // kg/s discharged at the head
      // loading: section passing under the hopper x = feedPos
      this.sweep(p.feedPos - this.P, p.feedPos - Pold, qFeed);
    }
    const Fm = this.bridgeMatterForce();            // N, material
    const Lw = this.LwPhys();
    const Qreal = Fm / (G * Lw);                    // kg/m, physical belt loading on the weighbridge
    const Dtheo = 3.6 * Qreal * this.vReal;         // t/h
    this.Mtheo += Dtheo / 3600 * dt;
    // total forces on the weighbridge: tare + buildup + material + vibration
    const Fvib = u.vibAmp * (Math.sin(2 * Math.PI * u.vibFreq * this.t) * 0.8 + 0.4 * r.gauss()) * (this.vReal > 0.05 ? 1 : 0.1);
    const Ftot = (this.trueTare() + u.buildup) * G + Fm + Fvib;
    // left/right split: lateral belt offset (material load only)
    const shareL = Math.min(1, Math.max(0, 0.5 + u.misalign / p.beltWidth));
    const Fdead = (this.trueTare() + u.buildup) * G + Fvib;
    const F1 = Fdead / 2 + Fm * shareL;
    const F2 = Fdead / 2 + Fm * (1 - shareL);

    // ===== 2. INSTRUMENT MODEL ==================================================
    const fs = p.cellSens * p.cellExc;                // full-scale mV
    this.zeroBias += u.zeroDrift / 60 * dt;            // kg
    const noise = () => u.cellNoise / 100 * fs * r.gauss();
    const mv1 = (F1 / G + this.zeroBias) / p.cellCap * fs * (1 + u.cell1Gain / 100) + noise();
    const mv2 = u.cell2Fault ? 0.002 * r.gauss() : (F2 / G) / p.cellCap * fs * (1 + u.cell2Gain / 100) + noise();
    // speed sensor: measuring wheel + pulse generator
    const circ = Math.PI * p.wheelDiam;
    const vSensor = this.vReal * (1 - u.slip / 100);
    this.pulseAcc += vSensor / circ * p.ppr * dt;
    let newPulses = Math.floor(this.pulseAcc);
    this.pulseAcc -= newPulses;
    if (u.missPulses > 0) { let k = 0; for (let i = 0; i < newPulses; i++) if (r() >= u.missPulses / 100) k++; newPulses = k; }
    if (u.speedLoss) newPulses = 0;
    this.pulseCount += newPulses;
    this.gateAcc += dt;
    if (this.gateAcc >= p.gateTime - 1e-9) {
      this.freq = this.pulseCount / this.gateAcc;
      this.vMeas = this.freq / p.ppr * circ;
      this.pulseCount = 0; this.gateAcc = 0;
    }

    // ===== 3. CONTROLLER MODEL (functional) =====================================
    const kg1 = mv1 / fs * p.cellCap, kg2 = mv2 / fs * p.cellCap; // scaling
    const gross = kg1 + kg2;                                         // gross kg
    const Qraw = (gross - this.zeroCal) / p.ctrlLw;                  // kg/m
    if (this.Qf === null) this.Qf = Qraw;
    this.Qf += (Qraw - this.Qf) * (p.ctrlTau > 0 ? Math.min(1, dt / p.ctrlTau) : 1);
    const Qcal = this.Qf * p.ctrlSpan;
    // speed used by the calculation
    const speedFault = !!this.alarms.SPEED_LOSS;
    const vUsed = speedFault && p.ctrlFallback ? p.vNom : this.vMeas;
    let Dcalc = 3.6 * Qcal * vUsed;
    if (Qcal < p.ctrlCutoff) Dcalc = 0;                              // low-load cutoff
    if (Dcalc > 0) this.M += Dcalc / 3600 * dt;                       // totalization (positive only)

    // zero calibration in progress (average over ≥ 1 belt revolution)
    if (this.zeroing) {
      const z = this.zeroing;
      z.sum += gross; z.n++; z.t += dt;
      if (z.t >= z.dur) {
        const old = this.zeroCal;
        this.zeroCal = z.sum / z.n;
        this.zeroing = null;
        this.log('info', `Zero completed: tare ${old.toFixed(2)} → ${this.zeroCal.toFixed(2)} kg`);
      }
    }

    // alarms (indicative thresholds = assumptions)
    const vRef = this.vReal;
    this.alarm('SPEED_LOSS', vRef > 0.2 && this.vMeas < 0.5 * vRef, 1.0, 'Speed signal lost or inconsistent');
    const rng1 = mv1 > 1.05 * fs || mv1 < -0.02 * fs, rng2 = mv2 > 1.05 * fs || mv2 < -0.02 * fs;
    this.alarm('LC_RANGE', rng1 || rng2, 0.2, 'Load cell out of range');
    this.alarm('LC_DEAD', mv2 < 0.01 * fs || mv1 < 0.01 * fs, 0.5, 'Load cell signal at zero (broken cable?)');
    const imb = Math.abs(kg1 - kg2) / Math.max(1, Math.abs(kg1 + kg2));
    this.alarm('LC_IMBALANCE', imb > 0.15, 3, 'Left/right imbalance > 15 %');
    this.alarm('FLOW_HIGH', Dcalc > p.ctrlDmax, 1, 'Flow above high threshold');
    const empty = Qreal < 0.05;
    this.alarm('ZERO_DEV', empty && vRef > 0.2 && Math.abs(Qcal) > 0.5 && !this.zeroing, 10, 'Empty-belt zero deviation > 0.5 kg/m');
    this.alarm('BELT_STOP', u.running === false && vRef < 0.05, 0, 'Conveyor stopped', 'info');

    this.t += dt;
    this.s = {
      t: this.t, qFeed,
      F1, F2, Fm, Ftot, Fvib, mv1, mv2, kg1, kg2, gross, fs, freq: this.freq,
      Q_real: Qreal, Q_raw: Qraw, Q_filtered: this.Qf, Q_calibrated: Qcal,
      V_real: this.vReal, V_measured: this.vMeas, V_used: vUsed,
      D_theo: Dtheo, D_calculated: Dcalc,
      M_totalized: this.M, M_theo: this.Mtheo, M_delivered: this.Mdelivered,
      errD: Dcalc - Dtheo, errDrel: Dtheo > 1 ? (Dcalc - Dtheo) / Dtheo * 100 : 0,
      errM: this.M - this.Mtheo, errMrel: this.Mtheo > 1e-3 ? (this.M - this.Mtheo) / this.Mtheo * 100 : 0,
      zeroCal: this.zeroCal, tareTrue: this.trueTare() + u.buildup, Lw, zeroing: !!this.zeroing,
      shareL,
    };
    this.histT += dt;
    if (this.histT >= HIST_DT - 1e-9) { this.histT = 0; this.record(); }
  }

  // sets value v on the belt cells between belt coordinates [ua, ub)
  // and returns the mass (kg) that was there
  sweep(ua, ub, v) {
    const L = this.N * DX;
    let mass = 0;
    const i0 = Math.floor(ua / DX), i1 = Math.floor(ub / DX);
    for (let i = i0; i < i1; i++) {
      const k = ((i % this.N) + this.N) % this.N;
      mass += this.q[k] * DX;
      this.q[k] = v;
    }
    return mass;
  }

  alarm(code, cond, delay, text, level = 'alarm') {
    const T = this.alarmTimers;
    if (cond) {
      T[code] = (T[code] || 0) + this._dt;
      if (!this.alarms[code] && T[code] >= delay) {
        this.alarms[code] = { code, text, level, since: this.t };
        this.log(level, 'RAISED ' + code + ' : ' + text);
      }
    } else {
      T[code] = 0;
      if (this.alarms[code]) {
        this.log('info', 'CLEARED ' + code);
        delete this.alarms[code];
      }
    }
  }

  startZero() {
    const v = Math.max(this.vMeas, 0.1);
    const dur = Math.min(120, Math.max(5, 2 * this.p.convLength / v)); // ≥ 1 belt revolution
    this.zeroing = { sum: 0, n: 0, t: 0, dur };
    this.log('cmd', `Zero started (${dur.toFixed(0)} s, ≈ 1 belt revolution) – belt must be empty`);
  }

  resetTotal() {
    this.M = 0; this.Mtheo = 0; this.Mdelivered = 0;
    this.log('cmd', 'Totalizers reset');
  }

  compute() { this.step(0); this.hist = []; }

  record() {
    const s = this.s;
    this.hist.push({
      t: +s.t.toFixed(2),
      Q_real: s.Q_real, Q_raw: s.Q_raw, Q_calibrated: s.Q_calibrated,
      V_real: s.V_real, V_measured: s.V_measured,
      D_theo: s.D_theo, D_calculated: s.D_calculated,
      M_totalized: s.M_totalized, M_theo: s.M_theo,
      errDrel: s.errDrel, errM: s.errM, errMrel: s.errMrel, mv1: s.mv1, mv2: s.mv2,
      al: Object.keys(this.alarms).filter(k => this.alarms[k].level === 'alarm').join(' '),
      ...(this.recordExtra ? this.recordExtra() : {}),
    });
    if (this.hist.length > HIST_MAX) this.hist.shift();
  }

  // spatial loading profile for 3D rendering: n points from x = 0 to L
  profile(n) {
    const out = new Float32Array(n), L = this.N * DX;
    for (let i = 0; i < n; i++) out[i] = this.qAt((i + 0.5) / n * L);
    return out;
  }

  csv() {
    const cols = ['t', 'Q_real', 'Q_raw', 'Q_calibrated', 'V_real', 'V_measured', 'D_theo', 'D_calculated', 'M_totalized', 'M_theo', 'errDrel', 'errM', 'errMrel', 'mv1', 'mv2'];
    const units = ['s', 'kg/m', 'kg/m', 'kg/m', 'm/s', 'm/s', 't/h', 't/h', 't', 't', '%', 't', '%', 'mV', 'mV'];
    const head = '# SIMULATED DATA - Belt Weigher Digital Twin PoC - seed ' + this.p.seed + '\n' +
      cols.map((c, i) => `${c} [${units[i]}]`).join(';');
    return head + '\n' + this.hist.map(h => cols.map(c => typeof h[c] === 'number' ? +h[c].toFixed(4) : h[c]).join(';')).join('\n');
  }
}

// --- Scenarios SIM-01 … SIM-12 from the specification -----------------------
export const SCENARIOS = [
  { id: 'SIM-01', name: 'Empty conveyor', goal: 'Zero, tare, stability', inputs: { profile: 'empty', cellNoise: 0.02 } },
  { id: 'SIM-02', name: 'Constant load', goal: 'Accuracy and stability', inputs: { profile: 'constant', qSet: 25, cellNoise: 0.02 } },
  { id: 'SIM-03', name: 'Load step changes', goal: 'Response time', inputs: { qSet: 15 }, events: [{ t: 20, inputs: { qSet: 30 }, note: 'Load step 15 → 30 kg/m' }, { t: 60, inputs: { qSet: 10 }, note: 'Load step 30 → 10 kg/m' }] },
  { id: 'SIM-04', name: 'Speed changes', goal: 'Effect on flow rate', inputs: { vSet: 2 }, events: [{ t: 20, inputs: { vSet: 1.2 } }, { t: 50, inputs: { vSet: 3 } }] },
  { id: 'SIM-05', name: 'Irregular load', goal: 'Measurement variability', inputs: { profile: 'irregular', cellNoise: 0.02 } },
  { id: 'SIM-06', name: 'Vibration', goal: 'Noise and filtering', inputs: { vibAmp: 150, vibFreq: 12, cellNoise: 0.1 } },
  { id: 'SIM-07', name: 'Zero drift', goal: 'Flow and totalization error', inputs: { zeroDrift: 0.6 } },
  { id: 'SIM-08', name: 'Speed signal loss', goal: 'Detection and fault behaviour', events: [{ t: 20, inputs: { speedLoss: true }, note: 'Speed sensor signal lost' }, { t: 50, inputs: { speedLoss: false }, note: 'Signal restored' }] },
  { id: 'SIM-09', name: 'Load cell drift', goal: 'Weighing error', events: [{ t: 15, inputs: { cell1Gain: 4 }, note: 'Cell 1 gain +4 %' }, { t: 45, inputs: { cell2Fault: true }, note: 'Cell 2 out of service' }] },
  { id: 'SIM-10', name: 'Belt misalignment', goal: 'Potential effects', inputs: { misalign: 0.12, cell2Gain: -3 }, desc: 'With perfectly matched cells, misalignment has no effect on the sum; an assumed 3 % gain mismatch on cell 2 reveals the effect.' },
  { id: 'SIM-11', name: 'Conveyor stop', goal: 'Flow and totalizer handling', events: [{ t: 20, inputs: { running: false, profile: 'empty' }, note: 'Conveyor and feed stopped' }] },
  { id: 'SIM-12', name: 'Restart', goal: 'Transient and stability', inputs: { running: false }, preload: 25, events: [{ t: 5, inputs: { running: true }, note: 'Restart with loaded belt' }] },
];
