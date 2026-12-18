// Interactive knowledge graph in a graph-browser style (Neo4j Browser-like):
// force-directed layout, nodes coloured by label with the caption inside, named arrows,
// drag and drop, zoom / pan, label filters and a node context panel.
// Plain SVG rendering, no external library. The graph lives in memory (no graph database).
import { NODES, EDGES, NODE, TYPE_LABEL, REL, signalsOf } from '../data/graph.js';
import { ASSET } from '../data/assets.js';
import { EQUATIONS } from '../data/equations.js';
import { esc } from './util.js';

export const GCOL = {asset:'#9bb9e2',instrument:'#50dfbf',controller:'#b9a5ff',var:'#42dcff',calc:'#79b6ff'};
const RAD = {asset:31,instrument:32,controller:35,var:24,calc:25};
const LBL = {asset:'Equipment',instrument:'Instrument',controller:'Controller',var:'Quantity',calc:'Calculation'};
// Process, measurement and computation lanes guide the force layout.
const lanes=[
 ['HO-101','CV-101','CH-102','CV-102','SE-102'],
 ['M-101','BS-101','SE-101','M-102','MCC-100'],
 ['WE-101A','JB-101','WE-101B','v:f','PNL-101'],
 ['v:FA','v:mV','v:FB','v:V','WIQ-101'],
 [null,'v:F','c:Q','c:D','c:M']
];
const seeds=new Map();
lanes.forEach((row,j)=>row.forEach((id,i)=>seeds.set(id,[(i-2)*245,(j-2)*152])));
const NS = 'http://www.w3.org/2000/svg';
const relType = r => r;
const caption = n => {
  if (ASSET[n.id]) return [n.label];
  const w = n.label.split(/[ _]/); const lines = [''];
  for (const x of w) { if ((lines.at(-1) + ' ' + x).trim().length > 11 && lines.at(-1)) lines.push(x); else lines[lines.length - 1] = (lines.at(-1) + ' ' + x).trim(); }
  return lines.slice(0, 3).map(l => l.length > 12 ? l.slice(0, 11) + '…' : l);
};

export class ForceGraph {
  constructor(el, { onPick, live, onEq } = {}) {
    this.el = el; this.onPick = onPick; this.live = live; this.onEq = onEq;
    this.pos = new Map();            // positions kept between views
    this.hiddenTypes = new Set();
    this.k = 1; this.tx = 0; this.ty = 0;
    this.active = new Set();
    el.innerHTML = `<svg class="fg"><defs><marker id="fga" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,1L10,5L0,9z" fill="#8a98b5"/></marker>
      <marker id="fgah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,1L10,5L0,9z" fill="#42dcff"/></marker></defs>
      <g class="vp"><g class="fe-l"></g><g class="fn-l"></g></g></svg>
      <div class="fg-tools"><details><summary>Legend</summary><div class="fg-chips"></div></details><button class="ib sm" data-fg="in" title="Zoom in">+</button><button class="ib sm" data-fg="out" title="Zoom out">−</button><button class="ib sm" data-fg="fit" title="Fit to view">⤢</button><button class="ib sm" data-fg="relayout" title="Re-run layout">↻</button></div>
      <div class="grip" role="separator" aria-label="Drawer width" aria-orientation="vertical" tabindex="0"></div><div class="fg-props" hidden></div>`;
    this.svg = el.querySelector('svg'); this.vp = el.querySelector('.vp');
    this.gE = el.querySelector('.fe-l'); this.gN = el.querySelector('.fn-l');
    this.props = el.querySelector('.fg-props'); this.chips = el.querySelector('.fg-chips');
    this.abort = new AbortController();
    const grip=el.querySelector('.grip');
    const width=n=>el.style.setProperty('--drawer',Math.max(150,Math.min(el.clientWidth*.58,n))+'px');
    grip.onpointerdown=e=>grip.setPointerCapture(e.pointerId);
    grip.onpointermove=e=>{if(grip.hasPointerCapture(e.pointerId))width(el.getBoundingClientRect().right-e.clientX)};
    grip.onkeydown=e=>{
      if(['ArrowLeft','ArrowRight'].includes(e.key)){
        e.preventDefault();width(this.props.offsetWidth+(e.key==='ArrowLeft'?12:-12));
      }
    };
    this.bind();
  }

