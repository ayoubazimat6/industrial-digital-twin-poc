const presets = {
  Balanced: [67, 30, 46, 24, 50, 50],
  'Graph focus': [72, 60, 25, 15, 50, 50],
  '3D focus': [71, 21, 59, 20, 51, 49],
  'Model focus': [50, 28, 44, 28, 70, 30]
};
const key = 'twin.layout.v1';
const $ = id => document.getElementById(id);
const ws = $('ws'), menu = $('layouts');
const columns = [['pKG','pStage','pPID'], ['pEq','pTrends']];
const stacks = columns.map(() => Object.assign(document.createElement('div'), {className:'stack'}));
const compact = matchMedia('(max-width:1100px)');
let sizes = read(), section, max, folded = new Set();
function read(){
  try {
    const v = JSON.parse(localStorage.getItem(key));
    if(Array.isArray(v) && v.length===6 && v.every(n=>Number.isFinite(n)&&n>0&&n<101)) return v;
  } catch {}
  return [...presets.Balanced];
}
const presenting = () => document.body.classList.contains('present');
function save(){
  if (!presenting()) try { localStorage.setItem(key, JSON.stringify(sizes)); } catch {}
}
function controls(panel){
  let head = panel.querySelector(':scope > .ph');
  if(!head){
    head = document.createElement('div');
    head.className='ph';
    head.innerHTML='<h2>Asset inspector</h2>';
    panel.prepend(head);
  }
  if(!head.querySelector('.windowTools')){
    head.insertAdjacentHTML('beforeend','<div class="windowTools"><button class="ib sm" data-fold></button><button class="ib sm" data-max></button></div>');
  }
  for (const [attr,label,icon] of [
    ['fold', folded.has(panel.id)?'Expand':'Collapse',folded.has(panel.id)?'+':'−'],
    ['max',max===panel?'Restore':'Maximize',max===panel?'⧉':'⛶']
  ]){
    const b=head.querySelector('[data-'+attr+']');
    b.title=label; b.setAttribute('aria-label',label+' '+head.querySelector('h2').textContent.trim());
    b.textContent=icon;
  }
}
function refresh(){
  for(const p of ws.querySelectorAll('.panel')){
    p.classList.toggle('folded',folded.has(p.id));
    p.classList.toggle('maximized',max===p);
    controls(p);
  }
  ws.classList.toggle('reflow',section!=='engineering' && folded.size>0);
  document.body.classList.toggle('expanded',!!max);
  arrange();
}
export function restore(){
  if(max){max=null;refresh()}
}
ws.addEventListener('click',e=>{
  const b=e.target.closest('[data-fold],[data-max]');
  if(!b)return;
  const p=b.closest('.panel');
  if(b.hasAttribute('data-max')){
    max=max===p?null:p; folded.delete(p.id);
  }else{
    max=null;
    if(!folded.delete(p.id))folded.add(p.id);
  }
  refresh();
});
// Each separator stores the proportions of its two adjacent open panels.
function separator(col){
  const bar=document.createElement('div'), vertical=col<0;
  bar.className='split '+(vertical?'vertical':'horizontal');
  bar.tabIndex=0;
  bar.setAttribute('role','separator');
  bar.setAttribute('aria-orientation',vertical?'vertical':'horizontal');
  bar.setAttribute('aria-label',vertical?'Resize columns':'Resize panels');
  bar.title='Drag or use arrow keys · Double-click to reset';
  let drag;
  const coord=e=>vertical?e.clientX:e.clientY;
  function begin(){
    const [a,b]=bar.pair;
    const length=vertical?'offsetWidth':'offsetHeight';
    const x=bar.previousElementSibling[length], y=bar.nextElementSibling[length];
    return {a,b,x,total:x+y,sum:vertical?100:sizes[a]+sizes[b]};
  }
  function move({a,b,x,total,sum},delta){
    const min=vertical?440:132, end=vertical?350:132;
    const value=Math.max(min,Math.min(total-end,x+delta));
    sizes[a]=sum*value/total;
    if(!vertical) sizes[b]=sum-sizes[a];
    arrange();
  }
  bar.onpointerdown=e=>{
    if(e.button!==0)return;
    bar.setPointerCapture(e.pointerId);
    drag={...begin(),start:coord(e)};
  };
  bar.onpointermove=e=>{if(drag)move(drag,coord(e)-drag.start)};
  bar.onlostpointercapture=()=>{drag=null;save()};
  bar.onkeydown=e=>{
    const keys=vertical?['ArrowLeft','ArrowRight']:['ArrowUp','ArrowDown'];
    if(!keys.includes(e.key))return;
    e.preventDefault(); move(begin(),keys[0]===e.key?-12:12);save();
  };
  bar.ondblclick=()=>{
    const [a,b]=bar.pair, d=presets.Balanced;
    if(vertical)sizes[0]=d[0];
    else {
      const sum=sizes[a]+sizes[b];
      sizes[a]=sum*d[a]/(d[a]+d[b]);sizes[b]=sum-sizes[a];
    }
    save();arrange();
  };
  return bar;
}
const divider=separator(-1);
divider.pair=[0,0];
const bars=columns.map((ids,i)=>ids.slice(1).map(()=>separator(i)));
function arrange(){
  if(section!=='engineering')return;
  ws.style.gridTemplateColumns='minmax(440px,'+sizes[0]+'fr) 10px minmax(350px,'+(100-sizes[0])+'fr)';
  divider.setAttribute('aria-valuenow',Math.round(sizes[0]));
  columns.forEach((ids,i)=>{
    const stack=stacks[i], tracks=[];
    const open=ids.filter(id=>!folded.has(id)), closed=ids.filter(id=>folded.has(id));
    const index=id=>ids.indexOf(id)+(i?4:1);
    const nodes=[];
    for(const id of closed){nodes.push($(id));tracks.push('48px')}
    open.forEach((id,j)=>{
      if(j){
        const bar=bars[i][j-1],a=index(open[j-1]),b=index(id);
        bar.pair=[a,b];
        bar.setAttribute('aria-valuenow',Math.round(100*sizes[a]/(sizes[a]+sizes[b])));
        nodes.push(bar);tracks.push('10px');
      }
      nodes.push($(id));tracks.push('minmax(132px,'+sizes[index(id)]+'fr)');
    });
    if(nodes.length!==stack.children.length||nodes.some((n,k)=>stack.children[k]!==n))stack.replaceChildren(...nodes);
    stack.style.gridTemplateRows=tracks.join(' ');
  });
}
export function mount(name){
  section=name;max=null;folded.clear();
  if(stacks[0].isConnected){
    for(const id of columns.flat())ws.append($(id));
    stacks.forEach(s=>s.remove());divider.remove();
  }
  menu.hidden=name!=='engineering';
  if(name==='engineering'){
    ws.style.gridTemplateAreas='none'; ws.style.gridTemplateRows='minmax(0,1fr)';
    columns.flat().forEach(id=>$(id).style.gridArea='auto');
    ws.append(stacks[0],divider,stacks[1]);
  }
  refresh();
}
export function preset(name){
  sizes=name?[...presets[name]]:read();
  max=null;folded.clear();
  ws.classList.add('changing');
  clearTimeout(preset.timer);
  preset.timer=setTimeout(()=>ws.classList.remove('changing'),410);
  refresh();
}
menu.onchange=()=>{ if(menu.value==='guided'){menu.value='Layout';document.dispatchEvent(new Event('guided'));return}
  preset(menu.value==='reset'?'Balanced':menu.value);
  save();menu.selectedIndex=1;
};
new MutationObserver(()=>controls($('pInsp'))).observe($('pInsp'),{childList:true});
compact.addEventListener('change',arrange);



