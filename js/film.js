import {Scene3D} from './scene3d.js';
import {Story,chapters} from './story.js';
import {ASSET} from './data/assets.js';
import {EDGES,NODE} from './data/graph.js';
import {DEMO_DRIFT} from './demo.js';

const capture=new URLSearchParams(location.search).has('capture');
document.body.innerHTML='<div id="source"></div><canvas id="film" width="1920" height="1080" aria-label="Belt weighing simulation"></canvas><div id="transport"><button id="play">Pause</button><button id="reset">Replay</button><button id="exit">Workspace</button></div>';
document.head.insertAdjacentHTML('beforeend','<style>body{display:grid;place-items:center;height:100vh;overflow:hidden;background:#030915}#source{position:fixed;left:-2500px;width:1920px;height:1080px}#film{position:fixed;inset:0;margin:auto;width:min(100vw,177.7778vh);height:auto}#transport{position:fixed;bottom:2%;right:3%;opacity:0;transition:opacity .25s}#transport:hover,#transport:focus-within,#transport.show{opacity:1}#transport button{background:#132d47;color:white;border:1px solid #426384;padding:10px;cursor:pointer}</style>');
const el=id=>document.getElementById(id);
const film=el('film'),g=film.getContext('2d',{alpha:false}),story=new Story();
const scene=new Scene3D(el('source'));
scene.film=true;scene.ro.disconnect();scene.renderer.setPixelRatio(1);
scene.renderer.shadowMap.autoUpdate=false;scene.renderer.shadowMap.needsUpdate=true;
scene.build(story.plant.cv1.p);scene.controls.enableDamping=false;
scene.controls.enabled=false;
const ink='#f0f7ff',muted='#a9bfd6',cyan='#49dcff',teal='#55e5c4',purple='#c0aaff',blue='#82baff',amber='#ffc16b',bg='#071221',grid='#294560';
const clamp=n=>Math.min(1,Math.max(0,n)),mix=(a,b,t)=>a+(b-a)*t;
function ease(t,a,b){let k=clamp((t-a)/(b-a));return k*k*(3-2*k)}
const pulse=(t,a,b,c,d)=>ease(t,a,b)*(1-ease(t,c,d));
function box(x,y,w,h,fill,r=0,stroke=null,lw=2){
 g.beginPath();g.roundRect(x,y,w,h,r);g.fillStyle=fill;g.fill();
 if(stroke){g.strokeStyle=stroke;g.lineWidth=lw;g.stroke()}
}
function text(s,x,y,size,color=ink,weight=600,align='left',max=1850,font='Segoe UI'){
 g.font=weight+' '+size+'px "'+font+'",sans-serif';g.fillStyle=color;g.textAlign=align;g.textBaseline='middle';g.fillText(s,x,y,max);
}
function line(coords,color=grid,w=3,dashed=false){
 g.beginPath();g.strokeStyle=color;g.lineWidth=w;g.setLineDash(dashed?[12,9]:[]);
 for(let i=0;i<coords.length;i+=2)i?g.lineTo(coords[i],coords[i+1]):g.moveTo(coords[i],coords[i+1]);
 g.stroke();g.setLineDash([]);
}
function dot(x,y,r,fill,stroke=null,w=3){
 g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fillStyle=fill;g.fill();
 if(stroke){g.strokeStyle=stroke;g.lineWidth=w;g.stroke()}
}
function arrow(x,y,angle,color){
 g.save();g.translate(x,y);g.rotate(angle);g.fillStyle=color;g.beginPath();g.moveTo(0,0);g.lineTo(-23,-11);g.lineTo(-23,11);g.fill();g.restore()
}
function fade(a,fn){if(a<=0)return;g.save();g.globalAlpha*=a;fn();g.restore()}
const fixed=(v,n=2)=>v.toFixed(n);
const globalPos=[3,14,21,14,1,-4],station=[13.6,3.5,5.2,10.3,1.35,-.55];
const views=[
 [0,[-1,15,22,14,1,-4]],[1.6,globalPos],[4.3,station],[5.3,[12.5,3.15,4.6,10.2,1.3,-.6]],[7.9,globalPos],
 [10,station],[13.5,[11.4,1.23,2.25,10,1.21,.44]],[15.6,[10.7,1.13,1.98,10,1.2,.43]],[18,globalPos],
 [21,station],[24,[13,3,2,10.5,1.2,-1.8]],[26.7,[11.2,2.1,-.62,10,1.48,-2.25]],[27.6,[10.7,1.9,-.84,10,1.48,-2.25]],[30,globalPos],
 [33,[14.8,1.7,3.4,13,1,.25]],[37,station],[39,station],[42,globalPos],
 [44,[14.8,3.3,2,10,1.2,0]],[47,station],[51,station],[54,globalPos],[60,[8,13,24,14,1,-4]]
];
function camera(t){
 const i=views.findIndex(v=>v[0]>=t),[a,A]=views[Math.max(0,i-1)],[b,B]=views[i];
 const p=A.map((v,j)=>mix(v,B[j],a===b?0:ease(t,a,b)));
 scene.camera.position.set(...p.slice(0,3));scene.controls.target.set(...p.slice(3));scene.tween=null;
}
function physical(t,p,hero){
 if(scene.selected!==story.tag)scene.select(story.tag);
 scene.ring.visible=scene.beam.visible=false;
 const res=hero?1920:1152;
 if(scene.renderer.domElement.width!==res)scene.renderer.setSize(res,res*9/16,false);
 camera(t);scene.clock=t;scene.update(p,0);
}
function renderScene(t,w){
 g.drawImage(scene.renderer.domElement,0,0,1440,810);
 const tag=story.tag,anchor=scene.parts[tag];
 if(!anchor)return;
 const pt=scene.camera.position.clone();
 anchor.updateWorldMatrix(true,true);
 const mesh=anchor.children.find(o=>o.isMesh);
 if(!mesh)return;
 mesh.getWorldPosition(pt);if(tag==='WIQ-101')pt.y+=.20;pt.project(scene.camera);
 const x=(pt.x+1)*720,y=(1-pt.y)*405;
 if(pt.z>1||x<0||x>1440||y<0||y>810)return;
 const left=x>870,dx=left?-1:1,tx=x+dx*116,ty=Math.max(185,Math.min(645,y-128));
 const color=tag==='WE-101A'?amber:cyan;
 const label=tag+'   /   '+({ 'BS-101':'Weighbridge','WE-101B':'Load cell','WE-101A':'Zero drift','WIQ-101':'Integrator','SE-101':'Speed pickup','JB-101':'Junction box'}[tag]||'');
 const len=340,xx=Math.max(16,Math.min(1424-len,tx-(left?len:0)));
 line([x,y,x+dx*55,ty,tx,ty],color,2.5);
 dot(x,y,10,bg,color,4);box(xx,ty-26,len,52,'#071727f5',8,color,2);
 text(label,xx+len/2,ty,24,color,650,'center',len-20);
}
function plate(name,accent){
 box(0,0,1440,810,'#0e2035');
 for(let x=40;x<1440;x+=40)for(let y=130;y<780;y+=40)dot(x,y,1.3,'#203b54');
 box(52,45,8,45,accent,3);text(name,82,66,41);line([52,113,1388,113],grid,2);
}
function drawing(s,t){
 plate('Engineering schematic',cyan);
 const active=story.tag;
 const lineColor='#aec8de';
 box(110,217,1220,72,'#0a192a',36,lineColor,4);
 for(let x=146;x<=1294;x+=1148)dot(x,253,26,bg,lineColor);
 text('CV-101',115,168,34,ink);
 text('BS-101   /   Weighbridge',515,168,32,cyan,650,'center');
 line([248,242,1180,242],teal,4);arrow(1180,242,0,teal);
 line([295,289,343,331,690,331,737,289],lineColor,5);
 for(const [tag,x,val] of [['WE-101A',345,s.mv1],['WE-101B',690,s.mv2],['SE-101',1110,s.V_measured]]){
  const c=active===tag?cyan:lineColor;
  line([x,tag==='SE-101'?289:331,x,368],c,4);
  dot(x,425,57,'#102c44',c,4);
  text(tag.split('-')[0],x,402,28,c,700,'center');text(tag.split('-')[1],x,441,28,c,700,'center');
  text(fixed(val,3)+(tag==='SE-101'?' m/s':' mV'),x,516,30,teal,600,'center');
 }
 line([288,425,208,425,208,600,428,600],teal,3,true);
 line([747,425,795,425,795,572,607,572],teal,3,true);
 box(428,553,179,78,bg,5,active==='JB-101'?cyan:lineColor,3);text('JB-101',517,591,32,ink,650,'center');
 line([517,631,517,681,877,681],teal,3,true);arrow(877,681,0,teal);
 line([1167,425,1240,425,1240,681,1130,681],teal,3,true);arrow(1130,681,Math.PI,teal);
 box(878,619,251,94,bg,5,active==='WIQ-101'?cyan:lineColor,3);text('WIQ-101',1003,650,32,ink,700,'center');text('Integrator',1003,688,25,muted,500,'center');
 text('Illustrative Engineering Schematic — Not an As-Built Drawing',720,764,28,muted,500,'center');
}
function semantic(s,t){
 plate('Knowledge graph',purple);
 const rows={'WE-101B':[171,302],'JB-101':[690,302],'WIQ-101':[1240,302],'SE-101':[690,610],'v:f':[171,610],'c:D':[1240,610]};
 const links=[['WE-101B','JB-101'],['JB-101','WIQ-101'],['SE-101','v:f'],['SE-101','WIQ-101'],['WIQ-101','c:D']];
 for(const [a,b] of links){
  const e=EDGES.find(l=>l.from===a&&l.to===b);
  if(!e)throw Error(a+' to '+b);
  let [x,y]=rows[a],[u,v]=rows[b],ang=Math.atan2(v-y,u-x);
  const col=story.tag===a||story.tag===b?cyan:'#7394b7';
  if(a==='SE-101'&&b==='WIQ-101'){
   line([x,y-90,x,466,1090,466,1169,370],col,4);arrow(1169,370,-.88,col);
   text(e.rel,895,435,26,col,650,'center',383);continue;
  }
  const X=u-95*Math.cos(ang),Y=v-95*Math.sin(ang);
  line([x,y,X,Y],col,4);arrow(X,Y,ang,col);
  if(y===v)text(e.rel,(x+u)/2,y-31,26,col,650,'center',Math.abs(u-x)-195);
  else text(e.rel,x+18,469,22,col,650,'left',146);
 }
 for(const [id,[x,y]] of Object.entries(rows)){
  const n=NODE[id],sel=id===story.tag;
  const c=sel?cyan:n.type==='calc'?blue:n.type==='var'||n.type==='instrument'?teal:n.type==='controller'?purple:'#9bb9e2';
  if(sel)dot(x,y,102,'#14354a',c,2);
  dot(x,y,89,'#122945',c,4);text(n.label,x,y-13,31,c,700,'center',161);
  text(({'WE-101B':'Load cell','SE-101':'Speed','JB-101':'Junction','WIQ-101':'Controller','v:f':'Pulses','c:D':'Flow'})[id],x,y+24,22,ink,500,'center');
 }
 text('SE-101    '+fixed(s.freq,1)+' Hz',60,758,30,teal);
 text('WIQ-101    '+fixed(s.D_calculated,1)+' t/h',1376,758,30,blue,600,'right');
}
function model(s,t){
 plate('Mass flow   /   WIQ-101',blue);
 text('Fundamental relationship',720,168,32,muted,500,'center');
 text('D = 3.6 × Q × V',720,280,103,ink,500,'center',1310,'Cambria Math');
 for(const [i,k,label,value,c] of [[0,'Q','Calibrated loading',fixed(s.Q_calibrated,2)+' kg/m',blue],[1,'V','Measured speed',fixed(s.V_used,3)+' m/s',teal],[2,'D','Calculated flow',fixed(s.D_calculated,1)+' t/h',cyan]]){
  let x=56+i*451;box(x,387,425,173,'#132d46',16,story.tag==='SE-101'&&i===1?cyan:grid);
  text(k+'   /   '+label,x+212,432,28,muted,600,'center');text(value,x+212,502,54,c,700,'center');
 }
 text('M = ∫ D dt / 3600',75,650,48,ink,500,'left',620,'Cambria Math');
 text('Totalized   '+fixed(s.M_totalized,3)+' t',1362,650,47,blue,650,'right');
 text('Time in seconds    ·    Illustrative Physics-Based Model — Not Site-Validated',720,757,27,muted,500,'center');
}
function trends(s,t,p){
 plate('Measurement error   /   % of reference',amber);
 const origin=t<42?0:36;
 const hist=p.cv1.hist.filter(h=>h.t>=origin-1e-6),x=a=>118+(a-origin)*1236/(60-origin),y=v=>548-v*78;
 const diff=1000*(s.M_totalized-s.M_theo);
 text('Flow   '+fixed(s.errDrel)+'%',110,177,36,amber);text('Total mass   '+fixed(s.errMrel)+'%',610,177,36,cyan);
 for(let v=0;v<=4;v++){
  line([118,y(v),1354,y(v)],grid,2);text(v+'%',92,y(v),26,muted,500,'right')
 }
 for(let v=origin;v<=60;v+=origin?6:12)text(v+' s',x(v),628,27,muted,500,'center');
 if(t>=42)line([x(42),221,x(42),598],amber,2,true);if(t>=42)text('Drift starts',x(42)+15,261,26,amber);
 for(const [key,c] of [['errDrel',amber],['errMrel',cyan]]){
  if(!hist.length)continue;
  line(hist.flatMap(h=>[x(h.t),y(h[key])]),c,5);
  dot(x(hist.at(-1).t),y(hist.at(-1)[key]),8,c);
 }
 text('Load cell offset   +'+fixed(p.cv1.zeroBias)+' kg',68,705,33,amber);
 text('Mass difference   '+(diff>=0?'+':'')+fixed(diff,1)+' kg',1365,705,33,cyan,600,'right');
 text('Calculated versus simulated reference   /   0.2 s samples',69,764,25,muted,500);
}

