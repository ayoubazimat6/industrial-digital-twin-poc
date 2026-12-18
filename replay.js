import {Plant} from './js/plant.js';
import {Demo} from './js/demo.js';
import {DT} from './js/sim.js';
import {defaultInputs,defaultParams} from './js/params.js';
export function run(){
 const P=new Plant(), events=[], snapshots=[];
 const noop=()=>{};
 const demo=new Demo({select:noop,caption:noop,spot:noop,tags:noop,kg:noop,scene:noop,eq:noop,closeEq:noop,props:noop,
 layout:name=>events.push(name), inputs:patch=>P.cv1.setInputs(patch),
 resetPlant(){
 P.cv1.p=defaultParams(); P.cv1.u=defaultInputs(); P.reset(); P.cv2.setInputs({running:true,vSet:2.5});
 const u=P.cv1.u;
 P.cv1.preload(u.qSet); P.cv2.preload(u.qSet*u.vSet/P.cv2.u.vSet); P.chute=u.qSet*u.vSet;
 }});
 demo.start();
 for(let i=1;i<=3000;i++){
 P.step(DT); demo.onStep(DT);
 if([1500,2250,3000].includes(i)){
 const {M_totalized,errDrel,errMrel}=P.cv1.s;
 snapshots.push([M_totalized,errDrel,errMrel]);
 }
 }
 return {snapshots,events,state:demo.state};
}
