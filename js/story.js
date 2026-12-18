// The film has its own clock and a fresh instance of the same plant.
import {Plant} from './plant.js';
import {DT} from './sim.js';
import {DEMO_DRIFT} from './demo.js';
import {select,store} from './store.js';
export const chapters = [
 [0,'Belt weighing in motion','BS-101'],
 [8,'From the drawing to the load cell','WE-101B'],
 [18,'How the signals reach the controller','JB-101'],
 [30,'From belt loading to mass flow','WIQ-101'],
 [42,'What happens when the zero drifts?','WE-101A'],
 [54,'One system, five connected views','WIQ-101']
];
export class Story {
 constructor(){this.reset()}
 reset(){
  const p=this.plant=new Plant(),u=p.cv1.u;
  p.cv1.preload(u.qSet);p.cv2.preload(u.qSet*u.vSet/p.cv2.u.vSet);p.chute=u.qSet*u.vSet;
  this.steps=0;this.index=0;this.time=0;select(chapters[0][2]);
 }
 seek(seconds){
  if(seconds<this.time)this.reset();
  this.time=Math.min(60,seconds);
  const end=Math.round(this.time/DT);
  while(this.steps<end){
   this.plant.step(DT);this.steps++;
   if(this.steps===2100)this.plant.cv1.setInputs({zeroDrift:DEMO_DRIFT});
   if(this.steps===2700)this.plant.cv1.setInputs({zeroDrift:0});
   if(this.steps===1175)select('WIQ-101');
   if(this.steps===1600)select('SE-101');
   if(this.steps===1750)select('WIQ-101');
   if(this.steps===this.nextStep()){
    this.index++;
    select(chapters[this.index][2]);
   }
  }
  return this.plant;
 }
 nextStep(){return Math.round((chapters[this.index+1]?.[0]??Infinity)/DT)}
 get tag(){return store.state.sel}
}