  destroy(){this.abort.abort(); this.ro.disconnect(); this.running=false;}
  // ---------------------------------------------------------------- data
  // mode: 'graph' (everything) or 'ego' (neighbourhood of given depth around focus)
  setData({ mode = 'graph', focus = null, depth = 1 }) {
    this.mode = mode; this.focus = focus; this.depth = depth;
    let ids;
    if (mode === 'ego' && focus && NODE[focus]) {
      ids = new Set([focus]);
      for (let d = 0; d < depth; d++) {
        const front = new Set(ids);
        for (const e of EDGES) { if (front.has(e.from)) ids.add(e.to); if (front.has(e.to)) ids.add(e.from); }
      }
    } else ids = new Set(NODES.map(n => n.id));
    ids = new Set([...ids].filter(id => !this.hiddenTypes.has(NODE[id].type) || id === focus));
    this.nodes = [...ids].map((id, i) => {
      const n = NODE[id], p = this.pos.get(id);
      const a = i * 2.39996, r = 40 + 14 * Math.sqrt(i);
      return { id, n, r: RAD[n.type], x: p ? p.x : Math.cos(a) * r, y: p ? p.y : Math.sin(a) * r, vx: 0, vy: 0, fixed: p?.fixed };
    });
    if (mode === 'ego' && focus) { const c = this.nodes.find(n => n.id === focus); if (c && !c.fixed) { c.x = 0; c.y = 0; } }
    this.byId = new Map(this.nodes.map(n => [n.id, n]));
    this.edges = EDGES.filter(e => this.byId.has(e.from) && this.byId.has(e.to)).map(e => ({ ...e, s: this.byId.get(e.from), t: this.byId.get(e.to) }));
    this.deg = new Map(); for (const e of this.edges) { this.deg.set(e.from, (this.deg.get(e.from) || 0) + 1); this.deg.set(e.to, (this.deg.get(e.to) || 0) + 1); }
    // Stable neighbourhood seed. Springs and repulsion refine this after selection.
    if(mode==='ego'&&this.nodes.length>1){
      const others=this.nodes.filter(n=>n.id!==focus);
      others.forEach((p,i)=>{
        if(p.fixed)return;
        const a=2*Math.PI*i/others.length;
        p.x=Math.cos(a)*225;p.y=Math.sin(a)*132;
        p.anchor=[p.x,p.y];p.slot=i;
      });
    }
    if(mode==='graph')for(const p of this.nodes){
      if(p.fixed||!seeds.has(p.id))continue;
      p.anchor=seeds.get(p.id);[p.x,p.y]=p.anchor;
    }
    this.draw();
    this.renderChips();
    this.alpha = 1; this.autoFit = true; this.start();
  }

  draw() {
    this.gE.innerHTML = this.edges.map((e, i) => `<g class="fe" data-i="${i}"><path marker-end="url(#fga)"/><text>${esc(relType(e.rel))}</text><title>${esc(e.rel + ": " + (REL[e.rel] || ""))}</title></g>`).join('');
    this.gN.innerHTML = this.nodes.map(d => {
      const c = caption(d.n), fs = ASSET[d.id] ? 11.5 : 12.5;
      return `<g class="fn t-${d.n.type}" data-id="${esc(d.id)}"><title>${esc(d.n.label)}</title><circle class="halo" r="${d.r + 7}"/><circle class="ring" r="${d.r + 4}"/><circle class="body" r="${d.r}" fill="${GCOL[d.n.type]}"/>
        ${c.map((l, k) => `<text y="${(k - (c.length - 1) / 2) * (fs + 1.5) + fs * 0.35}" style="font-size:${fs}px" ${l.length>6 ? `textLength="${d.r*1.65}" lengthAdjust="spacingAndGlyphs"` : ""}>${esc(l)}</text>`).join('')}</g>`;
    }).join('');
    this.eEls = [...this.gE.children]; this.nEls = [...this.gN.children];
    this.applyState();
  }

