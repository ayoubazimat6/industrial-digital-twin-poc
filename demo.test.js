import {test} from 'node:test';
import assert from 'node:assert/strict';
import {run} from './replay.js';
import {DT} from './js/sim.js';
// Reference values captured from the unmodified simulation and original cues.
const expected=[
  [1.499993982907459,-0.450782789373493,-0.0004011394987883361],
  [2.2502527018134457,0.6160420969448358,0.011231191714995639],
  [3.0180729837478197,3.7400115846538107,0.6024327916015119]
];
const first=run(),second=run();
test('20 ms simulation step',()=>assert.equal(DT,0.02));
test('demo completes after 3000 steps',()=>assert.equal(first.state,'done'));
test('repeatable simulation',()=>assert.deepEqual(second.snapshots,first.snapshots));
test('repeatable chapter layouts',()=>assert.deepEqual(second.events,first.events));
test('preset order',()=>assert.deepEqual(first.events,['3D focus','Graph focus','Balanced','Model focus','Balanced','3D focus']));
expected.forEach((row,i)=>row.forEach((value,j)=>{
  test([30,45,60][i]+' s · '+['mass','flow error','mass error'][j],()=>{
    assert.ok(Math.abs(first.snapshots[i][j]-value)<1e-9);
  });
}));
