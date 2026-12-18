// Parametric 3D twin: CV-101 (weighed) → CH-102 → CV-102, panels PNL-101 and MCC-100.
// Geometry generated in code from the parameters (assumptions); to be replaced by
// GLB models once plant drawings are available.
// Each object carries its tag (userData.tag): the selection is shared with the schematic and the graph.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';

// Tags shown in "Key tags" mode (the others appear when selected or in fault).
const KEY_TAGS = new Set(['CV-101', 'BS-101', 'WE-101A', 'WE-101B', 'SE-101', 'WIQ-101', 'CV-102']);

const TROUGH = 25 * Math.PI / 180;
const MAT_SEG = 300, MAT_PTS = 11;
const H1 = 1.6, R1 = 0.3;             // CV-101: carrying-belt height, pulley radius (visual assumptions)
const H2 = 0.9, R2 = 0.25, PITCH2 = 7 * Math.PI / 180;

const troughY = (z, B) => { const c = 0.19 * B, a = Math.abs(z); return a <= c ? 0 : (a - c) * Math.tan(TROUGH); };

export class Scene3D {
  constructor(container, onPick) {
    this.container = container; this.onPick = onPick;
    const w = container.clientWidth, h = container.clientHeight;
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    r.setPixelRatio(Math.min(2, window.devicePixelRatio));
    r.setSize(w, h);
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.24;
    this.labels = new CSS2DRenderer();
    this.labels.setSize(w, h);
    Object.assign(this.labels.domElement.style, { position: 'absolute', inset: '0', pointerEvents: 'none' });
    this.labels.domElement.className = 'lbl3d'; this.labels.domElement.dataset.mode = 'key';
    container.prepend(this.labels.domElement);
    container.prepend(r.domElement);

    const sc = this.scene = new THREE.Scene();
    sc.background = new THREE.Color(0x07111f);
    sc.fog = new THREE.Fog(0x07111f, 45, 120);
    this.camera = new THREE.PerspectiveCamera(38, w / h, 0.1, 400);
    this.controls = new OrbitControls(this.camera, r.domElement);
    this.controls.addEventListener('start', () => { this.tween = null; });
    this.controls.enableDamping = true;
    this.controls.maxPolarAngle = Math.PI * 0.48;
    sc.add(new THREE.HemisphereLight(0xcce4ff, 0x355579, 1.7));
    const sun = this.sun = new THREE.DirectionalLight(0xffffff, 2.4);
    sun.position.set(4, 22, 14); sun.target.position.set(16, 0, -4);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 24, bottom: -24, near: 1, far: 70 });
    sc.add(sun, sun.target);
    const rim = new THREE.DirectionalLight(0x5fd4ff, 0.7); rim.position.set(30, 8, -20); sc.add(rim);

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), new THREE.MeshStandardMaterial({ color: 0x10233a, roughness: 0.95 }));
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; sc.add(ground);
    const grid = new THREE.GridHelper(300, 150, 0x264d71, 0x1a3651); grid.position.y = 0.003; sc.add(grid);

    this.M = {
      frame: new THREE.MeshStandardMaterial({ color: 0x8196ac, metalness: 0.55, roughness: 0.45 }),
      roller: new THREE.MeshStandardMaterial({ color: 0xa9bdd3, metalness: 0.8, roughness: 0.3 }),
      dark: new THREE.MeshStandardMaterial({ color: 0x1b222c, metalness: 0.3, roughness: 0.6 }),
      bridge: new THREE.MeshStandardMaterial({ color: 0xe6edf6, metalness: 0.4, roughness: 0.35 }),
      cellA: new THREE.MeshStandardMaterial({ color: 0x3b82f6, metalness: 0.5, roughness: 0.3, emissive: 0x0b2a66, emissiveIntensity: 0.6 }),
      cellB: new THREE.MeshStandardMaterial({ color: 0x3b82f6, metalness: 0.5, roughness: 0.3, emissive: 0x0b2a66, emissiveIntensity: 0.6 }),
      sensor: new THREE.MeshStandardMaterial({ color: 0x50dfbf, metalness: 0.4, roughness: 0.35, emissive: 0x06324a, emissiveIntensity: 0.6 }),
      motor: new THREE.MeshStandardMaterial({ color: 0x5b7a99, metalness: 0.5, roughness: 0.4 }),
      cabinet: new THREE.MeshStandardMaterial({ color: 0xc5cfdb, metalness: 0.35, roughness: 0.5 }),
      chute: new THREE.MeshStandardMaterial({ color: 0x7f93ab, metalness: 0.6, roughness: 0.4, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide }),
      matter: new THREE.MeshStandardMaterial({ color: 0xc4905b, roughness: 0.95, flatShading: true, side: THREE.DoubleSide }),
      cable: new THREE.MeshStandardMaterial({ color: 0x0f141b, roughness: 0.7 }),
    };
    this.screens = {};

    this.raycaster = new THREE.Raycaster(); this.pointer = new THREE.Vector2();
    let down = null;
    r.domElement.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
    r.domElement.addEventListener('pointerup', e => {
      if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
      const b = r.domElement.getBoundingClientRect();
      this.pointer.set((e.clientX - b.left) / b.width * 2 - 1, -(e.clientY - b.top) / b.height * 2 + 1);
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hit = this.raycaster.intersectObjects(this.root.children, true).find(h => h.object.visible);
      let o = hit?.object; while (o && !o.userData.tag) o = o.parent;
      this.onPick?.(o ? o.userData.tag : null);
    });
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(container);

    // selection ring and beam
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.05, 64), new THREE.MeshBasicMaterial({ color: 0x42dcff, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
    this.ring.rotation.x = -Math.PI / 2; this.ring.visible = false; sc.add(this.ring);
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1, 8), new THREE.MeshBasicMaterial({ color: 0x42dcff, transparent: true, opacity: 0.6 }));
    this.beam.visible = false; sc.add(this.beam);
    this.selected = null;
    this.clock = 0;
  }

  // --- utilities ------------------------------------------------------------
  tagged(tag, parent, ...objs) {
    let g = this.parts[tag];
    if (!g) { g = new THREE.Group(); g.userData.tag = tag; this.parts[tag] = g; (parent || this.root).add(g); }
    for (const o of objs) { o.castShadow = true; o.receiveShadow = true; g.add(o); }
    return g;
  }
  box(w, h, d, m, x, y, z) { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); return o; }
  cyl(r, len, m, x, y, z, axis = 'z', seg = 20) {
    const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), m);
    if (axis === 'z') o.rotation.x = Math.PI / 2; else if (axis === 'x') o.rotation.z = Math.PI / 2;
    o.position.set(x, y, z); return o;
  }
  chip(tag, parent, x, y, z, cls = '') {
    const d = document.createElement('div');
    d.className = 'tag3d k-' + cls + (KEY_TAGS.has(tag) ? ' key' : '');
    d.innerHTML = '<b></b><span></span>';
    d.firstChild.textContent = tag;
    const o = new CSS2DObject(d); o.position.set(x, y, z); parent.add(o);
    this.chips[tag] = d;
    return d;
  }
  beltTexture() {
    const c = document.createElement('canvas'); c.width = 256; c.height = 64;
    const g = c.getContext('2d');
    g.fillStyle = '#1c1f24'; g.fillRect(0, 0, 256, 64);
    for (let i = 0; i < 2400; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.05})`; g.fillRect(Math.random() * 256, Math.random() * 64, 2, 2); }
    g.fillStyle = '#7dd3fc'; g.fillRect(0, 0, 6, 64);
    g.fillStyle = '#323844'; for (let x = 64; x < 256; x += 64) g.fillRect(x, 0, 3, 64);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return t;
  }
  screen(tag, w, h) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 160;
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    this.screens[tag] = { c, t };
    return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t }));
  }

  // generic conveyor in a local frame (x along the belt), placed by a group
  conveyor(o) {
    const { tag, motorTag, L, B, H, R, pos, yaw = 0, pitch = 0, idlerStep = 1.2, skip = [] } = o;
    const M = this.M, zs = B / 2 + 0.18;
    const G = new THREE.Group();
    G.position.copy(pos); G.rotation.order = 'YZX'; G.rotation.set(0, yaw, pitch);
    this.root.add(G);
    const cv = this.tagged(tag, G);
    const add = (...objs) => objs.forEach(m => { m.castShadow = m.receiveShadow = true; cv.add(m); });
    // stringers + vertical legs down to the floor (inclination compensated)
    for (const s of [-1, 1]) add(this.box(L, 0.16, 0.08, M.frame, L / 2, H - 0.32, s * zs));
    for (let x = 1; x < L; x += 3) {
      if(tag==='CV-101' && Math.abs(x-this.p.bridgePos)<0.35)continue;
      const yt = H - 0.4, top = pos.y + x * Math.sin(pitch) + yt * Math.cos(pitch);
      const len = top; // vertical leg in world frame
      for (const s of [-1, 1]) { const leg = this.box(0.09, len, 0.09, M.frame, x - Math.sin(pitch) * len / 2, yt - Math.cos(pitch) * len / 2, s * zs); leg.rotation.z = -pitch; add(leg); }
      add(this.box(0.06, 0.06, 2 * zs, M.frame, x, H - 0.75, 0));
    }
    // belt (troughed carrying side + return side + wraps)
    const tex = this.beltTexture(); tex.repeat.set(L / 4, 1);
    const tex2 = tex.clone(); tex2.needsUpdate = true; tex2.repeat.set(L / 4, 1);
    const gb = new THREE.PlaneGeometry(L, B, Math.round(L / 0.5), 8), p = gb.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i) + L / 2, z = p.getY(i); p.setXYZ(i, x, H + troughY(z, B), z); }
    gb.computeVertexNormals();
    const gr = new THREE.PlaneGeometry(L, B); gr.rotateX(-Math.PI / 2); gr.translate(L / 2, H - 2 * R, 0);
    const wrap = (x, a0) => { const g = new THREE.CylinderGeometry(R + 0.012, R + 0.012, B, 24, 1, true, a0, Math.PI); const m = new THREE.Mesh(g, M.dark); m.rotation.x = Math.PI / 2; m.position.set(x, H - R, 0); return m; };
    add(new THREE.Mesh(gb, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, side: THREE.DoubleSide })),
      new THREE.Mesh(gr, new THREE.MeshStandardMaterial({ map: tex2, roughness: 0.85, side: THREE.DoubleSide })),
      wrap(L, Math.PI * 1.5), wrap(0, Math.PI / 2));
    const tail = this.cyl(R, B + 0.1, M.dark, 0, H - R, 0), head = this.cyl(R, B + 0.1, M.dark, L, H - R, 0);
    add(tail, head);
    // carrying and return idlers
    const idler = (x) => {
      const c = 0.38 * B, wl = 0.33 * B, rr = 0.065;
      add(this.cyl(rr, c, M.roller, x, H - rr, 0));
      for (const s of [-1, 1]) {
        const m = this.cyl(rr, wl, M.roller, x, 0, 0);
        m.rotation.set(Math.PI / 2 - s * TROUGH, 0, 0);
        m.position.set(x, H - rr + wl / 2 * Math.sin(TROUGH) + 0.01, s * (c / 2 + wl / 2 * Math.cos(TROUGH)));
        add(m);
      }
      add(this.box(0.06, 0.06, 2 * zs, M.frame, x, H - 0.2, 0));
    };
    for (let x = 0.8; x < L - 0.5; x += idlerStep) if (!skip.some(([a, b]) => x > a && x < b)) idler(x);
    for (let x = 1.5; x < L - 0.5; x += 3) add(this.cyl(0.06, B + 0.1, M.roller, x, H - 2 * R - 0.065, 0));
    // geared motor at the head
    this.tagged(motorTag, G, this.box(0.6, 0.5, 0.55, M.motor, L - 0.05, H - R - 0.05, -(zs + 0.55)), this.cyl(0.32, 0.12, M.motor, L - 0.05, H - R - 0.05, -(zs + 0.22)), this.cyl(0.05, 0.35, M.roller, L, H - R, -(zs + 0.05)));
    // material (deformable mesh)
    const mg = new THREE.BufferGeometry();
    mg.setAttribute('position', new THREE.BufferAttribute(new Float32Array((MAT_SEG + 1) * MAT_PTS * 3), 3));
    const idx = [];
    for (let i = 0; i < MAT_SEG; i++) for (let j = 0; j < MAT_PTS - 1; j++) { const a = i * MAT_PTS + j, b = a + MAT_PTS; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    mg.setIndex(idx);
    // The granular texture moves with belt displacement. It has no effect on loading.
    const uv=[];
    for(let i=0;i<=MAT_SEG;i++)for(let j=0;j<MAT_PTS;j++)uv.push(i*L/MAT_SEG,j/(MAT_PTS-1));
    mg.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    const surface=M.matter.clone(), tile=document.createElement('canvas');
    tile.width=256;tile.height=160;
    const ctx=tile.getContext('2d');ctx.fillStyle='#af9576';ctx.fillRect(0,0,256,160);
    let seed=729;
    const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    for(let i=0;i<3200;i++){
      const shade=Math.round(92+random()*155);
      ctx.fillStyle='rgb('+shade+','+shade+','+shade+')';
      ctx.beginPath();ctx.arc(random()*256,random()*160,1+random()*4,0,Math.PI*2);ctx.fill();
    }
    surface.map=new THREE.CanvasTexture(tile);surface.map.wrapS=THREE.RepeatWrapping;
    surface.map.colorSpace=THREE.SRGBColorSpace;surface.map.anisotropy=4;
    const mat = new THREE.Mesh(mg, surface); mat.castShadow = true; mat.frustumCulled = false;
    cv.add(mat);
    return { G, tex, tex2, head, tail, mat, L, B, H, R, zs, cv };
  }

  build(p) {
    if (this.root) { this.scene.remove(this.root); this.root.traverse(o => { o.geometry?.dispose(); o.element?.remove(); }); }
    this.root = new THREE.Group(); this.scene.add(this.root);
    this.parts = {}; this.chips = {};
    this.p = { ...p };
    const M = this.M, L = p.convLength, B = p.beltWidth, a = p.idlerSpacing, n = p.nWeighIdlers, xb = p.bridgePos;
    const half = (n - 1) * a / 2;

    // ---- CV-101 and its belt scale
    const c1 = this.c1 = this.conveyor({ tag: 'CV-101', motorTag: 'M-101', L, B, H: H1, R: R1, pos: new THREE.Vector3(0, 0, 0), idlerStep: a, skip: [[xb - half - 0.05, xb + half + 0.05]] });
    const zs = c1.zs;
    const bw = [];
    for (let k = 0; k < n; k++) {
      const x = xb - half + k * a, c = 0.38 * B, wl = 0.33 * B, rr = 0.07;
      bw.push(this.cyl(rr, c, M.bridge, x, H1 - rr, 0));
      for (const s of [-1, 1]) { const m = this.cyl(rr, wl, M.bridge, x, 0, 0); m.rotation.set(Math.PI / 2 - s * TROUGH, 0, 0); m.position.set(x, H1 - rr + wl / 2 * Math.sin(TROUGH) + 0.01, s * (c / 2 + wl / 2 * Math.cos(TROUGH))); bw.push(m); }
      bw.push(this.box(0.08, 0.08, 2 * zs - 0.1, M.bridge, x, H1 - 0.2, 0));
    }
    const bl = Math.max(0.6, (n - 1) * a + 0.5);
    for (const s of [-1, 1]) bw.push(this.box(bl, 0.12, 0.08, M.bridge, xb, H1 - 0.28, s * (zs - 0.1)));
    this.bridge = this.tagged('BS-101', null, ...bw);
    const cell = (s, m) => [this.cyl(0.075, 0.16, m, xb, H1 - 0.42, s * (zs - 0.1), 'y'), this.box(0.32, 0.035, 0.22, M.frame, xb, H1 - 0.515, s * (zs - 0.1))];
    for(const sign of [-1,1]){
      const z=sign*(zs-.1);
      this.bridge.add(this.cyl(.106,.025,M.roller,xb,H1-.344,z,'y',32));
      this.root.add(this.box(.40,.065,.30,M.frame,xb,H1-.565,z));
      for(const dx of [-.155,.155]){
        this.root.add(this.cyl(.018,.045,M.roller,xb+dx,H1-.518,z,'y',6));
        this.root.add(this.box(.042,H1-.597,.052,M.frame,xb+dx,(H1-.597)/2,z));
      }
    }
    this.tagged('WE-101A', null, ...cell(-1, M.cellA));
    this.tagged('WE-101B', null, ...cell(1, M.cellB));
    const zone = new THREE.Mesh(new THREE.PlaneGeometry(n * a + 2 * a, 2 * zs + 0.4), new THREE.MeshBasicMaterial({ color: 0x42dcff, transparent: true, opacity: 0.08, depthWrite: false }));
    zone.rotation.x = -Math.PI / 2; zone.position.set(xb, 0.01, 0); this.root.add(zone);
    const zoneEdge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(n * a, 2 * zs + 0.4)), new THREE.LineBasicMaterial({ color: 0x42dcff, transparent: true, opacity: 0.5 }));
    zoneEdge.rotation.x = -Math.PI / 2; zoneEdge.position.set(xb, 0.012, 0); this.root.add(zoneEdge);
    const xj = xb + 0.9;
    this.tagged('JB-101', null, this.box(0.3, 0.3, 0.15, M.cabinet, xj, H1 - 0.75, -(zs + 0.12)));
    const xs = Math.min(L - 1.5, xb + half + 2.4), yr = H1 - 2 * R1;
    const wheel = this.cyl(p.wheelDiam / 2, 0.06, M.sensor, xs, yr - p.wheelDiam / 2 - 0.006, 0.25);
    this.tagged('SE-101', null, wheel, this.box(0.5, 0.05, 0.05, M.frame, xs - 0.25, yr - p.wheelDiam / 2, 0.25), this.cyl(0.07, 0.14, M.sensor, xs, yr - p.wheelDiam / 2, 0.37), this.box(0.06, yr - 0.1, 0.06, M.frame, xs - 0.5, (yr - 0.1) / 2, 0.25));
    this.wheel = wheel;
    const xf = p.feedPos;
    const hop = new THREE.Mesh(new THREE.CylinderGeometry(0.75 * B, 0.25 * B, 1.0, 4, 1, true), M.frame.clone());
    hop.material.side = THREE.DoubleSide; hop.rotation.y = Math.PI / 4; hop.position.set(xf, H1 + 1.35, 0);
    this.stream1 = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.75, 0.25), M.matter); this.stream1.position.set(xf, H1 + 0.48, 0);
    this.tagged('HO-101', null, hop, this.stream1, ...[-1, 1].flatMap(s => [-1, 1].map(t => this.box(0.07, H1 + 1.1, 0.07, M.frame, xf + t * 0.5 * B, (H1 + 1.1) / 2, s * (zs + 0.14)))));
    const zc = -(zs + 2.0);
    this.tagged('PNL-101', null, this.box(0.9, 2.0, 0.5, M.cabinet, xb, 1.0, zc), this.box(0.95, 0.1, 0.55, M.dark, xb, 0.05, zc));
    const scr = this.screen('WIQ-101', 0.5, 0.31); scr.position.set(xb, 1.5, zc + 0.262);
    this.leds = [0, 1, 2].map(i => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.024, 12, 8), new THREE.MeshBasicMaterial({ color: 0x223344 })); m.position.set(xb - 0.12 + i * 0.12, 1.22, zc + 0.255); return m; });
    this.tagged('WIQ-101', null, scr, this.box(0.56, 0.4, 0.02, M.dark, xb, 1.5, zc + 0.25), ...this.leds);
    const cable = pts => new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(v => new THREE.Vector3(...v))), 40, 0.016, 6), M.cable);
    this.root.add(
      cable([[xb, H1 - 0.5, -(zs - 0.1)], [xb + 0.4, H1 - 0.7, -(zs + 0.05)], [xj, H1 - 0.75, -(zs + 0.12)]]),
      cable([[xb, H1 - 0.5, zs - 0.1], [xb + 0.3, H1 - 0.9, zs], [xb + 0.6, H1 - 0.95, 0], [xj, H1 - 0.8, -(zs + 0.1)]]),
      cable([[xj, H1 - 0.9, -(zs + 0.12)], [xj, 0.06, -(zs + 0.4)], [xb + 0.2, 0.06, zc + 0.6], [xb + 0.2, 0.3, zc + 0.25]]),
      cable([[xs, yr - 0.2, 0.44], [xs, 0.06, 0.5], [xs - 1, 0.04, -zs - 0.5], [xb + 0.3, 0.05, zc + 0.6], [xb + 0.3, 0.3, zc + 0.25]]),
    );

    // ---- CH-102 and CV-102 (perpendicular, inclined)
    const xt = L + 0.75;
    const c2 = this.c2 = this.conveyor({ tag: 'CV-102', motorTag: 'M-102', L: 30, B, H: H2, R: R2, pos: new THREE.Vector3(xt, 0, 1.5), yaw: Math.PI / 2, pitch: PITCH2, idlerStep: 1.4 });
    const hood = [
      this.box(1.4, 1.3, 0.04, M.chute, L + 0.45, H1 - 0.1, B / 2 + 0.25), this.box(1.4, 1.3, 0.04, M.chute, L + 0.45, H1 - 0.1, -B / 2 - 0.25),
      this.box(0.04, 1.6, B + 0.5, M.chute, L + 1.15, H1 - 0.25, 0), this.box(1.4, 0.04, B + 0.5, M.chute, L + 0.45, H1 + 0.55, 0),
    ];
    this.stream2 = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.6, 0.3), M.matter); this.stream2.position.set(L + 0.6, H2 + 0.45, 0);
    this.tagged('CH-102', null, ...hood, this.stream2);
    this.tagged('SE-102', c2.G, this.cyl(0.09, 0.16, M.sensor, 0, H2 - R2, c2.zs + 0.25), this.box(0.12, 0.12, 0.12, M.sensor, 0, H2 - R2, c2.zs + 0.38));
    const xm = L - 6, zm = -(zs + 5.5);
    const mcc = [];
    for (let i = 0; i < 3; i++) mcc.push(this.box(0.8, 2.2, 0.6, M.cabinet, xm + i * 0.82, 1.1, zm), this.box(0.02, 1.9, 0.01, M.dark, xm + i * 0.82 + 0.39, 1.1, zm + 0.305));
    const scr2 = this.screen('MCC-100', 0.4, 0.25); scr2.position.set(xm, 1.6, zm + 0.31);
    this.mccLed = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 8), new THREE.MeshBasicMaterial({ color: 0x85df91 })); this.mccLed.position.set(xm + 0.82, 1.6, zm + 0.31);
    this.tagged('MCC-100', null, ...mcc, scr2, this.mccLed, this.box(2.5, 0.1, 0.65, M.dark, xm + 0.82, 0.05, zm));
    const tray = new THREE.MeshStandardMaterial({ color: 0x23364f, metalness: 0.5, roughness: 0.5 });
    const tz = Math.abs(zm) - zs - 0.7;
    this.root.add(this.box(0.3, 0.05, tz, tray, xm + 1.6, 2.6, -(zs + 0.7) - tz / 2), this.box(L - xm - 1.4, 0.05, 0.3, tray, (xm + 1.6 + L) / 2, 2.6, -(zs + 0.7)));

    // ---- labels (tags + process values)
    const ch = (tag, x, y, z, cls, parent = this.root) => this.chip(tag, parent, x, y, z, cls);
    ch('CV-101', L * 0.3, H1 + 0.6, zs + 0.4, 'eq');
    ch('HO-101', xf, H1 + 2.05, 0, 'eq');
    ch('BS-101', xb, H1 + 0.62, 0, 'eq');
    ch('WE-101A', xb, H1 - 0.62, -(zs + 0.45), 'ins');
    ch('WE-101B', xb, H1 - 0.62, zs + 0.45, 'ins');
    ch('JB-101', xj + 0.3, H1 - 0.45, -(zs + 0.3), 'pnl');
    ch('SE-101', xs, yr - 0.45, 0.65, 'ins');
    ch('WIQ-101', xb, 2.3, zc, 'ctl');
    ch('M-101', L, H1 + 0.1, -(zs + 0.9), 'eq');
    ch('CH-102', L + 0.5, H1 + 0.85, 0, 'eq');
    ch('CV-102', 12, H2 + 0.7, -0.9, 'eq', c2.G);
    ch('M-102', 30, H2 + 0.2, -(c2.zs + 0.9), 'eq', c2.G);
    ch('SE-102', 0, H2 - 0.1, c2.zs + 0.75, 'ins', c2.G);
    ch('MCC-100', xm + 0.82, 2.55, zm, 'pnl');
    for (const [t, d] of Object.entries(this.chips)) {
      d.style.pointerEvents = 'auto';
      d.addEventListener('click', () => this.onPick?.(t));
    }
    if (!this.camSet) { this.view('overview'); this.camSet = true; }
    if (this.selected) this.select(this.selected);
  }

  view(name, instant = false) {
    const L = this.p.convLength, xb = this.p.bridgePos;
    const v = {
      overview: [[xb - 4, 10, 15], [L * 0.62, 0.8, -4]],
      station: [[xb + 4, 3.6, 5.2], [xb + 0.3, H1 - 0.2, -0.4]],
      transfer: [[L - 3.5, 4.5, 5], [L + 0.8, 1.2, -1]],
      cv2: [[L + 13, 9, 3], [L + 1, 2, -13]],
      top: [[L * 0.65, 44, -6], [L * 0.65, 0, -6.1]],
    }[name];
    if (!v) return;
    this.flyTo(new THREE.Vector3(...v[0]), new THREE.Vector3(...v[1]), instant);
  }

  // Smooth camera transition (ease in-out), advanced in update().
  flyTo(pos, target, instant = false, dur = 1.6) {
    if (instant || !this.camSet) { this.tween = null; this.camera.position.copy(pos); this.controls.target.copy(target); this.controls.update(); return; }
    this.tween = { p0: this.camera.position.clone(), t0: this.controls.target.clone(), p1: pos, t1: target, k: 0, dur };
  }
  stepTween(dt) {
    const w = this.tween; if (!w) return;
    w.k = Math.min(1, w.k + dt / w.dur);
    const e = w.k < 0.5 ? 4 * w.k ** 3 : 1 - (-2 * w.k + 2) ** 3 / 2;
    this.camera.position.lerpVectors(w.p0, w.p1, e); this.controls.target.lerpVectors(w.t0, w.t1, e);
    if (w.k >= 1) this.tween = null;
  }
  setAutoRotate(on, speed = 0.6) { this.controls.autoRotate = on; this.controls.autoRotateSpeed = speed; }

  focus(tag, instant = false) {
    const g = this.parts?.[tag]; if (!g) return;
    const b = new THREE.Box3().setFromObject(g), c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3()).length();
    const d = Math.max(3.5, Math.min(32, s * 1.3));
    const dir = this.camera.position.clone().sub(this.controls.target).normalize();
    this.flyTo(c.clone().add(dir.multiplyScalar(d)), c, instant);

  }

  highlight(tag, on) {
    const g = this.parts?.[tag]; if (!g) return;
    g.traverse(o => {
      if (!o.isMesh || !o.material?.emissive) return;
      if (on) { if (!o.userData.m0) { o.userData.m0 = o.material; o.material = o.material.clone(); } o.material.emissive.setHex(0x42dcff); o.material.emissiveIntensity = 0.5; }
      else if (o.userData.m0) { o.material.dispose(); o.material = o.userData.m0; delete o.userData.m0; }
    });
  }

  select(tag) {
    if (this.selected && this.selected !== tag) this.highlight(this.selected, false);
    for (const [t, d] of Object.entries(this.chips || {})) d.classList.toggle('sel', t === tag);
    this.selected = tag;
    const g = tag && this.parts?.[tag];
    if (!g) { this.ring.visible = this.beam.visible = false; return; }
    this.highlight(tag, true);
    const b = new THREE.Box3().setFromObject(g), c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3());
    this.ringR = Math.min(5, Math.max(0.6, Math.hypot(s.x, s.z) / 2 + 0.3));
    this.ring.position.set(c.x, 0.02, c.z); this.ring.visible = true;
    this.beam.position.set(c.x, b.min.y / 2, c.z); this.beam.scale.set(1, Math.max(0.01, b.min.y), 1); this.beam.visible = b.min.y > 0.2;
  }

  // 3D label display: 'off' (none), 'key' (key tags, value on the selected tag only),
  // 'all' (every tag with its value). Handled in CSS: CSS2DRenderer rewrites style.display every frame.
  setTagMode(mode) { this.tagMode = mode; this.labels.domElement.dataset.mode = mode; }

  resize() {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    if (!w || !h) return;
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h); this.labels.setSize(w, h);
  }

  updateConveyor(c, sim, misalign = 0) {
    const per = 4;
    c.mat.material.map.offset.x=-(sim.P%1);
    c.tex.offset.x = -(sim.P % per) / per; c.tex2.offset.x = (sim.P % per) / per;
    c.head.rotation.y = c.tail.rotation.y = -sim.P / c.R;
    const prof = sim.profile(MAT_SEG + 1), pos = c.mat.geometry.attributes.position.array;
    const rho = sim.p.density * 1000, w = 0.62 * c.B;
    let k = 0;
    for (let i = 0; i <= MAT_SEG; i++) {
      const x = i / MAT_SEG * c.L, q = prof[i], h = q > 0.01 ? 1.5 * (q / rho) / (w * 0.62) : 0;
      for (let j = 0; j < MAT_PTS; j++) {
        const zr = j / (MAT_PTS - 1) * 2 - 1, z = zr * w / 2;
        pos[k++] = x; pos[k++] = c.H + troughY(z, c.B) + 0.012 + h * Math.max(0, 1 - zr * zr) - (q > 0.01 ? 0 : 0.04); pos[k++] = z + misalign;
      }
    }
    c.mat.geometry.attributes.position.needsUpdate = true;
    c.mat.geometry.computeVertexNormals();
  }

  update(P, dt) {
    if (!this.root) return;
    const s = P.cv1.s, u = P.cv1.u, p = P.cv1.p, s2 = P.cv2.s;
    this.clock += dt;
    this.updateConveyor(this.c1, P.cv1, u.misalign);
    this.updateConveyor(this.c2, P.cv2);
    this.wheel.rotation.y = P.cv1.P * (1 - u.slip / 100) / (p.wheelDiam / 2);
    this.stream1.visible = s.qFeed > 0.1 && s.V_real > 0.02;
    this.stream1.scale.z = Math.min(2.5, 0.3 + s.qFeed / 25);
    this.stream2.visible = P.chute > 0.5;
    this.stream2.scale.z = Math.min(2.5, 0.3 + P.chute / 50);
    this.bridge.position.y = -Math.min(0.05, s.Fm / 9.81 / 2000 * 0.05);
    const col = (m, frac, fault) => {
      m.emissiveIntensity=0.6; if (fault) { m.color.setHex(0xffbe55); m.emissive.setHex(0x5a3000); m.emissiveIntensity=0.7+0.35*Math.sin(this.clock*4); return; }
      m.color.setHSL(0.6 - 0.1 * Math.min(1, Math.max(0, frac)), 0.9, 0.45 + 0.2 * frac); m.emissive.setHex(0x0b2a66);
    };
    col(this.M.cellA, s.mv1 / s.fs, !!P.cv1.alarms.LC_RANGE);
    col(this.M.cellB, s.mv2 / s.fs, u.cell2Fault);
    const fx = (v, d) => (Number.isFinite(v) ? v : 0).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
    const val = {
      'CV-101': `${fx(s.V_real, 2)} m/s`, 'HO-101': `${fx(s.qFeed, 1)} kg/m`, 'BS-101': `Q ${fx(s.Q_real, 2)} kg/m`,
      'WE-101A': `${fx(s.mv1, 3)} mV`, 'WE-101B': `${fx(s.mv2, 3)} mV`, 'JB-101': `Σ ${fx(s.mv1 + s.mv2, 2)} mV`,
      'SE-101': `${fx(s.V_measured, 3)} m/s`, 'WIQ-101': `${fx(s.D_calculated, 1)} t/h`, 'M-101': u.running ? 'Running' : 'Stopped',
      'CH-102': `${fx(P.chute * 3.6, 0)} t/h`, 'CV-102': `${fx(s2.V_real, 2)} m/s`, 'M-102': P.cv2.u.running ? 'Running' : 'Stopped',
      'SE-102': s2.V_real > 0.3 ? 'Rotation OK' : 'Underspeed', 'MCC-100': P.interlock ? 'Interlock' : 'Permissive OK',
    };
    const warn = { 'WE-101B': u.cell2Fault, 'SE-101': !!P.cv1.alarms.SPEED_LOSS || u.slip > 0 || u.missPulses > 0 || u.speedLoss, 'WE-101A': u.zeroDrift !== 0 || !!P.cv1.alarms.LC_RANGE, 'BS-101': u.buildup > 0 || u.misalign !== 0, 'MCC-100': P.interlock, 'WIQ-101': Object.values(P.cv1.alarms).some(a => a.level === 'alarm') };
    for (const [t, d] of Object.entries(this.chips)) { d.lastChild.textContent = val[t] || ''; d.classList.toggle('warn', !!warn[t]); }
    if(this.selected==='WE-101A'){
      const m=this.parts['WE-101A'].children[0].material;
      m.emissive.setHex(this.film && u.zeroDrift?0xff8c23:0x42dcff);
    }
    this.drawScreens(P);
    this.leds[0].material.color.setHex(s.V_measured > 0.05 ? 0x85df91 : 0x223344);
    this.leds[1].material.color.setHex(s.zeroing ? 0x42dcff : 0x223344);
    this.leds[2].material.color.setHex(warn['WIQ-101'] ? (Math.floor(this.clock * 2) % 2 ? 0xffbe55 : 0x4a2a00) : 0x223344);
    this.mccLed.material.color.setHex(P.interlock ? 0xffbe55 : 0x85df91);
    if (this.ring.visible) {
      const k = this.ringR * (1 + 0.06 * Math.sin(this.clock * 4));
      this.ring.scale.set(k, k, k); this.ring.material.opacity = 0.55 + 0.3 * Math.sin(this.clock * 4);
    }
    this.stepTween(dt);
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    if(this.film)return; this.labels.render(this.scene, this.camera);
    this.placeLabels();
  }

  // CSS2D writes each anchor transform. Offset labels independently to clear the card and nearby tags.
  placeLabels() {
    const layer=this.labels.domElement, bounds=layer.getBoundingClientRect();
    if(!bounds.width || !bounds.height || this.tagMode==='off')return;
    const card=document.getElementById('selCard');
    const occupied=card.hidden?[]:[card.getBoundingClientRect()];
    const priority=el=>el.classList.contains('sel')?3:el.classList.contains('warn')?2:el.classList.contains('key')?1:0;
    const labels=[...layer.querySelectorAll('.tag3d')].sort((a,b)=>priority(b)-priority(a));
    for(const el of labels)el.style.translate='none';
    const rects=labels.map(el=>el.getBoundingClientRect());
    labels.forEach((el,i)=>{
      const r=rects[i];
      if(!r.width)return;
      el.style.visibility='hidden';
      if(r.right<bounds.left||r.left>bounds.right||r.bottom<bounds.top||r.top>bounds.bottom)return;
      const left=Math.max(bounds.left+2,Math.min(r.left,bounds.right-r.width-2));
      const right=left+r.width;
      for(const shift of [0,-1,1,-2,2,-3,3]){
        const top=Math.min(bounds.bottom-r.height-2,Math.max(bounds.top+2,r.top))+shift*(r.height+3);
        const bottom=top+r.height;
        if(top<bounds.top||bottom>bounds.bottom)continue;
        if(occupied.some(o=>right+3>o.left&&left<o.right+3&&bottom+2>o.top&&top<o.bottom+2))continue;
        occupied.push({left,right,top,bottom});
        el.style.translate=(left-r.left)+'px '+(top-r.top)+'px';
        el.style.visibility='visible';
        break;
      }
    });
  }

  drawScreens(P) {
    const s = P.cv1.s;
    const w = this.screens['WIQ-101'];
    if (w) {
      const g = w.c.getContext('2d');
      g.fillStyle = '#04121f'; g.fillRect(0, 0, 256, 160);
      g.fillStyle = '#67e8f9'; g.font = 'bold 18px sans-serif'; g.fillText('WIQ-101  FLOW', 12, 26);
      g.font = 'bold 46px sans-serif'; g.fillText(s.D_calculated.toFixed(1), 12, 78);
      g.font = '18px sans-serif'; g.fillText('t/h', 196, 78);
      g.fillStyle = '#cbd5e1'; g.fillText('Σ ' + s.M_totalized.toFixed(3) + ' t', 12, 110); g.fillText('V ' + s.V_measured.toFixed(2) + ' m/s', 12, 136);
      g.fillStyle = '#ffbe55'; g.font = '12px sans-serif'; g.fillText('SIMULATION', 172, 152);
      w.t.needsUpdate = true;
    }
    const m = this.screens['MCC-100'];
    if (m) {
      const g = m.c.getContext('2d');
      g.fillStyle = '#04121f'; g.fillRect(0, 0, 256, 160);
      g.font = 'bold 22px sans-serif';
      g.fillStyle = P.cv1.u.running ? '#4ade80' : '#94a3b8'; g.fillText('M-101 ' + (P.cv1.u.running ? 'RUN' : 'STOP'), 12, 50);
      g.fillStyle = P.cv2.u.running ? '#4ade80' : '#94a3b8'; g.fillText('M-102 ' + (P.cv2.u.running ? 'RUN' : 'STOP'), 12, 90);
      g.fillStyle = P.interlock ? '#ffbe55' : '#67e8f9'; g.font = '18px sans-serif'; g.fillText(P.interlock ? 'INTERLOCK' : 'PERMISSIVE OK', 12, 132);
      m.t.needsUpdate = true;
    }
  }
}