  renderChips() {
    const counts = {}; for (const n of NODES) counts[n.type] = (counts[n.type] || 0) + 1;
    this.chips.innerHTML = Object.keys(GCOL).map(t => `<button class="fg-chip${this.hiddenTypes.has(t) ? ' off' : ''}" data-fgt="${t}" title="${esc(TYPE_LABEL[t])}"><i style="background:${GCOL[t]}"></i><span class="l">${LBL[t]}</span> <b>${counts[t]}</b></button>`).join('') +
      `<span class="fg-chip rel">Relationships <b>${this.edges.length}</b></span>`;
  }

  // ---------------------------------------------------------------- visual state
  setActive(set) { this.active = set; this.applyState(); }
  setFocus(id) { this.focus = id; this.applyState(); if (!this.props.hidden) this.showProps(id); }
  applyState() {
    if (!this.nEls) return;
    const f = this.hover || this.focus, nb = new Set(f ? [f] : []);
    if (f) for (const e of this.edges) if (e.from === f || e.to === f) { nb.add(e.from); nb.add(e.to); }
    this.nEls.forEach((g, i) => {
      const id = this.nodes[i].id;
      g.classList.toggle('sel', id === this.focus);
      g.classList.toggle('act', this.active.has(id));
      g.classList.toggle('dim', !!this.hover && !nb.has(id));
    });
    this.eEls.forEach((g, i) => {
      const e = this.edges[i], on = f && (e.from === f || e.to === f);
      g.classList.toggle('hi', !!on);
      g.classList.toggle('dim', !!this.hover && !on);
      g.firstChild.setAttribute('marker-end', on ? 'url(#fgah)' : 'url(#fga)');
    });
    this.svg.classList.toggle('labels', this.mode === 'ego' || this.k >= 1.15);
  }

  // Node context panel: engineering function, metadata, relationships, signals, model dependencies.
  showProps(id) {
    const n = NODE[id]; if (!n) { this.props.hidden = true; return; }
    const a = ASSET[id];
    const rels = EDGES.filter(e => e.from === id || e.to === id);
    const sig = signalsOf(id).map(s => NODE[s]);
    const eqs = EQUATIONS.filter(e => e.nodes.includes(id) || e.tags.includes(id));
    const row = (k, v) => `<tr><td>${esc(k)}</td><td>${v}</td></tr>`;
    const relHTML = rels.map(e => e.from === id
      ? `<li><i>${esc(e.rel)}</i> → <b data-fgn="${esc(e.to)}">${esc(NODE[e.to].label)}</b></li>`
      : `<li><b data-fgn="${esc(e.from)}">${esc(NODE[e.from].label)}</b> → <i>${esc(e.rel)}</i></li>`).join('');
    this.props.innerHTML = `<div class="fg-ph"><span class="fg-chip"><i style="background:${GCOL[n.type]}"></i>${LBL[n.type]}</span><button class="ib sm" data-fg="closeprops" aria-label="Close">×</button></div>
      <div class="fg-title"><b>${esc(n.label)}</b> <span>${esc(a ? a.name : n.sub)}</span></div>
      <p class="fg-fn">${esc(n.fn || '')}</p>
      <div class="fg-live" id="fgLive">${this.live ? esc(this.live(id) || '') : ''}</div>
      <table>${a ? row('class', esc(a.cls) + ' <em>EX</em>') + row('parent', esc(a.parent)) : ''}${row('ID', esc(id))}</table>
      <h5>Relationships <span>${rels.length}</span></h5><ul class="fg-rels">${relHTML}</ul>
      ${sig.length ? `<h5>Associated signals</h5><div class="fg-tags">${sig.map(x => `<span data-fgn="${esc(x.id)}">${esc(x.label)} · ${esc(x.sub)}</span>`).join('')}</div>` : ''}
      ${eqs.length ? `<h5>Model dependencies</h5><div class="fg-tags">${eqs.map(e => `<span class="eqd" data-eq="${e.id}">${esc(e.title)}</span>`).join('')}</div>` : ''}`;
    this.props.hidden = false; this.propsId = id;
  }
  updateLive() { if (!this.props.hidden && this.live) { const el = this.props.querySelector('#fgLive'); if (el) el.textContent = this.live(this.propsId) || ''; } }

