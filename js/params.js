// Belt-weigher Digital Twin parameters (PoC).
// status: 'H' = simulation assumption (not confirmed on site)
//         'C' = confirmed value (none yet: to be filled in after a field survey)
// Every value can be edited from the Assumptions table in the application.

export const PARAM_DEFS = [
  // --- Conveyor -----------------------------------------------------------
  { key: 'convLength', group: 'Conveyor', label: 'Pulley centre distance', unit: 'm', value: 24, min: 12, max: 60, step: 1, status: 'H', note: 'Actual length to be taken from drawings.' },
  { key: 'beltWidth', group: 'Conveyor', label: 'Belt width', unit: 'm', value: 1.0, min: 0.5, max: 2.0, step: 0.1, status: 'H', note: 'Actual width to be surveyed.' },
  { key: 'beltMass', group: 'Conveyor', label: 'Belt mass per metre', unit: 'kg/m', value: 18, min: 5, max: 60, step: 1, status: 'H', note: 'Depends on belt type (datasheet).' },
  { key: 'idlerSpacing', group: 'Conveyor', label: 'Idler spacing', unit: 'm', value: 1.2, min: 0.6, max: 2.0, step: 0.1, status: 'H', note: 'Spacing at the weighing station.' },
  { key: 'feedPos', group: 'Conveyor', label: 'Feed point position', unit: 'm', value: 2, min: 1, max: 10, step: 0.5, status: 'H', note: 'Distance from the tail pulley.' },
  { key: 'bridgePos', group: 'Conveyor', label: 'Weighing station position', unit: 'm', value: 10, min: 4, max: 40, step: 0.5, status: 'H', note: 'Distance from the tail pulley.' },
  { key: 'vMax', group: 'Conveyor', label: 'Maximum speed', unit: 'm/s', value: 3.5, min: 1, max: 6, step: 0.1, status: 'H', note: 'Nominal and maximum speed to be confirmed.' },
  { key: 'driveTau', group: 'Conveyor', label: 'Drive time constant', unit: 's', value: 3, min: 0.5, max: 15, step: 0.5, status: 'H', note: 'Motor/VSD ramp, to be identified.' },

  // --- Weighbridge ---------------------------------------------------------
  { key: 'nWeighIdlers', group: 'Weighbridge', label: 'Number of weigh idlers', unit: '', value: 2, min: 1, max: 4, step: 1, status: 'H', note: 'Number of weigh idler sets to be confirmed.' },
  { key: 'bridgeDead', group: 'Weighbridge', label: 'Weighbridge dead load (frame + idlers)', unit: 'kg', value: 80, min: 10, max: 300, step: 5, status: 'H', note: 'Compensated by tare (zero).' },

  // --- Load cells --------------------------------------------------
  { key: 'cellCap', group: 'Load cells', label: 'Rated capacity per cell', unit: 'kg', value: 200, min: 50, max: 1000, step: 10, status: 'H', note: '2 cells assumed (left / right). Make and model to be surveyed.' },
  { key: 'cellSens', group: 'Load cells', label: 'Sensitivity', unit: 'mV/V', value: 2.0, min: 1, max: 3, step: 0.1, status: 'H', note: 'Typical value, datasheet to be obtained.' },
  { key: 'cellExc', group: 'Load cells', label: 'Excitation voltage', unit: 'V', value: 10, min: 5, max: 15, step: 0.5, status: 'H', note: 'To be checked on the wiring diagram.' },

  // --- Speed sensor --------------------------------------------------
  { key: 'wheelDiam', group: 'Speed sensor', label: 'Measuring wheel diameter', unit: 'm', value: 0.15, min: 0.05, max: 0.5, step: 0.01, status: 'H', note: 'Actual type unknown: wheel + pulse generator assumed.' },
  { key: 'ppr', group: 'Speed sensor', label: 'Pulses per revolution', unit: 'p/rev', value: 200, min: 10, max: 2000, step: 10, status: 'H', note: 'Resolution to be surveyed.' },
  { key: 'gateTime', group: 'Speed sensor', label: 'Counting gate time', unit: 's', value: 0.2, min: 0.05, max: 1, step: 0.05, status: 'H', note: 'Modelling choice, not a documented manufacturer parameter.' },

  // --- Controller (external functional model) -----------------------------
  { key: 'ctrlLw', group: 'Controller (model)', label: 'Configured effective weighing length', unit: 'm', value: 2.4, min: 0.5, max: 6, step: 0.05, status: 'H', note: 'Must match the actual geometry (here n × spacing). A mismatch causes a flow error.' },
  { key: 'ctrlTau', group: 'Controller (model)', label: 'Load filter time constant', unit: 's', value: 1.5, min: 0, max: 10, step: 0.1, status: 'H', note: 'First-order low-pass filter. The real controller algorithm is not reproduced.' },
  { key: 'ctrlSpan', group: 'Controller (model)', label: 'Calibration factor (span)', unit: '', value: 1.0, min: 0.8, max: 1.2, step: 0.001, status: 'H', note: 'Correction from a calibration.' },
  { key: 'ctrlCutoff', group: 'Controller (model)', label: 'Low-load cutoff', unit: 'kg/m', value: 0.5, min: 0, max: 5, step: 0.1, status: 'H', note: 'Below this, flow is forced to 0.' },
  { key: 'ctrlDmax', group: 'Controller (model)', label: 'High-flow alarm threshold', unit: 't/h', value: 300, min: 50, max: 2000, step: 10, status: 'H', note: 'Indicative threshold, no manufacturer value.' },
  { key: 'ctrlFallback', group: 'Controller (model)', label: 'Fallback speed on sensor loss (0/1)', unit: '', value: 0, min: 0, max: 1, step: 1, status: 'H', note: 'Real controller behaviour to be checked in its manual.' },
  { key: 'vNom', group: 'Controller (model)', label: 'Nominal speed (fallback)', unit: 'm/s', value: 2.0, min: 0.5, max: 5, step: 0.1, status: 'H', note: 'Used only when the fallback speed is enabled.' },

  // --- Material --------------------------------------------------------------
  { key: 'density', group: 'Material', label: 'Bulk density', unit: 't/m³', value: 1.0, min: 0.5, max: 2.0, step: 0.05, status: 'H', note: 'Used only for the 3D rendering of the material.' },

  // --- Simulation -----------------------------------------------------------
  { key: 'seed', group: 'Simulation', label: 'Random seed (replay)', unit: '', value: 1234, min: 1, max: 999999, step: 1, status: 'H', note: 'Same seed + same scenario = same result.' },
];

export function defaultParams() {
  const p = {};
  for (const d of PARAM_DEFS) p[d.key] = d.value;
  return p;
}

// Commands and perturbations (set by the simulator operator)
export function defaultInputs() {
  return {
    vSet: 2.0,        // speed setpoint, m/s
    qSet: 25,         // belt loading at the feed point, kg/m
    profile: 'constant', // constant | ramp | sine | lumps | irregular | empty | external
    qExt: 0,          // loading imposed by an upstream conveyor (external profile), kg/m
    running: true,    // conveyor running
    // perturbations
    vibAmp: 0,        // N, vibration amplitude on the weighbridge
    vibFreq: 12,      // Hz
    cellNoise: 0,     // % of full scale (standard deviation)
    zeroDrift: 0,     // kg/min, zero drift (cell 1)
    cell1Gain: 0,     // %, cell 1 gain error
    cell2Gain: 0,     // %, cell 2 gain error
    cell2Fault: false,// cell 2 out of service (signal 0)
    buildup: 0,       // kg, material buildup on the weighbridge
    misalign: 0,      // m, lateral belt offset
    slip: 0,          // %, measuring wheel slip
    missPulses: 0,    // %, missed pulses
    speedLoss: false, // total loss of the speed signal
  };
}
