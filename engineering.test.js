import test from 'node:test';
import assert from 'node:assert/strict';
import {ASSET,ASSETS} from './js/data/assets.js';
import {NODE,NODES,EDGES,REL} from './js/data/graph.js';
import {EQUATIONS} from './js/data/equations.js';
import {Story,chapters} from './js/story.js';
import {DT,G} from './js/sim.js';
const close=(actual,expected,tol=1e-8)=>assert.ok(Math.abs(actual-expected)<tol,actual+' vs '+expected);
test('Equipment IDs and metadata references',()=>{
 assert.equal(Object.keys(ASSET).length,15);
 for(const a of ASSETS){
  for(const ref of a.related)assert.ok(ASSET[ref],ref);
  assert.ok(NODE[a.tag]);assert.ok(a.fn);
 }
});
test('Graph has no dangling, isolated or duplicate nodes or edges',()=>{
 assert.equal(Object.keys(NODE).length,NODES.length);
 assert.equal(new Set(EDGES.map(e=>JSON.stringify(e))).size,EDGES.length);
 for(const e of EDGES)assert.ok(NODE[e.from]&&NODE[e.to]&&REL[e.rel]&&e.from!==e.to);
 for(const n of NODES)assert.ok(EDGES.some(e=>e.to===n.id||e.from===n.id));
});
test('Equations reference known assets and quantities',()=>{
 const p=new Story().seek(45);
 for(const e of EQUATIONS){
  for(const tag of e.tags)assert.ok(ASSET[tag],tag);
  for(const id of e.nodes)assert.ok(NODE[id],id);
  assert.doesNotMatch(e.live(p),/NaN|undefined|Infinity/);
 }
});
test('Narrative boundaries and persistent offset',()=>{
 const film=new Story();
 for(const [i,[time,,tag]] of chapters.entries()){
  film.seek(time);assert.equal(film.index,i);assert.equal(film.tag,tag);
 }
 close(film.plant.cv1.zeroBias,2);
 close(film.seek(60).cv1.zeroBias,2);
 assert.equal(film.plant.cv1.u.zeroDrift,0);
});
test('Load, force, speed, calculated flow and integral over all 3000 steps',()=>{
 const film=new Story();let M=0;
 for(let i=1;i<=3000;i++){
  const p=film.seek(i*DT),s=p.cv1.s;
  close(s.F1+s.F2,s.Ftot);
  close(s.Fm/G/s.Lw,s.Q_real);
  close(s.V_measured,s.V_used);
  close(3.6*s.Q_calibrated*s.V_used,s.D_calculated);
  close(3.6*s.Q_real*s.V_real,s.D_theo);
  M+=s.D_calculated*DT/3600;close(s.M_totalized,M);
 }
});
test('Two film replays give identical 300-sample histories',()=>{
 const a=new Story(),h=a.seek(60).cv1.hist;
 assert.equal(h.length,300);
 a.seek(0);assert.deepEqual(a.seek(60).cv1.hist,h);
});
test('Frame-independent simulated bias and final reference difference',()=>{
 const film=new Story();
 close(film.seek(42).cv1.zeroBias,0);
 close(film.seek(45).cv1.zeroBias,.5);
 close(film.seek(54).cv1.zeroBias,2);
 const s=film.seek(60).cv1.s;
 close(s.M_theo,3);
 close(s.M_totalized,3.017508114976612);
 close(s.errMrel,100*(s.M_totalized-s.M_theo)/s.M_theo);
});