  // ---------------------------------------------------------------- physics
  start() { if (!this.running) { this.running = true; requestAnimationFrame(() => this.tick()); } }
  tick() {
    if (!this.nodes || this.alpha < 0.008 || !this.svg.isConnected) { this.running = false; if (this.autoFit) this.fit(); this.render(); return; }
    const N = this.nodes, a = this.alpha, ego = this.mode === 'ego';
    const L = ego ? 152 : 155, rep = ego ? 2500 : 5500;
    // anisotropic gravity: the graph spreads to match the panel's aspect ratio
    const W = this.svg.clientWidth || 600, H = this.svg.clientHeight || 400, r = Math.min(6, Math.max(1 / 6, W / H)), gx = 0.012 / r ** 1.5, gy = 0.012 * r ** 1.5;
    for (let i = 0; i < N.length; i++) for (let j = i + 1; j < N.length; j++) {
      const p = N[i], q = N[j];
      let dx = q.x - p.x, dy = q.y - p.y, d2 = dx * dx + dy * dy;
      if (d2 < 1) { dx = Math.random() - 0.5; dy = Math.random() - 0.5; d2 = 1; }
      const d = Math.sqrt(d2), min = p.r + q.r + 14;
      let f = rep / d2;
      if (d < min) f += (min - d) * 0.5;
      const fx = dx / d * f * a, fy = dy / d * f * a;
      p.vx -= fx; p.vy -= fy; q.vx += fx; q.vy += fy;
    }
    for (const e of this.edges) {
      const dx = e.t.x - e.s.x, dy = e.t.y - e.s.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
      const f = (d - L - e.s.r - e.t.r) * 0.05 * a, fx = dx / d * f, fy = dy / d * f;
      e.s.vx += fx; e.s.vy += fy; e.t.vx -= fx; e.t.vy -= fy;
    }
    for (const p of N) {
      if(p.anchor){
        let [x,y]=p.anchor;
        const compact=ego && W/H>3.1;
        if(compact){
          const count=N.length-1,side=Math.ceil(count/2),right=p.slot>=side;
          const j=right?p.slot-side:p.slot,rows=right?count-side:side;
          y=(j-(rows-1)/2)*79;
          x=(right?1:-1)*(Math.min(460,Math.max(265,W/H*68))-.85*Math.abs(y));
        }
        const pull=compact?.47:ego?.14:.42;
        p.vx+=(x-p.x)*pull*a;
        p.vy+=(y-p.y)*pull*a;
      }else if(ego && p.id===this.focus){
        p.vx-=p.x*.3*a;p.vy-=p.y*.3*a;
      }else{
        p.vx-=p.x*gx*a;p.vy-=p.y*gy*a;
      }
      if (p.fixed || p === this.drag?.node) { p.vx = p.vy = 0; continue; }
      p.vx *= 0.55; p.vy *= 0.55;
      p.x += Math.max(-30, Math.min(30, p.vx)); p.y += Math.max(-30, Math.min(30, p.vy));
    }
    // Enforce glyph clearance independently of cooling.
    for(let pass=0;pass<3;pass++)for(let i=0;i<N.length;i++)for(const q of N.slice(i+1)){
      const p=N[i],dx=q.x-p.x,dy=q.y-p.y,d=Math.hypot(dx,dy)||.001;
      const overlap=p.r+q.r+20-d;
      if(overlap<=0)continue;
      const px=p.fixed||p===this.drag?.node,qx=q.fixed||q===this.drag?.node;
      const k=overlap/d/(px||qx?1:2);
      if(!px){p.x-=dx*k;p.y-=dy*k}
      if(!qx){q.x+=dx*k;q.y+=dy*k}
    }
    this.alpha *= 0.963;
    // auto-fit until the user zooms or pans
    if (this.autoFit) this.fit(true); else this.render();
    requestAnimationFrame(() => this.tick());
  }
  render() {
    if (!this.nEls) return;
    this.nodes.forEach((p, i) => { this.nEls[i].setAttribute('transform', `translate(${p.x.toFixed(1)},${p.y.toFixed(1)})`); this.pos.set(p.id, { x: p.x, y: p.y, fixed: p.fixed }); });
    // Reserve an oriented rectangle for each readable edge label.
    const occupied=[];
    this.edges.forEach((e, i) => {
      const dx = e.t.x - e.s.x, dy = e.t.y - e.s.y, d = Math.sqrt(dx * dx + dy * dy) || 1, ux = dx / d, uy = dy / d;
      const x1 = e.s.x + ux * (e.s.r + 2), y1 = e.s.y + uy * (e.s.r + 2), x2 = e.t.x - ux * (e.t.r + 3), y2 = e.t.y - uy * (e.t.r + 3);
      const g = this.eEls[i];
      g.firstChild.setAttribute('d', `M${x1.toFixed(1)},${y1.toFixed(1)}L${x2.toFixed(1)},${y2.toFixed(1)}`);
      let ang = Math.atan2(dy, dx) * 180 / Math.PI; if (ang > 90 || ang < -90) ang += 180;
      const mx=(x1+x2)/2,my=(y1+y2)/2,half=e.rel.length*2.6+4;
      const hw=Math.abs(ux)*half+Math.abs(uy)*6,hh=Math.abs(uy)*half+Math.abs(ux)*6;
      const fits=this.k>=.89 && d-e.s.r-e.t.r>half*2+15 &&
        !this.nodes.some(n=>Math.hypot(Math.max(0,Math.abs(mx-n.x)-hw),Math.max(0,Math.abs(my-n.y)-hh))<n.r+3) &&
        !occupied.some(([x,y,w,h])=>Math.abs(mx-x)<w+hw+3&&Math.abs(my-y)<h+hh+3);
      if(fits)occupied.push([mx,my,hw,hh]);
      g.classList.toggle('readable',fits);
      g.children[1].setAttribute('transform', `translate(${((x1 + x2) / 2).toFixed(1)},${((y1 + y2) / 2).toFixed(1)}) rotate(${ang.toFixed(1)})`);
    });
    this.svg.classList.toggle('small',this.k<0.69&&this.mode!=='ego');
    this.vp.setAttribute('transform', `translate(${this.tx},${this.ty}) scale(${this.k})`);
  }

