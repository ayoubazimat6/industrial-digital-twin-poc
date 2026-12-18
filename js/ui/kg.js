// Knowledge graph, layered SVG view (one column per node family).
import { NODES, EDGES, TYPE_LABEL } from '../data/graph.js';
import { esc } from './util.js';

const COL={asset:'#9bb9e2',instrument:'#50dfbf',controller:'#b9a5ff',var:'#42dcff',calc:'#79b6ff'};
const ORDER = Object.keys(COL);

function nodeSVG(n, x, y, r, active, cls, labelSide = 'below') {
  const c = COL[n.type];
  const fill = n.type === 'alarm' || n.type === 'fault' ? (active ? c : '#0b1e3d') : n.type === 'maint' ? '#0b1e3d' : c;
  const lab = labelSide === 'below'
    ? `<text x="${x}" y="${y + r + 12}" text-anchor="middle">${esc(n.label)}</text>${n.type !== 'asset' ? '' : `<text class="sub" x="${x}" y="${y + r + 23}" text-anchor="middle">${esc(n.sub.length > 26 ? n.sub.slice(0, 25) + '…' : n.sub)}</text>`}`
    : `<text x="${x + (labelSide === 'right' ? r + 6 : -r - 6)}" y="${y + 3.5}" text-anchor="${labelSide === 'right' ? 'start' : 'end'}">${esc(n.label)}</text>`;
  return `<g class="n ${cls}${active ? ' active' : ''}" data-node="${esc(n.id)}">
    <circle class="halo" cx="${x}" cy="${y}" r="${r + 6}" fill="none" stroke="${c}" stroke-width="2"/>
    <circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" fill-opacity="${.95}" stroke="${c}" stroke-width="${n.type === 'maint' ? 1.4 : 2}" ${n.type === 'maint' ? 'stroke-dasharray="3 2"' : ''}/>
    ${lab}</g>`;
}
const edgeSVG = (e, d, lx, ly, hi, dim) => `<g class="e${hi ? ' hi' : ''}${dim ? ' dim' : ''}${e.rel === 'MAY_CAUSE' ? ' cause' : ''}"><path d="${d}" marker-end="url(#arr)"/><text x="${lx}" y="${ly}" text-anchor="middle">${esc(e.rel)}</text></g>`;
const DEFS = `<defs><marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,0L10,5L0,10z" fill="#818cf8"/></marker>
  <radialGradient id="glow"><stop offset="0" stop-color="#22d3ee" stop-opacity=".35"/><stop offset="1" stop-color="#22d3ee" stop-opacity="0"/></radialGradient></defs>`;

// layered view
export function fullSVG(focus, active) {
  const W = 1240, H = 660, top = 50;
  const cols = ORDER.map(t => NODES.filter(n => n.type === t));
  const xs = [45, 329, 554, 822, 1074], pos = {};
  cols.forEach((c, i) => c.forEach((n, j) => { pos[n.id] = [xs[i], top + 18 + (j + 0.5) * (H - top - 30) / c.length]; }));
  const near = new Set([focus]);
  const rel = EDGES.filter(e => e.from === focus || e.to === focus);
  rel.forEach(e => { near.add(e.from); near.add(e.to); });
  let s = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" style="--kgf:12.5px">${DEFS}`;
  ORDER.forEach((t, i) => { s += `<text x="${xs[i]}" y="22" text-anchor="middle" style="font:800 11px Manrope;fill:${COL[t]}">${esc(TYPE_LABEL[t])}</text>`; });
  for (const e of EDGES) {
    const [x1, y1] = pos[e.from], [x2, y2] = pos[e.to], hi = e.from === focus || e.to === focus;
    const dx = Math.max(40, Math.abs(x2 - x1) * 0.45) * (x2 >= x1 ? 1 : -1);
    const d = x1 === x2 ? `M${x1 + 9},${y1}C${x1 + 70},${y1} ${x2 + 70},${y2} ${x2 + 11},${y2}` : `M${x1 + Math.sign(dx) * 9},${y1}C${x1 + dx},${y1} ${x2 - dx},${y2} ${x2 - Math.sign(dx) * 11},${y2}`;
    s += edgeSVG(e, d, x1 === x2 ? x1 + 60 : (x1 + x2) / 2, (y1 + y2) / 2 - 3, hi, !hi && !!focus);
  }
  for (const n of NODES) s += nodeSVG(n, ...pos[n.id], n.id === focus ? 11 : 8, active.has(n.id), near.has(n.id) || !focus ? '' : 'dim', n.type === 'maint' || n.type === 'fault' ? 'left' : 'right');
  return s + '</svg>';
}

export const KG_LEGEND = `<div class="kgleg">${ORDER.map(t => `<span><i style="background:${COL[t]}"></i>${esc(TYPE_LABEL[t])}</span>`).join('')}<span><i style="background:#818cf8;border-radius:1px;height:2px;width:14px"></i>Semantic relation</span></div>`;
