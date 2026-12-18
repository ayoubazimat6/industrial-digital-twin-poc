import test from 'node:test';
import assert from 'node:assert/strict';
import {ASSETS} from './js/data/assets.js';
// Node-only harness. Execute the application layout solver with SVG drawing disabled.
globalThis.document={createElement:()=>({style:{}}),documentElement:{appendChild(){}}};
globalThis.requestAnimationFrame=()=>{};
const {ForceGraph}=await import('./js/ui/graphviz.js');
for(const [width,height] of [[800,156],[1122,213],[1580,874],[1110,737]]){
 test('Fit and glyph clearance at '+width+' x '+height,()=>{
  const graph=Object.assign(Object.create(ForceGraph.prototype),{
   hiddenTypes:new Set(),pos:new Map(),svg:{clientWidth:width,clientHeight:height,isConnected:true},
   render(){},renderChips(){},draw(){},applyState(){}
  });
  for(const mode of ['graph','ego']){
   for(const {tag} of ASSETS){
    graph.setData({mode,focus:tag,depth:1});
    for(let k=0;k<180 && graph.running;k++)graph.tick();
    assert.ok(!graph.running);
    for(const [i,p] of graph.nodes.entries()){
     const x=p.x*graph.k+graph.tx,y=p.y*graph.k+graph.ty,r=p.r*graph.k;
     assert.ok(x>=r&&x<=width-r&&y>=r&&y<=height-r,tag+' / '+p.id);
     for(const q of graph.nodes.slice(i+1))assert.ok(Math.hypot(q.x-p.x,q.y-p.y)>=p.r+q.r,tag+' / '+p.id+' vs '+q.id);
    }
   }
  }
 });
}