const panels=[
 [drawing,[40,686,548],[8,9.7,12.7,14.5]],
 [semantic,[1188,123,692],[18,20,25,27]],
 [model,[1188,531,692],[30,32,39,41.8]],
 [trends,[606,686,548],[44,46,52.6,54.5]]
];
function panel([fn,rect,range],z,s,t,p){
 const width=mix(rect[2],1552,z),x=mix(rect[0],184,z),y=mix(rect[1],113,z);
 g.save();g.translate(x,y);g.scale(width/1440,width/1440);
 g.beginPath();g.roundRect(0,0,1440,810,20);g.clip();
 if(fn===semantic){
  const k=pulse(t,20,21.6,23.3,25)*.028;
  const cx=mix(692,860,ease(t,22.5,24.4));
  g.translate(cx,315);g.scale(1+k,1+k);g.translate(-cx,-315);
 }
 fn(s,t,p);
 g.restore();
 box(x,y,width,width*9/16,'transparent',14,grid,2);
}
function integrated(t,p){
 let s=p.cv1.s;
 const focus=panels.map(a=>pulse(t,...a[2])),zoom=Math.max(...focus);
 const hero=Math.max(1-ease(t,6.65,8),pulse(t,13.2,14.7,16.1,18),pulse(t,25.5,27,28,30),pulse(t,40.7,42,43.25,45.5));
 const active=focus.indexOf(zoom);
 if(zoom<1)physical(t,p,hero>.05);
 box(0,0,1920,1080,bg);
 if(zoom<1){
  fade((1-hero)*(1-zoom),()=>{
   panels.forEach((item,i)=>{if(i!==active||zoom===0)panel(item,0,s,t,p)});
  });
  fade(1-zoom,()=>{
   const x=mix(40,0,hero),y=mix(123,0,hero),w=mix(1114,1920,hero);
   g.save();g.translate(x,y);g.scale(w/1440,w/1440);g.beginPath();g.roundRect(0,0,1440,810,15);g.clip();
   renderScene(t,w);g.restore();
   if(hero>.01){
    const grad=g.createLinearGradient(0,0,0,1080);
    grad.addColorStop(0,'#03101ff2');grad.addColorStop(.23,'#03101f00');grad.addColorStop(.7,'#03101f00');grad.addColorStop(1,'#03101ff5');
    fade(hero,()=>box(0,0,1920,1080,grad));
   }
  });
 }
 if(zoom>0)panel(panels[active],zoom,s,t,p);
 const end=ease(t,56.3,57.6);
 fade(1-end,()=>{
  const idx=story.index,chapter=chapters[idx];
  text('0'+(idx+1)+'  /  06',44,60,27,idx===4?amber:cyan,650);
  text(chapter[1],195,57,44,ink,650,'left',1190);
  let caption= t<3?'CV-101    /    Material moves from the hopper to the transfer chute.':
   t<8?'BS-101    /    Two load cells support the weighbridge.':
   t<13?'WE-101B    /    Follow the signal through JB-101 to WIQ-101.':
   t<18?'WE-101B    /    Right load cell     '+fixed(s.mv2,3)+' mV':
   t<23.5?'JB-101    /    Two load cells feed one junction box.':
   t<30?'WIQ-101    /    The controller combines loading and speed.':
   t<35?'SE-101    /    Wheel pulses give belt speed in metres per second.':
   t<42?'WIQ-101    /    Integrating flow over time gives total mass.':
   t<46?'WE-101A    /    Accelerated zero drift of +'+DEMO_DRIFT+' kg/min starts at 42 s.':
   t<54?'Loading   '+fixed(s.Q_calibrated)+' kg/m      →      Flow   '+fixed(s.D_calculated,1)+' t/h      →      Total   '+fixed(s.M_totalized,3)+' t':
   'Drift stopped at 54 s. The +2.00 kg offset remains.';
  text(caption,46,1022,33,idx===4?amber:ink,550,'left',1470);
  text(fixed(t,1)+' s',1872,1022,31,muted,600,'right');
 });
 fade(end,()=>{
  box(0,0,1920,1080,'#04101dd9');
  text('Industrial Digital Twin — Engineering-Driven Proof of Concept',960,528,60,ink,650,'center',1750);
  box(830,610,260,5,cyan,2);
 });
 dot(1430,58,7,teal);text('Digital Twin PoC | Simulated Data',1872,57,26,ink,600,'right',425);
 box(0,1075,1920*t/60,5,cyan);
}
let time=0,playing=!capture,last=performance.now();
function draw(t){const p=story.seek(t);integrated(t,p);time=t}
const controls=el('transport');
let hide;
function show(){
 controls.classList.add('show');clearTimeout(hide);
 if(playing)hide=setTimeout(()=>controls.classList.remove('show'),1600);
 el('play').textContent=playing?'Pause':'Play';
}
function toggle(){if(time>=60)time=0;playing=!playing;last=performance.now();show()}
el('play').onclick=toggle;
el('exit').onclick=()=>location.assign(location.pathname);
el('reset').onclick=()=>{time=0;playing=true;last=performance.now();show()};
film.onclick=toggle;
window.onpointermove=show;
window.onkeydown=e=>{
 if(e.key==='Escape')el('exit').click();
 if(e.code==='Space'){e.preventDefault();toggle()}
 if(e.key==='r'||e.key==='R')el('reset').click();
};
function tick(now){
 if(playing){
  draw(Math.min(60,time+Math.min(.1,(now-last)/1000)));
  if(time>=60){playing=false;show()}
 }
 last=now;requestAnimationFrame(tick);
}
draw(0);
if(capture){
 controls.hidden=true;
 window.renderFrame=(frame)=>{
  draw(frame/30);
  return film.toDataURL('image/jpeg',.96).split(',')[1]
 };
}else{last=performance.now();requestAnimationFrame(tick)}