  // ---------------------------------------------------------------- view
  fit(quiet = false) {
    if (!this.nodes?.length) return;
    const W = this.svg.clientWidth, H = this.svg.clientHeight; if (!W || !H) return;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of this.nodes) { x0 = Math.min(x0, p.x - p.r); y0 = Math.min(y0, p.y - p.r); x1 = Math.max(x1, p.x + p.r); y1 = Math.max(y1, p.y + p.r); }
    const pad=10,padTop=10,padBot=10;
    if(W<=20||H<=20)return;
    this.k = Math.min(2.45, (W - 2 * pad) / (x1 - x0 || 1), (H - padBot - padTop) / (y1 - y0 || 1));
    this.tx = W / 2 - (x0 + x1) / 2 * this.k; this.ty = padTop + (H - padBot - padTop) / 2 - (y0 + y1) / 2 * this.k;
    this.render(); if (!quiet) this.applyState();
  }
  zoom(f, cx, cy) {
    this.autoFit = false;
    const W = this.svg.clientWidth, H = this.svg.clientHeight;
    cx ??= W / 2; cy ??= H / 2;
    const k = Math.min(4, Math.max(0.2, this.k * f));
    this.tx = cx - (cx - this.tx) * k / this.k; this.ty = cy - (cy - this.ty) * k / this.k; this.k = k;
    this.render(); this.applyState();
  }
  relayout() { for (const p of this.nodes) { p.fixed = false; } this.pos.clear(); this.setData({ mode: this.mode, focus: this.focus, depth: this.depth }); }

  bind() {
    const toLocal = e => { const b = this.svg.getBoundingClientRect(); return [(e.clientX - b.left - this.tx) / this.k, (e.clientY - b.top - this.ty) / this.k, e.clientX - b.left, e.clientY - b.top]; };
    this.svg.addEventListener('wheel', e => { e.preventDefault(); const [, , sx, sy] = toLocal(e); this.zoom(e.deltaY < 0 ? 1.12 : 1 / 1.12, sx, sy); }, { passive: false });
    const hint=document.createElement('span');
    hint.className='relationHint';this.el.querySelector('.fg-tools').after(hint);
    this.svg.addEventListener('pointerover',e=>{
      const edge=e.target.closest('.fe');
      if(!edge){hint.textContent='';return}
      const link=this.edges[edge.dataset.i];
      hint.textContent=NODE[link.from].label+'  →  '+link.rel+'  →  '+NODE[link.to].label;
    });
    this.svg.addEventListener('pointerleave',()=>hint.textContent='');
    this.svg.addEventListener('pointerdown', e => {
      const g = e.target.closest('.fn');
      const [x, y, sx, sy] = toLocal(e);
      this.svg.setPointerCapture(e.pointerId);
      if (g) { const node = this.byId.get(g.dataset.id); this.drag = { node, ox: node.x - x, oy: node.y - y, sx, sy, moved: false }; }
      else this.pan = { sx, sy, tx: this.tx, ty: this.ty, moved: false };
    });
    this.svg.addEventListener('pointermove', e => {
      const [x, y, sx, sy] = toLocal(e);
      if (this.drag) {
        if (Math.hypot(sx - this.drag.sx, sy - this.drag.sy) > 3) this.drag.moved = true;
        if (this.drag.moved) { this.autoFit = false; const n = this.drag.node; n.x = x + this.drag.ox; n.y = y + this.drag.oy; n.fixed = true; this.alpha = Math.max(this.alpha, 0.25); this.start(); this.render(); }
      } else if (this.pan) {
        if (Math.hypot(sx - this.pan.sx, sy - this.pan.sy) > 3) this.pan.moved = true;
        this.autoFit = false; this.tx = this.pan.tx + sx - this.pan.sx; this.ty = this.pan.ty + sy - this.pan.sy; this.render();
      } else {
        const g = e.target.closest('.fn'), h = g ? g.dataset.id : null;
        if (h !== this.hover) { this.hover = h; this.applyState(); }
      }
    });
    const up = () => {
      if (this.drag && !this.drag.moved) { const id = this.drag.node.id; this.focus = id; this.applyState(); this.showProps(id); this.onPick?.(id); }
      if (this.pan && !this.pan.moved) { this.hover = null; this.applyState(); }
      this.drag = null; this.pan = null;
    };
    this.svg.addEventListener('pointerup', up);
    this.svg.addEventListener('pointerleave', () => { if (this.hover) { this.hover = null; this.applyState(); } });
    this.svg.addEventListener('dblclick', e => { const g = e.target.closest('.fn'); if (g) { const n = this.byId.get(g.dataset.id); if(!n)return; n.fixed = false; this.alpha = 0.4; this.start(); } });
    this.el.addEventListener('click', e => {
      const nb = e.target.closest('[data-fgn]');
      if (nb) { const id = nb.dataset.fgn; this.focus = id; this.applyState(); this.showProps(id); this.onPick?.(id); return; }
      const b = e.target.closest('[data-fg],[data-fgt]'); if (!b) return;
      const a = b.dataset.fg;
      if (a === 'in') this.zoom(1.25); else if (a === 'out') this.zoom(0.8); else if (a === 'fit') { this.autoFit = true; this.fit(); } else if (a === 'relayout') this.relayout();
      else if (a === 'closeprops') this.props.hidden = true;
      else if (b.dataset.fgt) { const t = b.dataset.fgt; this.hiddenTypes.has(t) ? this.hiddenTypes.delete(t) : this.hiddenTypes.add(t); this.setData({ mode: this.mode, focus: this.focus, depth: this.depth }); }
    }, {signal:this.abort.signal});
    this.ro = new ResizeObserver(() => { if (this.nodes) {this.autoFit=true; this.fit();this.alpha=Math.max(this.alpha,.45);this.start()} });
    this.ro.observe(this.svg);
  }
}

